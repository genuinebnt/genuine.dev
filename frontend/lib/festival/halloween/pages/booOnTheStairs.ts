import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { elbow } from "../../joints";
import { TAU, seeded, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, people, type Place } from "../../people";
import { blinks, eyes, momentOf } from "../../small";
import { quietEve } from "./quietEve";

/** The grown-up; the post that somebody hides behind; and how far one comes who jumps out from there. */
const [GRANDPA, POST, BOO] = [70, -26, 24] as const;
/** How long each half of the arms of the grown-up is. */
const ARM = 10.6;
/** The round window over the stairs: its middle and its radius. */
const [WX, WY, WR] = [-74, -74, 15] as const;
const GLASS = `M${WX - WR} ${WY}a${WR} ${WR} 0 1 0 ${2 * WR} 0a${WR} ${WR} 0 1 0 ${-2 * WR} 0Z`;
/** Seconds of every twenty, counted from the fright: it is over, both laugh, the small one wants it once more, goes back behind the post, and creeps out again. */
const [OVER, LAUGH, AGAIN, HIDES, WINKS, CREEPS, JUMPS] = [2.2, 3.4, 7.4, 10.8, 13.2, 15.8, 18.8] as const;

/** Glossary: "Boo!" says a very small ghost, and it works every time, because somebody sees to it that it does. */
export const booOnTheStairs: MakeOwnPage = (look) => {
  const { light } = look;
  const { floor, web, pick, ink, glass, burns, shine, dark } = quietEve(look);
  const { skins, head, arm } = people(pick);
  const { pale, near, dusk, behind } = farAway(look, { day: [112, 100, 118], night: [152, 144, 176] });
  const [gown, gownDark, gownLight] = [ink(0.88, 0.72, [146, 62, 78]), ink(0.92, 0.7, [110, 42, 60]), ink(0.7, 0.66, [186, 108, 118])];
  const [pyjama, sock] = [pick("#c5d3e6", "#98a6c0"), pick("#f0e6d6", "#c9beb4")];
  const [slipper, sole] = [pick("#5d8a62", "#4f7655"), pick("#3f6146", "#38543f")];
  const [sheet, sheetDark] = [pick("#f7f1e6", "#dcd5d2"), pick("#d5cbc4", "#aaa2ae")];
  const [wood, woodDark, woodLight] = [ink(0.88, 0.66, [150, 98, 70]), ink(0.92, 0.6, [108, 66, 50]), ink(0.7, 0.62, [196, 146, 110])];

  /** What is printed on the bed sheet: small red flowers, never two in a row. */
  const [petals, hearts] = [new Path2D(), new Path2D()];
  const q = seeded(8);
  for (const [x, y] of [[-5.6, -4.6], [0.6, -3.4], [6.2, -6], [-2.6, -9.8], [3.8, -11], [-6.6, -12], [0, -24], [-5.4, -21.6]] as const) {
    const turn = q() * 6;
    for (let k = 0; k < 5; k++) {
      const [px, py] = [x + 1.15 * Math.cos(turn + (k * TAU) / 5), y + 1.15 * Math.sin(turn + (k * TAU) / 5)];
      petals.moveTo(px + 0.8, py);
      petals.arc(px, py, 0.8, 0, TAU);
    }
    hearts.moveTo(x + 0.6, y);
    hearts.arc(x, y, 0.6, 0, TAU);
  }

  /** The stairs go up along the wall, to the left, with their banister and two pictures that hang as they like. */
  const stairs = (g: Pen) => {
    let steps = "M-20 1V-7", rods = "";
    for (let i = 1; i < 15; i++) steps += `H${-20 - i * 18}V${-7 - i * 6.6}`;
    for (let i = 0; i < 14; i++) rods += `M${-30 - i * 18} ${-7 - i * 6.6}V${-33 - i * 6.6}`;
    g.save();
    g.clip(new Path2D("M-330 4V-97H230V4Z"));
    fill(g, pale, `${steps}H-330V1Z`);
    line(g, near, 1.5, rods);
    line(g, near, 3, "M-22 -30L-300 -132");
    g.restore();
    fill(g, near, `M${WX - WR - 3} ${WY}a${WR + 3} ${WR + 3} 0 1 0 ${2 * WR + 6} 0a${WR + 3} ${WR + 3} 0 1 0 ${-2 * WR - 6} 0Z`);
    fill(g, pale, "M126 1V-62Q126 -76 146 -76T166 -62V1Z");
    line(g, near, 1.2, "M133 -10V-34H159V-10ZM133 -42V-60Q134 -69 146 -69T159 -60V-42Z");
    oval(g, near, 130, -36, 1.4);
    at(g, 102, -76, 0.07, 1, () => line(g, near, 1.8, "M-8 -10H8V10H-8Z"));
  };
  const pane = (g: Pen) => {
    fill(g, pick("#e9ebf3", "#1c1f30"), GLASS);
    dusk(g, GLASS, [WY - WR, WY + WR]);
  };
  /** Out there somebody else is on the way, twice a minute, and has nothing to do with it. */
  const flies = (g: Pen, seconds: number) => {
    g.save();
    g.clip(new Path2D(GLASS));
    const since = ((seconds + 24) % 30) / 2.6;
    if (since < 1) at(g, WX - 26 + 52 * since, WY + 5 - 9 * since + 1.4 * Math.sin(since * 26), 0, 1, () => {
      const flaps = 3.4 * Math.sin(since * 40);
      fill(g, pick("#7d7690", "#6d6a8a"), `M0 2.4C-1.6 .6 -3 .8 -4.4 1.8C-5 .2 -7 0 -8.6 ${1 - flaps}Q-6 ${-3 - flaps * 0.7} -1.8 -1.2L-1.4 -3L0 -1.8L1.4 -3L1.8 -1.2Q6 ${-3 - flaps * 0.7} 8.6 ${1 - flaps}C7 0 5 .2 4.4 1.8C3 .8 1.6 .6 0 2.4Z`);
    });
    g.restore();
    line(g, near, 1.6, `M${WX} ${WY - WR}V${WY + WR}M${WX - WR} ${WY}H${WX + WR}`);
  };

  /** The lowest post of the banister, and the lamp on it: much too thin to hide behind. */
  const post = (g: Pen) => at(g, POST, 0, 0, 1, () => {
    fill(g, wood, "M-4 1V-33H4V1Z");
    fill(g, woodDark, "M1.6 -33H4V1H1.6ZM-6 1V-4.6H6V1ZM-6 -33L-5 -36H5L6 -33Z");
    line(g, woodLight, 0.8, "M-2.4 -29V-8");
    fill(g, pick("#b08a4e", "#a07c48"), "M-2.4 -36L-1.4 -40H1.4L2.4 -36Z");
    oval(g, glass("#f3efe6", "#ffe2a0"), 0, -46.4, 7);
    if (burns) oval(g, "#fff3cf", 0, -46, 4);
    else line(g, pick("#d8cfc2", "#d8cfc2"), 0.7, "M-4.6 -49.6Q-2.6 -52 .6 -52");
  });

  type Haunts = { up: number; steps: number; gaze: number; open: number; isMerry: boolean };
  /** A very small ghost: a bed sheet with two holes, and socks under it. `up` lifts its arms. */
  const ghost = (g: Pen, { up, steps, gaze, open, isMerry }: Haunts) => {
    for (const side of [-1, 1]) oval(g, pick("#d2564e", "#b84b48"), side * 3.4 + 1.6, -0.6 - 2.4 * Math.max(0, side * steps), 3.6, 2.2);
    at(g, 0, 0, 0.05 * steps, 1, () => {
      for (const side of [-1, 1]) {
        const [hx, hy] = [side * (9.6 + 4.4 * up), -8 - 17 * up];
        const cloth = `M${side * 4} -21Q${side * 7.6} ${-19 - 3 * up} ${hx - side * 1.6} ${hy - 1.6}Q${hx + side * 1.4} ${hy - 1.6} ${hx + side * 0.8} ${hy + 1.6}Q${side * (9 + up)} ${-6 - 6 * up} ${side * 8.8} -2Z`;
        fill(g, sheet, cloth);
        if (light) line(g, sheetDark, 0.6, cloth);
      }
      const hem = "M-9.4 -1.6C-9.6 -12 -8.4 -27.6 0 -27.6C8.4 -27.6 9.6 -12 9.4 -1.6Q7.4 1.4 5.2 -1Q2.6 1.8 0 -.8Q-2.6 1.8 -5.2 -1Q-7.4 1.4 -9.4 -1.6Z";
      fill(g, sheet, hem);
      line(g, sheetDark, 0.7, "M-4.6 -1.4Q-5.6 -8 -4.8 -13M5 -1.6Q6.4 -8 5.4 -14");
      if (light) line(g, sheetDark, 0.6, hem);
      g.fillStyle = pick("#dd6a62", "#c0605c");
      g.fill(petals);
      g.fillStyle = pick("#eebb52", "#d2a452");
      g.fill(hearts);
      const x = 2.4 * gaze;
      if (isMerry) line(g, dark, 1.2, `M${x - 5.2} -17q2 -2.6 4 0M${x + 1.2} -17q2 -2.6 4 0`);
      else eyes(g, [[x - 3.2, -17.4], [x + 3.2, -17.4]], 2.1, open, dark);
    });
  };

  type Old = { fright: number; heart: number; laughs: number; gaze: Place; open: number; isMerry: boolean; whistles: number; lost: number; since: number };
  /** The grown-up, in a dressing gown. `fright` lifts both the hands and the slippers. */
  const grandpa = (g: Pen, { fright, heart, laughs, gaze, open, isMerry, whistles, lost, since }: Old) => {
    const lifts = -7 * fright * (0.75 + 0.25 * Math.sin(since * 9));
    const foot = (x: number, y: number, turn: number) => at(g, x, y, turn, 1, () => {
      fill(g, sole, "M-9 1H3.4V-.6H-9Z");
      fill(g, slipper, "M-9.4 -.4C-9.4 -5 -3 -5.4 .6 -4L3 -.4Z");
    });
    // One of the slippers does not come down with the others.
    foot(-14 * lost - 3.6, lifts * (1 - lost) - 52 * lost * (1 - lost) * Number(since < 2), -2 * TAU * 0.5 * lost * Number(since < 2) * (1 - lost));
    at(g, 0, lifts, 0, 1, () => {
      for (const x of [-4.6, 6]) line(g, pyjama, 6, `M${x} -13V-5`);
      if (lost > 0.02) fill(g, sock, "M-10 .4C-10 -3.6 -4 -4.6 -1.4 -4L-1 .4Z");
      foot(7.4, 0, 0);
      fill(g, gown, "M-9 -38Q0 -42.6 9 -38C12.6 -29 13.4 -18 13 -9Q0 -5.6 -13.4 -9C-13.6 -18 -12.6 -29 -9 -38Z");
      fill(g, gownDark, "M4.6 -39.6L9 -38C12.6 -29 13.4 -18 13 -9L7.6 -8C8.4 -20 7 -32 4.6 -39.6Z");
      fill(g, pyjama, "M-5 -39.6H4L-1.4 -29Z");
      line(g, gownLight, 2, "M-5.4 -39.4L-1.6 -29L-1 -8M4.4 -39.4L-1.6 -29");
      line(g, gownLight, 2, "M-12.4 -22.6Q0 -19.6 12.6 -22.6M-2 -21L-4.6 -13.4M-1 -21L1.6 -14");
      const tremble = fright * Math.sin(since * 50) * 0.7;
      const [left, right]: readonly Place[] = [mix(mix([-8, -22], [-3, -32], heart), [-16 + tremble, -54.4], fright), mix([10, -20], [15.4 - tremble, -54.8], fright)];
      // Each sleeve has an edge, or it could not be told from the gown behind it.
      const seam = ink(0.94, 0.72, [88, 32, 50]);
      for (const [side, hand, cloth, edge] of [[-1, left, gown, gownDark], [1, right, gownDark, seam]] as const) {
        const [shoulder, bends]: Place[] = [[side * 8.6, -35.6], elbow([side * 8.6, -35.6], hand, ARM, [side, 0.4])];
        arm(g, edge, 7.8, skins.fair, shoulder, bends, hand);
        arm(g, cloth, 6.4, skins.fair, shoulder, bends, hand);
      }
      if (fright > 0.3) for (const [[x, y], side] of [[left, -1], [right, 1]] as const) line(g, skins.fair.skin, 1.6, `M${x - 2} ${y - 1}l${-2.4 + side * 0.4} -3M${x} ${y - 2}l${side * 0.6} -3.8M${x + 2} ${y - 1}l${2.4 + side * 0.4} -3`);
      at(g, 0, -40.4 - 1.4 * fright + 0.5 * laughs * Math.sin(since * 16), -0.1 * fright - 0.04 * laughs, 1, () => {
        head(g, { skin: skins.fair, hair: "bald", ink: pick("#cfcad2", "#b4b0be"), whiskers: pick("#e9e5e6", "#c8c3cc") }, { gaze, open: open * (1 + 0.24 * fright), laughs: 0.8 * laughs, says: 1.3 * fright + 0.35 * whistles, brows: 2.4 * fright, isMerry });
        // The glasses go up by themselves.
        const [x, y] = [3 * gaze[0], 1.7 * gaze[1] - 7.8 - 6.4 * fright];
        line(g, pick("#5c5560", "#4a4550"), 0.8, `M${x - 6.4} ${y}a2.9 2.8 0 1 0 5.8 0a2.9 2.8 0 1 0 -5.8 0M${x + 0.6} ${y}a2.9 2.8 0 1 0 5.8 0a2.9 2.8 0 1 0 -5.8 0M${x - 0.6} ${y - 0.4}H${x + 0.6}`);
      });
    });
  };

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          stairs(g);
          pane(g);
        });
        floor(g, [-190, 215], light ? [196, 178, 172] : [74, 66, 82]);
        shine(g, POST, -46, 48, 1.1);
        // Nobody has swept between the post and the rail for a while.
        web(g, POST - 4, -32, -1, 23, pick("#aaa2b2", "#8d8698"));
      },
      moves: (g, seconds) => {
        behind(g, () => flies(g, seconds));
        const often = (times: number, late = 0) => Math.sin((seconds / 60) * TAU * times + late);
        const t = seconds % 20;
        /** Seconds since the fright began, and that is a little before the twenty are over. */
        const isAfter = t < JUMPS;
        const since = isAfter ? t + 19.7 - JUMPS : t - JUMPS - 0.3;
        const fright = isAfter ? 1 - smooth((t - OVER) / 0.4) : smooth(since / 0.24);
        const laughs = momentOf(t, [LAUGH], AGAIN - LAUGH, 0.5);
        const hop = !isAfter ? Math.sin(Math.PI * Math.min(1, (t - JUMPS) / 0.5)) : 0;
        // Back it runs, and out it creeps: on tiptoe, with stops.
        const runs = smooth((t - HIDES) / 1.7);
        const creeps = (t - CREEPS) / 0.8;
        const out = creeps < 0 ? 0 : Math.min(3, Math.floor(creeps) + smooth(((creeps % 1) - 0.2) / 0.6)) / 3;
        const [there, comes] = [POST + 12, POST - 0.5];
        const x = !isAfter ? there + (BOO - there) * smooth((t - JUMPS) / 0.5) : t > HIDES ? BOO + (comes - BOO) * runs + (there - comes) * out : BOO;
        const steps = t > HIDES && t < HIDES + 1.7 ? Math.sin((t - HIDES) * 22) : t > CREEPS && t < CREEPS + 2.4 ? Math.sin(creeps * Math.PI) : 0;
        const begs = momentOf(t, [AGAIN], 2.7, 0.3);
        const up = isAfter ? Math.max(1 - smooth((t - OVER - 0.6) / 0.6), 0.8 * begs) : smooth((t - JUMPS) / 0.3);
        const giggles = laughs * Math.abs(Math.sin(t * 11)) * 1.8;
        // Behind the post there is one of its eyes on this side, and then one on that.
        const peeps = momentOf(t, [HIDES + 1.7], 0.9, 0.3) - momentOf(t, [HIDES + 3], 1.1, 0.3);
        at(g, x + 4.4 * peeps, -9 * hop - giggles - 6 * begs * Math.abs(Math.sin((t - AGAIN) * 5.4)) - 0.6 * up * Math.abs(often(140)), 0.08 * peeps, 1, () =>
          ghost(g, { up, steps, gaze: t > HIDES && t < HIDES + 1.6 ? -0.9 : 0.8, open: blinks(t, 9.6) * blinks(t, 17.4), isMerry: laughs > 0.5 }),
        );
        post(g);
        const away = smooth((t - HIDES - 0.5) / 0.6) * (isAfter ? 1 : 1 - fright);
        const winks = momentOf(t, [WINKS], 1.8, 0.3);
        const lost = isAfter && t > LAUGH + 1 ? 1 - smooth((t - LAUGH - 1) / 0.6) : Math.min(1, Math.max(0, since) / 1.3);
        at(g, GRANDPA, 0, 0, 1, () =>
          grandpa(g, {
            fright,
            laughs,
            since: Math.max(0, since),
            lost,
            heart: momentOf(t, [OVER], 2.4, 0.4),
            gaze: [-0.85 * (1 - away) + (0.9 - 1 * winks) * away, (0.3 + 0.5 * begs * Math.sin(t * 7)) * (1 - away) * (1 - fright) - 0.7 * away * (1 - winks)],
            open: blinks(t, 6.2) * blinks(t, 16.4),
            whistles: away * (1 - winks) * (0.6 + 0.4 * often(40)),
            isMerry: laughs > 0.5 || winks > 0.6 || begs > 0.5,
          }),
        );
      },
    },
  };
};
