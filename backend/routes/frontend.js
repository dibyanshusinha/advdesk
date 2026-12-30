/**
 * Serve a React site: Vite middleware in development, built assets in production.
 * Defaults to the conversation app; the advocate directory passes its own site.
 * Only frontend assets belong here; repository files and private runtime data stay inaccessible.
 */
import express from "express";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";

const frontendRoot = fileURLToPath(new URL("../../frontend/", import.meta.url));
const CONVERSATION_SITE = {
  config: `${frontendRoot}vite.config.js`,
  pages: { "/": `${frontendRoot}index.html` },
  output: `${frontendRoot}dist/`,
  hotReloadPort: 24678,
};
export const DIRECTORY_SITE = {
  config: `${frontendRoot}directory/vite.config.js`,
  pages: {
    "/": `${frontendRoot}directory/index.html`,
    "/admin/": `${frontendRoot}directory/admin/index.html`,
  },
  output: `${frontendRoot}dist-directory/`,
  hotReloadPort: 24679,
};

export async function mountFrontend(app, site = CONVERSATION_SITE) {
  if (process.env.ADVDESK_FRONTEND_DEV === "true") {
    const { createServer } = await import("vite");
    const vite = await createServer({
      configFile: site.config,
      server: {
        middlewareMode: true,
        host: "127.0.0.1",
        ws: { host: "127.0.0.1", port: site.hotReloadPort },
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
    for (const [path, html] of Object.entries(site.pages))
      app.get(path, async (_req, res, next) => {
        try {
          const source = await readFile(html, "utf8");
          res.type("html").send(await vite.transformIndexHtml(path, source));
        } catch (error) {
          vite.ssrFixStacktrace(error);
          next(error);
        }
      });
    app.locals.closeFrontend = () => vite.close();
    return;
  }
  app.use(express.static(site.output, { dotfiles: "deny" }));
}
