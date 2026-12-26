// Draws the scene each theme gives a share picture (lib/socialImage.tsx): `node scripts/share-pictures.mjs [theme …]`. It needs no running
// site. Run it again after changing what stands in a theme's scene on Home. Writes public/festivals/<theme>-share.png, by night and
// see-through, as the card has a dark ground of its own.
import { writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { rolldown } from "rolldown";
import sharp from "sharp";
import { FESTIVALS, WORLDS } from "../lib/outfits.ts";

const ROOT = new URL("..", import.meta.url).pathname;

const drawing = `import { loadCostume } from "./lib/festivals";
import { sceneOf } from "./lib/festival/alive";
import { plainHour } from "./lib/festival/hour";
import { SCENE } from "./lib/festival/backdrop";
import { lookOf } from "./lib/festival/look";
import { CARD_COLORS, SCENE_HEIGHT, SCENE_WIDTH } from "./lib/socialCard";
const ground = CARD_COLORS.bg.match(/[0-9a-f]{2}/g).map((part) => parseInt(part, 16));
const SKY_FADES = 44;
window.drawScene = async (theme) => {
  const scale = SCENE_WIDTH / SCENE.width;
  // A reader who is on the way, and a story that has been told: there is most to see then.
  const look = lookOf(ground, scale, { light: false, hour: plainHour(false), finished: 6, series: { finished: 2, posts: 5 }, own: {} });
  const costume = (await loadCostume(theme, "home"))(look, true);
  const canvas = Object.assign(document.createElement("canvas"), { width: SCENE_WIDTH, height: SCENE_HEIGHT });
  const picture = canvas.getContext("2d");
  for (const { still, move } of sceneOf(costume, look, { along: { share: 1 }, found: 0 })) {
    for (const draw of [still, move]) {
      if (!draw) continue;
      // Each on a sheet of its own, as on the page: some rub out what they drew before.
      const sheet = Object.assign(document.createElement("canvas"), { width: canvas.width, height: canvas.height });
      const pen = sheet.getContext("2d");
      pen.scale(scale, scale);
      pen.translate(-SCENE.left, 0);
      pen.lineCap = pen.lineJoin = "round";
      draw(pen, 0);
      picture.drawImage(sheet, 0, 0);
    }
  }
  // On the page the scene goes up behind the header. Here it would end in a straight edge under the words.
  const fade = picture.createLinearGradient(0, 0, 0, SKY_FADES);
  for (let at = 0; at <= 1; at += 0.1) fade.addColorStop(at, \`rgb(0 0 0 / \${at * at * (3 - 2 * at)})\`);
  picture.globalCompositeOperation = "destination-in";
  picture.fillStyle = fade;
  picture.fillRect(0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/png");
};`;

const ENTRY = "share-pictures";
const bundle = await rolldown({
  input: ENTRY,
  cwd: ROOT,
  logLevel: "silent",
  plugins: [{ name: ENTRY, resolveId: (id) => (id === ENTRY ? `${ROOT}${ENTRY}.ts` : undefined), load: (id) => (id === `${ROOT}${ENTRY}.ts` ? drawing : undefined) }],
});
const { output } = await bundle.generate({ format: "iife", codeSplitting: false });

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const page = await browser.newPage();
// Clockwork city's clock shows the real time.
await page.clock.setFixedTime(new Date(2026, 11, 1, 22, 10));
await page.addScriptTag({ content: output[0].code });
const asked = process.argv.slice(2);
for (const theme of asked.length ? asked : [...FESTIVALS, ...WORLDS]) {
  const picture = await page.evaluate((name) => window.drawScene(name), theme);
  // 256 colours: some messengers leave out a card over 600 KB, and a cover may have to fit in as well.
  await writeFile(`${ROOT}public/festivals/${theme}-share.png`, await sharp(Buffer.from(picture.split(",")[1], "base64")).png({ palette: true, quality: 100, effort: 10 }).toBuffer());
}
await browser.close();
