import { get, list, update, tx, audit } from "../../database/index.js";
import { requireMatter } from "../features/domain/index.js";
import { notificationsConfigured, sendWhatsAppNotification, } from "./whatsapp.js";
import { ProviderError } from "./phonepe.js";
/** Demo notifications stay in their private outbox. Ambiguous sends need review instead of duplicate delivery. */
export async function runNotificationJobs() {
    if (!notificationsConfigured())
        return;
    const now = () => new Date().toISOString();
    const jobs = list("job", "live")
        .filter((j) => j.type === "NOTIFICATION" &&
        ((j.status === "QUEUED" && j.nextAttemptAt <= now()) ||
            (j.status === "SENDING" && j.leaseUntil < now())))
        .slice(0, 3);
    for (const candidate of jobs) {
        const job = tx(() => {
            const fresh = get(candidate.id);
            if (fresh.status === "SENDING") {
                update(fresh.id, {
                    status: "NEEDS_REVIEW",
                    error: "DELIVERY_UNKNOWN_AFTER_RESTART",
                });
                return null;
            }
            if (fresh.status !== "QUEUED" || fresh.nextAttemptAt > now())
                return null;
            return update(fresh.id, {
                status: "SENDING",
                attempts: (fresh.attempts || 0) + 1,
                leaseUntil: new Date(Date.now() + 30_000).toISOString(),
            });
        });
        if (!job)
            continue;
        const recipient = get(job.userId);
        const notification = get(job.notificationId);
        if (!recipient ||
            recipient.sandbox !== "live" ||
            recipient.disabled ||
            !recipient.whatsappOptIn ||
            !recipient.phone ||
            !notification ||
            notification.sandbox !== "live" ||
            notification.ownerId !== recipient.id) {
            update(job.id, {
                status: "CANCELLED",
                error: "RECIPIENT_UNAVAILABLE_OR_OPTED_OUT",
            });
            continue;
        }
        try {
            requireMatter(recipient, job.matterId, false);
        }
        catch {
            update(job.id, { status: "CANCELLED", error: "ACCESS_REVOKED" });
            continue;
        }
        try {
            const result = await sendWhatsAppNotification(recipient.phone);
            update(job.id, {
                status: "ACCEPTED_BY_PROVIDER",
                providerMessageId: result.messageId,
                completedAt: now(),
                error: null,
            });
            audit({ id: "notification-worker", sandbox: "live" }, "notification.provider_accepted", job.matterId, { jobId: job.id });
        }
        catch (error) {
            const uncertain = error instanceof ProviderError && error.ambiguous;
            update(job.id, {
                status: uncertain || job.attempts >= 5 ? "NEEDS_REVIEW" : "QUEUED",
                nextAttemptAt: new Date(Date.now() + Math.min(3600_000, 60_000 * 2 ** job.attempts)).toISOString(),
                error: error instanceof ProviderError ? error.code : "NOTIFICATION_FAILED",
            });
        }
    }
}
