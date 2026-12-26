import type { MakeOwnPage } from "../../costume";
import { faces } from "../../faces";
import { elbow } from "../../joints";
import { TAU, haze, seeded, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import type { Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { quietPark } from "./quietPark";
import { smallTown } from "./smallTown";

const [HE, SHE, LAMP] = [4, 35, -46];
/** The hand that holds the umbrella, how far the umbrella leans over to her, and half its width. */
const [HAND, LEANS, HALF] = [{ x: 17.4, y: -30 }, 0.36, 37];
/** Seconds of every twenty: she sees his shoulder, looks at him, and pulls. When she looks along the street, it leans over again. */
const [SEES, LOOKS, PULLS, ALONG, BACK] = [4.6, 6.2, 7.6, 12.4, 6];
/** How long each half of her arm is. */
const ARM = 6.4;
/** The fine rain: from where to where, and how far to the side it goes for each step down. */
const [RAIN, SLANT] = [{ from: -104, to: 146, top: -98 }, -0.12];
const DROPS = (() => {
  const q = seeded(14);
  return Array.from({ length: 84 }, () => ({ x: RAIN.from + (RAIN.to - RAIN.from) * q(), begins: q(), rounds: 40 + Math.floor(q() * 12), long: 4 + q() * 4 }));
})();
/** The houses along the street: where each begins, how wide and how high it is. The rain has washed out all that is on them but the windows where somebody is still awake. The last one goes on late. */
const HOUSES = [[-226, 46, 66], [-150, 44, 80], [108, 40, 72], [150, 56, 84]] as const;
const WINDOWS = [[-214, -52], [-196, -24], [-138, -66], [-118, -30], [118, -58], [136, -26], [188, -44]] as const;
const LATE = { x: 158, y: -70, at: 23, long: 27 };
/** The top of the umbrella from its left end to its right one, seen from the hand. */
const DOME = Array.from({ length: 13 }, (_, i) => {
  const a = Math.PI * (1 + i / 12);
  return [Math.cos(a) * HALF, -37 + Math.sin(a) * 20] as const;
});

/** One topic: one umbrella for two. It always leans a little to her side, and one of his shoulders is wet. */
export const oneUmbrella: MakeOwnPage = (look) => {
  const { light } = look;
  const kit = quietPark(look);
  const { burns, ground, lampAt, ink, pick } = kit;
  const { skinOf, face, warmEdge } = faces(look, kit);
  const { behind, hint, pale } = smallTown(look);
  const [silk, silkDark] = [ink(0.96, 0.76, [212, 32, 62]), ink(0.96, 0.62, [168, 16, 46])];
  const [his, hers] = [skinOf("brown"), skinOf("light")];
  const [coat, wet] = [ink(0.84, 0.62, [118, 156, 132]), ink(0.92, 0.5, [44, 78, 84])];
  const [blue, scarf] = [ink(0.88, 0.64, [80, 122, 184]), ink(0.9, 0.74, [238, 190, 104])];
  // The edge of a sleeve, where it lies on a coat of the same cloth.
  const [coatDark, blueDark] = [ink(0.86, 0.54, [84, 118, 98]), ink(0.9, 0.52, [52, 86, 142])];
  const [white, grey] = [pick("#dcdce5", "#d8d4d8"), ink(0.7, 0.66, light ? [150, 146, 158] : [190, 186, 200])];
  const [trousers, shoe] = [ink(0.74, 0.46, [92, 92, 108]), ink(0.86, 0.4, [70, 62, 70])];
  const water = light ? "104,142,184" : "168,196,232";

  /** A window in the rain, when there is light in it: nothing has a hard edge there. */
  const farWindow = (g: Pen, x: number, y: number, much = 1) => {
    if (!burns) return;
    g.globalAlpha = much;
    if (!light) haze(g, x + 3, y + 4, 9, 10, 0, hint([255, 196, 116], 0.3), 0.6);
    fill(g, hint([255, 200, 120], light ? 0.42 : 0.5), `M${x} ${y}h6v8.4h-6Z`);
    g.globalAlpha = 1;
  };
  /** 57 high. One shoulder of his is out in the rain, and from there it runs down the sleeve. */
  const oldMan = (g: Pen, turn: number, up: number, open: number, smile: number, whistles: number) => {
    for (const x of [-4.6, 4.8]) oval(g, shoe, x, -0.6, 4.6, 2);
    fill(g, trousers, "M-7 -18H7L6.6 -1.6H1.2L0 -11L-1.2 -1.6H-6.6Z");
    const shape = "M-9.4 -13C-11 -24 -12 -36 -7.4 -39.4Q0 -42.6 7.4 -39.4C12 -36 11 -24 9.6 -13Z";
    fill(g, coat, shape);
    g.save();
    g.clip(new Path2D(shape));
    fill(g, wet, "M-14 -44H-1.6L-2.4 -33L-3.4 -28.4L-4.2 -34L-5.2 -33L-6 -22L-7 -30L-8 -30V-12H-14Z");
    g.restore();
    line(g, coatDark, 0.8, "M2 -38V-14");
    line(g, wet, 5.8, "M-8.6 -34Q-12.8 -26 -9.8 -19");
    oval(g, his.skin, -9.4, -17, 2.5, 2.7);
    at(g, 0.6, -48, 0.04 * turn, 1, () => {
      oval(g, white, -turn * 1.6, -2, 9.4, 8.8);
      const { x, wide, mouth, sights, y } = face(g, his, white, { turn, down: -1.2 * up, open, smile, lift: 1.2 * whistles });
      for (const eye of sights) {
        g.strokeStyle = pick("#6b4630", "#c8a272");
        g.lineWidth = 0.6;
        g.beginPath();
        g.ellipse(eye.x, y, 2.8 * eye.wide, 2.8, 0, 0, TAU);
        g.stroke();
      }
      // A beard round the chin, and what is left of the hair.
      fill(g, white, `M${x * 0.3 - 8.2} 2.4C${x * 0.3 - 8} 8 ${x * 0.7 - 4} 11.2 ${x * 0.7} 11.2C${x * 0.7 + 4.4} 11.2 ${x * 0.2 + 8} 8 ${x * 0.1 + 7.8} 4.4Q${x + 3.4} 5 ${x + 2.4} ${mouth - 1}Q${x} ${mouth - 2} ${x - 2.6} ${mouth - 1}Q${x - 4.4} 5.6 ${x * 0.3 - 8.2} 2.4Z`);
      if (whistles > 0.5) oval(g, kit.dark, x, mouth + 0.9, 1.1, 1.3);
      else line(g, kit.dark, 0.8, `M${x - 2.2 * wide} ${mouth + 0.6}Q${x} ${mouth + 0.6 + 1.7 * smile} ${x + 2.2 * wide} ${mouth + 0.6}`);
      at(g, -turn * 1.9, 0, 0, 1, () => fill(g, white, "M-8.6 -.6C-10.4 -8 -5.4 -11.2 .6 -10.9C6.8 -10.8 10 -7 8.6 -2C7.6 -5.6 4.6 -7.6 .6 -7.4C-4 -7.4 -7 -5 -8.6 -.6Z"));
      warmEdge(g, -1);
    });
  };
  /** 50 high. She looks up at him, or, with `scolds` at 1, very hard. */
  const oldWoman = (g: Pen, turn: number, up: number, scolds: number, lift: number, open: number) => {
    line(g, ink(0.7, 0.5, [150, 120, 112]), 3.4, "M-4 -12V-2M4 -12V-2");
    for (const x of [-4.6, 4]) oval(g, shoe, x, -0.6, 4, 2);
    fill(g, blue, "M-10 -10C-12.6 -22 -11.4 -31.6 -6.6 -34.4Q0 -37 6.6 -34.4C11.8 -31.6 13 -22 11 -10Q0 -7.6 -10 -10Z");
    line(g, blueDark, 6.4, "M8.8 -29.4Q14 -21 6.6 -17.6");
    line(g, blue, 5, "M8.8 -29.4Q14 -21 6.6 -17.6");
    oval(g, hers.skin, 5, -17.4, 2.4, 2.3);
    at(g, 0.8, -42.4, 0.1 * up * -turn, 1, () => {
      oval(g, grey, -turn * 7.4, -7.4, 4.6, 4.4);
      oval(g, grey, -turn * 1.4, -1.4, 9.8, 9.4);
      face(g, hers, grey, { turn, down: -1.3 * up, open, lift, smile: 1 - 1.5 * scolds });
      at(g, -turn * 1.9, 0, 0, 1, () => fill(g, grey, "M-9.6 .6C-11 -8 -5 -11.2 0 -11C5 -11.2 11 -8 9.6 .6C8.8 -3.4 5.4 -6 0 -7.6C-5.4 -6 -8.8 -3.4 -9.6 .6Z"));
    });
    line(g, scarf, 4, "M-5 -33.4Q0 -31 5.4 -33.4M-3 -31.6L-4.6 -24.6");
  };
  const umbrella = (g: Pen) => {
    line(g, pick("#7a5a48", "#6b5248"), 1.6, "M0 6V-37");
    const [[x0, y0], ...rest] = DOME;
    let top = `M${x0} ${y0}`;
    for (const [x, y] of rest) top += `L${x.toFixed(1)} ${y.toFixed(1)}`;
    const hem = [HALF * 0.5, 0, -HALF * 0.5, -HALF].map((x) => `Q${x + HALF * 0.25} -41 ${x} -37`).join("");
    fill(g, silkDark, `${top}${hem}Z`);
    // The two middle ones of its four parts catch the light.
    fill(g, silk, `M0 -57C-8 -55 -17 -48 ${-HALF * 0.5} -37Q${-HALF * 0.25} -41 0 -37Q${HALF * 0.25} -41 ${HALF * 0.5} -37C17 -48 8 -55 0 -57Z`);
    line(g, silkDark, 0.7, "M0 -57V-38");
    line(g, pick("#7a5a48", "#6b5248"), 1.6, "M0 -57V-60");
  };

  return {
    nothingFalls: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          g.globalAlpha = 0.6;
          for (const [x, wide, high] of HOUSES) {
            const thins = g.createLinearGradient(0, -high - 12, 0, 0);
            for (const [share, much] of [[0, 1], [0.5, 0.8], [1, 0]] as const) thins.addColorStop(share, `rgba(${pale.slice(4, -1)},${much})`);
            fill(g, thins, `M${x} 0V${-high}L${x + wide / 2} ${-high - 12}L${x + wide} ${-high}V0Z`);
          }
          g.globalAlpha = 1;
          for (const [x, y] of WINDOWS) farWindow(g, x, y);
        });
        ground(g);
        lampAt(g, LAMP);
      },
      moves: (g, t) => {
        const since = t % 20;
        farWindow(g, LATE.x, LATE.y, smooth((t - LATE.at) / 1.8) * (1 - smooth((t - LATE.at - LATE.long) / 1.8)));
        const middle = smooth((since - PULLS) / 1.1) * (1 - smooth((since - ALONG - 0.8) / BACK));
        const leans = LEANS * (1 - middle) + 0.012 * Math.sin((t / 60) * TAU * 14);
        const under = ([x, y]: readonly [number, number]) => [HAND.x + x * Math.cos(leans) - y * Math.sin(leans), HAND.y + x * Math.sin(leans) + y * Math.cos(leans)] as const;
        const dome = DOME.map(under);
        const [first, last] = [dome[0], dome[dome.length - 1]];
        // It rains everywhere but under the umbrella.
        g.save();
        const dry = dome.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join("");
        g.clip(new Path2D(`M-300 -140H300V1H-300Z${dry}L${last[0] - last[1] * SLANT} 1L${first[0] - first[1] * SLANT} 1Z`), "evenodd");
        for (const { x, begins, rounds, long } of DROPS) {
          const falls = ((t / 60) * rounds + begins) % 1;
          const y = RAIN.top + (4 - RAIN.top) * falls;
          const alpha = smooth((x - RAIN.from) / 60) * (1 - smooth((x - RAIN.to + 60) / 60)) * smooth(falls / 0.2);
          line(g, `rgba(${water},${0.7 * alpha})`, 0.7, `M${x + y * SLANT} ${y}l${-long * SLANT} ${-long}`);
        }
        g.restore();
        const [sees, scolds, along] = [momentOf(since, [SEES], 1.3, 0.4), momentOf(since, [LOOKS], 2.6, 0.4), momentOf(since, [ALONG], 6, 0.7)];
        const caught = momentOf(since, [LOOKS + 0.5], 3, 0.4);
        // He? He looks up at the sky: it must have been the wind.
        at(g, HE, 0, 0, 1, () => oldMan(g, 0.85 - 0.5 * along - 1.1 * caught, 2.3 * caught - 0.8 * (1 - along) * (1 - caught), blinks(t, 3), 1 - 0.6 * caught, caught));
        // Down at the shoulder, up at him; and later along the street, as if nothing had been.
        at(g, SHE, 0, 0, 1, () => oldWoman(g, -0.95 + 1.6 * along, 0.8 - 1.7 * sees - 0.6 * along, scolds, 1.4 * sees, blinks(t, 15)));
        // Drops jump off his shoulder as long as it is out in the rain, and one runs down to the elbow and falls.
        const out = smooth((0.4 - middle) / 0.4);
        for (const [i, [x, y]] of ([[-13.6, -33], [-11.4, -37.4], [-8.4, -40]] as const).entries()) {
          const jumps = ((t / 60) * 54 + i / 3) % 1;
          line(g, `rgba(${water},${0.95 * out * Math.sin(jumps * Math.PI)})`, 0.9, `M${HE + x - 2.6 * jumps} ${y - 3 * jumps}l-1.4 -1.2`);
        }
        const runs = ((t / 60) * 21) % 1;
        oval(g, `rgba(${water},${0.95 * smooth(runs / 0.2) * (1 - smooth((runs - 0.86) / 0.14))})`, HE - 13 + 1.4 * runs, -25 + 24 * runs ** 2, 1.1, 1.6);
        at(g, HAND.x, HAND.y, leans, 1, () => umbrella(g));
        for (const [cloth, wide] of [[coatDark, 6.8], [coat, 5.4]] as const) line(g, cloth, wide, `M${HE + 7.4} -35Q${HE + 13} -24 ${HAND.x - 1} ${HAND.y + 1.6}`);
        oval(g, his.skin, HAND.x, HAND.y, 3, 2.7);
        // Her arm lies in his, until her hand is needed at the umbrella.
        const pulls = momentOf(since, [PULLS - 0.5], 3, 0.6);
        const [px, py] = under([0, -9]);
        const [hx, hy] = [HE + 12 + (px - HE - 12) * pulls, -25.6 + (py + 25.6) * pulls];
        const [shoulder, wrist]: Place[] = [[SHE - 7.6, -30.4], [hx + 2, hy + 0.8]];
        const hersIn = `M${shoulder}L${elbow(shoulder, wrist, ARM, [0, 1])}L${wrist}`;
        for (const [cloth, wide] of [[blueDark, 6.4], [blue, 5]] as const) line(g, cloth, wide, hersIn);
        oval(g, hers.skin, hx, hy, 2.5, 2.4);
        // And two ends from which it drips.
        for (const [i, [x, y]] of [first, last].entries()) {
          const falls = ((t / 60) * 23 + i * 0.6) % 1;
          oval(g, `rgba(${water},${0.9 * (1 - smooth((falls - 0.8) / 0.2))})`, x, y + 1 + falls ** 2 * (-y - 2), 0.9, 1.3);
        }
      },
    },
  };
};
