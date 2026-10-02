import { list, HttpError } from "../../../database/index.js";
import { settings } from "./matching.js";

export function requireServiceIdentity(m, action) {
  const rule =
    settings(m.sandbox)[
      action === "PAYMENT"
        ? "paymentIdentityServices"
        : "bookingIdentityServices"
    ] || [];
  if (rule.includes(m.service)) {
    const p = list("profile", m.sandbox).find((p) => p.userId === m.clientId);
    if (p?.identityStatus !== "VERIFIED")
      throw new HttpError(
        409,
        "Identity review is required for this service before " +
          action.toLowerCase() +
          ". Your matter remains saved. Submit the requested evidence reference through your profile.",
      );
  }
}
