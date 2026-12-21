#!/usr/bin/env node
// A filmstrip per cover: the same animation at several moments of its cycle, in the real card frame proportions.
//   node cover-sheet/strips.mjs [--out dir] [--seed n] [--theme dark|light] [--times 1.2,3.5,6,8.5,11] [--rows 14] [--only id,id] [--width 200]
// Writes strips-<theme>-NN.png (one image per `rows` covers). Scripted covers fade between scenes, so compare the whole strip.
import { build } from "rolldown";
import { compile } from "sass";
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const args = Object.fromEntries(process.argv.slice(2).reduce((pairs, arg, i, all) => (arg.startsWith("--") ? [...pairs, [arg.slice(2), all[i + 1]]] : pairs), []));
const out = resolve(args.out ?? "cover-sheet/out");
const seed = Number(args.seed ?? 7);
const theme = args.theme ?? "dark";
const times = (args.times ?? "1.2,3.5,6,8.5,11").split(",").map(Number);
const rows = Number(args.rows ?? 14);
const width = Number(args.width ?? 200);
const only = args.only?.split(",");
mkdirSync(out, { recursive: true });

await build({ input: resolve(here, "entry.tsx"), output: { file: resolve(out, "entry.mjs"), format: "esm" }, platform: "node", define: { "process.env.NODE_ENV": "\"production\"" }, transform: { jsx: { runtime: "automatic" } }, logLevel: "silent" });
const { stripMarkup } = await import(pathToFileURL(resolve(out, "entry.mjs")));
const css = compile(resolve(here, "../styles/globals.scss"), { quietDeps: true, silenceDeprecations: ["import", "global-builtin", "color-functions", "mixed-decls"], loadPaths: [resolve(here, "../styles")] }).css;
const page = `<!doctype html><html data-theme="${theme === "light" ? "genuine-light" : "genuine-dark"}"><head><meta charset="utf-8"><style>${css}
body{margin:0;padding:10px;background:var(--bg);color:var(--fg)}
.strip{display:grid;grid-template-columns:repeat(${times.length},${width}px);gap:8px;margin-bottom:2px}
.strip .k-pc{display:block;padding:0;height:${Math.round(width / 2.1)}px;width:${width}px}
.strip .k-pc .cv{position:absolute;inset:0;display:block}
.name{font:600 11px var(--mono);margin:8px 0 3px}
</style></head><body>${stripMarkup(seed, times.length, only)}</body></html>`;
writeFileSync(resolve(out, "strips.html"), page);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const tab = await browser.newPage({ viewport: { width: times.length * (width + 8) + 30, height: 900 } });
await tab.goto(pathToFileURL(resolve(out, "strips.html")).href);
const count = await tab.$$eval(".group", (n) => n.length);
for (let start = 0; start < count; start += rows) {
  await tab.evaluate(([a, b, moments]) => {
    document.querySelectorAll(".group").forEach((g, i) => (g.hidden = i < a || i >= b));
    document.querySelectorAll(".group:not([hidden]) .k-pc").forEach((tile) => {
      const t = moments[Number(tile.dataset.frame)];
      tile.getAnimations({ subtree: true }).forEach((x) => { x.pause(); x.currentTime = t * 1000; });
    });
  }, [start, start + rows, times]);
  await tab.screenshot({ path: resolve(out, `strips-${theme}-${String(start / rows).padStart(2, "0")}.png`), fullPage: true });
}
await browser.close();
console.log("wrote", count, "covers");
