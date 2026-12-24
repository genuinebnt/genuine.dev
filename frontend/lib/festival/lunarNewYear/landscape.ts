import { TAU, glow, seeded, smooth, type Look, type Pen, type Rand, type Rgb } from "../look";
import { at, fill, line } from "../pen";
import { EVENING_LAMP } from "../twilight";
import { lunarInks } from "./inks";

/** How a mountain stands: its middle, its foot, half its width and its height. `strength` is how near it is, 0 to 1. */
type Mountain = { x: number; foot: number; half: number; high: number; seed: number; strength: number };
/**
 * A town from `x`, `w` long, standing on `foot` and at most `high`. Its only pagoda is at `tower`. From `open[0]` to `open[1]` there are no
 * houses: the lake goes on there as far as the hills.
 */
type Town = { x: number; w: number; foot: number; high: number; seed: number; tower: number | null; open: readonly [number, number] };

/** The country behind everything, as on the old painted scrolls: mountains in mineral blue and green that stand in mist, with roofs and plum trees among them. */
export function landscape(look: Look) {
  const { light, tone, ground, isLit } = look;
  const { bark, lamp, plum: rose, pale } = lunarInks(look);
  const blue: Rgb = light ? [52, 108, 156] : [70, 122, 178];
  const green: Rgb = light ? [66, 142, 122] : [70, 140, 132];
  const earth: Rgb = light ? [216, 190, 146] : [96, 104, 128];
  const ink: Rgb = light ? [30, 66, 92] : [150, 186, 214];

  /** One rounded peak with its summit at x, y. */
  const peak = (g: Pen, q: Rand, x: number, y: number, half: number, foot: number, face: Rgb, strength: number) => {
    const high = foot - y;
    const [l, r] = [x - half * (0.86 + q() * 0.28), x + half * (0.86 + q() * 0.28)];
    const outline = () => {
      g.beginPath();
      g.moveTo(l, foot);
      g.bezierCurveTo(l + (x - l) * 0.42, foot - high * 0.14, x - half * 0.44, y + high * 0.05, x, y);
      g.bezierCurveTo(x + half * 0.44, y + high * 0.05, r - (r - x) * 0.42, foot - high * 0.14, r, foot);
    };
    const G = g.createLinearGradient(0, y, 0, foot);
    G.addColorStop(0, tone((light ? 0.86 : 0.5) * strength, face));
    G.addColorStop(0.36, tone((light ? 0.58 : 0.34) * strength, face));
    G.addColorStop(0.68, tone((light ? 0.4 : 0.18) * strength, earth));
    G.addColorStop(1, ground);
    outline();
    g.fillStyle = G;
    g.fill();
    // The folds of the rock run down from the summit and fan out.
    g.save();
    g.clip();
    const folds = Math.max(3, Math.round(half / 5));
    for (let i = 0; i <= folds; i++) {
      const s = (i / folds) * 2 - 1 + (q() - 0.5) * 0.16;
      const from = 0.04 + Math.abs(s) * 0.2 + q() * 0.1;
      const long = 0.24 + q() * 0.34;
      g.strokeStyle = tone((light ? 0.7 : 0.5) * strength, ink);
      g.globalAlpha = 0.34;
      g.lineWidth = 0.5;
      g.beginPath();
      for (let k = 0; k <= 6; k++) {
        const v = from + (long * k) / 6;
        g.lineTo(x + s * half * (0.1 + 0.82 * v ** 0.72) + Math.sin(k * 1.3 + i) * 0.5, y + high * v);
      }
      g.stroke();
      // Its lit side.
      if (i % 2) continue;
      g.strokeStyle = light ? tone(0.3 * strength, [250, 232, 190]) : tone(0.7 * strength, blue);
      g.globalAlpha = light ? 0.26 : 0.3;
      g.lineWidth = 1.8;
      g.beginPath();
      for (let k = 0; k <= 5; k++) {
        const v = from + 0.02 + (long * 0.8 * k) / 5;
        g.lineTo(x + s * half * (0.1 + 0.82 * v ** 0.72) + 1.6, y + high * v);
      }
      g.stroke();
    }
    g.restore();
    g.globalAlpha = light ? 0.8 : 0.9;
    const E = g.createLinearGradient(0, y, 0, y + high * 0.72);
    const rim = tone((light ? 0.86 : 0.62) * strength, ink).slice(4, -1);
    E.addColorStop(0, `rgba(${rim},1)`);
    E.addColorStop(1, `rgba(${rim},0)`);
    g.strokeStyle = E;
    g.lineWidth = 0.55;
    outline();
    g.stroke();
    g.globalAlpha = 1;
  };
  /** Several peaks that stand close: the highest behind, lower ones before it, blue and green in turn. */
  const mountain = (g: Pen, { x, foot, half, high, seed, strength }: Mountain) => {
    const q = seeded(seed);
    peak(g, q, x, foot - high, half * 0.52, foot, blue, strength);
    const lower = [[-0.42, 0.7, 0.4], [0.4, 0.78, 0.42], [-0.66, 0.42, 0.34], [0.68, 0.48, 0.34], [-0.12, 0.54, 0.36], [0.22, 0.36, 0.34]];
    lower.forEach(([side, share, wide], i) => peak(g, q, x + side * half + (q() - 0.5) * half * 0.12, foot - high * share * (0.92 + q() * 0.16), half * wide, foot, i % 2 ? green : i === 2 ? blue : green, strength * (0.86 + i * 0.028)));
    // Moss and small trees, put on with the point of the brush.
    g.fillStyle = tone((light ? 0.8 : 0.46) * strength, light ? [36, 88, 80] : green);
    for (let i = 0; i < half * 0.7; i++) {
      const [side, share, wide] = lower[Math.floor(q() * lower.length)];
      const u = (q() * 2 - 1) * 0.6;
      const X = x + side * half + u * wide * half * 0.72;
      const Y = foot - high * share * (0.9 - Math.abs(u) ** 1.4 * 0.8) + 3 + q() * 4;
      g.globalAlpha = 0.5 + q() * 0.4;
      g.beginPath();
      g.ellipse(X, Y, 0.7 + q() * 0.7, 0.5 + q() * 0.5, 0, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  };

  /** A cliff of bare rock with a flat top at 0, from `-half` to `half`. It gets broader further down, and is gone in the mist `deep` below. */
  const crag = (g: Pen, half: number, deep: number, seed: number) => {
    const q = seeded(seed);
    const LEDGES = 5;
    const down = (side: number) => Array.from({ length: LEDGES + 1 }, (_, i): [number, number] => [side * (half + (i ? 1.4 * i + q() * 2.4 : 0)), (deep * i) / LEDGES]);
    const outline = [...down(-1).reverse(), ...down(1)];
    const path = () => {
      g.beginPath();
      for (const [x, y] of outline) g.lineTo(x, y);
      g.closePath();
    };
    const G = g.createLinearGradient(0, 0, 0, deep);
    G.addColorStop(0, tone(light ? 0.66 : 0.46, green));
    G.addColorStop(0.3, tone(light ? 0.6 : 0.36, blue));
    G.addColorStop(1, `rgba(${earth},0)`);
    g.save();
    path();
    g.fillStyle = G;
    g.fill();
    g.clip();
    // Its clefts run straight down, and the light is on the left of each.
    for (let x = -half; x < half; x += 3 + q() * 5) {
      const long = deep * (0.2 + q() * 0.4);
      const lean = (q() - 0.5) * 4;
      line(g, tone(light ? 0.6 : 0.5, ink), 0.5, `M${x} ${q() * 3} l${lean * 0.4} ${long * 0.5} l${lean} ${long * 0.5}`);
      line(g, light ? "rgba(255,246,220,.4)" : tone(0.6, blue), 0.9, `M${x + 1.2} ${1 + q() * 3} l${lean * 0.4} ${long * 0.4}`);
    }
    g.restore();
    line(g, tone(light ? 0.8 : 0.6, ink), 0.6, `M${-half} 0 H${half}`);
  };
  /** A pine with its needles in flat clouds, its foot at 0. 30 high. */
  const pine = (g: Pen, strength = 1) => {
    const wood = tone((light ? 0.84 : 0.44) * strength, bark);
    line(g, wood, 1.5, "M0 0 C-1.4 -7 2.4 -11 .6 -18 C0 -21 1.2 -23 2 -26");
    line(g, wood, 0.8, "M.9 -11 C4 -13 6 -13.4 9 -13.4 M1 -17 C-3 -18.4 -5 -18.6 -8 -18.4");
    const q = seeded(5);
    for (const [x, y, w] of [[9, -14, 6.6], [-8, -19, 6.2], [5.6, -21, 6], [1, -27, 6.4]]) {
      fill(g, tone((light ? 0.72 : 0.38) * strength, light ? [44, 104, 92] : [76, 134, 122]), `M${x - w} ${y + 1.2} C${x - w} ${y - 2.4} ${x - w * 0.3} ${y - 3.6} ${x} ${y - 3.2} C${x + w * 0.4} ${y - 3.8} ${x + w} ${y - 2} ${x + w} ${y + 1.2} Q${x} ${y + 2.4} ${x - w} ${y + 1.2} Z`);
      let needles = "";
      for (let i = 0; i < 12; i++) {
        const X = x + (q() * 2 - 1) * w * 0.8;
        needles += `M${X} ${y + 0.8} l${(q() - 0.5) * 1.6} ${-2 - q()} `;
      }
      line(g, tone((light ? 0.98 : 0.6) * strength, light ? [26, 74, 68] : [110, 170, 150]), 0.32, needles);
    }
  };
  /** A plum tree in flower some way off, its foot at 0. About 30 high. */
  const farPlum = (g: Pen, seed: number, strength = 1) => {
    const q = seeded(seed);
    const wood = tone((light ? 0.76 : 0.42) * strength, bark);
    line(g, wood, 1.7, "M0 0 C-2.4 -5 2.6 -8 0 -13");
    line(g, wood, 0.9, "M0 -12 L-5 -17 L-10 -17.6 M-5 -17 L-6 -23 M.4 -12.6 L5 -16 L11 -16.4 M5 -16 L6.4 -22 M.2 -13 L1 -20 L-1 -25");
    for (const [x, y] of [[-9, -18], [-6, -23], [-3, -17], [0, -25], [2, -20], [6, -22], [10, -17], [5, -15]]) {
      g.fillStyle = tone((light ? 0.34 : 0.26) * strength, pale);
      g.globalAlpha = 0.8;
      g.beginPath();
      g.ellipse(x, y, 4.4, 3, 0, 0, TAU);
      g.fill();
      for (let i = 0; i < 9; i++) {
        g.fillStyle = tone(strength * (0.62 + q() * 0.3), q() < 0.7 ? rose : pale);
        g.beginPath();
        g.arc(x + (q() * 2 - 1) * 4.6, y + (q() * 2 - 1) * 3.2, 0.62 + q() * 0.4, 0, TAU);
        g.fill();
      }
    }
    g.globalAlpha = 1;
  };
  /** A band of mist, thick in its middle and with no edge. */
  const mist = (g: Pen, x: number, y: number, half: number, h: number, alpha: number) => {
    const G = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    const at0 = ground.slice(4, -1);
    for (let i = 0; i <= 5; i++) G.addColorStop(i / 5, `rgba(${at0},${alpha * (1 - smooth(i / 5))})`);
    g.save();
    g.translate(x, y);
    g.scale(half, h);
    g.fillStyle = G;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  };

  /** A roof with hollow slopes and corners that sweep up, in one tone. */
  const plainRoof = (x: number, eaves: number, half: number, top: number, high: number, lift: number) =>
    `M${x - half} ${eaves - lift} Q${x - half * 0.86} ${eaves} ${x - half * 0.6} ${eaves} H${x + half * 0.6} Q${x + half * 0.86} ${eaves} ${x + half} ${eaves - lift} Q${x + top * 1.4 + half * 0.1} ${eaves - high * 0.36} ${x + top} ${eaves - high} H${x - top} Q${x - top * 1.4 - half * 0.1} ${eaves - high * 0.36} ${x - half} ${eaves - lift} Z `;
  const block = (x: number, half: number, y: number, h: number) => `M${x - half} ${y - h} h${half * 2} v${h} h${-half * 2} Z `;

  /**
   * An old town across the water, all in one pale tone: houses between stepped gables, a few halls with two roofs, a stone bridge, and one
   * pagoda that stands over it all. It grows paler towards both ends. After dark its windows are lit.
   */
  const town = (g: Pen, { x: x0, w, foot, high, seed, tower, open }: Town) => {
    const q = seeded(seed);
    const slate: Rgb = light ? [92, 108, 138] : [120, 138, 178];
    const near = (x: number) => smooth((x - x0) / Math.min(170, w * 0.3)) * smooth((x0 + w - x) / Math.min(90, w * 0.2));
    const face = (x: number) => tone((light ? 0.17 : 0.15) * near(x), slate);
    const tiles = (x: number) => tone((light ? 0.31 : 0.235) * near(x), slate);
    const scale = high / 46;
    const s = scale;
    const windows: [number, number, number, number][] = [];
    const house = (x: number, half: number, wall: number) => {
      fill(g, face(x), block(x, half, foot, wall));
      if (q() < 0.5) {
        // Stepped gables stand higher than the roof between them.
        fill(g, tiles(x), `M${x - half} ${foot - wall} L${x - half * 0.86} ${foot - wall - 6 * s} H${x + half * 0.86} L${x + half} ${foot - wall} Z`);
        for (const m of [-1, 1]) {
          fill(g, face(x), `M${x + m * half} ${foot} V${foot - wall - 3 * s} h${-m * 1.6 * s} v${-3 * s} h${-m * 1.6 * s} v${-2.6 * s} h${-m * 2 * s} V${foot} Z`);
          line(g, tiles(x), 0.9 * s, `M${x + m * (half + 1)} ${foot - wall - 3.2 * s} h${-m * 2.8 * s} M${x + m * (half - 1)} ${foot - wall - 6.2 * s} h${-m * 2.6 * s} M${x + m * (half - 2.6)} ${foot - wall - 8.8 * s} h${-m * 3 * s}`);
        }
      } else fill(g, tiles(x), plainRoof(x, foot - wall + 0.6, half + 3.4 * s, half * 0.7, 7 * s, 2.4 * s));
      for (let k = -half + 4 * s; k < half - 3 * s; k += 5.4 * s) if (q() < 0.6) windows.push([x + k, foot - wall * 0.66, 2.1 * s, 2.6 * s]);
    };
    let halls = 0;
    const hall = (x: number, half: number, size: number) => {
      const s = scale * size;
      for (let k = -2; k <= 2; k++) windows.push([x + k * half * 0.26 - 1.2 * s, foot - 8 * s, 2.4 * s, 5 * s]);
      fill(g, face(x), block(x, half * 0.72, foot, 11 * s));
      if (halls++ % 2) return void fill(g, tiles(x), plainRoof(x, foot - 10.4 * s, half, half * 0.5, 11 * s, 3.4 * s));
      fill(g, face(x), block(x, half * 0.5, foot - 15 * s, 6 * s));
      fill(g, tiles(x), plainRoof(x, foot - 10.4 * s, half, half * 0.58, 6 * s, 2.8 * s) + plainRoof(x, foot - 20 * s, half * 0.8, half * 0.42, 9 * s, 3.4 * s));
      for (let k = -1; k <= 1; k++) windows.push([x + k * half * 0.26 - 1 * s, foot - 19.4 * s, 2 * s, 2.6 * s]);
    };
    const pagodaOf = (x: number, floors: number) => {
      let y = foot;
      for (let i = 0; i < floors; i++) {
        const half = (6.4 - i * 0.62) * s;
        const h = 5 * s;
        fill(g, face(x), block(x, half, y, h));
        windows.push([x - 0.9 * s, y - h + 1.2 * s, 1.8 * s, 2.8 * s]);
        y -= h;
        fill(g, tiles(x), plainRoof(x, y + 0.4, half + 4.4 * s, half * 0.8, 2.8 * s, 1.8 * s));
        y -= 2.2 * s;
      }
      line(g, tiles(x), 0.9 * s, `M${x} ${y + s} v${-8 * s}`);
    };
    const bridge = (x: number, half: number) => {
      const rise = 9 * s;
      const arch = half * 0.46;
      g.fillStyle = face(x);
      g.beginPath();
      g.moveTo(x - half, foot);
      g.quadraticCurveTo(x - half * 0.4, foot - rise, x, foot - rise - 1.6 * s);
      g.quadraticCurveTo(x + half * 0.4, foot - rise, x + half, foot);
      g.lineTo(x + arch, foot);
      g.ellipse(x, foot, arch, rise * 0.74, 0, 0, Math.PI, true);
      g.fill();
      line(g, tiles(x), 0.8 * s, `M${x - half} ${foot - 1.6 * s} Q${x - half * 0.4} ${foot - rise - 2 * s} ${x} ${foot - rise - 3.4 * s} Q${x + half * 0.4} ${foot - rise - 2 * s} ${x + half} ${foot - 1.6 * s}`);
    };
    const tree = (x: number, tall: number, blossoms: boolean) => {
      line(g, tiles(x), 1 * s, `M${x} ${foot} q${s} ${-tall * 0.4} 0 ${-tall * 0.8}`);
      g.fillStyle = blossoms ? tone((light ? 0.4 : 0.34) * near(x), light ? [226, 132, 154] : [204, 116, 142]) : tone((light ? 0.24 : 0.19) * near(x), slate);
      for (const [dx, dy, r] of [[-3.6, 0.62, 3.6], [3.4, 0.72, 3.4], [0, 0.94, 3.8]]) {
        g.beginPath();
        g.ellipse(x + dx * s, foot - tall * dy, r * 1.3 * s, r * 0.72 * s, 0, 0, TAU);
        g.fill();
      }
    };
    // Hills a long way behind it, which is all there is to see over the open water.
    g.fillStyle = thinning(g, x0, w, slate, light ? 0.1 : 0.085);
    g.beginPath();
    g.moveTo(x0, foot);
    for (let x = x0; x <= x0 + w; x += 6) g.lineTo(x, foot - high * (0.46 + 0.24 * Math.sin(x * 0.0082 + seed) + 0.1 * Math.sin(x * 0.021 + seed * 2)));
    g.lineTo(x0 + w, foot);
    g.fill();
    // The roofs climb and fall with the ground, and get low where the town gives way to the water.
    const rise = (x: number) => (0.86 + 0.3 * Math.sin(x * 0.019 + seed * 1.7) + 0.16 * Math.sin(x * 0.047 + seed)) * (0.5 + 0.5 * smooth(Math.min(Math.abs(x - open[0]), Math.abs(x - open[1])) / (70 * s)));
    let x = x0 + 12;
    let standing = false;
    let bridged = false;
    let sinceHall = 0;
    while (x < x0 + w - 16 * s) {
      if (x > open[0] && x < open[1]) {
        x = open[1];
        continue;
      }
      const roll = q();
      const from = x;
      sinceHall++;
      if (tower !== null && !standing && x > tower - 12 * s) {
        standing = true;
        pagodaOf(x + 12 * s, 6);
        tree(x + 30 * s, 15 * s, true);
        tree(x + 38 * s, 11 * s, true);
        x += 44 * s;
      } else if (sinceHall > 5 && roll < 0.36) {
        const half = (17 + q() * 12) * s;
        hall(x + half, half, 0.7 + rise(x) * 0.36);
        sinceHall = 0;
        x += half * 2 + 3 * s;
      } else if (!bridged && sinceHall > 1 && roll > 0.8 && x > x0 + w * 0.2) {
        bridged = true;
        const half = 21 * s;
        bridge(x + half, half);
        x += half * 2 + 2 * s;
      } else {
        const half = (6 + q() ** 1.6 * 13) * s;
        house(x + half, half, (5 + q() * 9) * s * rise(x));
        x += half * 2 + (q() < 0.24 ? 8 * s : 0.6 * s);
      }
      if (q() < 0.4) tree(from + 3 * s, (9 + q() * 13) * s, false);
      if (q() < 0.12) x += 20 * s;
    }
    for (const [X, Y, W, H] of windows) {
      // Not everybody is at home.
      const on = q() < 0.62 && isLit(X);
      if (light) g.fillStyle = on ? `rgba(${EVENING_LAMP},${0.95 * near(X)})` : tone(0.3 * near(X), slate);
      else g.fillStyle = `rgba(255,196,120,${(on ? 0.72 : 0.16) * near(X)})`;
      g.fillRect(X, Y, W, H);
    }
  };
  /** The lake between the town and the bank, from `top` to `foot`: level strokes, and at night the light of the windows on it. */
  const lake = (g: Pen, x: number, w: number, top: number, foot: number, seed: number) => {
    const { water } = lunarInks(look);
    g.fillStyle = thinning(g, x, w, water, light ? 0.2 : 0.13);
    g.fillRect(x, top, w, foot - top);
    const q = seeded(seed);
    for (let i = 0; i < w * 0.22; i++) {
      const share = q();
      const X = x + share * w;
      const seen = smooth(share * 4) * smooth((1 - share) * 6);
      const roll = q();
      g.strokeStyle = roll < 0.4 ? (light ? "#fff" : `rgb(${[196, 150, 104]})`) : `rgb(${water})`;
      g.globalAlpha = seen * (roll < 0.4 ? (light ? 0.75 : 0.2) : light ? 0.34 : 0.24);
      g.lineWidth = 0.6;
      const long = 5 + q() * 22;
      const Y = top + 1.5 + q() * (foot - top - 3);
      g.beginPath();
      g.moveTo(X, Y);
      g.lineTo(X + long, Y);
      g.stroke();
    }
    g.globalAlpha = 1;
  };
  /** Somebody on the water in a boat with a mat roof and a lantern at its bow, its waterline at 0. 40 long. */
  const boat = (g: Pen, strength = 1) => {
    const hull = tone((light ? 0.8 : 0.46) * strength, bark);
    const mat = tone((light ? 0.62 : 0.4) * strength, [176, 142, 94]);
    fill(g, hull, "M-20 -4 Q-14 -1.4 -8 -1.6 H9 Q15 -1.6 20 -5 Q16 1 10 1 H-10 Q-17 1 -20 -4 Z");
    fill(g, mat, "M-8 -1.8 V-6 Q-7 -9.400 0 -9.400 Q7 -9.400 8 -6 V-1.8 Z");
    line(g, tone((light ? 0.9 : 0.3) * strength, bark), 0.4, "M-4 -1.8 V-8.800 M0 -1.8 V-9.400 M4 -1.8 V-8.800 M-8 -5 Q0 -7.400 8 -5");
    line(g, hull, 0.7, "M17 -13 L25 2");
    fill(g, tone((light ? 0.82 : 0.6) * strength, [70, 100, 146]), "M11.600 -1.800 L12.600 -8.400 Q14.600 -9.400 16.400 -8.200 L16.600 -2 Z");
    fill(g, tone((light ? 0.7 : 0.6) * strength, [206, 170, 110]), "M10.800 -10.600 L14.600 -13.800 L18.400 -10.600 Z");
    // No two boats on a lake are as far away, so each lamp has a turn of its own.
    const on = isLit(strength);
    if (on) glow(g, -17, -9, 17, light ? EVENING_LAMP : lamp, light ? 0.6 : 0.4);
    line(g, hull, 0.6, "M-17.400 -3 V-13 h2");
    fill(g, tone((light ? 0.9 : on ? 0.94 : 0.5) * strength, light && !on ? [208, 62, 50] : [255, 150, 92]), "M-17 -10 a1.900 2.200 0 1 0 3.800 0 a1.900 2.200 0 1 0 -3.800 0");
  };
  /** A paper lotus with a candle in it, afloat at x, y. 11 wide at size 1. */
  const lotus = (g: Pen, x: number, y: number, size: number) => {
    const on = isLit(x);
    if (on) glow(g, x, y - 2 * size, 15 * size, light ? EVENING_LAMP : lamp, light ? 0.65 : 0.42);
    at(g, x, y, 0, size, () => {
      const [back, front] = on ? ["rgb(246,176,132)", "rgb(232,112,96)"] : light ? [tone(0.7, pale), tone(0.86, [232, 110, 134])] : [tone(0.42, pale), tone(0.5, [232, 112, 96])];
      fill(g, back, "M-3 -1 Q-3.400 -5 0 -6.600 Q3.400 -5 3 -1 Z");
      fill(g, on ? "#ffe9b4" : light ? "#ffd98a" : tone(0.5, lamp), "M-.8 -2 Q-.9 -4 0 -5.400 Q.9 -4 .8 -2 Z");
      fill(g, front, "M-5.600 -3.600 Q-2 -3.800 -.6 0 H-3 Q-5.400 -1 -5.600 -3.600 Z M5.600 -3.600 Q2 -3.800 .6 0 H3 Q5.400 -1 5.600 -3.600 Z M-2.400 0 Q-2.200 -3 0 -4 Q2.200 -3 2.400 0 Z");
      line(g, on ? "rgba(255,190,120,.5)" : light ? "rgba(90,130,170,.5)" : "rgba(150,170,210,.3)", 0.5, "M-6 1.400 h12 M-3.400 2.800 h7");
    });
  };
  const thinning = (g: Pen, x: number, w: number, colour: Rgb, alpha: number) => {
    const G = g.createLinearGradient(x, 0, x + w, 0);
    const [from, to] = [Math.min(0.3, 170 / w), 1 - Math.min(0.2, 90 / w)];
    for (const [share, a] of [[0, 0], [from, alpha], [to, alpha], [1, 0]]) G.addColorStop(share, `rgba(${colour},${a})`);
    return G;
  };
  return { mountain, crag, pine, farPlum, mist, town, lake, boat, lotus };
}
