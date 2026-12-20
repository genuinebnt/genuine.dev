#!/usr/bin/env node
// The same cover checks as cards.mjs, on the real Home "Latest" grid and the Library grid of a running site
// (needs the backend with its seed data and the frontend): node cover-sheet/pages.mjs [outDir] [baseUrl]
// Run after giving a few posts a catalogue cover (the sample posts use their topic animation). Exit 1 on a bad cover.
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
const S = process.argv[2] ?? "cover-sheet/out";
const BASE = process.argv[3] ?? "http://127.0.0.1:3000";
mkdirSync(S, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const results = [];
for (const [name, width, height, theme] of [["desk-dark", 1440, 900, "dark"], ["desk-light", 1440, 900, "light"], ["phone-dark", 390, 844, "dark"]]) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, colorScheme: theme });
  const page = await ctx.newPage();
  for (const [route, wait] of [["/", ".k-pc"], ["/writing?view=grid", ".wri-card"]]) {
    await page.goto(BASE + route, { waitUntil: "networkidle", timeout: 120000 }).catch(() => {});
    if (route.startsWith("/writing")) await page.getByRole("button", { name: /^Grid/ }).first().click().catch(() => {});
    await page.waitForSelector(wait, { timeout: 60000 }).catch(() => {});
    await page.waitForTimeout(1500);
    // Real-frame check: any shape of a cover outside its frame or under the chip/badge.
    const report = await page.evaluate(() => [...document.querySelectorAll(".k-pc .cv")].map((cv) => {
      const f = cv.getBoundingClientRect(); const svg = cv.querySelector(".cva svg"); if (!svg) return { topic: true };
      let spill = 0, under = 0; const chips = [...cv.querySelectorAll(".bdg,.rd")].map((e) => e.getBoundingClientRect());
      for (const el of svg.querySelectorAll("*")) { if (!(el instanceof SVGGraphicsElement) || el.tagName === "g" || el.matches(".band,.a-scan") || +getComputedStyle(el).opacity < 0.15) continue; const r = el.getBoundingClientRect(); if (!r.width && !r.height) continue; spill = Math.max(spill, f.left - r.left, r.right - f.right, f.top - r.top, r.bottom - f.bottom); if (chips.some((c) => r.left < c.right - 4 && r.right > c.left + 4 && r.top < c.bottom - 4 && r.bottom > c.top + 4)) under++; }
      return { motif: cv.querySelector(".cva").dataset.motif, w: Math.round(f.width), h: Math.round(f.height), spill: Math.round(spill), under };
    }));
    results.push({ name, route, covers: report.filter((r) => !r.topic).length, frames: [...new Set(report.map((r) => r.w + "x" + r.h))], bad: report.filter((r) => r.spill > 2 || r.under) });
    const grid = await page.$(".k-pc");
    if (grid) await (await page.$(".k-g3, .k-pc").then(async (e) => (await page.$(".k-g3")) || e)).screenshot({ path: `${S}/${name}${route === "/" ? "-home" : "-library"}.png` }).catch(() => {});
  }
  await ctx.close();
}
await browser.close();
console.log(JSON.stringify(results, null, 1));
process.exitCode = results.some((r) => r.bad.length) ? 1 : 0;
