import { chromium } from "playwright-core";
const exe = process.env.HOME + "/.cache/ms-playwright/chromium-1208/chrome-linux64/chrome";
const b = await chromium.launch({ executablePath: exe });
for (const [w, h] of [[1280, 800], [390, 844]]) {
  const p = await b.newPage({ viewport: { width: w, height: h }, isMobile: w < 500, hasTouch: w < 500 });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("http://localhost:5173/?vs=0");
  for (const t of [900, 1800, 2800]) {
    await p.waitForTimeout(t === 900 ? 900 : 900);
    const wrap = await p.evaluate(() => document.querySelector(".board-wrap")?.getBoundingClientRect().toJSON());
    await p.screenshot({ path: `walk-${w}-${t}.png`, clip: wrap ? { x: wrap.x, y: wrap.y, width: wrap.width, height: wrap.height } : undefined });
  }
  console.log(w, errors);
  await p.close();
}
await b.close();
