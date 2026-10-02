import { chromium } from "@playwright/test";
const browser = await chromium.launch({ headless: true, channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.goto("http://127.0.0.1:5173");
await page.screenshot({
    path: "build/artifacts/landing-desktop.png",
    fullPage: true,
});
console.log("Landing title:", await page.title());
console.log("Buttons:", await page.getByRole("button").allTextContents());
await page
    .getByRole("button", { name: /explore demo/i })
    .first()
    .click();
await page
    .getByRole("heading", { name: /clarity|Welcome/i })
    .first()
    .waitFor();
await page.screenshot({ path: "build/artifacts/client-desktop.png", fullPage: true });
console.log("Dashboard:", (await page.locator("main").innerText()).slice(0, 1800));
console.log("JS errors:", errors);
await page.setViewportSize({ width: 390, height: 844 });
await page.screenshot({ path: "build/artifacts/client-mobile.png", fullPage: true });
console.log("Mobile overflow:", await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth));
await browser.close();
