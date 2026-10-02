import { HttpError } from "../../database/index.js";
import { config } from "../config/index.js";

export function protectApiRequests(req, res, next) {
  res.setHeader("Cache-Control", "no-store");
  const origin = req.get("Origin");
  if (origin) {
    let allowed = false;
    try {
      const requestOrigin = new URL(origin);
      allowed = config.production
        ? requestOrigin.origin === new URL(process.env.PUBLIC_URL).origin
        : ["localhost", "127.0.0.1"].includes(requestOrigin.hostname);
    } catch {}
    if (!allowed) return next(new HttpError(403, "Untrusted request origin."));
  }
  next();
}
