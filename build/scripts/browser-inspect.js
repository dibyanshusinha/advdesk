import { chromium } from "@playwright/test";
const browser = await chromium.launch({ headless: true, channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto("http://127.0.0.1:5173");
await page.getByRole("button", { name: "Explore demo", exact: true }).click();
await page
    .getByRole("button", { name: "View next action", exact: true })
    .click();
await page
    .getByRole("heading", {
    name: "Apartment handover and missing repairs",
    exact: true,
})
    .waitFor();
console.log((await page.locator("main").innerText()).slice(0, 11000));
console.log("BUTTONS", await page.locator("main").getByRole("button").allTextContents());
await page.screenshot({ path: "build/artifacts/matter-desktop.png", fullPage: true });
await browser.close();
