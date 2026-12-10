/**
 * Mount the conversation controller under /api/conversation and expose its cleanup.
 * Request limits, sessions and retry handling live in the feature controller.
 */
import { createConversationController } from "../features/conversation/controller.js";

export function mountConversationRoutes(app) {
  const { router, close } = createConversationController(app);
  app.use("/api/conversation", router);
  return close;
}
