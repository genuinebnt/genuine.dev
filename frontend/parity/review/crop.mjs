import { PNG } from "pngjs";
import { writeFileSync } from "node:fs";

/** Draws a box around the problem on a crop of the full-page screenshot. */
export async function cropWithBox(page, box, file) {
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
