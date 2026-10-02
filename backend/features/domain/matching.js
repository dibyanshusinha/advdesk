import { z } from "zod";
import { get, list, insert, update, tx, audit } from "../../../database/index.js";
import {
  now,
  fail,
  string,
  own,
  requireMatter,
  role,
  client,
  activeAssignment,
  notify,
  brief,
} from "./core.js";
const defaultWeights = {
  issue: 30,
  coverage: 20,
  language: 10,
  mode: 10,
  capacity: 15,
  budget: 5,
};
export function settings(sandbox) {
  return (
    list("settings", sandbox)[0] || {
      invitationHours: 48,
      weights: defaultWeights,
    }
  );
}
function eligibility(profile, m, ignoreInvitation) {
  const errors = [];
  const cat = (m.categories || []).map((c) => c.toLowerCase());
  const areas = (profile.categories || []).map((c) => c.toLowerCase());
  const unknown =
    cat.length === 0 ||
    cat.some((c) => /other|unknown|unclear|unclassified|not sure/.test(c));
  if (
    profile.identityStatus !== "VERIFIED" ||
    profile.professionalStatus !== "VERIFIED" ||
    profile.active === false ||
    profile.paused
  )
    errors.push("Approval or availability requirement not met");
  if (
    !unknown &&
    !cat.some((c) => areas.some((a) => c.includes(a) || a.includes(c))) &&
    !areas.includes("general")
  )
    errors.push("Practice area does not match");
  if (m.language && !(profile.languages || []).includes(m.language))
    errors.push("Required language unavailable");
  if (m.mode !== "either" && !(profile.modes || []).includes(m.mode))
    errors.push("Required service mode unavailable");
  if (
    m.service &&
    !(profile.services || []).includes(m.service) &&
    !(profile.services || []).includes("All services")
  )
    errors.push("Requested service not covered");
  const requiredLocation = m.jurisdiction || m.location;
  if (
    (m.mode === "in-person" || m.existingCase || m.forum) &&
    requiredLocation &&
    !(profile.coverage || []).some(
      (c) => c.toLowerCase() === requiredLocation.toLowerCase(),
    )
  )
    errors.push("Required geographic or forum coverage unavailable");
  if (profile.conflictMatterIds?.includes(m.id))
    errors.push("Unavailable for this matter");
  if (
    !profile.availabilityUpdatedAt ||
    new Date(profile.availabilityUpdatedAt).getTime() <
      Date.now() - 30 * 86400000
  )
    errors.push("Availability needs refreshing");
  const assignments = list("assignment", m.sandbox).filter(
    (a) => a.status === "ACTIVE" && a.advocateId === profile.userId,
  ).length;
  const holds = list("invitation", m.sandbox).filter(
    (i) =>
      i.status === "PENDING" &&
      i.deadline > now() &&
      i.advocateId === profile.userId &&
      i.id !== ignoreInvitation,
  ).length;
  if (assignments + holds >= Number(profile.capacity || 0))
    errors.push("At capacity");
  return {
    errors,
    unknown,
    assignments,
    holds,
  };
}
export function matchMatter(m, record = true) {
  const cfg = settings(m.sandbox),
    weights = {
      ...defaultWeights,
      ...cfg.weights,
    };
  const previous = new Set(
    list("invitation", m.sandbox, m.id)
      .filter(
        (i) =>
          i.cycle === m.matchingCycle &&
          ["DECLINED", "EXPIRED", "CANCELLED", "SUPERSEDED"].includes(i.status),
      )
      .map((i) => i.advocateId),
  );
  const evaluations = list("profile", m.sandbox)
    .filter((p) => p.profileRole === "advocate")
    .map((p) => {
      const check = eligibility(p, m);
      if (previous.has(p.userId))
        check.errors.push("Already requested in this choice cycle");
      const areas = (p.categories || []).map((x) => x.toLowerCase());
      const overlap = (m.categories || []).filter((c) =>
        areas.some(
          (a) => c.toLowerCase().includes(a) || a.includes(c.toLowerCase()),
        ),
      ).length;
      const missing = [
        ...(check.unknown ? ["Classification needs professional review"] : []),
        ...(!m.location ? ["Location/jurisdiction not yet confirmed"] : []),
        "Conflict clearance required before acceptance",
        ...(!p.fee ? ["Fee will be proposed in scope"] : []),
      ];
      const reasons = [
        overlap ? "Relevant declared practice areas" : "General intake review",
        `${(p.languages || []).join(", ")} communication`,
        `${(p.modes || []).join(" / ")} service`,
        `${Math.max(0, p.capacity - check.assignments - check.holds)} current capacity`,
      ];
      const coverage = (p.coverage || []).includes(m.location);
      const score =
        (overlap ? weights.issue : 0) +
        (coverage ? weights.coverage : 0) +
        weights.language +
        weights.mode +
        weights.capacity *
          (1 - (check.assignments + check.holds) / Math.max(1, p.capacity)) +
        (m.budget && p.fee && p.fee <= m.budget ? weights.budget : 0);
      return {
        id: p.userId,
        name: p.name,
        categories: p.categories,
        languages: p.languages,
        location: p.location,
        coverage: p.coverage,
        mode: p.modes,
        modes: p.modes,
        fee: p.fee,
        reasons,
        provisional: true,
        missing,
        availabilityUpdatedAt: p.availabilityUpdatedAt,
        verificationLabel: p.synthetic
          ? "Demo verification — fictional profile"
          : "Identity and professional records reviewed",
        synthetic: p.synthetic,
        score,
        exclusions: check.errors,
        eligible: check.errors.length === 0,
      };
    });
  const ranked = evaluations
    .filter((e) => e.eligible)
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  if (record)
    insert(
      "matching",
      m.sandbox,
      {
        inputs: {
          categories: m.categories,
          location: m.location,
          language: m.language,
          mode: m.mode,
          service: m.service,
          budget: m.budget,
        },
        scoringVersion: cfg.version || 1,
        cycle: m.matchingCycle,
        evaluations,
      },
      {
        matterId: m.id,
      },
    );
  return {
    candidates: ranked
      .slice(0, 3)
      .map(({ score, exclusions, eligible, ...c }) => c),
    evaluations,
    missing: !m.location ? ["Location/jurisdiction needs clarification"] : [],
    message: ranked.length
      ? "Candidate details and availability are subject to conflict and scope review."
      : "No eligible advocate is currently available. Your matter is saved; operations follow-up is needed.",
  };
}
export function expireInvitations(sandbox) {
  return tx(() => {
    for (const i of list("invitation", sandbox).filter(
      (i) => i.status === "PENDING" && i.deadline <= now(),
    )) {
      update(i.id, {
        status: "EXPIRED",
        respondedAt: now(),
      });
      const m = get(i.matterId);
      update(m.id, {
        status: "AWAITING_MATCH",
        nextAction: "Choose another advocate; the previous request expired",
        nextOwner: get(m.clientId)?.name,
      });
      notify(
        m,
        m.clientId,
        "The advocate request expired. You can choose another advocate.",
        "invitation.expired",
      );
      audit(
        {
          id: "system",
          sandbox,
        },
        "invitation.expired",
        m.id,
        {
          invitationId: i.id,
        },
      );
    }
  });
}
export function invite(user, matterId, advocateId) {
  return tx(() => {
    const m = requireMatter(user, matterId);
    client(user, m);
    expireInvitations(m.sandbox);
    if (activeAssignment(m))
      fail(
        "An advocate already accepted. End the engagement and revoke access before reassignment.",
        409,
      );
    const pending = list("invitation", m.sandbox, m.id).find(
      (i) => i.status === "PENDING",
    );
    if (pending?.advocateId === advocateId) return pending;
    if (pending)
      fail("Cancel the current request before choosing another advocate", 409);
    const profile = list("profile", m.sandbox).find(
      (p) => p.userId === advocateId,
    );
    if (
      !profile ||
      eligibility(profile, m).errors.length ||
      !matchMatter(m, false).evaluations.some(
        (e) => e.id === advocateId && e.eligible,
      )
    )
      fail("This advocate is no longer eligible. Refresh the shortlist.", 409);
    const cfg = settings(m.sandbox);
    const invitation = insert(
      "invitation",
      m.sandbox,
      {
        advocateId,
        advocateName: profile.name,
        clientId: m.clientId,
        status: "PENDING",
        cycle: m.matchingCycle,
        brief: brief(m),
        deadline: new Date(
          Date.now() + Number(cfg.invitationHours || 48) * 3600000,
        ).toISOString(),
      },
      {
        matterId: m.id,
        ownerId: user.id,
      },
    );
    insert(
      "job",
      m.sandbox,
      {
        type: "INVITATION_EXPIRY",
        invitationId: invitation.id,
        status: "QUEUED",
        runAt: invitation.deadline,
      },
      {
        matterId: m.id,
      },
    );
    update(m.id, {
      status: "AWAITING_ADVOCATE",
      nextAction: `Await ${profile.name}'s response`,
      nextOwner: profile.name,
      nextDue: invitation.deadline,
    });
    notify(
      m,
      advocateId,
      "You have a new matter request. Sign in to review the prepared brief.",
      "invitation.created",
    );
    audit(user, "invitation.created", m.id, {
      invitationId: invitation.id,
      advocateId,
    });
    return invitation;
  });
}
export function respond(user, id, input) {
  return tx(() => {
    const body = z
      .object({
        action: z.enum(["accept", "decline", "clarify"]),
        conflictClear: z.boolean().optional(),
        reason: string.optional(),
      })
      .parse(input);
    const i = own(user, get(id));
    if (i.kind !== "invitation" || i.advocateId !== user.id)
      fail("Request not found", 404);
    role(user, ["advocate"]);
    expireInvitations(i.sandbox);
    const current = get(i.id);
    if (current.status !== "PENDING")
      fail(
        `This request is ${current.status.toLowerCase()}. Refresh to see its current state.`,
        409,
      );
    const m = get(i.matterId);
    if (body.action === "clarify") {
      update(i.id, {
        clarification: body.reason || "Please provide more information",
        clarificationAt: now(),
      });
      notify(
        m,
        m.clientId,
        "The invited advocate requested clarification. Open your matter to respond.",
        "invitation.clarification",
      );
      return get(i.id);
    }
    if (body.action === "decline") {
      update(i.id, {
        status: "DECLINED",
        reason: body.reason || "Unavailable",
        respondedAt: now(),
      });
      update(m.id, {
        status: "AWAITING_MATCH",
        nextAction: "Choose another advocate; your information is preserved",
        nextOwner: get(m.clientId)?.name,
        nextDue: null,
      });
      matchMatter(get(m.id));
      notify(
        m,
        m.clientId,
        "The advocate could not take this matter. Fresh alternatives are available.",
        "invitation.declined",
      );
    } else {
      if (body.conflictClear !== true)
        fail("Explicit conflict clearance is required");
      if ((m.existingCase || m.forum) && !m.location && !m.jurisdiction)
        fail(
          "Confirm the proceeding jurisdiction before accepting this request",
          409,
        );
      const p = list("profile", i.sandbox).find((p) => p.userId === user.id);
      if (!p || eligibility(p, m, i.id).errors.length)
        fail("Current eligibility or capacity does not permit acceptance", 409);
      if (activeAssignment(m))
        fail("This matter already has an active assignment", 409);
      update(i.id, {
        status: "ACCEPTED",
        conflictClear: true,
        respondedAt: now(),
      });
      insert(
        "assignment",
        i.sandbox,
        {
          advocateId: user.id,
          clientId: m.clientId,
          status: "ACTIVE",
          conflictClear: true,
          invitationId: i.id,
        },
        {
          matterId: m.id,
          ownerId: user.id,
        },
      );
      update(m.id, {
        status: "ENGAGEMENT_PENDING",
        nextAction: "Advocate proposes a scope and itemized fees",
        nextOwner: user.name,
        nextDue: null,
      });
      notify(
        m,
        m.clientId,
        "The advocate accepted your request. Scope and fee agreement come next.",
        "invitation.accepted",
      );
    }
    audit(user, `invitation.${body.action}`, m.id, {
      invitationId: i.id,
    });
    return get(i.id);
  });
}
