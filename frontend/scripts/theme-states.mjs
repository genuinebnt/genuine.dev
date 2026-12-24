// Takes pictures of a theme's Home as real readers have it, to look at before a change to a theme is merged:
// `node scripts/theme-states.mjs <folder> <theme …>` with the site running (scripts/sandbox.sh up). A scene that is fine with six posts
// read can be cluttered with sixty, and one that is fine at noon can be wrong at dusk. Writes one sheet for the light look, one for the
// dark and one for phones per theme, and every picture by itself at twice its size.
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import sharp from "sharp";
import { DAY_MS } from "../lib/dates.ts";
import { FESTIVALS, WORLDS } from "../lib/outfits.ts";

const SITE = process.env.SITE_URL ?? "http://localhost:3107";
/** The first and the last days of each festival, for the beginning and the end of its story; a world's goes on by weeks. */
const DAYS = {
  christmas: ["2027-12-03", "2027-12-24"],
  new_year: ["2027-12-27", "2027-12-31"],
  winter: ["2027-01-06", "2027-02-24"],
  lunar_new_year: ["2027-02-04", "2027-02-19"],
  valentine: ["2027-02-13", "2027-02-14"],
  spring: ["2027-03-22", "2027-05-28"],
  easter: ["2027-03-26", "2027-03-28"],
  night_sky: ["2027-08-10", "2027-08-13"],
  autumn: ["2027-09-25", "2027-11-28"],
  halloween: ["2027-10-25", "2027-10-31"],
};
const WORLD_DAYS = ["2027-03-08", "2027-06-21"];
/** Clocks of a place whose sun rises about six and sets about six all year, so one time of day is dusk for every theme. */
const ZONE = "Asia/Kolkata";
const [DAWN, NOON, DUSK, NIGHT, SMALL_HOURS] = ["06:20", "12:00", "18:00", "22:00", "02:00"];
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const DESKTOP = { viewport: { width: 1440, height: 900 } };
/** What a picture shows of the page, in CSS pixels. */
const CORNER = { desktop: { x: 720, y: 137, width: 720, height: 283 }, phone: { x: 0, y: 0, width: 390, height: 560 } };
/** `found` is how many days ago the hidden thing was pressed. */
const STATES = [
  { name: "noon, nothing read", mode: "light", read: 0, at: NOON },
  { name: "noon, 6 read", mode: "light", read: 6, at: NOON },
  { name: "noon, 60 read", mode: "light", read: 60, at: NOON, isLast: true, found: 0 },
  { name: "dusk, 60 read", mode: "light", read: 60, at: DUSK, isLast: true, found: 0 },
  { name: "night, 60 read", mode: "light", read: 60, at: NIGHT, isLast: true, found: 1 },
  { name: "dawn, 6 read", mode: "light", read: 6, at: DAWN, isLast: true },
  { name: "nothing read", mode: "dark", read: 0, at: NIGHT },
  { name: "6 read", mode: "dark", read: 6, at: NIGHT, found: 0 },
  { name: "60 read", mode: "dark", read: 60, at: NIGHT, isLast: true, found: 0 },
  { name: "dusk, 60 read", mode: "dark", read: 60, at: DUSK, isLast: true, found: 1 },
  { name: "2 in the morning, 60 read", mode: "dark", read: 60, at: SMALL_HOURS, isLast: true },
  { name: "phone, noon, 6 read", mode: "light", read: 6, at: NOON, isPhone: true },
  { name: "phone, dusk, 60 read", mode: "light", read: 60, at: DUSK, isLast: true, found: 0, isPhone: true },
  { name: "phone, night, 60 read", mode: "dark", read: 60, at: NIGHT, isLast: true, found: 0, isPhone: true },
];
const SHEETS = [
  { name: "light", columns: 2, holds: ({ mode, isPhone }) => mode === "light" && !isPhone },
  { name: "dark", columns: 2, holds: ({ mode, isPhone }) => mode === "dark" && !isPhone },
  { name: "phone", columns: 3, holds: ({ isPhone }) => isPhone },
];
const LABEL_HEIGHT = 32;
const GAP = 8;

const [folder, ...asked] = process.argv.slice(2);
if (!folder) throw new Error("Say where the pictures go: node scripts/theme-states.mjs <folder> [theme …]");
const themes = asked.length > 0 ? asked : [...FESTIVALS, ...WORLDS];
await mkdir(folder, { recursive: true });
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});

async function take(theme, { mode, read, at, isLast = false, found, isPhone = false }) {
  const day = (DAYS[theme] ?? WORLD_DAYS)[isLast ? 1 : 0];
  const context = await browser.newContext({ ...(isPhone ? PHONE : DESKTOP), deviceScaleFactor: 2, timezoneId: ZONE });
  const kept = {
    themePrefs: { mode },
    "folio-progress": Object.fromEntries(Array.from({ length: read }, (_, i) => [`post-${i}`, { percent: 100, updatedAt: 1 }])),
    festivalFound: found === undefined ? {} : { [theme]: Date.parse(day) / DAY_MS - found },
  };
  await context.addInitScript((items) => Object.entries(items).forEach(([key, value]) => localStorage.setItem(key, JSON.stringify(value))), kept);
  const page = await context.newPage();
  await page.goto(`${SITE}/?festival=${theme}&now=${day}T${at}`);
  await page.waitForFunction(() => document.documentElement?.dataset.festivalReady !== undefined);
  await page.addStyleTag({ content: "nextjs-portal { display: none; }" });
  await page.waitForTimeout(2000);
  const picture = await page.screenshot({ clip: CORNER[isPhone ? "phone" : "desktop"] });
  await context.close();
  return picture;
}

async function sheet(shots, columns) {
  const { width, height } = await sharp(shots[0].picture).metadata();
  const [cell, row] = [width + GAP, height + LABEL_HEIGHT];
  const label = (text) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${LABEL_HEIGHT}"><text x="8" y="23" font-family="sans-serif" font-size="22" fill="#fff">${text}</text></svg>`);
  const placed = shots.flatMap(({ name, picture }, i) => {
    const [left, top] = [(i % columns) * cell, Math.floor(i / columns) * row];
    return [{ input: label(name), left, top }, { input: picture, left, top: top + LABEL_HEIGHT }];
  });
  return sharp({ create: { width: columns * cell - GAP, height: Math.ceil(shots.length / columns) * row, channels: 3, background: "#5a003c" } }).composite(placed).png().toBuffer();
}

for (const theme of themes) {
  const shots = [];
  const waiting = STATES.entries();
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (const [i, state] of waiting) shots[i] = { ...state, picture: await take(theme, state) };
  }));
  await Promise.all(shots.map(({ mode, name, picture }) => writeFile(`${folder}/${theme}-${mode}-${name.replaceAll(/\W+/g, "-")}.png`, picture)));
  for (const { name, columns, holds } of SHEETS) await writeFile(`${folder}/${theme}.${name}.png`, await sheet(shots.filter(holds).map((shot) => ({ ...shot, name: `${theme}: ${shot.name}` })), columns));
}
await browser.close();
