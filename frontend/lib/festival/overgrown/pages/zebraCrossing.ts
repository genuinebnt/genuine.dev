import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { RIGHT } from "../../vista";
import { FLOOR, grownOver } from "./grownOver";

/** Three times a minute it goes one step back: please, after you. */
const [ROUND, BEGINS] = [20, 0];
/** In a round: when it steps back, when it comes forward again, and how long one step takes it. */
const [BACK, FORWARD, STEP] = [4.6, 13.2, 2.1];
/** One white stripe and one dark one, on the road as on the zebra. */
const PERIOD = 14;
/** Where the zebra is when its stripes and those of the road are the same ones, how far in front of that it stands, and where its feet are. */
const FITS = { x: 88, ahead: 1.5 * PERIOD, y: -7.4 };
/** The road, seen from above: its near and its far edge, and the point where its stripes would meet. */
const ROAD = { from: -34, to: 174, near: 1, far: -48.6 };
const MEET = { x: 88, y: -165 };
const SIZE = 0.84;

/** Glossary: what the white stripes across the road are called, and at last one sees why. */
export const zebraCrossing: MakeOwnPage = (look) => {
  const { ink, light, tone, wash, rim, white, black, plate, meadow, grass, farTree, fern, fireflies, eye, often, near, pale, behind, pick } = grownOver(look);
  const [asphalt, paint] = [wash([82, 86, 96], 0.96, 0.52), wash([232, 233, 228], 0.98, 0.68)];
  const [stone, stoneDark] = [wash([206, 204, 196], 0.96, 0.6), wash([170, 168, 162], 0.96, 0.5)];
  const [spines, spinesDark, face] = [wash([134, 104, 82], 0.95, 0.72), wash([92, 70, 58], 0.95, 0.66), wash([232, 204, 170], 0.96, 0.84)];
  const [muzzle, shaded] = [wash([92, 88, 96], 0.96, 0.62), pick("#dcdcda", "#9ca2a6")];

  /** Where a place of the road is in the picture. */
  const seen = (x: number, y: number): Place => [MEET.x + ((x - MEET.x) * (y - MEET.y)) / -MEET.y, y];
  /** The stripes, white ones on a dark ground: those of the road, and the same ones again on whoever wears them. */
  const stripes = (g: Pen, from: number, to: number, colour: string) => {
    for (let x = MEET.x - 10.5 * PERIOD; x < ROAD.to + 60; x += PERIOD) fill(g, colour, `M${seen(x, from)}L${seen(x + PERIOD / 2, from)}L${seen(x + PERIOD / 2, to)}L${seen(x, to)}Z`);
  };

  /** A leg from the hip to the hoof, as a shape. */
  const legOf = (hip: Place, hoof: Place, bend: Place, wide: number) => {
    const knee = elbow(hip, hoof, 15.4, bend);
    return [`M${hip[0] - wide} ${hip[1]}`, `L${mix([hip[0] - wide, hip[1]], [knee[0] - 2.9, knee[1]], 0.4)}`, `L${knee[0] - 2.9} ${knee[1]}L${hoof[0] - 2.2} ${hoof[1]}`, `L${hoof[0] + 2.2} ${hoof[1]}`, `L${knee[0] + 2.9} ${knee[1]}`, `L${mix([hip[0] + wide, hip[1]], [knee[0] + 2.9, knee[1]], 0.4)}`, `L${hip[0] + wide} ${hip[1]}Z`];
  };
  const BODY = "M-31 -34C-33 -43 -25 -48 -14 -47C-4 -46 6 -44 13 -47C19 -50 22 -58 24 -67L38 -61C36 -54 35 -47 32 -40C30 -32 25 -27 16 -26C4 -23 -10 -23 -19 -26C-26 -27 -30 -29 -31 -34Z";

  /** The head of the zebra, from where it sits on the neck, looking to the right. */
  const head = (g: Pen, open: number, nibbles: number) => {
    for (const [x, turn] of [[-1, -0.5], [3.4, 0.1]] as const) at(g, x, -7, turn, 1, () => {
      plate(g, white, "M-2.6 1C-4 -4 -2 -9 0 -9.6C2.4 -8.6 4 -4 2.6 1Z", 0.8);
      fill(g, asphalt, "M-1.6 -5.6C-1.2 -8 -.4 -9 0 -9.2C.8 -8.6 1.6 -7 1.9 -5.6Z");
    });
    const shape = "M-7 -3C-5 -9 2 -10 7 -7.4C13 -4.6 20 .6 22.6 5.4C24.6 9.6 22 13 17.6 12.4C11.6 11.6 6 9.4 1 10.6C-4 11.4 -9 3 -7 -3Z";
    fill(g, white, shape);
    g.save();
    g.clip(new Path2D(shape));
    fill(g, muzzle, `M16.4 -2L13.4 13L26 ${15 + nibbles}V0Z`);
    line(g, asphalt, 1.8, "M9.6 -7L8 -2.4M13.6 -5L11 1M-2 -11Q-1.6 -6 -4.4 -2M3.6 -10Q3.4 -7 2 -5M-8 3Q-3 3 -1 7.6M-6 -1.6Q-.6 0 1.8 5.6L1.6 12M6 12Q6 6 9.6 4");
    g.restore();
    line(g, rim, 0.9, shape);
    eye(g, 5.6, -1.6, 2.1, open, [0.4, -0.4]);
    if (open > 0.4) line(g, black, 0.8, "M3.4 -3.6Q5.8 -5.2 8 -3");
    oval(g, black, 20.4, 5.8, 0.9, 1.2);
    line(g, light ? "#ffffff" : "#c8ccd4", 0.8, `M20.8 ${10.6 + nibbles * 0.5}Q17 ${11 + nibbles * 0.6} 14.8 8.8`);
  };
  /** The hedgehog, looking to the left. `steps` is how far its feet are apart, `up` how far it has put its nose up. */
  const hedgehog = (g: Pen, steps: number, up: number, open: number) => {
    for (const x of [-5, 4]) oval(g, spinesDark, x + (x < 0 ? -steps : steps), -0.6, 2.6, 1.5);
    const back = Array.from({ length: 12 }, (_, i): Place => {
      const a = Math.PI * (0.94 - 0.94 * (i / 11)) + Math.PI * 1.02;
      return [2 - 11.4 * Math.cos(a - Math.PI) * -1, -4 + 11.6 * Math.sin(a)];
    });
    const spiky = back.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}L${2 + (x - 2) * 1.2 + 1.4} ${-4 + (y + 4) * 1.18}`).join("");
    plate(g, spines, `${spiky}L13 -1Q2 1.6 -8 -1Z`, 0.8);
    line(g, spinesDark, 0.9, "M-1 -11l1.6 -2.4M4 -12l2 -2M8 -9l2.4 -1.6M1 -7l1.8 -2M6 -5.6l2.4 -1.4M10 -4l2.4 -.8");
    at(g, -6.6, -4.6, 0.3 * up, 1, () => {
      plate(g, face, "M3 -4.6C-1 -6 -4 -3 -8.4 .4C-9.4 1.6 -8 2.8 -6.6 2.8C-3 3.4 1 4 3.4 3C5 0 4.6 -3 3 -4.6Z", 0.8);
      oval(g, rim, 2.4, -4, 2.5);
      oval(g, face, 2.4, -4, 1.9);
      oval(g, black, -8.6, 1, 1.5, 1.3);
      eye(g, -2.6, -0.8, 1.25, open, [-0.3, -0.4]);
      line(g, black, 0.7, "M-6 2Q-4.4 3 -3 1.8");
    });
  };
  /** An elephant of stone, sitting, far away. It looks to the left. */
  const elephant = (g: Pen, x: number, y: number, way: 1 | -1, colour: string) => at(g, x, y, 0, 1, () => {
    g.scale(way, 1);
    fill(g, colour, "M8 0C10 -8 7 -14 2 -15C2 -20 -4 -22 -8 -19C-11 -17 -11 -13 -11 -9C-11 -5 -14 -4 -15 -6L-17 -5C-16 -1 -9 -1 -8.4 -7L-6 -8L-5 0Z");
  });

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // A wide street of trees, and at its end the open gate of the zoo.
          for (const [x, high, isNear] of [[-302, 80, true], [-260, 64, false], [-226, 50, true], [-24, 56, false], [4, 66, true]] as const) farTree(g, x, x > -30 ? -20 : -4, high, isNear ? near : pale, 7);
          for (const [x, way] of [[-180, 1], [-110, -1]] as const) {
            fill(g, near, `M${x - 9} -4V-33H${x + 9}V-4ZM${x - 11} -36H${x + 11}V-32H${x - 11}Z`);
            elephant(g, x, -36, way, near);
          }
          line(g, pale, 2.4, "M-171 -34Q-145 -50 -119 -34");
        });
        meadow(g, 31, 18);
        // It goes over a small hill, all of it green.
        fill(g, tone(light ? 0.5 : 0.44, ink.leaf), `M-150 1C-90 -2 -40 -26 ${seen(ROAD.from + 16, ROAD.far)}H${seen(166, ROAD.far)[0]}C176 -38 204 -14 ${RIGHT} ${FLOOR - 2}V1Z`);
        // What is left of the road, with moss along its edges.
        const [a, b, c, d] = [seen(ROAD.from, ROAD.near), seen(ROAD.to, ROAD.near), seen(ROAD.to, ROAD.far), seen(ROAD.from + 6, ROAD.far)];
        const ragged = Array.from({ length: 9 }, (_, i): Place => {
          const k = (i + 1) / 10;
          return [d[0] + (a[0] - d[0]) * k + [3, -2, 2.4, -3, 1, -2.4, 3, -1, 2][i], d[1] + (a[1] - d[1]) * k];
        });
        fill(g, asphalt, `M${a}L${b}L${c}L${d}L${ragged.join("L")}Z`);
        g.save();
        g.clip(new Path2D(`M${a}L${b}L${c}L${d}L${ragged.join("L")}Z`));
        stripes(g, ROAD.near - 3, ROAD.far + 4, paint);
        g.restore();
        line(g, tone(light ? 0.5 : 0.3, [128, 132, 142]), 0.8, `M${seen(50, -2)}l3 -8l-2 -7l4 -9M${seen(150, -48)}l-3 8l4 6l-2 8`);
        grass(g, Array.from({ length: 10 }, (_, i) => [34 + 12.8 * i + 4 * Math.sin(i * 5), 5 + 4 * Math.abs(Math.sin(i * 3.1)), ROAD.far + 1.4] as const), 9);
        grass(g, [[12, 11], [18, 8, -18], [23, 9, -36], [53, 5, -19]], 12);
        // The kerb.
        plate(g, stone, `M${seen(ROAD.to - 1, ROAD.near)}L${seen(ROAD.to - 1, ROAD.far)}h9L${ROAD.to + 14} ${ROAD.near}Z`, 0.8);
        line(g, stoneDark, 0.9, `M${seen(ROAD.to, -16)}h11.4M${seen(ROAD.to, -34)}h10.4`);
        line(g, stoneDark, 1.1, `M${ROAD.to + 4} ${ROAD.near}L${seen(ROAD.to + 4, ROAD.far)}`);
        fern(g, 214, FLOOR + 1, 16, 0.9);
        grass(g, [[206, 9], [181, 7, -34]], 5);
      },
      moves: (g, t) => {
        behind(g, () => {
          // One wing of the gate goes a little to and fro.
          const goes = 0.62 + 0.26 * often(t, 5);
          for (const [x, way, k] of [[-170, 1, goes], [-120, -1, 0.42]] as const) {
            const wide = 23 * k * way;
            const slopes = 3 * (1 - k);
            line(g, pale, 1.3, `M${x} -30L${x + wide} ${-28 + slopes}V${-5 + slopes * 0.4}L${x} -6Z${[0.25, 0.5, 0.75].map((s) => `M${x + wide * s} ${-29.6 + slopes * s}V-6`).join("")}`);
          }
        });
        const u = (t + BEGINS) % ROUND;
        /** How far something has come that sets out so much later than the first hoof and takes so long. */
        const goes = (late: number, long: number) => smooth((u - BACK - late) / long) * (1 - smooth((u - FORWARD - late) / long));
        const isBack = goes(0, STEP);
        const x = FITS.x + FITS.ahead * (1 - isBack);
        const fits = smooth((isBack - 0.88) / 0.12);
        /** Where a hoof is: it goes twice, while the others stand. */
        const hoof = (own: number, late: number): Place => {
          const gone = (goes(late, 0.35) + goes(late + STEP / 2, 0.35)) / 2;
          return [own + (FITS.ahead * (isBack - gone)) / SIZE, -4 * Math.abs(Math.sin(TAU * gone))];
        };
        const looks = momentOf(u, [2.4, 17.2], 1.2, 0.3);
        const nods = momentOf(u, [8, 9.2], 0.5, 0.25);
        const swish = Math.sin((t / 60) * TAU * 24) * (0.5 + 0.5 * often(t, 6));

        oval(g, pick("rgba(20,26,34,.2)", "rgba(2,5,9,.42)"), x - 1, FITS.y + 1, 29, 2.4);
        const wears = (shape: string, outline: string, far = false, rings?: Place) => {
          g.save();
          g.clip(new Path2D(shape));
          g.scale(1 / SIZE, 1 / SIZE);
          g.translate(-x, -FITS.y);
          // Where it is one with the road there is no need of a ground of its own.
          fill(g, asphalt, `M${x - 60} ${ROAD.far}V-100H${x + 60}V${ROAD.far}Z`);
          g.globalAlpha = 1 - fits;
          fill(g, asphalt, `M${x - 60} 8V${ROAD.far}H${x + 60}V8Z`);
          g.globalAlpha = 1;
          // The same stripes as on the road, only that the zebra has them with it.
          g.translate(x - FITS.x, 0);
          stripes(g, 8, -100, paint);
          g.globalAlpha = 1 - fits;
          stripes(g, 8, -100, white);
          g.restore();
          if (rings) {
            g.save();
            g.clip(new Path2D(shape));
            g.globalAlpha = 1 - fits;
            fill(g, far ? shaded : white, `M${rings[0] - 20} -28H${rings[0] + 20}V4H${rings[0] - 20}Z`);
            line(g, asphalt, 2.2, [-25, -20.4, -15.8, -11.2, -6.6].map((y) => `M${rings[0] - 14} ${y + 1}Q${rings[0]} ${y - 1.6} ${rings[0] + 14} ${y + 1}`).join(""));
            g.restore();
          }
          // Its outline goes where it is one with the road, not where its neck stands out above it.
          const edge = (FITS.y - ROAD.far) / SIZE;
          for (const [above, much] of [[true, 1], [false, 1 - fits]] as const) {
            if (much <= 0) continue;
            g.save();
            g.beginPath();
            g.rect(-70, above ? -120 : -edge, 140, above ? 120 - edge : edge + 10);
            g.clip();
            g.globalAlpha = much;
            line(g, rim, 1.1, outline);
            g.restore();
          }
        };
        at(g, x, FITS.y, 0, SIZE, () => {
          const hooves = [hoof(-17, 0.25), hoof(24, 0.7), hoof(-25, 0), hoof(16, 0.45)];
          for (const [i, [hx, hy]] of hooves.entries()) {
            if (i === 2) {
              // The tail.
              g.globalAlpha = 1 - fits;
              line(g, rim, 3.4, `M-30 -40Q-36 -36 ${-36 + 3 * swish} -24`);
              line(g, paint, 2, `M-30 -40Q-36 -36 ${-36 + 3 * swish} -24`);
              at(g, -36 + 3 * swish, -25, 0.3 * swish, 1, () => plate(g, asphalt, "M-1.4 0C-4 4 -3.4 9 -.4 12C2.6 9 3.4 4 1.4 0Z", 0.8));
              g.globalAlpha = 1;
              wears(BODY, BODY);
            }
            const hip: Place = [[-19, 21, -24, 18][i], -31];
            const leg = legOf(hip, [hx, hy - 2], i % 2 ? [1, 0] : [-1, 0], i % 2 ? 4.6 : 5.6);
            wears(leg.join(""), `M${leg[1].slice(1)}${leg[2]}M${leg[3].slice(1)}${leg[4]}${leg[5]}`, i < 2, [hx, hy]);
            plate(g, black, `M${hx - 2.6} ${hy - 3}H${hx + 2.4}L${hx + 3.8} ${hy + 0.4}H${hx - 3}Z`, 0.7);
          }
          // Its mane, stiff as a brush, and its head.
          for (let i = 0; i < 7; i++) {
            const k = i / 7;
            const [mx, my] = [24.4 - 10.6 * k ** 1.3, -70 + 23 * k];
            plate(g, i % 2 ? asphalt : white, `M${mx + 1.6} ${my - 1}L${mx - 4.4} ${my - 3}L${mx - 5.8} ${my + 1}L${mx} ${my + 3.4}Z`, 0.7);
          }
          at(g, 31, -66 + 1.4 * nods, 0.18 * nods, 1, () => {
            const way = 1 - 2 * looks;
            g.scale(Math.abs(way) < 0.3 ? 0.3 * (way < 0 ? -1 : 1) : way, 1);
            head(g, blinks(t, 3.6), 0.8 * nods);
          });
        });
        // The hedgehog sets out, thinks better of it, and is back on its kerb.
        const comes = momentOf(u, [9.4], 2.4, 0.35);
        const waddles = Math.sin(t * 13) * (momentOf(u, [9.2, 11], 0.7, 0.2));
        at(g, 191 - 6 * comes, FLOOR + 0.4, 0, 0.94, () => hedgehog(g, 1.6 * waddles, 0.7 * momentOf(u, [0.4, 7.4, 15.6], 1.4, 0.3) + 0.12 * often(t, 20), blinks(t, 11)));
        if (!light) fireflies(g, [[20, -66, 1], [206, -46, 0.9]], t / 60);
      },
    },
  };
};
