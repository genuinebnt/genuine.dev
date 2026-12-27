import type { MakeOwnPage } from "../../costume";
import { TAU, haze, seeded, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { FLOOR, onBoard, walk, type Who } from "./onBoard";

/** The crumb: where it lies, how high it is, and where they cut it. The last piece has the most chocolate. */
const [CRUMB, HIGH] = [{ from: 44, to: 146 }, 58];
const CUTS = [44, 71, 100, 146] as const;
/** The seconds of the minute at which a piece is off, how long it takes until it lies on two heads, and when they go with it. */
const [OFF, LIFTS, GOES] = [[7, 22, 33.5], 1.5, 1.8];
/** From when to when they saw. The first cut has begun before the minute does. */
const SAWS = [[-8, 7], [10.4, 22]] as const;
/** Something goes by up there, a shadow comes, and the next crumb is there. */
const [PASSES, SHADOW, THUD] = [37.6, 41, 44.8];
/** How fast they walk, and how far to the left they are out of sight. */
const [PACE, AWAY] = [44, -440];
const seenAt = (x: number) => smooth((x - AWAY) / 70);
/** Drops of chocolate that have run flat in the oven: the first two look out at the top. */
const CHIPS = [[58, -60, 0.92, 0.1], [131, -55, 0.8, 0.3], [56, -33, 0.95, -0.5], [83, -46, 0.85, 0.3], [87, -22, 1, -0.3], [64, -13, 0.7, 0.9], [113, -40, 1.05, -0.2], [130, -29, 1.35, 0.4], [112, -13, 0.8, 0.2], [137, -12, 0.75, -0.5]] as const;
const SIZE = 0.58;
/** How high up it lies on two heads. */
const UP = -47.6 * SIZE + 1.6;
/** Where the slits in the wall are. */
const SLITS = Array.from({ length: 15 }, (_, i) => -284 + 34 * i);
const slit = (x: number) => `M${x} -98a5 5 0 0 1 10 0V-74a5 5 0 0 1 -10 0Z`;

/** One series: a crumb of biscuit has fallen in, as large as a house, and the whole street has come with a ladder and a long saw. */
export const crumbForEverybody: MakeOwnPage = (look) => {
  const { ink, light, tone, wash, rim, plate, rod, board, rays, person, shine, glass, faces, pale, behind } = onBoard(look);
  const crew = {
    low: { size: SIZE, head: faces.red, coat: ink.denim, legs: ink.slate },
    high: { size: SIZE, head: faces.bun, coat: ink.red, legs: ink.slate },
    pairs: [
      [{ size: SIZE, head: faces.crop, coat: ink.leaf, legs: ink.denim }, { size: SIZE, head: faces.tail, coat: ink.plum, legs: ink.slate }],
      [{ size: SIZE, head: faces.fringe, coat: ink.blue, legs: ink.slate }, { size: SIZE, head: faces.perm, coat: ink.dimm, legs: ink.denim }],
    ],
  } satisfies { low: Who; high: Who; pairs: [Who, Who][] };
  const [crust, inner, pore, choc, chocLight] = [wash([192, 132, 72], 0.94, 0.72), wash([224, 176, 112], 0.96, 0.8), wash([178, 122, 66], 0.8, 0.62), wash([84, 48, 38], 0.98, 0.5), wash([168, 120, 98], 0.95, 0.8)];
  const [y0, top] = [FLOOR + 1, FLOOR - HIGH];
  /** Its outline goes up at the left, over the top with its bumps, and down at the right. */
  const outline = `M${CRUMB.from + 3} ${y0}Q${CRUMB.from - 3} -20 ${CRUMB.from + 3} -35Q${CRUMB.from + 1} -51 ${CRUMB.from + 12} ${top + 3}Q62 ${top - 3} 74 ${top + 1}Q86 ${top - 3} 97 ${top}Q109 ${top - 5} 121 ${top + 1}Q135 ${top - 2} 138 -49Q148 -38 144 -26Q150 -13 143 ${y0}Z`;
  const q = seeded(77);
  /** Where it is a little rough, and a crack or two. */
  const rough = Array.from({ length: 40 }, () => `M${(CRUMB.from + 4 + 96 * q()).toFixed(1)} ${(-8 - (HIGH - 16) * q()).toFixed(1)}l${(1 + 1.8 * q()).toFixed(1)} ${(1.6 * q() - 0.8).toFixed(1)}`).join("");
  const cracks = "M50 -20l5 -3l3 2l6 -5M88 -40l4 3l-1 4l5 3M108 -17l5 2l4 -3l6 1M120 -50l-3 5l3 3";
  const shape = new Path2D(outline);

  /** What of the crumb is between two cuts, where it lies. */
  const piece = (g: Pen, from: number, to: number) => {
    g.save();
    g.beginPath();
    g.rect(from - (from === CUTS[0] ? 9 : 0), -120, to - from + (from === CUTS[0] ? 9 : 0) + (to === CUTS[3] ? 9 : 0), 130);
    g.clip();
    g.fillStyle = inner;
    g.fill(shape);
    g.save();
    g.clip(shape);
    line(g, pore, 1.3, rough);
    line(g, pore, 0.9, cracks);
    // It has been baked brown on the top, and the light comes from there as well.
    fill(g, crust, `M36 ${top - 8}H152V${top + 7}Q140 ${top + 13} 128 ${top + 6}Q112 ${top + 4} 100 ${top + 8}Q84 ${top + 5} 70 ${top + 9}Q56 ${top + 7} 36 ${top + 18}Z`);
    g.restore();
    g.strokeStyle = rim;
    g.lineWidth = 0.9;
    g.stroke(shape);
    for (const [x, y, s, turn] of CHIPS) at(g, x, y, turn, s, () => {
      fill(g, choc, "M-7.4 .6C-7.6 -3.6 -3.4 -5.2 .6 -4.9C5 -4.6 7.8 -2.4 7.4 .8C7 4.2 3.6 5.2 -.6 5C-4.6 4.8 -7.2 3.8 -7.4 .6Z");
      line(g, chocLight, 1.4, "M-4.6 -.8Q-3 -3 .2 -3");
    });
    g.clip(shape);
    for (const [x, isInside] of [[from, from > CUTS[0]], [to, to < CUTS[3]]] as const) if (isInside) line(g, rim, 1.8, `M${x} ${top - 9}V${y0}`);
    g.restore();
  };
  const ladder = (g: Pen, [x1, y1]: Place, [x2, y2]: Place) => {
    let rungs = "";
    for (let i = 1; i < 9; i++) {
      const [x, y] = mix([x1, y1], [x2, y2], i / 9);
      rungs += `M${x - 4} ${y}h8`;
    }
    const wood = wash(ink.gold, 0.96, 0.7);
    rod(g, wood, 1.1, rungs);
    rod(g, wood, 1.5, `M${x1 - 4} ${y1}L${x2 - 4} ${y2}M${x1 + 4} ${y1}L${x2 + 4} ${y2}`);
  };
  /** The one on top: over the crumb, down when it is nearly eaten, and up on the next one. */
  const HIGHER = waypoints([[8.6, CUTS[1] + 9.6, top - 1], [10.2, CUTS[2] + 9.6, top - 1], [23, CUTS[2] + 9.6, top - 1], [24.4, 146, top + 3], [27, 163, FLOOR], [27.8, 173, FLOOR], [46.4, 173, FLOOR], [47, 163, FLOOR], [49.6, 146, top + 3], [51.4, CUTS[1] + 9.6, top - 1]]);
  const LOWER = waypoints([[8.6, CUTS[1] + 10.4, 0], [10.2, CUTS[2] + 10.4, 0], [23.2, CUTS[2] + 10.4, 0], [26, 158, 0], [48.6, 158, 0], [51.2, CUTS[1] + 10.4, 0]]);
  const LADDER = waypoints([[27.6, 143, 0], [28.8, 178, 0], [45.4, 178, 0], [46.3, 143, 0]]);
  /** Two pairs carry by turns. Each has the seconds at which it stands here again and those at which it goes; the last one of them comes after the minute. */
  const TRIPS = [[[-2, OFF[0] + GOES], [33, OFF[2] + GOES], [58, 99]], [[21.4, OFF[1] + GOES], [81.4, 99]]] as const;

  return {
    hasNoSky: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          // The wall of the machine with its slits high up, through which everything comes.
          for (const x of SLITS) fill(g, pale, slit(x));
          rays(g, [SLITS[1], SLITS[4], SLITS[7], SLITS[10]].map((x) => [x - 1, 12]), -104);
        });
        board(g, 12);
      },
      moves: (g, t) => {
        // Something goes by outside, and then there is something to eat again.
        const passes = (t - PASSES) / 4;
        if (passes > 0 && passes < 1) behind(g, () => {
          for (const x of SLITS) {
            const shade = Math.max(0, 1 - Math.abs(x - (-330 + 640 * passes)) / 90);
            if (shade < 0.02) continue;
            g.globalAlpha = 0.7 * shade;
            fill(g, light ? tone(0.42, [92, 122, 128]) : tone(0.3, [112, 146, 158]), slit(x));
            g.globalAlpha = 1;
          }
        });
        const isNext = t >= THUD - 0.75;
        /** How many pieces have gone or are going, and how far the last of them has come on its way up to two heads. */
        const gone = OFF.filter((when) => t >= when).length;
        const since = t - OFF[Math.max(0, gone - 1)];
        const hop = t > THUD ? 2.4 * Math.exp(-(t - THUD) * 3) * Math.abs(Math.sin((t - THUD) * 14)) : 0;

        // The shadow of what comes, and then what comes.
        const shadow = smooth((t - SHADOW) / 3) * (1 - smooth((t - THUD - 0.2) / 1));
        if (shadow > 0.01) haze(g, 95, FLOOR, 30 + 32 * shadow, 4, 0, light ? "rgb(74,84,96)" : "rgb(4,6,10)", 0.6 * shadow);
        if (gone < 3 || isNext) at(g, 0, isNext && t < THUD ? -170 * ((THUD - t) / 0.75) ** 2 : 0, 0, 1, () => piece(g, CUTS[isNext ? 0 : gone], CUTS[3]));

        const rung = LADDER(t)[0];
        ladder(g, [rung + 18, FLOOR + 1 - hop], [rung, top - 5 - hop]);
        const lampAt: Place = [rung + 12, FLOOR - 42 - hop];

        for (const [p, trips] of TRIPS.entries()) {
          const next = trips.findIndex(([, leaves]) => t < leaves + 12);
          const [comes, leaves] = trips[next];
          const awayAt = (s: number) => (s < comes ? comes - s : Math.max(0, s - leaves));
          const far = awayAt(t);
          for (const [i, who] of crew.pairs[p].entries()) {
            const x = CRUMB.from + 5 - 34 * i - far * PACE;
            if (x < AWAY) continue;
            const isOut = t >= leaves;
            g.globalAlpha = seenAt(x);
            const carries = isOut ? 1 : smooth((t - leaves + GOES + 0.7) / 0.7);
            person(g, x, FLOOR + 1.6 - hop, who, {
              ...walk((s) => x + (far - awayAt(s)) * PACE, t, SIZE),
              hands: [mix([-9, -13], [-11.4, -43.6], carries), mix([9, -13], [11.4, -43.6], carries)],
              elbows: [[-1, 0], [1, 0]],
              mood: { gaze: mix([0.7, -0.6], [-0.6, 0], smooth((t - leaves + 0.2) / 0.4)), open: blinks(t + p * 3 + i * 7, 6), laughs: 0.25 + 0.35 * carries },
            });
            g.globalAlpha = 1;
          }
        }

        // A piece leans over on its own left corner while they take it up, and off it goes. What is left with the chocolate goes upright.
        if (gone) {
          const [from, to] = [CUTS[gone - 1], CUTS[gone]];
          const isLast = gone === 3;
          const lifts = smooth(since / LIFTS);
          const leans = isLast ? 0 : (-TAU / 4) * smooth((since / LIFTS) * 1.1);
          const [cx, cy] = [(to - from) / 2, -HIGH / 2];
          const [upX, upY] = mix([0, 0], isLast ? [-91, UP] : [CRUMB.from - from + 19, UP], lifts);
          const x = from + cx * Math.cos(leans) - cy * Math.sin(leans) + upX - Math.max(0, since - GOES) * PACE;
          const y = FLOOR + cx * Math.sin(leans) + cy * Math.cos(leans) + upY - (isLast ? 8 * Math.sin(Math.PI * lifts) : 0) + (since > GOES ? 0.5 * Math.sin(t * 14) : 0);
          g.globalAlpha = seenAt(x);
          if (x > AWAY) at(g, x, y, leans, 1, () => at(g, -from - cx, -FLOOR - cy, 0, 1, () => piece(g, from, to)));
          g.globalAlpha = 1;
        }

        // How far down they are with this one, and what trickles out of it.
        const cut = SAWS.findIndex(([from, to]) => (t > 51 ? t - 60 : t) < to && (t > 51 ? t - 60 : t) >= from);
        const now = t > 51 ? t - 60 : t;
        const depth = cut < 0 ? 0 : (now - SAWS[cut][0]) / (SAWS[cut][1] - SAWS[cut][0]);
        const works = cut < 0 ? 0 : smooth((now - SAWS[cut][0]) / 0.6) * smooth((SAWS[cut][1] - now) / 0.4);
        const sawing = Math.sin((t / 60) * TAU * 62) * works;
        if (cut >= 0) {
          const x = CUTS[cut + 1];
          line(g, rim, 1.8, `M${x} ${top + 1}V${top + (HIGH + 1) * depth}`);
          for (let i = 0; i < 5; i++) {
            const k = ((t / 60) * 62 + i / 5) % 1;
            g.globalAlpha = works * (1 - k);
            oval(g, crust, x - 3 - 5 * k - i, FLOOR - 12 + 12 * k * k, 1.1);
          }
          g.globalAlpha = Math.min(1, depth * 6, (1 - depth) * 20);
          oval(g, crust, x - 6, FLOOR + 0.6, 4 + 6 * depth, 1 + 1.6 * depth);
          g.globalAlpha = 1;
        }

        const [[hx, hy], [lx]] = [HIGHER(t), LOWER(t)];
        /** They have the saw between them only while both are where they work. The one below puts it down behind the ladder, and brings it back. */
        const apart = smooth((t - 22.4) / 0.9) * (1 - smooth((t - 50.8) / 0.8));
        const pull = 4 * sawing;
        const upper = mix([hx - 8.6, top - 14.6 + pull], [lx + 7.4, FLOOR - 62], apart);
        // Below it is no higher than his chest, or his arms would be before his face.
        const lower = mix([lx - 8, FLOOR - 11 + pull], [lx + 8.6, FLOOR - 3], apart);
        const saw = () => {
          plate(g, wash(ink.tin, 0.7, 0.8), `M${upper[0] - 1.6} ${upper[1]}L${lower[0] - 2.6} ${lower[1]}H${lower[0] + 2.4}L${upper[0] + 1.6} ${upper[1]}Z`, 0.7);
          for (const [x, y] of [upper, lower]) rod(g, wash(ink.red, 0.9, 0.76), 2, `M${x - 3.6} ${y}H${x + 5}`);
        };
        saw();
        const lowY = FLOOR + 2.4 - hop;
        const inPlace = ([x, y]: Place, [px, py]: Place): Place => [(x - px) / SIZE, (y - py) / SIZE];
        const climbs = momentOf(t, [24.3, 46.9], 2.9, 0.3);
        const lift = 2.6 * Math.sin(t * 9);
        const paces = walk((s) => HIGHER(s)[0], t, SIZE);
        const looksUp = momentOf(t, [39.4], 5.6, 0.5);
        const holdsOn = smooth(Math.abs(t - 37.2) - 13.8);
        person(g, hx, hy - (climbs ? 0 : apart * hop), crew.high, {
          feet: [mix(paces.feet[0], [-3, Math.min(0, lift)], climbs), mix(paces.feet[1], [3, Math.min(0, -lift)], climbs)],
          hips: mix([paces.hips[0], paces.hips[1] + (1 - apart) * (0.6 + 1.6 * sawing)], [0, -14], climbs), way: paces.way * (1 - climbs),
          hands: [
            mix(mix(inPlace([upper[0] - 2, upper[1]], [hx, hy]), [-9.4, -15], smooth(apart * 2)), [-10.4, -38 + lift], climbs),
            mix(mix(inPlace([upper[0] + 3.6, upper[1]], [hx, hy]), [9.4, -15], smooth(apart * 2)), [10.4, -38 - lift], climbs),
          ],
          lean: (1 - apart) * (-0.2 + 0.05 * sawing),
          elbows: apart < 0.5 ? [[-0.2, 1], [0.6, 1]] : undefined, knees: [0.4, 0],
          mood: { gaze: mix([-0.6, 0.6 * holdsOn], [-0.6, -1], looksUp), open: blinks(t, 14), laughs: 0.3 },
        });
        shine(g, lampAt[0] + 6, lampAt[1] + 6, 34);
        line(g, rim, 0.9, `M${lampAt[0]} ${lampAt[1]}h6v2`);
        plate(g, glass(tone(0.24, ink.yellow), `rgb(${ink.lamp})`), `M${lampAt[0] + 3} ${lampAt[1] + 9}v-4q0 -3.4 3 -3.4q3 0 3 3.4v4Z`, 0.7);
        const steps = walk((s) => LOWER(s)[0], t, SIZE);
        person(g, lx, lowY, crew.low, {
          ...steps, hips: [steps.hips[0] - 0.6 * (1 - apart), steps.hips[1] + (1 - apart) * (0.6 + 1.6 * sawing)],
          hands: [mix(inPlace([lower[0] - 2.4, lower[1]], [lx, lowY]), [-9.4, -14], apart), mix(inPlace([lower[0] + 2.6, lower[1]], [lx, lowY]), inPlace([lx + 7.8, FLOOR - 21], [lx, lowY]), apart)],
          lean: (1 - apart) * (-0.2 + 0.05 * sawing), tilt: 0.12 * (1 - apart),
          elbows: apart < 0.5 ? [[0.2, 1], [0.6, 1]] : undefined,
          mood: { gaze: mix([-0.7, -0.3], [-0.5, -1], looksUp), open: blinks(t, 4), laughs: 0.5 * apart, brows: 0.5 * Math.abs(sawing) },
        });
        // The dust it has thrown up.
        const age = (t - THUD) / 3.6;
        if (age > 0 && age < 1) for (let i = 0; i < 12; i++) {
          const out = 46 + (14 + 7 * (i >> 1)) * smooth(age * 1.6);
          haze(g, 95 + (i % 2 ? out : -out), FLOOR - 2 - (4 + ((i * 7) % 5) * 3) * smooth(age * 1.4), 8 + 12 * age, 5 + 7 * age, 0, `rgb(${ink.dust})`, 0.2 * smooth(age * 12) * (1 - age));
        }
      },
    },
  };
};
