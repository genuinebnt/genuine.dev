import type { MakeOwnPage } from "../../costume";
import { TAU, glow, smooth, type Pen, type Rgb } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { quietNight } from "./quietNight";

/** One light after the other: the window it is in, the place its star has in the sky, how large that is, and when it goes out. */
const LIGHTS = [
  { window: [176, -13.5], star: [190, -60, 2.3], out: 5 },
  { window: [34.5, -15], star: [25, -60, 2.1], out: 11 },
  { window: [77, -40], star: [57, -80, 2.7], out: 17 },
  { window: [109, -12.4], star: [128, -57, 2], out: 23.5 },
  { window: [151, -13.5], star: [158, -78, 2.4], out: 30 },
  { window: [70, -14.4], star: [98, -73, 2.1], out: 36 },
] as const;
/** Behind this one somebody needs a glass of water, and its star has to wait so long. */
const THIRSTY = { light: 3, up: 41, down: 46.5 };
/** Seconds it takes a light to get up to its place, and when the next evening begins, on which they all come home. */
const [FLIES, EVENING] = [2.4, 53];
/** So far the evening has come at the beginning: some still sit up, and some stars are out. */
const LATE = 21;
const share = (u: number) => Math.min(1, Math.max(0, u));

/** One series: a village goes to bed. One window after the other goes dark, and for each one a star comes out. */
export const villageGoesToBed: MakeOwnPage = (look) => {
  const { light, ink, ground, star, pale, near, behind, smoke, wood, woodDark, lamp, gold } = quietNight(look);
  const [lit, unlit, frame] = [light ? "#ffc75e" : "#ffd890", ink(0.56, 0.34, [84, 98, 142]), ink(0.96, 0.6, light ? [255, 255, 255] : [168, 170, 190])];
  const colours = (wall: Rgb, tiles: Rgb) => ({ wall: ink(0.74, 0.42, wall), shade: ink(0.84, 0.36, wall.map((v, i) => v * [0.88, 0.82, 0.84][i])), tiles: ink(0.88, 0.5, tiles), deep: ink(0.94, 0.44, tiles.map((v) => v * 0.8)) });
  type Colours = ReturnType<typeof colours>;
  const [clay, blue, straw, rose] = [colours([230, 160, 116], [158, 84, 68]), colours([146, 178, 212], [74, 88, 130]), colours([238, 212, 160], [134, 90, 84]), colours([222, 200, 186], [110, 84, 102])];

  /** A house seen from its gable end: the shadow of the roof lies on its wall, and the roof stands out over it. */
  const gable = (g: Pen, { wall, shade, tiles, deep }: Colours, x: number, wide: number, high: number, roof: number, chimney: number) => {
    const [middle, end] = [x + wide / 2, x + wide];
    fill(g, deep, `M${chimney - 2.8} ${-high - 3}V${-high - roof + 1}H${chimney + 2.8}V${-high - 3}ZM${chimney - 3.8} ${-high - roof - 0.6}H${chimney + 3.8}v2.2H${chimney - 3.8}Z`);
    fill(g, wall, `M${x} 0V${-high}L${middle} ${-high - roof + 2}L${end} ${-high}V0Z`);
    fill(g, shade, `M${x} ${-high + 4.4}V${-high}L${middle} ${-high - roof + 1}L${end} ${-high}V${-high + 4.4}L${middle} ${-high - roof + 6}Z`);
    fill(g, tiles, `M${x - 3.4} ${-high + 3.4}L${middle} ${-high - roof - 2.6}L${end + 3.4} ${-high + 3.4}L${end + 1.8} ${-high + 5}L${middle} ${-high - roof + 2}L${x - 1.8} ${-high + 5}Z`);
  };
  const door = (g: Pen, x: number, colour: string) => {
    fill(g, frame, `M${x - 4.4} 0V-14.4H${x + 4.4}V0Z`);
    fill(g, colour, `M${x - 3.4} 0V-13.4H${x + 3.4}V0Z`);
    fill(g, ink(0.5, 0.36, [150, 150, 164]), `M${x - 5.6} 0V-1.6H${x + 5.6}V0Z`);
  };
  const windowAt = (g: Pen, [x, y]: readonly [number, number], on: number) => {
    if (!light && on > 0) glow(g, x, y, 16, lamp, 0.3 * on);
    fill(g, frame, `M${x - 4.4} ${y - 5.6}H${x + 4.4}V${y + 5}H${x + 5.2}V${y + 6.2}H${x - 5.2}V${y + 5}H${x - 4.4}Z`);
    const pane = `M${x - 3.5} ${y - 4.7}H${x + 3.5}V${y + 4.6}H${x - 3.5}Z`;
    fill(g, unlit, pane);
    g.globalAlpha = on;
    fill(g, lit, pane);
    g.globalAlpha = 1;
    line(g, frame, 0.8, `M${x} ${y - 5}V${y + 4.6}M${x - 3.6} ${y - 1.4}H${x + 3.6}`);
  };
  /** A fir: three tiers, `high` tall. */
  const fir = (g: Pen, x: number, high: number, leans: number) => at(g, x, 0, leans, high / 30, () => {
    line(g, woodDark, 2, "M0 0V-6");
    fill(g, ink(0.7, 0.44, [74, 116, 122]), "M0 -30L5 -21H3L7.6 -13H5L10 -4H-10L-5 -13H-7.6L-3 -21H-5Z");
  });
  /** The light on its way from its window (0) to its place in the sky (1): a star already, with a thin tail until it is there. */
  const travels = (g: Pen, [x, y]: readonly [number, number], [sx, sy, size]: readonly [number, number, number], up: number, isHome: boolean, t: number) => {
    if (up <= 0) return;
    const tail = 1 - smooth((up - 0.8) / 0.2);
    const placeAt = (k: number) => [x + (sx - x) * smooth(k) + 9 * Math.sin(k * Math.PI), y + (sy - y) * k ** 1.4] as const;
    for (let i = 0; i < 6 && tail > 0; i++) {
      const [from, to] = [i, i + 1].map((step) => share(up + (isHome ? 0.026 : -0.026) * step));
      g.globalAlpha = (0.7 - i * 0.11) * tail;
      line(g, `rgb(${light ? [240, 176, 60] : gold})`, 1.3 - i * 0.16, `M${placeAt(from).join(" ")}L${placeAt(to).join(" ")}`);
    }
    g.globalAlpha = 1;
    star(g, [...placeAt(up), size * smooth(up / 0.1), "gold"], 1, t);
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          fill(g, pale, "M-330 0V-30L-290 -52L-262 -40L-214 -82L-184 -56L-160 -64L-118 -34L-84 -48L-44 -26L6 -44L40 -30L92 -50L128 -38L160 -46L230 -24V0Z");
          fill(g, near, "M-330 0V-14Q-250 -30 -170 -16Q-90 -30 -20 -13Q70 -26 130 -14Q190 -24 230 -12V0Z");
          fill(g, near, "M-214 -82L-224 -73L-217 -74.6L-211 -70L-206 -74L-200 -70.4Z");
        });
        ground(g);
        fir(g, 131, 34, 0);
        gable(g, clay, 24, 31, 26, 17, 47);
        door(g, 47, clay.deep);
        // The low one is seen from its long side.
        fill(g, straw.deep, "M112 -34V-43H118V-34ZM111 -44.6H119V-42.4H111Z");
        fill(g, straw.wall, "M92 0V-22H122V0Z");
        fill(g, straw.shade, "M92 -22H122V-18.4H92Z");
        fill(g, straw.tiles, "M89 -20.4L95 -37H119.6L125.6 -20.4Z");
        line(g, straw.deep, 0.7, "M93 -26.4H122M95 -31.6H120");
        // The tall one has a balcony, and flowers on it.
        gable(g, blue, 60, 34, 43, 19, 87);
        door(g, 85.4, wood);
        line(g, woodDark, 1.4, "M58.6 -25.6H95.4M58.6 -31.6H95.4");
        line(g, woodDark, 0.8, Array.from({ length: 12 }, (_, i) => `M${60 + i * 3.1} -31V-26`).join(""));
        for (const x of [64, 68, 86, 90.4]) oval(g, ink(0.9, 0.62, [214, 88, 92]), x, -32.4, 1.7);
        // The farm: its gable is of wood, and its firewood is under the window.
        gable(g, rose, 141, 45, 24, 25, 176);
        fill(g, ink(0.76, 0.46, [166, 122, 92]), "M142 -24L163.5 -44.4L185 -24Z");
        line(g, ink(0.86, 0.44, [128, 90, 68]), 0.7, "M150 -24V-31M156.6 -24V-37M163.5 -24V-43M170.4 -24V-37M177 -24V-31");
        door(g, 163.5, rose.deep);
        for (const [x, y] of [[147, -1.8], [150.6, -1.8], [154.2, -1.8], [148.8, -4.8], [152.4, -4.8]] as const) { oval(g, woodDark, x, y, 1.9); oval(g, wood, x, y, 1.3); }
      },
      moves: (g, t) => {
        const now = (t + LATE) % 60;
        smoke(g, 115, -45, t, 26);
        fir(g, 202, 25, 0.02 * Math.sin((t / 60) * TAU * 8));
        LIGHTS.forEach(({ window, star: place, out }, i) => {
          const home = EVENING + 0.7 * i;
          // How far this light is on its way, from its window to the sky.
          let [up, isHome] = [share((now - out) / FLIES) - share((now - home) / 1.6), now > home];
          if (i === THIRSTY.light) {
            up += share((now - THIRSTY.down) / FLIES) - share((now - THIRSTY.up) / 1.2);
            isHome ||= now > THIRSTY.up && now < THIRSTY.down;
          }
          windowAt(g, window, 1 - smooth(up / 0.12));
          travels(g, window, place, up, isHome, t);
        });
      },
    },
  };
};
