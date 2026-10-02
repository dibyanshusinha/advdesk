import { z } from "zod";
import { r } from "./router.js";
import { get, update, tx, audit } from "../../../database/index.js";
import {
  now,
  fail,
  short,
  requireKind,
  requireMatter,
  role,
  client,
  activeAssignment,
} from "./core.js";
import { matchMatter, expireInvitations, invite, respond } from "./matching.js";
r.get("/matters/:id/matches", (req, res) => {
  const user = req.user,
    m = requireMatter(user, String(req.params.id));
  role(user, ["client", "ops"]);
  expireInvitations(m.sandbox);
  const result = matchMatter(m);
  if (!result.candidates.length && !activeAssignment(m))
    update(m.id, {
      status: "AWAITING_AVAILABILITY",
      nextAction:
        "Await eligible professional availability; contact support if needed",
      nextOwner: "AdvDesk operations",
    });
  res.json(
    user.role === "ops"
      ? result
      : {
          ...result,
          evaluations: undefined,
        },
  );
});
r.post("/matters/:id/invitations", (req, res) => {
  const { advocateId } = z
    .object({
      advocateId: short,
    })
    .parse(req.body);
  res.status(201).json({
    invitation: invite(req.user, String(req.params.id), advocateId),
  });
});
r.post("/invitations/:id/respond", (req, res) =>
  res.json({
    invitation: respond(req.user, String(req.params.id), req.body),
  }),
);
r.post("/invitations/:id/cancel", (req, res) => {
  const user = req.user,
    i = requireKind(user, String(req.params.id), "invitation"),
    m = requireMatter(user, i.matterId);
  client(user, m);
  tx(() => {
    const current = get(i.id);
    if (current.status !== "PENDING")
      fail(
        "This request is no longer pending; accepted requests require engagement cancellation",
        409,
      );
    update(i.id, {
      status: "CANCELLED",
      respondedAt: now(),
    });
    update(m.id, {
      status: "AWAITING_MATCH",
      nextAction: "Choose another advocate",
      nextOwner: user.name,
      nextDue: null,
    });
    audit(user, "invitation.cancelled", m.id);
  });
  res.json({
    invitation: get(i.id),
  });
});
