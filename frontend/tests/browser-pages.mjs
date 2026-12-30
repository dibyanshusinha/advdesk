/** Browser regressions for the GitHub Pages build: no server, own key, locked-down requests. */
import { chromium, devices } from "@playwright/test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";

const root = new URL("../dist-pages/", import.meta.url);
const policy = await readFile(
  new URL(
    "../../backend/features/conversation/reply-prompt.md",
    import.meta.url,
  ),
  "utf8",
);
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
};
// GitHub Pages serves a repository under its name, not at the root.
const server = createServer(async (req, res) => {
  const file = req.url.replace(/^\/advdesk\//, "") || "index.html";
  try {
    const body = await readFile(new URL(file, root));
    res.setHeader("Content-Type", types[extname(file)] || "text/plain");
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((resolve) => server.listen(3021, "127.0.0.1", resolve));
const home = "http://127.0.0.1:3021/advdesk/";
const KEY = "fictional-key-for-tests";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const { defaultBrowserType: _type, ...phone } = devices["iPhone 13"];
  const context = await browser.newContext(phone);
  await context.addInitScript(() =>
    localStorage.setItem(
      "advdesk-preferences",
      JSON.stringify({ voice: false, motion: true }),
    ),
  );
  const outside = [];
  const requests = [];
  let next = { status: 200 };
  await context.route(
    (url) => url.origin !== new URL(home).origin,
    async (route) => {
      const request = route.request();
      const { host } = new URL(request.url());
      const cors = {
        "access-control-allow-origin": "*",
        "access-control-allow-headers": "*",
      };
      if (
        !["generativelanguage.googleapis.com", "api.anthropic.com"].includes(
          host,
        )
      ) {
        outside.push(request.url());
        return route.abort();
      }
      if (request.method() === "OPTIONS")
        return route.fulfill({ status: 204, headers: cors });
      requests.push({
        url: request.url(),
        headers: request.headers(),
        body: request.postDataJSON(),
      });
      const { status, error } = next;
      next = { status: 200 };
      const reply = `Reply ${requests.length}. When did it happen?`;
      await route.fulfill({
        status,
        headers: cors,
        json: error
          ? [{ error: { code: status, message: error } }]
          : host === "api.anthropic.com"
            ? {
                id: "msg_1",
                type: "message",
                role: "assistant",
                model: "claude-opus-5-5",
                content: [{ type: "text", text: reply }],
                stop_reason: "end_turn",
                usage: { input_tokens: 1, output_tokens: 1 },
              }
            : {
                choices: [
                  { message: { content: reply }, finish_reason: "stop" },
                ],
              },
      });
    },
  );
  const page = await context.newPage();
  const problems = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => {
    if (/Content Security Policy/i.test(message.text()))
      problems.push(message.text());
  });
  const send = async (text) => {
    await page.locator("#message").fill(text);
    await page.locator('.composer button[type="submit"]').click();
  };
  const reply = (n) =>
    page.getByText(`Reply ${n}. When did it happen?`).waitFor();
  await page.goto(home);

  // Without a key nothing is sent; saving one answers the waiting message.
  await page.locator("#new-matter").click();
  await send("A bike hit my car.");
  await page.locator("dialog#model-key[open]").waitFor();
  assert.equal(requests.length, 0);
  await page.locator("#model-key-value").fill(KEY);
  await page.getByRole("button", { name: "Save key" }).click();
  await reply(1);
  const [first] = requests;
  assert.equal(
    first.url,
    "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
  );
  assert.equal(first.headers.authorization, `Bearer ${KEY}`);
  assert.equal(first.body.model, "gemini-3.5-flash");
  // The same prompt as the server version.
  assert.deepEqual(first.body.messages, [
    { role: "system", content: policy },
    { role: "user", content: "A bike hit my car." },
  ]);

  // Photos reach the model and survive a reload, as does the conversation.
  await page.locator("#attach-input").setInputFiles({
    name: "scratch.png",
    mimeType: "image/png",
    buffer: await page.screenshot(),
  });
  await page.locator(".pending-photos img").waitFor();
  await send("Here is the scratch.");
  await reply(2);
  const parts = requests[1].body.messages.at(-1).content;
  assert.match(
    parts.find((part) => part.type === "image_url").image_url.url,
    /^data:image\/jpeg;base64,/,
  );
  await page.reload();
  await reply(2);
  const width = () =>
    page
      .locator(".turn-photos img")
      .evaluate(async (img) => (await img.decode(), img.naturalWidth));
  assert.ok((await width()) > 0);
  assert.equal(requests.length, 2);
  // The newest reply and the message box stay on a phone screen.
  for (const target of [
    page.getByText("Reply 2. When did it happen?"),
    page.locator(".composer"),
  ]) {
    const box = await target.boundingBox();
    const { height } = page.viewportSize();
    assert.ok(box.y >= 0 && box.y + box.height <= height);
  }

  // A rejected key says so, in words that fit this version.
  next = { status: 400, error: "Please pass a valid API key" };
  await send("It was yesterday.");
  await page.getByText("Your model key was rejected.").waitFor();
  await page.locator("#retry-ai").click();
  await reply(4);

  // The page cannot send anything to another site, and never shows the key again.
  const blocked = await page.evaluate(() =>
    fetch("https://example.com/collect", { method: "POST", body: "x" }).then(
      () => false,
      () => true,
    ),
  );
  assert.ok(blocked);
  assert.deepEqual(outside, []);
  assert.ok(problems.splice(0).every((text) => text.includes("example.com")));
  await page.locator("#back").click();
  await page.locator("#model-key-card").click();
  assert.equal(await page.locator("#model-key-value").inputValue(), "");
  assert.ok(!(await page.content()).includes(KEY));

  // Without "Remember", the key is not kept beyond the tab. Claude works too.
  await page.locator("#model-key-provider").selectOption("claude");
  await page.locator("#model-key-value").fill(KEY);
  await page.getByLabel("Remember on this device").uncheck();
  await page.getByRole("button", { name: "Save key" }).click();
  assert.equal(
    await page.evaluate(() => localStorage.getItem("advdesk-model-key")),
    null,
  );
  await page.locator("#resume-conversation").click();
  await send("In Ranchi.");
  await reply(5);
  assert.equal(requests[4].headers.authorization, `Bearer ${KEY}`);
  assert.equal(requests[4].body.system[0].text, policy);

  // Removing the key and starting again leave nothing behind.
  await page.locator("#back").click();
  await page.locator("#model-key-card").click();
  await page.getByRole("button", { name: "Remove key" }).click();
  await page.getByText("Add your model key").waitFor();
  await page.locator("#new-matter").click();
  await page.locator("#new-conversation-confirm").click();
  const left = await page.evaluate(async () => {
    const database = await new Promise((resolve) => {
      const request = indexedDB.open("advdesk", 1);
      request.onsuccess = () => resolve(request.result);
    });
    const count = await new Promise((resolve) => {
      const request = database
        .transaction("sessions")
        .objectStore("sessions")
        .count();
      request.onsuccess = () => resolve(request.result);
    });
    return [count, sessionStorage.getItem("advdesk-model-key")];
  });
  assert.deepEqual(left, [0, null]);
  assert.deepEqual(problems, []);
  console.log(
    "GitHub Pages browser checks passed: own key, shared prompt, photos, reload, rejected key, blocked requests, Claude, removal and phone layout.",
  );
} finally {
  await browser.close();
  server.close();
}
