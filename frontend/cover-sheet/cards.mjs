#!/usr/bin/env node
// Every cover inside the real card frame (badge, read chip, caption), screenshotted and checked.
//   node cover-sheet/cards.mjs [--out dir] [--width 393] [--height 150] [--dpr 2] [--theme dark|light] [--seed n] [--only id,id]
// Writes cards.html, one PNG contact sheet per 24 covers, and prints JSON of failures (exit 1 if any).
import { build } from "rolldown";
import { compile } from "sass";
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const args = Object.fromEntries(process.argv.slice(2).reduce((pairs, arg, i, all) => (arg.startsWith("--") ? [...pairs, [arg.slice(2), all[i + 1]]] : pairs), []));
const out = resolve(args.out ?? "cover-sheet/out");
const width = Number(args.width ?? 393);
const height = Number(args.height ?? 150);
const dpr = Number(args.dpr ?? 2);
const seed = Number(args.seed ?? 7);
const theme = args.theme ?? "dark";
const only = args.only?.split(",");
mkdirSync(out, { recursive: true });

await build({ input: resolve(here, "entry.tsx"), output: { file: resolve(out, "entry.mjs"), format: "esm" }, platform: "node", define: { "process.env.NODE_ENV": "\"production\"" }, transform: { jsx: { runtime: "automatic" } } });
const { cardMarkup, topicCardMarkup } = await import(pathToFileURL(resolve(out, "entry.mjs")));
const css = compile(resolve(here, "../styles/globals.scss"), { quietDeps: true, silenceDeprecations: ["import", "global-builtin", "color-functions", "mixed-decls"], loadPaths: [resolve(here, "../styles")] }).css;
const page = `<!doctype html><html data-theme="${theme === "light" ? "genuine-light" : "genuine-dark"}"><head><meta charset="utf-8"><style>${css}
body{margin:0;padding:12px;background:var(--bg)}[hidden]{display:none!important}
.grid{display:grid;grid-template-columns:repeat(3,${width + 28}px);gap:12px}
.grid .k-pc{grid-template-rows:${height}px;padding:14px;height:auto}</style></head><body><div class="grid">${args.topics ? topicCardMarkup() : ""}${cardMarkup(seed, only)}</div></body></html>`;
writeFileSync(resolve(out, "cards.html"), page);

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const tab = await browser.newPage({ viewport: { width: 3 * (width + 40) + 40, height: 900 }, deviceScaleFactor: dpr });
await tab.goto(pathToFileURL(resolve(out, "cards.html")).href);
await tab.addStyleTag({ content: "*{animation-play-state:paused!important}" });
const cards = await tab.$$("article.k-pc");
for (let start = 0; start < cards.length; start += 24) {
    await tab.evaluate(([a, b]) => document.querySelectorAll("article.k-pc").forEach((n, i) => (n.hidden = i < a || i >= b)), [start, start + 24]);
    await tab.evaluate(() => document.getAnimations().forEach((x) => { x.pause(); x.currentTime = 3000; }));
    await (await tab.$(".grid")).screenshot({ path: resolve(out, `cards-${theme}-${String(start / 24).padStart(2, "0")}.png`) });
}
await tab.evaluate(() => document.querySelectorAll("article.k-pc").forEach((n) => (n.hidden = false)));
// Scripted covers fade between scenes, so "is it empty" takes the busiest of several moments.
const busiest = new Map();
for (const t of [1000, 4000, 7000, 10000]) {
    const counts = await tab.evaluate((time) => {
        document.getAnimations().forEach((x) => { x.pause(); x.currentTime = time; });
        return [...document.querySelectorAll("article.k-pc")].map((card) => [card.dataset.id, [...card.querySelectorAll("svg *")].filter((el) => el instanceof SVGGraphicsElement && el.tagName !== "g" && +getComputedStyle(el).opacity >= 0.15 && el.getBoundingClientRect().width > 0).length]);
    }, t);
    for (const [id, n] of counts) busiest.set(id, Math.max(busiest.get(id) ?? 0, n));
}
await tab.evaluate(() => document.getAnimations().forEach((x) => { x.pause(); x.currentTime = 3000; }));
const failures = await tab.evaluate((busiestShapes) => {
    const bad = [];
    for (const card of document.querySelectorAll("article.k-pc:not([data-id^=topic-])")) {
        const frame = card.querySelector(".cv").getBoundingClientRect();
        const overlays = [...card.querySelectorAll(".bdg,.rd,.cva em")].map((el) => [el.className || el.tagName, el.getBoundingClientRect()]).filter(([name]) => name !== "EM");
        const problems = [];
        let spill = 0;
        let covered = 0;
        const shapes = [...card.querySelectorAll("svg *")].filter((el) => el instanceof SVGGraphicsElement && el.tagName !== "g" && !el.matches(".band, .a-scan") && +getComputedStyle(el).opacity >= 0.15 && !el.closest("defs"));
        for (const el of shapes) {
            const r = el.getBoundingClientRect();
            if (!r.width && !r.height) continue;
            spill = Math.max(spill, frame.left - r.left, r.right - frame.right, frame.top - r.top, r.bottom - frame.bottom);
            for (const [name, o] of overlays) {
                if (name === "bdg k-tp" || name === "rd" || name === "EM") {
                    // A stroke's width or antialiasing may touch a chip's edge; only a real intrusion counts.
                    const slop = 4;
                    const overlap = r.left < o.right - slop && r.right > o.left + slop && r.top < o.bottom - slop && r.bottom > o.top + slop;
                    if (overlap && (el.getAttribute("class") || "").match(/fl|hot|trace|ln|band/) && r.width * r.height > 40) covered += 1;
                }
            }
        }
        // Crispness: a cover must stay a live vector; a raster, canvas or composited layer would blur on 2x/3x screens.
        const art = card.querySelector(".cva");
        if (card.querySelector(".cva canvas, .cva img, .cva foreignObject") || getComputedStyle(art).willChange !== "auto" || !card.querySelector(".cva svg")) problems.push("not a plain vector");
        if (spill > 2) problems.push(`clipped ${Math.round(spill)}px`);
        if (covered > 0) problems.push(`${covered} shapes under the label or read chip`);
        if (busiestShapes[card.dataset.id] < 4) problems.push(`only ${busiestShapes[card.dataset.id]} shapes`);
        if (problems.length) bad.push({ id: card.dataset.id, problems });
    }
    return bad;
}, Object.fromEntries(busiest));
// Width the drawing spans across the frame, at the busiest of several moments (the topic animations reach about 85%).
const fill = await tab.evaluate(() => Object.fromEntries([...document.querySelectorAll("article.k-pc:not([data-id^=topic-])")].map((card) => {
    const frame = card.querySelector(".cv").getBoundingClientRect();
    const boxes = [...card.querySelectorAll("svg *")].filter((el) => el instanceof SVGGraphicsElement && el.tagName !== "g" && !el.matches(".band, .a-scan") && +getComputedStyle(el).opacity >= 0.15).map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0);
    const span = boxes.length ? Math.max(...boxes.map((r) => r.right)) - Math.min(...boxes.map((r) => r.left)) : 0;
    return [card.dataset.id, Math.round((100 * span) / frame.width)];
})));
const values = Object.values(fill).sort((a, b) => a - b);
await browser.close();
console.log(JSON.stringify({ total: cards.length, failing: failures.length, medianFillPercent: values[Math.floor(values.length / 2)], failures }));
process.exitCode = failures.length ? 1 : 0;
