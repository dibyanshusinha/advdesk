/**
 * Process entry point: start the HTTP listener and drain it on shutdown.
 * Application setup lives in app.js so tests can create apps without opening a port.
 */
import { createApp } from "./app.js";
import { serverConfig } from "./config/server.js";

const app = await createApp();
const { port, host, forwardedHost } = serverConfig();
const server = app.listen(port, host, () =>
  console.log(
    `AdvDesk: ${forwardedHost ? `https://${forwardedHost}` : `http://${host}:${port}`}`,
  ),
);
server.on("error", async (error) => {
  console.error("Server could not start:", error.code || error.name);
  await app.locals.close();
  process.exitCode = 1;
});
let stopping = false;
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    if (stopping) return;
    stopping = true;
    const deadline = setTimeout(() => process.exit(1), 10000).unref();
    server.close(async () => {
      await app.locals.close();
      clearTimeout(deadline);
    });
  });
}
