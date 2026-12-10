/**
 * Development launcher: start/restart the local server while source files change.
 */
import { spawn } from "node:child_process";

const child = spawn(
  process.execPath,
  // Watch application sources explicitly: Vite writes dependency caches while
  // starting, which can trigger a restart loop with Node's import-graph watcher.
  [
    "--watch-path=backend",
    "--watch-path=db/intake-sessions.js",
    "--watch-path=db/matters.js",
    "--watch-path=env",
    "backend/server.js",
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
