/** Browser regression for the joined site: one address, one header, client and advocate sides. */
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { createDirectoryStore } from "../../db/advocate-directory.js";
import { openLocal } from "../../db/directory-database.js";
import {
  addTestAdvocates,
  TEST_PASSWORD,
} from "../../backend/features/directory/test-advocates.js";

const PORT = 3022;
const DIRECTORY_PORT = 3023;
const { hindiLabels } =
  await import("../../backend/features/conversation/matter-language.js");
process.env.ADVDESK_CONVERSATION_PORT = String(PORT);
process.env.ADVDESK_DIRECTORY_PORT = String(DIRECTORY_PORT);
process.env.ADVDESK_INTAKE_DATABASE = ":memory:";
const { createApp } = await import("../../backend/app.js");
const { createDirectoryApp } = await import("../../backend/directory-app.js");

const database = await openLocal("memory://");
await addTestAdvocates(database, await createDirectoryStore(database));
const directory = await createDirectoryApp({
  config: { port: DIRECTORY_PORT, adminKey: "a-long-test-admin-key" },
  database,
});
const app = await createApp();
app.locals.converse = async () => ({
  reply: "An inherited gun is a better starting point. Where are you now?",
});
app.locals.translateMatter = async ({ text }) => ({
  matter: hindiLabels(text),
  missing: [],
});
app.locals.prepareMatter = async () => ({
  matter:
    "MATTER\nAccidental injury\n\nCLIENT\nName: To be filled in\n\nADVOCATE NEEDED\nPractice: Criminal defence\nCity: Ranchi\nState: Jharkhand\nRequest: Help is needed with a criminal matter.",
});
const listen = (server, port) =>
  new Promise((resolve) => {
    const value = server.listen(port, "127.0.0.1", () => resolve(value));
  });
const servers = [
  await listen(app, PORT),
  await listen(directory, DIRECTORY_PORT),
];
const home = `http://127.0.0.1:${PORT}/`;
// Set to a folder to keep screenshots of each step.
const shots = process.env.ADVDESK_SCREENSHOTS;
let browser;
try {
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const errors = [];
  for (const [name, viewport] of Object.entries({
    phone: { width: 390, height: 844 },
    desktop: { width: 1280, height: 860 },
  })) {
    const context = await browser.newContext({
      viewport,
      deviceScaleFactor: 2,
    });
    // Do not download the voice models in a test.
    await context.route("https://huggingface.co/**", (route) => route.abort());
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    page.on("pageerror", (error) => errors.push(error.message));
    const shoot = async (step) => {
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        `${step} must fit the ${name}`,
      );
      if (shots)
        await page.screenshot({
          path: `${shots}/${name}-${step}.png`,
          animations: "allow",
        });
    };
    const header = (link) =>
      page.locator(".site-header").getByRole("link", { name: link });

    // A client goes from the interview to the advocates and back at one address.
    await page.goto(home);
    await page.getByRole("link", { name: /create your profile/ }).waitFor();
    await shoot("1-home");
    await page.locator("#new-matter").click();
    await page
      .locator("#choose-language")
      .getByRole("button", { name: "English" })
      .click();
    await page.locator("#message").fill("It was my late grandfather's gun.");
    await page.getByRole("button", { name: "Send reply" }).click();
    await page.locator("#open-matter").waitFor();
    await shoot("2-conversation");
    for (const state of ["processing", "listening"]) {
      await page.evaluate((value) => {
        const orb = document.querySelector("#microphone");
        orb.dataset.state = value;
        orb.firstChild.dataset.wave = value === "listening" ? 0.6 : 0.25;
      }, state);
      await page.waitForTimeout(100);
      await shoot(`3-${state}`);
    }
    await page.locator("#open-matter").click();
    await page.locator("#matter-advocates").click();
    await page.getByRole("button", { name: "Send request" }).first().waitFor();
    assert.equal(page.url(), `${home}advocates/#case`);
    assert.equal(context.pages().length, 1);
    await shoot("4-advocates");
    await page.getByRole("button", { name: "Send request" }).first().click();
    await page.getByLabel(/^Your name/).fill("Client Example");
    await page.getByLabel("Your phone number").fill("98000 11111");
    await page.getByLabel("Your email").fill(`${name}@example.test`);
    await page.getByLabel("Password").fill("correct horse battery");
    await page.getByLabel(/I agree/).check();
    await shoot("4b-request");
    await page.getByRole("button", { name: "Send request" }).click();
    await page.getByText("Waiting for an answer until").waitFor();
    await page.getByRole("link", { name: /Back to your matter/ }).click();
    await page.locator("#matter-advocates").waitFor();
    assert.equal(page.url(), home);
    await shoot("5-matter");
    await header("My requests").click();
    await page.getByText("Waiting for an answer until").waitFor();

    // The client logs out, and an advocate logs in on the same page.
    await page.getByText("Your account", { exact: true }).click();
    await page.getByRole("button", { name: "Log out" }).click();
    await page.getByRole("heading", { name: "Log in" }).waitFor();
    await header("Log in").waitFor();
    await shoot("6-client-log-in");
    await page.getByRole("link", { name: "Advocate" }).click();
    await page.getByText("See requests from clients").waitFor();
    await shoot("6-log-in");
    await page.getByLabel("Your email").fill("test.advocate001@example.com");
    await page.getByLabel("Password").fill(TEST_PASSWORD);
    await page.getByRole("button", { name: "Log in" }).click();
    await page.getByRole("button", { name: "Settings" }).waitFor();
    await shoot("7-account");
    await header("AdvDesk").click();
    await header("My account").waitFor();
    await header("My account").click();
    await page.getByRole("button", { name: "Settings" }).click();
    await page.getByRole("button", { name: "Log out" }).click();
    await header("Log in").waitFor();
    // A client who logs in again finds the request they sent.
    await page.getByRole("link", { name: "Client" }).click();
    await page.getByText("See the answers to your requests").waitFor();
    await page.getByLabel("Your email").fill(`${name}@example.test`);
    await page.getByLabel("Password").fill("correct horse battery");
    await page.getByRole("button", { name: "Log in" }).click();
    await page.getByText("Waiting for an answer until").waitFor();
    await context.close();
  }

  // The administrator's side stays on its own port, and the old address still works.
  const page = await browser.newPage();
  for (const path of ["advocates/admin/", "advocates/api/admin/profiles"])
    assert.equal((await page.request.get(home + path)).status(), 404);
  await page.goto(`http://127.0.0.1:${DIRECTORY_PORT}/admin/`);
  await page.getByLabel("Admin key").waitFor();
  assert.equal(await page.getByRole("link").count(), 0);
  await page.goto(`http://127.0.0.1:${DIRECTORY_PORT}/`);
  await page.waitForURL(`${home}advocates/`);
  assert.deepEqual(errors, []);
  console.log(
    "Joined site browser checks passed: one address and header, interview to advocates and back, advocate login, separate admin, phone and desktop.",
  );
} finally {
  await browser?.close();
  for (const server of servers) {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
  await app.locals.close();
  await directory.locals.close();
}
