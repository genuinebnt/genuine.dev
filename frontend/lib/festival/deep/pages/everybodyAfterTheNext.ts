import type { MakeOwnPage } from "../../costume";
import { flowing } from "../../flowing";
import { TAU, smooth, type Pen, type Rgb } from "../../look";
import { oval } from "../../oval";
import { fill, line } from "../../pen";
import { blinks, eyes } from "../../small";
import { seabed } from "./seabed";

/** The circle in which they go: its middle and how large it is. */
const RING = { x: 40, y: -51, R: 30 };
/** Seconds of every twenty: when all three of them need a rest, and when they go on. */
const [RESTS, GOES_ON] = [9.4, 13.2];
/** What one round and a third of twenty seconds is worth: after a minute each of them is where it began. */
const PER_ROUND = (2 / 3) * TAU;
/** How long each is, how thick, and where on the circle its nose is. The first is after the second, the second after the third, and the third after the first. */
const CHASE: readonly { long: number; high: number; nose: number; ink: Rgb; shade: Rgb }[] = [
  { long: 1.92, high: 12.4, nose: 0, ink: [128, 112, 190], shade: [96, 82, 160] },
  { long: 1.24, high: 8.2, nose: 1.24 + 0.52, ink: [52, 158, 164], shade: [32, 122, 138] },
  { long: 0.72, high: 5.4, nose: 1.24 + 0.72 + 1.12, ink: [226, 104, 100], shade: [184, 74, 78] },
];

/** The belly of a fish has the colour of its back, with much water in it. */
const paler = ([r, g, b]: Rgb): Rgb => [r + (250 - r) * 0.68, g + (250 - g) * 0.68, b + (250 - b) * 0.68].map(Math.round) as Rgb;

/** Graph: the large one is after the middle one, the middle one after the small one, and the small one after the large one. */
export const everybodyAfterTheNext: MakeOwnPage = (look) => {
  const { wash, rim, outlined, within, sea, bed, pebbles, reef, blade, bubble, pale, near, behind, dark, mouthInk, white, ...ink } = seabed(look);

  /** A point beside the circle: `along` it, in the direction they swim, and `out` of it. */
  const beside = (along: number, out: number) => [RING.x + (RING.R + out) * Math.cos(along), RING.y + (RING.R + out) * Math.sin(along)] as const;
  const path = (points: readonly (readonly [number, number])[]) => points.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join("L");
  /** A fish that is bent like the way it swims. Its nose is at `nose`; `bites` is how far its mouth is open, and `wag` what its tail does. */
  const fish = (g: Pen, { long, high, ink: colour, shade }: (typeof CHASE)[number], nose: number, { bites, wag, open, looksBack }: { bites: number; wag: number; open: number; looksBack: number }) => {
    const [own, own2, light2] = [wash(colour, 0.86, 0.74), wash(shade, 0.9, 0.62), wash(paler(colour), 0.94, 0.72)];
    const spine = (k: number) => wag * (1 - k) ** 2;
    const half = (k: number) => high * Math.sin(Math.PI * (0.06 + Math.min(1, k) * 0.8) ** 0.84) ** 0.8 * (1 - 0.6 * Math.max(0, (k - 0.82) / 0.18) ** 2);
    const place = (k: number, out: number) => beside(nose - long * (1 - k), spine(k) + out);
    const ks = Array.from({ length: 17 }, (_, i) => i / 16);
    // The tail, and the fin on its back.
    const tail = 0.16;
    outlined(g, own2, `${flowing([place(0.06, 0), place(-0.02, high * 0.2), place(-tail, high * 0.94)])}${flowing([place(-tail, high * 0.94), place(-tail * 0.3, 0), place(-tail, -high * 0.94)]).replace("M", "L")}${flowing([place(-tail, -high * 0.94), place(-0.02, -high * 0.2), place(0.06, 0)]).replace("M", "L")}Z`, 0.9);
    outlined(g, own2, `${flowing([place(0.24, half(0.24) - 1), place(0.28, half(0.3) + high * 0.5), place(0.44, half(0.5) + high * 0.5), place(0.56, half(0.6) + high * 0.2), place(0.7, half(0.7) - 1)])}Z`, 0.8);
    const jaw = high * 0.5 * bites;
    // The lips go apart, and what is behind them follows.
    const lip = (k: number, side: 1 | -1) => place(k, side * (half(k) + jaw * Math.max(0, (k - 0.78) / 0.22) ** 1.4));
    const [upper, lower] = [place(1.015, 0.14 * high + jaw), place(1, -0.14 * high - jaw)];
    const corner = place(1 - (0.04 + 0.13 * bites), 0);
    const body = `M${path([...ks.map((k) => lip(k * 0.985, 1)), upper, corner, lower, ...[...ks].reverse().map((k) => lip(k * 0.985, -1))])}Z`;
    if (bites > 0.05) fill(g, mouthInk, `${flowing([upper, place(0.93, 0), lower])}L${path([place(0.8, 0)])}Z`);
    fill(g, own, body);
    within(g, body, () => {
      fill(g, light2, `M${path([...ks.map((k) => place(k, -0.24 * high)), ...[...ks].reverse().map((k) => place(k, -1.6 * high))])}Z`);
      for (const k of [0.2, 0.32, 0.44]) line(g, own2, high * 0.16, flowing([place(k, high * 1.2), place(k - 0.05, high * 0.4), place(k, -0.1 * high)]));
    });
    line(g, rim, 0.95, body);
    outlined(g, own2, `${flowing([place(0.64, 0.06 * high), place(0.5, 0.1 * high), place(0.42, -0.3 * high + wag * 0.4), place(0.5, -0.5 * high + wag * 0.4), place(0.64, 0.06 * high)])}Z`, 0.7);
    // The gill, the eye, and a row of teeth where there is room for them.
    line(g, own2, 0.9, flowing([place(0.68, 0.46 * high), place(0.64, 0.1 * high), place(0.68, -0.24 * high)]));
    const [ex, ey] = place(0.82, 0.34 * high);
    const [bx, by] = place(0.82 + (looksBack > 0 ? -0.022 : 0.03) * (1.6 / long), (0.34 + 0.06 * looksBack) * high);
    const r = 1.3 + high * 0.17;
    oval(g, rim, ex, ey, r + 0.6);
    oval(g, "#ffffff", ex, ey, r);
    eyes(g, [[bx, by]], r * 0.56, open, dark);
    if (high > 8 && bites > 0.2) for (const from of [upper, lower]) for (let i = 1; i < 4; i++) {
      const [x, y] = [from[0] + (corner[0] - from[0]) * (i / 4.4), from[1] + (corner[1] - from[1]) * (i / 4.4)];
      const [mx, my] = place(0.97, 0);
      const far = Math.hypot(mx - x, my - y) || 1;
      line(g, white, high * 0.1, `M${x} ${y}l${((mx - x) / far) * high * 0.13 * bites} ${((my - y) / far) * high * 0.13 * bites}`);
    }
  };

  return {
    hasNoSky: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          sea(g, [[-150, 24], [-6, 34], [150, 22]]);
          // Here the ground ends, and there it goes down.
          fill(g, pale, "M-345 0V-30C-280 -34 -210 -31 -150 -32C-118 -32.4 -106 -30 -98 -22C-90 -13 -92 -6 -84 0Z");
          fill(g, near, "M-345 0V-15C-290 -18 -220 -15 -176 -16C-150 -16 -142 -13 -136 -8Q-132 -3 -126 0Z");
        });
        bed(g, 3);
        pebbles(g, 118, 0.6, 64, 8);
        reef(g, -30, 1, 15, 2, ink.violet);
        reef(g, -16, 1, 11, 3, ink.sand);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % 20;
        behind(g, () => {
          // Something large glides along the edge and has nothing to do with it.
          const x = 330 - (690 * t) / 60;
          const flaps = 5 * often(9);
          const y = -58 + 6 * often(2, 1);
          fill(g, near, `M${x - 22} ${y}Q${x - 10} ${y - 5} ${x - 2} ${y - 3}Q${x + 4} ${y - 14 - flaps} ${x + 20} ${y - 17 - 2 * flaps}Q${x + 14} ${y - 4} ${x + 22} ${y}L${x + 52} ${y + 3}L${x + 20} ${y + 3}Q${x + 6} ${y + 6 + flaps * 0.6} ${x - 4} ${y + 11 + flaps}Q${x - 6} ${y + 3} ${x - 22} ${y}Z`);
          for (const [bx, high, late] of [[-124, 14, 0], [-116, 19, 0.8], [-108, 12, 1.7], [204, 16, 0.4], [212, 22, 1.4]] as const) blade(g, near, bx, bx < 0 ? -30 : 0, high, 3 + 3 * often(5, late), 3);
        });
        const round = Math.floor(t / 20);
        // They run, come to a stop, look at each other, and go on.
        const [slows, starts] = [1.4, 1.1];
        const speed = (u: number) => (u < RESTS ? 1 : u < RESTS + slows ? 1 - (u - RESTS) / slows : u < GOES_ON ? 0 : Math.min(1, (u - GOES_ON) / starts));
        const ran = (u: number) => Math.min(u, RESTS) + (u > RESTS ? slows / 2 - (Math.max(0, slows - (u - RESTS)) ** 2) / (2 * slows) : 0) + (u > GOES_ON ? (u < GOES_ON + starts ? (u - GOES_ON) ** 2 / (2 * starts) : u - GOES_ON - starts / 2) : 0);
        const turned = PER_ROUND * (round + ran(s) / ran(20));
        const runs = speed(s);
        const tired = 1 - smooth(runs * 1.4);
        CHASE.forEach((one, i) => {
          const nose = one.nose + turned - 0.9;
          const pants = 0.5 + 0.5 * often(66, i * 1.3);
          fish(g, one, nose, { bites: (0.72 + 0.28 * often(24, i * 2)) * (1 - tired) + tired * (0.2 + 0.22 * pants), wag: (1.4 + 2.6 * runs) * often(38 + 9 * i, i * 2) * (0.5 + one.high / 20), open: blinks(t, 11.8 + i * 0.3), looksBack: tired });
          if (tired > 0.02) {
            const up = ((t / 60) * 45 + i / 3) % 1;
            const [x, y] = beside(nose + 0.14, 2);
            bubble(g, x + 2 * Math.sin(up * 6), y - 4 - 16 * up, 1 + 0.8 * up, tired * Math.sin(up * Math.PI));
          }
        });
      },
    },
  };
};
