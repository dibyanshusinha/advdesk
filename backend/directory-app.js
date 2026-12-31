/**
 * The advocate directory's server, separate from the conversation app: its own process
 * and database. Keep conversation routes and data out of it, so that opening the
 * directory to the public can never expose a client's matter.
 *
 * On your computer it also serves the page, on loopback only. The interview's server shows
 * it at /advocates/ on its own address (routes/advocates.js); admin/ is only here. When hosted
 * (ADVDESK_DIRECTORY_PAGE_ORIGIN is set) it serves only the API, and only that page's
 * origin may call it from a browser.
 */
import "./config/environment.js";
import express from "express";
import { connectDirectoryDatabase } from "../db/directory-database.js";
import { createDirectoryStore } from "../db/advocate-directory.js";
import { createDirectoryController } from "./features/directory/controller.js";
import {
  addTestAdvocates,
  countTestAdvocates,
  removeTestAdvocates,
  setTestPassword,
} from "./features/directory/test-advocates.js";
import { serverConfig } from "./config/server.js";
import { errorHandler } from "./middleware/error-handler.js";
import { localAccess } from "./middleware/local-access.js";
import { DIRECTORY_SITE, mountFrontend } from "./routes/frontend.js";

export function directoryConfig(env = process.env) {
  const pageOrigin = env.ADVDESK_DIRECTORY_PAGE_ORIGIN || undefined;
  const adminKey = env.ADVDESK_DIRECTORY_ADMIN_KEY || undefined;
  // Marks a hosted site as a test site; the made-up advocates sign in with it.
  const testPassword =
    (pageOrigin && env.ADVDESK_DIRECTORY_TEST_PASSWORD?.trim()) || undefined;
  // Hosts such as Render say which port to use in PORT.
  const port = Number(
    (pageOrigin && env.PORT) || env.ADVDESK_DIRECTORY_PORT || 3003,
  );
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error("The directory port must be an integer from 1 to 65535");
  if (adminKey && adminKey.length < 20)
    throw new Error(
      "ADVDESK_DIRECTORY_ADMIN_KEY must have at least 20 characters",
    );
  if (testPassword && testPassword.length < 20)
    throw new Error(
      "ADVDESK_DIRECTORY_TEST_PASSWORD must have at least 20 characters",
    );
  if (pageOrigin) {
    const { protocol, origin } = new URL(pageOrigin);
    if (protocol !== "https:" || origin !== pageOrigin)
      throw new Error(
        "ADVDESK_DIRECTORY_PAGE_ORIGIN must be like https://example.github.io, with no path",
      );
    for (const name of [
      "ADVDESK_DIRECTORY_ADMIN_KEY",
      "ADVDESK_DIRECTORY_DATABASE_URL",
    ])
      if (!env[name]) throw new Error(`A hosted directory needs ${name}`);
  }
  return {
    port,
    host: pageOrigin ? "0.0.0.0" : "127.0.0.1",
    pageOrigin,
    adminKey,
    testPassword,
  };
}

export async function createDirectoryApp({
  config = directoryConfig(),
  database,
  now = Date.now,
} = {}) {
  const { port, pageOrigin, adminKey, testPassword } = config;
  database ||= await connectDirectoryDatabase();
  const store = await createDirectoryStore(database);
  const app = express();
  app.disable("x-powered-by");
  app.use(pageOrigin ? onlyFrom(pageOrigin) : localAccess(port));
  app.use(express.json({ limit: "32kb" }));
  app.use(
    pageOrigin ? "/api" : ["/api", "/advocates/api"],
    createDirectoryController(store, {
      adminKey,
      now,
      // Pretend payments and prices must never reach a real public site.
      testMoney: !pageOrigin || !!testPassword,
      testSite: !!testPassword,
      clientOf: pageOrigin ? forwardedClient : (req) => req.ip,
    }),
  );
  if (!pageOrigin) {
    app.get("/", (_req, res) =>
      res.redirect(`http://127.0.0.1:${serverConfig().port}/advocates/`),
    );
    try {
      await mountFrontend(app, DIRECTORY_SITE);
    } catch (error) {
      await store.close();
      throw error;
    }
  }
  app.use((_req, res) => res.status(404).json({ error: "Not found." }));
  app.use(errorHandler);
  // A hosted test site has the made-up advocates; any other hosted site must not.
  app.locals.matchTestAdvocates = async () => {
    if (!pageOrigin) return;
    if (!testPassword) await removeTestAdvocates(database);
    // A free server restarts often, and testers' requests must stay, so advocates who
    // are already there only follow a change of password.
    else if (await countTestAdvocates(database))
      await setTestPassword(database, testPassword);
    else await addTestAdvocates(database, store, { password: testPassword });
  };
  app.locals.close = async () => {
    await app.locals.closeFrontend?.();
    await store.close();
  };
  return app;
}

/** Let one page's origin read the API from a browser, and refuse other origins. */
function onlyFrom(pageOrigin) {
  return (req, res, next) => {
    res.set({
      "Access-Control-Allow-Origin": pageOrigin,
      Vary: "Origin",
      "X-Content-Type-Options": "nosniff",
    });
    if (req.headers.origin && req.headers.origin !== pageOrigin)
      return res.sendStatus(403);
    if (req.method !== "OPTIONS") return next();
    res
      .set({
        "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE",
        "Access-Control-Allow-Headers": "Authorization, Content-Type",
        "Access-Control-Max-Age": "7200",
      })
      .sendStatus(204);
  };
}

/**
 * Who to count a request against. Render's edge (Cloudflare) sets this header itself.
 * Without it, everyone behind the proxy shares one count, which is stricter, not looser.
 */
const forwardedClient = (req) => req.get("cf-connecting-ip") || req.ip;
