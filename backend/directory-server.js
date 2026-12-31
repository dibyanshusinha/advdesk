/** Process entry point for the advocate directory; see directory-app.js. */
import { createDirectoryApp, directoryConfig } from "./directory-app.js";

const app = await createDirectoryApp();
const { port, host, adminKey } = directoryConfig();
await app.locals.matchTestAdvocates();
const server = app.listen(port, host, () => {
  console.log(`AdvDesk admin: http://${host}:${port}/admin/`);
  if (!adminKey)
    console.log(
      "Nobody can verify profiles yet: set ADVDESK_DIRECTORY_ADMIN_KEY in env/.env.",
    );
});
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
