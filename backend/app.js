/**
 * Assemble Express in request order: access checks, JSON parsing, API, frontend, errors.
 * This factory owns cleanup; server.js owns the actual network listener.
 */
import "./config/environment.js";
import express from "express";
import { serverConfig } from "./config/server.js";
import { localAccess } from "./middleware/local-access.js";
import { errorHandler } from "./middleware/error-handler.js";
import { mountConversationRoutes } from "./routes/conversation.js";
import { mountAdvocates } from "./routes/advocates.js";
import { mountFrontend } from "./routes/frontend.js";

export async function createApp() {
  const app = express();
  app.disable("x-powered-by");
  const { port, forwardedHost, directoryPort } = serverConfig();
  app.use(localAccess(port, forwardedHost));
  mountAdvocates(app, directoryPort);
  app.use(express.json({ limit: "4mb" }));
  const closeConversation = mountConversationRoutes(app);
  try {
    await mountFrontend(app);
  } catch (error) {
    closeConversation();
    throw error;
  }
  app.use((_req, res) => res.status(404).json({ error: "Not found." }));
  app.use(errorHandler);
  app.locals.close = async () => {
    await app.locals.closeFrontend?.();
    closeConversation();
  };
  return app;
}
