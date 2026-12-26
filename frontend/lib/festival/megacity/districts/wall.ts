import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import { RIGHT } from "../../vista";
import type { Town } from "../town";
import type { District } from "./district";

const FAT = "900 {}px ui-rounded, 'Arial Rounded MT Bold', ui-sans-serif, system-ui, 'Helvetica Neue', Arial, sans-serif";
const SCRAWL = "italic 700 {}px 'Comic Sans MS', 'Marker Felt', cursive, sans-serif";
/** The blind side of a tower: where it is, how near (1 is the nearest), how high it ends, and how much narrower its other side is seen. */
type Blind = { x: number; w: number; near: number; top: number; side: number };
/** The low wall by the rails, in front of everything. */
const WALL = -13;
/** Those that carry the greeting and the octopus, the farthest first. A wide page has more of them on the left. */
const BLINDS: readonly Blind[] = [
  { x: -560, w: 74, near: 0.5, top: -96, side: 9 },
  { x: -356, w: 70, near: 0.52, top: -104, side: 9 },
  { x: -26, w: 74, near: 0.5, top: -108, side: 0 },
  { x: 96, w: 40, near: 0.5, top: -112, side: 0 },
  { x: -470, w: 100, near: 0.74, top: -84, side: 8 },
  { x: -272, w: 78, near: 0.72, top: -90, side: 8 },
  { x: -84, w: 58, near: 0.74, top: -99, side: 7 },
  { x: 116, w: 130, near: 0.76, top: -88, side: 0 },
  { x: -700, w: 118, near: 1, top: -140, side: 12 },
  { x: -188, w: 92, near: 0.98, top: -140, side: 11 },
  { x: 38, w: 70, near: 1, top: -140, side: 10 },
];

/** Where the mural is: nobody lets a window into a letter or into the octopus, and no light burns through the paint. */
const PAINTED: readonly (readonly [from: number, to: number, top: number, foot: number])[] = [[-190, -94, -102, -14], [-72, 102, -104, -44], [-10, 148, -56, -8], [150, 194, -68, -18], [-352, -248, -100, -52], [-500, -344, -72, -16], [-706, -540, -92, -30]];
/** One stretch of the low wall, from joint to joint. */
const PANEL = 46;

/** Guestbook: a greeting as high as twenty storeys, painted over the blind sides of towers that stand far apart. Only from here do the letters meet. */
export function wallDistrict(town: Town): District {
  const { look, light, ink, pick, c, box, shine, people, pens, afar, homes, traffic } = town;
  const { isLit } = look;
  const { form, draw, disc, plate, at, lamp } = pens;
  const { somebody } = people;
  const CANS: readonly Rgb[] = [ink.red, ink.sign, ink.cyan, ink.violet, ink.green];
  const paint = (tint: Rgb, k = 1) => c(tint, 0.92 * k, 0.78 * k);
  const concrete = c(pick([206, 204, 206], [104, 112, 130]), 0.94, 0.46);
  const edge = pick("rgb(38,42,66)", "rgb(14,16,28)");

  /** Plaster that has stood in the rain: paler and bluer the farther away it is. */
  const plaster = (near: number, lit: number): Rgb => pick([236, 222, 206], [92, 88, 108]).map((v, i) => Math.min(255, (v * near + pick([176, 200, 226], [54, 44, 66])[i] * (1 - near)) * lit));
  const blind = (g: Pen, { x, w, near, top, side }: Blind, content: () => void) => {
    const high = 4 - top;
    if (side) {
      // The side with the windows is in the shade, and nobody has painted it.
      const x2 = x + w + side;
      box(g, x + w, top, side, high, `rgb(${plaster(near, pick(0.66, 0.7)).map(Math.round)})`);
      for (let y = Math.max(top + 4, -122); y < 0; y += 5) if (isLit(Math.round(x + y * 3))) box(g, x + w + side * 0.24, y, side * 0.5, 2, shine(light ? [90, 110, 140] : ink.lamp, light ? 0.5 : 0.75 * near));
      if (top > -120) form(g, `M${x + w} ${top}L${x2} ${top}L${x2} ${top + 1.4}L${x + w} ${top + 1.4}Z`, shine([10, 14, 30], 0.2), 0);
    }
    const G = g.createLinearGradient(0, Math.max(top, -122), 0, 0);
    const wash = (lit: number) => `rgb(${plaster(near, lit).map(Math.round)})`;
    // By day the sun is on it; after dark there are floodlights at its foot, and they do not reach the roof.
    G.addColorStop(0, wash(pick(1.04, 0.62)));
    G.addColorStop(1, wash(pick(0.95, 1.7)));
    g.save();
    g.beginPath();
    g.rect(x, top, w, high);
    g.clip();
    g.fillStyle = G;
    g.fillRect(x, top, w, high);
    content();
    // Seams, runs of rain, and paint that has come off near the ground.
    const q = seeded(Math.round(x + 1000));
    for (let y = Math.max(top, -122); y < 0; y += 12) box(g, x, y, w, 0.5, shine([20, 20, 40], 0.12));
    for (let i = 0; i < w / 5; i++) box(g, x + q() * w, Math.max(top, -120) + q() * 8, 0.6 + q() * 1.2, 8 + q() * 40, shine([20, 24, 44], 0.05));
    for (let i = 0; i < w / 4; i++) disc(g, x + q() * w, -14 - q() * q() * 20, 1 + q() * 2.4, wash(pick(0.97, 1.2)), 0, 0.5 + q() * 0.9);
    // Somebody has let a window into it here and there, round what is painted there.
    for (let i = 0; i < w / 11; i++) {
      const [u, y] = [x + 4 + Math.floor((q() * (w - 9)) / 6) * 6, -108 + Math.floor(q() * 14) * 6];
      if (y < top + 4 || PAINTED.some(([a, b, high, low]) => u + 3 > a && u < b && y + 4 > high && y < low)) continue;
      const isOn = isLit(i * 7 + Math.round(x)) && q() < 0.7;
      if (isOn && !light) glow(g, u + 1.4, y + 1.6, 7, ink.lamp, 0.5);
      box(g, u - 0.4, y - 0.4, 3.4, 4, shine([20, 24, 44], 0.45));
      box(g, u, y, 2.6, 3.2, isOn ? (light ? "rgb(255,226,150)" : "rgb(255,214,142)") : pick("rgb(120,146,176)", "rgb(26,30,48)"));
    }
    if (!light) {
      const up = g.createLinearGradient(0, -96, 0, 0);
      up.addColorStop(0, shine([255, 196, 128], 0));
      up.addColorStop(1, shine([255, 196, 128], 0.2 * near));
      g.fillStyle = up;
      g.fillRect(x, -96, w, 96);
    }
    g.restore();
    if (top > -120) box(g, x - 1, top - 1.6, w + 1.6 + side, 1.8, `rgb(${plaster(near, pick(1.08, 0.9)).map(Math.round)})`);
  };

  /** Letters as high as houses: two flat paints and a dark edge, put on with rollers. */
  const word = (g: Pen, says: string, x: number, y: number, size: number, fill: Rgb, rim: Rgb, k = 1) => at(g, x, y, 1, () => {
    g.font = FAT.replace("{}", `${size}`);
    g.textAlign = "center";
    g.textBaseline = "alphabetic";
    g.lineJoin = "round";
    const wide = [...says].map((one) => g.measureText(one).width * 0.9);
    const whole = wide.reduce((a, b) => a + b, 0);
    const each = (content: (one: string) => void) => {
      let u = -whole / 2;
      [...says].forEach((one, i) => {
        at(g, u + wide[i] / 2, Math.sin(i * 2.1) * size * 0.035, 1, () => content(one), Math.sin(i * 1.7 + says.length) * 0.05);
        u += wide[i];
      });
    };
    g.globalAlpha *= k;
    each((one) => ((g.lineWidth = size * 0.2), (g.strokeStyle = paint(rim)), g.strokeText(one, 0, 0)));
    each((one) => ((g.lineWidth = size * 0.09), (g.strokeStyle = edge), g.strokeText(one, 0, 0), (g.fillStyle = paint(fill)), g.fillText(one, 0, 0)));
    // The second paint lies in the shade of every letter.
    each((one) => {
      g.save();
      g.beginPath();
      g.rect(-size, -size * 0.3, size * 2, size * 0.5);
      g.clip();
      g.fillStyle = shine(rim, 0.75);
      g.fillText(one, 0, 0);
      g.restore();
    });
    g.globalAlpha /= k;
  });
  /** An octopus with arms as long as streets. It has looked at whoever paints here for years. */
  const ARMS = ["M-20-34C-52-22-66-46-58-62C-52-72-40-66-46-57", "M-16-26C-34-8-58-14-70 8", "M-9-22C-16-4-40-4-40 14", "M-3-21C-4-4-16 0-17 17", "M3-21C4-4 9 2 6 18", "M9-22C12-4 27-2 28 15", "M16-26C30-12 40-22 47-10C52 0 44 8 40 2", "M20-34C44-28 40-54 56-58C68-60 70-46 61-46"];
  const octopus = (g: Pen, x: number, y: number, s: number) => at(g, x, y, s, () => {
    const [skin, dark] = [paint(ink.violet), paint(pick([84, 60, 158], [112, 86, 196]))];
    for (const [wide, colour] of [[13.4, edge], [10.6, skin]] as const) for (const d of ARMS) draw(g, d, wide, colour);
    for (const d of ARMS) draw(g, d, 2, paint(ink.red, 0.9));
    form(g, "M-24-28C-40-76-18-98 2-98C24-98 42-74 24-28C16-16-16-16-24-28Z", edge, 0);
    form(g, "M-22-29C-37-74-17-95 2-95C22-95 39-72 22-29C15-18-15-18-22-29Z", skin, 0);
    form(g, "M8-94C30-88 36-66 21-29C17-22 8-21 2-20.6C16-34 24-66 8-94Z", dark, 0);
    for (const [dx, dy, r] of [[-14, -80, 4], [-3, -88, 2.6], [-22, -66, 2.6], [14, -82, 3]]) disc(g, dx, dy, r, paint(ink.red, 0.9), 0);
    // Half-shut eyes, turned to the ones who are still at work.
    for (const side of [-1, 1]) {
      disc(g, side * 10.6, -47, 7.6, "rgb(246,244,236)", 1.6, 7.6);
      disc(g, side * 10.6 + 3, -45.4, 3.6, edge, 0);
      form(g, `M${side * 10.6 - 9}-47.4C${side * 10.6 - 8}-57 ${side * 10.6 + 8}-57 ${side * 10.6 + 9}-47.4Z`, dark, 1.4);
    }
  });
  /** What the mural says, once, across all the towers. Each of them shows the part that falls on it. */
  const mural = (g: Pen, from: number, isDone = 1) => {
    if (from < -240) {
      word(g, "FORK", -624, -40, 62, ink.green, ink.cyan);
      word(g, "MERGE", -420, -26, 52, ink.sign, ink.red);
      word(g, "NULL", -300, -60, 44, ink.cloth, ink.steel, 0.4);
    }
    octopus(g, -140, -18, 0.82);
    word(g, "HELLO", 18, -52, 54, ink.cyan, ink.violet);
    word(g, "WORL", 60, -15, 40, ink.sign, ink.red);
    if (isDone) word(g, "D", 128, -15, 40, ink.sign, ink.red);
  };
  /** Who and what stands before the low wall. */
  const HERE: readonly (readonly [from: number, to: number])[] = [[-52, -44], [-37, 0], [26, 42], [58, 98], [116, 130], [164, 190], [-204, -190], [-428, -414], [-606, -592]];
  /** Small things people wrote on their way past: never over a joint, and never behind somebody. */
  const tags = (g: Pen, from: number) => {
    const says = ["hi mom", "ok", "42", "ping", "<3", "same", "brb", "+1", "me too", "404", "nice", ":q!", "yes", "hello?"];
    const q = seeded(51);
    const write = (what: string, x: number, y: number, size: number, tint: Rgb, turn: number) => at(g, x, y, 1, () => {
      g.fillStyle = paint(tint, 0.94);
      g.fillText(what, 0, 0);
    }, turn);
    g.save();
    g.textAlign = "left";
    g.textBaseline = "alphabetic";
    for (let joint = -20 * PANEL, i = 0; joint < RIGHT - 20; joint += PANEL)
      for (let x = joint + 3 + q() * 6; ; i++) {
        const [y, size, tint, turn, gap] = [-3 - q() * 4, 4 + q() * 1.8, Math.floor(q() * 6), (q() - 0.5) * 0.16, 7 + q() * 14];
        g.font = SCRAWL.replace("{}", `${size}`);
        const wide = g.measureText(says[i % says.length]).width;
        const inWay = HERE.find(([a, b]) => x < b && x + wide > a);
        if (inWay) x = inWay[1] + 1;
        if (x + wide > joint + PANEL - 2) break;
        if (inWay) continue;
        if (x > from) write(says[i % says.length], x, y, size, [...CANS, ink.line][tint], turn);
        x += wide + gap;
      }
    g.font = SCRAWL.replace("{}", "5.4");
    write("was here", 56.4, -3.6, 5.4, ink.red, -0.04);
    g.restore();
  };
  /** Where the D is painted from: ropes from the roof, and a board to stand on. */
  const CRADLE = { x: 112, w: 32 };

  /** Pigeons with a house of their own, somebody's window in the roof, and where the warm air comes out. */
  const onRoofs = (g: Pen, from: number) => {
    const [x, y] = [152, -89.6];
    draw(g, `M${x + 2} ${y}l0-3M${x + 14} ${y}l0-3`, 0.9);
    plate(g, x, y - 12, 16, 9.4, 0.5, c([150, 104, 72], 0.9, 0.56), 0.45);
    form(g, `M${x - 1.4} ${y - 11.6}L${x + 8} ${y - 16.6}L${x + 17.4} ${y - 11.6}Z`, c(ink.red, 0.82, 0.56), 0.45);
    for (const dx of [2.2, 6.8, 11.4]) (form(g, `M${x + dx} ${y - 5}L${x + dx} ${y - 7.6}C${x + dx} ${y - 9.6} ${x + dx + 2.8} ${y - 9.6} ${x + dx + 2.8} ${y - 7.6}L${x + dx + 2.8} ${y - 5}Z`, "rgb(28,26,40)", 0), box(g, x + dx - 0.4, y - 5, 3.6, 0.6, c(ink.line, 0.8, 0.4)));
    for (const [dx, dy, way] of [[3.4, -16.4, 1], [13.8, -14.8, -1], [8.2, -5.2, 1], [21.4, -0.4, 1], [29.6, -0.4, 1]]) at(g, x + dx, y + dy, 0.42, () => {
      g.scale(way, 1);
      form(g, "M-6-3C-3-6 1-6 2.6-8C3-10.4 6-10.4 6.4-8.4L8-7.8L6.4-7C6.4-2 2 0-1 0C-3 0-5-1.4-9-1Z", c([132, 142, 166], 0.95, 0.72), 0.5);
    });
    // Whoever threw them up there walked home in their socks.
    const [near, far] = [[x + 17, y - 11], [218, y - 13]] as const;
    draw(g, `M${far[0]} ${y}L${far[0]} ${far[1]}M${near.join(" ")}Q${(near[0] + far[0]) / 2} ${y - 4.6} ${far.join(" ")}`, 0.45);
    for (const [u, tint] of [[0.42, ink.red], [0.62, ink.sign]] as const) {
      const [sx, sy] = [near[0] + (far[0] - near[0]) * u, y - 12 + 7 * 4 * u * (1 - u) * 0.5];
      for (const [side, long] of [[-1.3, 3], [1.5, 4.4]]) {
        draw(g, `M${sx} ${sy}L${sx + side} ${sy + long}`, 0.3, c(ink.cloth, 0.9, 0.8));
        form(g, `M${sx + side - 0.9} ${sy + long}L${sx + side + 0.7} ${sy + long}L${sx + side + 0.9} ${sy + long + 1.2}L${sx + side + 2.6} ${sy + long + 2}L${sx + side + 2.6} ${sy + long + 2.8}L${sx + side - 0.9} ${sy + long + 2.8}Z`, paint(tint), 0.25);
      }
    }
    if (from > -250) return;
    // A window in the roof, propped open, and the one who reads below it.
    at(g, -250, -91.6, 1, () => {
      if (!light) glow(g, 8, -4, 16, ink.lamp, 0.4);
      form(g, "M0 0L2-3.4L15-3.4L17 0Z", light ? "rgb(255,232,170)" : "rgb(255,218,150)", 0.45);
      form(g, "M2-3.4L4.4-12L17.6-12L15-3.4Z", shine(light ? [120, 160, 190] : [190, 214, 236], 0.4), 0.45);
      draw(g, "M12.8-3.4L14-8", 0.5);
      disc(g, 7, -4.6, 1.5, c([64, 40, 34], 0.95, 0.7), 0.25);
      form(g, "M8.6-4.8L11.4-6L11.6-3.4L8.8-2.6Z", c(ink.red, 0.95, 0.8), 0.25);
    });
    if (from > -426) return;
    at(g, -412, -85.6, 1, () => {
      box(g, -1.8, -6, 3.6, 6, c(ink.steel, 0.9, 0.52));
      disc(g, 0, -8.6, 4.2, c(ink.steel, 0.96, 0.6), 0.45, 3.6);
      for (let i = -3; i <= 3; i++) draw(g, `M${i * 1.1} -11.8Q${i * 1.7} -8.6 ${i * 1.1} -5.4`, 0.35);
    });
  };
  /** A piece of the wall has been painted white again, for whoever comes next. */
  const FIELD = { x: 154, y: -64, w: 36, h: 42 };
  const field = (g: Pen) => {
    const { x, y, w, h } = FIELD;
    form(g, `M${x + 1} ${y + 0.6}L${x + w * 0.5} ${y - 0.4}L${x + w} ${y + 1}L${x + w - 0.6} ${y + h}L${x + w * 0.62} ${y + h - 0.6}L${x + w * 0.6} ${y + h + 3}L${x + w * 0.56} ${y + h - 0.4}L${x + 0.6} ${y + h}L${x} ${y + h * 0.4}Z`, light ? "rgb(255,253,246)" : "rgb(196,192,190)", 0);
    for (const dy of [9, 18.6, 28]) box(g, x + 1, y + dy, w - 2, 0.4, shine([60, 60, 80], 0.08));
    // A speech bubble in chalk. What it says is not settled yet.
    draw(g, `M${x + 9} ${y + 12}Q${x + 5} ${y + 12} ${x + 5} ${y + 16}L${x + 5} ${y + 23}Q${x + 5} ${y + 27} ${x + 9} ${y + 27}L${x + 11} ${y + 27}L${x + 9.6} ${y + 32.6}L${x + 16.4} ${y + 27}L${x + 27} ${y + 27}Q${x + 31} ${y + 27} ${x + 31} ${y + 23}L${x + 31} ${y + 16}Q${x + 31} ${y + 12} ${x + 27} ${y + 12}Z`, 0.9, light ? "rgb(110,132,176)" : "rgb(52,66,104)");
    for (const dx of [12, 18, 24]) disc(g, x + dx, y + 19.6, 1.3, light ? "rgb(110,132,176)" : "rgb(52,66,104)", 0);
    // The lamp over it stays on, and the ladder is still there.
    draw(g, `M${x + 18} ${y - 7}L${x + 18} ${y - 4}M${x + 15} ${y - 3.4}L${x + 21} ${y - 3.4}`, 0.9);
    lamp(g, x + 18, y - 2.2, 1.2, [255, 226, 178], 1, 8);
    if (!light) glow(g, x + 18, y + 8, 40, [255, 226, 178], 0.3);
    let rungs = "";
    for (let u = 3; u < 50; u += 4) rungs += `M${x + w - 1 - u * 0.07} ${WALL - u}l4.4 0`;
    draw(g, `M${x + w - 1} ${WALL}L${x + w - 4.6} ${WALL - 51}M${x + w + 3.4} ${WALL}L${x + w - 0.2} ${WALL - 51}${rungs}`, 0.7, c(ink.sign, 0.9, 0.74));
  };

  const beside: District["beside"] = {
    view: (g, from) => {
      afar.sky(g, from, RIGHT, ink.violet);
      afar.plane(g, from, RIGHT, { seed: 12, k: 0.22, low: 30, high: 112, wide: [9, 15] });
      afar.thread(g, -98, 0, 0.6, 0.86);
      afar.ears(g, 214, -86, 15);
      afar.plane(g, from, RIGHT, { seed: 16, k: 0.4, low: 14, high: 66, wide: [10, 18] });
      for (const one of BLINDS) if (one.x + one.w + one.side > from) blind(g, one, () => mural(g, from, 0));
      // Water tanks, aerials and washing: somebody lives on top of all that.
      for (const [x, y] of [[-70, -100.6], [226, -89.6], [-440, -85.6]] as const) if (x > from) (box(g, x, y - 7, 6, 5.4, c(ink.rust, 0.8, 0.5)), draw(g, `M${x + 1} ${y}l0-2M${x + 5} ${y}l0-2M${x + 12} ${y}l0-9M${x + 9.6} ${y - 6}l5 0`, 0.6));
      onRoofs(g, from);
      // A pipe that is really there. One arm has got hold of it.
      box(g, -101.4, -126, 2, 128, c(ink.steel, 0.8, 0.42));
      box(g, -101.4, -126, 0.6, 128, shine([255, 255, 255], pick(0.5, 0.2)));
      for (const y of [-104, -78, -52, -26]) box(g, -102.4, y, 4, 1, c(ink.line, 0.8, 0.4));
      if (!light) for (const [x, reach] of [[-164, 34], [-120, 30], [56, 34], [92, 34], [150, 26], [-60, 24], [-660, 34], [-610, 34]] as const) if (x > from) (glow(g, x, WALL, reach, [255, 206, 148], 0.5), lamp(g, x, WALL - 0.6, 1, [255, 226, 178], 1, 6));
      field(g);
      // The low wall by the rails is for everybody else.
      box(g, from, WALL, RIGHT - from, -WALL + 3, concrete);
      box(g, from, WALL - 1, RIGHT - from, 1.6, c(ink.steel, 0.7, 0.56));
      for (let x = Math.ceil(from / PANEL) * PANEL; x < RIGHT; x += PANEL) box(g, x, WALL, 0.7, -WALL + 3, shine(ink.line, 0.4));
      tags(g, from);
      for (const [x, i] of [[-34, 0], [-29.6, 1], [-25, 2], [176, 4], [180.4, 0]] as const) can(g, x, 2, 5, CANS[i]);
      // What one needs for a whole day at a wall: something to sit on, a stencil, and a tray for the roller.
      draw(g, "M-51 2L-46 -3.6M-46 2L-51 -3.6", 0.7, c(ink.steel, 0.95, 0.6));
      box(g, -52, -4.6, 7.2, 1.2, paint(ink.red));
      form(g, "M28 2L30-7.6L40-7.6L41.4 2Z", c(ink.sand, 0.9, 0.62), 0.4);
      draw(g, "M34.8-6L34.8-2.6M33-4L34.8-2.2L36.6-4M32.4-.4L37.4-.4", 0.9, concrete);
      form(g, "M117-1.4L127-1.4L125.4 2L118.4 2Z", c(ink.steel, 0.94, 0.6), 0.4);
      form(g, "M118-1.2L126-1.2L125.4.2L118.6.2Z", paint(ink.cyan), 0);
      draw(g, "M123.4-2L128.6-6.4", 0.7);
      plate(g, 119.4, -3.2, 5, 2.2, 1, c(ink.cloth, 0.96, 0.8), 0.35);
      people.traveller(g, 85, 2, -10.4, { near: 1.36, far: 0.1 }, [-10, 0]);
      for (const [x, coat, s, near] of [[-17, ink.sign, 10.4, 1.5], [-6, ink.green, -10.4, 0.3], [-196, ink.red, 10.4, 1.7], [168, ink.cyan, 10.4, 0.9], [-420, ink.cyan, 10.4, 1.2], [-600, ink.sign, -10.4, 1.5]] as const) if (x > from) somebody(g, x, 2, s, { coat, legs: ink.steel, hat: s > 0 ? "hood" : "cap" }, { near });
    },
    moves: (g, t, from) => {
      const turn = t / 60;
      // The last letter is being painted from a cradle, down and up again, a little more every time.
      const u = (turn * 3 + 0.36) % 1;
      const done = smooth(Math.min(1, u * 1.5));
      // The board stops over the low wall, which hides the last of it.
      const [head, foot] = [-46, -17.4];
      const line = head + (foot - head) * done;
      const isAtWork = done < 1 && u < 0.67;
      const wear = 1 - smooth((u - 0.94) / 0.06);
      const [front, behind] = [BLINDS[10], BLINDS[7]];
      for (const { x, w } of [front, behind]) {
        g.save();
        g.beginPath();
        g.rect(x === behind.x ? front.x + front.w + front.side : x, head, w, line - head + (done === 1 ? 3 : 0));
        g.clip();
        word(g, "D", 128, -15, 40, ink.sign, ink.red, wear);
        g.restore();
      }
      const y = line + 1.6;
      draw(g, `M${CRADLE.x + 1.4} -88L${CRADLE.x + 1.4} ${y}M${CRADLE.x + CRADLE.w - 1.4} -88L${CRADLE.x + CRADLE.w - 1.4} ${y}`, 0.4);
      box(g, CRADLE.x, y, CRADLE.w, 1.6, c(ink.sign, 0.95, 0.86));
      draw(g, `M${CRADLE.x} ${y - 3.6}L${CRADLE.x + CRADLE.w} ${y - 3.6}M${CRADLE.x} ${y - 3.6}L${CRADLE.x} ${y}M${CRADLE.x + CRADLE.w} ${y - 3.6}L${CRADLE.x + CRADLE.w} ${y}`, 0.5);
      for (const [i, x] of [CRADLE.x + 7, CRADLE.x + 25].entries()) homes.person(g, x, y, 7, i ? ink.cyan : ink.red, isAtWork ? (i ? -1 : 1) * (1.4 + Math.sin(t * 6 + i) * 0.5) : 0);
      if (isAtWork) for (let i = 0; i < 8; i++) disc(g, CRADLE.x + 10 + ((t * 9 + i * 1.7) % 13), y - 7 + Math.sin(i * 9 + t * 5) * 1.6, 0.6, shine(ink.sign, 0.6), 0);
      // A train goes by behind the wall. It is as high as two storeys, and the letters begin over its roof.
      const pass = (turn * 2 + 0.7) % 1;
      const long = 9 * 23;
      const x0 = from - long + (RIGHT - from + long) * (pass / 0.6);
      if (pass < 0.6) {
        g.save();
        g.beginPath();
        g.rect(from, WALL - 10, RIGHT - from, 9);
        g.clip();
        traffic.train(g, x0 + long, WALL, 1.5, 9);
        g.restore();
      }
      const paper = afar.adrift(turn, 0.62, [-206, -30], [200, -108]);
      g.globalAlpha = paper.seen;
      afar.lantern(g, paper.x, paper.y, 0.9);
      g.globalAlpha = 1;
    },
  };
  /** A can of paint, `h` high. */
  const can = (g: Pen, x: number, y: number, h: number, tint: Rgb) => at(g, x, y, h / 14, () => {
    plate(g, -3, -10.4, 6, 10.4, 0.9, paint(tint), 0.5);
    box(g, -3, -7.4, 6, 3.6, c(ink.cloth, 0.97, 0.88));
    form(g, "M-3-10.4C-2.6-12-1.4-12.2-1.4-12.2L1.4-12.2C1.4-12.2 2.6-12 3-10.4Z", c(ink.steel, 0.8, 0.6), 0.4);
    box(g, -1.1, -14, 2.2, 1.9, paint(tint));
  });

  // ── On the cards ──
  const writer = (g: Pen, x: number, on: number, since: number) => at(g, x, 0, 1, () => {
    // Your turn: they only ever get as far as the first word.
    plate(g, 1, -36, 24, 36, 0.8, concrete, 0.6);
    box(g, 0, -38, 26, 3, c(ink.steel, 0.7, 0.5));
    word(g, "Yo", 13, -15, 17, ink.cyan, ink.violet);
    somebody(g, -13, 0, 31, { coat: ink.red, legs: ink.line, hat: "hood" }, { near: 1.2 + Math.sin(since * 10) * 0.12 * on, far: 0.1 });
    can(g, -1.4, -19.4, 7, ink.sign);
    if (on > 0.02) for (let i = 0; i < 8; i++) disc(g, 1 + ((since * 26 + i * 2.6) % 12), -25.6 + Math.sin(i * 7) * 2.4, 0.8, shine(ink.sign, 0.75 * on), 0);
    can(g, -23, 0, 9, ink.violet);
  });
  const crate = (g: Pen, x: number, on: number, since: number) => at(g, x, 0, 1, () => {
    for (const [i, dx] of [-13, -5, 3, 11].entries()) can(g, dx, -9 - (i % 2) * 1.6 - Math.max(0, Math.sin(since * 9 + i * 1.6)) * 3 * on, 17, CANS[i]);
    form(g, "M-20-14L20-14L18 0L-18 0Z", c(ink.rust, 0.82, 0.6), 0.6);
    draw(g, "M-19.4-9.4L19.4-9.4M-18.6-4.6L18.6-4.6", 0.6);
    for (const dx of [-12, 12]) disc(g, dx, -11.8, 0.6, c(ink.line, 0.9, 0.3), 0);
  });
  const player = (g: Pen, x: number, on: number, since: number) => at(g, x, 0, 1, () => {
    // The music that goes with it.
    const beat = Math.abs(Math.sin(since * 8)) * on;
    plate(g, -24, -24, 48, 24, 3, c(ink.line, 0.82, 0.2), 0.7);
    draw(g, "M-15-24L-15-30L15-30L15-24", 1.8, c(ink.steel, 0.95, 0.6));
    for (const side of [-1, 1]) {
      disc(g, side * 14, -11, 8 + beat * 0.7, c(ink.steel, 0.86, 0.46), 0.6);
      disc(g, side * 14, -11, 4.8 + beat * 0.9, c(ink.line, 0.95, 0.12), 0.5);
      disc(g, side * 14, -11, 1.7, paint(ink.red), 0);
    }
    plate(g, -5, -16, 10, 8, 0.8, light ? c(ink.cloth, 0.9) : shine(ink.sign, 0.75), 0.45);
    for (const dx of [-2, 2]) disc(g, dx, -12, 1.4, c(ink.line, 0.95, 0.1), 0);
    for (let i = 0; i < 8; i++) box(g, -8 + i * 2.1, -21.6, 1.5, 2.2, shine(CANS[i % 5], 0.35 + 0.65 * (((i * 5 + Math.floor(since * 12)) % 7) / 7)));
    if (on > 0.02) for (const i of [0, 1]) {
      const u = (since * 0.7 + i * 0.5) % 1;
      at(g, -6 + i * 14 + Math.sin(u * 7) * 2, -32 - u * 11, on, () => (disc(g, 0, 0, 1.7, paint(CANS[i + 1]), 0.3, 1.3), draw(g, "M1.4 0L1.4-6L4.6-5", 0.8, paint(CANS[i + 1]))));
    }
  });
  const lying: ((g: Pen) => void)[] = [
    (g) => {
      // A marker without its cap, and what it has just been tried out on.
      plate(g, -4, -4.4, 20, 4, 1.4, paint(ink.violet), 0.45);
      box(g, 1, -4.2, 9, 3.6, c(ink.cloth, 0.97, 0.86));
      form(g, "M-4-3.8L-8.6-2.6L-8.6-1.8L-4-1Z", c(ink.line, 0.9, 0.2), 0.3);
      plate(g, 19, -4.2, 6, 3.8, 1.2, paint(ink.violet), 0.45);
      draw(g, "M-26-1.4C-24-5-22-5-21.6-2.4C-21.4 0-19-.4-18-3C-17-5.4-15-4.4-15-2C-15-.4-12-.6-9-1.4", 1.1, paint(ink.violet));
    },
    (g) => {
      for (const [x, tint, r] of [[-20, ink.sign, 4], [-9, ink.cyan, 3], [2, ink.violet, 5], [14, ink.red, 3.4], [22, ink.green, 2.4]] as const) disc(g, x, -0.6, r, paint(tint), 0, r * 0.28);
    },
    (g) => {
      // A roller, and the way it went.
      box(g, -26, -1.6, 30, 1.6, paint(ink.cyan));
      plate(g, 4, -5.4, 11, 5, 1.6, c(ink.cloth, 0.96, 0.8), 0.45);
      draw(g, "M15-3L18-3L18-5.6L25-5.6", 1.2, c(ink.steel, 0.95, 0.6));
    },
  ];
  return {
    beside,
    onPage: {
      things: [writer, player, crate],
      edge: (g, x, i, aside) => at(g, x + aside, 0.2, 1, () => lying[i % lying.length](g)),
      bar: (g, x, big, i) => {
        if (i % 2 === 0) return at(g, x, 0.2, big ? 1.08 : 0.98, () => {
          // The mask against the fumes, with a filter at each cheek.
          draw(g, "M-5.4-9.6C-8-14.6 8-14.6 5.4-9.6", 1, c(ink.line, 0.9, 0.4));
          form(g, "M0-11.6C2.4-11 5.4-9 6-6.4C5.6-3 3-.6 0-.2C-3-.6-5.6-3-6-6.4C-5.4-9-2.4-11 0-11.6Z", c(ink.steel, 0.9, 0.6), 0.55);
          disc(g, 0, -4, 1.7, c(ink.line, 0.9, 0.2), 0.4);
          for (const side of [-1, 1]) (disc(g, side * 5.8, -4.2, 3.3, paint(ink.red), 0.5, 3.6), disc(g, side * 5.8, -4.2, 1.8, c(ink.cloth, 0.95, 0.8), 0.3, 2), draw(g, `M${side * 5.8 - 1.2} -4.2L${side * 5.8 + 1.2} -4.2`, 0.4));
        });
        // A pail that has run over, with its brush.
        at(g, x, 0, big ? 1 : 0.9, () => {
          draw(g, "M2.6-10L7.4-15.4", 1.5, c(ink.rust, 0.92, 0.7));
          form(g, "M-6.6-10L6.6-10L5.4 0L-5.4 0Z", c(ink.steel, 0.92, 0.6), 0.55);
          form(g, "M-6.8-10.8C-3-12 3-12 6.8-10.8L6.6-9C5.6-8.6 5.4-5 4.4-5C3.4-5 3.6-8.4 2.4-8.4C1.4-8.4 1.4-6.4.4-6.4C-.6-6.4-.4-8.6-1.6-8.6C-2.8-8.6-2.6-3.4-3.8-3.4C-5-3.4-4.8-8.6-6.6-9Z", paint(ink.cyan), 0.4);
        });
      },
      // Paint that never came down: soap bubbles from somebody's bucket.
      drifts: (i, size) => ({
        half: 7,
        sway: 9,
        rises: true,
        draw: (g) => {
          const r = 4 + size * 2.4;
          const G = g.createRadialGradient(-r * 0.3, -r * 0.3, 0.4, 0, 0, r);
          G.addColorStop(0, shine([255, 255, 255], 0.1));
          G.addColorStop(0.8, shine(CANS[i % 5], 0.14));
          G.addColorStop(1, shine(CANS[i % 5], 0.6));
          g.fillStyle = G;
          g.beginPath();
          g.arc(0, 0, r, 0, TAU);
          g.fill();
          g.strokeStyle = shine(CANS[i % 5], 0.8);
          g.lineWidth = 0.6;
          g.stroke();
          draw(g, `M${(-r * 0.6).toFixed(1)} ${(-r * 0.1).toFixed(1)}Q${(-r * 0.5).toFixed(1)} ${(-r * 0.6).toFixed(1)} 0 ${(-r * 0.66).toFixed(1)}`, 0.9, "rgba(255,255,255,.9)");
        },
      }),
    },
  };
}
