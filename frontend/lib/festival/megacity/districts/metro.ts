import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import { HIGH, RIGHT } from "../../vista";
import type { Town } from "../town";
import type { District } from "./district";

/** The heights of the street, of the line that crosses the shaft, and of the hall under it. */
const STREET = -104;
const UPPER = -60;
const LOWER = -17;
/** The shaft that goes down through all of it: its sides in front, and how much smaller its far wall is. */
const SHAFT = { left: -22, right: 122, x: 50, eye: -46, deep: 0.56 };
/** What the towers over it stand on. */
const PILES = [-700, -520, -340, -196, -78, 130] as const;
const PILE = 13;

/** Today I learned: the metro, cut open. Everything goes round one great shaft, and in the rock between is what somebody finds one day. */
export function metroDistrict(town: Town): District {
  const { look, light, ink, pick, c, box, shine, people, pens, homes, traffic, afar } = town;
  const { isLit } = look;
  const { form, draw, disc, plate, at, lamp, label } = pens;
  const { somebody } = people;
  const COATS: readonly Rgb[] = [ink.red, ink.sign, ink.cyan, ink.violet, ink.green, ink.rust, ink.cloth];
  const tile = c(pick([252, 246, 232], [120, 124, 142]), 0.98, 0.66);
  const concrete = c(ink.steel, 0.66, 0.24);
  const NOTES: readonly Rgb[] = [ink.sign, ink.cloth, ink.cyan, ink.sign, ink.red];
  const WORDS = "800 {} ui-sans-serif, system-ui, sans-serif";

  const rock = (g: Pen, from: number) => {
    // The ground the city stands on, in the layers it was laid down in.
    const G = g.createLinearGradient(0, STREET, 0, 0);
    G.addColorStop(0, pick("rgb(186,154,132)", "rgb(40,33,46)"));
    G.addColorStop(1, pick("rgb(138,112,108)", "rgb(22,19,32)"));
    g.fillStyle = G;
    g.fillRect(from, STREET, RIGHT - from, 2 - STREET);
    const q = seeded(41);
    for (let r = 0; r < 7; r++) {
      const y = STREET + 9 + r * 15;
      let d = `M${from} ${y}`;
      for (let x = from; x <= RIGHT; x += 16) d += `L${x} ${(y + Math.sin(x * 0.03 + r * 2) * 2 + Math.sin(x * 0.011 + r) * 3).toFixed(1)}`;
      draw(g, d, 1 + q() * 2, shine(r % 2 ? [255, 236, 214] : [20, 10, 20], pick(0.14, 0.06 + (r % 2) * 0.02)));
    }
    for (let i = 0; i < (RIGHT - from) / 6; i++) disc(g, from + q() * (RIGHT - from), STREET + 5 + q() * 98, 0.6 + q() * 1.6, shine(q() < 0.5 ? [30, 16, 24] : [255, 240, 220], pick(0.16, 0.09)), 0, 0.5 + q());
  };
  const above = (g: Pen, from: number) => {
    // Up there it is an ordinary evening: only the feet of the towers fit in.
    const q = seeded(2);
    for (let x = -896; x < RIGHT; ) {
      const w = 18 + q() * 34;
      const own = [q(), q()];
      if (x + w > from && !(x < 92 && x + w > 12)) {
        box(g, x, -HIGH - 2, w - 4, HIGH + 2 + STREET, c(ink.steel, 0.5, 0.24));
        for (let u = 2; u < w - 7; u += 4) box(g, x + u, STREET - 9, 2.4, 4.4, isLit(Math.round(x + u)) ? shine(light ? [255, 200, 110] : ink.lamp, 0.9) : shine(ink.line, 0.3));
        box(g, x, STREET - 12.4, w - 4, 1.8, c(COATS[Math.floor(own[0] * 7)], 0.9, 0.7));
      }
      x += w;
    }
    box(g, from, STREET - 0.6, 12 - from, 3, c(ink.line, 0.8, 0.34));
    box(g, 92, STREET - 0.6, RIGHT - 92, 3, c(ink.line, 0.8, 0.34));
    draw(g, `M12 ${STREET - 4}L12 ${STREET}M92 ${STREET - 4}L92 ${STREET}`, 0.8);
  };

  // ── What is in the rock ──
  const ammonite = (g: Pen, x: number, y: number) => {
    let d = "";
    for (let a = 0; a < TAU * 2.4; a += 0.3) d += `${d ? "L" : "M"}${(x + Math.cos(a) * a * 0.3).toFixed(2)} ${(y + Math.sin(a) * a * 0.3).toFixed(2)}`;
    draw(g, d, 1.5, pick("rgb(236,216,190)", "rgb(150,134,132)"));
    draw(g, d, 0.4, pick("rgb(120,92,82)", "rgb(60,50,58)"));
  };
  const floppy = (g: Pen, x: number, y: number) => at(g, x, y, 1, () => {
    plate(g, -4, -4, 8, 8, 0.8, pick("rgb(58,84,142)", "rgb(74,104,170)"), 0.4);
    box(g, -2, -4, 4, 2.8, pick("rgb(222,226,232)", "rgb(160,168,184)"));
    box(g, -2.8, 0.4, 5.6, 3.4, pick("rgb(250,246,236)", "rgb(190,190,196)"));
  }, 0.3);
  const pot = (g: Pen, x: number, y: number) => at(g, x, y, 1, () => {
    form(g, "M-2-5L2-5L1.6-3.6C4.6-2 4.4 3 1.6 4L-1.6 4C-4.4 3-4.6-2-1.6-3.6Z", pick("rgb(214,122,78)", "rgb(164,96,70)"), 0.4);
    draw(g, "M-3.6-.6L-2 .6L-.6-.6L.8 .6L2.2-.6L3.6 .4", 0.5, pick("rgb(96,44,34)", "rgb(70,40,38)"));
  }, -0.4);
  /** A street lamp and a telephone box from when the street was down here. */
  const buried = (g: Pen, x: number, y: number) => at(g, x, y, 1, () => {
    draw(g, "M-6 5L-1-8C0-11 4-11 4.6-8.4", 1, pick("rgb(70,80,96)", "rgb(96,108,132)"));
    disc(g, 4.6, -7.4, 1.5, pick("rgb(255,232,170)", "rgb(120,110,96)"), 0.4);
  });
  const booth = (g: Pen, x: number, y: number) => at(g, x, y, 1, () => {
    plate(g, -3.4, -7, 6.8, 13, 0.7, pick("rgb(206,58,46)", "rgb(168,52,46)"), 0.4);
    for (const v of [-4.6, -1.8, 1]) for (const u of [-2.4, 0.3]) box(g, u, v, 2.1, 2.2, pick("rgb(196,220,230)", "rgb(70,92,112)"));
  }, 0.24);
  const BONE = pick("rgb(246,236,216)", "rgb(176,166,160)");
  /** What programs were made of when the floppy was still the future. */
  const punched = (g: Pen, x: number, y: number) => at(g, x, y, 1, () => {
    form(g, "M-7-3L-5.6-4.4L7-4.4L7 4.2L-7 4.2Z", pick("rgb(240,220,172)", "rgb(186,166,126)"), 0.4);
    const q = seeded(3);
    for (let u = -5.4; u < 6; u += 1.5) for (let v = -2.8; v < 3.6; v += 1.5) if (q() < 0.4) box(g, u, v, 0.7, 1.1, pick("rgb(96,70,60)", "rgb(40,32,40)"));
  }, -0.16);
  /** Somebody large, who lived here first. */
  const jaw = (g: Pen, x: number, y: number) => at(g, x, y, 1, () => {
    form(g, "M-13-4C-12-8-7-8-4-6L10-3.4C12-3 12-1.6 10-1.4L-4-1.4C-6 1.6-12 1.6-13-4Z", BONE, 0.45);
    disc(g, -8, -4, 1.7, pick("rgb(120,92,86)", "rgb(34,28,40)"), 0.3);
    disc(g, 6, -3, 0.5, pick("rgb(120,92,86)", "rgb(34,28,40)"), 0);
    form(g, "M-9 3.4L9 1.6C11 1.8 11 3.4 9 3.8L-6 6C-9 6-10 4.6-9 3.4Z", BONE, 0.45);
    for (let u = -3; u < 9.6; u += 2.1) (form(g, `M${u}-1.5L${u + 1.5}-1.5L${u + 0.9} 1Z`, BONE, 0.25), form(g, `M${u + 0.4} 3L${u + 1.8} 2.8L${u + 1}.6Z`, BONE, 0.25));
  }, 0.06);
  /** The only one down here who builds without a permit. */
  const mole = (g: Pen, x: number, y: number) => {
    form(g, `M${x - 26} ${y + 5}C${x - 16} ${y - 2} ${x - 8} ${y - 5} ${x + 4} ${y - 4}C${x + 12} ${y - 3.6} ${x + 11} ${y + 4.6} ${x + 3} ${y + 4.4}C${x - 8} ${y + 4} ${x - 14} ${y + 5} ${x - 22} ${y + 9}Z`, pick("rgb(98,72,72)", "rgb(12,10,18)"), 0);
    form(g, `M${x - 6} ${y + 4}C${x - 8} ${y - 2.6} ${x} ${y - 4} ${x + 4} ${y - 1}L${x + 8} ${y + 1.4}L${x + 4} ${y + 3.6}Z`, pick("rgb(66,60,76)", "rgb(92,86,108)"), 0.4);
    disc(g, x + 8, y + 1.4, 0.9, pick("rgb(240,150,150)", "rgb(220,136,140)"), 0);
    form(g, `M${x + 1} ${y + 3}L${x + 4.4} ${y + 4.6}L${x + 1} ${y + 4.8}Z`, pick("rgb(240,170,160)", "rgb(210,140,136)"), 0.25);
    draw(g, `M${x + 2.6} ${y - 1}L${x + 5} ${y - 1.8}`, 1.4, `rgb(${ink.sign})`);
    lamp(g, x + 5.4, y - 1.8, 0.8, [255, 240, 200], 1, 9);
  };
  const valve = (g: Pen, x: number, y: number) => at(g, x, y, 1, () => {
    box(g, -1.6, -3.4, 3.2, 6.8, c(ink.rust, 0.86, 0.6));
    draw(g, "M0-3L0-6", 1, c(ink.steel, 0.9, 0.6));
    g.strokeStyle = c(ink.red, 0.94, 0.84);
    g.lineWidth = 1.3;
    g.beginPath();
    g.ellipse(0, -7, 4.4, 1.9, 0, 0, TAU);
    g.stroke();
    draw(g, "M-4-7L4-7M0-8.6L0-5.4", 0.7, c(ink.red, 0.94, 0.84));
  });
  /** A town of its own, with more storeys than the metro. */
  const ants = (g: Pen, x: number, y: number) => {
    const hollow = pick("rgb(104,78,76)", "rgb(12,10,18)");
    draw(g, `M${x} ${y}L${x + 1} ${y + 5}L${x - 5} ${y + 9}M${x + 1} ${y + 5}L${x + 7} ${y + 8}L${x + 5} ${y + 13}M${x - 5} ${y + 9}L${x - 3} ${y + 14}`, 1.1, hollow);
    for (const [dx, dy, r] of [[-6, 9, 2.7], [7, 8, 2.5], [-3, 14, 2.4], [5, 13.4, 2.1]]) disc(g, x + dx, y + dy, r, hollow, 0, r * 0.62);
    for (const [dx, dy] of [[-7, 9.4], [-5, 9.6], [6.4, 8.4], [8.2, 8.2], [-3, 14.4], [4.4, 13.8], [0.8, 4], [3.6, 6.8]]) box(g, x + dx - 0.5, y + dy - 0.5, 1.1, 0.7, `rgb(${ink.red})`);
  };
  /** A tree of the street, with the roots it has under it. No two of them found the same way down. */
  const tree = (g: Pen, x: number, s: number, kind: number) => {
    const roots = ["c2 5-3 7-1 12m1-8c4 2 4 5 7 6m-8-5c-4 1-4 4-7 4", "c-1 4 1 6 0 9c-1 3-4 3-5 6m5-9c3 1 5 0 7 4m-6-9c-4 0-5 3-9 2", "c0 3 3 4 2 8c-1 3 1 4 1 7m-2-11c-3 2-6 1-8 5m9-3c3 0 5 3 8 2"];
    draw(g, `M${x} ${STREET + 1}${roots[kind % 3]}`, 0.8, pick("rgb(108,78,66)", "rgb(82,66,66)"));
    draw(g, `M${x} ${STREET}L${x} ${STREET - 6 * s}`, 1.1 * s, pick("rgb(108,78,66)", "rgb(86,66,60)"));
    for (const [dx, dy, r] of [[-3, -6.6, 3.1], [2.9, -7, 3.2], [0, -10, 3.7]]) disc(g, x + dx * s, STREET + dy * s, r * s, c(ink.green, 0.8 - (kind % 2) * 0.12, 0.44 - (kind % 2) * 0.08), 0);
  };
  const finds = (g: Pen, from: number) => {
    for (const [what, x, y] of [[ammonite, -44, -7], [pot, -108, -8], [punched, 150, -5.4], [booth, 172, -92.4], [buried, -140, -92.6], [jaw, 211, -7], [floppy, -46, -94.6], [mole, -262, -7], [ants, -30, STREET + 2], [booth, -420, -90], [ammonite, -470, -8], [jaw, -560, -8], [floppy, -600, -7], [ants, -500, STREET + 2]] as const) if (x > from) what(g, x, y);
    // Pipes that nobody has a plan of, and roots of the trees in the street.
    const old = c(ink.rust, 0.8, 0.5);
    for (const d of ["M122-88L150-88C154-88 154-92 154-94L154-104", "M190-104L190-96C190-92 194-92 200-92L232-92", "M-196-46C-150-40-120-44-91-40"]) (draw(g, d, 2.2, c(ink.line, 0.6, 0.12)), draw(g, d, 1.5, old));
    valve(g, 212, -92);
    for (const [i, x] of [-62, 104, 226, -168, -240, -380, -640].entries()) if (x > from) tree(g, x, 0.9 + (i % 3) * 0.12, i);
  };

  /** A hall under the ground, open at the shaft: its floor is at y. */
  const room = (g: Pen, x1: number, x2: number, y: number, high: number) => {
    box(g, x1, y - high - 2, x2 - x1, high + 5, concrete);
    const G = g.createLinearGradient(0, y - high, 0, y);
    G.addColorStop(0, pick("rgb(255,250,236)", "rgb(116,112,124)"));
    G.addColorStop(1, tile);
    g.fillStyle = G;
    g.fillRect(x1, y - high, x2 - x1, high);
    for (let v = 3; v < high - 3; v += 3) box(g, x1, y - v, x2 - x1, 0.25, shine(ink.line, 0.2));
    box(g, x1, y - high * 0.42, x2 - x1, 1.8, c(ink.cyan, 0.85, 0.7));
    for (let x = Math.ceil(x1 / 24) * 24 + 8; x < x2 - 6; x += 24) {
      box(g, x - 5, y - high + 0.6, 10, 1.1, light ? "#fff" : shine([255, 232, 196], 1));
      if (!light) glow(g, x, y - high + 5, 22, ink.lamp, 0.4);
    }
    box(g, x1, y, x2 - x1, 3, c(ink.line, 0.8, 0.34));
    for (let x = x1; x < x2; x += 7) box(g, x, y, Math.min(4, x2 - x), 0.8, c(ink.sign, 0.95, 0.8));
  };
  const sign = (g: Pen, says: string, x: number, y: number) => {
    const w = says.length * (says.length > 12 ? 1.86 : 3.7) + 5;
    plate(g, x - w / 2, y - 3.6, w, 7.2, 0.9, c(pick([30, 74, 130], [34, 86, 154]), 0.96, 0.95), 0.4);
    label(g, says, x, y, says.length > 12 ? 2.9 : 5, "#fff", WORDS);
  };

  // ── The shaft ──
  const far = (x: number, y: number) => [SHAFT.x + (x - SHAFT.x) * SHAFT.deep, SHAFT.eye + (y - SHAFT.eye) * SHAFT.deep] as const;
  /** The flights on its far side go the other way than the one in front. */
  const HIGHER = [far(-16, STREET + 6), far(116, UPPER)] as const;
  const DEEPER = [far(-10, LOWER), far(112, 27)] as const;
  const shaft = (g: Pen) => {
    const { left, right } = SHAFT;
    g.save();
    g.beginPath();
    g.rect(left, STREET, right - left, 2 - STREET);
    g.clip();
    const quad = (colour: string | CanvasGradient, ...corners: (readonly [number, number])[]) => {
      g.fillStyle = colour;
      g.beginPath();
      for (const [x, y] of corners) g.lineTo(x, y);
      g.fill();
    };
    const [x1, y1] = far(left, STREET);
    const [x2] = far(right, STREET);
    const back = g.createLinearGradient(0, y1, 0, 2);
    for (const [u, day, night] of [[0, "rgb(214,226,236)", "rgb(58,60,82)"], [0.6, "rgb(182,192,206)", "rgb(40,38,58)"], [1, "rgb(232,204,166)", "rgb(98,64,58)"]] as const) back.addColorStop(u, pick(day, night));
    box(g, left, STREET, right - left, 2 - STREET, pick("rgb(168,178,194)", "rgb(26,26,40)"));
    g.fillStyle = back;
    g.fillRect(x1, y1, x2 - x1, 2 - y1);
    // Galleries go round it, one under the other, further down than anybody has been.
    const q = seeded(5);
    for (const [i, y] of [-82, UPPER, -38.5, LOWER, 5, 27, 48].entries()) {
      const [[a, ay], [b]] = [far(left, y), far(right, y)];
      const slab = pick("rgb(120,130,150)", "rgb(74,76,100)");
      for (const [near, fx] of [[left, a], [right, b]] as const) quad(slab, [near, y], [fx, ay], [fx, ay + 1.4], [near, y + 2.6]);
      box(g, a, ay, b - a, 1.4, slab);
      box(g, a, ay + 1.4, b - a, 0.6, pick("rgb(255,246,214)", shine(ink.lamp, 0.95)));
      if (!light) glow(g, (a + b) / 2, ay + 4, 40, ink.lamp, 0.16);
      for (let x = a + 3; x < b - 3; x += 5.4) {
        const chance = q();
        if (chance < 0.6) box(g, x, ay - 6.4, 2.8, 6.4, chance < 0.42 ? shine(light ? [255, 236, 188] : ink.lamp, 0.85) : shine(COATS[i % 7], 0.6));
        if (chance > 0.44) homes.person(g, x + 4, ay, 4.4, COATS[Math.floor(q() * 7)]);
      }
      draw(g, `M${left} ${y - 5}L${a} ${ay - 2.8}L${b} ${ay - 2.8}L${right} ${y - 5}`, 0.45, shine(ink.line, 0.6));
    }
    // The day falls in from the street, or what a street has after dark.
    const beam = g.createLinearGradient(0, STREET, 0, -8);
    beam.addColorStop(0, shine(pick([255, 255, 255], [255, 178, 132]), pick(0.75, 0.42)));
    beam.addColorStop(1, shine(pick([255, 255, 255], [255, 178, 132]), 0));
    quad(beam, [26, STREET], [74, STREET], [104, -8], [-6, -8]);
    const up = g.createLinearGradient(0, -26, 0, 2);
    up.addColorStop(0, shine(ink.glare, 0));
    up.addColorStop(1, shine(ink.glare, pick(0.5, 0.46)));
    g.fillStyle = up;
    g.fillRect(left, -26, right - left, 28);
    // The far flights of stairs.
    flight(g, ...HIGHER, 0.6);
    flight(g, ...DEEPER, 0.6);
    g.restore();
    for (const x of [left - 2.4, right]) box(g, x, STREET, 2.4, 2 - STREET, c(ink.line, 0.74, 0.3));
  };
  /** Moving stairs that hang free, with a light under them. */
  const flight = (g: Pen, [x1, y1]: readonly [number, number], [x2, y2]: readonly [number, number], k = 1) => {
    if (!light) for (const u of [0.2, 0.5, 0.8]) glow(g, x1 + (x2 - x1) * u, y1 + (y2 - y1) * u + 5 * k, 16 * k, ink.lamp, 0.3);
    draw(g, `M${x1} ${y1 + 1.6 * k}L${x2} ${y2 + 1.6 * k}`, 4 * k, c(ink.steel, pick(0.94, 0.7) * k, 0.62 * k));
    draw(g, `M${x1} ${y1 + 3.6 * k}L${x2} ${y2 + 3.6 * k}`, 0.9 * k, light ? "rgb(255,238,190)" : "rgb(255,220,160)");
    draw(g, `M${x1} ${y1 - 5 * k}L${x2} ${y2 - 5 * k}`, 0.9 * k, c(ink.red, 0.9, 0.86));
    draw(g, `M${x1} ${y1 - 2.4 * k}L${x2} ${y2 - 2.4 * k}`, 4.4 * k, shine(pick([200, 226, 240], [150, 200, 226]), 0.22));
  };
  const climbers = (g: Pen, [x1, y1]: readonly [number, number], [x2, y2]: readonly [number, number], turn: number, count: number, s: number, way: 1 | -1, guest?: number) => {
    for (let i = 0; i < count; i++) {
      const u = (i / count + turn * 3) % 1;
      const v = way > 0 ? u : 1 - u;
      g.globalAlpha = smooth(u * 10) * smooth((1 - u) * 10);
      const [x, y] = [x1 + (x2 - x1) * v, y1 + (y2 - y1) * v];
      if (i === guest) people.traveller(g, x, y, s + 1.4, { near: 0.6, step: 0.3 }, [-9, 3]);
      else homes.person(g, x, y, s, COATS[(i * 3 + 1) % 7]);
    }
    g.globalAlpha = 1;
  };
  const NEAR = [[SHAFT.left, LOWER], [SHAFT.right, UPPER]] as const;

  /** A tunnel seen along its length: rings that get smaller, and rails that meet. */
  const TUBES = [[160, -28, 16], [203, -28, 16]] as const;
  const tube = (g: Pen, x: number, y: number, r: number) => {
    disc(g, x, y, r + 2.6, c(ink.steel, 0.8, 0.44), 0.6);
    disc(g, x, y, r, pick("rgb(86,94,114)", "rgb(16,17,28)"), 0.4);
    for (const k of [0.8, 0.6, 0.42, 0.28]) {
      g.beginPath();
      g.arc(x, y + r * 0.12 * (1 - k), r * k, 0, TAU);
      g.strokeStyle = shine(pick([190, 200, 216], [120, 134, 164]), 0.55 * k + 0.1);
      g.lineWidth = 1.2 * k;
      g.stroke();
    }
    for (const side of [-1, 1]) draw(g, `M${x + side * r * 0.5} ${y + r * 0.84}L${x + side * 1.4} ${y + r * 0.2}`, 0.9, c(ink.cloth, 0.8, 0.6));
    for (const a of [-2.5, -0.64]) disc(g, x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8, 0.9, light ? "rgb(255,240,190)" : `rgb(${ink.lamp})`, 0);
  };
  /** A train from the front, `s` large. */
  const face = (g: Pen, x: number, y: number, s: number) => at(g, x, y, s, () => {
    plate(g, -9.6, -10, 19.2, 20, 5, c(ink.cloth, 0.96, 0.7), 0.6);
    plate(g, -7.4, -7.6, 14.8, 8, 2, light ? "rgb(70,92,122)" : "rgb(255,222,160)", 0.5);
    disc(g, -2.6, -2.4, 2, c([90, 60, 50], 0.9), 0);
    box(g, -5, -0.8, 5, 1.2, c(ink.cyan, 0.9, 0.8));
    box(g, -9.6, 3, 19.2, 2.6, c(ink.red, 0.92, 0.84));
    label(g, "42", 4.6, -4.4, 4, light ? `rgb(${ink.sign})` : "rgb(120,60,20)", WORDS);
    for (const side of [-1, 1]) lamp(g, side * 6.4, 7.4, 1.5, [255, 250, 226], 1, 18);
  });
  const train = (g: Pen, x: number, y: number, cars: number, tint: Rgb) => {
    for (let i = 0; i < cars; i++) {
      const at0 = x + i * 49;
      plate(g, at0, y - 17, 47.6, 15.4, 2, c(ink.cloth, 0.97, 0.74), 0.5);
      box(g, at0 + 0.8, y - 6, 46, 2.6, c(tint, 0.92, 0.86));
      for (let u = 4; u < 42; u += 10) {
        plate(g, at0 + u, y - 14.4, 7.4, 6.4, 0.9, light ? "#ffe9b8" : "#ffe0a4", 0.35);
        const q = seeded(i * 7 + u);
        if (q() < 0.8) (disc(g, at0 + u + 3.6, y - 10.4, 1.3, c([90, 60, 50], 0.9), 0), box(g, at0 + u + 2, y - 9.4, 3.3, 1.3, c(COATS[Math.floor(q() * 7)], 0.9, 0.8)));
      }
      if (!light) glow(g, at0 + 24, y - 10, 26, ink.lamp, 0.24);
    }
    lamp(g, x + cars * 49 - 2, y - 4.4, 1.2, [255, 248, 220], 1, 14);
  };
  /** The board where people pin what they found out today. */
  const board = (g: Pen, x: number, y: number, w: number, h: number, seed: number) => {
    if (!light) glow(g, x + w / 2, y + h / 2, w * 0.9, ink.lamp, 0.5);
    plate(g, x, y, w, h, 0.8, c(ink.rust, 0.76, 0.66), 0.5);
    const q = seeded(seed);
    for (let u = 1.6; u < w - 4; u += 5.2) for (let v = 1.6; v < h - 3; v += 4.6) {
      if (q() < 0.14) continue;
      at(g, x + u + 2, y + v + 1.6, 1, () => {
        box(g, -2, -1.7, 4.1, 3.6, c(NOTES[Math.floor(q() * 5)], 0.97, 0.94));
        for (const dy of [-0.7, 0.5]) box(g, -1.3, dy, 1.6 + q() * 1.3, 0.35, shine([30, 30, 50], 0.6));
      }, (q() - 0.5) * 0.24);
    }
  };
  const shop = (g: Pen, x: number, y: number, w: number, tint: Rgb) => {
    box(g, x, y - 12, w, 12, light ? "#fff3d6" : shine(ink.lamp, 0.75));
    box(g, x, y - 14, w, 2.6, c(tint, 0.92, 0.84));
    for (let u = 2.4; u < w - 3; u += 4) box(g, x + u, y - 7 + (u % 3), 2.4, 4, c(COATS[Math.abs(Math.round(u + x)) % 7], 0.8, 0.7));
  };

  /** Those who wait up there stand on this side of the train. */
  const waiting = (g: Pen, from: number) => {
    for (const [i, x] of [-30, -44, -92, -100, -146, -160, 148, 166, 172, 214, -230, -300, -420].entries()) if (x > from) somebody(g, x, UPPER, i % 2 ? -9.6 : 9.6, { coat: COATS[(i * 3) % 7], legs: ink.steel }, { step: (i % 3) * 0.25 });
  };

  const beside: District["beside"] = {
    view: (g, from) => {
      const { left, right } = SHAFT;
      if (light) afar.sky(g, from, RIGHT, ink.glare, STREET);
      rock(g, from);
      above(g, from);
      finds(g, from);
      room(g, from - 4, left, UPPER, 25);
      room(g, from - 4, left, LOWER, 25);
      room(g, right, RIGHT + 4, UPPER, 22);
      shaft(g);
      // The line goes over the shaft, on a bridge with nothing under it.
      box(g, left, UPPER, right - left, 3.4, c(ink.steel, 0.95, 0.6));
      box(g, left, UPPER, right - left, 0.8, c(ink.cloth, 0.95, 0.7));
      draw(g, `M${left} ${UPPER + 12}L${left + 26} ${UPPER + 3}M${right} ${UPPER + 12}L${right - 26} ${UPPER + 3}`, 1.6, c(ink.steel, 0.95, 0.56));
      for (const [x, y, r] of TUBES) tube(g, x, y, r);
      for (const x of PILES) if (x + PILE > from) {
        const G = g.createLinearGradient(x, 0, x + PILE, 0);
        G.addColorStop(0, pick("rgb(116,120,134)", "rgb(58,60,80)"));
        G.addColorStop(1, pick("rgb(88,92,108)", "rgb(40,42,60)"));
        g.fillStyle = G;
        g.fillRect(x, STREET + 2, PILE, 2 - STREET);
        for (let y = STREET + 12; y < 0; y += 13) box(g, x, y, PILE, 0.6, shine([8, 10, 20], 0.3));
      }
      sign(g, "UPPER CASE", -126, UPPER - 20.4);
      sign(g, "LOWER CASE", -126, LOWER - 20.4);
      sign(g, "MIND THE GAP BUFFER", -43, LOWER - 21);
      if (from < -240) (sign(g, "camelCase", -270, UPPER - 20.4), sign(g, "MIND THE GAP BUFFER", -440, LOWER - 20.4), sign(g, "snake_case", -610, UPPER - 20.4));
      for (const [x, w, tint] of [[-176, 24, ink.red], [-108, 20, ink.sign], [-240, 30, ink.violet], [-300, 26, ink.green], [-400, 34, ink.cyan], [-560, 30, ink.red], [-620, 26, ink.sign]] as const) if (x > from) shop(g, x, LOWER, w, tint);
      board(g, -60, LOWER - 18, 34, 14, 12);
      if (from < -300) board(g, -490, LOWER - 18, 34, 14, 19);
      for (const [i, x] of [-54, -46, -37, -84, -134, -150, -226, -206, -250, -330, -360, -450, -580].entries()) if (x > from) somebody(g, x, LOWER, i % 3 === 1 ? -9.6 : 9.6, { coat: COATS[i % 7], legs: ink.steel, hat: (["cap", undefined, "hood", undefined, "bun"] as const)[i % 5] }, { near: i < 3 ? 1.3 - i * 0.3 : 0.2, step: (i % 3) * 0.2 });
    },
    moves: (g, t, from) => {
      const turn = t / 60;
      const { left, right } = SHAFT;
      climbers(g, ...HIGHER, turn, 5, 5, 1);
      climbers(g, ...DEEPER, turn, 4, 5, -1);
      if (light) for (let i = 0; i < 9; i++) {
        // Dust in the light.
        const u = (i * 0.37 + turn * (2 + (i % 3))) % 1;
        disc(g, 24 + ((i * 17) % 56) + Math.sin(turn * TAU * 3 + i) * 3, STREET + u * 80, 0.5, shine([255, 255, 255], 0.9 * Math.sin(u * Math.PI)), 0);
      }
      // The train comes out of its hall, goes over the shaft and into the rock on the other side.
      g.save();
      g.beginPath();
      let x0 = from;
      for (const x of PILES) if (x + PILE > from) (g.rect(x0, UPPER - 22, x - x0, 24), (x0 = x + PILE));
      g.rect(x0, UPPER - 22, RIGHT - x0, 24);
      g.clip();
      const u = (turn * 3 + 0.42) % 1;
      const long = 4 * 49;
      const run = u < 0.4 ? smooth(u / 0.4) * 0.5 : u < 0.56 ? 0.5 : 0.5 + smooth((u - 0.56) / 0.44) * 0.5;
      train(g, from - long + (RIGHT - from + long) * run, UPPER, 4, ink.red);
      g.restore();
      waiting(g, from);
      // In one of the tubes the next one comes nearer.
      const come = (turn * 2 + 0.3) % 1;
      const near = smooth(come / 0.4) * (1 - smooth((come - 0.7) / 0.3));
      const [tx, ty, r] = TUBES[0];
      if (near > 0.02) {
        g.save();
        g.beginPath();
        g.arc(tx, ty, r, 0, TAU);
        g.clip();
        face(g, tx, ty + 3 - near, 0.12 + near * 0.98);
        g.restore();
      }
      flight(g, ...NEAR);
      climbers(g, ...NEAR, turn, 7, 9, 1, 2);
      for (const [x, y] of [[left, LOWER], [right, UPPER]] as const) box(g, x - 3, y, 6, 2.4, c(ink.line, 0.86, 0.4));
      const q = seeded(7);
      for (let i = 0; i < 5; i++) {
        const v = (q() + turn * 3) % 1;
        const x = from + (i % 2 ? v : 1 - v) * (12 - from);
        traffic.car(g, x, STREET - 0.8, 9, i % 2 ? 1 : -1, COATS[i % 7]);
      }
      const paper = afar.adrift(turn, 0.3, [34, STREET - 6], [70, 4]);
      g.globalAlpha = paper.seen;
      afar.lantern(g, paper.x + Math.sin(turn * TAU * 4) * 5, paper.y, 0.9);
      g.globalAlpha = 1;
    },
  };

  // ── On the cards ──
  const commuter = (g: Pen, x: number, on: number, since: number) => at(g, x, 0, 1, () => {
    // On the way, and learning something.
    plate(g, -20, -11, 40, 2.6, 1, c(ink.sign, 0.92, 0.76), 0.5);
    draw(g, "M-15-8.4L-15 0M15-8.4L15 0", 1.8, c(ink.steel, 0.95, 0.6));
    somebody(g, -6, -2.2, 31, { coat: ink.cyan, legs: ink.steel, hat: "hood" }, { sits: true, near: 1, far: 0.9, lean: 0.03 });
    at(g, 6.6, -19.4, 1, () => {
      plate(g, -3, -4.6, 6.4, 9, 1, c(ink.line, 0.9, 0.2), 0.45);
      box(g, -2, -3.6, 4.4, 7, light ? c(ink.cloth, 0.95) : shine(ink.cyan, 0.9));
      if (!light) glow(g, -2, 0, 14, ink.cyan, 0.5);
    }, -0.24);
    if (on > 0.02) at(g, 9, -33 - Math.sin(since * 3) * 0.8, on, () => {
      if (!light) glow(g, 0, 0, 14, ink.sign, 0.6);
      disc(g, 0, 0, 3.7, c(ink.sign, 0.95, 0.95), 0.5);
      box(g, -1.6, 3.4, 3.2, 2.4, c(ink.steel, 0.9, 0.6));
      draw(g, "M-6-3L-8-4.4M6-3L8-4.4M0-6L0-8.4", 0.8, c(ink.sign, 0.95, 0.95));
    });
  });
  const machine = (g: Pen, x: number, on: number, since: number) => at(g, x, 0, 1, () => {
    // The gate: hold up your ticket and it opens.
    for (const dx of [-21, 5]) {
      plate(g, dx, -20, 15, 20, 1.8, c(ink.steel, 0.86, 0.5), 0.6);
      plate(g, dx + 2.4, -18, 10.2, 4, 0.8, c(ink.line, 0.9, 0.14), 0.4);
      const isOpen = dx < 0 && on > 0.4;
      lamp(g, dx + 5, -16, 1.1, isOpen || dx > 0 ? ink.green : ink.red, 1, 6);
      draw(g, `M${dx + 8}-16L${dx + 11}-16M${dx + 9.8}-17.2L${dx + 11}-16L${dx + 9.8}-14.8`, 0.7, shine(isOpen || dx > 0 ? ink.green : ink.red, 1));
    }
    const open = smooth(on);
    form(g, `M-6-15L${-0.6 - open * 4.6}-14L${-0.6 - open * 4.6}-4L-6-3Z`, c(ink.red, 0.86, 0.7), 0.5);
    form(g, `M5-15L${-0.4 + open * 4.6}-14L${-0.4 + open * 4.6}-4L5-3Z`, c(ink.red, 0.86, 0.7), 0.5);
    draw(g, "M-13-20L-13-38M12-20L12-38", 1.2, c(ink.steel, 0.9, 0.6));
    plate(g, -19, -43, 38, 9, 1.2, c(pick([30, 74, 130], [30, 78, 140]), 0.96, 0.9), 0.5);
    label(g, Math.floor(since * 2) % 2 && on > 0.3 ? "GAP: 8px" : "TRACK 1", 0, -38.5, 6, "#fff", "800 {} ui-sans-serif, system-ui, sans-serif");
  });
  const notes = (g: Pen, x: number, on: number, since: number) => at(g, x, 0, 1, () => {
    draw(g, "M-17 0L-17-12M17 0L17-12", 1.7, c(ink.steel, 0.95, 0.6));
    plate(g, -23, -41, 46, 30, 1.4, c(ink.rust, 0.66, 0.5), 0.7);
    for (const [i, [dx, dy, turn, tint]] of ([[-15, -32, -0.08, ink.sign], [-3, -33, 0.05, ink.cloth], [12, -31, -0.05, ink.cyan], [-13, -19, 0.07, ink.cloth], [1, -20, -0.06, ink.red], [14, -18, 0.08, ink.sign]] as const).entries()) at(g, dx, dy - 4, 1, () => {
      form(g, "M-4.8 0L4.8 0L4.8 9L-4.8 9Z", c(tint, 0.95, 0.86), 0.4);
      for (const y of [2.8, 4.8, 6.8]) box(g, -3.4, y, 3 + ((i * 3 + y) % 4), 0.7, shine([30, 34, 56], 0.7));
      disc(g, 0, 0.6, 0.9, c(ink.red, 0.92, 0.9), 0.3);
    }, turn + Math.sin(since * 7 + i) * 0.14 * on);
  });
  const lying: ((g: Pen) => void)[] = [
    (g) => {
      // The strip nobody may stand behind.
      for (let x = -26; x < 24; x += 7.6) form(g, `M${x} 0L${x + 2.6}-3L${x + 6.4}-3L${x + 3.8} 0Z`, c(ink.sign, 0.95, 0.84), 0.35);
    },
    (g) => {
      // An umbrella and a glove that wait at lost property.
      draw(g, "M-22-1.2L4-1.6C7-1.8 7-4.6 5-4.6", 1.1, c(ink.rust, 0.86, 0.7));
      form(g, "M-22-1L-20-3C-12-5.4-6-4-2-2L-2-.8C-8 .2-16 .2-22-1Z", c(ink.violet, 0.86, 0.7), 0.45);
      form(g, "M12 0C11-2 13-3.4 15-2.8L20-3.2L20-2L22-1.6L20-.8L20 0Z", c(ink.red, 0.88, 0.74), 0.4);
    },
    (g) => {
      for (const [x, turn, tint] of [[-14, -0.1, ink.sign], [2, 0.08, ink.cyan], [17, -0.05, ink.cloth]] as const) at(g, x, -1.8, 1, () => (plate(g, -5.4, -1.8, 10.8, 3.6, 0.6, c(tint, 0.94, 0.8), 0.4), draw(g, "M2-1.8L2 1.8", 0.4)), turn);
    },
  ];
  const blown: ((g: Pen, i: number) => void)[] = [
    (g, i) => {
      form(g, "M-5-5L5-5L5 3L3 5L-5 5Z", c(NOTES[i % 5], 0.95, 0.84), 0.45);
      draw(g, "M5 3L3 3L3 5", 0.4);
      for (const y of [-2.6, -0.4, 1.8]) box(g, -3.4, y, 4 + ((i + y * 5) % 3), 0.8, shine([30, 34, 56], 0.65));
    },
    (g) => {
      form(g, "M-9 2.6C-9 .8-6.4.6-5 .8L-4.4-5C-3.4-7-1-5.6.4-5.8C2-6 4.4-6.6 4.8-4.4L5.4.8C7 .6 9.4.8 9 2.6C5 4.6-5 4.6-9 2.6Z", c(ink.rust, 0.82, 0.66), 0.5);
      form(g, "M-5.2-1L5.2-1.2L5.4 1C2 2.2-2 2.2-5 1Z", c(ink.line, 0.9, 0.2), 0);
      form(g, "M4-1.4L7-7L8-2Z", c(ink.cyan, 0.9, 0.8), 0.3);
    },
    (g) => {
      form(g, "M-8-3.6L8-3.6L8-1.2A1.2 1.2 0 0 0 8 1.2L8 3.6L-8 3.6L-8 1.2A1.2 1.2 0 0 0-8-1.2Z", c(ink.cloth, 0.98, 0.88), 0.45);
      box(g, -8, -3.6, 16, 1.6, c(ink.red, 0.9, 0.78));
      draw(g, "M-5.6.2L-1 .2M-5.6 1.9L-2.6 1.9", 0.7, c(ink.line, 0.6, 0.3));
      for (const x of [2, 5]) disc(g, x, 0.8, 1, look.ground, 0.35);
    },
  ];
  return {
    beside,
    hasNoSky: true,
    onPage: {
      things: [commuter, notes, machine],
      edge: (g, x, i, aside) => at(g, x + aside, 0.2, 1, () => lying[i % lying.length](g)),
      bar: (g, x, big, i) => at(g, x, 0.3, big ? 1 : 0.9, () => {
        if (i % 2) {
          draw(g, "M0 0L0-9", 1.5, c(ink.steel, 0.95, 0.6));
          disc(g, 0, -10.6, 4.8, c(ink.cloth, 0.97, 0.9), 0.7);
          draw(g, "M0-10.6L0-13.8M0-10.6L2.4-9.4", 0.8, c(ink.line, 0.95, 0.12));
        } else (plate(g, -9, -14, 18, 12, 3, c(ink.cloth, 0.95, 0.66), 0.55), box(g, -8.6, -6, 17.2, 2, c(ink.red, 0.92, 0.8)), plate(g, -6, -12, 5, 4.6, 0.8, light ? "#ffe9b8" : "#ffe0a4", 0.4), plate(g, 1, -12, 5, 4.6, 0.8, light ? "#ffe9b8" : "#ffe0a4", 0.4), box(g, -7, -2, 14, 2, c(ink.line, 0.9, 0.2)));
      }),
      // What the draught of a train has taken along: a note, somebody's hat, a ticket that has been used.
      drifts: (i, size) => ({
        half: 10,
        sway: 12,
        draw: (g, turn) => at(g, 0, 0, 0.9 + size * 0.24, () => blown[i % blown.length](g, i), Math.sin(turn * TAU * 6 + i) * 0.3),
      }),
    },
  };
}
