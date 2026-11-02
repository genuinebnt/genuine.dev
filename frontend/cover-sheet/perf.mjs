#!/usr/bin/env node
// Frame cost of the whole catalogue on one page: node cover-sheet/perf.mjs [--out dir]
// Reports, per cover, how much slower a rAF loop runs with that cover alone on a 12-copy grid (software-rendered, so compare covers to each other, not to a phone).
import { chromium } from "playwright";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const argv = process.argv.slice(2);
const out = resolve(argv[argv.indexOf("--out") + 1] || "cover-sheet/out");
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const tab = await browser.newPage({ viewport: { width: 1500, height: 900 } });
await tab.goto(pathToFileURL(resolve(out, "sheet.html")).href);
const ids = await tab.$$eval("figure b", (n) => n.map((b) => b.textContent));
const measure = (ms) => tab.evaluate((span) => new Promise((done) => { let frames = 0; const start = performance.now(); const tick = (now) => { frames += 1; if (now - start < span) requestAnimationFrame(tick); else done(frames / ((now - start) / 1000)); }; requestAnimationFrame(tick); }), ms);
const results = [];
for (let index = 0; index < ids.length; index += 1) {
  await tab.evaluate((i) => {
    const all = [...document.querySelectorAll("figure")];
    all.forEach((f, k) => (f.hidden = k !== i));
    const shown = all[i];
    document.querySelectorAll(".copy").forEach((c) => c.remove());
    for (let n = 0; n < 11; n += 1) { const copy = shown.cloneNode(true); copy.classList.add("copy"); shown.parentNode.appendChild(copy); }
  }, index);
  results.push({ id: ids[index], fps: Math.round(await measure(700)) });
}
await browser.close();
console.log(JSON.stringify(results));
