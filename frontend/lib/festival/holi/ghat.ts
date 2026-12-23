import { SCENE, backdrop } from "../backdrop";
import { branches, type Pt } from "../branches";
import { TAU, glow, haze, seeded, smooth, type Look, type Pen } from "../look";
import { phase } from "../moon";
import { at, fill, line } from "../pen";
import { holiInks, type Powder } from "./inks";
import { palash } from "./palash";
import { people as players } from "./people";
import { powder } from "./powder";

/** Where the houses stand, where the steps meet the water, and the ledge in front. */
const TERRACE = 126;
const WATER = 149;
const LEDGE = 172;
/** Left edge, width, height, floors, and what is on the roof. */
const HOUSES: [x: number, w: number, h: number, floors: number, top: "flat" | "dome" | "domes", back?: boolean][] = [
  [1046, 48, 62, 3, "flat", true],
  [1138, 54, 78, 4, "flat", true],
  [1246, 60, 84, 4, "flat", true],
  [1352, 60, 90, 4, "flat", true],
  [984, 42, 34, 2, "dome"],
  [1030, 58, 47, 2, "flat"],
  [1092, 44, 60, 3, "dome"],
  [1140, 70, 50, 2, "domes"],
  [1214, 48, 66, 3, "flat"],
  [1266, 76, 56, 3, "domes"],
  [1346, 50, 72, 3, "dome"],
  [1400, 60, 58, 3, "flat"],
];
/** Colour thrown at the town, one for each post a reader finishes: where, how far across, and which. */
const THROWN: [x: number, y: number, R: number, ink: Powder][] = [
  [1062, 104, 30, "rose"], [1176, 100, 32, "yellow"], [1304, 98, 34, "teal"], [1116, 92, 28, "violet"], [1240, 90, 30, "orange"],
  [1372, 84, 32, "rose"], [1006, 110, 24, "yellow"], [1150, 136, 34, "teal"], [1286, 136, 36, "rose"], [1206, 70, 26, "green"],
  [1420, 104, 32, "violet"], [1090, 122, 26, "orange"], [1330, 60, 26, "yellow"], [1060, 78, 24, "blue"], [1390, 134, 36, "teal"],
  [1262, 112, 26, "violet"], [1160, 60, 24, "rose"], [1030, 138, 30, "green"], [1346, 116, 26, "orange"], [1220, 140, 34, "yellow"],
  [1112, 60, 22, "teal"], [1280, 58, 24, "green"], [1400, 56, 26, "blue"], [1196, 118, 24, "rose"],
];
export const FIRE = { x: 1046, y: LEDGE + 3 };

/** The morning of Holi on a river bank: people throw colour, dance and drum, and the old white town across the steps takes on colour wall by wall. The night before, they stand round a bonfire. */
export function ghat(look: Look) {
  const { light, tone, ground, finished } = look;
  const { aside, stamp, fadeLeft, sky, cloud, stars, mist } = backdrop(look);
  const inks = holiInks(look);
  const { wall, stone, shade, water, lamp, brass } = inks;
  const { limb } = branches(look);
  const { plate, pot, puff, plume, drift, thrown, full } = powder(look);
  const { drummer, dancer, thrower, squirter, friends, watching, RELEASE, NOZZLE } = players(look);
  const { twig, spray, petal, wood } = palash(look);
  const face = (k: number) => tone((light ? 0.7 : 0.34) * k, wall);
  const edge = tone(light ? 0.44 : 0.5, light ? shade : wall);
  const dark = tone(light ? 0.62 : 0.1, light ? [98, 82, 92] : shade);
  const lit = "rgb(255,204,132)";

  /** An opening with a pointed, scalloped arch, its sill at y. */
  const arch = (g: Pen, x: number, y: number, w: number, h: number, isLit: boolean) => {
    const r = w / 2;
    const path = new Path2D(`M${x - r} ${y} V${y - h + r} q0 ${-r * 0.5} ${r * 0.42} ${-r * 0.62} q${r * 0.1} ${-r * 0.36} ${r * 0.58} ${-r * 0.66} q${r * 0.48} ${r * 0.3} ${r * 0.58} ${r * 0.66} q${r * 0.42} ${r * 0.12} ${r * 0.42} ${r * 0.62} V${y} Z`);
    g.fillStyle = isLit && !light ? lit : dark;
    if (light) g.globalAlpha = 0.74;
    g.fill(path);
    g.globalAlpha = 1;
    g.strokeStyle = edge;
    g.lineWidth = 0.5;
    g.stroke(path);
  };
  /** A small dome on four pillars, standing on a roof. */
  const kiosk = (g: Pen, x: number, y: number, s: number, k: number) => {
    g.save();
    g.translate(x, y);
    g.scale(s, s);
    for (const a of [-7, -2.4, 2.4, 7]) fill(g, face(1.05 * k), `M${a - 0.8} 0 V-10 h1.6 V0 Z`);
    line(g, edge, 0.4, "M-7.8 0 V-10 M7.8 0 V-10 M-6.2 -8.4 q1.9 -2.4 3.8 0 M-1.6 -8.4 q1.6 -2.4 3.2 0 M2.4 -8.4 q1.9 -2.4 3.8 0");
    fill(g, face(1.1 * k), "M-10.4 -10 H10.4 L9 -12.4 H-9 Z");
    fill(g, face(1.16 * k), "M-8 -12.4 C-9.6 -19 -4 -21.6 0 -25 C4 -21.6 9.6 -19 8 -12.4 Z");
    line(g, edge, 0.45, "M-10.4 -10 H10.4 L9 -12.4 H-9 Z M-8 -12.4 C-9.6 -19 -4 -21.6 0 -25 C4 -21.6 9.6 -19 8 -12.4 M-4 -12.4 C-5 -18 -2 -21.6 0 -25 M4 -12.4 C5 -18 2 -21.6 0 -25");
    line(g, tone(light ? 0.9 : 0.8, brass), 0.9, "M0 -25 v-4.6 M-.7 -27 h1.4");
    g.restore();
  };
  const house = (g: Pen, [x, w, h, floors, top, back]: (typeof HOUSES)[number], seed: number) => {
    const q = seeded(seed * 17 + 3);
    const k = back ? 0.66 : 1;
    const y = TERRACE - (back ? 2 : 0);
    const G = g.createLinearGradient(x, 0, x + w, 0);
    G.addColorStop(0, face(k * 1.08));
    G.addColorStop(0.72, face(k));
    G.addColorStop(0.73, face(k * (light ? 1.24 : 0.82)));
    G.addColorStop(1, face(k * (light ? 1.3 : 0.76)));
    g.fillStyle = G;
    g.fillRect(x, y - h, w, h);
    g.globalAlpha = back ? 0.6 : 1;
    // The parapet: a row of small pointed merlons.
    g.fillStyle = face(k * 1.08);
    g.beginPath();
    const n = Math.round(w / 4.4);
    for (let i = 0; i < n; i++) {
      const a = x + ((i + 0.5) * w) / n;
      g.moveTo(a - 1.7, y - h);
      g.lineTo(a - 1.7, y - h - 2.4);
      g.quadraticCurveTo(a - 1.4, y - h - 4, a, y - h - 4.8);
      g.quadraticCurveTo(a + 1.4, y - h - 4, a + 1.7, y - h - 2.4);
      g.lineTo(a + 1.7, y - h);
    }
    g.fill();
    g.strokeStyle = edge;
    g.lineWidth = 0.4;
    g.stroke();
    const tall = (h - 6) / floors;
    line(g, edge, 0.6, `M${x} ${y - h} H${x + w} M${x} ${y - h + 2.2} H${x + w} M${x + 0.2} ${y} V${y - h} M${x + w - 0.2} ${y} V${y - h} M${x + w * 0.725} ${y} V${y - h}`);
    for (let f = 1; f < floors; f++) line(g, edge, 0.5, `M${x} ${y - f * tall} H${x + w} M${x} ${y - f * tall + 1.4} H${x + w}`);
    const across = Math.max(3, Math.round(w / 12.5));
    for (let f = 0; f < floors; f++) {
      const sill = y - f * tall - 4;
      if (f === floors - 1 && !back && w > 46 && seed % 2) continue;
      for (let i = 0; i < across; i++) {
        const a = x + ((i + 0.5) * w) / across;
        if (!f && i === Math.floor(across / 2)) arch(g, a, y, 8.4, 14, true);
        else arch(g, a, sill, 5.4, Math.min(11, tall - 5), q() < 0.62);
      }
    }
    // A balcony under a bowed roof hangs out over the street.
    if (!back && w > 46 && seed % 2) {
      const a = x + w * 0.36;
      const b = y - (floors - 1) * tall - 1;
      fill(g, face(1.2), `M${a - 13} ${b} h26 l-3 3.6 h-20 z M${a - 12} ${b - 4.6} h24 v4.6 h-24 z`);
      let bars = "";
      for (let i = 0; i <= 8; i++) bars += `M${a - 12 + i * 3} ${b - 4.6} v4.6 `;
      for (const c of [-8, 0, 8]) arch(g, a + c, b - 4.6, 6, Math.min(9.4, tall - 7), true);
      line(g, edge, 0.45, `${bars}M${a - 13} ${b} h26 l-3 3.6 h-20 z M${a - 12} ${b - 4.6} h24 M${a - 12} ${b - 4.6} v-8 M${a + 12} ${b - 4.6} v-8 M${a - 4} ${b - 4.6} v-8 M${a + 4} ${b - 4.6} v-8`);
      const r = b - Math.min(13.4, tall - 3);
      fill(g, face(1.3), `M${a - 16} ${r + 1.4} Q${a} ${r - 7.4} ${a + 16} ${r + 1.4} L${a + 13} ${r + 1.8} Q${a} ${r - 2.4} ${a - 13} ${r + 1.8} Z`);
      line(g, edge, 0.5, `M${a - 16} ${r + 1.4} Q${a} ${r - 7.4} ${a + 16} ${r + 1.4} L${a + 13} ${r + 1.8} Q${a} ${r - 2.4} ${a - 13} ${r + 1.8} Z`);
    }
    g.globalAlpha = 1;
    if (top === "dome") kiosk(g, x + w * 0.4, y - h - 1, 0.86, 1);
    if (top === "domes") for (const [u, s] of [[0.14, 0.62], [0.5, 0.9], [0.86, 0.62]]) kiosk(g, x + w * u, y - h - 1, s, 1);
  };
  /** Broad steps down to the river, with two small platforms built out over them. */
  const steps = (g: Pen) => {
    const count = 7;
    for (let i = 0; i < count; i++) {
      const y = TERRACE + ((WATER - TERRACE) * i) / count;
      const x = 1004 - i * 5.4;
      g.fillStyle = tone(light ? 0.4 - i * 0.012 : 0.27 - i * 0.012, stone);
      g.fillRect(x, y, 480, (WATER - TERRACE) / count + 0.4);
      g.fillStyle = tone(light ? 0.66 : 0.14, stone);
      g.fillRect(x, y + (WATER - TERRACE) / count - 0.8, 480, 0.8);
    }
    for (const [x, w, y] of [[1118, 34, 140], [1322, 40, 141]]) {
      g.fillStyle = tone(light ? 0.5 : 0.33, stone);
      g.fillRect(x, y, w, WATER - y + 2);
      g.fillStyle = tone(light ? 0.32 : 0.42, stone);
      g.beginPath();
      g.ellipse(x + w / 2, y, w / 2 + 1.5, 2.6, 0, 0, TAU);
      g.fill();
      line(g, edge, 0.4, `M${x} ${y} V${WATER} M${x + w} ${y} V${WATER} M${x} ${y + 4} H${x + w}`);
    }
  };
  const town = (g: Pen) => {
    HOUSES.forEach((each, i) => house(g, each, i));
    steps(g);
    for (const [i, [x, y, R, ink]] of THROWN.slice(0, finished).entries()) thrown(g, x, y, R, ink, i + 1, light ? 1 : 0.9);
  };

  /** The bank on this side, where everybody is, with the colours laid out on it. */
  const ledge = (g: Pen) => {
    stamp(
      g,
      aside((p) => {
        p.fillStyle = tone(light ? 0.36 : 0.24, stone);
        p.fillRect(880, LEDGE, 580, 6);
        const G = p.createLinearGradient(0, LEDGE + 6, 0, LEDGE + 60);
        G.addColorStop(0, tone(light ? 0.54 : 0.17, stone));
        G.addColorStop(1, ground);
        p.fillStyle = G;
        p.fillRect(880, LEDGE + 6, 580, 60);
        let joints = "";
        for (let x = 916; x < 1450; x += 38) joints += `M${x} ${LEDGE + 6} v40 `;
        line(p, tone(light ? 0.62 : 0.3, stone), 0.5, `${joints}M880 ${LEDGE + 6} H1450`);
        fadeLeft(p, 890, 1010);
      }),
    );
    plate(g, 1160, LEDGE + 4, 58, ["rose", "yellow", "teal", "orange", "violet"]);
    at(g, 1328, LEDGE + 4, 0, 0.8, () => pot(g, "rose", 2));
    at(g, 1350, LEDGE + 5, 0, 0.6, () => pot(g, "teal", 5));
    plate(g, 1430, LEDGE + 4, 40, ["yellow", "rose", "green"]);
    for (const [x0, x1, h, seed, n] of light ? [[960, 1096, 2.4, 8, 4], [1100, 1290, 2.6, 4, 6], [1296, 1440, 2.4, 9, 5]] : [[1140, 1200, 1.6, 4, 3], [1290, 1440, 1.8, 9, 4]]) drift(g, x0, x1, LEDGE + 3, h, seed, n);
  };

  const far = (g: Pen) => {
    if (light) {
      stamp(g, sky([188, 210, 230], 0.5));
      cloud(g, 950, 40, 40, 0.75);
      cloud(g, 1080, 20, 50, 0.8);
    } else {
      stars(g, 50);
      glow(g, 938, 40, 60, [248, 232, 206], 0.24);
      phase(g, 938, 40, 13, 1, tone(0.86, [250, 238, 214]), ground);
      g.fillStyle = tone(0.79, [232, 220, 200]);
      for (const [x, y, r] of [[934, 36, 2.6], [941, 43, 3.4], [943, 34, 1.6], [933, 45, 1.5]]) {
        g.beginPath();
        g.arc(x, y, r, 0, TAU);
        g.fill();
      }
    }
    stamp(
      g,
      aside((p) => {
        // The other bank: sand, low trees, and one small dome.
        const q = seeded(12);
        p.fillStyle = tone(light ? 0.24 : 0.16, shade);
        p.beginPath();
        p.moveTo(760, WATER - 14);
        for (let x = 760; x < 1060; x += 14) p.quadraticCurveTo(x + 7, WATER - 22 - q() * 12, x + 14, WATER - 17 - q() * 5);
        p.lineTo(1060, WATER - 14);
        p.fill();
        p.fillStyle = tone(light ? 0.2 : 0.14, stone);
        p.fillRect(760, WATER - 15, 300, 4);
        kiosk(p, 900, WATER - 17, 0.8, 0.6);
        mist(p, WATER - 14, 12, light ? 0.6 : 0.5);
        fadeLeft(p, 770, 930);
      }),
    );
    const colours = aside(town);
    stamp(
      g,
      aside((p) => {
        const G = p.createLinearGradient(0, WATER - 12, 0, 240);
        G.addColorStop(0, tone(light ? 0.4 : 0.24, water));
        G.addColorStop(0.4, tone(light ? 0.24 : 0.14, water));
        G.addColorStop(1, ground);
        p.fillStyle = G;
        p.fillRect(760, WATER - 12, SCENE.sheet, 110);
        p.save();
        p.beginPath();
        p.rect(700, WATER, 740, 60);
        p.clip();
        p.globalAlpha = light ? 0.3 : 0.4;
        p.translate(0, WATER * 2);
        p.scale(1, -1);
        stamp(p, colours);
        p.restore();
        const q = seeded(44);
        for (let i = 0; i < 190; i++) {
          const y = WATER - 9 + q() ** 1.3 * 70;
          const long = 8 + q() * 40;
          const x = y < WATER ? 780 + q() * 190 : 790 + q() * 650;
          p.globalAlpha = 0.3 + q() * 0.4;
          p.strokeStyle = q() < 0.5 ? (light ? "#fff" : tone(0.38, [180, 200, 236])) : tone(light ? 0.42 : 0.1, water);
          p.lineWidth = 0.5 + q() * 0.5;
          p.beginPath();
          p.moveTo(x, y);
          p.lineTo(x + long, y);
          p.stroke();
        }
        p.globalAlpha = 1;
        fadeLeft(p, 790, 950);
      }),
    );
    if (!light) haze(g, 1240, 104, 190, 44, 0, `rgb(${lamp})`, 0.1);
    stamp(g, colours);
    ledge(g);
  };

  const CLOTHS = light ? ["#fffdf8", "#f6f2ea"] : [tone(0.82, [232, 230, 240]), tone(0.72, [232, 230, 240])];
  const hair = light ? "rgb(52,40,40)" : tone(0.2, [130, 112, 112]);
  const skin = tone(light ? 0.86 : 0.6, inks.skin);
  /** Someone in white with colour on them, 15 high with their feet at 0. `throws` lifts an arm. */
  const person = (g: Pen, look: "sari" | "kurta", stains: Powder[], throws: number, i: number) => {
    const cloth = CLOTHS[i % 2];
    line(g, skin, 0.9, `M-1 0 v-2.6 M1 0 v-2.6 M-1.6 -10 L-3.4 -7.2 M1.6 -10 L${3 + throws * 1.4} ${-8.4 - throws * 4.6}`);
    const body = new Path2D(look === "sari" ? "M-2.8 -1 L-1.6 -7 Q-2.2 -10.6 0 -10.9 Q2.2 -10.6 1.6 -7 L2.9 -1 Q0 -.2 -2.8 -1 Z" : "M-2.1 -4 L-1.9 -10 Q0 -11.4 1.9 -10 L2.2 -4 Z M-1.7 -4 V-.8 H-.3 L0 -4 L.3 -.8 H1.7 V-4 Z");
    g.fillStyle = cloth;
    g.fill(body);
    g.strokeStyle = edge;
    g.lineWidth = 0.35;
    g.stroke(body);
    g.save();
    g.clip(body);
    stains.forEach((ink, k) => haze(g, k % 2 ? 1.2 : -1, -3 - k * 3, 2, 1.7, 0, full[ink], 0.9));
    g.restore();
    g.fillStyle = skin;
    g.beginPath();
    g.arc(0, -12.6, 1.5, 0, TAU);
    g.fill();
    g.fillStyle = hair;
    g.beginPath();
    g.arc(0, -13, 1.6, Math.PI * 0.95, TAU * 1.02);
    if (look === "sari") g.arc(-1.7, -12.2, 0.8, 0, TAU);
    g.fill();
  };
  const PEOPLE: [x: number, y: number, look: "sari" | "kurta", faces: number, stains: Powder[], ink: Powder][] = [
    [1072, 139, "kurta", 1, ["teal", "rose"], "yellow"],
    [1098, 141, "sari", -1, ["rose", "yellow"], "rose"],
    [1130, 139.6, "kurta", 1, ["orange"], "teal"],
    [1186, 143, "sari", 1, ["violet", "teal"], "violet"],
    [1212, 144, "kurta", -1, ["yellow", "rose"], "orange"],
    [1262, 140, "sari", -1, ["green"], "rose"],
    [1344, 140.4, "kurta", -1, ["rose", "blue"], "teal"],
    [1370, 141, "sari", 1, ["yellow"], "yellow"],
  ];
  /** The evening before, they stand round the fire. */
  const AROUND: [x: number, y: number, look: "sari" | "kurta", faces: number][] = [
    [1112, 143, "kurta", -1], [1128, 139.6, "sari", -1], [1232, 144, "kurta", -1], [1246, 144, "sari", -1], [1342, 140.4, "kurta", -1],
  ];
  const people = (g: Pen, t: number, moving: boolean) => {
    const put = (x: number, y: number, faces: number, draw: () => void) => {
      g.save();
      g.translate(x, y);
      g.scale(faces, 1);
      draw();
      g.restore();
    };
    if (!light) return AROUND.forEach(([x, y, kind, faces], i) => put(x, y, faces, () => person(g, kind, [], 0, i)));
    PEOPLE.forEach(([x, y, kind, faces, stains, ink], i) => {
      // Each throws a handful once in twelve seconds, never two together.
      const u = moving ? ((t / 12 + i * 0.37) % 1) * 5 : 9;
      const throws = u < 1 ? Math.sin(Math.min(1, u * 1.2) * Math.PI) : 0;
      put(x, y, faces, () => person(g, kind, stains, throws, i));
      if (u > 0.3 && u < 3) {
        const p = (u - 0.3) / 2.7;
        puff(g, x + faces * (5 + p * 12), y - 17 - Math.sin(p * 2.4) * 7 + p * 5, 5 + p * 11, ink, Math.min(1, p * 8) * (1 - p) * 1.2, i + 1);
      }
    });
  };

  /** Logs stood together and burning, and what they light. */
  const bonfire = (g: Pen, t: number, moving: boolean) => {
    const [x, y] = [0, 0];
    const q = (t / 1.5) * TAU;
    glow(g, x, y - 14, 92, [255, 150, 70], 0.3 + Math.sin(q) * 0.02);
    haze(g, x, y + 1, 40, 5, 0, "rgb(255,170,90)", 0.4);
    line(g, tone(0.46, [170, 110, 80]), 2.2, `M${x - 11} ${y} L${x + 2} ${y - 13} M${x + 11} ${y} L${x - 2} ${y - 13} M${x - 5} ${y + 1} L${x + 1} ${y - 14} M${x + 6} ${y + 1} L${x} ${y - 14}`);
    const e = seeded(3);
    for (const [reach, ink] of [[1, "rgb(232,92,44)"], [0.72, "rgb(250,150,62)"], [0.44, "rgb(255,214,130)"]] as const) {
      g.fillStyle = ink;
      g.beginPath();
      for (let i = 0; i < 7; i++) {
        const u = (i - 3) / 3;
        const h = 30 * reach * (1 - Math.abs(u) * 0.62) * (0.84 + 0.16 * Math.sin(q + i * 1.9 + e() * 2));
        const a = x + u * 10 * reach;
        const w = 4.4 * reach;
        const sway = Math.sin(q * 0.5 + i) * 2.4;
        g.moveTo(a - w, y - 3);
        g.bezierCurveTo(a - w * 1.2, y - h * 0.5, a + sway - w * 0.4, y - h * 0.6, a + sway, y - h);
        g.bezierCurveTo(a + sway + w * 0.3, y - h * 0.6, a + w * 1.3, y - h * 0.5, a + w, y - 3);
      }
      g.fill();
    }
    if (!moving) return;
    for (let i = 0; i < 16; i++) {
      const p = (e() + t / 6) % 1;
      const X = x + (e() - 0.5) * 16 + Math.sin(p * 7 + i) * 5 + p * 12;
      g.globalAlpha = Math.sin(p * Math.PI) * 0.9;
      g.fillStyle = i % 3 ? "rgb(255,176,92)" : "rgb(255,224,160)";
      g.beginPath();
      g.arc(X, y - 22 - p * 50, 0.3 + e() * 0.36, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  };

  /** A palash bough in flower across the corner, nearest of all. */
  const front = (g: Pen) => {
    const r = seeded(4);
    const main: Pt[] = [[1478, 66], [1430, 44], [1398, 46], [1360, 22], [1312, 26], [1276, 8], [1236, 12]];
    limb(g, main, 11, 1.2, wood, r);
    const shoots: [Pt[], number][] = [
      [[[1398, 46], [1388, 62], [1368, 66]], 2.4],
      [[[1360, 22], [1358, 4], [1346, -8]], 1.8],
      [[[1312, 26], [1302, 40], [1286, 42]], 2.2],
      [[[1430, 44], [1420, 24], [1408, 14]], 2],
      [[[1276, 8], [1262, 22], [1248, 26]], 1.8],
    ];
    for (const [points, w] of shoots) limb(g, points, w, 0.7, wood, r);
    for (const [x, y, a, l, seed, size] of [
      [1368, 66, 2.7, 22, 3, 8.4], [1386, 60, 1.6, 17, 5, 7.6], [1286, 42, 2.8, 20, 7, 7.8], [1302, 38, 1.7, 15, 9, 7], [1408, 14, 3.6, 18, 11, 7.6], [1418, 26, 2.2, 15, 12, 7],
      [1248, 26, 2.7, 17, 13, 7], [1236, 12, 3.1, 19, 15, 7.4], [1346, 2, 2.4, 18, 17, 7.4], [1334, 25, 1.5, 15, 19, 7], [1262, 14, 4, 13, 21, 6.4], [1436, 48, 1.5, 17, 23, 7.6], [1316, 20, 4.4, 14, 25, 6.6],
    ]) spray(g, x, y, a, l, seed, size);
    twig(g, 1470, 92, 3.3, 54, 6, { size: 6.8, w: 2.2 });
  };

  /** Handfuls in the air by day: from where, to where, how big, which colour, and when in the round each is thrown. The first is the thrower's own. */
  const SIZE = 1.22;
  const THROWER = { x: 1006, y: LEDGE + 4 };
  const CHILD = { x: 1068, y: LEDGE + 4, size: 1.1 };
  const HANDFULS: [from: Pt, to: Pt, R: number, ink: Powder, when: number][] = [
    [[THROWER.x + RELEASE[0] * SIZE, THROWER.y + RELEASE[1] * SIZE], [926, 62], 42, "rose", 0],
    [[1176, 158], [1150, 62], 34, "yellow", 0.36],
    [[1306, 150], [1270, 54], 34, "teal", 0.68],
    [[1398, 146], [1352, 86], 28, "violet", 0.2],
    [[1030, 150], [1010, 84], 32, "orange", 0.54],
  ];
  const ROUND = 24;
  /** Those who play in front, on this side of the river. */
  const nearest = (g: Pen, t: number, moving: boolean) => {
    const floor = LEDGE + 4;
    const beat = moving ? Math.sin((t / 1.5) * TAU) : 0.7;
    const turn = Math.sin((t / 6) * TAU);
    if (!light) {
      at(g, FIRE.x, FIRE.y, 0, 1.7, () => bonfire(g, t, moving));
      for (const [x, who] of [[1118, () => watching(g, "violet", "teal")], [1222, () => dancer(g, turn)], [1282, () => drummer(g, beat, turn)], [1388, () => watching(g, "green", "orange")]] as const) at(g, x, floor, 0, SIZE, who);
      return;
    }
    const since = (when: number) => (t / ROUND + 1 - when) % 1;
    if (moving) for (const [i, [from, [x, y], R, ink, when]] of HANDFULS.entries()) plume(g, from, x, y, R, ink, (since(when) - 0.02) / 0.62, i + 1);
    if (moving) spurt(g, t);
    at(g, CHILD.x, CHILD.y, 0, CHILD.size, () => squirter(g));
    // The arm swings up as the handful leaves it, and comes down slowly.
    const u = since(0);
    at(g, THROWER.x, THROWER.y, 0, SIZE, () => thrower(g, !moving ? 1 : u > 0.94 ? smooth((u - 0.94) / 0.08) : 1 - smooth((u - 0.2) / 0.2)));
    for (const [x, who] of [[1222, () => dancer(g, turn)], [1284, () => drummer(g, beat, turn)], [1388, () => friends(g)]] as const) at(g, x, floor, 0, SIZE, who);
  };
  /** Coloured water from the child's syringe: it leaves in one bow and falls apart into drops. */
  const spurt = (g: Pen, t: number) => {
    const u = ((t / 12 + 0.4) % 1) * 12;
    if (u > 3.4) return;
    const [x0, y0] = [CHILD.x + NOZZLE[0] * CHILD.size, CHILD.y + NOZZLE[1] * CHILD.size];
    const q = seeded(21);
    g.fillStyle = full.teal;
    for (let i = 0; i < 90; i++) {
      const age = u - (i / 90) * 2;
      if (age < 0 || age > 1.3) continue;
      const v = 0.94 + q() * 0.12;
      const [x, y] = [x0 + age * 44 * v, y0 - age * 42 * v + age * age * 46];
      g.globalAlpha = 0.9 * (1 - smooth((age - 0.8) / 0.5));
      g.beginPath();
      g.arc(x + (q() - 0.5) * age * 5, y + (q() - 0.5) * age * 5, 0.9 - age * 0.3 + q() * 0.4, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  };

  /** A green parakeet with a red beak, 22 long, flying left. `beat` is where its wings are, in turns. */
  const parakeet = (g: Pen, x: number, y: number, s: number, beat: number) => {
    const green = tone(light ? 0.86 : 0.6, [92, 176, 72]);
    const under = tone(light ? 0.94 : 0.46, [58, 140, 74]);
    const up = Math.sin(beat * TAU);
    g.save();
    g.translate(x, y);
    g.scale(s, s);
    fill(g, under, `M1 -1 L6 ${-1 - up * 9} Q8 ${-up * 8} 7 0 Z`);
    fill(g, green, "M-8 -1 C-7.4 -3.6 -4.4 -3.6 -2 -2.4 C2 -2.2 6 -1 9 .2 L19 1.8 L8 2.2 C2 3 -5 2.6 -8 -1 Z");
    line(g, tone(light ? 0.9 : 0.7, [84, 160, 190]), 0.7, "M9 1 L18.6 1.8");
    fill(g, green, `M-2 -1.6 L3 ${-2 - up * 11} Q6.4 ${-1 - up * 8} 5 .4 Z`);
    fill(g, tone(0.92, [216, 62, 52]), "M-7.8 -1.8 Q-10.6 -1.6 -9.8 .8 Q-8.8 0 -7.6 -.2 Z");
    line(g, tone(0.8, [200, 70, 90]), 0.7, "M-5 -3 Q-4 -.8 -5.2 1");
    g.fillStyle = hair;
    g.beginPath();
    g.arc(-6.6, -1.7, 0.45, 0, TAU);
    g.fill();
    g.restore();
  };
  const near = (g: Pen, t: number, moving: boolean) => {
    const q = (t / 6) * TAU;
    people(g, t, moving);
    const e = seeded(4);
    for (let i = 0; i < 34; i++) {
      const x = 860 + e() * 570;
      const y = WATER + 3 + e() * 17;
      const a = 0.5 + 0.5 * Math.sin(q * 2 + i * 2.1);
      g.globalAlpha = a * (light ? 0.85 : 0.5) * smooth((x - 840) / 90);
      g.strokeStyle = light ? "#fff" : x < 1060 ? "rgb(255,164,92)" : i % 2 ? "rgb(255,196,128)" : tone(0.6, [190, 206, 236]);
      g.lineWidth = 0.6;
      g.beginPath();
      g.moveTo(x - 3 - a * 4, y);
      g.lineTo(x + 3 + a * 4, y);
      g.stroke();
    }
    g.globalAlpha = 1;
    nearest(g, t, moving);
    if (light && moving)
      for (const [i, y] of [34, 48, 41].entries()) {
        const u = (t / 24 + 0.1 - i * 0.03) % 1;
        const x = 1460 - u * 700;
        g.globalAlpha = smooth((x - 800) / 110);
        parakeet(g, x, y + Math.sin(u * 14 + i) * 4, 0.72, t * 2.5 + i * 0.3);
      }
    if (light && !moving) for (const [x, y] of [[1052, 40], [1080, 52]]) parakeet(g, x, y, 0.72, 0.1);
    g.globalAlpha = 1;
    if (!moving) return;
    const p = seeded(15);
    for (let i = 0; i < 6; i++) {
      const a = (p() + t / 12) % 1;
      const X = 1420 - p() * 190 - a * (90 + p() * 120);
      const Y = 40 + p() * 40 + a * 110 + Math.sin(a * 11 + i) * 6;
      g.globalAlpha = Math.min(1, Math.sin(a * Math.PI) * 2.4);
      petal(g, X, Y, a * 9 + i, 6, Math.cos(a * 18 + i));
    }
    g.globalAlpha = 1;
  };
  return { far, front, near, parakeet, kiosk, arch, face, edge, person };
}
