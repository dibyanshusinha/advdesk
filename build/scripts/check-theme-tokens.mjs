import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const stylesDir = fileURLToPath(new URL("../../frontend/src/styles/", import.meta.url));
const styles = fs
  .readdirSync(stylesDir)
  .filter((name) => name.endsWith(".css"))
  .map((name) => ({
    name,
    css: fs.readFileSync(path.join(stylesDir, name), "utf8"),
  }));
const tokens = styles.find(({ name }) => name === "tokens.css")?.css || "";
const rootStart = tokens.indexOf(":root {");
const rootEnd = tokens.indexOf("\n}", rootStart);

if (rootStart === -1 || rootEnd === -1) {
  console.error(
    "Theme check failed: the :root token block could not be found.",
  );
  process.exit(1);
}

const componentCss = styles
  .filter(({ name }) => name !== "tokens.css")
  .map(({ css }) => css)
  .join("\n");
const rawColor = /#[0-9a-fA-F]{3,8}\b|(?:rgb|rgba|hsl|hsla)\(/;
const namedColor = /:\s*(?:white|black)\b/;
const violations = componentCss
  .split("\n")
  .map((line, index) => ({ line, number: index + 1 }))
  .filter(({ line }) => rawColor.test(line) || namedColor.test(line));

const defined = new Set(
  [...tokens.slice(rootStart, rootEnd).matchAll(/--([\w-]+)\s*:/g)].map(
    (match) => match[1],
  ),
);
const referenced = new Set(
  [
    ...styles
      .map(({ css }) => css)
      .join("\n")
      .matchAll(/var\(--([\w-]+)/g),
  ].map((match) => match[1]),
);
const missing = [...referenced].filter((name) => !defined.has(name));

if (violations.length || missing.length) {
  if (violations.length) {
    console.error(
      "Theme check failed: use a semantic token instead of a component-level color:",
    );
    for (const violation of violations)
      console.error(`  ${violation.number}: ${violation.line.trim()}`);
  }
  if (missing.length)
    console.error(
      `Theme check failed: undefined tokens: ${missing.join(", ")}`,
    );
  process.exit(1);
}

console.log(
  `Theme check passed: ${defined.size} centralized tokens across ${styles.length} stylesheet modules.`,
);
