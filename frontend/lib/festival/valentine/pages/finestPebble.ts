import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { TAU, seeded, smooth, type Pen, type Rgb } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { blinks, eyes, momentOf } from "../../small";
import { quietPark } from "./quietPark";

const [HE, NEST, SHE] = [36, 64, 92];
/** The heap: seven, five and three pebbles, one row over the other. */
const HEAP = (() => {
  const q = seeded(31);
  return [[7, 15, 1.4], [5, 10.4, 5], [3, 6, 8.2]].flatMap(([many, wide, up]) => Array.from({ length: many }, (_, i) => ({ x: -wide + ((2 * wide) / (many - 1)) * i + q() - 0.5, y: -up, rx: 2.7 + q() * 0.7, ry: 2 + q() * 0.4, dark: q() })));
})();
/** Where on top of the heap the fine ones lie. There are three of them, and three places. */
const TOPS = [[NEST - 7, -11.4], [NEST + 0.4, -13.4], [NEST + 7.4, -11]] as const;
/**
 * Seconds of every twenty: the pebble is laid down with a bow, she looks at it for a long time, turns it round once, and takes it. While
 * she shuts her eyes for joy, he looks round and takes the oldest one off her heap again: it is still a fine one.
 */
const [LAID, LOOKS, TURNS, ACCEPTS, BLISS, PEEPS, TAKES] = [2.8, 4, 7.4, 9.8, 11.6, 12.4, 15.3];

/** How somebody stands: how deep the bow is, how high the head goes for joy, how far it is put to one side, and where the eyes are. */
type Pose = { bow: number; joy: number; tilt: number; open: number; glances: number; down: number; breath: number };
/** The tip of the bill of a penguin that looks to the right, its feet at 0, 0, and how far its body and its head are bent for it. */
const billOf = ({ bow, joy }: Pose) => {
  const [lean, nod] = [0.62 * bow - 0.04 * joy, 0.5 * bow - 0.5 * joy];
  const turned = (x: number, y: number, a: number) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)] as const;
  const [hx, hy] = turned(14.4, 4.4, nod);
  const [x, y] = turned(3 + hx, -36 + hy, lean);
  return { x, y: y - 3, lean, nod };
};

/** One series: a nest comes about pebble by pebble, and each of them is brought with a bow. This one is the finest so far. */
export const finestPebble: MakeOwnPage = (look) => {
  const { light } = look;
  const { ground, ink, pick, edge, dark, blush } = quietPark(look);
  const { pale, near, behind } = farAway(look, { day: [108, 142, 180], night: [120, 160, 214] });
  const white = pick("#ffffff", "#dfdde2");
  const orange = ink(0.96, 0.8, [246, 138, 44]);
  const ice: Rgb = light ? [186, 206, 226] : [104, 124, 160];
  const colours = [ink(0.8, 0.6, [112, 120, 142]), ink(0.7, 0.52, [122, 130, 152]), ink(0.86, 0.5, [100, 106, 126])];
  const [finest, finestEdge] = [ink(0.9, 0.86, [206, 212, 224]), ink(0.84, 0.6, [146, 154, 174])];
  const [his, hers] = [{ back: ink(0.94, 0.66, [52, 74, 128]), dark: ink(0.94, 0.5, [36, 54, 102]) }, { back: ink(0.92, 0.64, [88, 116, 172]), dark: ink(0.92, 0.52, [66, 92, 146]) }];

  /** 48 high, turned to the right. */
  const penguin = (g: Pen, coat: typeof his, pose: Pose) => {
    const { bow, joy, tilt, open, glances, down, breath } = pose;
    const { lean, nod } = billOf(pose);
    for (const x of [-3, 6]) fill(g, orange, `M${x - 4} 1Q${x - 3} -3 ${x} -3Q${x + 5} -2.6 ${x + 6} 1Z`);
    at(g, 0, -3, lean, 1, () => {
      fill(g, coat.dark, "M-9 -4L-16.6 3L-6 0Z");
      fill(g, coat.back, `M-11 -1C${-15.4 - breath} -12 -13 -27 -4 -32C4 -36 11 -30 12.4 -20C13.6 -10 11 -2 6 0Q-4 2 -11 -1Z`);
      const front = `M4 -.6C-.6 -8 -1 -22 4.6 -29C10 -28 12.2 -22 ${12.6 + breath * 0.6} -16C13 -8 10 -1 4 -.6Z`;
      fill(g, white, front);
      line(g, edge, 0.4, front);
      at(g, 3, -36, nod, 1, () => {
        oval(g, coat.back, 0, 0, 10, 9.4);
        fill(g, orange, "M6 -.4L15.2 3.4Q15.6 4.6 14.4 4.8L6 5Z");
        line(g, ink(0.9, 0.6, [196, 110, 50]), 0.6, "M7 3L14.6 4");
        at(g, 2.6, 0.6, tilt, 1, () => {
          fill(g, white, "M0 -3.4C-1.6 -7.4 -7.2 -6.6 -7.2 -.8C-7.2 4.6 -3.4 7.2 .4 7.2C4.6 7.2 7 4.6 7 -.8C7 -6.6 1.6 -7.4 0 -3.4Z");
          eyes(g, [[-3.6 + glances, -0.6 + down], [3.4 + glances * 0.6, -0.6 + down]], 1.5, open, dark);
          for (const x of [-4.8, 4.4]) oval(g, blush, x, 3, 1.6, 1.2);
        });
      });
      // The flipper lies at the side, and lifts when somebody is glad.
      at(g, -2.6, -25, 0.2 + 1.5 * joy + 0.25 * bow, 1, () => fill(g, coat.dark, "M-3 -1C-5.6 6 -5.4 13 -3.4 18C.6 14 3.6 6 3 0Z"));
    });
  };
  const pebble = (g: Pen, x: number, y: number, turn: number) => at(g, x, y, turn, 1, () => {
    const round = "M-4 .2C-4 -2.4 -1.8 -3.6 .4 -3.5C2.8 -3.4 4.2 -1.6 4.1 .4C4 2.6 1.8 3.4 -.4 3.3C-2.6 3.2 -4 2 -4 .2Z";
    fill(g, finest, round);
    line(g, white, 1, "M-3.6 -1Q-.4 1.4 3.8 .8");
    line(g, finestEdge, 0.6, round);
  });
  /** Floes, and an iceberg with a hole in it. */
  const sea = (g: Pen) => {
    fill(g, pale, "M-206 0L-200 -30L-186 -44L-178 -68L-158 -84L-142 -77L-128 -80L-108 -54L-98 -48L-84 -20L-74 0H-118L-122 -28Q-134 -46 -148 -32L-156 0Z");
    fill(g, near, "M-142 -77L-128 -80L-108 -54L-98 -48L-84 -20L-74 0H-118L-122 -28Q-126 -36 -131 -38L-138 -58Z");
    fill(g, pale, "M-330 0L-300 -9L-262 -15L-236 -10L-214 0ZM136 0L144 -20L160 -26L168 -40L184 -34L196 -14L224 -8L240 0Z");
    fill(g, near, "M168 -40L184 -34L196 -14L224 -8L240 0H180Z");
  };

  return {
    nothingFalls: true,
    beside: {
      view: (g) => {
        behind(g, () => sea(g));
        ground(g, ice);
      },
      moves: (g, t) => {
        const since = t % 20;
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        // By night there is a soft light in the sky, and the water glints under the floes.
        behind(g, () => {
          if (!light) {
            const soft = g.createLinearGradient(-90, 0, 200, 0);
            for (const [share, much] of [[0, 0], [0.4, 0.022], [0.6, 0.022], [1, 0]] as const) soft.addColorStop(share, `rgba(110,200,180,${much})`);
            g.strokeStyle = soft;
            const band = new Path2D(`M${Array.from({ length: 30 }, (_, n) => -90 + n * 10).map((x) => `${x} ${-72 + 6 * Math.sin(x / 52 + (t / 60) * TAU) + 2 * Math.sin(x / 23 - (t / 60) * TAU * 2)}`).join("L")}`);
            // One line over the other, each a little narrower, and so it has no edge.
            for (let wide = 38; wide > 2; wide -= 4) {
              g.lineWidth = wide;
              g.stroke(band);
            }
          }
          for (const [i, [x, y, w]] of ([[-268, -4, 26], [-230, -3, 20], [-66, -5, 22], [-40, -3, 24], [120, -4, 14]] as const).entries()) {
            g.globalAlpha = 0.6 + 0.4 * often(6, i * 1.9);
            line(g, near, 0.9, `M${x + 5 * often(4, i)} ${y}h${w}`);
          }
          g.globalAlpha = 1;
        });
        const [bows, turnsIt, takes] = [momentOf(since, [1.2], 1.9, 0.9), momentOf(since, [TURNS], 1.7, 0.7), momentOf(since, [TAKES - 1], 1.2, 0.8)];
        const glad = momentOf(since, [ACCEPTS], 2.2, 0.5) * (0.75 + 0.25 * Math.sin(since * TAU * 1.6));
        const shows = momentOf(since, [-1, 18.6], 2, 0.7);
        const [waits, peeps] = [momentOf(since, [LOOKS + 1], 2.4, 0.4), momentOf(since, [PEEPS], 1.3, 0.25)];
        // Once she has shut her eyes, he looks behind himself, and then he helps himself.
        const his_: Pose = { bow: Math.max(bows, takes), joy: 0.3 * shows * (1 - bows) + glad, tilt: 0.12 * waits - 0.1 * peeps, open: blinks(t, 6.4), glances: 0.8 - 1.8 * waits - 2.3 * peeps, down: 0, breath: 0.5 * often(15) };
        const bliss = momentOf(since, [BLISS], 6.4, 0.6);
        const her: Pose = {
          bow: 0.24 * momentOf(since, [LOOKS - 0.6], 3.4, 0.8) + 0.98 * turnsIt,
          joy: Math.max(glad, 0.62 * bliss),
          tilt: 0.26 * (momentOf(since, [LOOKS], 1.2, 0.5) - momentOf(since, [LOOKS + 1.7], 1.2, 0.5)) + 0.07 * bliss * often(24),
          open: Math.min(blinks(t, 19), 1 - bliss), glances: 0.8, down: momentOf(since, [LOOKS - 0.6], 5.6, 0.5), breath: 0.5 * often(13),
        };
        fill(g, colours[1], `M${NEST - 15} 1L${NEST - 6} -8H${NEST + 6}L${NEST + 15} 1Z`);
        for (const { x, y, rx, ry, dark: shade } of HEAP) oval(g, colours[Math.floor(shade * 3)], NEST + x, y, rx, ry, (shade - 0.5) * 0.5);
        // A fine one lies there for two rounds and a half, until its turn has come again.
        const round = Math.floor(t / 20);
        TOPS.forEach(([x, y], i) => {
          const lies = (t - 20 * i - LAID + 60) % 60;
          if (lies < 40 + TAKES - LAID) pebble(g, x, y, 0.3 * (i - 1) + (i === round ? TAU * smooth((since - TURNS - 0.5) / 1.4) : 0));
        });
        at(g, SHE, 0, 0, 1, () => {
          g.scale(-1, 1);
          penguin(g, hers, her);
        });
        // He goes as far forward as it is to the place where this one is laid, or where the oldest one lies.
        const goes = (place: number, much: number) => (TOPS[place][0] - HE - billOf({ ...his_, bow: 1, joy: 0 }).x) * much;
        at(g, HE + goes(round, bows) + goes((round + 1) % 3, takes), 0, 0, 1, () => {
          penguin(g, his, his_);
          const { x, y } = billOf(his_);
          if (since < LAID || since > TAKES) pebble(g, x, y, 0.2);
        });
      },
    },
  };
};
