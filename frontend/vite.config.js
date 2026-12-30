import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { PROVIDERS } from "./src/browser/providers.js";

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url));

// The page may load only its own files and may talk only to the model providers, so
// the API key and conversations cannot be sent anywhere else.
const contentSecurityPolicy = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "media-src blob:",
  // Its own files include the encrypted API key, access.json.
  `connect-src 'self' ${Object.values(PROVIDERS)
    .map(({ origin }) => origin)
    .join(" ")}`,
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

/** Browser-only build for GitHub Pages: no server, and no readable key built in. */
const browserOnlyBuild = {
  name: "advdesk-browser-only",
  enforce: "pre",
  resolveId(source) {
    if (source.endsWith("/shared/api.js")) return path("./src/browser/api.js");
  },
  transformIndexHtml: () => [
    {
      tag: "meta",
      attrs: {
        "http-equiv": "Content-Security-Policy",
        content: contentSecurityPolicy,
      },
      injectTo: "head-prepend",
    },
  ],
};

export default defineConfig(({ mode }) => {
  const pages = mode === "pages";
  // Where a prepared matter leads: the advocate directory. Empty hides the button, as on
  // GitHub Pages until the directory's server has an address.
  const { ADVDESK_DIRECTORY_PORT: port = 3003 } = pages
    ? {}
    : loadEnv(mode, path("../env/"), "ADVDESK_DIRECTORY_PORT");
  const directory = pages
    ? process.env.ADVDESK_DIRECTORY_API && "advocates/"
    : `http://127.0.0.1:${port}/`;
  return {
    root: path("./"),
    base: pages ? "./" : "/",
    envDir: pages ? false : path("../env/"),
    envPrefix: "VITE_",
    define: {
      "import.meta.env.DIRECTORY_PAGE": JSON.stringify(directory || ""),
    },
    plugins: [...(pages ? [browserOnlyBuild] : []), react()],
    build: {
      outDir: path(pages ? "./dist-pages/" : "./dist/"),
      emptyOutDir: true,
    },
  };
});
