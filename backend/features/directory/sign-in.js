/**
 * Sign-in for advocates (email and password) and for the administrator (one key).
 * The page is on another site than this server, where browsers block cookies, so a
 * session is a token the page sends back in the Authorization header. The database
 * holds only a slow hash of each password and a hash of each token.
 * No email is sent yet: an address is not proved to be the advocate's, and a forgotten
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

async function hashPassword(password, salt = randomBytes(16)) {
  const key = await derive(password.normalize("NFKC"), salt, 32, COST);
  return `${salt.toString("base64url")}.${key.toString("base64url")}`;
}
async function passwordMatches(password, stored) {
  const salt = Buffer.from(stored.split(".")[0], "base64url");
  const given = await hashPassword(password, salt);
  return timingSafeEqual(Buffer.from(given), Buffer.from(stored));
}
// Compared when an email is unknown, so the answer takes as long as for a known one.
const NOBODY = await hashPassword(randomBytes(16).toString("hex"));

export function createSignIn(store, { adminKey, now }) {
  const open = async (session, duration) => {
    const token = randomBytes(32).toString("base64url");
    await store.createSession({
      tokenHash: tokenHash(token),
      expires: now() + duration,
      now: now(),
      ...session,
    });
    return token;
  };
  return {
    /** A session token for the new account, or undefined if the email is taken. */
    async signUp({ email, password }) {
      const accountId = await store.createAccount({
        email,
        passwordHash: await hashPassword(password),
        now: now(),
      });
      return accountId && open({ accountId }, SESSION_MS);
    },
    /** A session token, or undefined for a wrong email or password. */
    async signIn({ email, password }) {
      const account = await store.accountByEmail(email);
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
    /** { admin: true }, { id, email }, or undefined when signed out. */
    async session(req) {
      const token = bearer(req);
      return token && store.session(tokenHash(token), now());
    },
    async end(req) {
      const token = bearer(req);
      if (token) await store.deleteSession(tokenHash(token));
    },
  };
}

const bearer = (req) => /^Bearer (\S+)$/.exec(req.headers.authorization)?.[1];
