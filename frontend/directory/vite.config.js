/**
 * Build of the advocate directory page. The normal build is served by
 * backend/directory-app.js on your computer. "--mode pages" builds it for GitHub Pages,
 * under advocates/ in the conversation app's Pages build, calling the hosted server
 * named in ADVDESK_DIRECTORY_API. There are two pages: the public site, and admin/.
 */
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url));

function hostedServer() {
  const given = process.env.ADVDESK_DIRECTORY_API || "";
  const { protocol, origin } = URL.canParse(given) ? new URL(given) : {};
  if (protocol !== "https:")
    throw new Error(
      "Set ADVDESK_DIRECTORY_API to the server, like https://example.onrender.com",
    );
  return origin;
}

/** The page may load only its own files and talk only to the directory server. */
const contentSecurityPolicy = (server) => ({
  name: "advdesk-directory-csp",
  transformIndexHtml: () => [
    {
      tag: "meta",
      attrs: {
        "http-equiv": "Content-Security-Policy",
        content: `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src ${server}; base-uri 'none'; form-action 'none'`,
      },
      injectTo: "head-prepend",
    },
  ],
});

export default defineConfig(({ mode }) => {
  const server = mode === "pages" ? hostedServer() : "";
  const { ADVDESK_CONVERSATION_PORT: port = 3002 } = loadEnv(
    mode,
    path("../../env/"),
    "ADVDESK_CONVERSATION_PORT",
  );
  return {
    root: path("./"),
    base: server ? "./" : "/",
    publicDir: path("../public/"),
    envDir: false,
    define: {
      "import.meta.env.DIRECTORY_API": JSON.stringify(server),
      // Where a client without a prepared matter is sent.
      "import.meta.env.INTERVIEW_PAGE": JSON.stringify(
        server ? "../" : `http://127.0.0.1:${port}/`,
      ),
    },
    plugins: [react(), ...(server ? [contentSecurityPolicy(server)] : [])],
    build: {
      outDir: path(server ? "../dist-pages/advocates/" : "../dist-directory/"),
      emptyOutDir: true,
      rollupOptions: { input: [path("index.html"), path("admin/index.html")] },
    },
  };
});
