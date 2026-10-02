import { rmSync } from "node:fs";
import { resolve } from "node:path";
import { db, dataDir, get, update } from "../../database/index.js";
import { expireInvitations } from "../features/domain/index.js";
import { runPaymentJobs } from "../features/payments/index.js";
import {
  processDocumentJobs,
  processExtractionJobs,
} from "../features/documents/index.js";
import { runNotificationJobs } from "../providers/notifications.js";

let working = false;

async function runMaintenanceCycle() {
  if (working) return;
  working = true;
  try {
    const sandboxes = db
      .prepare("SELECT DISTINCT sandbox FROM records WHERE kind='matter'")
      .all();
    for (const row of sandboxes) expireInvitations(row.sandbox);
    await runPaymentJobs();
    await runNotificationJobs();
    await processDocumentJobs();
    await processExtractionJobs();

    const expired = db
      .prepare(
        "SELECT id FROM records WHERE kind='sandbox' AND json_extract(data,'$.expiresAt')<?",
      )
      .all(new Date().toISOString());
    for (const row of expired) {
      db.prepare("DELETE FROM records WHERE sandbox=?").run(row.id);
      db.prepare("DELETE FROM records WHERE id=?").run(row.id);
      rmSync(resolve(dataDir, "files", row.id), {
        recursive: true,
        force: true,
      });
    }
    db.prepare(
      "DELETE FROM records WHERE kind='rate' AND json_extract(data,'$.until')<?",
    ).run(Date.now() - 86400000);
    for (const row of db
      .prepare(
        "SELECT id FROM records WHERE kind='job' AND json_extract(data,'$.type')='INVITATION_EXPIRY' AND json_extract(data,'$.status')='QUEUED'",
      )
      .all()) {
      const job = get(row.id);
      if (get(job.invitationId)?.status !== "PENDING")
        update(job.id, { status: "COMPLETED" });
    }
  } catch {
    console.error("Background maintenance requires review.");
  } finally {
    working = false;
  }
}

export function startMaintenance({ intervalMs = 15000 } = {}) {
  const timer = setInterval(runMaintenanceCycle, intervalMs);
  timer.unref();
  return timer;
}
