import { chromium } from "playwright-core";
const exe = process.env.HOME + "/.cache/ms-playwright/chromium-1208/chrome-linux64/chrome";
const b = await chromium.launch({ executablePath: exe });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
await p.goto("http://localhost:5173/?vs=0");
await p.waitForTimeout(6500);
await p.getByRole("button", { name: "Skip" }).click({ timeout: 1000 }).catch(() => {});
for (let t = 0; t < 12; t++) {
  const clock = (await p.locator("header").first().innerText()).split("\n").slice(0, 2).join(" ");
  if (/R2/.test(clock)) break;
  const isLast = /0:30/.test(clock);
  await p.locator(".card.defense:not([disabled])").first().click({ timeout: 3000 }).catch(() => {});
  await p.getByText("Rest", { exact: true }).first().click({ timeout: 3000 }).catch(() => {});
  await p.getByRole("button", { name: "Commit" }).click({ timeout: 3000 }).catch(() => {});
  if (isLast) {
    const wrap = await p.evaluate(() => document.querySelector(".board-wrap").getBoundingClientRect().toJSON());
    for (const ms of [1500, 2300, 3000, 3700]) {
      await p.waitForTimeout(ms === 1500 ? 1500 : 700);
      await p.screenshot({ path: `corner-${ms}.png`, clip: { x: wrap.x, y: wrap.y, width: wrap.width, height: wrap.height } });
    }
    break;
  }
  await p.waitForTimeout(2600);
}
console.log("errors", errors);
await b.close();
