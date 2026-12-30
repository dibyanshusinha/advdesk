/** Browser regressions for conversation-only typed and voice chat. */
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { join } from "node:path";
process.env.ADVDESK_CONVERSATION_PORT = "3019";
process.env.ADVDESK_INTAKE_DATABASE = ":memory:";
const { createApp } = await import("../../backend/app.js");
const { englishLabels, hindiLabels } =
  await import("../../backend/features/conversation/matter-language.js");
const app = await createApp();
let failNext = false,
  slowNext = false;
app.locals.converse = async () => {
  if (slowNext) {
    slowNext = false;
    await new Promise((resolve) => setTimeout(resolve, 1500));
    return { reply: "Reply that arrived after the reload." };
  }
  if (failNext) {
    failNext = false;
    throw new Error("Fictional service failure");
  }
  return { reply: "Keep the payment record. What delivery date was agreed?" };
};
app.locals.prepareMatter = async ({ turns }) => ({
  matter: `MATTER\nUnpaid delivery\n\nCLIENT\nName: To be filled in\n\nWHAT HAPPENED\n- ${turns.length} messages\n\nADVOCATE NEEDED\nPractice: Job and labour\nCity: Ranchi\nState: Jharkhand\nRequest: Help is needed with unpaid wages.`,
});
// Stands in for the model: the fixed words change language, the rest is marked.
let failTranslation = false;
app.locals.translateMatter = async ({ text, to }) => {
  if (failTranslation) throw new Error("Fictional translation failure");
  return {
    matter:
      to === "hindi"
        ? hindiLabels(englishLabels(text)).replace("Unpaid", "बकाया")
        : englishLabels(text).replace("बकाया", "Unpaid"),
    missing: [],
  };
};
const server = await new Promise((resolve) => {
  const value = app.listen(3019, "127.0.0.1", () => resolve(value));
});
let browser;
try {
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext();
  await context.addInitScript(() =>
    localStorage.setItem(
      "advdesk-preferences",
      JSON.stringify({ voice: false, motion: true }),
    ),
  );
  // Source files and retained private data must stay inaccessible in both serving modes.
  const { fileURLToPath } = await import("node:url");
  for (const relative of [
    "backend/server.js",
    "db/intake-sessions.js",
    "env/.env.example",
  ]) {
    const absolute = fileURLToPath(
      new URL(`../../${relative}`, import.meta.url),
    );
    for (const path of [`/${relative}`, `/@fs${absolute}`]) {
      const response = await context.request.get(
        `http://127.0.0.1:3019${path}`,
      );
      assert.ok(
        [403, 404].includes(response.status()),
        `Private path exposed: ${path}`,
      );
    }
  }
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("http://127.0.0.1:3019");
  await page.locator("#new-matter").click();
  // The language comes first.
  await page
    .locator("#choose-language")
    .getByRole("button", { name: "English" })
    .click();
  async function send(text) {
    await page.locator("#message").fill(text);
    const response = page.waitForResponse(
      (r) =>
        r.url().endsWith("/api/conversation") &&
        r.request().method() === "POST",
    );
    await page
      .locator("#message-form")
      .evaluate((form) => form.requestSubmit());
    return response;
  }
  assert.equal((await send("I paid a supplier 8000.")).status(), 200);
  await page.waitForFunction(
    () =>
      JSON.parse(sessionStorage.getItem("advdesk-conversation"))
        .serverRevision === 1,
  );
  assert.equal((await send("Delivery was promised yesterday.")).status(), 200);
  await page.waitForFunction(
    () =>
      JSON.parse(sessionStorage.getItem("advdesk-conversation"))
        .serverRevision === 2,
  );
  assert.equal(await page.locator("#conversation").isVisible(), true);
  assert.equal(
    await page
      .locator("#attach-evidence, #finish, #review, #conclusion, #bottom-nav")
      .count(),
    0,
  );

  // Corrections regenerate replies without navigating to an intake/review screen.
  await page.locator(".turn.user .turn-menu summary").first().click();
  await page
    .getByRole("button", { name: "Edit statement", exact: true })
    .first()
    .click();
  await page.locator("#edit-text").fill("Correction: I paid 9500.");
  await page
    .getByRole("button", { name: "Save correction", exact: true })
    .click();
  await page.waitForFunction(
    () =>
      JSON.parse(sessionStorage.getItem("advdesk-conversation"))
        .serverRevision === 3,
  );
  await page.reload();
  await page.locator("#conversation").waitFor({ state: "visible" });
  await page.waitForFunction(() =>
    document
      .querySelector("#chat")
      .textContent.includes("Correction: I paid 9500."),
  );
  assert.match(await page.locator("#chat").innerText(), /delivery date/);

  // A failed response keeps the accepted message and retries the same revision.
  failNext = true;
  assert.equal((await send("What should I write to them?")).status(), 503);
  await page.locator("#retry-ai").waitFor({ state: "visible" });
  await page.locator("#retry-ai").click();
  await page.waitForFunction(
    () =>
      JSON.parse(sessionStorage.getItem("advdesk-conversation"))
        .serverRevision === 4,
  );
  await page.locator("#retry-ai").waitFor({ state: "hidden" });

  // Reloading while a reply is being prepared still shows that reply afterwards.
  slowNext = true;
  await page.locator("#message").fill("Question just before a reload");
  const sent = page.waitForRequest(
    (r) => r.url().endsWith("/api/conversation") && r.method() === "POST",
  );
  await page.locator("#message-form").evaluate((form) => form.requestSubmit());
  await sent;
  await page.reload();
  await page.waitForFunction(() =>
    document
      .querySelector("#chat")
      .textContent.includes("Reply that arrived after the reload."),
  );
  await page.waitForFunction(
    () =>
      JSON.parse(sessionStorage.getItem("advdesk-conversation"))
        .serverRevision === 5,
  );

  // Playing a message, opening a menu or going Home while waiting keeps the reply.
  slowNext = true;
  const waited = send("Question while I replay a message");
  await page.locator("#voice-state").filter({ hasText: "Thinking" }).waitFor();
  await page.getByRole("button", { name: "Play message" }).first().click();
  await page.locator(".turn-menu summary").first().click();
  await page.locator(".turn-menu summary").first().click();
  await page.locator("#back").click();
  await page.locator("#resume-conversation").click();
  assert.equal((await waited).status(), 200);
  await page.waitForFunction(
    () =>
      JSON.parse(sessionStorage.getItem("advdesk-conversation"))
        .serverRevision === 6 &&
      document
        .querySelector("#chat")
        .textContent.split("Reply that arrived after the reload.").length === 3,
  );

  // Another tab changes the revision: retain both versions until the user chooses.
  await page.evaluate(async () => {
    const saved = JSON.parse(sessionStorage.getItem("advdesk-conversation"));
    await fetch("/api/conversation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sessionId: saved.sessionId,
        requestId: crypto.randomUUID(),
        expectedRevision: saved.serverRevision,
        turns: [
          ...saved.turns,
          { role: "user", content: "Message from another tab" },
        ],
      }),
    });
  });
  assert.equal((await send("My local continuation")).status(), 409);
  await page.locator("#revision-conflict").waitFor({ state: "visible" });
  assert.match(
    await page.locator("#conflict-saved").textContent(),
    /another tab/,
  );
  await page.locator("#conflict-load").click();
  await page.waitForFunction(
    () =>
      JSON.parse(sessionStorage.getItem("advdesk-conversation"))
        .serverRevision === 7,
  );
  assert.match(await page.locator("#chat").innerText(), /another tab/);
  assert.equal(
    await page.locator("#voice-state").textContent(),
    "Tap to speak",
  );
  await page.locator("#back").click();
  await page.locator("#resume-conversation").click();
  assert.equal(await page.locator("#conversation").isVisible(), true);
  await page.screenshot({
    path: join(tmpdir(), "advdesk-conversation-only.png"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  assert.equal(await page.locator("#message").isVisible(), true);
  await page.screenshot({
    path: join(tmpdir(), "advdesk-conversation-only-mobile.png"),
    fullPage: true,
  });
  // The matter brief can be corrected, survives a reload, prints alone and says when
  // the conversation has moved on.
  const brief = page.locator("#matter-text");
  await page.locator("#open-matter").click();
  const document = page.locator(".matter-paper .matter-document");
  await document.getByRole("heading", { name: "WHAT HAPPENED" }).waitFor();
  assert.equal(await document.locator("mark").textContent(), "To be filled in");
  await page.locator("#matter-edit").click();
  await brief.fill(
    (await brief.inputValue()).replace("To be filled in", "Asha Kumari"),
  );
  await page.locator("#matter-edit").click();
  assert.match(await document.innerText(), /Name: Asha Kumari/);
  // The Hindi version follows a correction made in English, and the other way round.
  const matched = () =>
    page.locator("#matter-status").filter({ hasText: "Check every" }).waitFor();
  const version = (name) =>
    page
      .locator(".matter-paper")
      .getByRole("button", { name, exact: true })
      .click();
  await matched();
  await version("हिन्दी");
  await document.getByRole("heading", { name: "क्या हुआ" }).waitFor();
  assert.match(await document.innerText(), /बकाया[\s\S]*नाम: Asha Kumari/);
  await page.locator("#matter-edit").click();
  await brief.fill(
    (await brief.inputValue()).replace("Asha Kumari", "Asha Kumari Devi"),
  );
  // If the other version cannot be updated, the outdated one is not sent.
  failTranslation = true;
  await page.locator("#matter-edit").click();
  await page
    .locator("#matter-status")
    .filter({ hasText: "Only the corrected Hindi" })
    .waitFor();
  assert.equal(
    await page.locator(".matter-print .matter-version-print").count(),
    1,
  );
  assert.equal(await page.locator("#matter-advocates").count(), 0);
  failTranslation = false;
  await page.locator("#matter-match").click();
  await matched();
  assert.equal(
    await page.locator(".matter-print .matter-version-print").count(),
    2,
  );
  await version("English");
  assert.match(
    await document.innerText(),
    /Unpaid[\s\S]*Name: Asha Kumari Devi/,
  );
  // Only the finished matter leads to advocates, and only what the link needs goes along.
  const link = new URL(
    await page.locator("#matter-advocates").evaluate((a) => a.href),
  );
  assert.equal(link.pathname, "/advocates/");
  assert.deepEqual(
    [...new URLSearchParams(link.hash.split("?")[1]).values()],
    [
      "Job and labour",
      "Ranchi, Jharkhand",
      "Help is needed with unpaid wages.",
      "",
    ],
  );
  await page.screenshot({
    path: join(tmpdir(), "advdesk-matter-mobile.png"),
    fullPage: true,
  });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  // The short version is sent first; the full matter is a choice.
  const printed = page.locator(".matter-print");
  await page.emulateMedia({ media: "print" });
  assert.match(await printed.innerText(), /Help is needed with unpaid wages/);
  assert.doesNotMatch(await printed.innerText(), /Asha Kumari/);
  await page.emulateMedia({ media: "screen" });
  await page.getByLabel("Full matter").check();
  await page.emulateMedia({ media: "print" });
  assert.match(
    await page.locator(".matter-print").innerText(),
    /CONFIDENTIAL[\s\S]*Asha Kumari[\s\S]*गोपनीय[\s\S]*Asha Kumari/,
  );
  assert.equal(await page.locator(".matter-screen").isVisible(), false);
  assert.equal(await page.locator(".toolbar").isVisible(), false);
  await page.pdf({ path: join(tmpdir(), "advdesk-matter.pdf") });
  await page.emulateMedia({ media: "screen" });
  await page.reload();
  await page.locator("#open-matter").click();
  assert.match(await document.innerText(), /Asha Kumari/);
  await page.locator("#back").click();
  assert.equal((await send("They called me again.")).status(), 200);
  await page.locator("#open-matter").click();
  await page
    .locator("#matter-status")
    .filter({ hasText: "said more" })
    .waitFor();
  await page.locator("#matter-rewrite").click();
  await page
    .locator("#matter-status")
    .filter({ hasText: "Check every" })
    .waitFor();
  assert.doesNotMatch(await document.innerText(), /Asha Kumari/);
  await page.locator("#matter-back").click();
  // Starting a new conversation asks first, then deletes the old one on the server.
  const previousId = await page.evaluate(
    () => JSON.parse(sessionStorage.getItem("advdesk-conversation")).sessionId,
  );
  await page.locator("#back").click();
  await page.locator("#new-matter").click();
  await page.locator("#new-conversation").waitFor({ state: "visible" });
  await page.locator("#new-conversation-cancel").click();
  assert.equal(
    (
      await context.request.get(
        `http://127.0.0.1:3019/api/conversation/session/${previousId}`,
      )
    ).status(),
    200,
  );
  await page.locator("#new-matter").click();
  const deleted = page.waitForResponse(
    (r) => r.request().method() === "DELETE",
  );
  await page.locator("#new-conversation-confirm").click();
  assert.equal((await deleted).status(), 204);
  await page
    .locator("#choose-language")
    .getByRole("button", { name: "English" })
    .click();
  assert.equal(await page.locator(".turn.user").count(), 0);
  assert.equal(await page.locator("#open-matter").isVisible(), false);
  assert.equal(await brief.count(), 0);
  assert.equal(
    (
      await context.request.get(
        `http://127.0.0.1:3019/api/conversation/session/${previousId}`,
      )
    ).status(),
    410,
  );
  const voiceContext = await browser.newContext();
  await voiceContext.addInitScript(() => {
    localStorage.setItem(
      "advdesk-preferences",
      JSON.stringify({
        voice: false,
        motion: true,
        updates: true,
        name: "",
        seen: [],
      }),
    );
    window.SpeechRecognition = class {
      constructor() {
        window.testRecognition = this;
      }
      start() {}
      abort() {}
    };
    Object.defineProperty(window, "speechSynthesis", {
      value: {
        cancel() {},
        speak(utterance) {
          queueMicrotask(() => utterance.onend?.());
        },
      },
    });
  });
  const voice = await voiceContext.newPage();
  await voice.goto("http://127.0.0.1:3019");
  await voice.locator("#new-matter").click();
  await voice
    .locator("#choose-language")
    .getByRole("button", { name: "English" })
    .click();
  await voice.locator("#microphone").click();
  await voice.locator("#consent-start").click();
  await voice.waitForFunction(
    () =>
      window.testRecognition &&
      document.getElementById("microphone").getAttribute("aria-pressed") ===
        "true",
  );
  await voice.evaluate(() => {
    const interim = [{ transcript: "I paid eight thousand" }];
    interim.isFinal = false;
    window.testRecognition.onresult({ resultIndex: 0, results: [interim] });
  });
  assert.equal(
    await voice.locator("#live-transcript").textContent(),
    "I paid eight thousand",
  );
  assert.equal(
    await voice.evaluate(
      () =>
        JSON.parse(sessionStorage.getItem("advdesk-conversation")).turns.length,
    ),
    0,
  );
  await voice.evaluate(() => {
    const final = [{ transcript: "I paid 8000." }];
    final.isFinal = true;
    const event = { resultIndex: 0, results: [final] };
    window.testRecognition.onresult(event);
    window.testRecognition.onresult(event);
  });
  const voiceResponse = voice.waitForResponse((r) =>
    r.url().endsWith("/api/conversation"),
  );
  await voice.locator("#microphone").click();
  await voice.locator("#send-answer").click();
  assert.equal((await voiceResponse).status(), 200);
  await voice.waitForFunction(
    () =>
      JSON.parse(sessionStorage.getItem("advdesk-conversation"))
        .serverRevision === 1,
  );
  assert.deepEqual(
    await voice.evaluate(() =>
      JSON.parse(sessionStorage.getItem("advdesk-conversation"))
        .turns.filter((turn) => turn.role === "user")
        .map((turn) => turn.content),
    ),
    ["I paid 8000."],
  );
  await voice.evaluate(() => {
    const late = [{ transcript: "Late duplicate" }];
    late.isFinal = true;
    window.testRecognition.onresult({ resultIndex: 1, results: [late, late] });
  });
  assert.deepEqual(
    await voice.evaluate(() =>
      JSON.parse(sessionStorage.getItem("advdesk-conversation"))
        .turns.filter((turn) => turn.role === "user")
        .map((turn) => turn.content),
    ),
    ["I paid 8000."],
  );
  await voiceContext.close();

  // Languages: listening, the reading voice and the reply all follow the choice.
  const languageContext = await browser.newContext();
  // Stands in for the real voice, which would download its models.
  await languageContext.route("**/voice/worker.js", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: `self.onmessage = ({ data: { type, id, bundle } }) => {
        if (type === "load") {
          postMessage({ type: "progress", loaded: 1, total: 4 });
          // Slower than the 3.5 s pause that ends a spoken turn, so the English reply waits.
          setTimeout(() => postMessage({ type: "ready" }), bundle.url.includes("hindi") ? 100 : 5000);
        }
        if (type !== "speak") return;
        postMessage({ type: "audio", id, data: new Float32Array(4800) });
        postMessage({ type: "end", id, speed: 2 });
      };`,
    }),
  );
  await languageContext.addInitScript(() => {
    window.recognitions = [];
    window.downloads = [];
    window.clips = [];
    const get = window.fetch;
    window.fetch = (url, ...rest) => {
      if (String(url).endsWith(".wav")) window.clips.push(String(url));
      return get(url, ...rest);
    };
    // Keep what the stand-in voice is asked to say.
    const said = [];
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (message, ...rest) {
      if (message.type === "load") window.downloads.push(message.bundle.url);
      if (message.type === "speak") {
        said.push(message.text);
        localStorage.setItem("test-said", JSON.stringify(said));
      }
      return post.call(this, message, ...rest);
    };
    window.SpeechRecognition = class {
      start() {
        window.recognitions.push(this.lang);
        window.testRecognition = this;
      }
      abort() {}
    };
    window.browserSpoke = [];
    Object.defineProperty(window, "speechSynthesis", {
      value: {
        cancel() {},
        getVoices: () => [],
        speak(utterance) {
          window.browserSpoke.push([utterance.lang, utterance.text]);
          setTimeout(() => utterance.onend?.(), 20);
        },
      },
    });
  });
  const spoken = await languageContext.newPage();
  spoken.on("pageerror", (error) => errors.push(error.message));
  await spoken.goto("http://127.0.0.1:3019");
  await spoken.locator("#new-matter").click();
  await spoken
    .locator("#choose-language")
    .getByRole("button", { name: "हिन्दी" })
    .click();
  if (process.env.ADVDESK_SCREENSHOTS) {
    await spoken.setViewportSize({ width: 390, height: 844 });
    await spoken.screenshot({
      path: `${process.env.ADVDESK_SCREENSHOTS}/voice-phone.png`,
    });
    await spoken.setViewportSize({ width: 1280, height: 800 });
    await spoken.screenshot({
      path: `${process.env.ADVDESK_SCREENSHOTS}/voice-desktop.png`,
    });
  }
  await spoken.locator("#microphone").click();
  if (process.env.ADVDESK_SCREENSHOTS)
    await spoken.screenshot({
      path: `${process.env.ADVDESK_SCREENSHOTS}/voice-consent.png`,
    });
  // The box is short, in the chosen language, with the full details folded away.
  const box = spoken.locator("#voice-consent");
  await box.getByText("जैसे गूगल").waitFor();
  assert.equal(await box.locator("details").getAttribute("open"), null);
  await box.locator("summary").click();
  await box.getByText("मिटा दी जाती है").waitFor();
  await spoken.waitForFunction(() =>
    window.clips.some((url) => url.endsWith("/voice/notice-hindi.wav")),
  );
  // Choosing to type stops the notice; the orb brings the box back.
  await box.locator("#consent-cancel").click();
  await spoken.getByText("बोलने के लिए दबाएँ").waitFor();
  await spoken.getByPlaceholder("यहाँ लिखें…").waitFor();
  await spoken.locator("#microphone").click();
  // Nothing is downloaded until the language is settled.
  assert.deepEqual(await spoken.evaluate(() => window.downloads), []);
  await spoken.locator("#consent-start").click();
  assert.equal(await spoken.evaluate(() => window.downloads.length), 1);
  // The greeting is read in Hindi, then listening starts by itself.
  await spoken.waitForFunction(() => window.recognitions.length === 1);
  // Changing the language while listening keeps what was already said.
  await spoken.evaluate(() => {
    const final = [{ transcript: "मेरा phone चोरी हो गया" }];
    final.isFinal = true;
    window.testRecognition.onresult({ resultIndex: 0, results: [final] });
  });
  const languageReply = spoken.waitForRequest(
    (r) => r.url().endsWith("/api/conversation") && r.method() === "POST",
  );
  // The language can be changed in Settings, even while listening.
  await spoken.locator("#open-settings").click();
  await spoken
    .locator("#language")
    .getByRole("button", { name: "English" })
    .click();
  await spoken.locator("#settings-done").click();
  const languageBody = (await languageReply).postDataJSON();
  assert.equal(languageBody.language, "english");
  assert.equal(languageBody.turns[0].content, "मेरा phone चोरी हो गया");
  const state = spoken.locator("#voice-state");
  // The reply waits for the English voice, then listening starts again.
  await spoken.getByRole("progressbar", { name: "Voice loading" }).waitFor();
  await state.filter({ hasText: "Tap to speak" }).waitFor();
  assert.equal(await spoken.locator("#interrupt").isVisible(), false);
  await spoken.waitForFunction(() => window.recognitions.length === 3);
  assert.deepEqual(await spoken.evaluate(() => window.recognitions), [
    "hi-IN",
    "en-IN",
    "en-IN",
  ]);
  // Hindi script is read by its own model.
  await spoken.getByLabel("Play message").nth(1).click();
  await state.filter({ hasText: "Speaking…" }).waitFor();
  await state.filter({ hasText: "Tap to speak" }).waitFor();
  // Everything was said by the own voice, the greeting from its clip.
  const said = await spoken.evaluate(() =>
    JSON.parse(localStorage.getItem("test-said")),
  );
  assert.deepEqual(said, [
    "Keep the payment record. What delivery date was agreed?",
    "मेरा फ़ोन चोरी हो गया",
  ]);
  assert.equal(await spoken.evaluate(() => window.browserSpoke.length), 0);
  await languageContext.close();
  assert.deepEqual(errors, []);
  console.log(
    "Conversation browser checks passed: typed multi-turn chat, no upload/review UI, corrections, reload, retry, revision conflicts, resume, matter brief, mobile layout and voice lifecycle.",
  );
} finally {
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
  await app.locals.close();
}
