import { z } from "zod";
import { r } from "./router.js";
import { get, list, insert, update, tx, audit } from "../../../database/index.js";
import { now, fail, requireKind, role, own } from "./core.js";
import { intakeSchema } from "./schemas.js";
r.post("/advocate/matters", (req, res) => {
  const user = req.user;
  role(user, ["advocate"]);
  const data = intakeSchema.parse(req.body);
  const matter = insert(
    "matter",
    user.sandbox,
    {
      ...data,
      clientId: null,
      creatorAdvocateId: user.id,
      opsIds: [],
      status: "CLIENT_CONSENT_PENDING",
      nextAction:
        "Invite the client to authenticate and consent before sharing access",
      nextOwner: user.name,
      matchingCycle: 1,
      synthetic: user.sandbox !== "live",
    },
    {
      ownerId: user.id,
    },
  );
  const clientInvite = insert(
    "clientInvite",
    user.sandbox,
    {
      advocateId: user.id,
      status: "PENDING",
      expiresAt: new Date(Date.now() + 7 * 86400000).toISOString(),
      brief: {
        title: data.title,
      },
      consentVersion: 1,
    },
    {
      matterId: matter.id,
      ownerId: user.id,
    },
  );
  audit(user, "existing_matter.prepared", matter.id);
  res.status(201).json({
    matter,
    clientInvite,
    claimPath: `/client-invitations/${clientInvite.id}`,
    delivery:
      "Share this private invitation with the intended client through an authorized channel. No message was sent.",
  });
});
r.post("/client-invitations/:id/accept", (req, res) => {
  const user = req.user;
  role(user, ["client"]);
  const body = z
    .object({
      consent: z.literal(true),
    })
    .parse(req.body);
  const invitation = own(user, get(String(req.params.id)));
  if (
    invitation.kind !== "clientInvite" ||
    invitation.status !== "PENDING" ||
    invitation.expiresAt < now()
  )
    fail("This client invitation is unavailable", 409);
  const result = tx(() => {
    const current = get(invitation.id);
    if (current.status !== "PENDING")
      fail("This client invitation has already been used", 409);
    const m = get(invitation.matterId);
    update(invitation.id, {
      status: "ACCEPTED",
      clientId: user.id,
      acceptedAt: now(),
    });
    const matter = update(m.id, {
      clientId: user.id,
      opsIds: list("user", user.sandbox)
        .filter((u) => u.role === "ops")
        .map((u) => u.id),
      status: "RECORDED",
      nextAction: "Review the recorded information and request your advocate",
      nextOwner: user.name,
      existingAdvocate: true,
    });
    insert(
      "consent",
      user.sandbox,
      {
        purpose: "Accept existing matter invitation",
        actorId: user.id,
        invitationId: invitation.id,
        ...body,
      },
      {
        matterId: m.id,
        ownerId: user.id,
      },
    );
    audit(user, "existing_matter.client_consented", m.id);
    return matter;
  });
  res.json({
    matter: result,
  });
});
r.get("/client-invitations/:id", (req, res) => {
  const user = req.user;
  role(user, ["client"]);
  const item = requireKind(user, String(req.params.id), "clientInvite");
  if (item.status !== "PENDING" || item.expiresAt < now())
    fail("This invitation is no longer available", 409);
  res.json({
    invitation: {
      id: item.id,
      status: item.status,
      brief: item.brief,
      advocateName: get(item.advocateId)?.name,
      expiresAt: item.expiresAt,
      consentVersion: item.consentVersion,
    },
    notice:
      "Accept only if this is your matter and you consent to linking it to your account. Professional engagement requires a separate scope agreement.",
  });
});
