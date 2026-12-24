import type { Drawing, Part } from "../costume";
import { TAU, glow, haze, seeded, type Look, type Pen, type Rgb } from "../look";
import { footOf, spread, stretchArea, thinningOut, wholeStretch } from "../onTools";
import { at, dayOrNight, fill, line } from "../pen";
import { thinSmoke } from "../smoke";
import type { standing } from "./hilltop";
import { nightInks } from "./inks";
import { FIGURES, type stars } from "./stars";

/** Narrower than this nothing fits beside the title, and under `WIDE` only a telescope and some pines do. */
const NARROWEST = 60;
const WIDE = 300;
const TALLEST = 100;
const DEEP = { phone: 40, wide: 58 };
const HEADROOM = { phone: 60, empty: 92, lost: 132 };
/** The sky over the rest of the page's row: how far left of the camp's own stretch each figure stands, how high, and its size. */
const OVERHEAD = [
  { off: 176, up: 80, size: 0.84, of: FIGURES.hunter },
  { off: 254, up: 58, size: 0.8, of: FIGURES.lyre },
  { off: 474, up: 93, size: 0.92, of: FIGURES.swan },
  { off: 588, up: 60, size: 0.66, of: FIGURES.crown },
  { off: 850, up: 88, size: 1, of: FIGURES.dolphin },
];
/** The shooting stars over it in one round: when each comes and how long it takes, in seconds, how far left of the camp's own stretch it starts, how high, and how far it goes. */
const SHOOTING = [
  { starts: 2.2, lasts: 1.4, off: -400, up: 92, far: 90 },
  { starts: 8.4, lasts: 1.2, off: 300, up: 90, far: 120 },
];
/** Seconds one round of the smoke takes, and seconds the telescope on a phone takes to look up and down again. */
const SMOKE = 12;
const SWEEPS = 12;
/** A figure that is on no chart: the stars of a question mark, the last of them apart from the rest. */
const UNKNOWN = {
  stars: [
    [0, 10, 1.7],
    [6, 0, 1.9],
    [19, -4, 1.6],
    [30, 3, 2],
    [31, 16, 1.6],
    [20, 26, 1.8],
    [17, 39, 1.7],
    [17, 54, 2.3],
  ],
  lines: [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 4],
    [4, 5],
    [5, 6],
  ],
};

/** Somebody's camp on a dark hill, on a night with shooting stars: beside the Articles page's title, and where a page is not. */
export function camp(look: Look, moving: boolean, sky: ReturnType<typeof stars>, hill: ReturnType<typeof standing>) {
  const { light, tone } = look;
  const { spark, figure, meteor } = sky;
  const { pines, observatory } = hill;
  const smoke = thinSmoke(look);
  const { blue, gold, lamp, coat } = nightInks(look);
  const pick = dayOrNight(look);
  const turf: Rgb = light ? [196, 206, 222] : [38, 48, 74];
  const [canvas, canvasDark, seam] = [pick("#d8b57c", "#c8935a"), pick("#bd955c", "#8d623e"), pick("#8a6a3c", "#5f432c")];
  const [brass, brassDark, brassLight] = [pick("#c39a50", "#d2a962"), pick("#8e6b30", "#8c6a38"), pick("#e6c98a", "#f2d79c")];
  const [tube, tubeDark, tubeLight] = [pick("#4d6296", "#6e86c0"), pick("#35466f", "#465a8c"), pick("#8294c0", "#a7bbea")];
  const [wood, woodDark] = [pick("#93715a", "#8f7564"), pick("#6b5040", "#5e4b42")];

  /** A tent 66 wide and 42 high, its flap tied back. After dark there is a lamp inside. */
  const tent = (g: Pen) => {
    if (!light) glow(g, -6, -14, 46, lamp, 0.2);
    line(g, seam, 0.6, "M-30 -1 L-39 1 M20 -42.4 L41 1");
    fill(g, canvasDark, "M-8 -40 L20 -40 L36 0 H10 z");
    fill(g, canvas, "M-8 -40 L-31 0 H14 z");
    if (!light) {
      const G = g.createRadialGradient(-7, -8, 2, -7, -8, 34);
      G.addColorStop(0, "rgba(255,226,160,.85)");
      G.addColorStop(1, "rgba(255,190,110,0)");
      g.fillStyle = G;
      g.fill(new Path2D("M-8 -40 L-31 0 H14 z"));
    }
    fill(g, pick("#5d4a34", "#ffe0a0"), "M-8 -32 L-17 0 H2 z");
    if (!light) fill(g, "#c98a4c", "M-15.6 -5 q4 -3 8.4 -1 q4.6 -1.6 7.4 1.4 L2 0 H-17 z");
    // The flap is rolled to one side and tied.
    fill(g, canvasDark, "M-8 -33 L2.6 0 H7.4 Q3 -14 -8 -33 z");
    line(g, seam, 0.8, "M.4 -10 l5.4 -1.6");
    line(g, seam, 0.6, "M-8 -40 L-31 0 M-8 -40 L14 0 M-8 -40 H20 L36 0 M-4 -30 H24 M3 -15 H30 M-19.4 -20 L-13.6 -20");
    line(g, woodDark, 1.3, "M-8 -40 V-43.6 M20 -40 V-43");
    line(g, woodDark, 1, "M-39 -1.6 V1.4 M41 -1.6 V1.4");
  };
  /** A brass and blue telescope on its tripod, 58 high, looking up to the left. `tilt` is how steeply. */
  const telescope = (g: Pen, tilt = 0.62) => {
    line(g, woodDark, 2.6, "M1.6 -28 L15 0 M-1.6 -28 L-14 0");
    line(g, wood, 1.4, "M1.6 -28 L15 0 M-1.6 -28 L-14 0");
    line(g, wood, 2, "M0 -28 L1.4 -1.4");
    line(g, brassDark, 0.8, "M-8 -13 L.8 -12 L8.6 -13");
    fill(g, brassDark, "M-3.6 -31 h7.2 l-1.2 4.6 h-4.8 z");
    at(g, 0, -33.6, tilt, 1, () => {
      fill(g, tube, "M-26 -5 H12 V5 H-26 z");
      fill(g, tubeLight, "M-26 -5 H12 V-2.6 H-26 z");
      fill(g, tubeDark, "M-26 2.4 H12 V5 H-26 z");
      fill(g, tube, "M-34 -6.4 H-25 V6.4 H-34 z");
      fill(g, tubeDark, "M-34 3 H-25 V6.4 H-34 z");
      fill(g, brass, "M-35.4 -7 h2.4 v14 h-2.4 z M-26 -6 h2 v12 h-2 z M10.6 -5.6 h2.4 v11.2 h-2.4 z");
      fill(g, brass, "M13 -3.2 h7 v6.4 h-7 z M20 -2 h5.4 v4 h-5.4 z");
      fill(g, brassLight, "M13 -3.2 h7 v1.7 h-7 z M20 -2 h5.4 v1.2 h-5.4 z");
      fill(g, brassDark, "M25 -2.8 h2 v5.6 h-2 z");
      // The finder, a small telescope on its back.
      fill(g, brassDark, "M-9 -9.6 h1.4 v4.8 h-1.4 z M2 -9.6 h1.4 v4.8 h-1.4 z");
      fill(g, brass, "M-13 -11.4 H7 v3.2 H-13 z");
      fill(g, brassLight, "M-13 -11.4 H7 v1.1 H-13 z");
      if (light) line(g, "rgba(20,30,60,.5)", 0.4, "M-34 -6.4 H-25 V-5 H12 V5 H-25 V6.4 H-34 z");
    });
    fill(g, brass, "M-2.6 -33.6 a2.6 2.6 0 1 0 5.2 0 a2.6 2.6 0 1 0 -5.2 0");
  };
  /** The brass circles that show how the sky turns, 50 high, on a wooden foot. */
  const armillary = (g: Pen) => {
    fill(g, woodDark, "M-11 0 q0 -3.4 3 -3.6 h16 q3 .2 3 3.6 z");
    fill(g, wood, "M-8 -3.4 h16 l-2.4 -2 h-11.2 z M-1.8 -5.4 h3.6 l-.8 -6 h-2 z");
    line(g, brassDark, 1.6, "M-15.4 -29 A15.4 15.4 0 0 0 15.4 -29");
    at(g, 0, -29, -0.4, 1, () => {
      line(g, brassDark, 1.8, "M-15 0 a15 15 0 1 0 30 0 a15 15 0 1 0 -30 0");
      line(g, brass, 1, "M-15 0 a15 15 0 1 0 30 0 a15 15 0 1 0 -30 0");
      line(g, brassDark, 0.8, "M0 -18.4 V18.4");
      line(g, brass, 1.4, "M-15 0 Q0 7.6 15 0");
      line(g, brassDark, 0.8, "M-15 0 Q0 -7.6 15 0");
      line(g, brass, 1, "M-13.6 -6.4 Q0 .6 13.6 -6.4 M-13.6 6.4 Q0 13.4 13.6 6.4");
      line(g, brassLight, 1.1, "M-12 9 Q-8 -10 12 -9 M0 -15 C8 -10 8 10 0 15");
      fill(g, brass, "M-1.4 -18.6 a1.4 1.4 0 1 0 2.8 0 a1.4 1.4 0 1 0 -2.8 0");
    });
    fill(g, pick("#5d7cba", "#8fb0ee"), "M-3.6 -29 a3.6 3.6 0 1 0 7.2 0 a3.6 3.6 0 1 0 -7.2 0");
    fill(g, pick("rgba(255,255,255,.5)", "rgba(255,255,255,.4)"), "M-2.4 -30.4 a1.5 1.1 0 1 0 3 0 a1.5 1.1 0 1 0 -3 0");
  };
  /** A folding chair with a blanket over it, turned to the left. */
  const chair = (g: Pen) => {
    line(g, woodDark, 1.5, "M-10 0 L7 -13 M9 0 L-8 -11 M7 -13 L14 -27");
    fill(g, tone(light ? 0.8 : 0.7, blue), "M-9.6 -12.4 Q-1 -8.4 6.6 -13.6 L13.4 -28 L15.4 -27 L9 -11.6 Q-1 -5.4 -10.4 -10.4 z");
    fill(g, tone(light ? 0.86 : 0.76, coat), "M8.4 -18.6 L13.2 -28.6 L16.6 -27 L13.6 -15.4 z");
    line(g, pick("rgba(255,255,255,.7)", "rgba(255,230,210,.5)"), 0.6, "M9.6 -20.6 l5 1.8 M10.8 -23.4 l5 1.8");
  };
  /** Logs in a ring of stones. The fire on them is `flame`. */
  const hearth = (g: Pen) => {
    line(g, woodDark, 2.6, "M-7 -2 L6 -5 M7 -2 L-6 -5");
    line(g, wood, 1, "M-7 -2.4 L6 -5.4 M7 -2.4 L-6 -5.4");
    for (const [x, r] of [[-10, 2.7], [-5, 2.2], [0, 2.6], [5, 2.2], [10, 2.8]]) {
      g.fillStyle = tone(light ? 0.4 : 0.36);
      g.beginPath();
      g.ellipse(x, -1.2, r, r * 0.76, 0, 0, TAU);
      g.fill();
    }
  };
  const flame = (g: Pen, t: number) => {
    const lick = (k: number) => Math.sin(t * TAU + k);
    glow(g, 0, -8, 34 + lick(2) * 2, [255, 170, 90], 0.34);
    fill(g, "#ef8a45", `M-5.4 -4 C-7.6 -10 -2.4 -12 ${-1 + lick(0)} ${-19 + lick(1)} C1 -14 6.6 -11 5.2 -4 z`);
    fill(g, "#ffc76a", `M-3.2 -4 C-4.6 -8 -1 -9.4 ${0.4 + lick(1.4) * 0.6} ${-13.4 + lick(3)} C1.4 -9.4 4 -8 3 -4 z`);
    fill(g, "#fff0c2", "M-1.6 -4 C-2 -6.4 0 -7 .4 -8.6 C1.2 -6.6 2 -5.6 1.6 -4 z");
  };
  /** Somebody leaning back in it with a warm cup, looking up. */
  const stargazer = (g: Pen) => {
    const [cloth, clothDark] = [tone(light ? 0.86 : 0.76, coat), tone(light ? 0.72 : 0.5, coat)];
    const [skin, trousers] = [pick("#e9b893", "#dba988"), pick("#46527a", "#5b6a9c")];
    line(g, trousers, 3.4, "M6 -13.4 L-5.4 -16 L-10.4 -2.4");
    line(g, woodDark, 2.4, "M-10.4 -1.4 L-14 -1.6");
    fill(g, cloth, "M3 -11.4 L9.6 -26.6 Q13 -28.4 15.4 -25.4 L11 -11.4 Q6.6 -9.4 3 -11.4 z");
    line(g, clothDark, 2.6, "M11 -23.4 L6 -17 L-.6 -19.4");
    fill(g, pick("#d3a044", "#ecd29a"), "M-3.6 -23 h4 v4.2 h-4 z");
    at(g, 11, -31, 0.42, 1, () => {
      fill(g, skin, "M-3.8 0 a3.8 3.8 0 1 0 7.6 0 a3.8 3.8 0 1 0 -7.6 0");
      fill(g, tone(light ? 0.8 : 0.72, blue), "M-4.4 -.8 Q-4 -5.6 .4 -5.4 Q4.8 -5 4.4 .4 z");
      line(g, tone(light ? 0.6 : 0.9, blue), 1.4, "M-4.6 -.7 L4.6 .5");
    });
  };
  /** The brass circles on a small table, as they stand out of doors. */
  const globeTable = (g: Pen) => {
    line(g, woodDark, 1.8, "M-11 -15 L-13 0 M11 -15 L13 0 M-12 -6 H12");
    fill(g, wood, "M-15 -17 h30 v2.6 h-30 z");
    at(g, 0, -17, 0, 0.72, () => armillary(g));
  };
  /** Bare stars and dust over a stretch of ground at night, thinning out towards its ends and up. By day there are only the figures: single stars would be specks. */
  const starry = (g: Pen, x: number, w: number, y: number, high: number, seed: number) => {
    if (light) return;
    const q = seeded(seed);
    for (let i = 0; i < (w * high) / 190; i++) {
      const [share, up, size] = [q(), q(), q()];
      g.globalAlpha = Math.min(1, share * 5, (1 - share) * 5) * (0.3 + q() * 0.6);
      g.fillStyle = q() < 0.8 ? "#e4ebff" : `rgb(${gold})`;
      g.beginPath();
      g.arc(x + share * w, y - up * high, 0.35 + size ** 3 * 0.85, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  };
  const farRidge = (g: Pen, x: number, w: number, y: number, tall: number) => {
    g.fillStyle = thinningOut(g, x, w, light ? [120, 138, 178] : [110, 130, 184], light ? 0.24 : 0.2, 0.2);
    g.beginPath();
    g.moveTo(x, y);
    for (let along = 0; along <= w; along += 5) g.lineTo(x + along, y - tall * (0.46 + 0.3 * Math.sin(along * 0.012 + 0.6) + 0.14 * Math.sin(along * 0.037)));
    g.lineTo(x + w, y);
    g.fill();
  };
  // ── Beside the Articles title ──
  /** The figures over the rest of the row, left of the scene. */
  const overhead = (g: Pen, room: NonNullable<Part["room"]>, y: number) => {
    for (const { x, up, size, of } of spread(room, room.x, OVERHEAD, 30)) figure(g, of, x, y - up, size, 0.9);
  };
  const besideTitle = ({ room }: Part): Drawing | null => {
    if (!room || room.w < NARROWEST) return null;
    const { x, w, floor } = room;
    const sky = wholeStretch(room);
    const wide = w >= WIDE;
    const y = floor - 1;
    const put = (share: number) => x + w * share;
    const fire = { x: put(0.44), y: y - 1 };
    return {
      area: stretchArea(room, TALLEST),
      movesIn: wide && light ? { x: fire.x - 10, y: fire.y - 44, w: 40, h: 46 } : undefined,
      still: (g) => {
        starry(g, sky.x, sky.w, y - 14, wide ? 78 : 44, 5);
        farRidge(g, sky.x, sky.w, y, wide ? 24 : 15);
        g.fillStyle = thinningOut(g, sky.x, sky.w, turf, 0.95, 0.08);
        g.fillRect(sky.x, y - 2, sky.w, 2.6);
        if (!wide) {
          pines(g, 5, put(0.62), put(0.9), () => y - 3, 16, 32, light ? 0.5 : 0.3);
          return;
        }
        figure(g, FIGURES.plough, put(0.2), y - 90, 0.62, 0.9);
        figure(g, FIGURES.cassiopeia, put(0.56), y - 94, 0.6, 0.9);
        overhead(g, room, y);
        pines(g, 5, put(0.23), put(0.43), () => y - 3, 18, 48, light ? 0.5 : 0.3);
        if (!light) haze(g, put(0.36), y - 1, 44, 4, 0, `rgb(${lamp})`, 0.3);
        at(g, put(0.345), y - 1, 0, 1.06, () => tent(g));
        at(g, fire.x, fire.y, 0, 1, () => hearth(g));
        at(g, put(0.505), y - 1, 0, 1.04, () => (chair(g), stargazer(g)));
        at(g, put(0.605), y - 1, 0, 1.08, () => telescope(g));
      },
      move: wide
        ? (g, t) => {
            if (light) return at(g, fire.x, fire.y, 0, 1, () => smoke(g, t / SMOKE, 32));
            if (moving) for (const { x, up, starts, lasts, far } of spread(room, room.x, SHOOTING, 90)) meteor(g, (t - starts) / lasts, x, y - up, far, 0.3);
            at(g, fire.x, fire.y, 0, 1, () => flame(g, moving ? t : 0.3));
          }
        : (g, t) => at(g, put(0.36), y - 1, 0, 0.7, () => telescope(g, 0.62 + Math.sin((t / SWEEPS) * TAU) * 0.09)),
    };
  };

  // ── Where a page is not ──
  /** Everybody looks up at a figure that is on no chart: it has the shape of a question mark. */
  const offTheChart = (part: Part): Drawing => {
    const { w, h, phone, area, ground, besideNumber, clip } = footOf(part, DEEP, HEADROOM);
    const s = phone ? 0.86 : 1.36;
    const top = (x: number) => ground + (phone ? 10 : 14) - Math.exp(-(((x - w * 0.86) / (w * 0.22)) ** 2)) * (phone ? 9 : 20) + Math.sin(x * 0.007) * (phone ? 1.5 : 4);
    const seen = { x: phone ? w - 146 : Math.min(w - 470, besideNumber - 170), y: area.y + (phone ? 12 : 16), size: phone ? 0.82 : 1.5 };
    const glass = phone ? w - 74 : w - 262;
    return {
      area,
      movesIn: { x: phone ? 0 : w * 0.3, y: area.y, w: phone ? w : w * 0.7, h: top(w * 0.9) - area.y },
      still: (g) => {
        g.save();
        clip(g);
        starry(g, phone ? -w * 0.1 : w * 0.24, phone ? w * 1.2 : w * 0.86, ground, area.h * 0.62, 14);
        farRidge(g, -w * 0.1, w * 1.2, ground + (phone ? 12 : 22), phone ? 26 : 50);
        figure(g, UNKNOWN, seen.x, seen.y, seen.size, 0.95);
        pines(g, 5, phone ? w - 40 : w - 126, w + 8, (x) => top(x), phone ? 20 : 34, phone ? 44 : 78, light ? 0.52 : 0.3);
        if (!phone) pines(g, 8, w * 0.02, w * 0.2, (x) => top(x), 14, 40, light ? 0.4 : 0.22);
        const G = g.createLinearGradient(0, ground - 14, 0, h);
        G.addColorStop(0, `rgb(${light ? [200, 210, 226] : [40, 50, 78]})`);
        G.addColorStop(1, `rgb(${light ? [180, 192, 214] : [22, 28, 48]})`);
        g.fillStyle = G;
        g.beginPath();
        g.moveTo(0, h);
        for (let x = 0; x <= w + 5; x += 5) g.lineTo(x, top(x));
        g.lineTo(w, h);
        g.fill();
        g.strokeStyle = tone(light ? 0.4 : 0.34, blue);
        g.lineWidth = 0.7;
        const q = seeded(9);
        g.beginPath();
        for (let x = 4; x < w; x += 5 + q() * 14) {
          const y = q() < 0.6 ? top(x) + 0.6 : top(x) + 5 + q() * Math.max(0, h - top(x) - 9);
          for (const lean of [-1.3, 0.3, 1.7]) {
            g.moveTo(x, y);
            g.lineTo(x + lean, y - 2.4 - q() * 2);
          }
        }
        g.stroke();
        if (!phone) {
          const tentAt = w - 170;
          if (!light) haze(g, tentAt, top(tentAt) + 6, 60, 8, 0, `rgb(${lamp})`, 0.3);
          at(g, tentAt, top(tentAt) + 6, 0, s * 0.96, () => tent(g));
          const dome = w * 0.44;
          observatory(g, dome, top(dome) + 1, 0.8);
        }
        // The chart they looked it up in lies open on the ground.
        const book = { x: glass - (phone ? 46 : 74), y: top(glass - 60) + (phone ? 12 : 17) };
        at(g, book.x, book.y, -0.03, s, () => {
          fill(g, tone(light ? 0.8 : 0.6, blue), "M-13 .4 L-11 -6.6 H11 L13 .4 z");
          fill(g, pick("#ffffff", "#dfe5f2"), "M-12 -.8 L-10.2 -6.8 Q-4.4 -8.2 0 -6.6 Q4.4 -8.2 10.2 -6.8 L12 -.8 Q5 -2.4 0 -.6 Q-5 -2.4 -12 -.8 z");
          line(g, tone(0.5, blue), 0.5, "M0 -6.6 V-.6 M-9.4 -5.4 L-6.6 -4 L-4 -5.6 L-2.4 -3.4 M2.6 -5.6 L5.4 -3.2 L8.6 -4.8");
        });
        at(g, glass, top(glass) + 4, 0, s, () => telescope(g));
        g.restore();
      },
      move: (g, t) => {
        g.save();
        clip(g);
        const q = (t / 6) * TAU;
        const e = seeded(4);
        for (let i = 0; !light && i < (phone ? 8 : 18); i++) {
          const [x, y] = [w * ((phone ? 0.1 : 0.34) + e() * 0.42), area.y + 8 + e() * area.h * 0.5];
          const k = 0.5 + 0.5 * Math.sin(q * (1 + (i % 2)) + i * 2.1);
          spark(g, x, y, 1.4 + k * 2, "#fff", 0.2 + k * 0.6);
        }
        // The last star of the figure comes and goes: is it there, or not?
        const dot = { x: seen.x + 17 * seen.size, y: seen.y + 54 * seen.size };
        const there = moving ? 0.5 + 0.5 * Math.sin(q * 2) : 1;
        g.strokeStyle = tone(light ? 0.6 : 0.7, gold);
        g.lineWidth = 0.9;
        g.globalAlpha = 0.4 + there * 0.6;
        g.setLineDash([2.4, 2.6]);
        g.beginPath();
        g.arc(dot.x, dot.y, 7 * seen.size, 0, TAU);
        g.stroke();
        g.setLineDash([]);
        g.globalAlpha = 1;
        if (moving && !light) {
          meteor(g, (t - 0.6) / 1.4, w * 0.99, area.y + 6, phone ? 110 : 210, 0.36);
          meteor(g, (t - 7) / 1.2, w * 0.62, area.y + 14, phone ? 80 : 130, 0.42);
        }
        g.restore();
      },
    };
  };
  return { besideTitle, overhead, offTheChart, tent, telescope, globeTable, chair, stargazer, hearth, flame, starry, farRidge, turf };
}
