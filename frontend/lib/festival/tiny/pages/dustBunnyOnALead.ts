import type { MakeOwnPage } from "../../costume";
import { TAU, seeded, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { FLOOR, onBoard, type Doing, type Who } from "./onBoard";

/** Three times a minute it sneezes. In a round: when it breathes in, when it is out, when it has thought about it, and when it is itself again. */
const [ROUND, BREATHES, SNEEZES, ROLLS, WHOLE] = [20, 8.4, 9.6, 13.2, 15.8];
/** Where it stands, and how large it is before and after. */
const [STANDS, LARGE, LITTLE] = [138, 25, 13];
const SIZE = 0.92;
/** What sticks in it: where in it, where that lies when it has sneezed, how it lies there, and at which share of its roll it picks it up again. */
const FINDS = [
  { kind: "ticket", inside: [-20, -13], lies: [88, FLOOR + 0.4], turn: [-0.62, 0.1], picks: 0.74 },
  { kind: "glove", inside: [20, 7], lies: [106, FLOOR - 3.4], turn: [1.24, 1.5], picks: 0.6 },
  { kind: "chair", inside: [17, -13], lies: [178, FLOOR + 1], turn: [0.6, 0], picks: 0.2 },
] as const;
/** Its threads, of a ball that is one large: short bends that lie any way, or, for `isLoose`, stand off at its edge. */
const threadsOf = (seed: number, many: number, isLoose: boolean) => {
  const q = seeded(seed);
  return Array.from({ length: many }, () => {
    const [turn, far] = [TAU * q(), isLoose ? 0.94 : 0.86 * Math.sqrt(q())];
    const [way, long] = [isLoose ? turn + 1.1 * (q() < 0.5 ? 1 : -1) : TAU * q(), 0.12 + 0.13 * q()];
    const [x, y, bend] = [far * Math.cos(turn), far * Math.sin(turn), 0.16 * (q() - 0.5)];
    const [dx, dy] = [long * Math.cos(way), long * Math.sin(way)];
    return `M${x.toFixed(3)} ${y.toFixed(3)}q${(dx / 2 - dy * bend * 6).toFixed(3)} ${(dy / 2 + dx * bend * 6).toFixed(3)} ${dx.toFixed(3)} ${dy.toFixed(3)}`;
  }).join("");
};
const [FINE, LOOSE] = [threadsOf(5, 62, false), threadsOf(9, 30, true)];

/** One topic: a dust bunny as high as a door is taken for a walk, and it would like to go faster. Every so often it sneezes. */
export const dustBunnyOnALead: MakeOwnPage = (look) => {
  const { ink, light, tone, wash, rim, plate, rod, board, rays, shine, glass, printed, person, faces, often, pale, near, behind, white, pick } = onBoard(look);
  const walker: Who = { size: SIZE, head: faces.bun, coat: ink.gold, legs: ink.denim, shoes: [150, 70, 62] };
  const [fluff, fluffDark, fluffLight] = [pick("#cfcccb", "#8f9097"), pick("#a5a2a4", "#6b6d77"), pick("#e6e4e2", "#aaabb1")];
  const [copper, copperDark, copperLight] = [wash(ink.copper, 0.86, 0.7), wash([156, 98, 62], 0.9, 0.62), wash([236, 188, 144], 0.9, 0.8)];
  const [lead, eye] = [wash(ink.red, 0.96, 0.86), pick("#3a2c30", "#17161c")];
  const FALLS = waypoints([[SNEEZES + 0.1, 0, 0], [SNEEZES + 0.6, 1, 0], [11.8, 1, 0], [12.7, 0, 0]]);

  const [fine, loose] = [new Path2D(FINE), new Path2D(LOOSE)];

  const find = (g: Pen, kind: (typeof FINDS)[number]["kind"]) => {
    if (kind === "ticket") {
      plate(g, wash(ink.yellow, 0.9, 0.8), "M-7 0V-3.4A1.6 1.6 0 0 0 -7 -6.6V-9H7V-6.6A1.6 1.6 0 0 0 7 -3.4V0Z", 0.7);
      line(g, rim, 0.7, "M-3.6 -6.4H1M-3.6 -4.4H0M-3.6 -2.4H1M3.4 -8.4v1.4m0 1.2v1.4m0 1.2v1.4");
    } else if (kind === "glove") {
      plate(g, wash(ink.dimm, 0.9, 0.8), "M-3.6 0V-6Q-7.6 -7 -7 -9.4Q-6 -11 -3.6 -9.4V-11Q-3.4 -15.4 .4 -15.4Q4.4 -15.4 4.4 -11V0Z", 0.7);
      rod(g, white, 1.7, "M-3.6 0H4.4");
    } else {
      const wood = wash(ink.orange, 0.9, 0.78);
      rod(g, wood, 1.5, "M-6 0V-11M6 0V-11M-6.8 -11H6.8M-6 -11V-24M6 -11V-24M-6 -23H6M-6 -18H6");
    }
  };

  return {
    hasNoSky: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          // A lane between bundles of cable, and over it the frame of the small fan.
          for (const [y, sags, colour] of [[-22, 6, pale], [-15, 5, near], [-8, 4, pale]] as const) line(g, colour, 5.4, `M-330 ${y}Q-250 ${y + sags} -170 ${y}T-10 ${y}T150 ${y}T310 ${y}`);
          for (const x of [-282, -120, 64, 206]) fill(g, near, `M${x} -4V-28h7V-4Z`);
          g.strokeStyle = near;
          g.lineWidth = 4.5;
          g.beginPath();
          g.ellipse(-172, -62, 33, 33, 0, 0, TAU);
          g.stroke();
          rays(g, [[-110, 18], [30, 15], [184, 20]]);
        });
        board(g, 55);
        // A coin that leans there, much higher than the two of them.
        const [cx, cy, r] = [-58, FLOOR - 36, 38];
        oval(g, tone(light ? 0.16 : 0.5, light ? ink.slate : [6, 9, 12]), cx + 4, FLOOR + 1.4, 26, 2);
        oval(g, rim, cx + 4, cy, r + 0.6, r + 0.8);
        oval(g, copperDark, cx + 4, cy, r, r);
        oval(g, rim, cx, cy, r + 0.6);
        oval(g, copper, cx, cy, r);
        g.strokeStyle = copperDark;
        g.lineWidth = 1;
        g.beginPath();
        g.arc(cx, cy, r - 4, 0, TAU);
        g.stroke();
        for (let i = 0; i < 40; i++) oval(g, copperDark, cx + (r - 2.1) * Math.cos((i / 40) * TAU), cy + (r - 2.1) * Math.sin((i / 40) * TAU), 0.6);
        printed(g, "1", cx - 7, cy + 2, 46, copperDark);
        printed(g, "1", cx - 8, cy + 1, 46, copperLight);
        // An ear of corn, as they stamp it on them.
        line(g, copperDark, 1.2, `M${cx + 14} ${cy + 20}Q${cx + 24} ${cy} ${cx + 15} ${cy - 20}`);
        for (let i = 0; i < 6; i++) for (const side of [-1, 1]) oval(g, copperDark, cx + 19 + side * 3 - Math.abs(i - 2.6) * 0.9, cy + 14 - 6.4 * i, 1.4, 2.9, side * 0.6);
      },
      moves: (g, t) => {
        behind(g, () => {
          // It turns so slowly because nobody is at work out there.
          for (let i = 0; i < 7; i++) at(g, -172, -62, (i / 7) * TAU + (t / 60) * TAU * 2, 1, () => fill(g, pale, "M-2 -7Q-10 -18 -5 -29Q4 -32 10 -27Q4 -16 3 -7Z"));
          oval(g, near, -172, -62, 7.4);
        });

        const u = t % ROUND;
        /** How large it is, from little to large, and how much it has breathed in. */
        const rolls = smooth((u - ROLLS) / (WHOLE - ROLLS));
        const shrinks = smooth((u - SNEEZES) / 0.35);
        const whole = u < SNEEZES + 0.4 ? 1 - shrinks : rolls;
        const breath = smooth((u - BREATHES) / 1) * (1 - smooth((u - SNEEZES) / 0.12));
        const bursts = Math.max(0, 1 - Math.abs(u - SNEEZES - 0.1) / 0.16);
        const r = LITTLE + (LARGE - LITTLE) * whole + 2 * breath;
        const pulls = u < BREATHES ? 1 - smooth((u - BREATHES + 0.5) / 0.5) : smooth((u - 17) / 0.8);
        const strides = Math.abs(Math.sin((t / 60) * TAU * 27)) ** 1.3 * pulls;
        /** Little as it is, it hops on the spot, and does not know what to do. */
        const hop = strides + 0.7 * Math.abs(Math.sin((u - 11) * TAU * 0.8)) * smooth((u - 11) / 0.4) * (1 - smooth((u - ROLLS + 0.3) / 0.3));
        const isRolling = u > ROLLS && u < WHOLE;
        const x = STANDS + 26 * Math.sin(TAU * rolls) + 3 * strides - 2 * breath + 1.6 * pulls;
        /** Its feet, which it draws in while it rolls. */
        const stands = (1 - rolls * (1 - smooth((u - WHOLE) / 0.4))) * (2.4 + 0.05 * r);
        const y = FLOOR + 1 - r * 0.92 - 7 * hop - stands * 0.8;
        const turn = isRolling ? TAU * rolls : 0.1 * strides - 0.24 * breath + 0.3 * bursts;
        /** Ashamed: it looks at the ground and lets its ears hang. */
        const ashamed = smooth((u - SNEEZES - 0.7) / 0.5) * (1 - smooth((u - ROLLS + 0.3) / 0.4));

        oval(g, tone(light ? 0.16 : 0.5, light ? ink.slate : [6, 9, 12]), x, FLOOR + 1.6, r * (0.9 - 0.2 * hop), 2);
        /** While it rolls it has everything close to it, its ears too. */
        const close = momentOf(u, [ROLLS - 0.1], WHOLE - ROLLS - 0.5, 0.4);
        /** Where in the picture something is that sticks in it. */
        const world = ([ix, iy]: Place): Place => {
          const s = (r / LARGE) * (1 - 0.7 * close);
          return [x + s * (ix * Math.cos(turn) - iy * Math.sin(turn)), y + s * (ix * Math.sin(turn) + iy * Math.cos(turn))];
        };
        const finds = () => {
          for (const { kind, inside, lies, turn: [inIt, onGround], picks } of FINDS) {
            const out = u < ROLLS ? smooth((u - SNEEZES) / 0.55) : 1 - smooth((rolls - picks) / 0.12);
            const [px, py] = mix(world(inside), lies, out);
            const flies = u < ROLLS ? 26 * Math.sin(Math.PI * out) : 0;
            at(g, px, py - flies, (1 - out) * (inIt + turn) + out * onGround, 1 - 0.45 * close * (1 - out), () => find(g, kind));
          }
        };
        finds();

        // Its feet: the long ones behind, and the small ones it hops off with.
        if (stands > 0.2) {
          const [foot, low] = [0.09 * stands, y + r * 0.92 + stands * 0.8];
          for (const [dx, wide, colour] of [[-0.5, 8.6, fluffDark], [0.5, 4.4, fluffDark], [-0.24, 9.4, fluff], [0.72, 5, fluff]] as const) at(g, x + dx * r * 0.8, low - 1.6 - 1.4 * hop, 0.5 * hop, 1, () => {
            const long = wide * (0.62 + r / 60);
            plate(g, colour, `M${-long / 2} ${1.6}Q${-long / 2 - 1} ${-foot * 9} 0 ${-foot * 11}Q${long / 2 + 2} ${-foot * 9} ${long / 2 + 1.4} 1.6Z`, 0.7);
          });
        }
        // The bunny: tail, ears, body, face.
        at(g, x, y, turn, 1, () => oval(g, fluffLight, -r * 0.98 * (1 - close), r * 0.36, r * 0.24));
        at(g, x, y, turn, 1, () => {
          const s = r / LARGE;
          for (const side of [-1, 1]) at(g, side * r * 0.36, -r * (0.78 - 0.6 * close), side * (0.16 + 1.5 * ashamed) - 0.3 * pulls - 0.5 * breath + 0.12 * often(t, 24, side) * (1 - ashamed), s * (1 - 0.7 * close), () => {
            fill(g, fluffDark, "M-5.4 3C-8 -12 -5 -25 .6 -27C6 -25 8 -12 5.4 3Z");
            fill(g, fluff, "M-4.6 3C-7 -11 -4.2 -24 .5 -26C5 -24 7 -11 4.6 3Z");
            fill(g, wash([226, 158, 156], 0.6, 0.5), "M-1.8 0C-3.4 -9 -2 -17 .4 -19C2.6 -17 3.6 -9 2 0Z");
            line(g, fluffDark, 0.6, "M-5 -6q-3 -1 -4 -4M5.6 -10q3 -1 3 -4M-3 -20q-2 -3 -1 -5");
          });
          at(g, 0, 0, 0, r, () => {
            oval(g, fluff, 0, 0, 1, 0.98);
            oval(g, fluffLight, -0.1, -0.24, 0.66, 0.56);
            oval(g, fluff, 0.02, -0.06, 0.7, 0.62);
            g.strokeStyle = fluffDark;
            g.lineCap = "round";
            g.lineWidth = 0.024;
            g.stroke(fine);
            g.lineWidth = 0.032;
            g.stroke(loose);
          });
          at(g, r * (0.28 - 0.3 * ashamed), -r * 0.12 + r * 0.1 * ashamed, 0, (0.5 + 0.5 * s) * 1.12, () => {
            const open = blinks(t, 3) * (1 - Math.max(breath * 0.9, bursts));
            for (const dx of [-7, 7]) {
              if (open < 0.2) line(g, eye, 1.4, `M${dx - 2.6} -2q2.6 -2.4 5.2 0`);
              else {
                oval(g, eye, dx, -3, 2.9, 3.5 * open);
                oval(g, "#ffffff", dx + (ashamed > 0.5 ? -1 : 1), -4.2, 1.05);
              }
              oval(g, wash([232, 140, 130], 0.5 + 0.3 * ashamed, 0.4), dx * 1.5, 2.6, 2.8, 1.7);
            }
            fill(g, wash([214, 112, 108], 0.95, 0.85), "M-2.2 .6Q0 -.8 2.2 .6Q1.4 3 0 3.2Q-1.4 3 -2.2 .6Z");
            if (bursts > 0.1) oval(g, eye, 0, 6.6, 2.6, 2.4 * bursts);
            else line(g, eye, 0.9, ashamed > 0.5 ? "M-2 6q2 -1.4 4 0" : "M0 3.2v1.4M-3 5q1.5 1.6 3 0q1.5 1.6 3 0");
          });
        });
        // What it has sneezed out, and how it comes back.
        const age = (u - SNEEZES) / 2.6;
        if (age > 0 && age < 1) for (let i = 0; i < 22; i++) {
          const a = -2.9 + 2.7 * ((i * 0.618) % 1);
          const far = (18 + ((i * 11) % 34)) * smooth(age * 2.4);
          g.globalAlpha = 0.85 * (1 - age);
          at(g, STANDS + far * 1.3 * Math.cos(a), FLOOR - 18 + far * Math.sin(a) + 20 * age * age, i + age * 3, 1, () => line(g, i % 3 ? fluffDark : fluff, 1.2, "M-2.6 0Q0 -2.4 2.6 .4"));
          g.globalAlpha = 1;
        }

        // Somebody who had thought of a quiet walk.
        const sits = FALLS(u)[0];
        const strains = pulls * (0.7 + 0.3 * hop);
        const wx = 56 + 2.4 * hop * pulls - 3 * sits;
        const doing: Doing = {
          hips: mix([-3.4 * strains, -13.6 + 2.8 * strains], [-5, -4.4], sits),
          feet: [mix([-3.6 + 5 * strains, 0], [8, 0], sits), mix([3.6 + 4 * strains, 0], [12, -0.6], sits)], knees: [0.5, -1], way: Math.max(strains, sits) > 0.2 ? 0.8 : 0.3,
          lean: -0.42 * strains - 0.12 * sits, tilt: 0.24 * strains,
          hands: [mix([5, -20], mix([11, -25], [-13, -1], sits), Math.max(strains, sits)), mix([9, -21], [10, -17], sits)], elbows: [[0, 1], [0.2, 1]],
          mood: { gaze: [0.8, 0.1 + 0.2 * ashamed], open: blinks(t, 5), laughs: 0.6 * smooth((u - 11) / 0.5) * (1 - smooth((u - 16) / 0.6)), says: 0.9 * momentOf(u, [SNEEZES + 0.1], 1.1, 0.2), brows: 0.9 * strains + 1.3 * sits },
        };
        const [, hand] = person(g, wx, FLOOR, walker, doing);
        const collar: Place = [x - r * 0.93, y + r * 0.1];
        const slack = (1 - strains) * 9 + 2 * hop;
        line(g, lead, 1.5, `M${hand}Q${(hand[0] + collar[0]) / 2} ${Math.min(FLOOR, (hand[1] + collar[1]) / 2 + slack)} ${collar}`);
        oval(g, lead, ...hand, 1.7);
        // Who goes out with something grey in the evening gives it a lamp to wear.
        const lamp: Place = [collar[0] - 0.6, collar[1] + 3.6];
        shine(g, ...lamp, 44, 1, FLOOR - lamp[1] > 30 ? null : FLOOR + 1);
        oval(g, rim, ...lamp, 3.5);
        oval(g, glass(tone(light ? 0.5 : 0.4, ink.yellow), `rgb(${ink.lamp})`), ...lamp, 2.7);
        if (light) oval(g, "#ffffff", lamp[0] - 0.8, lamp[1] - 0.9, 0.7);
      },
    },
  };
};
