/** Browser regression for the advocate directory: sign up, verify, be found, step back. */
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { openLocal } from "../../db/directory-database.js";
import { createDirectoryApp } from "../../backend/directory-app.js";

const ADMIN_KEY = "a-long-test-admin-key";
const app = await createDirectoryApp({
  config: { port: 3019, adminKey: ADMIN_KEY },
  database: await openLocal("memory://"),
});
const server = await new Promise((resolve) => {
  const value = app.listen(3019, "127.0.0.1", () => resolve(value));
});
const home = "http://127.0.0.1:3019/";
// Set to a folder to keep screenshots of each step.
const shots = process.env.ADVDESK_SCREENSHOTS;
let browser;
try {
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const errors = [];
  const open = async () => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    return page;
  };
  const shoot = async (page, name) => {
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      `${name} must fit a phone`,
    );
    if (shots)
      await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
  };

  const advocate = await open();
  await advocate.goto(`${home}#advocate`);
  await advocate.getByLabel("Your email").fill("asha@example.test");
  await advocate.getByLabel("Password").fill("correct horse battery");
  await advocate.getByRole("button", { name: "Create account" }).click();
  await advocate.getByRole("heading", { name: "Your profile" }).waitFor();
  const fill = (label, value) => advocate.getByLabel(label).fill(value);
  await fill(/^Name/, "Asha Example");
  await fill("Enrolment number", "JH/123/2009");
  await fill("Date of enrolment", "2009-08-14");
  await fill("Bar association", "Ranchi District Bar Association");
  await fill("Qualifications", "BA, LLB");
  await fill("Office address", "12 Court Road, Ranchi");
  await fill("Office phone", "+91 98765 43210");
  await fill("Office email", "office@example.test");
  await advocate.getByLabel("State Bar Council").selectOption("Jharkhand");
  await advocate.getByLabel("Criminal defence").check();
  await advocate.getByLabel("Motor accident claims").check();
  await fill("Add a city", "Ranchi, Jharkhand");
  await advocate.getByRole("button", { name: "Remove Ranchi" }).waitFor();
  await advocate.getByLabel(/I declare/).check();
  await shoot(advocate, "1-signup");
  await advocate.getByRole("button", { name: "Submit" }).click();
  await advocate.locator("#status[data-status=pending]").waitFor();

  const client = await open();
  // The link the interview app can use later: both choices are already filled in.
  await client.goto(
    `${home}#?${new URLSearchParams({ practice: "Criminal defence", place: "Khunti, Jharkhand" })}`,
  );
  const search = () =>
    client.getByRole("button", { name: "Show advocates" }).click();
  await search();
  await client.getByText("No verified advocate").waitFor();

  const reviewer = await open();
  await reviewer.goto(`${home}#review`);
  await reviewer.getByLabel("Admin key").fill(ADMIN_KEY);
  await reviewer.getByRole("button", { name: "Sign in" }).click();
  await reviewer.getByText("Waiting for you (1)").waitFor();
  await reviewer.getByLabel(/How you checked/).fill("Matched the roll");
  await shoot(reviewer, "2-review");
  await reviewer.getByRole("button", { name: "Verify" }).click();
  await reviewer.getByText("Verified (1)").waitFor();

  await search();
  await client.getByRole("heading", { name: "Asha Example" }).waitFor();
  await client.getByText(/about \d+ km away/).waitFor();
  await shoot(client, "3-search");

  await advocate.reload();
  await advocate.locator("#status[data-status=verified]").waitFor();
  await advocate.getByLabel("I am taking new cases").click();
  await advocate.waitForFunction(
    () => !document.querySelector("#status input").checked,
  );
  await search();
  await client.getByText("No verified advocate").waitFor();

  await advocate.getByText("Delete my account").click();
  await advocate.getByRole("button", { name: "Delete for good" }).click();
  await advocate.getByLabel("Your email").waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Advocate directory browser checks passed: signup, verification, search, not taking cases, deletion and phone layout.",
  );
} finally {
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
  await app.locals.close();
}
