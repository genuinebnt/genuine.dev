import type { MakeOwnPage } from "../../costume";
import { TAU, glow, haze, type Pen } from "../../look";
import { lamplight } from "../../lowSun";
import { mix } from "../../paint";
import { at, fill, line } from "../../pen";
import { PICTURE_LOOP } from "../../stage";
import { DAY_LAMP } from "../inks";
import { blinks, eyes } from "../../small";
import { quietSnow, type Fir } from "./quietSnow";

const STABLE = 22;
const WOOD: readonly Fir[] = [[STABLE - 40, 80, 0.42], [STABLE + 44, 70, 0.4], [STABLE - 112, 44, 0.5], [STABLE + 132, 40, 0.5], [STABLE - 84, 64, 0.85], [STABLE - 62, 42, 1], [STABLE + 78, 82, 0.85], [STABLE + 104, 54, 1], [STABLE + 160, 30, 0.8]];
/** Its doorway, where no flake lies on its brow. */
const DOORWAY = `M${STABLE - 17.4} 1 V-46.6 H${STABLE + 17.4} V1 Z`;
/** How often its nose glows in a minute: as slowly as somebody breathes who is asleep. */
const BREATHS = 10;
const NOSE = { x: 0, y: -27.4 };

/** Status: as long as the nose glows, all is well. */
export const redNose: MakeOwnPage = (look) => {
  const { light, tone } = look;
  const { white, drift, trees, roofSnow, warm } = quietSnow(look);
  const { burns } = lamplight(look, warm);
  const boards = tone(light ? 0.62 : 0.36, [134, 96, 70]);
  const seam = tone(light ? 0.8 : 0.24, [112, 78, 58]);
  const beam = tone(light ? 0.8 : 0.5, [122, 84, 60]);
  const fur = light ? "#a9794f" : "#8a6448";
  const pale = light ? "#ecd3b4" : "#cfae8c";
  const horn = light ? "#ecd3b4" : "#d2b48e";
  const coal = light ? "#2c3040" : "#1a1c26";

  const stable = (g: Pen) => {
    fill(g, boards, "M-35 1 V-44 L0 -72 L35 -44 V1 Z");
    line(g, seam, 0.5, "M-28 1 V-48 M-21.4 1 V-54 M21.4 1 V-54 M28 1 V-48 M-14 -50 V-60 M-7 -50 V-65 M0 -50 V-70 M7 -50 V-65 M14 -50 V-60");
    if (!light) glow(g, 0, -26, 58, warm, 0.34);
    const inner = g.createRadialGradient(0, -34, 2, 0, -30, 32);
    for (const [share, day, dusk, night] of [[0, "#6f5443", "#ffd98a", "#ffdc98"], [1, "#4f3b30", DAY_LAMP, "#c98a45"]] as const) inner.addColorStop(share, !burns ? day : light ? dusk : night);
    fill(g, inner, "M-17.4 0 V-46.6 H17.4 V0 Z");
    roofSnow(g, "M-42 -39 C-38 -46 -30 -52 -22 -59 C-12 -68 -6 -78 0 -78 C6 -78 12 -68 22 -59 C30 -52 38 -46 42 -39 C39 -36.4 35 -37.4 32 -40.4 C22 -48 10 -59 0 -67 C-10 -59 -22 -48 -32 -40.4 C-35 -37.4 -39 -36.4 -42 -39 Z", "M-42 -39 C-38 -46 -30 -52 -22 -59 C-12 -68 -6 -78 0 -78 C6 -78 12 -68 22 -59 C30 -52 38 -46 42 -39");
  };
  /** What is in front of the reindeer: the lower half of the door, and the frame round both. */
  const halfDoor = (g: Pen) => {
    fill(g, tone(light ? 0.74 : 0.46, [146, 104, 74]), "M-17 1 V-15 H17 V1 Z");
    line(g, beam, 1.6, "M-15.6 -13.4 L15.6 -.6 M15.6 -13.4 L-15.6 -.6");
    line(g, beam, 2, "M-17.6 1 V-46.6 M17.6 1 V-46.6 M-17 -15 H17");
    fill(g, white, "M-18 -15.6 C-12 -19 -4 -17.4 2 -17.8 C9 -18.4 14 -18.4 18 -15.6 Z");
  };
  /** Its head, 32 wide with its ears, looking at us over the door. Its eyes and its nose are drawn later. */
  const reindeer = (g: Pen) => {
    for (const side of [-1, 1]) {
      g.save();
      g.scale(side, 1);
      line(g, horn, 2.3, "M4 -45 C5 -53 14 -53 14.6 -65 M9.6 -53.4 C8.6 -57 6.6 -58.6 6 -63 M13.4 -57.6 C16.6 -58 19 -59.6 20 -63");
      fill(g, fur, "M6.4 -41.6 C10 -46.6 16 -46 18.4 -42.6 C16.4 -38 10.6 -36.6 7 -38.6 Z");
      fill(g, pale, "M9 -41 C11.6 -43.8 14.6 -43.8 16.4 -42.2 C14.8 -39.8 11.6 -38.8 9 -39.6 Z");
      g.restore();
    }
    fill(g, fur, "M-8 -26 L-11 -8 H11 L8 -26 Z");
    fill(g, fur, "M-8.6 -40 C-8.4 -49.4 8.4 -49.4 8.6 -40 C9 -35 9.4 -32 9.8 -27 C10.2 -18.6 5.4 -16 0 -16 C-5.4 -16 -10.2 -18.6 -9.8 -27 C-9.4 -32 -9 -35 -8.6 -40 Z");
    fill(g, pale, "M-8.6 -24.6 C-8.6 -30.6 -4.6 -32 0 -32 C4.6 -32 8.6 -30.6 8.6 -24.6 C8.6 -18.6 4.6 -17 0 -17 C-4.6 -17 -8.6 -18.6 -8.6 -24.6 Z");
    line(g, coal, 0.7, "M-3.4 -20.9 Q0 -18.4 3.4 -20.9");
  };

  return {
    nothingFalls: DOORWAY,
    beside: {
      view: (g) => {
        trees(g, WOOD);
        if (!light) haze(g, STABLE, 1, 54, 5, 0, `rgb(${warm})`, 0.34);
        at(g, STABLE, 0, 0, 1, () => {
          stable(g);
          reindeer(g);
          halfDoor(g);
        });
        for (const [dx, w, h] of [[-36, 26, 7], [36, 24, 6]] as const) drift(g, STABLE + dx, w, h);
      },
      moves: (g, t) => at(g, STABLE, 0, 0, 1, () => {
        const breath = 0.5 - 0.5 * Math.cos((t / PICTURE_LOOP) * TAU * BREATHS);
        if (!light) glow(g, NOSE.x, NOSE.y, 11 + 8 * breath, [255, 70, 60], 0.26 + 0.26 * breath);
        eyes(g, [[-4.6, -37], [4.6, -37]], 1.7, blinks(t), coal);
        // By day it has no halo, so its own red goes further down and up.
        const deep = light ? [182, 38, 42] : [214, 48, 48];
        g.fillStyle = `rgb(${mix(deep, [248, 78, 68], breath).map(Math.round).join()})`;
        g.beginPath();
        g.ellipse(NOSE.x, NOSE.y, 4.4, 3.8, 0, 0, TAU);
        g.fill();
        g.fillStyle = `rgba(255,255,255,${0.6 + 0.3 * breath})`;
        g.beginPath();
        g.ellipse(NOSE.x - 1.4, NOSE.y - 1.4, 1.1, 0.8, -0.5, 0, TAU);
        g.fill();
      }),
    },
  };
};
