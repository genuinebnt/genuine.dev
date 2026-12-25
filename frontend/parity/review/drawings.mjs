/** Takes each drawing of a page as pictures and says what of it a second browser left out. */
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

/**
 * The drawings of `page` in order, each as pictures of its parts without its words: letters are drawn a little differently by
 * every browser. A drawing wider or taller than the phone is taken a screen at a time, as a reader would move over it, because
 * WebKit draws nothing outside the screen.
 */
export async function drawingsOf(page) {
  await page.addStyleTag({ content: `
    svg :is(text, foreignObject) { visibility: hidden !important; }
    /* A block that gets its real height only near the screen would push a drawing away while its picture is taken. */
    :not(svg, svg *) { content-visibility: visible !important; mask-image: none !important; scroll-behavior: auto !important; scroll-snap-type: none !important; }
  ` });
  // Once down the page: what is fetched or built only near the screen takes its place before the drawings are counted.
  await page.evaluate(async () => {
    for (let top = 0; top < document.documentElement.scrollHeight; top += window.innerHeight) {
      window.scrollTo({ top, behavior: "instant" });
      await new Promise((done) => setTimeout(done, 60));
    }
  });
  await page.waitForLoadState("networkidle", { timeout: 4000 }).catch(() => {});
  // A cover is an empty frame until its code has come, which a busy runner can take longer over. One that stays empty is counted as missing.
  await page.waitForFunction(() => !document.querySelector("main .cva:empty"), undefined, { timeout: 15_000 }).catch(() => {});
  const names = await page.evaluate(({ width, height }) => {
    // What stays on the screen while the page moves would stand over a drawing.
    for (const element of document.querySelectorAll("body *")) if (["fixed", "sticky"].includes(getComputedStyle(element).position)) element.style.setProperty("visibility", "hidden", "important");
    const drawings = [...document.querySelectorAll("main svg")].filter((svg) => {
      const box = svg.getBoundingClientRect();
      // The roots and braces of a formula are letters too.
      return box.width >= width && box.height >= height && !svg.parentElement.closest("svg, .katex") && svg.checkVisibility({ visibilityProperty: true, opacityProperty: true });
    });
    return drawings.map((svg, at) => {
      svg.setAttribute("data-drawing", String(at));
      const near = svg.parentElement.closest("[class]");
      return `drawing ${at + 1}${near ? ` in .${near.className.trim().split(/\s+/).join(".")}` : ""}`;
    });
  }, SMALLEST);
  const drawings = [];
  for (const [at, name] of names.entries()) drawings.push({ name, parts: await partsOf(page, at) });
  return drawings;
}

async function partsOf(page, at) {
  const { width, height } = await page.evaluate((drawing) => {
    const box = document.querySelector(`[data-drawing="${drawing}"]`).getBoundingClientRect();
    return { width: box.width, height: box.height };
  }, at);
  const screen = page.viewportSize();
  const parts = [];
  for (let top = 0; top < height - 1; top += screen.height) {
    let left = 0;
    while (left < width - 1) {
      const { seen, picture } = await pictureFrom(page, { at, left, top });
      if (!seen) break;
      parts.push({ picture, left: Math.round(seen.left), top });
      if (seen.right <= left + 1) break;
      left = seen.right;
    }
  }
  return parts;
}

/** A picture of what is seen from `place` on. Taken again when the page moved under it. */
async function pictureFrom(page, place) {
  for (let tries = 0; ; tries++) {
    const seen = await bringIntoView(page, place);
    if (!seen) return {};
    const picture = await page.screenshot({ clip: seen.clip, animations: "disabled" });
    const [left, top] = await page.evaluate((at) => {
      const box = document.querySelector(`[data-drawing="${at}"]`).getBoundingClientRect();
      return [box.left, box.top];
    }, place.at);
    if (Math.abs(left - seen.box.left) + Math.abs(top - seen.box.top) < 0.5) return { seen, picture };
    if (tries === 4) throw new Error(`drawing ${place.at + 1} does not hold still`);
  }
}

/** Moves the page and the drawing's own scroller until the point (`left`, `top`) of the drawing is at the start of what is seen, and says what is seen then. */
const bringIntoView = (page, place) =>
  page.evaluate(async ({ at, left, top }) => {
    const svg = document.querySelector(`[data-drawing="${at}"]`);
    const frame = () => new Promise((done) => requestAnimationFrame(done));
    const around = [];
    for (let element = svg.parentElement; element && element !== document.body; element = element.parentElement) if (getComputedStyle(element).overflowX !== "visible") around.push(element);
    const scroller = around.find((element) => element.scrollWidth > element.clientWidth + 1);
    let before = null;
    // Until it holds still: pictures and fonts above it may still be taking their place.
    for (let tries = 0; tries < 60; tries++) {
      const box = svg.getBoundingClientRect();
      window.scrollBy({ top: box.top + top, behavior: "instant" });
      if (scroller) scroller.scrollLeft += box.left + left - scroller.getBoundingClientRect().left;
      await frame();
      const now = svg.getBoundingClientRect();
      if (before && Math.abs(before.top - now.top) + Math.abs(before.left - now.left) < 0.1 && tries > 2) break;
      before = now;
    }
    const box = svg.getBoundingClientRect();
    const edges = { left: Math.max(0, box.left), top: Math.max(0, box.top, box.top + top), right: Math.min(document.documentElement.clientWidth, box.right), bottom: Math.min(window.innerHeight, box.bottom) };
    for (const element of around) {
      const clip = element.getBoundingClientRect();
      edges.left = Math.max(edges.left, clip.left);
      edges.right = Math.min(edges.right, clip.right);
      edges.top = Math.max(edges.top, clip.top);
      edges.bottom = Math.min(edges.bottom, clip.bottom);
    }
    // Whole pixels inside it, so that the edge of the drawing is not half the page behind it.
    const [x, y, right, bottom] = [Math.ceil(edges.left), Math.ceil(edges.top), Math.floor(edges.right), Math.floor(edges.bottom)];
    if (right - x < 1 || bottom - y < 1) return null;
    return { clip: { x, y, width: right - x, height: bottom - y }, box: { left: box.left, top: box.top }, left: x - box.left, right: edges.right - box.left };
  }, place);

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
