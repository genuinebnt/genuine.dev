import type { MakeOwnPage } from "../../costume";
import { TAU, glow, smooth, type Pen } from "../../look";
import { at, fill, line } from "../../pen";
import { momentOf } from "../../small";
import { birchWood } from "./birchWood";

/** How high the flake is when it has sunk as far as it is allowed to. */
const [LYNX, FLOATS] = [26, 66];
/** It blows every five seconds: the share of them the flake needs to go up, how far up that is, and where in them whoever opens the page comes in. */
const [EVERY, RISES, UP, FROM] = [5, 0.32, 14, 1.4];
/** The seconds of a minute at which an ear twitches. */
const TWITCHES = [8, 28, 48];

/** TIL: the first flake it ever saw. The young lynx blows it up again and again, and as long as it does the flake is there. By night there is no other light. */
export const oneFlake: MakeOwnPage = (look) => {
  const { light, tone } = look;
  const { wood, warm, pick } = birchWood(look);
  const [fur, dark, pale] = [pick("#cda273", "#a98562"), pick("#33292a", "#1a1619"), pick("#fbf1e2", "#dcd2c6")];
  const [spots, tuft] = [pick("#a67b54", "#7c5f48"), pick("#6b5449", "#574840")];

  /** Sitting up, without its head. Its feet are at 0, 0. */
  const body = (g: Pen) => {
    line(g, fur, 6, "M-13 -4 C-20 -3 -23 -7 -22 -12");
    line(g, tuft, 6, "M-22.4 -10.4 L-22 -12.6");
    fill(g, fur, "M-15 1 C-19 -10 -15 -22 -9 -28 H9 C15 -22 19 -10 15 1 Z");
    fill(g, pale, "M-7 -27 C-9 -18 -5 -11 0 -10 C5 -11 9 -18 7 -27 Z");
    line(g, spots, 2, "M-13 -11 h.4 M-11.4 -16.6 h.4 M12.6 -11 h.4 M11 -16.6 h.4 M-9 -6.4 h.4 M8.6 -6.4 h.4");
    fill(g, pale, "M-13 1 C-13.6 -4.6 -1.6 -4.6 -1.4 1 Z M1.4 1 C1.6 -4.6 13.6 -4.6 13 1 Z");
  };
  /** `near` is how close above its nose the flake is, and `blows` how much it blows. */
  const head = (g: Pen, twitch: number, near: number, blows: number) => {
    for (const side of [-1, 1]) at(g, side * 11, -10, side < 0 ? -twitch * 0.24 : 0, 1, () => {
      g.scale(side, 1);
      fill(g, fur, "M-7.6 2 C-6 -5 -1 -10.4 5 -13 C6.6 -7 6.4 0 4 5 Z");
      fill(g, pick("#f0d9c0", "#c4ab95"), "M-3.6 .4 C-2 -4 1 -7.4 4 -9 C4.8 -5 4.4 -1 3 2 Z");
      fill(g, tuft, "M2.8 -11.6 L7.6 -21 L6 -9.6 Z");
    });
    // The beard at its cheeks.
    fill(g, pick("#ecd3b4", "#cbb8a2"), "M-15 2 L-21 10 L-14.6 9 L-14 14.6 L-8 10 H8 L14 14.6 L14.6 9 L21 10 L15 2 Z");
    fill(g, fur, "M-17 0 C-17 -10 -9 -14 0 -14 C9 -14 17 -10 17 0 C17 8 9 12 0 12 C-9 12 -17 8 -17 0 Z");
    line(g, spots, 1.6, "M0 -12.6 V-9");
    fill(g, pale, "M-14.4 -4.4 C-13.6 -11 -4.6 -11 -2 -4 C-1 -1.4 1 -1.4 2 -4 C4.6 -11 13.6 -11 14.4 -4.4 C14 2 9 3 8.6 6 C8 10.4 4 12 0 12 C-4 12 -8 10.4 -8.6 6 C-9 3 -14 2 -14.4 -4.4 Z");
    // Both eyes look up at the flake, and squint when it comes close.
    for (const side of [-1, 1]) at(g, side * 7.6, -4, 0, 1, () => {
      fill(g, pick("#f2cd6c", "#e2bd62"), "M-4.8 0 a4.8 5 0 1 0 9.6 0 a4.8 5 0 1 0 -9.6 0");
      const [x, y] = [-side * (0.6 + 1.4 * near), -1.7];
      fill(g, dark, `M${x - 2.4} ${y} a2.4 2.8 0 1 0 4.8 0 a2.4 2.8 0 1 0 -4.8 0`);
      fill(g, "#ffffff", `M${x - 0.1} ${y - 1.3} a.8 .8 0 1 0 1.6 0 a.8 .8 0 1 0 -1.6 0`);
    });
    fill(g, pick("#b5685a", "#94564c"), "M-3 .6 Q0 -.8 3 .6 Q2 3.6 0 4 Q-2 3.6 -3 .6 Z");
    if (blows < 0.15) return line(g, tuft, 0.9, "M-3 7 Q-1.4 8.6 0 6.6 Q1.4 8.6 3 7");
    fill(g, tuft, `M${-2 * blows} 7.4 a${2 * blows} ${2.4 * blows} 0 1 0 ${4 * blows} 0 a${2 * blows} ${2.4 * blows} 0 1 0 ${-4 * blows} 0`);
  };
  /** The flake round 0, 0, 18 wide. */
  const flake = (g: Pen) => {
    let arms = "";
    for (let i = 0; i < 6; i++) {
      const [c, s] = [Math.cos((i / 6) * TAU), Math.sin((i / 6) * TAU)];
      const on = (far: number, aside: number) => `${c * far - s * aside} ${s * far + c * aside}`;
      arms += `M0 0 L${on(9, 0)} M${on(8, 2.6)} L${on(5.2, 0)} L${on(8, -2.6)}`;
    }
    line(g, light ? tone(0.98, [70, 122, 184]) : "#f4f8ff", 1.4, arms);
  };

  return {
    nothingFalls: true,
    beside: {
      view: (g) => {
        wood(g, [[-84, 50, 0.6], [-70, 72, 0.8], [-52, 60, 0.7]], 2);
        at(g, LYNX, 0, 0, 1, () => body(g));
      },
      moves: (g, t) => {
        const share = ((t + FROM) / EVERY) % 1;
        const up = smooth(share / RISES) * (1 - smooth((share - RISES) / (1 - RISES)));
        const blows = smooth(share / 0.05) * (1 - smooth((share - 0.24) / 0.08));
        const sways = Math.sin((t / 60) * TAU * 6);
        if (!light) glow(g, LYNX + sways * 2, -FLOATS + 9 - UP * up * 0.6, 29, warm, 0.6);
        at(g, LYNX, -37 + up * 0.8, 0.02 * sways, 1, () => head(g, momentOf(t, TWITCHES, 0.1, 0.14), 1 - up, blows));
        at(g, LYNX + sways * 2, -FLOATS - UP * up, 0.5 * Math.sin((t / 60) * TAU * 4), 1, () => flake(g));
      },
    },
  };
};
