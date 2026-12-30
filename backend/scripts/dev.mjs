/**
 * Development launcher: start/restart the local servers while source files change.
 * Runs the conversation app and the advocate directory it links to, each in its own
 * process. Pass "conversation" or "directory" to run only one.
 */
import { spawn } from "node:child_process";

const SERVERS = {
  conversation: ["backend/server.js", "db/intake-sessions.js"],
  directory: [
    "backend/directory-server.js",
    "db/advocate-directory.js",
    "db/case-requests.js",
    "db/directory-database.js",
  ],
};
const only = process.argv[2];
const children = Object.entries(SERVERS)
  .filter(([name]) => !only || name === only)
  .map(([, [entry, ...sources]]) =>
    // Watch application sources explicitly: Vite writes dependency caches while
    // starting, which can trigger a restart loop with Node's import-graph watcher.
    spawn(
      process.execPath,
      [
        ...["backend", "env", ...sources].map((path) => `--watch-path=${path}`),
        entry,
      ],
      {
        stdio: "inherit",
        env: { ...process.env, ADVDESK_FRONTEND_DEV: "true" },
      },
    ),
  );
if (!children.length) throw new Error(`There is no "${only}" server`);
const stop = (signal) => children.forEach((child) => child.kill(signal));
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => stop(signal));
for (const child of children)
  child.on("exit", (code) => {
    process.exitCode = code ?? 0;
    stop("SIGTERM");
  });
