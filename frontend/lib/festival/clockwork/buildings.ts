import { timeNow } from "../clock";
import type { Kit } from "../kit";
import { seeded, type Pen, type Rgb } from "../look";
import type { ClockPeople } from "./people";
import { BLUED, BRASS, ENAMEL, IRON, ROSE, SERIF, SLATE, STONE, VERDIGRIS, WOOD, n, ticking, type ClockThings } from "./things";

/** A house: how large, how far away (`s` is how many pixels a metre is there), and what it is built of. */
export type House = { w: number; h: number; roof: number; wall?: Rgb; tile?: Rgb; rows?: number; cols?: number; gable?: boolean; seed: number; away: number; k: Kit; s: number; smoke?: boolean };

/** Where the chimney of a house at x, y stands: on the ridge, or on one slope of a gable, and never at the same place in two that are side by side. */
export function chimneyOf(x: number, y: number, { w, h, roof, gable, seed, s }: House) {
  const q = seeded(seed + 526);
  const [ridge, wide] = [y - h - roof, s * 0.8];
  const [place, rise] = [q(), s * (0.75 + q() * 0.5)];
  if (gable) {
    const middle = x + (place < 0.5 ? -1 : 1) * w * (0.17 + (place % 0.5) * 0.2);
    return { middle, wide, top: ridge - rise * 0.6, foot: (at: number) => ridge + (Math.abs(at - x) / (w / 2)) * roof };
  }
  const room = Math.max(0, w / 2 - leanOf(w, roof) - s * 0.9);
  return { middle: x + (place * 2 - 1) * room, wide, top: ridge - rise, foot: () => ridge + s * 0.4 };
}
/** How far the ends of a hipped roof lean in. */
const leanOf = (w: number, roof: number) => Math.min(roof * 0.5, w * 0.2);

/** The houses of the town, the workshop on the corner and the house of the great wheel. */
export function clockBuildings(things: ClockThings, { oiling }: ClockPeople, { finished, smokes }: { finished: number; smokes: boolean }) {
  const { light, isLit, pick, hue, near, distant, lit, glass: glassOf, metal, shine, wheel, meshed, jewel, screw, smallClock, barDial, hands } = things;

  /** A thread of smoke that goes up from x, y and is gone after `high`. */
  const smoke = (g: Pen, x: number, y: number, high: number) => {
    if (!smokes) return;
    const thread = g.createLinearGradient(0, y, 0, y - high);
    for (const [share, alpha] of [[0, 0.6], [0.5, 0.3], [1, 0]]) thread.addColorStop(share, `rgba(${pick("150,160,178", "150,158,182")},${alpha})`);
    near.draw(g, `M${n(x)} ${n(y)}c${n(high * 0.16)} ${n(-high * 0.24)} ${n(-high * 0.12)} ${n(-high * 0.4)} ${n(high * 0.05)} ${n(-high * 0.62)}q${n(high * 0.12)} ${n(-high * 0.18)} ${n(high * 0.04)} ${n(-high * 0.38)}`, high * 0.09, thread);
  };
  /** A chimney of brick. `foot` says how high the roof is at a place: the foot is cut to it. Far off only its stub is left. */
  const chimney = (g: Pen, k: Kit, { middle, wide, top, foot }: ReturnType<typeof chimneyOf>, away: number, width: number) => {
    const [l, r] = [middle - wide / 2, middle + wide / 2];
    k.form(g, `M${n(l)} ${n(foot(l))}L${n(l)} ${n(top)}L${n(r)} ${n(top)}L${n(r)} ${n(foot(r))}Z`, hue(ROSE, away, 0.2), width);
    if (wide < 2) return;
    k.plate(g, middle - wide * 0.24, top - wide * 0.5, wide * 0.48, wide * 0.5, 0, hue(ROSE, away, 0.02), width * 0.8);
    k.plate(g, l - wide * 0.14, top - wide * 0.1, wide * 1.28, wide * 0.26, 0, hue(STONE, away, 0.06), width * 0.8);
    if (wide > 7) for (let y = top + 3.4, v = 0; y < Math.min(foot(l), foot(r)); y += 2.6, v++) k.draw(g, `M${n(l)} ${n(y)}L${n(r)} ${n(y)}M${n(l + wide * (v % 2 ? 0.3 : 0.62))} ${n(y)}l0-2.4`, 0.22);
  };

  /** A house with its foot at x, y. */
  const house = (g: Pen, x: number, y: number, it: House) => {
    const { w, h, roof, wall = ENAMEL, tile = SLATE, rows = 2, cols = 3, gable, seed, away, k, s } = it;
    const onRoof = chimneyOf(x, y, it);
    const q = seeded(seed);
    const [l, t] = [x - w / 2, y - h];
    const fine = Math.min(0.5, 0.24 + s * 0.05);
    const finial = (cx: number, foot: number) => (k.draw(g, `M${n(cx)} ${n(foot)}l0 ${n(-s * 0.7)}`, s * 0.16, hue(BRASS, away)), k.disc(g, cx, foot - s * 0.8, s * 0.24, hue(BRASS, away), 0));
    if (gable) {
      if (s > 2.4) finial(x, t - roof);
      k.form(g, `M${n(l)} ${n(y)}L${n(l)} ${n(t)}L${n(x)} ${n(t - roof)}L${n(l + w)} ${n(t)}L${n(l + w)} ${n(y)}Z`, hue(wall, away), fine);
      k.form(g, `M${n(l - s * 0.4)} ${n(t + s * 0.3)}L${n(x)} ${n(t - roof - s * 0.3)}L${n(l + w + s * 0.4)} ${n(t + s * 0.3)}L${n(l + w + s * 0.1)} ${n(t + s * 0.6)}L${n(x)} ${n(t - roof + s * 0.35)}L${n(l - s * 0.1)} ${n(t + s * 0.6)}Z`, hue(tile, away, 0.04), fine);
      k.disc(g, x, t - roof * 0.3, s * 0.46, hue(SLATE, away, 0.3), fine);
    } else {
      const lean = leanOf(w, roof);
      if (s > 2.4) finial(onRoof.middle > x ? l + lean : l + w - lean, t - roof);
      k.plate(g, l, t, w, h, 0, hue(wall, away), fine);
      k.form(g, `M${n(l - s * 0.35)} ${n(t)}L${n(l + lean)} ${n(t - roof)}L${n(l + w - lean)} ${n(t - roof)}L${n(l + w + s * 0.35)} ${n(t)}Z`, hue(tile, away), fine);
      if (s > 3) for (let v = 1; v < roof / (s * 0.5); v++) {
        const u = (v * s * 0.5) / roof;
        k.draw(g, `M${n(l - s * 0.35 + (lean + s * 0.35) * u)} ${n(t - roof * u)}L${n(l + w + s * 0.35 - (lean + s * 0.35) * u)} ${n(t - roof * u)}`, 0.22);
      }
      k.plate(g, l - s * 0.4, t - s * 0.1, w + s * 0.8, s * 0.26, s * 0.1, hue(BRASS, away, 0.06), fine * 0.8);
      if (s > 2.4) k.draw(g, `M${n(l + w - s * 0.3)} ${n(t + s * 0.1)}L${n(l + w - s * 0.3)} ${n(y)}`, s * 0.13, hue(BRASS, away, 0.14));
    }
    chimney(g, k, onRoof, away, fine);
    if (it.smoke) smoke(g, onRoof.middle, onRoof.top - s * 0.5, s * 3);
    // One door in each: a person is 1.75 metres, and it is 2.2.
    const door = s > 1.8 ? Math.floor(q() * cols) : -1;
    const [ww, wh] = [s * 0.95, s * 1.45];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const middle = l + (w * (c + 0.5)) / cols;
      const on = q() < 0.46;
      if (r === rows - 1 && c === door) {
        k.plate(g, middle - s * 0.55, y - s * 2.2, s * 1.1, s * 2.2, 0, hue(VERDIGRIS, away, 0.24), s > 3 ? 0.35 : 0);
        if (s > 3) k.plate(g, middle - s * 0.34, y - s * 2, s * 0.68, s * 0.7, 0, glassOf(seed, hue(SLATE, away, 0.1), lit(0.8 - away * 0.4), away), 0);
        continue;
      }
      const [wx, wy] = [middle - ww / 2, t + (h * (r + 0.5)) / rows - wh / 2 + s * 0.1];
      const day = hue(SLATE, away, 0.22);
      k.plate(g, wx, wy, ww, wh, 0, on ? glassOf(seed + r * 7 + c * 3, day, lit(0.86 - away * 0.55), away) : light ? day : hue(SLATE, away, 0.5), s > 3 ? 0.35 : 0);
      if (s > 3) {
        k.draw(g, `M${n(wx + ww / 2)} ${n(wy)}l0 ${n(wh)}M${n(wx)} ${n(wy + wh * 0.42)}l${n(ww)} 0`, 0.25, light ? hue(ENAMEL, away) : k.line);
        k.plate(g, wx - s * 0.15, wy + wh, ww + s * 0.3, s * 0.18, 0, hue(STONE, away, 0.1), 0.25);
      }
    }
  };
  /** Houses side by side from `from` to `to`, none like its neighbour, with their feet at `y`. In `groups` a few keep close together, and then there is open land. */
  const row = (g: Pen, seed: number, from: number, to: number, y: (x: number) => number, { s, away, k, gap = 0.3, groups }: { s: number; away: number; k: Kit; gap?: number; groups?: boolean }) => {
    const q = seeded(seed);
    let together = 2;
    for (let x = from; x < to; ) {
      const [w, h] = [s * (6 + q() * 5), s * (3.6 + q() * 2.6)];
      house(g, x + w / 2, y(x), { w, h, roof: s * (2 + q() * 1.2), wall: q() < 0.72 ? ENAMEL : ROSE, tile: q() < 0.76 ? SLATE : ROSE, rows: h > s * 4.4 ? 2 : 1, cols: Math.max(2, Math.round(w / (s * 2.4))), gable: q() < 0.34, seed: Math.round(x + 2000), away, k, s });
      x += w * (0.9 + q() * gap);
      if (groups && !--together) {
        x += s * (5 + q() ** 2 * 34);
        together = 1 + Math.floor(q() * 5);
      }
    }
  };

  const sash = (g: Pen, x: number, y: number, w: number, h: number, on: boolean) => {
    near.plate(g, x - 1, y - 1, w + 2, h + 2, 0.3, hue(ENAMEL), 0.45);
    const isOn = on && isLit(x);
    near.plate(g, x, y, w, h, 0, light ? (isOn ? "#ffcd74" : "rgb(190,206,218)") : isOn ? "rgb(248,204,134)" : "rgb(26,34,50)", 0.4);
    if (isOn && light) shine(g, x + w / 2, y + h / 2, h * 1.1, 0.34, x);
    if (light || isOn) for (const side of [1, -1]) near.at(g, side > 0 ? x : x + w, y, side, () => near.form(g, `M0 0L0 ${n(h * 0.8)}C${n(w * 0.24)} ${n(h * 0.6)} ${n(w * 0.3)} ${n(h * 0.3)} ${n(w * 0.34)} 0Z`, pick("rgb(244,242,234)", "rgb(214,162,100)"), 0.25));
    near.draw(g, `M${n(x)} ${n(y + h / 2)}l${w} 0M${n(x + w / 2)} ${n(y)}l0 ${h}`, 0.6, pick("#fdfcf6", "rgb(110,84,62)"));
    near.plate(g, x - 2.4, y + h + 0.6, w + 4.8, 1.8, 0.2, hue(STONE, 0, 0.06), 0.4);
  };
  /** Where each clock hangs or stands in the window, in the order they are finished, one for each post that is read: x, y, radius and what its rim is made of. */
  const FINISHED = [
    [8, -35.6, 4.4, 0], [33.4, -37, 3, 1], [20.4, -37.4, 3.2, 2], [29, -17.6, 3.2, 0], [13.4, -17.4, 2.6, 3], [20.6, -28.2, 2.4, 4], [5.6, -17.8, 3, 1], [35.6, -28.4, 2.2, 0],
    [36.6, -17.2, 2.4, 2], [27, -38.6, 2, 3], [21.6, -17, 2.2, 0], [27.6, -29.4, 2.4, 1], [14, -39.2, 1.8, 2], [27, -34.3, 1.7, 0], [14.6, -30.8, 1.8, 3], [37.6, -33.2, 1.6, 4],
  ] as const;
  /** The workshop on the corner, 160 high and at least 86 wide: its left wall is at x 0, and the street at y 0. */
  const workshop = (g: Pen, wide: number, fire = true) => {
    const k = near;
    const wall = hue(ENAMEL, 0, 0.03);
    const wood = hue(VERDIGRIS, 0, 0.22);
    const hipped = `M-4-107L10-142L${wide - 10}-142L${wide + 4}-107Z`;
    k.form(g, hipped, hue(SLATE), 0.55);
    k.inside(g, hipped, () => {
      for (let v = 1; v < 9; v++) {
        k.draw(g, `M-4 ${n(-107 - v * 3.9)}L${wide + 4} ${n(-107 - v * 3.9)}`, 0.28);
        for (let i = 0; i < wide / 6; i++) k.draw(g, `M${i * 6 + (v % 2) * 3} ${n(-107 - v * 3.9)}l0 3.9`, 0.22);
      }
    });
    k.plate(g, 9, -143.6, wide - 18, 2.4, 0.6, metal.brass, 0.45);
    chimney(g, k, { middle: 17.4, wide: 8.4, top: -155, foot: () => -137.6 }, 0, 0.5);
    if (fire) smoke(g, 17.4, -160, 20);
    // The bell on the ridge and the hammer that strikes it on the hour.
    for (const x of [59, 77]) k.plate(g, x, -158, 1.8, 15, 0.2, hue(IRON), 0.35);
    k.form(g, "M56-157.6L68.9-166L81.8-157.6Z", hue(SLATE, 0, 0.1), 0.45);
    k.disc(g, 68.9, -167, 1.2, metal.brass, 0.35);
    k.draw(g, "M68.9-158l0 2.6", 1);
    k.form(g, "M64-147C65.6-148.4 65.4-151 65.8-153C66.4-156.2 71.4-156.2 72-153C72.4-151 72.2-148.4 73.8-147Z", metal.brass, 0.45);
    k.disc(g, 68.9, -146.4, 1.1, metal.deep, 0.3);
    k.draw(g, "M61-145.6L62.6-152", 0.8, hue(IRON));
    k.plate(g, 60.4, -154.4, 3.8, 2.6, 0.6, hue(IRON), 0.3);
    // The dormer.
    k.form(g, "M28-108L28-128L36.5-137L45-128L45-108Z", wall, 0.5);
    k.form(g, "M25.4-129L36.5-139L47.6-129L45.6-127.8L36.5-136L27.4-127.8Z", hue(SLATE, 0, 0.16), 0.5);
    sash(g, 31, -127, 11, 16, true);
    k.plate(g, 0, -105, wide, 105, 0, wall, 0.55);
    k.plate(g, -5, -108, wide + 10, 3, 1.4, metal.brass, 0.45);
    k.draw(g, "M2.6-105L2.6-2", 2.2, k.line);
    k.draw(g, "M2.6-105L2.6-2", 1.5, metal.brass);
    for (const y of [-92, -66, -40, -14]) k.plate(g, 1, y, 3.2, 1.4, 0.3, metal.deep, 0.3);
    for (let v = 0; v < 13; v++) k.plate(g, 5.4, -104 + v * 4, v % 2 ? 4 : 6, 3.4, 0.3, hue(ROSE), 0.3);
    for (const [x, on] of [[21, false], [60, true]] as const) {
      sash(g, x, -95, 14, 27, on);
      for (const sx of [x - 7.2, x + 14.8]) {
        k.plate(g, sx, -95.6, 6.4, 28.4, 0.3, hue(SLATE, 0, 0.06), 0.4);
        for (let v = 0; v < 9; v++) k.draw(g, `M${n(sx + 1)} ${n(-93 + v * 2.8)}l4.4 0`, 0.25);
      }
    }
    k.plate(g, 8, -58, wide - 8, 1.8, 0.2, wood, 0.4);
    k.plate(g, 9, -56.4, wide - 9, 10.4, 0.2, wood, 0.5);
    k.label(g, "cron & sons", 44, -51.2, 8.4, pick("#fbf5e2", "rgb(248,230,190)"), SERIF);
    k.plate(g, 9, -46, wide - 9, 46, 0, hue(VERDIGRIS, 0, 0.14), 0.45);
    const glass = glassOf(13, "rgb(218,229,235)", "rgb(236,190,120)");
    const timber = pick(hue(WOOD, 0.2), "rgb(120,82,52)");
    k.plate(g, 13, -43, 40, 29, 0.4, glass, 0.55);
    k.at(g, 13, 0, 1, () => {
      k.plate(g, 0.2, -24.6, 39.6, 1.1, 0, timber, 0.25);
      const rims = [metal.brass, hue(ROSE), metal.blued, hue(VERDIGRIS, 0, 0.1), timber];
      for (const [i, [x, y, r, rim]] of FINISHED.entries()) {
        if (i < finished) smallClock(g, k, x, y, r, rims[rim]);
        else if (y < -30) k.disc(g, x, y - r, 0.5, metal.deep, 0);
      }
    });
    if (light && isLit(13)) shine(g, 33, -28, 40, 0.3, 13);
    if (light) k.draw(g, "M44-18L50-32M47.4-17L51.4-26", 0.7, "rgba(255,255,255,.55)");
    k.plate(g, 12, -14, 42, 1.8, 0.2, wood, 0.4);
    k.plate(g, 14, -10.4, 38, 8, 0.4, "rgba(0,0,0,0)", 0.35);
    k.label(g, "est. 1970", 33, -6.4, 5, pick("#fbf5e2", "rgb(210,194,158)"), "500 {} Georgia, serif");
    // The door, with the notice in it.
    k.plate(g, 59, -43, 19, 43, 0.3, wood, 0.5);
    k.plate(g, 61, -41.4, 15, 41.4, 0.3, hue(WOOD, 0, 0.06), 0.45);
    k.plate(g, 63, -39, 11, 20, 0.3, glass, 0.4);
    k.plate(g, 63, -15, 11, 11.4, 0.3, "rgba(0,0,0,0)", 0.35);
    k.disc(g, 74.4, -17, 0.8, metal.brass, 0.25);
    k.plate(g, 63.2, -35, 10.6, 10.4, 0.3, pick("#fffdf6", "rgb(255,246,222)"), 0.35);
    for (const [i, words] of ["daylight", "saving:", "closed"].entries()) k.label(g, words, 68.5, -32.7 + i * 2.95, 2.5, metal.ink, `${i === 2 ? 700 : 500} {} Georgia, serif`);
    k.plate(g, 57, -2, 23, 2.6, 0.3, hue(STONE, 0, 0.06), 0.45);
    // Geraniums under the window that gets the morning.
    k.plate(g, 19, -68.4, 18, 4, 0.4, hue(ROSE, 0, 0.1), 0.4);
    const q = seeded(8);
    for (let i = 0; i < 26; i++) k.disc(g, 19.6 + q() * 17, -69 - q() * 3.4, 0.8 + q() * 0.7, pick(["rgb(118,158,118)", "rgb(142,176,128)"], ["rgb(52,74,62)", "rgb(68,92,68)"])[i % 2], 0);
    for (let i = 0; i < 9; i++) k.disc(g, 20 + i * 2 + q(), -70.4 - q() * 2.6, 0.95, pick("rgb(206,100,104)", "rgb(158,76,80)"), 0);
  };

  // ── The house of the great wheel ──
  const [TEETH, SMALL, SIZE, WAY] = [30, 12, 1.6, -Math.PI / 3];
  const REACH = (SIZE * (TEETH + SMALL)) / 2;
  const BIG = [-Math.cos(WAY) * REACH, -29.4] as const;
  const PINION = BIG[1] + Math.sin(WAY) * REACH;
  const OPEN = "M-44 0L-44-58C-40-70-16-74 0-74C16-74 40-70 44-58L44 0Z";
  /** From -66 to 57, 111 high: what turns the dial in its gable stands in the open door. */
  const wheelhouse = (g: Pen) => {
    const k = near;
    const front = "M-52 0L-52-78L0-109L52-78L52 0Z";
    k.form(g, front, hue(ENAMEL, 0, 0.03), 0.55);
    for (const side of [-1, 1]) for (let v = 0; v < 15; v++) k.plate(g, side * 52 - (side > 0 ? (v % 2 ? 4 : 6) : 0), -5 - v * 5.2, v % 2 ? 4 : 6, 5, 0.3, hue(ROSE, 0, 0.02), 0.3);
    k.form(g, "M-57-76.4L0-110.6L57-76.4L55-73.4L0-106.4L-55-73.4Z", hue(SLATE), 0.5);
    chimney(g, k, { middle: 27, wide: 7.6, top: -109, foot: (x) => -110 + x * 0.6 }, 0, 0.5);
    for (const x of [-53, 40]) k.plate(g, x, -77.2, 13, 2.2, 0.4, hue(STONE), 0.4);
    for (const x of [-34, 34]) screw(g, k, x, -80, 2.1, x);
    k.form(g, OPEN, pick("rgb(202,211,220)", "rgb(110,84,56)"), 0);
    k.inside(g, OPEN, () => {
      shine(g, 12, -54, 84, 0.6);
      // The plate at the back is finished in stripes, as the plates of good movements are.
      for (let x = -100; x < 60; x += 7) k.draw(g, `M${x} 0L${x + 46}-80`, 2.6, pick("rgba(255,255,255,.3)", "rgba(255,220,160,.07)"));
      const tool = pick("rgb(126,136,156)", "rgb(58,44,36)");
      k.draw(g, "M20-51l9 0", 1, tool);
      k.draw(g, "M21.4-51l0 8M24.5-51l0 5M27.6-51l0 10", 0.8, tool);
      k.disc(g, 21.4, -42.4, 1.2, tool, 0);
      k.plate(g, 23.1, -46.6, 2.8, 2, 0.3, tool, 0);
      k.disc(g, 27.6, -40.6, 1, tool, 0);
      k.draw(g, "M21-76l0 7", 0.6);
      k.form(g, "M17-66C17.6-69.4 24.4-69.4 25-66Z", hue(IRON), 0.4);
      k.disc(g, 21, -65, 1.3, pick("rgb(240,243,245)", "#fff6da"), light ? 0.3 : 0);
    });
    k.draw(g, OPEN, 2.6, hue(STONE));
    k.draw(g, OPEN, 0.5);
    k.form(g, "M-3-75.4L-2-71.6L2-71.6L3-75.4Z", hue(STONE, 0, 0.06), 0.4);
    // One door stands folded back.
    k.plate(g, -66, -58, 19, 57.4, 0.3, hue(VERDIGRIS, 0, 0.16), 0.5);
    for (let x = -62; x < -48; x += 3.8) k.draw(g, `M${n(x)}-57.4l0 56`, 0.3);
    for (const y of [-52, -30, -8]) k.plate(g, -64, y, 17, 1.8, 0.4, metal.brass, 0.35);
    shine(g, 0, -90, 28, 0.5);
    barDial(g, k, 0, -90, 9.6, hue(STONE));
  };
  /** What turns in it, and who looks after it. Drawn over `wheelhouse`. */
  const greatWheel = (g: Pen, moving: boolean) => {
    const k = near;
    const seconds = moving ? timeNow().seconds : 0;
    const turn = 0.06 + ticking(seconds) * 0.02;
    k.inside(g, OPEN, () => {
      const iron = hue(IRON);
      k.at(g, BIG[0], BIG[1], 1, () => k.form(g, "M-2 0L-16 29.4L-12 29.4L0 6L12 29.4L16 29.4L2 0Z", iron, 0.4));
      k.plate(g, -47, PINION - 1.6, 94, 3.2, 0, metal.deep, 0.4);
      const rope = pick(hue(WOOD), "rgb(66,48,36)");
      k.draw(g, `M${n(BIG[0] - 9)} ${BIG[1]}L${n(BIG[0] - 9)}-80M36.2-80L36.2-47`, 0.9, rope);
      k.plate(g, 33, -47, 6.4, 11, 0.9, metal.steel, 0.45);
      k.draw(g, "M33-44.6l6.4 0M33-38.2l6.4 0", 0.3);
      wheel(g, k, BIG[0], BIG[1], { teeth: TEETH, m: SIZE, arms: 6, turn });
      k.disc(g, BIG[0], BIG[1], 9, pick(hue(WOOD, 0.1), "rgb(128,90,58)"), 0.45);
      for (let r = 4.4; r < 9; r += 1.4) k.disc(g, BIG[0], BIG[1], r, "rgba(0,0,0,0)", 0.3);
      jewel(g, k, BIG[0], BIG[1], 3.4);
      k.plate(g, -0.9, -82, 1.8, 78 + PINION, 0, metal.steel, 0.35);
      wheel(g, k, 0, PINION, { teeth: SMALL, m: SIZE, turn: meshed(turn, TEETH, WAY, SMALL), colour: metal.steel });
      jewel(g, k, 0, PINION, 2.8);
      // Planks on two trestles.
      const wood = pick(hue(WOOD), "rgb(136,100,66)");
      for (const x of [13, 34]) for (const [width, ink] of [[2, k.line], [1.3, wood]] as const) k.draw(g, `M${x}-15L${x - 4} 0M${x}-15L${x + 4} 0M${n(x - 2.6)}-5l5.2 0`, width, ink);
      k.plate(g, 7, -17, 33, 2.4, 0.2, wood, 0.45);
      k.draw(g, "M18-17l0 2.4M29-17l0 2.4", 0.3);
      k.plate(g, 29, -21.6, 6.4, 4.6, 0.4, pick(hue(ROSE, 0, 0.1), "rgb(120,76,58)"), 0.4);
      k.draw(g, "M30.4-21.6C30.4-24 34-24 34-21.6", 0.5);
      k.at(g, 18, -17, 1, () => oiling(g, BIG[0] + (Math.cos(WAY) * SIZE * TEETH) / 2 + 4.6 - 18, BIG[1] + (Math.sin(WAY) * SIZE * TEETH) / 2 + 17));
    });
    hands(g, k, 0, -90, 9.6);
  };

  /** The great clock from far off: from -46 to 70, 90 high, and lost in the air. */
  const farClock = (g: Pen) => {
    const k = distant;
    const [wall, roof] = [hue(ENAMEL, 0.6, 0.04), hue(SLATE, 0.54)];
    k.plate(g, 24, -76, 44, 62, 0, wall, 0.35);
    k.form(g, "M23-76L23-82L64-82L69.6-76Z", roof, 0.35);
    k.form(g, "M31-14L31-62C36-70 58-70 62-62L62-14Z", pick(hue(SLATE, 0.68), "rgb(120,92,58)"), 0.35);
    const brass = pick(hue(BRASS, 0.36), "rgb(184,142,82)");
    wheel(g, k, 42, -42, { teeth: 20, m: 0.9, arms: 5, turn: 0.1, colour: brass, width: 0.25 });
    wheel(g, k, 42 + Math.cos(-0.8) * 14.4, -42 + Math.sin(-0.8) * 14.4, { teeth: 12, m: 0.9, arms: 4, turn: meshed(0.1, 20, -0.8, 12), colour: brass, width: 0.25 });
    k.plate(g, -44, -50, 22, 36, 0, wall, 0.35);
    k.form(g, "M-46-50L-42-56L-22-56L-22-50Z", roof, 0.35);
    chimney(g, k, { middle: -35, wide: 1.9, top: -59.6, foot: () => -55.4 }, 0.5, 0.3);
    for (let v = 0; v < 3; v++) for (let i = 0; i < 5; i++) k.plate(g, -42 + i * 4, -46 + v * 6, 1, 1.7, 0, light ? hue(SLATE, 0.5) : (i + v * 2) % 3 ? hue(SLATE, 0.6, 0.4) : lit(0.6), 0);
    k.form(g, "M-27-14L-27-62A27 27 0 0 1 27-62L27-14Z", wall, 0.35);
    k.draw(g, "M-26-61A26 26 0 0 1 26-61", 2, roof);
    shine(g, 0, -62, 54, 0.34);
    barDial(g, k, 0, -62, 21, hue(BRASS, 0.5));
    hands(g, k, 0, -62, 21, pick(hue(BLUED, 0.2), "rgb(62,60,88)"));
  };
  return { house, row, chimney, workshop, wheelhouse, greatWheel, farClock };
}
export type ClockBuildings = ReturnType<typeof clockBuildings>;
