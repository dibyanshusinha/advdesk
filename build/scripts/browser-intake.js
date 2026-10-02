import { chromium, expect } from "@playwright/test";
const browser = await chromium.launch({ headless: true, channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
try {
    await page.goto("http://127.0.0.1:5173");
    await page.getByRole("button", { name: "Explore demo", exact: true }).click();
    await page
        .getByRole("button", { name: "Start a new matter", exact: true })
        .click();
    console.log("Intake labels", await page.locator("label").allTextContents());
    await page
        .getByLabel(/short title/i)
        .fill("Unclassified browser demonstration");
    await page
        .getByLabel("What happened?", { exact: true })
        .fill("A fictional shared workshop arrangement involves an unpaid invoice and an unclear tenancy promise.");
    await page
        .getByLabel(/What would you like/i)
        .fill("Organize the facts and seek a professional review");
    await page.getByRole("button", { name: "I’m not sure", exact: true }).click();
    await expect(page.getByText(/Draft saved/)).toBeVisible({ timeout: 10000 });
    await page.reload();
    await expect(page.getByLabel(/short title/i)).toHaveValue("Unclassified browser demonstration");
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page
        .getByLabel("Relevant location / jurisdiction", { exact: true })
        .fill("Bengaluru");
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.getByRole("checkbox").check();
    await page
        .getByRole("button", { name: "Save my matter", exact: true })
        .click();
    await expect(page.getByRole("heading", {
        name: "Unclassified browser demonstration",
        exact: true,
    })).toBeVisible();
    await page
        .locator("main")
        .getByRole("button", { name: "Documents", exact: true })
        .click();
    await page
        .getByRole("button", { name: "Upload document", exact: true })
        .click();
    await page
        .locator("input[type=file]")
        .setInputFiles("build/artifacts/sample-document.pdf");
    await page
        .getByRole("dialog")
        .getByRole("button", { name: "Upload document", exact: true })
        .click();
    await expect(page.getByRole("heading", { name: "sample-document.pdf", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Review text", exact: true }).click();
    await page
        .getByRole("button", { name: "Extract document text", exact: true })
        .click();
    await expect(page.getByText(/Page 1/)).toBeVisible({ timeout: 40000 });
    await page.screenshot({
        path: "build/artifacts/document-extraction-mobile.png",
        fullPage: true,
    });
    await page.getByRole("button", { name: "Close dialog", exact: true }).click();
    await page
        .locator("main")
        .getByRole("button", { name: "Team & scope", exact: true })
        .click();
    await expect(page.locator(".candidate")).toHaveCount(3);
    await page.screenshot({
        path: "build/artifacts/matching-mobile.png",
        fullPage: true,
    });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page
        .locator("main")
        .getByRole("button", { name: "Overview", exact: true })
        .click();
    await page
        .getByRole("button", { name: "Prepare an AI summary", exact: true })
        .click();
    await page.getByRole("dialog").getByRole("checkbox").check();
    await page
        .getByRole("button", { name: "Prepare suggestions", exact: true })
        .click();
    await expect(page.getByText(/AI assistance is not configured/)).toBeVisible();
    await page.getByRole("button", { name: "Close dialog", exact: true }).click();
    await page.reload();
    await expect(page.getByRole("heading", {
        name: "Unclassified browser demonstration",
        exact: true,
    })).toBeVisible();
    console.log("PASS mobile new unknown matter, draft resume, persisted document upload, actual local PDF extraction, automatic shortlist, manual AI fallback and refresh");
    console.log("JS_ERRORS", errors);
}
catch (e) {
    console.log("PAGE", await page
        .locator("main")
        .innerText()
        .catch(() => page.locator("body").innerText()));
    await page.screenshot({
        path: "build/artifacts/intake-failure.png",
        fullPage: true,
    });
    throw e;
}
finally {
    await browser.close();
}
