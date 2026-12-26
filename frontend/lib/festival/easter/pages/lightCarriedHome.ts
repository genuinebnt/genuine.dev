import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { elbow } from "../../joints";
import { TAU, glow, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import type { Place } from "../../people";
import { skins } from "../../skins";
import { blinks, momentOf } from "../../small";
import { RIGHT } from "../../vista";
import { faces } from "./faces";
import { quietMeadow } from "./quietMeadow";

const [SMALL, TALL] = [26, 108];
/** Either half of their arms. */
const [SMALL_ARM, TALL_ARM] = [11, 12.5];
/** The middle of the hill far behind them. */
const AWAY = -132;
/** Seconds of every twenty: a gust comes, both stand still, and when the flame is up again they go on. The last is how long they take to slow down. */
const [GUST, STOPS, GOES, EASES] = [2.2, 2.6, 6.6, 0.6] as const;
/** How far they get in a second. What grows beside the way comes again after every `GAP`. */
const [PACE, GAP] = [20, 160] as const;
const [LIGHTS, HILL] = [9, [[14, -50], [58, -40], [18, -29], [88, -21], [56, -13], [146, -7]]] as const;

/** Status: the light of Easter night is carried home, round it one small hand. A larger one goes ahead, and waits when the wind comes. */
export const lightCarriedHome: MakeOwnPage = (look) => {
  const { light } = look;
  const { burns, lit, paints, daisy, grass, shine, ink, pick, lamp } = quietMeadow(look);
  const { brown } = skins(look);
  const face = faces(look);
  const { pale, near, hint, behind } = farAway(look, { day: [122, 126, 142], night: [152, 164, 190] });
  const hair = ink(0.92, 0.66, light ? [66, 50, 54] : [98, 78, 78]);
  const [coat, coatDark] = [ink(0.96, 0.82, [212, 66, 78]), ink(0.96, 0.7, [166, 42, 60])];
  const [cloak, cloakDark] = [ink(0.84, 0.64, light ? [78, 120, 130] : [98, 142, 152]), ink(0.88, 0.52, light ? [58, 94, 104] : [76, 112, 122])];
  const [boots, tights] = [ink(0.9, 0.66, light ? [110, 72, 58] : [142, 102, 86]), ink(0.88, 0.7, paints.y)];
  const brass = ink(0.92, 0.8, [204, 158, 76]);
  const [flame, core] = [pick("#f6a94a", "#ffb250"), "#fff2c0"];

  /** The white church on its hill, some cypresses, and the way that goes down from there. */
  const hill = (g: Pen) => {
    fill(g, pale, `M-330 1V-8Q${AWAY - 110} -10 ${AWAY - 70} -24C${AWAY - 50} -36 ${AWAY - 30} -48 ${AWAY} -50C${AWAY + 50} -52 ${AWAY + 86} -24 ${AWAY + 150} -12Q${AWAY + 250} -4 230 -9V1Z`);
    at(g, AWAY, 0, 0, 1, () => {
      fill(g, near, "M-26 -46V-66H0V-49ZM0 -48V-60H14V-49Z");
      fill(g, near, "M-24 -66C-24 -79 -2 -79 -2 -66ZM-14.6 -75V-79H-11.4V-75Z");
      fill(g, pale, "M4 -58V-66Q7 -70 10 -66V-58Z");
      line(g, near, 1.2, "M-13 -78V-88M-16.4 -84.6H-9.6");
      line(g, near, 1.4, `M${HILL.map((place) => place.join(" ")).join("L")}`);
    });
    for (const [x, y, h] of [[AWAY - 44, -36, 24], [AWAY - 35, -40, 30], [AWAY + 28, -48, 22], [160, -4, 34], [172, -4, 44], [186, -4, 30]]) fill(g, near, `M${x} ${y + 2}C${x - 5} ${y - h * 0.4} ${x - 2} ${y - h * 0.8} ${x} ${y - h}C${x + 2} ${y - h * 0.8} ${x + 5} ${y - h * 0.4} ${x} ${y + 2}Z`);
  };
  /** All those who are still on their way down, one after the other. */
  const others = (g: Pen, t: number) => at(g, AWAY, 0, 0, 1, () => {
    for (let i = 0; i < LIGHTS; i++) {
      const share = ((i + t / 30) % LIGHTS) / LIGHTS;
      const on = share * (HILL.length - 1);
      const [[x, y], [a, b]] = [HILL[Math.floor(on)], HILL[Math.floor(on) + 1]];
      g.globalAlpha = Math.min(1, share * 8, (1 - share) * 8);
      oval(g, hint([255, 200, 110], light ? 0.8 : 0.66), x + (a - x) * (on % 1), y + (b - y) * (on % 1) - 2.6, 1.7, 2.1);
      g.globalAlpha = 1;
    }
  });
  /** The grass beside the way, which stays behind while they walk. */
  const wayside = (g: Pen, walked: number) => {
    for (let i = -2; i < 3; i++) {
      const from = i * GAP + 60 - ((walked * PACE) % GAP);
      for (const [dx, h, what] of [[0, 5, 0], [23, 4, 1], [58, 6, 0], [84, 4, 0], [97, 5, 1], [131, 4.6, 0]] as const) {
        const x = from + dx;
        g.globalAlpha = Math.max(0, Math.min(1, (x + 250) / 90, (RIGHT - x) / 50));
        if (what) daisy(g, x, 1, h + 1, 2.3, () => 0.5, 0, 1);
        else line(g, `rgba(${grass},.7)`, 1, `M${x - 3} 0Q${x - 3} ${-h * 0.6} ${x - 4.6} ${-h}M${x} 0V${-h * 1.2}M${x + 3} 0Q${x + 3} ${-h * 0.6} ${x + 4.6} ${-h}`);
        g.globalAlpha = 1;
      }
    }
  };
  const path = (g: Pen) => {
    const across = g.createLinearGradient(-330, 0, RIGHT, 0);
    for (const [share, much] of [[0, 0], [0.4, 0.7], [0.86, 0.9], [1, 0.3]] as const) across.addColorStop(share, `rgba(${grass},${much * 0.66})`);
    fill(g, across, `M-330 1Q-160 -1.4 0 -1.8T${RIGHT} -1V1Z`);
  };

  /** Two legs under a hip `high` above the ground, `phase` how far they are in their step, `long` how long it is. Somebody who `turns` round has the toes of the foot behind to the back, and those of the other one to us. */
  const legs = (g: Pen, high: number, phase: number, long: number, width: number, own: string, turns = 0) => {
    for (const late of [Math.PI, 0]) {
      const [x, y] = [Math.cos(phase + late) * long, -Math.max(0, -Math.sin(phase + late)) * long * 0.5];
      line(g, own, width, `M${0.36 * x * turns} ${-high}L${x} ${y - 3}`);
      line(g, boots, width + 0.8, `M${x} ${y - 5}V${y - 2}H${x + 3.4 - (x < 0 ? 6.4 : 3) * turns}`);
    }
  };
  const burning = (g: Pen, size: number, lean: number, low: number) => at(g, 0, 0, lean, size, () => {
    g.scale(1 + 0.3 * low, 1 - 0.5 * low);
    fill(g, flame, "M0 0C-3.4 -.8 -3.6 -5 0 -11C3.6 -5 3.4 -.8 0 0Z");
    fill(g, core, "M0 -.8C-1.6 -1.4 -1.6 -3.4 0 -6.4C1.6 -3.4 1.6 -1.4 0 -.8Z");
  });
  /** A sleeve from the shoulder over its elbow, which hangs down, nearly to the hand. */
  const sleeve = (g: Pen, own: string, width: number, from: Place, to: Place, half: number) => {
    const [x, y] = elbow(from, to, half, [0, 1]);
    line(g, own, width, `M${from.join(" ")}L${x} ${y}L${x + (to[0] - x) * 0.84} ${y + (to[1] - y) * 0.84}`);
  };
  /** What the flame lights of a face that is turned to it. */
  const warm = (g: Pen, x: number, much: number) => {
    if (!light) glow(g, x, 6, 15, lamp, 0.55 * much);
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => hill(g));
        path(g);
      },
      moves: (g, seconds) => {
        behind(g, () => others(g, seconds));
        const often = (times: number, late = 0) => Math.sin((seconds / 60) * TAU * times + late);
        const t = seconds % 20;
        // They slow down before they stand still, and take a moment to get going again.
        const slows = (left: number) => (left > EASES ? left - EASES / 2 : (left * left) / (2 * EASES));
        const round = 20 - GOES + STOPS - EASES;
        // Sixteen in every twenty seconds, counted from where they stop: there both feet are on the ground, one before the other, and after a minute they and the grass are where they were.
        const walked = (16 / round) * (Math.floor(seconds / 20) * round - slows(Math.max(0, STOPS - t)) + slows(Math.max(0, t - GOES)));
        const goes = 1 - momentOf(t, [STOPS - 0.2], GOES - STOPS - 0.1, 0.3);
        const gust = momentOf(t, [GUST], 2.6, 0.35);
        const waits = momentOf(t, [STOPS + 0.1], 3.2, 0.6);
        const smiles = momentOf(t, [GUST + 3.3], 2.4, 0.4);
        const [small, tall] = [walked * TAU * 1.25, (walked * TAU * 7) / 16];
        const [bobs, sways] = [goes * Math.abs(Math.sin(small)) * 1.4, goes * Math.abs(Math.sin(tall)) * 1.6];
        const low = gust * (0.75 + 0.25 * often(170));
        const holds = [SMALL + 18.5, -14 - bobs] as const;
        wayside(g, walked);
        shine(g, holds[0], holds[1] - 14, 62 - 16 * low, 1 - 0.4 * low);

        // The tall one, with the lantern.
        at(g, TALL, 0, 0, 1, () => {
          legs(g, 22, tall, 5.4 + 3.6 * goes, 5, boots, waits);
          const blows = 3 * gust + 1.4 * often(33) * goes;
          at(g, 0, -sways, 0.03 * goes, 1, () => {
            // The arm with the lantern is the one on her far side. When she looks back her shoulders turn as well: then we see her from the front, and both of them.
            sleeve(g, cloakDark, 6, [3 + 5 * waits, -43], [21, -36], TALL_ARM);
            oval(g, brown.skin, 21, -36, 3);
            fill(g, cloak, `M${-12 - waits} -13C-13 -34 ${-9 - 3 * waits} -47 ${-3 - 2 * waits} -49H4C${10 + 2 * waits} -46 12 -32 12 -13Q0 -10 ${-14 - blows} -12Z`);
            line(g, cloakDark, 1, `M${4 - 7 * waits} -46Q${8 - 12 * waits} -30 ${7 - 11 * waits} -12`);
            at(g, 21, -34, 0.1 * goes * Math.sin(tall) + 0.16 * gust, 1, () => {
              line(g, brass, 1.1, "M-4.4 7C-5 0 5 0 4.4 7");
              fill(g, brass, "M-7 9L-3.4 5.4H3.4L7 9ZM-6.6 24H6.6V26.4H-6.6Z");
              fill(g, lit("#f3e6c6", "#f6c26a"), "M-5.6 9H5.6V24H-5.6Z");
              at(g, 0, 22, 0, 1, () => burning(g, 0.9, 0.05 * often(23), 0));
              line(g, brass, 1.1, "M-5.6 9V24M5.6 9V24");
            });
            at(g, 1, -58, -0.05 * waits, 1, () => {
              const turn = 0.8 - 1.5 * waits;
              // The plait gets to her other side behind her neck. Then the scarf.
              const long = Math.abs(1 - 2 * waits);
              line(g, hair, 5, `M${-3 + 9 * waits} 4Q${-12 - blows * (1 - waits) + 23 * waits} ${4 + 10 * long} ${-10 - 2 * blows * (1 - waits) + 19 * waits} ${4 + 22 * long}`);
              face(g, { ...brown, hair }, 10, turn, { open: blinks(t, 10.4), smile: 1, brows: 0.8 * waits * (1 - smiles) });
            });
            line(g, tights, 4.6, "M-6 -48.6Q1 -45 8 -48.6");
            const hangs = [-1 - 12 * waits - 4 * goes * Math.cos(tall), -20.6] as const;
            sleeve(g, cloakDark, 6, [-1 - 7 * waits, -43], hangs, TALL_ARM);
            oval(g, brown.skin, ...hangs, 2.8);
            line(g, tights, 3.6, `M-6 -48Q${-12 - blows} -45 ${-15 - 3 * blows} ${-41 - 2 * blows}`);
          });
        });

        // The small one takes nearly three steps where the tall one takes one, and looks at nothing but the flame.
        at(g, SMALL, 0, 0, 1, () => {
          legs(g, 16, small, 4 + 3 * goes, 4.2, tights);
          at(g, 0, -bobs, 0.05 * goes, 1, () => {
            fill(g, coat, `M-9.8 -13C-10.4 -22 -8 -29 -3 -30H4C9 -28 10.8 -22 10.4 -13Q0 -10.8 ${-10.8 - 2 * gust} -12.2Z`);
            line(g, coatDark, 0.9, "M3 -28Q5.8 -20 5.4 -12");
            for (const y of [-25, -20, -15]) oval(g, tights, 7.6, y, 1);
            at(g, 1, -39.4, 0.1 + 0.05 * gust - 0.12 * smiles, 1, () => {
              const blown = 2.4 * gust + 0.6 * often(29);
              fill(g, hair, `M-10 -4C-13 2 ${-13 - blown} 8 ${-11 - 2 * blown} 11C-6 12 0 10 0 4Z`);
              face(g, { ...brown, hair }, 10.4, 0.78 - 0.3 * smiles, { open: Math.min(blinks(t, 15), 1 - 0.3 * smiles), smile: 0.5 + smiles, says: 0.55 * momentOf(t, [GUST + 0.2], 2, 0.2), brows: 1.4 * gust }, () => warm(g, 9, 1 - 0.5 * low));
              line(g, coatDark, 2.4, "M-8.4 -7.6Q0 -13.4 8 -7.4");
            });
          });
        });
        // The candle with its collar of paper, and the hand that keeps the wind away.
        const [x, y] = holds;
        // Four fingers close together, seen from their edge, and the thumb: nearer when the wind comes. That arm goes behind the candle.
        const [px, py] = [x + 7.8 - 1.4 * gust, y - 9.6];
        sleeve(g, coatDark, 4.6, [SMALL + 6, -24.6 - bobs], [px, py + 2], SMALL_ARM);
        at(g, px, py, -0.12 - 0.22 * gust, 0.38, () => {
          fill(g, brown.skin, "M-4.6 5.4C-6 1 -5.4 -3 -4.4 -5L5 -4.4C6 -1 5 4 3.4 6.4Z");
          const all = [[-3, 10.4, -1.6], [-0.7, 12.4, -1.2], [1.6, 11.8, -0.4], [3.8, 9.2, 0.8]] as const;
          for (const [dx, long, bend] of all) line(g, brown.skin, 2.9, `M${dx} -3Q${dx + 0.9} ${-4 - long * 0.5} ${dx + bend} ${-4 - long}`);
          for (const [dx, long] of [[-1.85, 10.6], [0.45, 12], [2.7, 10.4]] as const) line(g, brown.shade, 0.9, `M${dx} -4.4Q${dx + 0.9} ${-4 - long * 0.5} ${dx - 0.9} ${-3.4 - long}`);
          line(g, brown.skin, 3.2, "M-3 1.6Q-7.4 -.4 -7.4 -5");
          // Only its edge has the light of the flame on it.
          if (burns) line(g, "rgba(255,206,130,.8)", 1.4, "M-4.5 -5Q-3.6 -10 -5.8 -14.4M-8.6 -4.8Q-8.6 -.4 -4.6 1.6");
        });
        fill(g, pick("#f6e6b8", "#f7e2b0"), `M${x - 1.5} ${y + 3}V${y - 9}H${x + 1.5}V${y + 3}Z`);
        fill(g, pick("#f4d3b4", "#f3dcc0"), `M${x - 4.6} ${y - 4.4}L${x - 2.4} ${y - 0.4}H${x + 2.4}L${x + 4.6} ${y - 4.4}Q${x} ${y - 3} ${x - 4.6} ${y - 4.4}Z`);
        sleeve(g, coatDark, 5, [SMALL + 1, -23.6 - bobs], [x, y + 2], SMALL_ARM);
        oval(g, brown.skin, x - 0.4, y + 2, 2.8, 2.6);
        at(g, x, y - 9, 0, 1, () => burning(g, 1.1, -0.7 * low + 0.09 * often(31) - 0.12 * goes, low * 0.8));

      },
    },
  };
};
