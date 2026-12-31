/**
 * Fill the local advocate directory with made-up advocates, so there is something to
 * test: "npm run seed:advocates". Running it again replaces them, and
 * "npm run seed:advocates -- --remove" takes them out. Accounts you made yourself stay.
 *
 * Only for the local database, because these share a password that anyone can read. A
 * hosted test site fills itself; see directory-app.js.
 */
import "../config/environment.js";
import { connect } from "node:net";
import { fileURLToPath } from "node:url";
import { createDirectoryStore } from "../../db/advocate-directory.js";
import { connectDirectoryDatabase } from "../../db/directory-database.js";
import { directoryConfig } from "../directory-app.js";
import {
  TEST_PASSWORD,
  addTestAdvocates,
  emailOf,
  removeTestAdvocates,
} from "../features/directory/test-advocates.js";

/** PGlite's files can be damaged if two processes open them. */
const isRunning = (port) =>
  new Promise((resolve) => {
    const socket = connect(port, "127.0.0.1");
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => resolve(false));
  });

async function main() {
  if (process.env.ADVDESK_DIRECTORY_DATABASE_URL)
    throw new Error(
      "ADVDESK_DIRECTORY_DATABASE_URL is set. Made-up advocates are only for the local database.",
    );
  if (await isRunning(directoryConfig().port))
    throw new Error("Stop AdvDesk first (Ctrl+C), then run this again.");
  const database = await connectDirectoryDatabase();
  try {
    const store = await createDirectoryStore(database);
    if (process.argv.includes("--remove")) {
      const count = await removeTestAdvocates(database);
      console.log(`Removed ${count} made-up advocates.`);
      return;
    }
    const count = await addTestAdvocates(database, store);
    console.log(
      `Added ${count} made-up advocates. Sign in as any of them with ${emailOf(1)} to ${emailOf(count)} and the password ${TEST_PASSWORD}. Start AdvDesk with "npm run dev".`,
    );
  } finally {
    await database.close();
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url))
  await main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
