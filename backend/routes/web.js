import express from "express";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const frontendBuild = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../build/frontend",
);

const publicPaths = [
  "/",
  "/advocates",
  ...[
    "property",
    "employment",
    "consumer",
    "contract",
    "family",
    "criminal",
    "business",
    "intellectual_property",
    "tax",
    "civil",
    "other",
    "unknown",
  ].map((category) => `/problems/${category}`),
];

export function registerWebRoutes(app) {
  app.get("/robots.txt", (_req, res) =>
    res
      .type("text")
      .send(
        "User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /dashboard\nDisallow: /matters\nDisallow: /new\nDisallow: /profile\nDisallow: /operations\nDisallow: /signin\nDisallow: /client-invitations/\nDisallow: /schedule\nDisallow: /updates\n",
      ),
  );
  app.get("/sitemap.xml", (_req, res) => {
    const origin = (process.env.PUBLIC_URL || "http://127.0.0.1:3001").replace(
      /\/$/,
      "",
    );
    res
      .type("application/xml")
      .send(
        '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
          publicPaths
            .map((path) => `<url><loc>${origin}${path}</loc></url>`)
            .join("") +
          "</urlset>",
      );
  });

  if (!existsSync(frontendBuild)) return;
  app.use(express.static(frontendBuild, { index: false, maxAge: "1h" }));
  app.get("/{*path}", (req, res) => {
    const isPublic = publicPaths.includes(req.path);
    if (!isPublic) res.setHeader("X-Robots-Tag", "noindex, nofollow");
    const category = req.path.startsWith("/problems/")
      ? req.path.split("/").at(-1).replace(/_/g, " ")
      : null;
    const title =
      req.path === "/advocates"
        ? "AdvDesk for independent advocates"
        : category
          ? `Organize your ${category} matter | AdvDesk`
          : "AdvDesk — Clarity for every next step";
    const safeTitle = title.replace(
      /[&<>"']/g,
      (character) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[character],
    );
    const html = readFileSync(
      resolve(frontendBuild, "index.html"),
      "utf8",
    ).replace(/<title>.*?<\/title>/, `<title>${safeTitle}</title>`);
    res.type("html").send(html);
  });
}
