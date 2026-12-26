import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { TAU, glow, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { skins } from "../../skins";
import { blinks, momentOf } from "../../small";
import { RIGHT } from "../../vista";
import { faces } from "./faces";
import { quietMeadow } from "./quietMeadow";

const [SMALL, TALL] = [26, 108];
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

  /** Two legs under a hip `high` above the ground, `phase` how far they are in their step, `long` how long it is. */
  const legs = (g: Pen, high: number, phase: number, long: number, width: number, own: string) => {
    for (const late of [Math.PI, 0]) {
      const [x, y] = [Math.cos(phase + late) * long, -Math.max(0, -Math.sin(phase + late)) * long * 0.5];
      line(g, own, width, `M0 ${-high}L${x} ${y - 3}`);
      line(g, boots, width + 0.8, `M${x} ${y - 5}V${y - 2}H${x + 3.4}`);
    }
  };
  const burning = (g: Pen, size: number, lean: number, low: number) => at(g, 0, 0, lean, size, () => {
    g.scale(1 + 0.3 * low, 1 - 0.5 * low);
    fill(g, flame, "M0 0C-3.4 -.8 -3.6 -5 0 -11C3.6 -5 3.4 -.8 0 0Z");
    fill(g, core, "M0 -.8C-1.6 -1.4 -1.6 -3.4 0 -6.4C1.6 -3.4 1.6 -1.4 0 -.8Z");
  });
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
        // Sixteen a round: after a minute their feet and the grass are where they were.
        const walked = (16 / round) * (Math.floor(seconds / 20) * round + STOPS - EASES / 2 - slows(Math.max(0, STOPS - t)) + slows(Math.max(0, t - GOES)));
        const goes = 1 - momentOf(t, [STOPS - 0.2], GOES - STOPS - 0.1, 0.3);
        const gust = momentOf(t, [GUST], 2.6, 0.35);
        const waits = momentOf(t, [STOPS + 0.3], 3.1, 0.4);
        const smiles = momentOf(t, [GUST + 3.3], 2.4, 0.4);
        const [small, tall] = [walked * TAU * 1.25, walked * TAU * 0.5];
        const [bobs, sways] = [goes * Math.abs(Math.sin(small)) * 1.4, goes * Math.abs(Math.sin(tall)) * 1.6];
        const low = gust * (0.75 + 0.25 * often(170));
        const holds = [SMALL + 21, -23 - bobs] as const;
        wayside(g, walked);
        shine(g, holds[0], holds[1] - 15, 62 - 16 * low, 1 - 0.4 * low);

        // The tall one, with the lantern.
        at(g, TALL, 0, 0, 1, () => {
          legs(g, 22, tall, 3 + 6 * goes, 5, boots);
          const blows = 3 * gust + 1.4 * often(33) * goes;
          at(g, 0, -sways, 0.03 * goes, 1, () => {
            fill(g, cloak, `M-12 -13C-13 -34 -9 -47 -3 -49H4C10 -46 12 -32 12 -13Q0 -10 ${-14 - blows} -12Z`);
            line(g, cloakDark, 1, "M4 -46Q8 -30 7 -13");
            line(g, cloakDark, 6, "M1 -42Q8 -34 19 -36");
            oval(g, brown.skin, 21, -36, 3);
            at(g, 21, -34, 0.1 * goes * Math.sin(tall) + 0.16 * gust, 1, () => {
              line(g, brass, 1.1, "M-4.4 7C-5 0 5 0 4.4 7");
              fill(g, brass, "M-7 9L-3.4 5.4H3.4L7 9ZM-6.6 24H6.6V26.4H-6.6Z");
              fill(g, lit("#f3e6c6", "#f6c26a"), "M-5.6 9H5.6V24H-5.6Z");
              at(g, 0, 22, 0, 1, () => burning(g, 0.9, 0.05 * often(23), 0));
              line(g, brass, 1.1, "M-5.6 9V24M5.6 9V24");
            });
            at(g, 1, -58, -0.05 * waits, 1, () => {
              const turn = 0.8 - 1.66 * waits;
              // The plait, and the scarf round the neck.
              line(g, hair, 5, `M${-3 + 6 * waits} 4Q${-12 - blows + 12 * waits} 14 ${-10 - 2 * blows + 14 * waits} 26`);
              face(g, { ...brown, hair }, 10, turn, { open: blinks(t, 10.4), smile: 1, brows: 0.8 * waits * (1 - smiles) });
            });
            line(g, tights, 4.6, "M-6 -48.6Q1 -45 8 -48.6");
            line(g, tights, 3.6, `M-6 -48Q${-12 - blows} -45 ${-15 - 3 * blows} ${-41 - 2 * blows}`);
          });
        });

        // The small one takes two steps and a half where the tall one takes one, and looks at nothing but the flame.
        at(g, SMALL, 0, 0, 1, () => {
          legs(g, 13, small, 2 + 4.6 * goes, 4.2, tights);
          at(g, 0, -bobs, 0.05 * goes, 1, () => {
            fill(g, coat, `M-10 -8C-11 -20 -8 -29 -3 -30H4C9 -28 11 -20 10.6 -8Q0 -5.6 ${-11 - 2 * gust} -7Z`);
            line(g, coatDark, 0.9, "M3 -28Q6 -18 5.4 -7");
            for (const y of [-23, -17, -11]) oval(g, tights, 7.6, y, 1);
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
        line(g, coatDark, 5.4, `M${SMALL + 2} ${y - 1}Q${x - 10} ${y + 7} ${x - 3} ${y + 3}`);
        fill(g, pick("#f6e6b8", "#f7e2b0"), `M${x - 1.7} ${y + 4}V${y - 11}H${x + 1.7}V${y + 4}Z`);
        fill(g, pick("#f4d3b4", "#f3dcc0"), `M${x - 6} ${y - 5}L${x - 3} ${y}H${x + 3}L${x + 6} ${y - 5}Q${x} ${y - 3} ${x - 6} ${y - 5}Z`);
        oval(g, brown.skin, x - 0.6, y + 3, 3.4, 3);
        at(g, x, y - 11, 0, 1, () => burning(g, 1.3, -0.8 * low + 0.09 * often(31) - 0.12 * goes, low * 0.8));
        // Four fingers close together, seen from their edge, and the thumb: nearer when the wind comes.
        const [px, py] = [x + 15 - 2.6 * gust, y + 1];
        line(g, coatDark, 5.4, `M${SMALL + 5} ${y - 1}Q${x + 2} ${y + 11} ${px - 0.6} ${py + 5}`);
        at(g, px, py, -0.12 - 0.22 * gust, 0.76, () => {
          fill(g, brown.skin, "M-4.4 4.4C-5.6 1 -5 -3 -4 -5L4.4 -4.4C5.4 -1 4.6 3 3 5Z");
          for (const [i, [dx, long, bend]] of ([[-3, 12.4, -1.6], [-0.7, 14.6, -1.2], [1.6, 13.8, -0.4], [3.8, 11, 0.8]] as const).entries()) {
            if (burns && i) line(g, "rgb(214,74,42)", 1.1, `M${dx - 1.15} -5Q${dx - 0.6} ${-5 - long * 0.5} ${dx - 1.15 + bend} ${-3.6 - long}`);
            line(g, brown.skin, 2.5, `M${dx} -3Q${dx + 0.9} ${-4 - long * 0.5} ${dx + bend} ${-4 - long}`);
          }
          if (burns) for (const [dx, long] of [[-1.85, 12.6], [0.45, 14], [2.7, 12.4]] as const) line(g, "rgba(226,84,48,.85)", 0.8, `M${dx} -4.4Q${dx + 0.9} ${-4 - long * 0.5} ${dx - 0.9} ${-3.4 - long}`);
          else for (const [dx, long] of [[-1.85, 12.6], [0.45, 14], [2.7, 12.4]] as const) line(g, brown.shade, 0.5, `M${dx} -4.4Q${dx + 0.9} ${-4 - long * 0.5} ${dx - 0.9} ${-3.4 - long}`);
          line(g, brown.skin, 2.8, "M-3 1.6Q-7.4 -.4 -7.4 -5");
          if (burns) line(g, "rgba(255,206,130,.7)", 0.9, "M-4.3 -5Q-3.6 -11 -5.6 -16M-8.4 -4.6Q-8.4 -.4 -4.4 1.4");
        });
      },
    },
  };
};
