import "dotenv/config";
import express from "express";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { phonePeWebhook } from "../features/payments/index.js";
import { protectApiRequests } from "../middleware/api-security.js";
import { errorHandler } from "../middleware/error-handler.js";
import { createApiRouter } from "../routes/api.js";
import { registerWebRoutes } from "../routes/web.js";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  // Set only behind a trusted, single reverse proxy.
  if (process.env.TRUST_PROXY === "1") app.set("trust proxy", 1);
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          fontSrc: ["'self'"],
          imgSrc: ["'self'", "data:", "blob:"],
          connectSrc: ["'self'"],
          frameAncestors: ["'none'"],
        },
      },
      crossOriginEmbedderPolicy: false,
    }),
  );
  app.use(cookieParser());
  app.use("/api", protectApiRequests);
  app.post(
    "/api/webhooks/phonepe",
    express.raw({ type: "application/json", limit: "64kb" }),
    phonePeWebhook,
  );
  app.use(express.json({ limit: "256kb" }));
  app.use("/api", createApiRouter());
  registerWebRoutes(app);
  app.use(errorHandler);
  return app;
}
