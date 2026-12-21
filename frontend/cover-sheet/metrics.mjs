#!/usr/bin/env node
// Per cover, over a whole cycle: how often the frame is nearly empty, how much of it the drawing uses at its busiest,
// and how much of the time anything moves. Prints JSON sorted worst first.
//   node cover-sheet/metrics.mjs [--out dir] [--seeds 7,99,2024] [--width 393] [--height 150] [--span 14] [--step 0.5]
import { build } from "rolldown";
import { compile } from "sass";
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const args = Object.fromEntries(process.argv.slice(2).reduce((pairs, arg, i, all) => (arg.startsWith("--") ? [...pairs, [arg.slice(2), all[i + 1]]] : pairs), []));
const out = resolve(args.out ?? "cover-sheet/out");
const seeds = (args.seeds ?? "7,99,2024").split(",").map(Number);
const width = Number(args.width ?? 393);
const height = Number(args.height ?? 150);
const span = Number(args.span ?? 14);
const step = Number(args.step ?? 0.5);
mkdirSync(out, { recursive: true });
await build({ input: resolve(here, "entry.tsx"), output: { file: resolve(out, "entry.mjs"), format: "esm" }, platform: "node", define: { "process.env.NODE_ENV": "\"production\"" }, transform: { jsx: { runtime: "automatic" } }, logLevel: "silent" });
const { cardMarkup } = await import(pathToFileURL(resolve(out, "entry.mjs")));
const css = compile(resolve(here, "../styles/globals.scss"), { quietDeps: true, silenceDeprecations: ["import", "global-builtin", "color-functions", "mixed-decls"], loadPaths: [resolve(here, "../styles")] }).css;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const tab = await browser.newPage({ viewport: { width: width + 60, height: 900 } });
const result = {};
for (const seed of seeds) {
  const html = `<!doctype html><html data-theme="genuine-dark"><head><meta charset="utf-8"><style>${css}
body{margin:0;background:var(--bg)}.grid{display:grid;grid-template-columns:${width + 28}px}.grid .k-pc{grid-template-rows:${height}px;padding:14px;height:auto}</style></head><body><div class="grid">${cardMarkup(seed)}</div></body></html>`;
  writeFileSync(resolve(out, "metrics.html"), html);
  await tab.goto(pathToFileURL(resolve(out, "metrics.html")).href);
  const samples = [];
  for (let t = 0; t <= span; t += step) {
    samples.push(await tab.evaluate((time) => {
      document.getAnimations().forEach((x) => { x.pause(); x.currentTime = time * 1000; });
      return [...document.querySelectorAll("article.k-pc")].map((card) => {
        const frame = card.querySelector(".cv").getBoundingClientRect();
        let shapes = 0, left = 1e9, right = -1e9, top = 1e9, bottom = -1e9, ink = 0;
        for (const el of card.querySelectorAll(".cva svg *")) {
          if (!(el instanceof SVGGraphicsElement) || el.tagName === "g" || el.closest("defs")) continue;
          if (el.matches(".band, .a-scan")) continue;
          const opacity = +getComputedStyle(el).opacity;
          if (opacity < 0.15) continue;
          const r = el.getBoundingClientRect();
          if (!r.width && !r.height) continue;
          shapes += 1; ink += Math.min(r.width * r.height, 4000) * opacity;
          left = Math.min(left, r.left); right = Math.max(right, r.right); top = Math.min(top, r.top); bottom = Math.max(bottom, r.bottom);
        }
        return [card.dataset.id, shapes, shapes ? (right - left) / frame.width : 0, shapes ? (bottom - top) / frame.height : 0, ink / (frame.width * frame.height), shapes ? (left - frame.left) / frame.width : 0, shapes ? (right - frame.left) / frame.width : 0, shapes ? (top - frame.top) / frame.height : 0, shapes ? (bottom - frame.top) / frame.height : 0];
      });
    }, t));
  }
  for (let i = 0; i < samples[0].length; i += 1) {
    const id = samples[0][i][0];
    const series = samples.map((s) => s[i]);
    const sparse = series.filter((s) => s[1] < 3).length / series.length;
    const mean = (k) => series.reduce((a, s) => a + s[k], 0) / series.length;
    const busiest = (k) => Math.max(...series.map((s) => s[k]));
    const live = series.filter((s) => s[1] > 0);
    const union = (k, pick) => pick(...live.map((s) => s[k]));
    (result[id] ??= []).push({ seed, sparse, width: busiest(2), height: busiest(3), ink: mean(4), shapes: mean(1), left: union(5, Math.min), right: union(6, Math.max), top: union(7, Math.min), bottom: union(8, Math.max) });
  }
}
await browser.close();
const rows = Object.entries(result).map(([id, runs]) => ({
  id,
  sparse: +Math.max(...runs.map((r) => r.sparse)).toFixed(2),
  width: +Math.min(...runs.map((r) => r.width)).toFixed(2),
  height: +Math.min(...runs.map((r) => r.height)).toFixed(2),
  ink: +(runs.reduce((a, r) => a + r.ink, 0) / runs.length).toFixed(4),
  shapes: Math.round(runs.reduce((a, r) => a + r.shapes, 0) / runs.length),
  box: [+Math.min(...runs.map((r) => r.left)).toFixed(2), +Math.min(...runs.map((r) => r.top)).toFixed(2), +Math.max(...runs.map((r) => r.right)).toFixed(2), +Math.max(...runs.map((r) => r.bottom)).toFixed(2)],
}));
console.log(JSON.stringify(rows));
