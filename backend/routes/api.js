import { Router } from "express";
import {
  authRouter,
  authenticate,
  sessionRouter,
  rateLimit,
} from "../features/auth/index.js";
import { domainRouter } from "../features/domain/index.js";
import { documentRouter } from "../features/documents/index.js";
import { paymentRouter } from "../features/payments/index.js";
import { operationsRouter } from "../features/operations/index.js";
import { aiRouter } from "../features/ai/index.js";
import { HttpError } from "../../database/index.js";

export function createApiRouter() {
  const router = Router();
  router.use(authRouter);
  router.use(authenticate);
  router.use((req, _res, next) => {
    try {
      if (!["GET", "HEAD"].includes(req.method))
        rateLimit(`write:${req.user.sandbox}:${req.user.id}`, 180, 60000);
      next();
    } catch (error) {
      next(error);
    }
  });
  router.use(sessionRouter);
  router.use((req, _res, next) => {
    if (
      req.user.sandbox === "live" &&
      req.user.role === "ops" &&
      !(req.session.mfaVerifiedUntil > Date.now())
    )
      return next(
        new HttpError(
          403,
          "Verify your authenticator code before accessing operations.",
        ),
      );
    next();
  });
  router.use(
    domainRouter,
    documentRouter,
    paymentRouter,
    aiRouter,
    operationsRouter,
  );
  router.use((_req, _res, next) =>
    next(new HttpError(404, "This action was not found.")),
  );
  return router;
}
