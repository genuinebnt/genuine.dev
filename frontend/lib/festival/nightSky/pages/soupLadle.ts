import type { MakeOwnPage } from "../../costume";
import { TAU, glow, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { quietNight } from "./quietNight";

/** Where the ladle hangs on the line, and where the pot stands that it belongs to. */
const [HOOK, POT] = [{ x: 30, y: -84 }, 76];
/** The seven stars, counted from there: along the handle, and round the bowl. It hangs as they stand. */
const SEVEN = [[0.4, 7, 2.3], [8.4, 21, 2], [5.4, 33.4, 2], [3, 45.6, 1.8], [-8.2, 50.6, 2], [-7.4, 68.4, 2], [8.4, 70.4, 2.4]] as const;
/** Seconds of every twenty: the wind comes, the ladle swings and hangs still again; then the stars are counted, one after the other. */
const [WIND, STILL, NEXT] = [4, 13.4, 0.36];
/** The line sags between its two poles. */
const [LEFT, RIGHT] = [-66, 112];
const lineAt = (x: number) => -88 + 7 * Math.sin(((x - LEFT) / (RIGHT - LEFT)) * Math.PI);

/** Glossary: seven stars, and a soup ladle that hangs before them: it fits. */
export const soupLadle: MakeOwnPage = (look) => {
  const { light, ink, ground, star, shine, lamp, pale, near, behind, smoke, wood, woodDark, pick } = quietNight(look);
  const [enamel, enamelLight, inside, rim] = [ink(0.96, 0.74, light ? [36, 66, 142] : [58, 92, 176]), ink(0.9, 0.7, light ? [84, 122, 200] : [104, 142, 220]), ink(0.96, 0.6, light ? [24, 44, 104] : [36, 58, 124]), pick("#dfe5f2", "#c4cadc")];
  const [red, cloth, clothDark] = [ink(0.8, 0.6, [206, 92, 84]), ink(0.96, 0.62, light ? [250, 246, 240] : [160, 158, 176]), ink(0.6, 0.4, [170, 170, 190])];
  const [tin, tinDark] = [ink(0.62, 0.56, [142, 156, 182]), ink(0.8, 0.46, [104, 118, 148])];

  /** It hangs from its own bent end at 0, 0. */
  const ladle = (g: Pen) => {
    line(g, enamel, 2.6, "M-2.6 2.6A2.8 2.8 0 1 1 1.6 2.4L.4 7");
    line(g, enamel, 3.8, "M.4 6C5 11 9.4 15 8.4 22C7.4 30 4 36 3 46");
    line(g, enamelLight, 0.8, "M3 10C6 13 8.2 16.6 7.4 22C6.6 27 4.8 31 3.6 35");
    fill(g, enamel, "M3.4 43C-6 42 -12.4 49 -12.4 58.6C-12.4 69.4 -4 75 10 73.4Z");
    line(g, enamelLight, 1.2, "M-6.4 48.6C-10.4 53 -10.6 62 -7.6 66.4");
    // One looks a little into the bowl.
    at(g, 6.7, 58.2, -0.2, 1, () => {
      oval(g, rim, 0, 0, 4.2, 15.6);
      oval(g, inside, 0.2, 0, 2.8, 14.2);
    });
  };
  /** A cloth on two pegs, `wide` and `high`, and how the wind lifts its lower end. */
  const hangs = (g: Pen, x: number, wide: number, high: number, blows: number, wave: number, stripes: number) => {
    const [x2, y1, y2] = [x + wide, lineAt(x), lineAt(x + wide)];
    const low = (k: number) => [x + wide * k - 13 * blows - 2 * wave, y1 + (y2 - y1) * k + high * (1 - 0.16 * blows) + 1.6 * Math.sin(k * 6 + 3 * wave)] as const;
    const [a, b, c] = [low(0), low(0.5), low(1)];
    fill(g, cloth, `M${x} ${y1}L${x2} ${y2}Q${x2 + 2 * wave} ${y2 + high * 0.6} ${c[0]} ${c[1]}Q${b[0]} ${b[1] + 1.6} ${a[0]} ${a[1]}Q${x + 2 * wave} ${y1 + high * 0.6} ${x} ${y1}Z`);
    for (let i = 1; i <= stripes; i++) {
      const k = i / (stripes + 1);
      const [ex, ey] = low(k);
      line(g, red, 1.6, `M${x + wide * k} ${y1 + (y2 - y1) * k + 1}Q${x + wide * k + 2 * wave} ${y1 + high * 0.6} ${ex} ${ey - 1}`);
    }
    line(g, clothDark, 0.6, `M${x2} ${y2}Q${x2 + 2 * wave} ${y2 + high * 0.6} ${c[0]} ${c[1]}Q${b[0]} ${b[1] + 1.6} ${a[0]} ${a[1]}Q${x + 2 * wave} ${y1 + high * 0.6} ${x} ${y1}`);
    for (const px of [x + 2, x2 - 2]) line(g, wood, 1.8, `M${px} ${lineAt(px) - 2.2}v5`);
  };
  /** The pot on its small stove, and under it the flame: the one light. */
  const pot = (g: Pen, flicker: number) => {
    line(g, tinDark, 1.6, "M-13 1L-9 -8H9L13 1M-5 1V-3H5V1");
    fill(g, tinDark, "M-6 -4.6H6V-2.4H-6Z");
    fill(g, light ? "#f0a13c" : "#ffcf7a", `M-5 -4.6Q-4 ${-8 - flicker} -2.6 -5.4Q0 ${-11 - flicker} 2.4 -5.4Q4 ${-8.4 - flicker} 5 -4.6Z`);
    fill(g, tin, "M-14 -27H14V-14Q14 -9 9 -9H-9Q-14 -9 -14 -14Z");
    line(g, rim, 1.6, "M-14.6 -27H14.6");
    line(g, tinDark, 1.6, "M-14.4 -23H-18.6V-18.4H-14.4M14.4 -23H18.6V-18.4H14.4");
    // Its lid lies a little open.
    at(g, 1.6, -28.6, 0.1, 1, () => { fill(g, tin, "M-14 0Q-10 -5 0 -5.4Q10 -5 14 0Z"); oval(g, tinDark, 0, -6.6, 2, 1.6); });
  };
  /** Two thin ribbons of steam, which the wind takes along. */
  const steam = (g: Pen, t: number, blows: number) => {
    const thins = g.createLinearGradient(0, -34, 0, -66);
    for (const [share, alpha] of [[0, 0], [0.2, 1], [1, 0]] as const) thins.addColorStop(share, light ? `rgba(168,182,210,${0.8 * alpha})` : `rgba(206,214,236,${0.34 * alpha})`);
    g.strokeStyle = thins;
    g.lineCap = "round";
    for (const [x, wide, late] of [[POT - 10, 2.6, 0], [POT - 4, 1.8, 2.2]] as const) {
      g.lineWidth = wide;
      g.beginPath();
      for (let up = 0; up <= 32; up += 2) g.lineTo(x + (0.6 + up * 0.09) * Math.sin(up * 0.24 - (t / 60) * TAU * 16 + late) - blows * 0.03 * up * up, -34 - up);
      g.stroke();
    }
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          fill(g, pale, "M-330 0V-26L-280 -44L-246 -34L-196 -66L-168 -50L-142 -58L-96 -26L-40 -34L20 -18L96 -30L150 -20L196 -34L230 -22V0Z");
          fill(g, near, "M-330 0V-10Q-250 -20 -190 -12Q-80 -20 0 -9Q100 -16 150 -10Q200 -18 230 -9V0Z");
          for (const [x, high] of [[-178, 26], [-168, 36], [-160, 22], [-122, 30], [150, 24], [160, 38], [196, 28]] as const) fill(g, near, `M${x} ${-high - 8}L${x + high * 0.3} -8H${x - high * 0.3}Z`);
        });
        ground(g);
        for (const [x, lean] of [[LEFT, -0.04], [RIGHT, 0.05]] as const) at(g, x, 0, lean, 1, () => line(g, woodDark, 2.8, "M0 1V-91"));
      },
      moves: (g, t) => {
        const since = t % 20;
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const strong = [1, 0.7, 1.25][Math.floor(t / 20)];
        const blows = strong * smooth((since - WIND) / 1.4) * (1 - smooth((since - WIND - 2.6) / 3));
        const ago = since - WIND;
        // The wind takes it to the left; then it swings, less and less, until it hangs still.
        const swing = ago > 0 && since < STILL ? strong * 0.42 * smooth(ago / 2.2) * Math.cos((Math.max(ago, 1.4) - 1.4) * 2.5) * Math.exp(-Math.max(0, ago - 1.4) / 2.3) * (1 - smooth((since - STILL + 2) / 2)) : 0;
        smoke(g, -100, -20, t, 30);
        line(g, pick("#8d93a8", "#6a7188"), 0.9, `M${Array.from({ length: 19 }, (_, i) => LEFT - 3.4 + ((RIGHT - LEFT + 7.8) * i) / 18).map((x) => `${x} ${lineAt(x).toFixed(1)}`).join("L")}`);
        hangs(g, -56, 21, 34, blows, 0.4 * often(11), 3);
        hangs(g, -27, 17, 24, blows * 0.9, 0.4 * often(11, 0.8), 0);
        shine(g, POT, -14, 52, 0.95 + 0.05 * often(130));
        at(g, POT, 0, 0, 1, () => pot(g, 1.2 * often(130) + 0.8 * often(87)));
        steam(g, t, blows);
        at(g, HOOK.x, lineAt(HOOK.x), swing, 1, () => ladle(g));
        // The seven stand where they stand; as soon as it hangs still, it is their picture again.
        SEVEN.forEach(([x, y, size], i) => {
          const counted = since > STILL ? smooth((since - STILL - i * NEXT) / 0.3) : 1 - smooth((since - WIND) / 0.8);
          const flashes = since > STILL ? smooth((since - STILL - i * NEXT) / 0.25) * (1 - smooth((since - STILL - i * NEXT - 0.3) / 0.7)) : 0;
          const [sx, sy, big] = [HOOK.x + x, lineAt(HOOK.x) + y, 0.86 * size * (1 + 0.5 * flashes)];
          if (!light && flashes) glow(g, sx, sy, 12, lamp, 0.5 * flashes);
          star(g, light ? [sx, sy, big, "gold"] : [sx, sy, big], 0.45 + 0.55 * counted, t);
        });
      },
    },
  };
};
