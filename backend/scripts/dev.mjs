/**
 * Development launcher: start/restart a local server while source files change.
 * Pass "directory" to run the advocate directory instead of the conversation app.
 */
import { spawn } from "node:child_process";

const directory = process.argv[2] === "directory";
const child = spawn(
  process.execPath,
  // Watch application sources explicitly: Vite writes dependency caches while
  // starting, which can trigger a restart loop with Node's import-graph watcher.
  [
    "--watch-path=backend",
    ...(directory
      ? [
          "--watch-path=db/advocate-directory.js",
          "--watch-path=db/directory-database.js",
        ]
      : ["--watch-path=db/intake-sessions.js"]),
    "--watch-path=env",
    directory ? "backend/directory-server.js" : "backend/server.js",
  ],
  {
    stdio: "inherit",
    env: { ...process.env, ADVDESK_FRONTEND_DEV: "true" },
  },
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => child.kill(signal));
child.on("exit", (code) => {
  process.exitCode = code ?? 0;
});
