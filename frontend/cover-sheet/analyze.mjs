#!/usr/bin/env node
// Automated checks over sheet.html (render.mjs first): static covers, clipped shapes, animated-element count.
//   node cover-sheet/analyze.mjs [--out dir]
import { chromium } from "playwright";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const argv = process.argv.slice(2);
const out = resolve(argv[argv.indexOf("--out") + 1] || "cover-sheet/out");
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const tab = await browser.newPage({ viewport: { width: 1500, height: 900 } });
await tab.goto(pathToFileURL(resolve(out, "sheet.html")).href);
const ids = await tab.$$eval("figure b", (n) => n.map((b) => b.textContent));
const FRAMES = 14;
const report = [];
for (let index = 0; index < ids.length; index += 1) {
  await tab.evaluate((i) => document.querySelectorAll("figure").forEach((f, k) => (f.hidden = k !== i)), index);
  const tile = await tab.$("figure:not([hidden]) .cv");
  const hashes = new Set();
  let clipped = 0;
  let worst = 0;
  for (let f = 0; f < FRAMES; f += 1) {
    const info = await tab.evaluate((t) => {
      document.getAnimations().forEach((a) => { a.pause(); a.currentTime = t * 1000; });
      const box = document.querySelector("figure:not([hidden]) .cv").getBoundingClientRect();
      let over = 0;
      document.querySelectorAll("figure:not([hidden]) svg *").forEach((el) => {
        if (!(el instanceof SVGGraphicsElement) || el.tagName === "g") return;
        if (+getComputedStyle(el).opacity < 0.15) return;
        const r = el.getBoundingClientRect();
        if (!r.width && !r.height) return;
        const spill = Math.max(box.left - r.left, r.right - box.right, box.top - r.top, r.bottom - box.bottom);
        if (spill > 3) over = Math.max(over, spill);
      });
      return over;
    }, f * 0.9);
    if (info > 3) { clipped += 1; worst = Math.max(worst, info); }
    hashes.add(createHash("md5").update(await tile.screenshot()).digest("hex"));
  }
  const animated = await tab.evaluate(() => document.querySelectorAll("figure:not([hidden]) svg [class*='a-']").length);
  report.push({ id: ids[index], distinctFrames: hashes.size, clippedFrames: clipped, worstSpillPx: Math.round(worst), animated });
}
await browser.close();
console.log(JSON.stringify(report));
