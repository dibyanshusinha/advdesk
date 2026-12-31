/**
 * Sign-in for advocates and clients (email and password) and for the administrator (one
 * key). The same email may have one account in each role.
 * The page is on another site than this server, where browsers block cookies, so a
 * session is a token the page sends back in the Authorization header. The database
 * holds only a slow hash of each password and a hash of each token.
 * No email is sent yet: an address is not proved to be theirs, and a forgotten
 * password cannot be reset. Add both before real advocates join.
 */
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const SESSION_MS = 30 * 24 * 60 * 60_000;
const ADMIN_SESSION_MS = 12 * 60 * 60_000;
const derive = promisify(scrypt);
const COST = { N: 2 ** 14, r: 8, p: 5 };
const sha256 = (value) => createHash("sha256").update(value).digest();
const tokenHash = (token) => sha256(token).toString("hex");
/** A token to give away once, and the hash of it to keep. */
function newToken() {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: tokenHash(token) };
}

export async function hashPassword(password, salt = randomBytes(16)) {
  const key = await derive(password.normalize("NFKC"), salt, 32, COST);
  return `${salt.toString("base64url")}.${key.toString("base64url")}`;
}
export async function passwordMatches(password, stored) {
  const salt = Buffer.from(stored.split(".")[0], "base64url");
  const given = await hashPassword(password, salt);
  return timingSafeEqual(Buffer.from(given), Buffer.from(stored));
}
// Compared when an email is unknown, so the answer takes as long as for a known one.
const NOBODY = await hashPassword(randomBytes(16).toString("hex"));

export function createSignIn(store, { adminKey, now }) {
  const open = async (session, duration) => {
    const { token, tokenHash } = newToken();
    await store.createSession({
      tokenHash,
      expires: now() + duration,
      now: now(),
      ...session,
    });
    return token;
  };
  return {
    /** A session token for the new account, or undefined if the email is taken. */
    async signUp({ email, password, role }) {
      const accountId = await store.createAccount({
        email,
        role,
        passwordHash: await hashPassword(password),
        now: now(),
      });
      return accountId && open({ accountId }, SESSION_MS);
    },
    /** A session token, or undefined for a wrong email or password. */
    async signIn({ email, password, role }) {
      const account = await store.accountByEmail(email, role);
      const matches = await passwordMatches(
        password,
        account?.passwordHash ?? NOBODY,
      );
      return account && matches
        ? open({ accountId: account.id }, SESSION_MS)
        : undefined;
    },
    async signInAdmin(key) {
      return adminKey && timingSafeEqual(sha256(key), sha256(adminKey))
        ? open({ accountId: null }, ADMIN_SESSION_MS)
        : undefined;
    },
    /** { admin: true }, { id, email, role }, or undefined when signed out. */
    async session(req) {
      const hash = bearerHash(req);
      return hash && store.session(hash, now());
    },
    async end(req) {
      const hash = bearerHash(req);
      if (hash) await store.deleteSession(hash);
    },
    /** Change a password and sign out everywhere else. False if the old one is wrong. */
    async changePassword(req, accountId, { current, password }) {
      const stored = await store.passwordHash(accountId);
      if (!stored || !(await passwordMatches(current, stored))) return false;
      await store.setPassword(
        accountId,
        await hashPassword(password),
        bearerHash(req),
      );
      return true;
    },
  };
}

/** The hash of the token sent with a request, if any. */
function bearerHash(req) {
  const [, token] = /^Bearer (\S+)$/.exec(req.headers.authorization) || [];
  return token && tokenHash(token);
}
