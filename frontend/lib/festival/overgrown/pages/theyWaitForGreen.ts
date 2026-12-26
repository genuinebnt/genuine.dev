import type { MakeOwnPage } from "../../costume";
import { GROUND_ENDS } from "../../ground";
import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { RIGHT } from "../../vista";
import { FLOOR, grownOver } from "./grownOver";

/** Three times a minute it turns green. The minute begins while it is red. */
const ROUND = 20;
/** In a round: when it turns yellow before green, green, yellow again, and red. */
const [READY, GREEN, SLOWS, RED] = [7.4, 8.4, 13, 14.2] as const;
/** The line to wait at, and where the light stands. */
const [LINE, POST] = [160, 186] as const;
/** Those who wait, the first one first: where the middle of each is, how large it is, and how many seconds after the light it sets out and comes to a stop. */
const WAITING = [
  { x: 136, r: 15.6, sets: 0.35, stops: 15.3, seed: 5 },
  { x: 98, r: 19, sets: 1.05, stops: 16.3, seed: 11 },
  { x: 63, r: 12.8, sets: 1.7, stops: 17.2, seed: 23 },
] as const;
/** How fast the wind takes them along. */
const PACE = 54;
/** The three lamps of the light: how high they are, and what they are lit and unlit. */
const LAMPS: readonly { y: number; lit: Rgb; dim: Rgb }[] = [
  { y: -83, lit: [240, 68, 56], dim: [112, 58, 58] },
  { y: -68.6, lit: [252, 186, 58], dim: [112, 92, 56] },
  { y: -54.2, lit: [70, 200, 118], dim: [52, 92, 76] },
];

/** One topic: at the crossing in the grass the traffic light still does its work. Three tumbleweeds stand at the line, one behind the other, and wait for green. */
export const theyWaitForGreen: MakeOwnPage = (look) => {
  const { ink, light, tone, wash, plate, rod, shade, strip, grass, meadow, fern, flower, farTree, often, near, pale, behind } = grownOver(look);
  const [steel, box, boxDark] = [wash(ink.steel, 0.92, 0.7), wash([66, 80, 84], 0.97, 0.66), wash([44, 54, 58], 0.97, 0.5)];
  const twigs = [wash([150, 112, 74], 0.95, 0.62), wash([190, 148, 96], 0.96, 0.76), wash([222, 186, 126], 0.97, 0.88)];
  const road: Rgb = light ? [138, 146, 150] : [96, 110, 120];
  const paint = tone(light ? 0.95 : 0.7, light ? [255, 255, 255] : [206, 214, 216]);

  /** A dry bush that the wind has rolled into a ball: bent twigs that go through one another, and between them one can see through it. */
  const ball = (r: number, seed: number) => {
    const q = seeded(seed);
    const spot = (turn: number, far: number) => `${(Math.cos(turn) * r * far).toFixed(1)} ${(Math.sin(turn) * r * far).toFixed(1)}`;
    return twigs.map((colour, tier) => {
      let path = "";
      // Twigs that come from the middle and bend round, each with a few thin ends that stick out.
      for (let i = 0; i < 17; i++) {
        const [from, way] = [(i / 17) * TAU + q() * 0.5, q() < 0.5 ? -1 : 1];
        const to = from + way * (0.7 + 0.8 * q());
        const far = 0.8 + 0.16 * q();
        path += `M${spot(from + Math.PI * q(), 0.3 * q())}Q${spot(from, 0.7 + 0.3 * q())} ${spot(to, far)}`;
        path += `M${spot(from + way * 0.3, 0.66)}Q${spot(from + way * 0.2, 0.86)} ${spot(from - way * 0.05, 0.96 + 0.16 * q())}`;
        if (i % 2) path += `M${spot(to - way * 0.3, far * 0.9)}L${spot(to - way * 0.06, 1 + 0.1 * q())}`;
      }
      for (let i = 0; i < 7; i++) {
        const from = q() * TAU;
        path += `M${spot(from, 0.86)}Q${spot(from + 0.7, 1.02 + 0.06 * q())} ${spot(from + 1.2 + 0.4 * q(), 0.8)}`;
      }
      return { colour, path: new Path2D(path), wide: [1.25, 0.95, 0.7][tier] };
    });
  };
  const bushes = WAITING.map(({ r, seed }) => ball(r, seed));
  const airy = tone(light ? 0.34 : 0.24, [186, 146, 94]);
  const tumbleweed = (g: Pen, i: number, x: number, up: number, turn: number, flat: number) => {
    const { r } = WAITING[i];
    at(g, x, FLOOR + 1.6 - up, 0, 1, () => {
      g.scale(1 + 0.5 * flat, 1 - flat);
      g.translate(0, -r);
      g.rotate(turn);
      oval(g, airy, 0, 0, r * 0.9);
      g.lineCap = g.lineJoin = "round";
      for (const { colour, path, wide } of bushes[i]) {
        g.strokeStyle = colour;
        g.lineWidth = wide;
        g.stroke(path);
      }
    });
  };

  /** Where the one at place `i` is that waits when the round begins: when it is green it sets out. */
  const leaves = (i: number, u: number) => {
    const { x, sets } = WAITING[i];
    const since = Math.max(0, u - GREEN - sets);
    return { x: x + (since < 1.4 ? (PACE * since * since) / 2.8 : PACE * (since - 0.7)), speed: Math.min(1, since / 1.4) };
  };
  /** Where the next one of its size is. It brakes for a second, rolls a little too far, and comes back. */
  const comes = (i: number, u: number) => {
    const { x, stops } = WAITING[i];
    const left = stops - u;
    if (left > 0) return { x: x + 3 - (left < 1.1 ? (PACE * left * left) / 2.2 : PACE * (left - 0.55)), speed: Math.min(1, left / 1.1) };
    return { x: x + 3 * Math.exp(2.4 * left) * Math.cos(5 * left), speed: 0 };
  };

  const trafficLight = (g: Pen) => {
    shade(g, POST, 12);
    rod(g, steel, 3.4, `M${POST} ${FLOOR - 4}V-48`);
    plate(g, steel, `M${POST - 5} ${FLOOR + 1}V${FLOOR - 7}Q${POST - 5} ${FLOOR - 9} ${POST - 3} ${FLOOR - 9}H${POST + 3}Q${POST + 5} ${FLOOR - 9} ${POST + 5} ${FLOOR - 7}V${FLOOR + 1}Z`, 0.8);
    plate(g, box, `M${POST - 10} -90Q${POST - 10} -93.4 ${POST - 6.6} -93.4H${POST + 6.6}Q${POST + 10} -93.4 ${POST + 10} -90V-48Q${POST + 10} -44.6 ${POST + 6.6} -44.6H${POST - 6.6}Q${POST - 10} -44.6 ${POST - 10} -48Z`, 1);
  };
  const lamp = (g: Pen, { y, lit, dim }: (typeof LAMPS)[number], on: number) => {
    if (!light && on > 0.02) glow(g, POST, y, 34, lit, 0.5 * on);
    oval(g, boxDark, POST, y, 6.4);
    oval(g, tone(light ? 0.9 : 0.6, dim), POST, y, 5.6);
    g.globalAlpha = on;
    oval(g, `rgb(${lit})`, POST, y, 5.6);
    oval(g, "rgba(255,255,255,.6)", POST - 1.6, y - 1.8, 1.7, 1.2, -0.6);
    g.globalAlpha = 1;
    // The peak over it.
    plate(g, box, `M${POST - 7.4} ${y - 0.6}C${POST - 7.4} ${y - 9.6} ${POST + 7.4} ${y - 9.6} ${POST + 7.4} ${y - 0.6}C${POST + 5.4} ${y - 6.6} ${POST - 5.4} ${y - 6.6} ${POST - 7.4} ${y - 0.6}Z`, 0.7);
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // A bridge for the fast road goes from end to end, on tall legs, and grass hangs down from it.
          fill(g, pale, "M-330 -62Q-60 -72 230 -58V-50Q-60 -64 -330 -54Z");
          for (const x of [-290, -196, -102, -8, 86]) fill(g, pale, `M${x} -4L${x + 3} -57H${x + 13}L${x + 16} -4Z`);
          for (const [x, high] of [[-248, 40], [-150, 34], [40, 38], [214, 44]] as const) farTree(g, x, -4, high, near, 6);
          for (const [x, y, long] of [[-262, -56, 13], [-170, -58, 9], [-76, -60, 14], [-60, -60, 8], [24, -60, 11], [128, -55, 12]] as const) line(g, pale, 1.4, `M${x} ${y}q1 ${long * 0.6} -1 ${long}M${x + 5} ${y}q1 ${long * 0.4} -.6 ${long * 0.7}M${x - 5} ${y}q.6 ${long * 0.4} -.4 ${long * 0.6}`);
        });
        meadow(g, 47, 8, FLOOR - 3.4);
        // The road, with grass in its cracks, and the line across it.
        strip(g, road, light ? 0.75 : 0.5, FLOOR - 2.4, 1);
        fill(g, paint, `M${LINE - 4} ${FLOOR - 2.2}H${LINE + 1.6}L${LINE - 1.4} 1H${LINE - 8}Z`);
        line(g, tone(light ? 0.26 : 0.5, light ? [70, 84, 88] : [40, 50, 58]), 0.7, `M-150 ${FLOOR - 1}l7 2l-3 2M-64 ${FLOOR + 0.6}l9 .6l4 2.4M34 ${FLOOR - 1.6}l5 2l-2 2.4M112 ${FLOOR + 0.4}l8 1l3 2`);
        grass(g, [[-146, 9, FLOOR + 1.4], [-58, 8, FLOOR + 2], [36, 6, FLOOR + 1.4], [118, 5.4, FLOOR + 2.6], [176, 12, FLOOR - 1], [196, 15, FLOOR - 1], [208, 9, FLOOR - 1], [220, 11, FLOOR]], 27);
        trafficLight(g);
        fern(g, POST + 8, FLOOR, 13, 0.9);
        flower(g, POST - 9, FLOOR, 15, "daisy", () => 0.5, 0.9);
        flower(g, 214, FLOOR, 17, "poppy", () => 0.4, 0.9);
      },
      moves: (g, t) => {
        behind(g, () => {
          // Far away, on the bridge, one of them has the road to itself.
          const k = t / 60;
          const x = -340 + 580 * k;
          const top = -62 - 10.6 * (1 - ((x + 50) / 280) ** 2) + 3.4;
          at(g, x, top - 4.4 - 1.6 * Math.abs(Math.sin(k * TAU * 14)), k * 90, 1, () => {
            oval(g, near, 0, 0, 4.6);
            line(g, near, 1, "M-5.4 1L5 -2M-2 -5.4L3 5M1 5.6L-4 -4");
          });
        });
        const u = t % ROUND;
        const on = [
          Math.max(1 - smooth((u - GREEN) / 0.12), smooth((u - RED) / 0.12)),
          Math.max(smooth((u - READY) / 0.12) * (1 - smooth((u - GREEN) / 0.12)), smooth((u - SLOWS) / 0.12) * (1 - smooth((u - RED) / 0.12))),
          smooth((u - GREEN) / 0.12) * (1 - smooth((u - SLOWS) / 0.12)),
        ];
        for (const [i, one] of LAMPS.entries()) lamp(g, one, on[i]);
        // The wind pulls at them; the longer it takes, the more they tremble, and with the yellow light the first one is on its toes.
        const gust = 0.5 + 0.5 * often(t, 12);
        for (const [i, isNext] of [[2, true], [1, true], [0, true], [2, false], [1, false], [0, false]] as const) {
          const { x: place, r, stops } = WAITING[i];
          const { x, speed } = (isNext ? comes : leaves)(i, u);
          if (x > RIGHT + 30 || x < GROUND_ENDS) continue;
          const waits = isNext ? smooth((u - stops - 1.6) / 1) : 1 - speed;
          const tiptoes = isNext ? 0 : smooth((u - READY) / 0.4);
          const eager = waits * (0.5 + 0.5 * tiptoes);
          const leans = waits * (1.2 * gust + 1.4 * tiptoes);
          const trembles = eager * 0.7 * often(t, 372, i * 2);
          const at0 = x + leans + trembles;
          const hop = speed * r * 0.32 * Math.abs(Math.sin(((x - place) / (r * 3.4)) * Math.PI));
          shade(g, at0, r * (0.86 - 0.02 * hop), FLOOR + 1.8);
          tumbleweed(g, i, at0, hop, (at0 - place) / r, speed > 0 ? 0.07 * Math.max(0, 1 - hop / 2) : 0.02 * gust * waits);
        }
      },
    },
  };
};
