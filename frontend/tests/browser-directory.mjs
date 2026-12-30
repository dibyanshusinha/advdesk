/** Browser regression for the advocate directory: sign up, approve, list for a matter, request, choose. */
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { openLocal } from "../../db/directory-database.js";
import { createDirectoryApp } from "../../backend/directory-app.js";
import { advocateLink } from "../src/shared/advocate-link.js";

const ADMIN_KEY = "a-long-test-admin-key";
const app = await createDirectoryApp({
  config: { port: 3019, adminKey: ADMIN_KEY },
  database: await openLocal("memory://"),
});
const server = await new Promise((resolve) => {
  const value = app.listen(3019, "127.0.0.1", () => resolve(value));
});
const address = "http://127.0.0.1:3019/";
const home = `${address}advocates/`;
// Set to a folder to keep screenshots of each step.
const shots = process.env.ADVDESK_SCREENSHOTS;
let browser;
try {
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const errors = [];
  const open = async (viewport = { width: 390, height: 844 }) => {
    const context = await browser.newContext({
      viewport,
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
      `${name} must fit the screen`,
    );
    if (shots)
      await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
  };

  const advocate = await open();
  await advocate.goto(`${home}`);
  await advocate.getByRole("heading", { name: "Log in" }).waitFor();
  await shoot(advocate, "0-log-in");
  await advocate.getByRole("button", { name: /I am new here/ }).click();
  await advocate.getByLabel("Your email").fill("asha@example.test");
  await advocate.getByLabel("Password").fill("correct horse battery");
  await advocate.getByRole("button", { name: "Create account" }).click();
  await advocate.getByRole("heading", { name: "Your profile" }).waitFor();
  await advocate.getByRole("link", { name: "My account" }).waitFor();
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

  // Without a matter there is no list to browse, only the way back to the interview.
  const client = await open();
  await client.goto(`${home}#case`);
  await client.getByRole("heading", { name: "Start with your case" }).waitFor();
  const fromMatter = (place) =>
    advocateLink(
      home,
      `ADVOCATE NEEDED\nPractice: Criminal defence\nCity: ${place}\nState: Jharkhand\nRequest: Help is needed with a police case.\nSummary: The client needs help with a police case at an early stage.\nAdvocates in the case: A. Rao; Meera Other\n`,
    );
  await client.goto(fromMatter("Khunti"));
  await client.getByText("No verified advocate").waitFor();
  assert.equal(new URL(client.url()).hash, "#case");

  const admin = await open({ width: 1200, height: 800 });
  await admin.goto(`${address}admin/`);
  await admin.getByLabel("Admin key").fill(ADMIN_KEY);
  await shoot(admin, "2-admin-sign-in");
  await admin.getByRole("button", { name: "Sign in" }).click();
  const tab = (name) => admin.getByRole("button", { name }).click();
  await admin.getByRole("button", { name: "New sign-ups (1)" }).waitFor();
  await admin.getByLabel(/How you checked/).fill("Matched the roll");
  await shoot(admin, "3-admin-signups");
  await admin.getByRole("button", { name: "Approve" }).click();
  await admin.getByText("Nobody is waiting for approval.").waitFor();
  await tab("Advocates");
  await admin.getByLabel("Why, for your record").fill("New to the city");
  await admin.getByRole("button", { name: "Boost" }).click();
  await admin.getByText(/Boosted until/).waitFor();
  await tab("Who is shown first");
  await admin.getByLabel("City").fill("Ranchi, Jharkhand");
  await admin.getByLabel("Kind of case").selectOption("Criminal defence");
  await admin.getByRole("button", { name: "Show scores" }).click();
  // 30 for distance, 25 for the boost and 15 for two practice areas.
  await admin.getByRole("cell", { name: "70", exact: true }).waitFor();
  await tab("Find an advocate");
  await admin.getByLabel("City").fill("Ranchi, Jharkhand");
  await shoot(admin, "4-admin-find");
  await admin.getByRole("button", { name: /Road accident/ }).click();
  await admin.getByRole("link", { name: "+91 98765 43210" }).waitFor();
  await shoot(admin, "5-admin-found");

  // A city the matter did not name clearly is asked for.
  await client.goto(fromMatter("Somewhere"));
  await client.getByRole("heading", { name: "Check two things" }).waitFor();
  await client.getByLabel("City").fill("Khunti, Jharkhand");
  await client.getByRole("button", { name: "Show advocates" }).click();
  await client
    .getByRole("heading", { name: /^Advocate A\. E\. \(no\. \d+\)$/ })
    .waitFor();
  await client.getByText(/\d+ km away/).waitFor();
  assert.equal(await client.getByText("98765").count(), 0);
  await shoot(client, "6-list");
  // The browser's Back closes a profile and keeps the list.
  await client.getByRole("button", { name: "View profile" }).click();
  await client.getByText("once you accept a price and pay").waitFor();
  assert.equal(await client.getByText(/Asha|JH\/123/).count(), 0);
  await shoot(client, "7-profile");
  await client.goBack();
  await client.getByRole("button", { name: "Send request" }).click();
  assert.equal(
    await client.getByLabel("What the advocate sees first").inputValue(),
    "The client needs help with a police case at an early stage.",
  );
  const summary = client.getByLabel("What the advocate sees first");
  await summary.fill(`${await summary.inputValue()} Call 98000 11111.`);
  await client.getByText("early stage. Call [hidden].").waitFor();
  await client.getByLabel(/^Your name/).fill("Client Example");
  await client.getByLabel("Your phone number").fill("98000 11111");
  assert.equal(
    await client.getByLabel(/^Advocates who must not get/).inputValue(),
    "A. Rao\nMeera Other",
  );
  // The first request is where a client makes an account.
  await client.getByLabel("Your email").fill("client@example.test");
  await client.getByLabel("Password").fill("correct horse battery");
  await client.getByLabel(/I agree/).check();
  await shoot(client, "8-request");
  await client.getByRole("button", { name: "Send request" }).click();
  await client.getByText("Waiting for an answer until").waitFor();

  await advocate.reload();
  await advocate.getByText("early stage. Call [hidden].").waitFor();
  assert.equal(await advocate.getByText("Client Example").count(), 0);
  await shoot(advocate, "9-advocate-requests");
  await advocate.getByRole("button", { name: "Write a proposal" }).click();
  await fill(
    "How you would handle it",
    "Apply for bail first, then answer the notice.",
  );
  await fill("Your fee, in rupees", "15000");
  await fill("What your fee covers", "Drafting and three hearings");
  await fill("Other costs", "Court fees");
  await fill("How long it may take", "2 to 4 months");
  await advocate.getByLabel(/does not depend on the result/).check();
  await advocate.getByLabel(/pays only through AdvDesk/).check();
  await shoot(advocate, "9b-proposal");
  await advocate.getByRole("button", { name: "Send proposal" }).click();
  await advocate.getByText("Proposal sent.").waitFor();
  await client.reload();
  await client.getByRole("button", { name: /My requests/ }).click();
  await client.getByText("AdvDesk is preparing your final price").waitFor();
  await tab("Requests");
  await admin.getByLabel("Charge for Asha Example, in rupees").fill("5000");
  await shoot(admin, "10b-admin-charge");
  await admin.getByRole("button", { name: "Set", exact: true }).click();
  await admin.getByText("₹20,000").waitFor();
  await client.reload();
  await client.getByRole("button", { name: /My requests/ }).click();
  await client.getByRole("button", { name: "Accept ₹20,000" }).waitFor();
  assert.equal(await client.getByText("15,000").count(), 0);
  // The same requests are there on another device, after logging in.
  const phone = await open();
  await phone.goto(`${home}#requests`);
  await phone.getByLabel("Your email").fill("client@example.test");
  await phone.getByLabel("Password").fill("correct horse battery");
  await shoot(phone, "10a-client-log-in");
  await phone.getByRole("button", { name: "Log in" }).click();
  await phone.getByRole("button", { name: "Accept ₹20,000" }).waitFor();
  await shoot(client, "10-accepted");
  await client.getByRole("button", { name: "Accept ₹20,000" }).click();
  await client.getByLabel("Who is on the other side?").fill("Ravi Example");
  await client
    .getByLabel("Where does the case stand?")
    .selectOption("In court, and I already have an advocate");
  await client.getByText("written consent").waitFor();
  await shoot(client, "10c-conflict-form");
  await client.getByRole("button", { name: /ask for the check/ }).click();
  await client.getByText("You accepted this price").waitFor();
  assert.equal(await client.getByRole("button", { name: /^Pay/ }).count(), 0);
  await advocate.reload();
  await advocate.getByText("Ravi Example").waitFor();
  await shoot(advocate, "10e-conflict-check");
  await advocate.getByRole("button", { name: /I do not act for/ }).click();
  await advocate.getByText("once they pay").first().waitFor();
  await client.reload();
  await client.getByRole("button", { name: /My requests/ }).click();
  await client.getByRole("button", { name: /^Pay/ }).waitFor();
  await shoot(client, "10d-client-pay");
  await advocate.reload();
  await advocate.getByText("once they pay").first().waitFor();
  assert.equal(await advocate.getByText("Client Example").count(), 0);
  await client.getByRole("button", { name: "Pay ₹20,000 (test)" }).click();
  await client.getByText("Paid ₹20,000").waitFor();
  await client.getByRole("link", { name: "+91 98765 43210" }).waitFor();
  await client.getByRole("heading", { name: "Asha Example" }).waitFor();
  await shoot(client, "11-chosen");
  await advocate.reload();
  await advocate.getByText("Client Example").waitFor();
  await advocate.getByText("Your fee is ₹15,000").waitFor();
  await shoot(advocate, "11b-advocate-paid");
  await admin.reload();
  await tab("Requests");
  await admin.getByText("Connected").waitFor();
  await shoot(admin, "12-admin-requests");

  await client.getByText("Advocates who must not get your requests").click();
  await client.getByLabel(/^Full names/).fill("A. Rao\nNew Name");
  await client.getByRole("button", { name: "Save", exact: true }).click();
  await client.getByRole("button", { name: "Saved" }).waitFor();
  await client.getByText("End this case").click();
  await client.getByRole("button", { name: "End and delete" }).click();
  await client.getByRole("button", { name: "Send request" }).waitFor();
  await advocate.getByRole("button", { name: "Settings" }).click();
  await shoot(advocate, "13-settings");
  await advocate.getByLabel("I am taking new cases").click();
  await advocate.waitForFunction(
    () => !document.querySelector("#settings input").checked,
  );
  await client.reload();
  await client.getByLabel("City").fill("Ranchi, Jharkhand");
  await client.getByRole("button", { name: "Show advocates" }).click();
  await client.getByText("No verified advocate").waitFor();

  await advocate.getByText("Delete my account").click();
  await advocate.getByRole("button", { name: "Delete for good" }).click();
  await advocate.getByLabel("Your email").waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Advocate directory browser checks passed: signup, approval, a matter's list, requests, proposals, choosing, anonymous advocates, one final price, conflict check, test payment, admin search, settings, deletion and phone layout.",
  );
} finally {
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
  await app.locals.close();
}
