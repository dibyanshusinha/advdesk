/**
 * Build-time syntax check for server, database and browser JavaScript modules.
 * Vite performs the separate JSX and frontend asset validation.
 */
import { readdir, readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";

async function check(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory() && entry.name !== "data") await check(path);
    else if (entry.isFile() && /\.(?:js|mjs)$/.test(entry.name)) {
      const result = spawnSync(process.execPath, ["--check", path], {
        encoding: "utf8",
      });
      if (result.status) throw new Error(result.stderr);
    }
  }
}
await check("backend");
await check("db");
await check("frontend/src");
await check("frontend/directory");
const html = await readFile("frontend/index.html", "utf8");
if (!html.includes('src="/src/main.jsx"'))
  throw new Error("React entrypoint is missing");
console.log(
  "Backend, database and frontend module syntax passed; Vite validates JSX and asset imports.",
);
