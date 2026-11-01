// Benchmarks the editor's WASM paths against the JavaScript they replaced, in Chromium.
//
//   just render-wasm && node bench/editorCodec.mjs [repeats]
//
// `repeats` multiplies the fixture article (backend/benches/fixtures/article.md), to show
// how each path scales with document size.

import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { rolldown } from "rolldown";
import { chromium } from "playwright";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const repeats = Number(process.argv[2] ?? 1);

const bundle = await rolldown({
  input: here("./editorCodec.entry.ts"),
  platform: "browser",
  transform: { define: { "process.env.NODE_ENV": JSON.stringify("production"), "process.env.NEXT_PUBLIC_API_URL": "\"\"" } },
});
const { output } = await bundle.generate({ format: "iife" });
const script = output[0].code;

const wasm = await readFile(here("../../backend/target/wasm32-unknown-unknown/wasm/genuine_render_wasm.wasm"));
const article = await readFile(here("../../backend/benches/fixtures/article.md"), "utf8");
const markdown = Array.from({ length: repeats }, () => article).join("\n\n");

// CHROMIUM_PATH points at a browser other than the one this Playwright version downloads.
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const page = await browser.newPage();
page.on("pageerror", (error) => console.error(error));
page.on("console", (message) => console.log(message.text()));
await page.setContent(`<!doctype html><script>${script.replace(/<\/script>/g, "<\\/script>")}</script>`);
const results = await page.evaluate(
  async ([bytes, md]) => window.runBench(new Uint8Array(bytes).buffer, md),
  [[...wasm], markdown],
);
await browser.close();

console.log(`Document: fixture × ${repeats} (${markdown.length.toLocaleString()} chars)\n`);
for (const { name, js, wasm: w } of results) {
  const ratio = Number.isNaN(js) ? "no JS path (was a server round trip)" : `${(js / w).toFixed(1)}× ${js > w ? "faster" : "SLOWER"}`;
  console.log(`${name.padEnd(56)} JS ${Number.isNaN(js) ? "   —   " : js.toFixed(3).padStart(7)} ms   WASM ${w.toFixed(3).padStart(7)} ms   ${ratio}`);
}
