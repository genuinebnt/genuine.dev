// Takes the pictures Settings → Festivals shows: `node scripts/festival-pictures.mjs [festival …]` with the site running
// (scripts/sandbox.sh up). Run it again after changing a festival's drawings. Writes public/festivals/<festival>-<view>-<mode>.webp.
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
import sharp from "sharp";

const SITE = process.env.SITE_URL ?? "http://localhost:3107";
const OUT = new URL("../public/festivals/", import.meta.url).pathname;
const ARTICLE = "/writing/postgres-mvcc-dead-tuples-and-vacuum";
const VIEWS = { home: ["/", 0], article: [ARTICLE, 1400], footer: ["/", Infinity] };
/** Long enough for a scene's slow parts (a sleigh, a rocket) to be in the picture, and for the page's entrances to end. */
const SETTLED_MS = 2500;

const festivals = process.argv.slice(2);
if (festivals.length === 0) festivals.push("christmas", "new_year", "winter", "valentine", "spring", "easter", "night_sky", "autumn", "halloween");
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});

async function take(festival, view, mode) {
  const [path, scroll] = VIEWS[view];
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, colorScheme: mode });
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
}

for (const festival of festivals) await Promise.all(Object.keys(VIEWS).flatMap((view) => ["dark", "light"].map((mode) => take(festival, view, mode))));
await browser.close();
