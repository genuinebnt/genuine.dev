import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { TAU, haze, type Pen } from "../../look";
import { at, fill, line } from "../../pen";
import { momentOf } from "../../small";
import { PICTURE_LOOP } from "../../stage";
import { quietEve } from "./quietEve";

/** Where it stands, how high the step is, and how large it is. */
const [X, STEP, SIZE] = [50, 9, 1.86];
const MIDDLE = -STEP - 15.4 * SIZE;
/** Seconds of the minute at which it cannot help grinning. */
const GRINS = [4, 24, 44];
const FROM = GRINS[0] + 1.6;
/** The porch behind it, and where its chair rocks. */
const [PORCH, FLOOR, CHAIR] = [{ from: -330, corner: -158, to: -36, top: -78 }, -9, -96];

/** What was cut out of it: two eyes that are not quite alike, a nose and a mouth. `grins` is from 0 to 1. */
const cut = (grins: number) => {
  const [up, wide, low] = [2.2 * grins, 2.4 * grins, 2.6 * grins];
  return new Path2D(
    `M-20 ${-4 - up * 0.6}L-11 ${-18 + up}L-3.6 ${-5 - up * 0.6}Q-11.6 ${-2.4 - up * 2.4} -20 ${-4 - up * 0.6}Z` +
      `M4.6 ${-5 - up * 0.6}L12.4 ${-16.6 + up}L20 ${-5.6 - up * 0.6}Q12.4 ${-3 - up * 2.4} 4.6 ${-5 - up * 0.6}Z` +
      `M-2.8 3.4L.4 -2.6L3.4 3Z` +
      `M${-24 - wide} ${3 - up}Q-16 9.6 -10 ${10 - up * 0.2}L-9.6 15L-3.2 15.4L-3 ${10.8 - up * 0.2}Q12 11 ${24 + wide} ${2 - up}Q19 ${18 + low} 10.6 ${21 + low}L10 16.4L3.8 17L3.6 ${22.4 + low}Q-17 ${22 + low} ${-24 - wide} ${3 - up}Z`,
  );
};

/** Status: a child has cut its first pumpkin, and somebody has lit it. */
export const firstPumpkin: MakeOwnPage = (look) => {
  const { light } = look;
  const { eve, leaf, pick, ink, lamp, burns: isEvening, shine, pumpkin } = quietEve(look);
  const { pale, near, window, behind } = farAway(look, { day: [112, 104, 130], night: [152, 148, 184] });
  const [stone, stoneLight, stoneDark] = [pick("#bdb8c6", "#4d4b5e"), pick("#d6d2dc", "#615e73"), pick("#a19cae", "#3a394b")];
  const boot = ink(0.9, 0.72, [206, 78, 74]);

  const porch = (g: Pen) => {
    const { from, corner, to, top } = PORCH;
    fill(g, pale, `M${from} ${FLOOR}V${top}H${corner}V${FLOOR}Z`);
    fill(g, near, `M${from} ${FLOOR}H${to}V1H${from}ZM${from} ${top - 11}H${to - 18}L${to + 4} ${top - 1}V${top + 3}H${from}Z`);
    fill(g, isEvening ? window([255, 196, 104], 0.4) : near, "M-214 -32V-64H-184V-32Z");
    line(g, pale, 2.4, "M-199 -64V-32M-214 -49H-184");
    line(g, near, 3.2, `M${to - 6} ${top}V${FLOOR}M${corner} ${top}V${FLOOR}`);
  };
  /** Somebody has just got up from it. */
  const chair = (g: Pen, t: number) => {
    const rocks = 0.11 * Math.sin((t / 60) * TAU * 15);
    at(g, CHAIR + rocks * 44, FLOOR - 0.4, rocks, 1, () => line(g, near, 2, "M-19 -2.4Q0 2.6 19 -2.4M-11 -.4L-9 -17M11 -.4L9 -17M-11 -17H12M-9 -17L-15 -44M-15 -44Q-12 -46 -9 -44L-4 -17M-12 -37H-7.6M-10.6 -29H-6M10 -17V-25H-10"));
  };
  const step = (g: Pen) => {
    fill(g, stone, "M-28 -7V1H128V-7Z");
    fill(g, stoneLight, "M-17 -13.6H117L128 -6.4H-28Z");
    line(g, stoneDark, 0.7, "M-28 -6.2H128M22 -6V1M82 -6V1");
  };
  /** Whoever made it is small and has just gone in. */
  const boots = (g: Pen) => {
    for (const [x, turn] of [[98, 0], [110, -0.14]] as const) at(g, x, -9.4, turn, 1, () => {
      fill(g, boot, "M-3.4 -13H3V-4.4Q8.6 -4 8.6 0H-3.8Z");
      fill(g, ink(0.94, 0.8, [240, 160, 150]), "M-3.8 -14.6H3.4V-11.8H-3.8Z");
      line(g, ink(0.7, 0.5, [150, 50, 54]), 1, "M-3.8 -.2H8.6");
    });
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => porch(g));
        eve(g, [[178, 84, 0.9]], [], [-130, 200, 20]);
        step(g);
        pumpkin(g, X, -STEP + 0.6, SIZE, { n: 5, seed: 4 });
        boots(g);
        leaf(g, -6, -9.6, 1);
      },
      moves: (g, seconds) => {
        const t = (seconds + FROM) % PICTURE_LOOP;
        behind(g, () => chair(g, t));
        const wave = (times: number, shift = 0) => Math.sin((t / 60) * TAU * times + shift);
        // A real candle: it breathes, and now and then a draught catches it.
        const draught = momentOf(t, [15, 33, 53.4], 0.5, 0.2);
        const burns = 0.86 + 0.06 * wave(17) + 0.05 * wave(41, 1) + 0.03 * wave(97, 2) - 0.3 * draught;
        const leans = 0.1 * wave(13) + 0.07 * wave(37, 2) + 0.5 * draught;
        const opening = cut(momentOf(t, GRINS, 3.4, 0.9));
        shine(g, X, MIDDLE + 4, 54, 1.2 * burns);
        if (isEvening) haze(g, X, -STEP + 1, 62, 4.4, 0, `rgb(${light ? [255, 196, 96] : lamp})`, (light ? 0.5 : 0.7) * burns);
        at(g, X, MIDDLE, 0, 1, () => {
          const glows = g.createRadialGradient(0, 12, 3, 0, 6, 40);
          for (const [share, colour] of [[0, "255,248,206"], [0.4, "255,220,132"], [1, light ? "250,170,74" : "246,160,70"]] as const) glows.addColorStop(share, `rgb(${colour})`);
          g.save();
          g.clip(opening);
          g.fillStyle = glows;
          g.fillRect(-32, -24, 64, 54);
          g.fillStyle = `rgba(150,58,16,${Math.max(0, 0.9 - burns) * 1.1})`;
          g.fillRect(-32, -24, 64, 54);
          fill(g, "#fff3d8", "M-3.6 30V19.4H3.6V30Z");
          at(g, 0, 19, leans, 1, () => {
            const high = 9.6 * burns;
            fill(g, "#ff9d3a", `M-2.6 0C-4 ${-high * 0.5} -1 ${-high * 0.7} 0 ${-high * 1.16}C1 ${-high * 0.7} 4 ${-high * 0.5} 2.6 0Z`);
            fill(g, "#fffbe8", `M-1.5 0C-2.2 ${-high * 0.4} -.6 ${-high * 0.5} 0 ${-high * 0.8}C.6 ${-high * 0.5} 2.2 ${-high * 0.4} 1.5 0Z`);
          });
          // How thick the shell is shows at the lower edge of every opening.
          g.strokeStyle = light ? "rgb(212,112,44)" : "rgb(204,106,44)";
          g.lineWidth = 2.2;
          g.translate(-0.5, -0.5);
          g.stroke(opening);
          g.restore();
        });
      },
    },
  };
};
