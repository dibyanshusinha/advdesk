import "dotenv/config";
import { list, update, audit } from "../../database/index.js";
const phone = process.env.ADVDESK_BOOTSTRAP_OPS_PHONE;
if (!phone)
    throw new Error("Set ADVDESK_BOOTSTRAP_OPS_PHONE for an already phone-confirmed account.");
const user = list("user", "live").find((u) => u.phone === phone && u.phoneVerified);
if (!user)
    throw new Error("Register and confirm this phone through WhatsApp first. No account was changed.");
let secrets = {};
try {
    secrets = JSON.parse(process.env.ADVDESK_OPS_MFA_SECRETS || "{}");
}
catch { }
if (!secrets[user.id])
    throw new Error(`Configure a TOTP secret in ADVDESK_OPS_MFA_SECRETS for user ID ${user.id} before granting operations access.`);
update(user.id, {
    role: "ops",
    roles: ["ops"],
    active: true,
    canClaimMatters: true,
});
audit({ id: "deployment-administrator", sandbox: "live" }, "ops.bootstrapped", undefined, { userId: user.id });
console.log("Operations account activated with required MFA. Assign specific matters/reviews through the administrative process.");
