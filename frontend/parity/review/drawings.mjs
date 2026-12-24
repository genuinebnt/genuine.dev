/** Takes each drawing of a page as a picture and says what of it a second browser left out. */
import { PNG } from "pngjs";

/** Smaller than this, an svg is an icon: a missing one shows on every page and needs no comparison. */
const SMALLEST = { width: 60, height: 30 };
/** How far apart two colours are before they count as different, per channel together. */
const DIFFERENT = 72;
/** Browsers smooth and round edges in their own way: a pixel may be this far from its twin. */
const REACH = 2;
/** What is left out is judged in squares of this side, so that one small part is seen in a large drawing. */
const SQUARE = 32;
/** This many pixels of a square gone is a part gone. An arrowhead is about 100. */
const GONE = 40;

/** The drawings of `page` in order, each a picture without its words: letters are drawn a little differently by every browser. */
export async function drawingsOf(page) {
  await page.addStyleTag({ content: "svg text, svg foreignObject { visibility: hidden !important; } header, [class*='dock'], .sk-jump { visibility: hidden !important; }" });
  // What stays on the screen while the page moves would stand over a drawing.
  const names = await page.evaluate(({ width, height }) => {
    for (const element of document.querySelectorAll("body *")) if (["fixed", "sticky"].includes(getComputedStyle(element).position)) element.style.setProperty("visibility", "hidden", "important");
    const drawings = [...document.querySelectorAll("main svg")].filter((svg) => {
      const box = svg.getBoundingClientRect();
      return box.width >= width && box.height >= height && !svg.parentElement.closest("svg") && svg.checkVisibility({ visibilityProperty: true, opacityProperty: true });
    });
    return drawings.map((svg, at) => {
      svg.setAttribute("data-drawing", String(at));
      const near = svg.closest("figure, [id], [class]:not(svg)");
      return `drawing ${at + 1}${near ? ` in ${near.tagName.toLowerCase()}${near.className ? `.${String(near.className).trim().split(/\s+/).join(".")}` : ""}` : ""}`;
    });
  }, SMALLEST);
  const pictures = [];
  for (const [at, name] of names.entries()) {
    pictures.push({ name, picture: await page.locator(`[data-drawing="${at}"]`).screenshot({ animations: "disabled", timeout: 8000 }).catch(() => null) });
  }
  return pictures;
}

/** The part of `there` that `here` lacks: the worst square and how many of its pixels are gone, or `null` when it is all there. */
export function missingPart(there, here) {
  const [a, b] = [PNG.sync.read(there), PNG.sync.read(here)];
  if (Math.abs(a.width - b.width) > Math.max(8, a.width * 0.05) || Math.abs(a.height - b.height) > Math.max(8, a.height * 0.05)) {
    return { x: 0, y: 0, gone: Infinity, why: `it is ${b.width} by ${b.height} and not ${a.width} by ${a.height}` };
  }
  const [width, height] = [Math.min(a.width, b.width), Math.min(a.height, b.height)];
  const apart = (x, y, atX, atY) => {
    const [p, q] = [(y * a.width + x) * 4, (atY * b.width + atX) * 4];
    return Math.abs(a.data[p] - b.data[q]) + Math.abs(a.data[p + 1] - b.data[q + 1]) + Math.abs(a.data[p + 2] - b.data[q + 2]);
  };
  // Its own colour close by, or anything drawn there: a thin line that falls between two pixels is paler, not gone.
  const isThere = (x, y) => {
    let [darkest, lightest] = [765, 0];
    for (let atY = Math.max(0, y - REACH); atY <= Math.min(height - 1, y + REACH); atY++) {
      for (let atX = Math.max(0, x - REACH); atX <= Math.min(width - 1, x + REACH); atX++) {
        if (apart(x, y, atX, atY) <= DIFFERENT) return true;
        const at = (atY * b.width + atX) * 4;
        const light = b.data[at] + b.data[at + 1] + b.data[at + 2];
        [darkest, lightest] = [Math.min(darkest, light), Math.max(lightest, light)];
      }
    }
    return lightest - darkest > DIFFERENT / 2;
  };
  // Squares overlap by half, so a part on the edge of one is whole in the next.
  const half = SQUARE / 2;
  const squares = new Map();
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (apart(x, y, x, y) <= DIFFERENT || isThere(x, y)) continue;
      const [column, row] = [Math.floor(x / half), Math.floor(y / half)];
      for (const at of [column - 1, column]) for (const down of [row - 1, row]) squares.set(`${at},${down}`, (squares.get(`${at},${down}`) ?? 0) + 1);
    }
  }
  const [place, gone] = [...squares].reduce((worst, square) => (square[1] > worst[1] ? square : worst), ["", 0]);
  if (gone < GONE) return null;
  const [column, row] = place.split(",").map(Number);
  return { x: Math.max(0, column * half), y: Math.max(0, row * half), gone, why: `${gone} pixels are gone near ${Math.max(0, column * half)}, ${Math.max(0, row * half)}` };
}
