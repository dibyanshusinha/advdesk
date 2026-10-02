import { chromium, expect } from "@playwright/test";
const browser = await chromium.launch({ headless: true, channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
async function click(name) {
    console.log("UI", name);
    const scope = [
        "Overview",
        "Updates",
        "Fees",
        "Team & scope",
        "Documents",
        "Tasks",
        "Timeline",
    ].includes(name)
        ? page.locator("main")
        : page;
    await scope.getByRole("button", { name, exact: true }).first().click();
}
async function persona(name) {
    const label = await page.locator("#persona option").allTextContents();
    const found = label.find((x) => x.startsWith(name + " ·"));
    if (!found)
        throw new Error("Missing persona " + name);
    await page.locator("#persona").selectOption({ label: found });
    await expect(page.locator(".account strong")).toHaveText(name);
}
async function matter() {
    await page
        .getByRole("button")
        .filter({
        has: page.getByRole("heading", {
            name: "Apartment handover and missing repairs",
            exact: true,
        }),
    })
        .click();
    await expect(page.getByRole("heading", {
        name: "Apartment handover and missing repairs",
        exact: true,
    })).toBeVisible();
}
try {
    await page.goto("http://127.0.0.1:5173");
    await click("Explore demo");
    await click("View next action");
    const matterUrl = page.url();
    await click("Team & scope");
    await click("Refresh shortlist");
    await expect(page.locator(".candidate")).toHaveCount(3);
    const a = await page.locator(".candidate h3").first().innerText();
    await page.locator(".candidate").first().getByRole("button").click();
    await click("Send request");
    await expect(page.getByText("Awaiting advocate", { exact: true })).toBeVisible();
    await persona(a);
    await click("Decline");
    await page
        .getByLabel("Reason", { exact: true })
        .fill("Unavailable for this fictional demonstration");
    await click("Save changes");
    await persona("Anaya Demo");
    await matter();
    await click("Team & scope");
    await click("Refresh shortlist");
    await expect(page.locator(".candidate h3").filter({ hasText: a })).toHaveCount(0);
    const b = await page.locator(".candidate h3").first().innerText();
    await page.locator(".candidate").first().getByRole("button").click();
    await click("Send request");
    await persona(b);
    await click("Accept invitation");
    await page.getByRole("checkbox").check();
    await page
        .getByRole("dialog")
        .getByRole("button", { name: "Accept invitation", exact: true })
        .click();
    await matter();
    await click("Team & scope");
    await click("Propose scope & fees");
    await page
        .getByLabel("Scope of professional work", { exact: true })
        .fill("Review sample documents and publish the assessed next action");
    await page
        .getByLabel("What is excluded?", { exact: true })
        .fill("No filing or representation");
    await page
        .getByLabel("Cancellation and refund terms", { exact: true })
        .fill("Unperformed work can be considered for refund after review");
    await click("Save changes");
    await persona("Anaya Demo");
    await matter();
    await click("Team & scope");
    await click("Accept this scope & fees");
    await click("Fees");
    await click("Continue to payment");
    await page
        .getByRole("dialog")
        .getByRole("button", { name: "Simulate failed", exact: true })
        .click();
    await expect(page.getByText("Failed", { exact: true })).toBeVisible();
    await click("Continue to payment");
    await page
        .getByRole("dialog")
        .getByRole("button", { name: "Simulate captured", exact: true })
        .click();
    await expect(page.getByText("Captured", { exact: true })).toBeVisible();
    await click("Request refund");
    await page.getByLabel("Refund amount (₹)", { exact: true }).fill("500");
    await page
        .getByLabel("Reason", { exact: true })
        .fill("Fictional scope reduction");
    await click("Save changes");
    await persona("Samira Demo · Operations");
    await matter();
    await click("Fees");
    console.log("Ops finance buttons", await page.locator("main").getByRole("button").allTextContents());
    await page.screenshot({
        path: "build/artifacts/operations-finance.png",
        fullPage: true,
    });
    await click("Approve refund");
    await click("Simulate completion");
    await expect(page.getByText("Partially refunded", { exact: true })).toBeVisible();
    await persona(b);
    await matter();
    await click("Overview");
    await click("Publish review");
    await page
        .getByLabel("Your professional assessment", { exact: true })
        .fill("Fictional professional review: confirm all relevant documents and source dates.");
    await page
        .getByLabel("The next action in plain language", { exact: true })
        .fill("Confirm the sample chronology");
    await page.getByLabel("Next action date", { exact: true }).fill("2026-10-05");
    await click("Save changes");
    await persona("Anaya Demo");
    await matter();
    await expect(page.getByText("Confirm the sample chronology", { exact: true }).first()).toBeVisible();
    await click("Updates");
    await page
        .getByRole("textbox")
        .fill("I confirm the sample chronology and am ready for the next action.");
    console.log("Update buttons", await page.locator("main").getByRole("button").allTextContents());
    await click("Post update");
    await expect(page.getByText("I confirm the sample chronology and am ready for the next action.", { exact: true })).toBeVisible();
    await click("Overview");
    await click("Record closure");
    await page
        .getByLabel("Outcome against your original objective", { exact: true })
        .fill("The fictional review achieved the agreed objective");
    await click("Save changes");
    await expect(page.getByText("Closed", { exact: true })).toBeVisible();
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("link", { name: "Export", exact: true }).click();
    const download = await downloadPromise;
    await download.saveAs("build/artifacts/browser-matter-export.zip");
    await page.screenshot({
        path: "build/artifacts/completed-matter.png",
        fullPage: true,
    });
    console.log("PASS real UI decline/rematch, scope consent, failed checkout retry, captured payment, refund, assessment, client update, closure/export", matterUrl);
    console.log("JS_ERRORS", errors);
}
catch (e) {
    await page.screenshot({
        path: "build/artifacts/browser-failure.png",
        fullPage: true,
    });
    console.log("PAGE_TEXT", (await page.locator("main").innerText()).slice(-9000));
    throw e;
}
finally {
    await browser.close();
}
