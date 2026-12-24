// Takes the pictures Settings → Festivals and Appearance show: `node scripts/festival-pictures.mjs [festival …]` with the site running
// (scripts/sandbox.sh up). Run it again after changing a festival's drawings. Writes public/festivals/<festival>-<view>-<mode>.webp,
// and scene-<scenery>-<mode>.webp for the choices of scenery.
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
import sharp from "sharp";

const SITE = process.env.SITE_URL ?? "http://localhost:3107";
const OUT = new URL("../public/festivals/", import.meta.url).pathname;
const ARTICLE = "/writing/postgres-mvcc-dead-tuples-and-vacuum";
const VIEWS = { home: ["/", 0], article: [ARTICLE, 1400], footer: ["/", Infinity] };
/** Long enough for a scene's slow parts (a sleigh, a rocket) to be in the picture, and for the page's entrances to end. */
const SETTLED_MS = 2500;
/** Home's corner, for the small picture of each choice of scenery. The seasons are shown by one of them. */
const SCENE = { left: 1880, top: 214, width: 900, height: 349 };
/** Scenery that lasts all year. */
const WORLDS = ["quest", "space", "arcade", "neon", "sky", "deep", "ninja", "slice", "tiny", "clockwork", "library", "overgrown"];
const SCENERY = { ...Object.fromEntries(WORLDS.map((world) => [world, world])), spring: "seasons" };
const site = await (await fetch(`${process.env.API_URL ?? "http://localhost:3001"}/api/nav`)).json();
/** Scenery for the whole year grows with what a reader has finished, so its pictures show one who is on the way: two series and a few posts. */
const inSeries = new Set(site.series.flatMap(({ slugs }) => slugs));
const finished = [...site.series.toSorted((a, b) => a.slugs.length - b.slugs.length).slice(0, 2).flatMap(({ slugs }) => slugs), ...site.writing.filter((slug) => !inSeries.has(slug)).slice(0, 2)];
const HISTORY = JSON.stringify(Object.fromEntries(finished.map((slug) => [slug, { percent: 100, updatedAt: 0 }])));

const festivals = process.argv.slice(2);
if (festivals.length === 0) festivals.push("christmas", "new_year", "winter", "lunar_new_year", "valentine", "spring", "easter", "night_sky", "autumn", "halloween", ...WORLDS);
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});

async function take(festival, view, mode) {
  const [path, scroll] = VIEWS[view];
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, colorScheme: mode });
  if (WORLDS.includes(festival)) await page.addInitScript((history) => localStorage.setItem("folio-progress", history), HISTORY);
  // Midday, so the sky is the same whenever this runs.
  await page.clock.setFixedTime(new Date(2026, 11, 1, 12));
  await page.goto(`${SITE}${path}?festival=${festival}`);
  await page.waitForFunction(() => document.documentElement.dataset.festivalReady !== undefined);
  if (scroll) await page.evaluate((y) => window.scrollTo(0, Math.min(y, document.body.scrollHeight)), Number.isFinite(scroll) ? scroll : 1e6);
  await page.addStyleTag({ content: "nextjs-portal { display: none; }" });
  await page.waitForTimeout(SETTLED_MS);
  const picture = await page.screenshot();
  await page.close();
  await sharp(picture).resize(960).webp({ quality: 82 }).toFile(`${OUT}${festival}-${view}-${mode}.webp`);
  if (view === "home" && SCENERY[festival]) await sharp(picture).extract(SCENE).resize(800).webp({ quality: 86 }).toFile(`${OUT}scene-${SCENERY[festival]}-${mode}.webp`);
}

for (const festival of festivals) await Promise.all(Object.keys(VIEWS).flatMap((view) => ["dark", "light"].map((mode) => take(festival, view, mode))));
await browser.close();
