import "./intake.js";
import "./matters.js";
import "./matchingRoutes.js";
import "./workflow.js";
import "./profiles.js";
import "./operations.js";
import "./scheduling.js";
import "./onboarding.js";

export { domainRouter } from "./router.js";
export { requireMatter } from "./core.js";
export { createMatter } from "./matters.js";
export {
  expireInvitations,
  invite,
  matchMatter,
  respond,
} from "./matching.js";
export { requireServiceIdentity } from "./identityRequirements.js";
