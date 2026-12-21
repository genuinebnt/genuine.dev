/**
 * Screenshot matrix runner for the review agent (docs/AGENT-PLAN.md §55). No model is involved: it renders each
 * screen at three widths in both themes, runs the deterministic detectors, and writes one findings report
 * with an annotated crop for every finding.
 *
 *   node parity/review/run.mjs [--target app|boards] [--only Main,Post] [--sizes 1440,768,390] [--themes dark,light]
 *                              [--base URL] [--api URL] [--out DIR] [--no-source] [--report-only] [--upload]
 *
 * `--target app` visits the routes in parity/screens.mjs (sign-in screens need PARITY_PASSPHRASE).
 * `--target boards` opens the board files in docs/redesign directly, which needs no server.
 * `--upload` sends the report to Library → Screens (needs PARITY_PASSPHRASE and `--target app`), which keeps findings across runs.
 * Exit status is 1 when any finding is an error, unless `--report-only`.
 * Open work, tracked in the plan's checklist: the empty, loaded and error states a board draws, the vision step.
 */
import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";
import { PNG } from "pngjs";
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { SCREENS, THEMES } from "../screens.mjs";
import { detectInPage, TAP_TARGET_PX, TOUCH_MAX_WIDTH } from "./detectors.mjs";
import { buildReport, makeFinding } from "./findings.mjs";
import { sourceFindings } from "./source.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const option = (name, fallback) => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 ? args[at + 1] : fallback;
};
const list = (name, fallback) => option(name, fallback).split(",").filter(Boolean);
const target = option("target", "app");
const base = option("base", process.env.PARITY_BASE ?? "http://localhost:3107");
const api = option("api", process.env.PARITY_API ?? "http://127.0.0.1:3001");
const only = list("only", "");
// The boards are desktop sheets (phones are drawn inside frames), so a phone width is judged on the app only.
const widths = list("sizes", target === "boards" ? "1440" : "1440,768,390").map(Number);
const themes = target === "boards" ? ["board"] : list("themes", THEMES.join(","));
const outDir = resolve(option("out", join(here, "..", "review-out")));
const boardsDir = resolve(here, "../../../docs/redesign");
const MAX_CROPS_PER_PAGE = 6;
const SHIFT_LIMIT = 0.1;

mkdirSync(join(outDir, "shots"), { recursive: true });
mkdirSync(join(outDir, "crops"), { recursive: true });

function targets() {
  if (target === "boards") {
    return readdirSync(boardsDir)
      .filter((file) => file.endsWith(".dc.html"))
      .map((file) => ({ name: file.replace(".dc.html", ""), url: pathToFileURL(join(boardsDir, file)).href }))
      .filter((entry) => only.length === 0 || only.includes(entry.name));
  }
  // Plain routes only; boards that need a keypress, steps or a seeded state belong to the state matrix still to come.
  return SCREENS.filter((screen) => typeof screen.route === "string" && !screen.press && !screen.steps && (only.length === 0 || only.includes(screen.board)))
    .map((screen) => ({ name: screen.board, url: base + screen.route, auth: screen.auth, route: screen.route }));
}

async function login() {
  const passphrase = process.env.PARITY_PASSPHRASE;
  if (!passphrase) return null;
  const response = await fetch(`${api}/api/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ passphrase }) });
  return response.ok ? (await response.json()).token : null;
}

/** Draws a box around the problem on a crop of the full-page screenshot. */
async function cropWithBox(page, box, file) {
  const pad = 40;
  const clip = { x: Math.max(0, box.x - pad), y: Math.max(0, box.y - pad), width: Math.min(box.width + pad * 2, 1200), height: Math.min(box.height + pad * 2, 700) };
  const png = PNG.sync.read(await page.screenshot({ fullPage: true, clip, animations: "disabled" }));
  const left = Math.round(box.x - clip.x);
  const top = Math.round(box.y - clip.y);
  const right = Math.min(png.width - 1, left + Math.max(box.width, 2));
  const bottom = Math.min(png.height - 1, top + Math.max(box.height, 2));
  const paint = (x, y) => {
    if (x < 0 || y < 0 || x >= png.width || y >= png.height) return;
    const at = (y * png.width + x) * 4;
    png.data.set([235, 38, 38, 255], at);
  };
  for (let x = left; x <= right; x++) for (const inset of [0, 1]) { paint(x, top + inset); paint(x, bottom - inset); }
  for (let y = top; y <= bottom; y++) for (const inset of [0, 1]) { paint(left + inset, y); paint(right - inset, y); }
  writeFileSync(file, PNG.sync.write(png));
}

async function contrastFindings(page) {
  const result = await new AxeBuilder({ page }).withRules(["color-contrast"]).analyze();
  const found = [];
  for (const violation of result.violations) {
    for (const node of violation.nodes) {
      const selector = node.target.join(" ");
      const box = await page.evaluate((query) => {
        const element = document.querySelector(query);
        if (!element) return null;
        const rect = element.getBoundingClientRect();
        return { x: Math.round(rect.left + scrollX), y: Math.round(rect.top + scrollY), width: Math.round(rect.width), height: Math.round(rect.height) };
      }, selector).catch(() => null);
      found.push({ detector: "contrast", severity: "warn", selector, message: node.any[0]?.message ?? "Text contrast is below the target", box, evidence: { data: node.any[0]?.data ?? null } });
    }
  }
  return found;
}

const token = target === "app" ? await login() : null;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const findings = [];
const skipped = [];
const cells = [];
let pages = 0;

for (const entry of targets()) {
  if (entry.auth && !token) { skipped.push(`${entry.name}: needs PARITY_PASSPHRASE`); continue; }
  for (const theme of themes) {
    for (const width of widths) {
      const label = `${entry.name}-${theme}-${width}`;
      const context = await browser.newContext({ viewport: { width, height: width >= 1000 ? 900 : 844 }, reducedMotion: "reduce" });
      await context.addInitScript(([mode, jwt]) => {
        if (mode !== "board") localStorage.setItem("folio-mode", mode);
        if (jwt) localStorage.setItem("folio_token", jwt);
        window.__shift = 0;
        new PerformanceObserver((entries) => { for (const item of entries.getEntries()) if (!item.hadRecentInput) window.__shift += item.value; }).observe({ type: "layout-shift", buffered: true });
      }, [theme, entry.auth ? token : null]);
      const page = await context.newPage();
      const runtime = [];
      page.on("console", (message) => { if (message.type() === "error") runtime.push({ detector: "console-error", severity: "error", message: message.text().slice(0, 300), cause: message.text().replace(/\d+/g, "N").slice(0, 80) }); });
      page.on("pageerror", (error) => runtime.push({ detector: "console-error", severity: "error", message: String(error.message).slice(0, 300), cause: String(error.message).replace(/\d+/g, "N").slice(0, 80) }));
      page.on("requestfailed", (request) => { if (!/favicon/.test(request.url())) runtime.push({ detector: "failed-request", severity: "error", message: `${request.method()} ${new URL(request.url()).pathname} failed: ${request.failure()?.errorText}`, cause: new URL(request.url()).pathname.replace(/[0-9a-f-]{8,}/g, ":id") }); });
      page.on("response", (response) => { if (response.status() >= 400 && !/favicon/.test(response.url())) runtime.push({ detector: "failed-request", severity: response.status() >= 500 ? "error" : "warn", message: `${response.request().method()} ${new URL(response.url()).pathname} answered ${response.status()}`, cause: `${response.status()} ${new URL(response.url()).pathname.replace(/[0-9a-f-]{8,}/g, ":id")}` }); });

      try {
        await page.goto(entry.url, { waitUntil: "networkidle", timeout: 30_000 });
      } catch (error) {
        runtime.push({ detector: "failed-request", severity: "error", message: `Could not load ${entry.url}: ${String(error.message).split("\n")[0]}`, cause: "load" });
      }
      pages += 1;
      cells.push(`${entry.name} · ${theme} · ${width}`);
      const raw = [
        ...runtime,
        ...(await page.evaluate(detectInPage, { tapTargetPx: TAP_TARGET_PX, touchMaxWidth: TOUCH_MAX_WIDTH }).catch(() => [])),
        ...(await contrastFindings(page).catch(() => [])),
      ];
      const shift = await page.evaluate(() => window.__shift ?? 0);
      if (shift > SHIFT_LIMIT) raw.push({ detector: "layout-shift", severity: "warn", message: `Layout shifted by ${shift.toFixed(2)} while loading (limit ${SHIFT_LIMIT})`, cause: "layout-shift", evidence: { shift } });

      const shot = `shots/${label}.png`;
      await page.screenshot({ path: join(outDir, shot), fullPage: true, animations: "disabled" });
      let crops = 0;
      for (const item of raw) {
        const finding = makeFinding({ ...item, screen: entry.name, route: entry.route ?? entry.url, theme, viewport: width, shot });
        if (item.box && item.box.width >= 0 && crops < MAX_CROPS_PER_PAGE) {
          const cropFile = `crops/${label}-${crops}.png`;
          await cropWithBox(page, item.box, join(outDir, cropFile)).catch(() => {});
          finding.shot = cropFile;
          crops += 1;
        }
        findings.push(finding);
      }
      await context.close();
      console.log(`${label}: ${raw.length} finding(s)`);
    }
  }
}
await browser.close();

if (!args.includes("--no-source")) {
  for (const item of sourceFindings(resolve(here, "../../styles"))) findings.push(makeFinding({ ...item, screen: "styles" }));
}

const report = buildReport(findings, { target, base: target === "app" ? base : null, widths, themes, pages, skipped, cells, at: new Date().toISOString() });
writeFileSync(join(outDir, "findings.json"), JSON.stringify(report, null, 2));
console.log(`\n${pages} page(s), ${report.summary.error} error, ${report.summary.warn} warn, ${report.summary.info} info; ${report.groups.length} cause(s) → ${join(outDir, "findings.json")}`);
for (const group of report.groups.slice(0, 15)) console.log(`${group.severity.padEnd(5)} ×${String(group.count).padEnd(3)} ${group.detector}: ${group.message}`);
for (const note of skipped) console.log(`skipped ${note}`);
if (args.includes("--upload")) {
  if (!token) {
    console.error("--upload needs --target app and PARITY_PASSPHRASE");
    process.exit(2);
  }
  // The page keeps the groups and the cells that were looked at; the full findings stay in findings.json.
  const body = { run: report.run, groups: report.groups };
  const response = await fetch(`${api}/api/admin/screens/report`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
  console.log(response.ok ? `uploaded: ${JSON.stringify(await response.json())}` : `upload failed: ${response.status} ${await response.text()}`);
  if (!response.ok) process.exit(2);
}
process.exit(report.summary.error > 0 && !args.includes("--report-only") ? 1 : 0);
