import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { readFile } from "node:fs/promises";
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

/** Serve ONNX Runtime from this site, for AdvDesk's own voice (public/voice/worker.js). */
const RUNTIME = ["ort.min.js", "ort-wasm-simd.wasm", "ort-wasm.wasm"];
const runtimeFile = (name) =>
  readFile(path(`../node_modules/onnxruntime-web/dist/${name}`));
const voiceRuntime = {
  name: "advdesk-voice-runtime",
  configureServer(server) {
    server.middlewares.use("/voice/ort/", async (req, res, next) => {
      const name = req.url.slice(1).split("?")[0];
      if (!RUNTIME.includes(name)) return next();
      res.setHeader(
        "Content-Type",
        name.endsWith(".js") ? "text/javascript" : "application/wasm",
      );
      res.end(await runtimeFile(name));
    });
  },
  async generateBundle() {
    for (const name of RUNTIME)
      this.emitFile({
        type: "asset",
        fileName: `voice/ort/${name}`,
        source: await runtimeFile(name),
      });
  },
};

export default defineConfig(({ mode }) => {
  const pages = mode === "pages";
  // Where a prepared matter leads: the advocate directory. Empty hides the button, as on
  // GitHub Pages until the directory's server has an address.
  const directory = pages
    ? process.env.ADVDESK_DIRECTORY_API && "advocates/"
    : "/advocates/";
  return {
    root: path("./"),
    base: pages ? "./" : "/",
    envDir: pages ? false : path("../env/"),
    envPrefix: "VITE_",
    define: {
      "import.meta.env.DIRECTORY_PAGE": JSON.stringify(directory || ""),
    },
    plugins: [...(pages ? [browserOnlyBuild] : []), voiceRuntime, react()],
    build: {
      outDir: path(pages ? "./dist-pages/" : "./dist/"),
      emptyOutDir: true,
    },
  };
});
