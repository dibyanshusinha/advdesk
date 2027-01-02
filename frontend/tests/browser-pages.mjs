/** Browser regressions for the GitHub Pages build: no server, login, locked-down requests. */
import { chromium, devices } from "@playwright/test";
import { languageNote } from "../../backend/features/conversation/language.js";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, rm } from "node:fs/promises";
import { extname } from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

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
/** Add the encrypted API key as the publish workflow does; returns the script's errors. */
function seal(settings) {
  try {
    execFileSync(
      process.execPath,
      [fileURLToPath(new URL("../scripts/seal-key.mjs", import.meta.url))],
      { env: { ...process.env, ...settings }, stdio: "pipe" },
    );
    return "";
  } catch (error) {
    return error.stderr.toString();
  }
}
const loginKey = "My own Key 7";
const access = {
  ADVDESK_PAGES_API_KEY: KEY,
  ADVDESK_PAGES_LOGIN_KEY: loginKey,
};
// Both secrets are needed; any login key is accepted.
assert.match(seal({ ADVDESK_PAGES_API_KEY: KEY }), /ADVDESK_PAGES_LOGIN_KEY/);
assert.equal(seal(access), "");
const published = await readFile(new URL("access.json", root), "utf8");
assert.ok(!published.includes(KEY) && !published.includes(btoa(KEY)));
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

  // Nothing works before the login key, and wrong keys are refused.
  const authorise = async (key) => {
    await page.locator("#login-key").fill(key);
    await page.getByRole("button", { name: "Authorise" }).click();
  };
  await page.locator("#login").waitFor();
  assert.equal(await page.locator("#message").count(), 0);
  await authorise(loginKey.toLowerCase());
  await page.getByText("That access key is not right.").waitFor();
  // A phone keyboard may add a space at the end.
  await authorise(`${loginKey} `);
  await page.locator("#new-matter").click();
  await page
    .locator("#choose-language")
    .getByRole("button", { name: "English" })
    .click();
  await send("A bike hit my car.");
  await reply(1);
  const [first] = requests;
  assert.equal(
    first.url,
    "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
  );
  assert.equal(first.headers.authorization, `Bearer ${KEY}`);
  assert.equal(first.body.model, "gemini-3.5-flash");
  // The same prompt as the server version, with the chosen language.
  assert.deepEqual(first.body.messages, [
    { role: "system", content: policy + languageNote("english") },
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
  await page.getByText("The provider rejected this page's API key.").waitFor();
  await page.locator("#retry-ai").click();
  await reply(4);

  // The page cannot send anything to another site, and keeps neither key in readable storage.
  const blocked = await page.evaluate(() =>
    fetch("https://example.com/collect", { method: "POST", body: "x" }).then(
      () => false,
      () => true,
    ),
  );
  assert.ok(blocked);
  assert.deepEqual(outside, []);
  assert.ok(problems.splice(0).every((text) => text.includes("example.com")));
  const readable = await page.evaluate(() =>
    JSON.stringify([{ ...localStorage }, { ...sessionStorage }]),
  );
  for (const secret of [KEY, loginKey]) assert.ok(!readable.includes(secret));
  assert.ok(!(await page.content()).includes(KEY));

  // The voice worker can fetch its models and start its engine here, despite the policy.
  await context.route("https://huggingface.co/**", (route) =>
    route.fulfill({
      headers: { "access-control-allow-origin": "*" },
      body: route.request().url().endsWith(".json") ? "{}" : "not a model",
    }),
  );
  const engineAnswer = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const worker = new Worker("voice/worker.js");
        worker.onerror = () => resolve("worker blocked");
        worker.onmessage = ({ data }) =>
          data.type === "error" && resolve(data.message);
        worker.postMessage({
          type: "load",
          bundle: {
            url: "https://huggingface.co/test",
            models: { text: "text.onnx" },
            bytes: 11,
          },
        });
      }),
  );
  assert.match(engineAnswer, /protobuf|load model/i);

  // Publishing again, here with Claude, keeps this device signed in.
  assert.equal(
    seal({
      ...access,
      ADVDESK_PAGES_PROVIDER: "claude",
      ADVDESK_PAGES_API_KEY: "fictional-claude-key",
    }),
    "",
  );
  await page.reload();
  await send("In Ranchi.");
  await reply(5);
  assert.equal(
    requests[4].headers.authorization,
    "Bearer fictional-claude-key",
  );
  assert.equal(
    requests[4].body.system[0].text,
    policy + languageNote("english"),
  );

  // The matter brief is written in the page, from the transcript and its photo.
  await page.locator("#open-matter").click();
  await page.locator(".matter-paper .matter-document").waitFor();
  // It offers advocates only if it was built with a directory server.
  assert.equal(
    await page.locator("#matter-advocates").count(),
    process.env.ADVDESK_DIRECTORY_API ? 1 : 0,
  );
  const brief = requests[5].body;
  assert.match(brief.system[0].text, /prepare a matter brief/);
  assert.match(JSON.stringify(brief.messages), /CLIENT: In Ranchi\./);
  assert.ok(brief.messages[0].content.some((part) => part.type === "image"));
  // The Hindi version is a translation of that brief.
  await page.waitForFunction(
    () => !document.querySelector("#matter-edit").disabled,
  );
  assert.match(requests[6].body.system[0].text, /translate a matter brief/);
  await page.locator("#back").click();

  // A new conversation deletes the last one, and logging out forgets the device.
  await page.locator("#back").click();
  await page.locator("#new-matter").click();
  await page.locator("#new-conversation-confirm").click();
  await page
    .locator("#choose-language")
    .getByRole("button", { name: "English" })
    .click();
  await page.locator("#back").click();
  // "Log in" in the header is the separate account, so nothing here may say "Log out".
  assert.equal(await page.getByText("Log out").count(), 0);
  await page.locator("#unauthorise").click();
  await page.locator("#login").waitFor();
  const left = await page.evaluate(async () => {
    const database = await new Promise((resolve) => {
      const request = indexedDB.open("advdesk", 1);
      request.onsuccess = () => resolve(request.result);
    });
    const count = (store) =>
      new Promise((resolve) => {
        const request = database.transaction(store).objectStore(store).count();
        request.onsuccess = () => resolve(request.result);
      });
    return [await count("sessions"), await count("device")];
  });
  assert.deepEqual(left, [0, 0]);

  // Without "Keep this browser authorised", a reload asks again; a replaced login key locks the page.
  await page.getByLabel("Keep this browser authorised").uncheck();
  await authorise(loginKey);
  await page.locator("#new-matter").waitFor();
  await page.reload();
  await authorise(loginKey);
  await page.locator("#new-matter").waitFor();
  assert.equal(seal({ ...access, ADVDESK_PAGES_LOGIN_KEY: "another key" }), "");
  await page.reload();
  await page.locator("#login").waitFor();
  assert.deepEqual(problems, []);
  console.log(
    "GitHub Pages browser checks passed: login, encrypted key, shared prompt, photos, reload, rejected key, blocked requests, Claude, matter brief, unauthorise, replaced login key and phone layout.",
  );
} finally {
  await browser.close();
  server.close();
  await rm(new URL("access.json", root), { force: true });
}
