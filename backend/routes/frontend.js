/**
 * Serve the React app: Vite middleware in development, built assets in production.
 * Only frontend assets belong here; repository files and private runtime data stay inaccessible.
 */
import express from "express";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";

const frontendRoot = fileURLToPath(new URL("../../frontend/", import.meta.url));
const outputRoot = fileURLToPath(
  new URL("../../frontend/dist/", import.meta.url),
);

export async function mountFrontend(app) {
  if (process.env.ADVDESK_FRONTEND_DEV === "true") {
    const { createServer } = await import("vite");
    const vite = await createServer({
      configFile: `${frontendRoot}vite.config.js`,
      server: {
        middlewareMode: true,
        host: "127.0.0.1",
        ws: { host: "127.0.0.1" },
        fs: {
          strict: true,
          allow: [
            frontendRoot,
            fileURLToPath(new URL("../../node_modules/", import.meta.url)),
          ],
        },
      },
      appType: "custom",
    });
    app.use(vite.middlewares);
    app.get("/", async (_req, res, next) => {
      try {
        const source = await readFile(`${frontendRoot}index.html`, "utf8");
        res.type("html").send(await vite.transformIndexHtml("/", source));
      } catch (error) {
        vite.ssrFixStacktrace(error);
        next(error);
      }
    });
    app.locals.closeFrontend = () => vite.close();
    return;
  }
  app.use(express.static(outputRoot, { dotfiles: "deny" }));
}
