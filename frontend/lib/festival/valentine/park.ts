import type { Drawing, Part } from "../costume";
import { TAU, glow, haze, seeded, smooth, type Look, type Pen, type Rgb } from "../look";
import { footOf, stretchArea, thinningOut, wholeStretch } from "../onTools";
import { at, dayOrNight, fill, line } from "../pen";
import { streetLamp } from "../streetLamp";
import type { birds } from "./birds";
import { valentineInks } from "./inks";
import type { roses } from "./roses";
import { swanLake } from "./swanLake";

type Room = NonNullable<Part["room"]>;
/** Narrower than this nothing fits beside the title, and under `WIDE` only the letter box and a tree do. */
const NARROWEST = 60;
const WIDE = 300;
const TALLEST = 124;
/** Seconds a paper plane takes across, seconds between two looks round of a bird, and seconds the swans swim to and fro. */
const FLIES = 12;
const LOOKS = 6;
const FLOATS = 12;
const DEEP = { phone: 46, wide: 70 };
const HEADROOM = { phone: 46, empty: 108, lost: 108 };

/** A park where somebody sells roses and somebody posts a letter: beside the Articles page's title, and where a page is not. */
export function park(look: Look, moving: boolean, { heart, rose, leaflet, bud, petal }: ReturnType<typeof roses>, { bird, swan }: ReturnType<typeof birds>) {
  const beyond = swanLake(look, { swan });
  const { light, tone } = look;
  const { petals, leaf, wax, paper, lamp } = valentineInks(look);
  const pick = dayOrNight(look);
  const lampPost = streetLamp(look, lamp);
  const cream = pick("#fff7f0", "#e8dad6");
  const wood = pick("#a5785a", "#8a6654");
  const woodDark = pick("#7c5640", "#5b4239");
  const iron = pick(tone(0.7, [70, 62, 78]), tone(0.5, [170, 156, 178]));
  const [BLUE, RUST]: Rgb[] = light ? [[96, 128, 168], [190, 118, 96]] : [[142, 172, 210], [214, 150, 124]];

  /** A sealed letter, 15 wide, its lower edge at 0, 0. */
  const letter = (g: Pen) => {
    g.fillStyle = cream;
    g.strokeStyle = tone(0.5, [160, 116, 116]);
    g.lineWidth = 0.6;
    g.beginPath();
    g.roundRect(-7.5, -10, 15, 10, 0.8);
    g.fill();
    g.stroke();
    line(g, tone(0.5, [160, 116, 116]), 0.6, "M-7.2 -9.7 L0 -4.4 L7.2 -9.7");
    heart(g, 0, -5, 1.9);
    g.fillStyle = tone(0.95, wax);
    g.fill();
  };
  /** A pillar letter box 38 high, a letter still in its slot. */
  const letterBox = (g: Pen) => {
    const [body, dark, edge] = [tone(light ? 0.9 : 0.78, wax), tone(light ? 0.9 : 0.78, light ? [130, 28, 48] : [128, 42, 58]), tone(light ? 0.7 : 0.5, light ? [110, 24, 44] : [240, 170, 180])];
    fill(g, body, "M-9 0 V-29 h18 V0 z");
    fill(g, dark, "M4.4 0 V-29 h4.6 V0 z");
    fill(g, pick("#4a3a44", "#2d2430"), "M-10 0 v-3.4 h20 V0 z");
    fill(g, body, "M-11 -29 q0 -2.4 1.6 -2.8 q2 -6 9.4 -6 q7.4 0 9.4 6 q1.6 .4 1.6 2.8 z");
    line(g, edge, 0.6, "M-11 -29 H11 M-9 -3.4 V-29 M9 -3.4 V-29 M-9.4 -31.8 q2 -6 9.4 -6 q7.4 0 9.4 6");
    at(g, -0.6, -22.4, -0.1, 0.72, () => letter(g));
    fill(g, pick("#3a1420", "#1c0a12"), "M-6 -23.4 h12 v1.8 h-12 z");
    g.strokeStyle = edge;
    g.lineWidth = 0.5;
    g.beginPath();
    g.roundRect(-4.6, -17.6, 9.2, 8.6, 0.8);
    g.stroke();
    heart(g, 0, -13, 2.4);
    g.fillStyle = cream;
    g.fill();
  };
  /** A rose tree in a pot, clipped to a heart. `s` is the crown's half. */
  const roseTree = (g: Pen, s: number, seed: number) => {
    const q = seeded(seed);
    const middle = -13 - s * 1.9;
    line(g, wood, 1.8, `M0 -8 Q.8 ${middle * 0.6} 0 ${middle + s * 0.6}`);
    fill(g, pick("#c58a6c", "#9a6a56"), "M-6 -9 h12 l-1.8 9 h-8.4 z");
    fill(g, pick("#b07458", "#84594a"), "M-6.8 -11 h13.6 v2.6 h-13.6 z");
    const inside = (x: number, y: number) => {
      const [u, v] = [x / s, -y / s];
      return (u * u + v * v - 0.62) ** 3 - u * u * v ** 3 < 0;
    };
    const spots: [number, number][] = [];
    while (spots.length < s * s * 0.9) {
      const [x, y] = [(q() - 0.5) * 2.3 * s, (q() - 0.5) * 2.3 * s];
      if (inside(x, y)) spots.push([x, y]);
    }
    heart(g, 0, middle, s * 0.92);
    g.fillStyle = tone(light ? 0.5 : 0.36, leaf);
    g.fill();
    for (const [x, y] of spots) leaflet(g, x, middle + y, q() * TAU, 3.6 + q() * 2, 0.7 + q() * 0.4);
    for (const [i, [x, y]] of spots.entries()) if (i % 7 === 3) rose(g, x * 0.92, middle + y * 0.92, 1.9 + q() * 1.1, q() * TAU);
  };
  /** A flower seller's cart, 66 wide and 56 high, its wheels on 0. */
  const cart = (g: Pen) => {
    const q = seeded(12);
    // The awning's posts, then what is for sale, then the box in front of it.
    if (!light) {
      glow(g, 0, -30, 46, lamp, 0.3);
      fill(g, `rgba(${lamp},.3)`, "M-25 -44 H25 V-19 H-25 z");
    }
    line(g, woodDark, 1.4, "M-25 -20 V-45 M25 -20 V-45");
    for (const [x, high] of [[-18, 8], [-6.4, 10], [5.6, 8.6], [17.4, 10.4]] as const) {
      for (let i = 0; i < 9; i++) leaflet(g, x + (q() - 0.5) * 10, -24 - q() * high * 0.7, -Math.PI / 2 + (q() - 0.5) * 2, 4.6 + q() * 2);
      for (let i = 0; i < 6; i++) {
        const [dx, dy] = [(i % 3) * 3.6 - 3.6 + (q() - 0.5), -23.4 - high * (i < 3 ? 0.36 : 0.76) + (q() - 0.5)];
        rose(g, x + dx, dy, 2.5 + q() * 0.7, q() * TAU, i % 2 ? 0.86 : 1);
      }
      fill(g, pick("#93a5b8", "#6f8096"), `M${x - 4.8} -25 h9.6 l-1 7 h-7.6 z`);
      line(g, pick("rgba(255,255,255,.6)", "rgba(210,224,240,.4)"), 0.7, `M${x - 4.4} -23.4 h8.8`);
    }
    fill(g, wood, "M-29 -19.4 h58 v9.6 h-58 z");
    line(g, woodDark, 0.7, "M-29 -19.4 h58 M-29 -14.6 h58 M-29 -9.8 h58 M-14 -19.4 v9.6 M14 -19.4 v9.6");
    line(g, woodDark, 1.8, "M29 -17 L39 -21.6");
    line(g, woodDark, 1.5, "M23 -9.8 V-.6");
    // A striped awning with a scalloped edge.
    for (let i = 0; i < 8; i++) {
      const [x1, t0, t1] = [-24 + i * 8, -27 + i * 6.75, -20.25 + i * 6.75];
      fill(g, i % 2 ? cream : tone(light ? 0.86 : 0.76, petals.b), `M${t0} -55 L${t1} -55 L${x1} -45 q0 3.4 -4 3.4 q-4 0 -4 -3.4 z`);
    }
    line(g, tone(light ? 0.4 : 0.3, petals.d), 0.6, `M-32 -45 H32 M-32 -45 L-27 -55 H27 L32 -45${" q0 3.4 -4 3.4 q-4 0 -4 -3.4".repeat(8)}`);
    if (!light) for (const x of [-12, 12]) {
      glow(g, x, -39.4, 9, lamp, 0.6);
      fill(g, "#ffe2a6", `M${x - 1.7} -39.6 a1.7 1.9 0 1 0 3.4 0 a1.7 1.9 0 1 0 -3.4 0`);
    }
    // The large wheel.
    line(g, woodDark, 1.8, "M-22 -8.6 m-8.6 0 a8.6 8.6 0 1 0 17.2 0 a8.6 8.6 0 1 0 -17.2 0");
    let spokes = "";
    for (let i = 0; i < 4; i++) spokes += `M${-22 - Math.cos((i / 4) * Math.PI) * 8} ${-8.6 - Math.sin((i / 4) * Math.PI) * 8} L${-22 + Math.cos((i / 4) * Math.PI) * 8} ${-8.6 + Math.sin((i / 4) * Math.PI) * 8}`;
    line(g, woodDark, 0.9, spokes);
    fill(g, woodDark, "M-23.8 -8.6 a1.8 1.8 0 1 0 3.6 0 a1.8 1.8 0 1 0 -3.6 0");
  };
  /** A bench with nobody on it, only the roses somebody has brought. */
  const bench = (g: Pen) => {
    line(g, iron, 1.4, "M-19 0 V-20 M19 0 V-20 M-19 -9 h-2 M19 -9 h2 M-15 0 V-8 M15 0 V-8");
    for (const [y, tall] of [[-20.4, 2.8], [-16.4, 2.8], [-9.6, 2.2]] as const) {
      g.fillStyle = y === -9.6 ? woodDark : wood;
      g.beginPath();
      g.roundRect(-21.4, y, 42.8, tall, 0.8);
      g.fill();
    }
    at(g, 4, -10.4, 0, 1, () => {
      for (const [x, y] of [[-8, -2], [-7, -4.6], [-10, -4]]) leaflet(g, x + 1, y, Math.PI + (y + 3) * 0.2, 4.4);
      fill(g, cream, "M-8 -5.6 L6 -2.2 Q7 -.6 5.6 .2 L-7 .6 Q-9.4 -2 -8 -5.6 Z");
      line(g, tone(0.4, [160, 116, 116]), 0.5, "M-7 -3.4 L5 -1.4 M-7.4 -1.4 L5 -.4");
      line(g, tone(0.9, petals.b), 1.2, "M2.6 -3 L2 .2");
      for (const [x, y, R] of [[-9, -1.6, 2.6], [-9.6, -5, 2.5], [-6.6, -6.4, 2.3], [-12, -3.4, 2.2]]) rose(g, x, y, R, x);
    });
  };
  /** A low hedge in flower from `x0` to `x1`, its foot on `y`. */
  const hedge = (g: Pen, x0: number, x1: number, y: number, tall: number, seed: number) => {
    const q = seeded(seed);
    const top = (x: number) => tall * Math.min(1, (Math.min(x - x0, x1 - x) / tall) * 1.3) ** 0.5 * (0.9 + 0.1 * Math.sin(x * 0.12));
    for (let i = 0; i < ((x1 - x0) * tall) / 9; i++) {
      const x = x0 + q() * (x1 - x0);
      leaflet(g, x, y - q() ** 0.85 * top(x), q() * TAU, 4 + q() * 2.6, 0.62 + q() * 0.5);
    }
    for (let i = 0; i < (x1 - x0) / 8; i++) {
      const x = x0 + 5 + q() * (x1 - x0 - 10);
      const up = y - 3 - q() * Math.max(0, top(x) - 5);
      if (i % 4 === 3) bud(g, x, up, 1.8, -Math.PI / 2);
      else rose(g, x, up, 2.4 + q() * 1.8, q() * TAU);
    }
  };
  const fallenPetals = (g: Pen, x0: number, x1: number, y: number, deep: number, count: number, seed: number) => {
    const q = seeded(seed);
    for (let i = 0; i < count; i++) petal(g, x0 + q() * (x1 - x0), y - 1 + q() * deep, (q() - 0.5) * 0.6, 3.6 + q() * 2, 0.5);
  };
  /** The park's trees, far off. */
  const farTrees = (g: Pen, x: number, w: number, y: number, tall: number, seed: number) => {
    const q = seeded(seed);
    g.fillStyle = thinningOut(g, x, w, light ? [150, 128, 150] : [170, 140, 170], light ? 0.16 : 0.13, 0.22);
    g.beginPath();
    g.moveTo(x, y);
    for (let at = x; at < x + w; ) {
      const wide = tall * (0.7 + q() * 0.7);
      const high = tall * (0.55 + q() * 0.45);
      g.bezierCurveTo(at - wide * 0.1, y - high * 1.24, at + wide * 1.1, y - high * 1.24, at + wide, y - high * 0.32);
      at += wide;
    }
    g.lineTo(x + w, y);
    g.fill();
  };
  const path = (g: Pen, x: number, w: number, y: number, ends: number) => {
    g.fillStyle = thinningOut(g, x, w, light ? [214, 184, 172] : [128, 98, 104], light ? 0.8 : 0.7, ends);
    g.fillRect(x, y - 2.2, w, 2.4);
  };

  // ── Beside the Articles title ──
  /** How far along the letter box stands, which a bird sits on. */
  const POSTED = 0.665;
  const large = (g: Pen, room: Room, y: number) => {
    const { x, w } = room;
    const land = wholeStretch(room);
    const put = (share: number) => x + w * share;
    beyond.lies(g, room, y - 1);
    path(g, land.x, land.w, y, 0.07);
    // One corner of the park: the stall, and the bench where its roses and the letters end up.
    const post = put(0.5);
    if (!light) haze(g, post, y - 1, 60, 4, 0, `rgb(${lamp})`, 0.36);
    hedge(g, put(0.52), put(0.71), y - 1, 15, 5);
    at(g, put(0.315), y - 1, 0, 1.12, () => roseTree(g, 12.4, 9));
    at(g, post, y - 1, 0, 1.08, () => lampPost(g));
    at(g, put(0.405), y - 1, 0, 1.06, () => cart(g));
    at(g, put(0.575), y - 0.6, 0, 1.06, () => bench(g));
    at(g, put(POSTED), y - 1, 0, 1, () => letterBox(g));
    fallenPetals(g, put(0.26), put(0.74), y - 1.2, 1, 22, 6);
  };
  const small = (g: Pen, { x, w }: Room, y: number) => {
    farTrees(g, x, w, y - 1, 20, 3);
    path(g, x, w, y, 0.1);
    at(g, x + w * 0.3, y - 1, 0, 0.8, () => letterBox(g));
    at(g, x + w * 0.72, y - 1, 0, 0.8, () => roseTree(g, 11, 4));
    fallenPetals(g, x + w * 0.16, x + w * 0.9, y - 1.2, 1, 7, 6);
  };
  const besideTitle = ({ room }: Part): Drawing | null => {
    if (!room || room.w < NARROWEST) return null;
    const { x, w, floor } = room;
    const wide = w >= WIDE;
    const perch = wide ? { x: x + w * POSTED + 1, y: floor - 38.2, size: 0.86 } : { x: x + w * 0.3 + 1, y: floor - 31, size: 0.7 };
    return {
      area: stretchArea(room, TALLEST),
      movesIn: wide ? stretchArea(room, TALLEST) : { x: perch.x - 20, y: perch.y - 20, w: 40, h: 24 },
      still: (g) => (wide ? large : small)(g, room, floor - 0.5),
      move: (g, t) => {
        bird(g, perch.x, perch.y, perch.size, 1, BLUE, (t / LOOKS) * TAU);
        if (wide) beyond.moves(g, room, floor - 1.5, (t / FLOATS) * TAU);
      },
    };
  };

  // ── Where a page is not ──
  /** A sheet of writing paper folded into a plane, its nose to the right. */
  const plane = (g: Pen) => {
    fill(g, tone(light ? 0.3 : 0.5, light ? [150, 110, 116] : [120, 96, 104]), "M-9 1.6 L10 -3 L-4.4 5.6 Z");
    fill(g, cream, "M-13 -4 L10 -3 L-6 2.4 Z");
    fill(g, light ? "#f3e3dc" : tone(0.7, paper), "M-6 2.4 L10 -3 L-3.4 5.6 Z");
    line(g, tone(0.55, [160, 116, 116]), 0.5, "M-13 -4 L10 -3 L-6 2.4 Z M-6 2.4 L-3.4 5.6 L10 -3");
  };
  /** Letters nobody could deliver lie round the letter box, and one of them has been folded and flies off. */
  const undelivered = (part: Part): Drawing => {
    const { w, h, phone, area, ground, besideNumber, clip } = footOf(part, DEEP, HEADROOM);
    const s = phone ? 0.92 : 1.42;
    const lawn = (x: number) => ground + (phone ? 12 : 16) + Math.sin(x * 0.006 + 0.6) * (phone ? 2 : 5);
    const boxAt = phone ? w - 116 : Math.min(w - 300, besideNumber - 20);
    const stand = { x: boxAt, y: lawn(boxAt) + (phone ? 10 : 16) };
    const from = w * 0.42;
    const flight = (p: number) => ({ x: from + (w - from + 40) * p, y: area.y + 16 + (1 - smooth(p * 1.1)) * area.h * 0.36 + Math.sin(p * 9) * 5 });
    const lying: [number, number, number, number][] = [[-34, 6, -0.12, 1], [-22, 13, 0.16, 1.1], [-58, 12, 0.06, 0.95], [18, 14, -0.08, 1.05], [-88, 5, -0.2, 0.86], [-124, 14, 0.12, 0.95]];
    return {
      area,
      movesIn: { x: from, y: area.y, w: w - from, h: stand.y - 30 * s - area.y },
      still: (g) => {
        g.save();
        clip(g);
        farTrees(g, phone ? -30 : w * 0.16, w * 1.2, ground + (phone ? 14 : 20), phone ? 22 : 40, 11);
        const G = g.createLinearGradient(0, ground, 0, h);
        const grass: Rgb = light ? [214, 224, 206] : [58, 76, 66];
        G.addColorStop(0, `rgba(${grass},${light ? 0.95 : 0.9})`);
        G.addColorStop(1, `rgba(${light ? [196, 212, 190] : [38, 52, 48]},.95)`);
        g.fillStyle = G;
        g.beginPath();
        g.moveTo(0, h);
        for (let x = 0; x <= w + 6; x += 6) g.lineTo(x, lawn(x));
        g.lineTo(w, h);
        g.fill();
        // Blades of grass along its edge, and a path that ends at the letter box.
        const q = seeded(9);
        g.strokeStyle = tone(light ? 0.4 : 0.36, leaf);
        g.lineWidth = 0.7;
        g.beginPath();
        for (let x = 4; x < w; x += 5 + q() * 12) {
          const y = q() < 0.6 ? lawn(x) + 0.6 : lawn(x) + 6 + q() * (h - lawn(x) - 10);
          for (const lean of [-1.4, 0.4, 1.8]) {
            g.moveTo(x, y);
            g.lineTo(x + lean, y - 2.6 - q() * 1.8);
          }
        }
        g.stroke();
        const wide = phone ? 7 : 11;
        g.fillStyle = light ? "rgba(236,214,200,.95)" : "rgba(116,94,98,.75)";
        g.beginPath();
        g.moveTo(-4, h - wide * 0.6);
        g.bezierCurveTo(w * 0.24, h - wide * 2.6, stand.x - 170 * s, stand.y + 2, stand.x - 12 * s, stand.y - 2);
        g.lineTo(stand.x + 12 * s, stand.y + 2);
        g.bezierCurveTo(stand.x - 90 * s, stand.y + wide, w * 0.3, h - wide * 0.4, w * 0.12, h + 4);
        g.lineTo(-4, h + 4);
        g.fill();
        if (!phone) {
          hedge(g, w - 176, w + 12, lawn(w) + 6, 30, 21);
          at(g, stand.x + 76 * s, stand.y - 2, 0, s, () => roseTree(g, 13, 9));
        } else hedge(g, w - 46, w + 10, lawn(w) + 5, 20, 21);
        const post = stand.x + (phone ? 34 : 40) * s;
        if (!light) haze(g, post, stand.y + 1, 48 * s, 8 * s, 0, `rgb(${lamp})`, 0.36);
        at(g, post, stand.y - 1, 0, s * (phone ? 0.86 : 1), () => lampPost(g));
        g.fillStyle = light ? "rgba(90,70,80,.16)" : "rgba(8,4,10,.36)";
        g.beginPath();
        g.ellipse(stand.x, stand.y, 15 * s, 2.6 * s, 0, 0, TAU);
        g.fill();
        at(g, stand.x, stand.y, 0, s, () => letterBox(g));
        for (const [i, [x, y, turn, size]] of lying.entries()) if (!phone || i < 4) at(g, stand.x + x * s, Math.min(h - 5, stand.y + y * s), turn, size * s * 0.86, () => letter(g));
        fallenPetals(g, stand.x - 150 * s, stand.x + 60 * s, stand.y, h - stand.y - 6, phone ? 12 : 26, 8);
        g.restore();
      },
      move: (g, t) => {
        g.save();
        clip(g);
        const q = (t / LOOKS) * TAU;
        bird(g, stand.x + 1, stand.y - 37.6 * s, 0.9 * s, -1, RUST, q);
        if (!phone) bird(g, stand.x + 64 * s, stand.y, 0.86 * s, -1, BLUE, q + 1.7);
        const p = moving ? (t / FLIES) % 1 : 0.36;
        const [here, next] = [flight(p), flight(p + 0.01)];
        at(g, here.x, here.y, Math.atan2(next.y - here.y, next.x - here.x), s * 0.86, () => plane(g));
        g.restore();
      },
    };
  };

  return { beyond, besideTitle, undelivered, letter, letterBox, roseTree, cart, bench, hedge, farTrees, fallenPetals, lampPost };
}
