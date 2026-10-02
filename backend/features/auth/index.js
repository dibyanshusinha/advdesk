import { Router } from "express";
import { rmSync } from "node:fs";
import { resolve } from "node:path";
import { dataDir } from "../../../database/index.js";
import { randomBytes, createHash, createHmac, timingSafeEqual, randomInt, } from "node:crypto";
import { z } from "zod";
import { get, list, insert, update, tx, scoped, audit, HttpError, db, } from "../../../database/index.js";
import { config } from "../../config/index.js";
import { seedSandbox } from "../demo/seed.js";
import { sendWhatsAppOtp, providerHealth } from "../../providers/whatsapp.js";
const hash = (s) => createHash("sha256").update(s).digest("hex");
const ephemeralPepper = randomBytes(32).toString("hex");
const otpHash = (challenge, code) => createHmac("sha256", process.env.OTP_PEPPER || ephemeralPepper)
    .update(`${challenge}:${code}`)
    .digest("hex");
const cookie = "advdesk_session";
export function publicUser(u) {
    return {
        id: u.id,
        name: u.name,
        role: u.role,
        sandbox: u.sandbox,
        identityStatus: u.identityStatus || "NOT_REQUESTED",
        professionalStatus: u.professionalStatus || "NOT_REQUESTED",
        roles: u.roles || [u.role],
        canClaimMatters: u.canClaimMatters === true,
    };
}
export function createSession(res, user, existing) {
    if (existing)
        update(existing.id, { revoked: true });
    const token = randomBytes(32).toString("base64url");
    const session = insert("session", user.sandbox, {
        tokenHash: hash(token),
        userId: user.id,
        csrf: randomBytes(24).toString("base64url"),
        expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 12).toISOString(),
        revoked: false,
    });
    res.cookie(cookie, token, {
        httpOnly: true,
        secure: config.production,
        sameSite: "strict",
        maxAge: 43200000,
        path: "/",
    });
    return session;
}
export function sessionPayload(user, session) {
    return {
        user: publicUser(user),
        csrf: session.csrf,
        mfaRequired: user.sandbox === "live" &&
            user.role === "ops" &&
            !(session.mfaVerifiedUntil > Date.now()),
        demo: user.sandbox !== "live",
        personas: user.sandbox !== "live" ? list("user", user.sandbox).map(publicUser) : [],
        providerHealth: providerHealth(),
    };
}
export const authenticate = (req, res, next) => {
    try {
        const token = req.cookies?.[cookie];
        if (!token)
            throw new HttpError(401, "Please sign in to continue.");
        const raw = db
            .prepare("SELECT id FROM records WHERE kind='session' AND json_extract(data,'$.tokenHash')=?")
            .get(hash(token));
        const session = raw ? get(raw.id) : undefined;
        if (!session ||
            session.revoked ||
            Date.parse(session.expiresAt) < Date.now())
            throw new HttpError(401, "Your session expired. Please sign in again.");
        const user = get(session.userId);
        if (!user || user.sandbox !== session.sandbox || user.disabled)
            throw new HttpError(401, "Session unavailable.");
        if (user.sandbox !== "live") {
            const sandbox = get(user.sandbox);
            if (!sandbox || Date.parse(sandbox.expiresAt) < Date.now())
                throw new HttpError(401, "This demo expired. Start a new sandbox.");
        }
        req.user = user;
        req.session = session;
        if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
            const provided = req.get("X-CSRF-Token") || "";
            const expected = session.csrf || "";
            if (provided.length !== expected.length ||
                !timingSafeEqual(Buffer.from(provided), Buffer.from(expected)))
                throw new HttpError(403, "Your session changed. Refresh before trying again.");
        }
        next();
    }
    catch (e) {
        next(e);
    }
};
export function rateLimit(key, limit, windowMs) {
    tx(() => {
        const now = Date.now();
        let r = list("rate", "system").find((x) => x.key === key && x.until > now);
        if (r && r.count >= limit)
            throw new HttpError(429, "Too many attempts. Please try again later.");
        if (r)
            update(r.id, { count: r.count + 1 });
        else
            insert("rate", "system", { key, count: 1, until: now + windowMs });
    });
}
export const authRouter = Router();
authRouter.get("/health", (_req, res) => res.json({
    ok: true,
    service: "AdvDesk",
    environment: config.production ? "live" : "local",
}));
authRouter.get("/auth/status", (_req, res) => res.json({ whatsapp: providerHealth(), demo: config.demo }));
authRouter.post("/demo/start", async (req, res) => {
    if (!config.demo)
        throw new HttpError(404, "Demo is unavailable in this environment.");
    rateLimit(`demo:${req.ip}`, 15, 3600000);
    const sandbox = insert("sandbox", "system", {
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
        synthetic: true,
    });
    const seeded = await seedSandbox(sandbox.id);
    const session = createSession(res, seeded.client);
    res.json(sessionPayload(seeded.client, session));
});
const otpRequest = z.object({
    phone: z
        .string()
        .regex(/^\+[1-9]\d{7,14}$/, "Use an international number, for example +91…"),
    role: z.enum(["client", "advocate"]).default("client"),
    name: z.string().trim().min(2).max(100),
    consent: z.literal(true),
});
authRouter.post("/auth/otp/request", async (req, res) => {
    const body = otpRequest.parse(req.body);
    rateLimit(`otp-ip:${req.ip}`, 10, 3600000);
    rateLimit(`otp-phone:${hash(body.phone)}`, 5, 3600000);
    const challenge = tx(() => {
        for (const c of list("challenge", "live").filter((c) => c.phone === body.phone && !c.consumed))
            update(c.id, { superseded: true });
        return insert("challenge", "live", {
            phone: body.phone,
            name: body.name,
            requestedRole: body.role,
            attempts: 0,
            expiresAt: new Date(Date.now() + 300000).toISOString(),
            consumed: false,
            delivered: false,
        });
    });
    const code = String(randomInt(100000, 1000000));
    update(challenge.id, { codeHash: otpHash(challenge.id, code) });
    try {
        await sendWhatsAppOtp(body.phone, code);
        update(challenge.id, { delivered: true });
        res.json({
            challengeId: challenge.id,
            expiresIn: 300,
            message: "Check WhatsApp for your AdvDesk confirmation code.",
        });
    }
    catch {
        update(challenge.id, { superseded: true });
        throw new HttpError(503, "WhatsApp delivery is currently unavailable. Retry later, change your number, or contact support. Your account has not been authenticated.");
    }
});
authRouter.post("/auth/otp/verify", (req, res) => {
    const { challengeId, code } = z
        .object({ challengeId: z.string(), code: z.string().regex(/^\d{6}$/) })
        .parse(req.body);
    rateLimit(`verify-ip:${req.ip}`, 30, 3600000);
    let failure = "";
    const user = tx(() => {
        const c = get(challengeId);
        if (!c ||
            c.kind !== "challenge" ||
            c.sandbox !== "live" ||
            c.consumed ||
            c.superseded ||
            !c.delivered ||
            Date.parse(c.expiresAt) < Date.now() ||
            c.attempts >= 5) {
            failure = "This code has expired or is unavailable. Request a new code.";
            return undefined;
        }
        update(c.id, { attempts: c.attempts + 1 });
        const supplied = otpHash(c.id, code);
        if (!c.codeHash ||
            !timingSafeEqual(Buffer.from(supplied), Buffer.from(c.codeHash))) {
            failure = "The code does not match. Please try again.";
            return undefined;
        }
        update(c.id, { consumed: true, codeHash: null });
        let u = list("user", "live").find((u) => u.phone === c.phone);
        if (!u)
            u = insert("user", "live", {
                phone: c.phone,
                name: c.name,
                role: c.requestedRole,
                phoneVerified: true,
                identityStatus: "NOT_REQUESTED",
                professionalStatus: "NOT_REQUESTED",
                categories: [],
                languages: ["English"],
                capacity: 0,
                available: false,
            });
        insert("consent", "live", {
            purpose: "WhatsApp account authentication",
            version: "1",
            acceptedAt: new Date().toISOString(),
        }, { ownerId: u.id });
        audit(u, "auth.phone_verified");
        return u;
    });
    if (failure || !user)
        throw new HttpError(400, failure);
    const session = createSession(res, user);
    res.json(sessionPayload(user, session));
});
export const sessionRouter = Router();
sessionRouter.get("/session", (req, res) => res.json(sessionPayload(req.user, req.session)));
sessionRouter.post("/auth/logout", (req, res) => {
    update(req.session.id, { revoked: true });
    res.clearCookie(cookie, { path: "/" });
    res.json({ ok: true });
});
sessionRouter.post("/demo/switch", (req, res) => {
    if (!config.demo || req.user.sandbox === "live")
        throw new HttpError(403, "Role switching is restricted to your synthetic sandbox.");
    const u = scoped(req.user, z.object({ userId: z.string() }).parse(req.body).userId, "user");
    const session = createSession(res, u, req.session);
    res.json(sessionPayload(u, session));
});
sessionRouter.post("/demo/reset", async (req, res) => {
    if (!config.demo || req.user.sandbox === "live")
        throw new HttpError(403, "Only your demo sandbox can be reset.");
    const old = req.user.sandbox;
    const sandbox = insert("sandbox", "system", {
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
        synthetic: true,
    });
    const seeded = await seedSandbox(sandbox.id);
    tx(() => {
        db.prepare("DELETE FROM records WHERE sandbox=?").run(old);
        db.prepare("DELETE FROM records WHERE id=? AND kind=?").run(old, "sandbox");
    });
    rmSync(resolve(dataDir, "files", old), { recursive: true, force: true });
    const session = createSession(res, seeded.client);
    res.json(sessionPayload(seeded.client, session));
});
sessionRouter.post("/account/apply-advocate", (req, res) => {
    update(req.user.id, {
        role: "advocate",
        roles: ["client", "advocate"],
        advocateApplicant: true,
        professionalStatus: "NOT_REQUESTED",
    });
    const profile = list("profile", req.user.sandbox).find((p) => p.userId === req.user.id);
    if (profile)
        update(profile.id, { profileRole: "advocate" });
    res.json({
        ...sessionPayload(get(req.user.id), req.session),
        message: "Your advocate application is linked to the same account. Complete your profile for review.",
    });
});
sessionRouter.post("/account/workspace", (req, res) => {
    const { role } = z
        .object({ role: z.enum(["client", "advocate"]) })
        .parse(req.body);
    if (role === "advocate" &&
        !req.user.roles?.includes("advocate") &&
        req.user.role !== "advocate")
        throw new HttpError(403, "Apply as an advocate first.");
    if (req.user.role === "ops")
        throw new HttpError(403, "Operations accounts use a separate workspace.");
    const user = update(req.user.id, {
        role,
        roles: [
            "client",
            ...(req.user.role === "advocate" || req.user.roles?.includes("advocate")
                ? ["advocate"]
                : []),
        ],
    });
    res.json(sessionPayload(user, req.session));
});
sessionRouter.post("/auth/mfa", (req, res) => {
    if (req.user.role !== "ops" || req.user.sandbox !== "live")
        throw new HttpError(403, "This account does not require privileged MFA.");
    rateLimit(`mfa:${req.user.id}`, 10, 600000);
    const { code } = z
        .object({ code: z.string().regex(/^\d{6}$/) })
        .parse(req.body);
    let secrets = {};
    try {
        secrets = JSON.parse(process.env.ADVDESK_OPS_MFA_SECRETS || "{}");
    }
    catch { }
    const secret = secrets[req.user.id];
    if (!secret)
        throw new HttpError(503, "Operations MFA enrollment is required through your administrator.");
    const totp = new TOTP({
        issuer: "AdvDesk",
        label: req.user.id,
        algorithm: "SHA1",
        digits: 6,
        period: 30,
        secret,
    });
    const delta = totp.validate({ token: code, window: 1 });
    if (delta === null)
        throw new HttpError(400, "Authenticator code does not match.");
    const counter = Math.floor(Date.now() / 30000) + delta;
    tx(() => {
        const latest = get(req.user.id);
        if (counter <= (latest.lastMfaCounter || 0))
            throw new HttpError(400, "This authenticator code was already used.");
        update(latest.id, { lastMfaCounter: counter });
        update(req.session.id, { mfaVerifiedUntil: Date.now() + 3600000 });
        audit(req.user, "auth.mfa_verified");
    });
    res.json(sessionPayload(req.user, get(req.session.id)));
});
import { TOTP } from "otpauth";
authRouter.post("/auth/recovery", (req, res) => {
    rateLimit(`recovery:${req.ip}`, 3, 3600000);
    const body = z
        .object({
        name: z.string().trim().min(2).max(100),
        phone: z.string().regex(/^\+[1-9]\d{7,14}$/),
        reason: z.string().trim().min(10).max(1500),
        consent: z.literal(true),
    })
        .parse(req.body);
    const request = insert("support", "live", {
        subject: "Account access / recovery request",
        text: body.reason,
        name: body.name,
        callbackPhone: body.phone,
        status: "OPEN",
        identityProofRequired: true,
        assignedOpsIds: list("user", "live")
            .filter((u) => u.role === "ops")
            .map((u) => u.id),
        consentVersion: "recovery-1",
    });
    res.status(202).json({
        reference: request.id,
        message: "Your request is recorded for human review. This does not change any account or grant access. Response availability depends on the support team.",
    });
});
sessionRouter.get("/intake-draft", (req, res) => {
    const draft = list("intakeDraft", req.user.sandbox).find((d) => d.ownerId === req.user.id);
    res.json({
        draft: draft ? { data: draft.data, updatedAt: draft.updatedAt } : null,
    });
});
sessionRouter.put("/intake-draft", (req, res) => {
    if (!["client", "advocate"].includes(req.user.role))
        throw new HttpError(403, "Client or advocate account required.");
    const data = z
        .object({
        submissionKey: z.string().uuid().optional(),
        title: z.string().max(300).optional(),
        narrative: z.string().max(12000).optional(),
        objective: z.string().max(12000).optional(),
        categories: z.array(z.string().max(300)).max(12).optional(),
        location: z.string().max(1000).optional(),
        language: z.string().max(100).optional(),
        mode: z.enum(["remote", "in-person", "either"]).optional(),
        service: z.string().max(300).optional(),
        urgency: z.string().max(2000).optional(),
        parties: z.string().max(5000).optional(),
        events: z.string().max(5000).optional(),
        existingCase: z.union([z.string(), z.boolean()]).optional(),
        existingAdvocate: z.union([z.string(), z.boolean()]).optional(),
        extensions: z.record(z.string(), z.string().max(2000)).optional(),
        consent: z.boolean().optional(),
    })
        .parse(req.body);
    const old = list("intakeDraft", req.user.sandbox).find((d) => d.ownerId === req.user.id);
    const draft = old
        ? update(old.id, { data })
        : insert("intakeDraft", req.user.sandbox, { data }, { ownerId: req.user.id });
    res.json({ savedAt: draft.updatedAt });
});
sessionRouter.delete("/intake-draft", (req, res) => {
    const draft = list("intakeDraft", req.user.sandbox).find((d) => d.ownerId === req.user.id);
    if (draft)
        db.prepare("DELETE FROM records WHERE id=?").run(draft.id);
    res.json({ ok: true });
});
