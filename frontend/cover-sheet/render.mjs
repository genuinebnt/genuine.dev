#!/usr/bin/env node
// Contact sheet of every cover animation: node cover-sheet/render.mjs [--out dir] [--seed n]
//   [--theme dark|light] [--only id,id] [--frames 2,5,8] [--cols n] [--width px]
// Writes sheet.html (open it: animations play live) and one PNG per family and frame.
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
const frames = (args.frames ?? "2,5,8").split(",").map(Number);
const columns = Number(args.cols ?? 6);
const tileWidth = Number(args.width ?? 220);
const only = args.only?.split(",");
mkdirSync(out, { recursive: true });

await build({ input: resolve(here, "entry.tsx"), output: { file: resolve(out, "entry.mjs"), format: "esm" }, platform: "node", define: { "process.env.NODE_ENV": "\"production\"" }, transform: { jsx: { runtime: "automatic" } } });
const { sheetMarkup } = await import(pathToFileURL(resolve(out, "entry.mjs")));
const css = compile(resolve(here, "../styles/globals.scss"), { quietDeps: true, silenceDeprecations: ["import", "global-builtin", "color-functions", "mixed-decls"], loadPaths: [resolve(here, "../styles")] }).css;
const themeAttr = theme === "light" ? "genuine-light" : "genuine-dark";
const page = `<!doctype html><html data-theme="${themeAttr}"><head><meta charset="utf-8"><title>Cover contact sheet</title><style>${css}
body{margin:0;padding:16px;background:var(--bg);color:var(--fg)}
.sheet{display:grid;grid-template-columns:repeat(${columns},${tileWidth}px);gap:14px}
figure{margin:0}.sheet .k-pc{width:${tileWidth}px;height:${Math.round(tileWidth / 1.9)}px;position:relative;border:1px solid var(--line2);border-radius:10px;overflow:hidden;background:var(--inset)}
.sheet .cv{position:absolute;inset:0}
figcaption{font:500 10px var(--mono);color:var(--dim);display:grid}figcaption b{color:var(--fg)}
h2{font:600 14px var(--mono);margin:24px 0 10px}</style></head><body><div class="sheet" id="sheet">${sheetMarkup(seed, only)}</div></body></html>`;
writeFileSync(resolve(out, "sheet.html"), page);

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const tab = await browser.newPage({ viewport: { width: columns * (tileWidth + 14) + 40, height: 900 } });
await tab.goto(pathToFileURL(resolve(out, "sheet.html")).href);
const families = await tab.$$eval("figure", (nodes) => [...new Set(nodes.map((n) => n.dataset.family))]);
for (const family of families) {
  await tab.evaluate((f) => document.querySelectorAll("figure").forEach((n) => (n.hidden = n.dataset.family !== f)), family);
  for (const frame of frames) {
    // Seek after the family is shown: a hidden element drops its animations and restarts them at zero.
    await tab.evaluate((t) => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = t * 1000; }), frame);
    await (await tab.$("#sheet")).screenshot({ path: resolve(out, `${theme}-${family}-t${frame}.png`) });
  }
}
await browser.close();
console.log(`wrote ${out}`);
