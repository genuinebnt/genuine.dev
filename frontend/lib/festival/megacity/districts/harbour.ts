import { TAU, glow, seeded, type Pen, type Rgb } from "../../look";
import { RIGHT } from "../../vista";
import type { Town } from "../town";
import type { District } from "./district";

/** The water's edge, and the mountain of a ship that lies on it: as long as four streets. */
const WATER = -15;
const SHIP = { left: -236, right: 66, deck: -31 };
/** Where the light at the end of the mole is. */
const LIGHT = { x: 205, y: -99 };

/** Discover: the harbour. Everything in the city came through here once, and at night a light goes looking for what comes next. */
export function harbourDistrict(town: Town): District {
  const { look, light, ink, pick, c, box, shine, people, pens, afar, traffic, cat } = town;
  const { isLit } = look;
  const { form, draw, disc, plate, at, lamp, label } = pens;
  const { somebody } = people;
  const BOXES: readonly Rgb[] = [ink.red, ink.cyan, ink.sign, ink.rust, ink.steel, ink.green, ink.cloth, ink.violet];
  const steel = c(ink.steel, 0.94, 0.5);
  const sea = pick([98, 152, 184], [24, 58, 86]) as Rgb;

  /** Containers on each other, `rows` high at most: their doors face us. */
  const stack = (g: Pen, x: number, y: number, cols: number, rows: number, seed: number, w = 9.4, h = 4.4) => {
    const q = seeded(seed);
    for (let i = 0; i < cols; i++) {
      const high = Math.max(1, Math.round(rows * (0.62 + q() * 0.45)));
      for (let r = 0; r < Math.min(rows, high); r++) {
        const tint = BOXES[Math.floor(q() * BOXES.length)];
        box(g, x + i * w, y - (r + 1) * h, w - 0.4, h - 0.3, c(tint, 0.84, 0.36 + q() * 0.16));
        box(g, x + i * w, y - (r + 1) * h, w - 0.4, 0.6, shine([255, 255, 255], light ? 0.3 : 0.12));
        if (h > 3) for (let u = 1.6; u < w - 1; u += 1.5) box(g, x + i * w + u, y - (r + 1) * h + 1, 0.4, h - 1.8, shine([8, 12, 24], 0.18));
      }
    }
  };
  /** A crane that reaches over a whole ship. Its foot is at x, and its arm goes to the left. */
  const crane = (g: Pen, x: number, foot: number, s: number, tint: Rgb, trolley?: number) => at(g, x, foot, s, () => {
    const paint = c(tint, 0.9, 0.62);
    draw(g, "M-9 0L-7-60M9 0L7-60M-9-18L9-18M-8-38L8-38M-9-18L8-38M9-18L-8-38", 2, paint);
    draw(g, "M-84-62L30-62", 2.6, paint);
    draw(g, "M-83-62.4L-6-88L29-62.4M-6-88L-6-62M-46-62L-6-88M10-62L-6-88", 0.8, paint);
    plate(g, 12, -70, 15, 7, 0.8, c(ink.cloth, 0.9, 0.5), 0.5);
    lamp(g, -6, -89, 1.2, ink.red, 1, 10);
    lamp(g, -84, -61, 1, ink.lamp, 1, 9);
    if (trolley !== undefined) hang(g, trolley, 22);
  });
  const hang = (g: Pen, x: number, low: number) => {
    box(g, x - 4, -61, 8, 2.4, c(ink.line, 0.9, 0.4));
    draw(g, `M${x - 3}-58.6L${x - 3} ${-58.6 + low}M${x + 3}-58.6L${x + 3} ${-58.6 + low}`, 0.4);
    box(g, x - 6, -58.6 + low, 12, 5, c(ink.red, 0.9, 0.6));
  };
  const ship = (g: Pen) => {
    const { left, right, deck } = SHIP;
    const G = g.createLinearGradient(0, deck, 0, WATER + 2);
    G.addColorStop(0, c(pick([52, 74, 104], [72, 92, 128]), 0.96, 0.44));
    G.addColorStop(1, c(ink.line, 0.96, 0.2));
    // Its load, with the bridge standing over it like a house.
    stack(g, left + 26, deck, 9, 6, 31);
    stack(g, left + 118, deck, 14, 8, 44);
    form(g, `M${left + 111} ${deck}L${left + 111} ${deck - 52}L${left + 132} ${deck - 52}L${left + 132} ${deck}Z`, c(ink.cloth, 0.95, 0.5), 0.5);
    box(g, left + 104, deck - 56, 35, 5, c(ink.cloth, 0.95, 0.6));
    const q = seeded(6);
    for (let r = 0; r < 10; r++) for (let i = 0; i < 5; i++) box(g, left + 113.6 + i * 3.6, deck - 47 + r * 4.6, 2, 1.8, q() < 0.6 && isLit(r * 7 + i) ? shine(pick([255, 196, 96], ink.lamp), 0.95) : shine(ink.line, light ? 0.45 : 0.7));
    box(g, left + 105, deck - 54.6, 33, 2, light ? c(ink.cyan, 0.8) : shine(ink.lamp, 0.9));
    draw(g, `M${left + 121} ${deck - 56}L${left + 121} ${deck - 70}M${left + 116} ${deck - 65}L${left + 126} ${deck - 65}`, 0.8);
    lamp(g, left + 121, deck - 70, 1, ink.red, 1, 9);
    form(g, `M${left} ${deck}L${right + 12} ${deck - 5}C${right + 6} ${deck + 4} ${right + 1} ${WATER - 4} ${right - 4} ${WATER + 1}L${left + 9} ${WATER + 1}C${left + 2} ${WATER - 4} ${left} ${deck + 5} ${left} ${deck}Z`, G, 0.6);
    box(g, left + 6, WATER - 1, right - left - 11, 1.4, c(ink.red, 0.9, 0.5));
    // The sea lies over its foot.
    for (let x = left + 2; x < right; x += 9) box(g, x, WATER + 0.3, 6, 1, c(sea, pick(0.5, 0.86)));
    label(g, "DEEP LINK", left + 206, deck + 7, 7, c(ink.cloth, 0.94, 0.7), "800 {} ui-sans-serif, system-ui, sans-serif");
    // One letter is new already, and the others will have their turn.
    label(g, "K", left + 221.4, deck + 7, 7, light ? "#fff" : "rgb(244,248,255)", "800 {} ui-sans-serif, system-ui, sans-serif");
    draw(g, `M${left + 219} ${deck - 4}L${left + 219} ${deck + 12}M${left + 231} ${deck - 4.4}L${left + 231} ${deck + 12}`, 0.35, c(ink.cloth, 0.9, 0.7));
    box(g, left + 217.6, deck + 11.6, 14.8, 1, c(ink.rust, 0.9, 0.7));
    somebody(g, left + 227.6, deck + 11.6, -7.6, { coat: ink.sign, legs: ink.cloth, hat: "cap" }, { near: 1.5 });
    box(g, left + 229.2, deck + 9.6, 1.8, 2, c(ink.cloth, 0.95, 0.8));
    // Who works in there has a round window, and somebody writes down how deep it lies.
    for (let i = 0; i < 14; i++) disc(g, left + 20 + i * 12, deck + 5.4 - i * 0.12, 1.2, i % 5 !== 3 && isLit(i * 5) ? shine(pick([255, 214, 140], ink.lamp), 0.95) : c(ink.line, 0.8, 0.12), 0.5);
    for (let i = 0; i < 5; i++) (box(g, right - 12.4, deck + 5 + i * 1.8, 2.2, 0.5, c(ink.cloth, 0.9, 0.7)), box(g, left + 11, deck + 5 + i * 1.8, 2.2, 0.5, c(ink.cloth, 0.9, 0.7)));
    draw(g, `M${right - 8} ${deck + 4}l3 0`, 1.4);
    for (const [dx, long] of [[-7.6, 6], [-6.4, 9], [-5.4, 5]]) draw(g, `M${right + dx} ${deck + 4.8}l-.3 ${long}`, 0.6, c([170, 84, 48], 0.5, 0.4));
    draw(g, `M${left + 1} ${deck - 2}L${right + 10} ${deck - 7}`, 0.4);
  };
  /** Houses on poles, over each other, as fishermen build them where land is dear. */
  const stilts = (g: Pen) => {
    const HUTS = [[126, -24, 20, 15, 0], [147, -23, 17, 17, 2], [165, -24, 21, 14, 6], [133, -39, 17, 14, 1], [152, -40, 19, 13, 3], [171, -38, 14, 15, 5], [141, -53, 15, 12, 7], [158, -53, 14, 12, 0]] as const;
    let poles = "";
    for (let x = 124; x < 192; x += 6) poles += `M${x}-24L${x + ((x * 7) % 3) - 1} ${WATER + 4}`;
    draw(g, `${poles}M122-19L192-14M122-14L192-19`, 0.9, c(ink.rust, 0.85, 0.4));
    for (const [x, y, w, h, tint] of HUTS) {
      box(g, x, y - h, w, h, c(BOXES[tint], 0.66, 0.4));
      const q = seeded(x * 3 + y);
      for (let u = 2; u < w; u += 2.4) box(g, x + u, y - h, 0.35, h, shine([10, 14, 26], 0.16));
      form(g, `M${x - 1.6} ${y - h}L${x + 1.4} ${y - h - 3.4}L${x + w - 0.4} ${y - h - 2.4}L${x + w + 1.6} ${y - h + 0.6}Z`, c(ink.steel, 0.86, 0.44), 0.45);
      for (const u of [0.16, 0.58]) {
        const isOn = q() < 0.75 && isLit(x + u * 10);
        if (isOn && !light) glow(g, x + w * (u + 0.12), y - h * 0.5, 9, ink.lamp, 0.4);
        plate(g, x + w * u, y - h * 0.72, w * 0.26, h * 0.42, 0.3, isOn ? (light ? "#ffdf98" : "#ffd590") : c(ink.line, 0.55, 0.14), 0.4);
      }
    }
    box(g, 121, -24.6, 72, 1.6, c(ink.rust, 0.85, 0.5));
    // What was caught today hangs beside the net it was caught with.
    draw(g, "M124-53L124-65M140-65L140-68M124-65Q132-62.6 141-66", 0.6, c(ink.rust, 0.85, 0.5));
    draw(g, "M125-64.6L125.4-57M127.4-64L127.6-56.4M129.8-63.7L129.8-56.6M125-62L130-61M125.2-59.6L130-58.8M125.2-57.4L130-56.8", 0.35, c(ink.cyan, 0.8, 0.7));
    for (const [i, x] of [133, 135.8, 138.6].entries()) form(g, `M${x} -63.8C${x + 1.5} -62.4 ${x + 1.3} -60 ${x} -58.6L${x + 1} -57.2L${x - 1} -57.2L${x} -58.6C${x - 1.3} -60 ${x - 1.5} -62.4 ${x} -63.8Z`, c([ink.steel, ink.cloth, ink.rust][i], 0.86, 0.72), 0.3);
    for (const [x, y, coat, s] of [[186, -24.6, ink.sign, 8], [129, -24.6, ink.red, -8], [146, -39.6, ink.cyan, 7.4]] as const) somebody(g, x, y, s, { coat }, { step: 0.2, near: 0.5 });
  };
  const mole = (g: Pen) => {
    const { x, y } = LIGHT;
    let rocks = `M${x - 29} 0L${x - 26} -3.4L${x - 22.6} -4.6L${x - 20} ${WATER + 6}L${x - 17} ${WATER + 4.4}`;
    const q = seeded(9);
    for (let u = -14; u <= 26; u += 5) rocks += `L${x + u} ${WATER - 4 - q() * 4}L${x + u + 3} ${WATER - 1 - q() * 3}`;
    form(g, `${rocks}L${x + 30} 0Z`, c(ink.steel, 0.6, 0.26), 0.5);
    // The sea breaks at its foot.
    draw(g, `M${x - 33} -.8q2-2.4 4.4-.8q1.6-3 4.4-1.4q2-2.6 4.6-1.2M${x - 27} -4.4q1.6-2 3.6-1M${x - 21} ${WATER + 5}q1.6-2 3.4-.8`, 0.9, shine([255, 255, 255], pick(0.95, 0.5)));
    for (const [dx, y0] of [[-15, -5], [-6, -4], [4, -6], [13, -3.6]]) draw(g, `M${x + dx} ${y0}l4-1.4l3 1`, 0.5, shine(ink.line, 0.4));
    form(g, `M${x - 7} ${WATER - 4}L${x - 4} ${y + 5}L${x + 4} ${y + 5}L${x + 7} ${WATER - 4}Z`, c(ink.cloth, 0.97, 0.62), 0.6);
    for (const k of [0.16, 0.5, 0.82]) {
      const [a, b] = [WATER - 4 + (y + 9 - WATER) * k, WATER - 4 + (y + 9 - WATER) * (k + 0.17)];
      const half = (v: number) => 7 - 3 * ((v - WATER + 4) / (y + 9 - WATER));
      form(g, `M${x - half(a)} ${a}L${x - half(b)} ${b}L${x + half(b)} ${b}L${x + half(a)} ${a}Z`, c(ink.red, 0.9, 0.62), 0);
    }
    box(g, x - 6, y + 4, 12, 1.6, steel);
    plate(g, x - 3, y - 4, 6, 8, 0.8, light ? "#ffe9a6" : "#fff4cf", 0.6);
    form(g, `M${x - 4.6} ${y - 4}L${x} ${y - 9}L${x + 4.6} ${y - 4}Z`, c(ink.red, 0.9, 0.62), 0.5);
  };

  /** The bridge over the bay. Its towers are higher than the picture, and the road on it higher than the ship. */
  const TOWERS = [-776, -416, -56, 304] as const;
  const ROAD = -58;
  const cable = (x: number) => {
    const u = ((((x + 56) % 360) + 360) % 360) / 180 - 1;
    return ROAD - 4 - u * u * 118;
  };
  const span = (g: Pen, from: number) => {
    const iron = c(pick([128, 150, 180], ink.steel), 0.66, 0.4);
    let [d, rods] = ["", ""];
    for (let x = Math.floor(from / 6) * 6; x <= RIGHT; x += 6) {
      d += `${d ? "L" : "M"}${x} ${cable(x).toFixed(1)}`;
      if (x % 12 === 0) rods += `M${x} ${cable(x).toFixed(1)}L${x} ${ROAD}`;
    }
    draw(g, rods, 0.35, iron);
    draw(g, d, 1.2, iron);
    box(g, from, ROAD, RIGHT - from, 3, iron);
    box(g, from, ROAD, RIGHT - from, 0.7, c(ink.cloth, 0.8, 0.56));
    for (const x of TOWERS) if (x + 9 > from) {
      for (const dx of [-8, 4]) box(g, x + dx, -126, 4, 126 + WATER, iron);
      for (const y of [-116, -92, -72, -34]) box(g, x - 8, y, 16, 3, iron);
      lamp(g, x, -93, 1, ink.red, 1, 8);
    }
  };
  /** What a light does on moving water: it falls towards us in broken pieces. */
  const glitter = (g: Pen, x: number, tint: Rgb, k: number, wide = 2) => {
    const q = seeded(Math.round(x * 3 + 900));
    for (let y = WATER + 1.4; y < -1; y += 1.7) box(g, x - wide * (0.5 + q()) + (q() - 0.5) * 3, y, wide * (1 + q()), 0.7, shine(tint, k * (1 - (y - WATER) / 22)));
  };

  const beside: District["beside"] = {
    view: (g, from) => {
      afar.sky(g, from, RIGHT, [96, 150, 190], WATER);
      afar.plane(g, from, RIGHT, { seed: 23, k: 0.2, low: 16, high: 84, wide: [9, 14], foot: WATER });
      afar.giants(g, from, [[-470, 26, 0.24], [-214, 20, 0.22], [112, 24, 0.26]], WATER);
      afar.plane(g, from, RIGHT, { seed: 27, k: 0.38, low: 10, high: 40, wide: [10, 18], foot: WATER });
      afar.haze(g, from, RIGHT, -46, WATER, 0.7, pick([206, 220, 236], [40, 62, 92]));
      span(g, from);
      // It has found something to put its paws on.
      cat.peeking(g, 78, ROAD + 0.4, 0.8);
      const q = seeded(21);
      for (const [x, s, tint] of [[-300, 0.5, ink.red], [-346, 0.5, ink.red], [-392, 0.5, ink.red], [-560, 0.62, ink.cyan], [-620, 0.62, ink.cyan], [-790, 0.5, ink.sign], [-840, 0.5, ink.sign]] as const) if (x > from) crane(g, x, WATER, s, tint);
      stack(g, Math.max(from, -720), WATER, 30, 5, 70, 7, 3.4);
      const G = g.createLinearGradient(0, WATER, 0, 0);
      G.addColorStop(0, c(sea, 0.62, 0.9));
      G.addColorStop(1, c(sea, 0.4, 0.62));
      g.fillStyle = G;
      g.fillRect(from, WATER, RIGHT - from, -WATER);
      crane(g, -90, WATER - 6, 0.94, ink.cyan);
      ship(g);
      // The quay with the crane, and what is still to go on board.
      box(g, 80, WATER - 5, 52, 9, c(pick([182, 186, 192], ink.steel), 0.94, 0.42));
      box(g, 80, WATER - 5, 52, 1.2, c(ink.cloth, 0.95, 0.62));
      for (let x = 82; x < 130; x += 7) box(g, x, WATER - 1, 3, 5, c(ink.line, 0.8, 0.16));
      crane(g, 98, WATER - 5, 0.9, ink.red);
      stack(g, 109, WATER - 5, 2, 2, 12, 8, 4);
      stilts(g);
      for (let i = 0; i < 170; i++) {
        const [x, y, wide, k] = [-890 + q() * 1120, WATER + 3 + q() * 11, 4 + q() * 11, q()];
        if (x > from) box(g, x, y, wide, 0.6, light ? "rgba(255,255,255,.5)" : shine([120, 170, 210], 0.08 + k * 0.16));
      }
      if (!light) {
        for (const x of [130, 143, 156, 170, 182]) glitter(g, x, ink.lamp, 0.6);
        for (const x of [-126, -119, -112]) glitter(g, x, ink.lamp, 0.44, 1.4);
        glitter(g, LIGHT.x - 32, [255, 244, 206], 0.75, 3);
        for (const x of [-200, -160, -60, -20, 24]) glitter(g, x, ink.red, 0.24, 1.6);
        for (let x = -880; x < SHIP.left; x += 26) if (x > from) glitter(g, x, x % 3 ? ink.lamp : ink.cyan, 0.4, 1.6);
        // The light from the mole stays for a moment on whatever has an edge.
        const ray = shine([255, 244, 206], 0.85);
        for (const [x, y, w] of [[-125, -87.6, 28], [-80, -87.6, 13.6], [-54, -66.6, 9], [-44.6, -66.6, 9], [-17.2, -66.6, 9]]) box(g, x, y, w, 0.8, ray);
      }
      mole(g);
    },
    moves: (g, t, from) => {
      const turn = t / 60;
      const { x, y } = LIGHT;
      // After dark the light sweeps over the ship and the sky behind it.
      if (!light) {
        const a = Math.PI - 0.116 + Math.sin(turn * TAU * 3) * 0.2;
        const ray: Rgb = [255, 244, 206];
        const G = g.createRadialGradient(x, y, 2, x, y, 300);
        G.addColorStop(0, `rgba(${ray},.6)`);
        G.addColorStop(1, `rgba(${ray},0)`);
        g.fillStyle = G;
        g.beginPath();
        g.moveTo(x, y);
        for (const side of [-0.07, 0.07]) g.lineTo(x + Math.cos(a + side) * 320, y + Math.sin(a + side) * 320);
        g.fill();
        glow(g, x, y, 20, ray, 0.9);
      }
      // What drives over the bridge goes behind the ship and the houses.
      g.save();
      g.beginPath();
      for (const [x1, x2] of [[from, SHIP.left + 24], [15, 124]]) if (x2 > x1) g.rect(x1, ROAD - 3, x2 - x1, 3.4);
      g.clip();
      for (let i = 0; i < 14; i++) {
        const v = (i / 14 + turn * (i % 2 ? 1 : 1.3)) % 1;
        traffic.car(g, from + (RIGHT - from) * (i % 2 ? v : 1 - v), ROAD, 3.4, i % 2 ? 1 : -1, BOXES[i % 8]);
      }
      g.restore();
      const paper = afar.adrift(turn, 0.44, [40, -34], [124, -104]);
      g.globalAlpha = paper.seen;
      afar.lantern(g, paper.x, paper.y, 0.8);
      g.globalAlpha = 1;
      // One box goes over, and the next.
      const u = (turn * 3) % 1;
      const over = u < 0.5 ? u * 2 : 2 - u * 2;
      const way = over * over * (3 - 2 * over);
      at(g, 98, WATER - 5, 0.9, () => hang(g, 14 - way * 62, 13 - Math.sin(way * Math.PI) * 4));
      // A small boat goes home between the big ones.
      const v = (turn * 0.8 + 0.7) % 1;
      const bx = 262 - v * 420;
      if (bx < from - 20) return;
      at(g, bx, -1 + Math.sin(t * 1.1) * 0.35, 0.72, () => {
        form(g, "M-12-4.6L12-4.6L9 0L-9.4 0Z", c(ink.sign, 0.92, 0.74), 0.55);
        plate(g, 0, -11, 7, 6.4, 0.7, c(ink.cloth, 0.95, 0.76), 0.5);
        box(g, 1.2, -9.6, 3, 2.2, light ? c(ink.cyan, 0.8) : shine(ink.lamp, 1));
        draw(g, "M4-11L4-17M-9-4.6L-9-9", 0.6);
        lamp(g, 4, -17, 0.9, ink.lamp, 1, 9);
        somebody(g, -3, -4.4, -8, { coat: ink.red, hat: "cap" });
        people.traveller(g, -8.4, -4.4, -9, { near: 0.5, lean: 0.02 }, [-40, -22]);
      });
    },
  };

  // ── On the cards ──
  const bollard = (g: Pen, x: number, on: number, since: number) => at(g, x, 0, 1, () => {
    // A gull that owns the quay.
    form(g, "M-15 0L-15-3L-10-3L-10-12C-14-13-14-18-8-18.4L4-18.4C10-18 10-13 6-12L6-3L11-3L11 0Z", c(ink.line, 0.74, 0.3), 0.6);
    draw(g, "M-10-7C-14-5-8-3.4 6-6.6C16-9 20-3 24-1", 2.4, c(ink.sand, 0.95, 0.6));
    draw(g, "M-10-7C-14-5-8-3.4 6-6.6C16-9 20-3 24-1", 0.6, shine([90, 60, 30], 0.5));
    at(g, -2, -18.6, 1, () => {
      draw(g, "M-1 0L-1-4M2 0L2-4", 0.9, c(ink.sign, 0.95, 0.8));
      form(g, "M-12-6C-7-13 2-14 5-11.4C7-9 5-4 0-3.6C-4-3.4-8-4-12-6Z", c([255, 255, 255], 0.98, 0.84), 0.55);
      const flap = on * (0.5 + 0.5 * Math.sin(since * 14));
      form(g, `M-11-6.6C-6-12 0-${11 + flap * 5} 2-9C0-5.6-5-5-11-6.6Z`, c(ink.steel, 0.6, 0.6), 0.45);
      disc(g, 6, -13.6, 3.3, c([255, 255, 255], 0.98, 0.84), 0.5);
      form(g, "M8.6-14.8L13.4-13.4L8.8-12Z", c(ink.sign, 0.95, 0.86), 0.4);
      disc(g, 6.8, -14.4, 0.6, c(ink.line, 0.95, 0.1), 0);
    });
  });
  const chest = (g: Pen, x: number, on: number) => at(g, x, 0, 1, () => {
    // One container came for somebody here, and it is open.
    plate(g, -24, -29, 40, 27, 0.8, c(ink.cyan, 0.72, 0.5), 0.7);
    for (let u = -21; u < 6; u += 2.6) box(g, u, -27, 0.9, 23, shine([10, 30, 50], 0.22));
    box(g, 6, -27, 8, 23, light ? "#ffe2a0" : shine(ink.lamp, 0.4 + on * 0.5));
    if (!light) glow(g, 10, -14, 18, ink.lamp, 0.3 + on * 0.4);
    form(g, `M14-29L${24 - on * 3}-26L${24 - on * 3}-1L14-2Z`, c(ink.cyan, 0.86, 0.56), 0.6);
    draw(g, `M${19 - on * 1.5}-26L${19 - on * 1.5}-2`, 0.6);
    for (const dx of [-22, -4, 12]) box(g, dx, -2, 4, 2, c(ink.line, 0.8, 0.3));
    somebody(g, 9.6 - on * 1.6, -2, 17, { coat: ink.sign, legs: ink.steel, hat: "cap", stripe: ink.red }, { near: 0.3 + on * 1.2 });
    label(g, "????", -9, -15.6, 7, c(ink.cloth, 0.95, 0.9), "800 {} ui-monospace, monospace");
  });
  const lookout = (g: Pen, x: number, on: number, since: number) => at(g, x, 0, 1, () => {
    // Somebody who looks out to sea through the big glass.
    somebody(g, -9, 0, 31, { coat: ink.red, legs: ink.steel, hat: "hood" }, { near: 0.96, far: 0.8, lean: 0.03 });
    draw(g, "M9 0L9-20M3 0L15 0", 2, steel);
    at(g, 9, -22, 1, () => {
      plate(g, -9, -3.4, 22, 6.8, 2.4, c(ink.sign, 0.92, 0.76), 0.6);
      plate(g, 11, -4.6, 5, 9.2, 1.2, steel, 0.5);
      if (on > 0.02) form(g, "M16-3.6L34-9L34 8L16 3.6Z", shine(ink.cyan, 0.24 * on), 0);
    }, -0.12 + Math.sin(since * 1.4) * on * 0.16);
  });
  const lying: ((g: Pen) => void)[] = [
    (g) => {
      // A rope, put down as sailors do.
      for (const r of [9, 6.4, 3.6]) draw(g, `M${-14 - r} -1.4a${r} 1.7 0 1 0 ${r * 2} 0a${r} 1.7 0 1 0 ${-r * 2} 0`, 1.5, c(ink.sand, 0.95, 0.6));
      draw(g, "M-5-1C4-3 12-.2 22-1.2", 1.5, c(ink.sand, 0.95, 0.6));
    },
    (g) => {
      for (const [x, w, tint] of [[-20, 12, 0], [-7, 12, 2], [6, 12, 1]] as const) box(g, x, -5, w - 0.7, 5, c(BOXES[tint], 0.84, 0.6));
      draw(g, "M-16-5L-16 0M-12-5L-12 0M-3-5L-3 0M1-5L1 0M10-5L10 0M14-5L14 0", 0.4);
    },
    (g) => {
      // A crab who is on its way elsewhere.
      form(g, "M-5-1.4C-5-5.4 5-5.4 5-1.4C3 .4-3 .4-5-1.4Z", c(ink.red, 0.92, 0.76), 0.5);
      draw(g, "M-5-2.4L-9-5.6M5-2.4L9-5.6M-5-1L-9 0M5-1L9 0M-4-.4L-7 .4M4-.4L7 .4M-1.6-4.6L-1.8-6.4M1.6-4.6L1.8-6.4", 0.8, c(ink.red, 0.92, 0.76));
      for (const side of [-1, 1]) (disc(g, side * 9.6, -6, 1.6, c(ink.red, 0.92, 0.76), 0.4), disc(g, side * 1.8, -6.6, 0.6, c(ink.line, 0.95, 0.1), 0));
    },
    (g) => {
      // Somebody wrote it down and trusted the sea with it.
      form(g, "M-13-1.2C-13-4.6-9-5.4-4-5.2L4-4.8C6-4.6 6-3.8 9-3.8L9-1.4C6-1.4 6-.6 4-.4L-4 0C-9 .2-13-.2-13-1.2Z", light ? "rgba(120,186,150,.6)" : shine(ink.green, 0.34), 0.5);
      plate(g, 9, -4.2, 3.2, 3.2, 0.5, c(ink.rust, 0.86, 0.66), 0.4);
      plate(g, -9, -4, 10, 2.8, 1, c(ink.cloth, 0.99, 0.9), 0.35);
      draw(g, "M-3.6-4L-3.6-1.2", 0.8, c(ink.red, 0.92, 0.84));
      draw(g, "M-22-.6q2.6-2 5 0M14-.6q2.6-2 5 0t5 0", 0.8, shine(ink.cyan, 0.8));
    },
    (g) => {
      for (const [x, s, turn, tint] of [[-13, 1, 0.2, ink.rust], [12, 0.8, -0.3, ink.sign]] as const) at(g, x, -2.6, s, () => {
        let d = "";
        for (let i = 0; i < 10; i++) {
          const [a, r] = [(i / 10) * TAU - Math.PI / 2, i % 2 ? 2 : 6];
          d += `${d ? "L" : "M"}${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r * 0.55).toFixed(1)}`;
        }
        form(g, `${d}Z`, c(tint, 0.94, 0.8), 0.5);
        for (let i = 0; i < 5; i++) disc(g, Math.cos((i / 5) * TAU - Math.PI / 2) * 2.8, Math.sin((i / 5) * TAU - Math.PI / 2) * 1.5, 0.45, c(ink.cloth, 0.95, 0.85), 0);
      }, turn);
      for (const x of [-1, 2.6]) disc(g, x, -0.8, 1.1, c(ink.cloth, 0.95, 0.7), 0.35, 0.8);
    },
  ];
  // What stands along the water, light enough to be seen in front of the night.
  const iron = c(ink.steel, 0.95, 0.94);
  const ashore: ((g: Pen) => void)[] = [
    (g) => {
      draw(g, "M0-1.4L0-11", 1.6, iron);
      draw(g, "M-1.5-12.4a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M-4.4-8.8L4.4-8.8", 1.1, iron);
      draw(g, "M-7.4-5.4C-6.6-1.6-3.4-.8 0-.8C3.4-.8 6.6-1.6 7.4-5.4", 1.6, iron);
      for (const side of [-1, 1]) form(g, `M${side * 7.8}-7.6L${side * 9.4}-3.8L${side * 5.4}-4.6Z`, iron, 0);
    },
    (g) => {
      // A lifebuoy, leaning on nothing but its own weight.
      for (const [width, colour] of [[4.4, pens.line], [3.4, c(ink.red, 0.92, 0.78)]] as const) {
        g.strokeStyle = colour;
        g.lineWidth = width;
        g.beginPath();
        g.arc(0, -7.4, 5.4, 0, TAU);
        g.stroke();
      }
      g.strokeStyle = c(ink.cloth, 0.98, 0.88);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + 0.6;
        g.beginPath();
        g.arc(0, -7.4, 5.4, a, a + 0.6);
        g.stroke();
      }
    },
    (g) => {
      // A buoy with a bell in it, for the days when nobody sees the light.
      form(g, "M-8 0C-8-3.4-6-4.6 0-4.6C6-4.6 8-3.4 8 0Z", c(ink.red, 0.92, 0.76), 0.55);
      draw(g, "M-4.4-4.4L-1.6-13M4.4-4.4L1.6-13M-3.6-7L3.6-7", 0.9, iron);
      form(g, "M-2.4-7.4C-2.2-11 2.2-11 2.4-7.4Z", c(ink.sign, 0.95, 0.84), 0.4);
      lamp(g, 0, -13.8, 1.3, ink.green, 1, 8);
    },
    (g) => {
      // A pot for lobsters, and one that has thought better of it.
      form(g, "M-8.4 0L-8.4-5C-8.4-10.6 6-10.6 6-5L6 0Z", light ? "rgba(255,255,255,.5)" : shine(ink.rust, 0.16), 0.6);
      draw(g, "M-8.4-2.6L6-2.6M-8.2-6L5.8-6M-5-9L-5 0M-1.2-9.4L-1.2 0M2.6-9L2.6 0", 0.7, c(ink.rust, 0.9, 0.7));
      form(g, "M5.6 0C5.4-3.4 9.4-3.4 9.2 0Z", c(ink.red, 0.95, 0.82), 0.4);
      draw(g, "M6-2.6L5-5M8.8-2.6L9.6-5", 0.7, c(ink.red, 0.95, 0.82));
    },
  ];
  return {
    beside,
    onPage: {
      things: [bollard, chest, lookout],
      edge: (g, x, i, aside) => at(g, x + aside, 0.2, 1, () => lying[i % lying.length](g)),
      bar: (g, x, big, i) => at(g, x, 0.3, big ? 1 : 0.9, () => ashore[i % ashore.length](g)),
      // A paper boat that somebody let go.
      drifts: (i, size) => ({
        half: 12,
        sway: 7,
        draw: (g, turn) => at(g, 0, 0, 0.9 + size * 0.3, () => {
          form(g, "M-9-1L9-1L5 4L-5 4Z", c([255, 255, 255], 0.97, 0.8), 0.5);
          form(g, "M-4.4-1L0-8L4.4-1Z", c([255, 255, 255], 0.97, 0.7), 0.5);
          draw(g, "M0-8L0-1", 0.4);
          if (i % 2) box(g, -3.4, 1, 6.8, 0.8, c(ink.red, 0.9, 0.8));
          draw(g, "M-10 5q2.5-2.4 5 0t5 0t5 0t5 0M-5 8q2.5-2 5 0t5 0", 0.8, shine(ink.cyan, light ? 0.9 : 0.75));
        }, Math.sin(turn * TAU * 5 + i) * 0.08),
      }),
    },
  };
}
