import { z } from "zod";
import { r } from "./router.js";
import { get, list, insert, update, tx, audit } from "../../../database/index.js";
import {
  now,
  fail,
  short,
  string,
  own,
  requireKind,
  requireMatter,
  role,
  activeAssignment,
  accepted,
  professional,
  client,
  notify,
} from "./core.js";
import { profileFor } from "./profiles.js";
import { requireServiceIdentity } from "./identityRequirements.js";
r.post("/availability", (req, res) => {
  const user = req.user;
  role(user, ["advocate"]);
  const b = z
    .object({
      start: z.iso.datetime(),
      end: z.iso.datetime(),
      meetingDetails: string.optional(),
    })
    .parse(req.body);
  if (b.start >= b.end || b.start < now())
    fail("Choose a future slot with an end after its start");
  const slot = tx(() => {
    if (
      list("availability", user.sandbox).some(
        (s) =>
          s.advocateId === user.id &&
          s.status !== "CANCELLED" &&
          s.start < b.end &&
          s.end > b.start,
      )
    )
      fail("This overlaps an existing availability slot", 409);
    update(profileFor(user).id, {
      availabilityUpdatedAt: now(),
    });
    return insert(
      "availability",
      user.sandbox,
      {
        ...b,
        advocateId: user.id,
        status: "AVAILABLE",
        timezone: "UTC",
      },
      {
        ownerId: user.id,
      },
    );
  });
  res.status(201).json({
    slot,
  });
});
r.get("/availability", (req, res) => {
  const user = req.user;
  const advocateId = req.query.advocateId
    ? String(req.query.advocateId)
    : user.role === "advocate"
      ? user.id
      : null;
  const bookings = list("booking", user.sandbox).filter((b) => {
    if (advocateId && b.advocateId !== advocateId) return false;
    try {
      requireMatter(user, b.matterId);
      return true;
    } catch {
      return false;
    }
  });
  if (!advocateId)
    return res.json({
      slots: [],
      bookings,
    });
  const profile = list("profile", user.sandbox).find(
    (p) => p.userId === advocateId && p.profileRole === "advocate",
  );
  if (!profile) fail("Advocate not found", 404);
  const slots = list("availability", user.sandbox)
    .filter(
      (s) =>
        s.advocateId === advocateId &&
        s.status === "AVAILABLE" &&
        s.start > now(),
    )
    .map(({ meetingDetails, ...s }) => s);
  return res.json({
    slots,
    bookings,
  });
});
r.post("/matters/:id/bookings", (req, res) => {
  const user = req.user,
    m = requireMatter(user, String(req.params.id));
  client(user, m);
  requireServiceIdentity(m, "BOOKING");
  const b = z
    .object({
      slotId: short,
    })
    .parse(req.body);
  const booking = tx(() => {
    const a = activeAssignment(m);
    if (!a || !accepted(m, a.advocateId))
      fail("Accept the professional scope before booking", 409);
    const slot = own(user, get(b.slotId));
    if (
      slot.kind !== "availability" ||
      slot.advocateId !== a.advocateId ||
      slot.status !== "AVAILABLE" ||
      slot.start <= now()
    )
      fail("This slot is no longer available", 409);
    if (
      list("booking", m.sandbox).some(
        (x) =>
          x.advocateId === a.advocateId &&
          x.status === "CONFIRMED" &&
          x.start < slot.end &&
          x.end > slot.start,
      )
    )
      fail("This appointment overlaps a confirmed booking", 409);
    const engagement = list("engagement", m.sandbox, m.id).find(
      (e) => e.status === "ACCEPTED" && e.advocateId === a.advocateId,
    );
    update(slot.id, {
      status: "BOOKED",
    });
    const item = insert(
      "booking",
      m.sandbox,
      {
        slotId: slot.id,
        advocateId: a.advocateId,
        clientId: m.clientId,
        engagementId: engagement.id,
        status: "CONFIRMED",
        start: slot.start,
        end: slot.end,
        meetingDetails:
          slot.meetingDetails ||
          "Agree the consultation location or external meeting link in matter updates.",
        cancellationTerms: engagement.cancellationTerms,
      },
      {
        matterId: m.id,
        ownerId: user.id,
      },
    );
    notify(
      m,
      a.advocateId,
      "A consultation is booked. Open the matter for appointment details.",
      "booking.confirmed",
    );
    audit(user, "booking.confirmed", m.id, {
      bookingId: item.id,
    });
    return item;
  });
  res.status(201).json({
    booking,
  });
});
r.post("/bookings/:id", (req, res) => {
  const user = req.user,
    booking = requireKind(user, String(req.params.id), "booking"),
    m = requireMatter(user, booking.matterId);
  const b = z
    .object({
      action: z.enum(["cancel", "complete", "no_show", "reschedule"]),
      slotId: short.optional(),
      reason: string.optional(),
    })
    .parse(req.body);
  if (booking.kind !== "booking" || booking.status !== "CONFIRMED")
    fail("This booking is no longer active", 409);
  if (["complete", "no_show"].includes(b.action)) professional(user, m);
  tx(() => {
    if (b.action === "reschedule") {
      if (!b.slotId) fail("Choose the replacement slot");
      const slot = own(user, get(b.slotId));
      if (
        slot.kind !== "availability" ||
        slot.advocateId !== booking.advocateId ||
        slot.status !== "AVAILABLE" ||
        slot.start <= now()
      )
        fail("The replacement slot is unavailable", 409);
      if (
        list("booking", m.sandbox).some(
          (x) =>
            x.id !== booking.id &&
            x.advocateId === booking.advocateId &&
            x.status === "CONFIRMED" &&
            x.start < slot.end &&
            x.end > slot.start,
        )
      )
        fail("The replacement overlaps another appointment", 409);
      insert(
        "bookingHistory",
        m.sandbox,
        {
          bookingId: booking.id,
          previous: booking,
          reason: b.reason || "Rescheduled",
          actorId: user.id,
        },
        {
          matterId: m.id,
        },
      );
      update(booking.slotId, {
        status: "AVAILABLE",
      });
      update(slot.id, {
        status: "BOOKED",
      });
      update(booking.id, {
        slotId: slot.id,
        start: slot.start,
        end: slot.end,
        meetingDetails: slot.meetingDetails,
      });
    } else {
      update(booking.id, {
        status:
          b.action === "cancel"
            ? "CANCELLED"
            : b.action === "complete"
              ? "COMPLETED"
              : "NO_SHOW",
        reason: b.reason,
        actedAt: now(),
      });
      if (b.action === "cancel")
        update(booking.slotId, {
          status: "AVAILABLE",
        });
    }
    audit(user, `booking.${b.action}`, m.id, {
      bookingId: booking.id,
    });
  });
  res.json({
    booking: get(booking.id),
  });
});
