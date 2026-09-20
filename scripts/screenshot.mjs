// Screenshot the fight screen at a given viewport. Needs `vite preview` (or dev) running.
// Usage: node scripts/screenshot.mjs <width> <height> <out.png> [url] [--click-card] [--collapse]
import { chromium } from "playwright-core";

const [w, h, out, url = "http://localhost:5198/?vs=0", ...flags] = process.argv.slice(2);
const exe = process.env.CHROME ?? process.env.HOME + "/.cache/ms-playwright/chromium-1208/chrome-linux64/chrome";
const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage({ viewport: { width: Number(w), height: Number(h) } });
await page.goto(url);
if (flags.includes("--click-card")) await page.locator(".card.attack").first().click();
if (flags.includes("--collapse")) await page.locator(".hand-toggle").click();
await page.screenshot({ path: out });
await browser.close();
