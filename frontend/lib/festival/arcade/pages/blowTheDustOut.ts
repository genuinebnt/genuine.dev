import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { dithered } from "../pixels";
import { FLOOR, arm, between, chance, cellPens, head, neckOf, trunk, type Build, type Figure, type Pose } from "./cells";

const [CHILD, CONSOLE, SET] = [16, 36, 84] as const;
/** The glass of the window over the bed, in cells. */
const WINDOW = { x: -72, y: -44, w: 36, h: 26 } as const;
/** Three times a minute: the dust thins out, a sneeze is held back, in with it, a heart comes on; it goes out, out with it, a deep breath, and one blows. */
const TURN = 20;
const [SNEEZE, PUTS, IN, LIT, GOES_OUT, TAKES, BACK, BREATH, BLOWS] = [3.6, 6, 7.4, 8.2, 15, 15.8, 17.4, 17.8, 19] as const;
const HEART = [".xx.xx.", "xxxxxxx", "xxxxxxx", ".xxxxx.", "..xxx..", "...x..."];

/** The balls a cloud of dust is made of, in shares of its size: where, and how large. */
const PUFFS = [[-0.62, 0.1, 0.62], [-0.2, -0.38, 0.78], [0.34, -0.2, 0.82], [0.72, 0.18, 0.56], [0.1, 0.42, 0.66], [-0.4, 0.46, 0.5]] as const;

const HAIR = [
  "...h..h.......",
  "..hhhhhhh.h...",
  ".hhlhhhhhhhh..",
  ".hlhhhhhhhhhh.",
  "hhhhhhhhhhhhh.",
  "hhhhhhh.hh.hh.",
  "hhhhh....h....",
  ".hhh..........",
  ".hhh..........",
  "..h...........",
];

/** TIL: when it will not run one takes the cartridge out and blows into it. Nobody knows why that helps. */
export const blowTheDustOut: MakeOwnPage = (look) => {
  const pens = cellPens(look);
  const { ink, ramps, ramp, figure, cell, onSheet, behind, boards, lampOf } = pens;
  const far = pens.far({ day: [142, 130, 140], night: [136, 136, 176] });
  const lamp = lampOf([150, 214, 255]);
  const pyjama = ramp("#7fb0dc", "#7aa6d4");
  const sock = ramps.white;
  const dust = look.light ? ["#ebe7e2", "#d9d3cc", "#c3bcb3"] : ["#b9b1c0", "#978fa0", "#6f687c"];
  const build: Build = { trunk: [5, 5.4], leg: 4.4, arm: 5, legThick: 4, armThick: 3, coat: pyjama, sleeve: pyjama, trousers: pyjama, shoe: sock, hand: ramps.skin, shoulders: 4, hips: 3 };

  /** Where the near hand is: before the mouth, or at the slot of the console. */
  const HAND = waypoints([[0, 10, -15], [SNEEZE, 10, -15], [SNEEZE + 0.5, 11, -9], [PUTS, 11, -9], [IN, CONSOLE - CHILD, -11], [IN + 0.4, CONSOLE - CHILD, -8], [LIT + 1, 8, -5], [TAKES - 0.5, 8, -5], [TAKES + 0.3, CONSOLE - CHILD, -8], [TAKES + 0.6, CONSOLE - CHILD, -12], [BACK, 10, -15]]);

  const cartridge = (f: Figure, x: number, y: number) => {
    f.box(x - 3, y - 6, 8, 8, ramps.grey);
    f.dot(x - 2, y - 5, ramps.rose.mid, 6, 3);
    f.dot(x - 1, y - 5, ramps.gold.lit, 2, 2);
    f.dot(x - 1, y + 1, ramps.grey.line, 4, 1);
  };
  const child = (f: Figure, u: number, t: number) => {
    const holds = u < IN + 0.2 || u > TAKES + 0.3;
    const [handX, handY] = HAND(u);
    const reach = smooth((handX - 11) / 8);
    const puff = Math.max(smooth((u - BREATH) / 0.9) * (u < 20.1 ? 1 : 0), u < 1.2 ? 1 - smooth((u - 0.6) / 0.6) : 0);
    const sneeze = momentOf(u, [SNEEZE], 1.7, 0.3);
    const joy = momentOf(u, [LIT + 2.4], GOES_OUT - LIT - 3, 0.5);
    const lean = Math.round(8 * reach - 2 * smooth((u - BREATH) / 0.8) * (1 - smooth((u - BLOWS) / 0.3)));
    const hop = joy > 0.5 ? Math.round(Math.abs(Math.sin(u * 5))) : 0;
    // The console is as far away as one hand reaches. The other one stays on a knee.
    const further = between([handX - 6, handY + 1], [6, -4], reach);
    const pose: Pose = { hip: [0, -5 - hop], feet: [[0, 0], [0, 0]], lean, hands: [[further[0] - 12 * joy, further[1] - 12 * joy], [handX + 2 * joy, handY - 12 * joy]] };
    // It sits on the floor with its legs crossed.
    f.limb([[-5, -3], [4, -2], [9, -1]], 4, pyjama);
    f.box(8, -3, 4, 3, sock);
    f.limb([[5, -3], [-3, -2], [-8, -1]], 4, pyjama);
    f.box(-12, -3, 4, 3, sock);
    if (sneeze <= 0.1) arm(f, build, pose, 0, 1);
    trunk(f, build, pose);
    f.bare(() => {
      for (const [x, y] of [[-3, -8], [1, -11], [2, -6], [-1, -5]] as const) f.dot(x + Math.round(lean * 0.6), y - hop, ramps.white.lit);
    });
    const [nx, ny] = neckOf(build, pose);
    const [hx, hy] = [nx + 1 + Math.round(reach), ny + 1 + (sneeze > 0.3 ? Math.round(Math.sin(u * 30)) : 0)];
    head(f, hx, hy, ramps.skin, { hair: HAIR, over: 4, inks: { h: ramps.fur.dark, l: ramps.fur.mid }, open: blinks(t, 12.4) * (1 - sneeze) * (puff > 0.7 && u < 1 ? 0 : 1), mouth: joy > 0.3 ? ramps.red.mid : ramps.red.dark, line: ink.edge });
    if (joy > 0.4) f.bare(() => f.dot(hx + 1, hy - 2, ramps.red.dark, 4, 2));
    // Cheeks as round as they get.
    if (puff > 0.15) {
      const blush = { ...ramps.skin, mid: ramps.rose.mid, lit: ramps.skin.lit, dark: ramps.rose.mid };
      f.ball(hx + 4, hy - 2, 2 + 1.8 * puff, 1.8 + 1.6 * puff, blush);
      f.dot(hx + 7 + puff, hy - 2, ramps.red.dark, 1, 2);
    }
    if (holds) cartridge(f, Math.round(handX) + 1, Math.round(handY));
    arm(f, build, pose, 1, 1);
    if (sneeze > 0.1) arm(f, build, { ...pose, hands: [[-2 + (hx + 6) * sneeze, -6 + (hy + 4) * sneeze], pose.hands[1]] }, 0, 1);
  };

  const consoleBox = (f: Figure) => {
    f.box(-8, -6, 18, 6, ramps.grey);
    f.dot(-6, -4, ramps.grey.line, 14, 1);
    f.dot(6, -2, ramps.red.mid, 2, 1);
    f.limb([[10, -2], [30, -1], [35, -2]], 1, ramps.iron);
  };
  const set = (f: Figure) => {
    f.limb([[-2, -27], [-9, -35]], 1, ramps.iron);
    f.limb([[2, -27], [8, -36]], 1, ramps.iron);
    for (const x of [-10, 8]) f.box(x, -5, 3, 5, ramps.wood);
    f.box(-15, -28, 30, 23, ramps.wood, true);
    f.box(-12, -25, 19, 17, { ...ramps.iron, mid: "#2a3038", lit: "#3a434d", dark: "#1e232a" }, true);
    for (const y of [-23, -19]) f.box(10, y, 3, 2, ramps.gold);
    f.bare(() => {
      for (const y of [-14, -12, -10]) f.dot(10, y, ramps.wood.dark, 3, 1);
    });
  };
  /** What is on the screen: nothing, a flicker, and then a heart, cell by cell. */
  const picture = (f: Figure, u: number) => {
    const on = smooth((u - LIT) / 0.3) * (1 - smooth((u - GOES_OUT) / 0.6));
    const flickers = Math.floor(u * 8);
    // Without a cartridge there is only snow on it.
    for (let y = 0; y < 15; y++)
      for (let x = 0; x < 17; x++) {
        const grain = chance(x + flickers * 3, y + flickers * 7);
        f.dot(x - 11, y - 24, dithered(x, y, on) ? ((x + y) % 9 === 0 ? "#2f6c9c" : "#285d8a") : grain > 0.86 ? "#8c98a8" : grain > 0.6 ? "#4c5664" : "#333c48");
      }
    const cells = HEART.flatMap((row, y) => [...row].flatMap((c, x) => (c === "x" ? [[x, y] as const] : [])));
    const there = u < GOES_OUT ? Math.floor(((u - LIT - 0.5) / 3) * cells.length) : Math.ceil((1 - (u - GOES_OUT) / 0.7) * cells.length);
    const beat = Math.round(0.5 + 0.5 * Math.sin(u * 5)) * (u > LIT + 3.5 ? 1 : 0);
    cells.slice(0, Math.max(0, there)).forEach(([x, y]) => f.dot(x * 2 - 9, y * 2 - 22 - beat, y < 1 || x < 1 ? "#ff9aa8" : "#ef5468", 2, 2));
  };

  /** The dust, larger than whoever blew it out: thick at first, and then only single cells. */
  const cloud = (u: number) => {
    const age = u > BLOWS ? u - 20 : u;
    if (age < -1 || age > 5.5) return;
    const grown = smooth((age + 1) / 1);
    const thin = smooth((age - 0.6) / 4.6);
    const [cx, cy] = [41 + 9 * grown + 3 * thin, -24 - 5 * thin];
    const [rx, ry] = [5 + 13 * grown + 6 * thin, 4 + 11 * grown + 4 * thin];
    const lobes = PUFFS.map(([x, y, r]) => [cx + x * rx, cy + y * ry, r * ry] as const);
    const drifts = Math.floor(age * 1.5);
    for (let y = Math.ceil(cy - ry * 1.3); y < Math.min(-10, cy + ry * 1.3); y++)
      for (let x = Math.ceil(cx - rx * 1.3); x < cx + rx * 1.3; x++) {
        const [near, shade] = lobes.reduce<readonly [number, number]>((best, [lx, ly, r]) => {
          const inside = 1 - Math.hypot(x - lx, y - ly) / r;
          return inside > best[0] ? [inside, (0.5 * (x - lx) + 0.85 * (y - ly)) / r] : best;
        }, [0, 0]);
        if (near <= 0 || chance(x - drifts, y + drifts) > Math.min(1, near * 2.6) * (1 - thin)) continue;
        const rough = shade + 0.3 * (chance(y, x) - 0.5);
        cell(x, y, dust[rough < -0.42 ? 0 : rough > 0.36 ? 2 : 1]);
      }
  };

  const { x: wx, y: wy, w, h } = WINDOW;
  const glass = `M${wx * 2} ${wy * 2}h${w * 2}v${h * 2}h${-w * 2}Z`;
  return {
    isInside: true,
    beside: {
      view(g) {
        far.dusk(g, glass, [wy * 2, (wy + h) * 2]);
        onSheet(g, (pen) => {
          behind(pen, () => {
            // Roofs with their aerials, seen from a bed under one of them.
            for (const [x, top, wide] of [[wx, -27, 13], [wx + 12, -30, 11], [wx + 24, -25, 12]] as const) {
              cell(x, top, far.near, wide, wy + h - top);
              for (let k = 1; k < 4; k++) cell(x + k * 2, top - k, far.near, wide - k * 4);
            }
            for (const [x, top] of [[wx + 5, -38], [wx + 30, -34]] as const) {
              cell(x, top, far.near, 1, 9);
              cell(x - 2, top + 1, far.near, 5);
              cell(x - 1, top + 3, far.near, 3);
            }
            cell(wx + 26, -22, far.window([255, 206, 130], 0.45), 3, 3);
            for (const [dx, dy, ww, hh] of [[-2, -2, w + 4, 2], [-2, h, w + 4, 2], [-2, 0, 2, h], [w, 0, 2, h], [w / 2 - 1, 0, 2, h], [-5, h + 2, w + 10, 2]] as const) cell(wx + dx, wy + dy, far.near, ww, hh);
          });
          boards();
          figure(SET, FLOOR, set);
        });
      },
      moves(g, t) {
        onSheet(g, (pen: Pen) => {
          const u = t % TURN;
          // One aerial turns: its arms grow short and long again.
          const arms = Math.round(4 * Math.cos((t / 60) * TAU * 4));
          cell(wx + 18, -40, far.near, 1, 9);
          cell(wx + 18 + Math.min(0, arms), -39, far.near, Math.abs(arms) + 1);
          cell(wx + 18 - Math.max(0, arms), -39, far.near, Math.abs(arms) + 1);
          cell(wx + 18 - Math.abs(Math.round(arms * 0.6)), -37, far.near, 2 * Math.abs(Math.round(arms * 0.6)) + 1);
          const on = smooth((u - LIT) / 0.5) * (1 - smooth((u - GOES_OUT) / 0.7));
          lamp.halo(pen, SET - 2, -19, 34, 0.3, 0.5 + 0.5 * on, true);
          figure(SET, FLOOR, (f) => picture(f, u));
          figure(CONSOLE, FLOOR, (f) => {
            if (u > IN && u < TAKES + 0.4) cartridge(f, 0, Math.round(-6 + 2 * smooth((u - IN) / 0.4) * (1 - smooth((u - TAKES) / 0.4))));
            consoleBox(f);
          });
          figure(CHILD, FLOOR, (f) => child(f, u, t));
          cloud(u);
        });
      },
    },
  };
};
