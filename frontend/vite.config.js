import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  root: frontendRoot,
  plugins: [react()],
  publicDir: resolve(frontendRoot, "public"),
  build: {
    outDir: resolve(frontendRoot, "../build/frontend"),
    emptyOutDir: true,
  },
  server: { port: 5173, proxy: { "/api": "http://127.0.0.1:3001" } },
});
