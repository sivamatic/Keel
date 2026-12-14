// Renders docs/media/keel-social-card.html to keel-social-card.jpg at 2x (2560x1280) with a local Edge or Chrome.
// JPEG keeps it under GitHub's 1 MB social-preview limit.
import { chromium } from "playwright";
import { statSync } from "node:fs";
import { fileURLToPath } from "node:url";

const html = new URL("./keel-social-card.html", import.meta.url);
const out = fileURLToPath(new URL("./keel-social-card.jpg", import.meta.url));
const browser = await chromium.launch({ channel: process.env.KEEL_BROWSER || "msedge" });
const page = await browser.newPage({
  viewport: { width: 1280, height: 640 },
  deviceScaleFactor: 2,
});
await page.goto(html.href);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: out, type: "jpeg", quality: 90 });
await browser.close();
console.log(out, statSync(out).size, "bytes");
