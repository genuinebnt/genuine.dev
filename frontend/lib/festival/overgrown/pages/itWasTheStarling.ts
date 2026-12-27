import type { MakeOwnPage } from "../../costume";
import { TAU, seeded, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { FLOOR, grownOver, threeSteps } from "./grownOver";

/** Three times a minute it rings. The minute begins in the middle of it: the bird rings and the robot runs. */
const [ROUND, BEGINS] = [20, 2.4];
/** The telephone: its left edge, its top, and where the receiver hangs. */
const PHONE = { x: 59, y: -44, wide: 27, high: 33 };
const HOOK: Place = [55, -30];
/** Where the starling sits. */
const PERCH: Place = [83, -45];
/** The flower that the robot looks after when nobody calls. */
const FLOWER = -58;
/** In a round: where the robot is. It runs there and walks back. */
const GOES = waypoints([[0.8, -28, 0], [3.2, 24, 0], [3.4, 24, 0], [4.2, 31, 0], [12.4, 31, 0], [16.2, -28, 0]]);
/** In a round: when it rings, from when to when the robot has the receiver, when it looks up, and when it gives up. The bird rings over the end of the round. */
const [RINGS, HAS, LOOKS_UP, SHRUGS] = [[1.4, 19.1], [3.7, 11.7], 8.9, 10.5] as const;

/** Graph: it rings! The robot drops everything and runs, takes the receiver, and there is nobody. It cannot be the telephone, whose plug lies in the grass. It was the starling. */
export const itWasTheStarling: MakeOwnPage = (look) => {
  const { ink, light, tone, wash, rim, white, black, plate, rod, shade, meadow, grass, ivy, greens, flower, shine, glass, robot, often, near, pale, behind, pick } = grownOver(look);
  const [body, dark, ebonite, dial] = [wash([240, 188, 82], 0.95, 0.78), pick("#3d4249", "#4b545c"), pick("#3d4249", "#6d7a84"), pick("#fffaf0", "#b9bdb6")];
  const [feather, sheen, speck] = [pick("#4a4a5c", "#46485e"), pick("#6f6d92", "#64668a"), pick("#e8dcc0", "#a9a894")];
  const [brick, joint] = [wash([204, 140, 112], 0.86, 0.6), wash([232, 206, 184], 0.9, 0.36)];
  const q = seeded(12);
  const reeds = Array.from({ length: 74 }, (_, i) => ({ x: -326 + 7.6 * i + 5 * q(), high: 20 + 17 * q(), lean: 3 + 6 * q() })).filter(({ x }) => x < 30 || x > 122);

  /** The receiver, upright, its two ends towards the left. */
  const receiver = (g: Pen, [x, y]: Place, turn: number) => at(g, x, y, turn, 1, () => {
    rod(g, ebonite, 3.6, "M1.6 -8.6Q5.4 0 1.6 8.6");
    for (const dy of [-10, 10]) plate(g, ebonite, `M-3.4 ${dy - 3.4}Q-5.4 ${dy} -3.4 ${dy + 3.4}H1.6Q4 ${dy + 3} 4 ${dy}Q4 ${dy - 3} 1.6 ${dy - 3.4}Z`, 0.7);
  });
  /** The wire in curls between the telephone and the receiver. */
  const cord = (g: Pen, [fx, fy]: Place, [tx, ty]: Place) => {
    const down = Math.max(0, 9 - 0.2 * Math.hypot(tx - fx, ty - fy));
    let path = `M${fx} ${fy}`;
    for (let i = 1; i <= 108; i++) {
      const k = i / 108;
      const [mx, my] = [fx + (tx - fx) * k, fy + (ty - fy) * k + down * 4 * k * (1 - k)];
      const r = 1.9 * Math.min(1, k * 9, (1 - k) * 9);
      path += `L${(mx + r * Math.cos(k * 57)).toFixed(1)} ${(my + r * Math.sin(k * 57)).toFixed(1)}`;
    }
    line(g, dark, 0.9, path);
  };
  /** How it rings, out of a beak at `x`, `y`: three bows, one after the other. */
  const rings = (g: Pen, [x, y]: Place, much: number, t: number) => {
    g.lineCap = "round";
    g.strokeStyle = wash(ink.coral, 1, 0.95);
    for (const [i, r] of [7, 13.6, 20.2].entries()) {
      g.globalAlpha = much * (0.82 + 0.18 * often(t, 150, -i * 1.6));
      g.lineWidth = 2.6;
      g.beginPath();
      g.arc(x, y, r + 0.8 * often(t, 150, -i * 1.6), Math.PI - 0.72, Math.PI + 0.72);
      g.stroke();
    }
    g.globalAlpha = 1;
  };
  /** The starling, its breast to the left. Its head looks there too, or the other way when `away` is 1. `sings` opens its beak, `laughs` closes its eyes, and `gaze` is where they look. */
  const starling = (g: Pen, { away, sings, lifts, laughs, swells, open, gaze }: { away: number; sings: number; lifts: number; laughs: number; swells: number; open: number; gaze: Place }, t: number) => {
    const shakes = sings * 0.6 * often(t, 210);
    line(g, wash([206, 138, 96], 0.95, 0.7), 1.3, "M-1.6 0V-4M2 0V-4");
    at(g, 0, -1.2 * laughs * Math.abs(often(t, 78)), 0, 1, () => {
      plate(g, feather, "M4 -6L17 -1.6L16 1L3 -2.4Z", 0.7);
      at(g, 1, -3, 0, 1 + 0.07 * swells, () => plate(g, feather, "M-9 -10C-9 -2 -4 1 1 .6C8 0 10 -6 6 -11C2 -15 -7 -17 -9 -10Z", 0.8));
      // Whoever sings shakes its wings.
      at(g, 1, -13, 0.07 * shakes - 0.12 * sings, 1, () => fill(g, sheen, "M-2 -1C4 -1 8 3 11 9.4C4 10.6 -2 7 -2 -1Z"));
      for (const [x, y] of [[-5.4, -12], [-4, -8], [-1.6, -5], [2.4, -11], [5.4, -7.4], [8.4, -5]] as const) oval(g, speck, x, y, 0.62);
      at(g, -4, -17.4 + 0.5 * shakes - swells, 0, 1, () => {
        const way = 1 - 2 * away;
        g.scale(Math.abs(way) < 0.3 ? 0.3 * (way < 0 ? -1 : 1) : way, 1);
        g.rotate(0.62 * lifts + 0.12 * sings);
        const beak = wash(ink.sun, 1, 0.86);
        plate(g, beak, `M-4.4 -2.4L-13.4 ${-2.6 - 3.4 * sings}L-5 .4Z`, 0.6);
        plate(g, beak, `M-4.4 .2L${-12.4 + 2 * sings} ${-1 + 4.8 * sings}L-3.6 2Z`, 0.6);
        plate(g, feather, "M-5.6 -.4C-6 -6.4 3.4 -7.4 5 -2C6 2 3 5.4 -1 5C-4 4.6 -5.4 2.6 -5.6 -.4Z", 0.8);
        fill(g, sheen, "M-1 -5.6C3 -6 5 -2.4 4 1C2 .4 0 -2 -1 -5.6Z");
        for (const [x, y] of [[1.4, 1.6], [3, -1.4], [-1, 3.4]] as const) oval(g, speck, x, y, 0.55);
        if (laughs > 0.4) return line(g, white, 1.2, "M-4.2 -1q1.8 -2.4 3.8 0");
        oval(g, white, -2.2, -1.6, 2.1);
        if (open < 0.3) return line(g, feather, 2.4, "M-3.8 -1.6h3");
        oval(g, black, -2.2 + 0.8 * gaze[0], -1.6 + 0.8 * gaze[1], 1.15);
      });
    });
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          for (const [x, y, tilt] of [[-286, -84, 2], [-196, -92, -3], [-104, -86, 1], [-20, -94, 3], [150, -90, -3], [218, -82, 2]] as const) {
            line(g, near, 3, `M${x} -4L${x + tilt} ${y}`);
            line(g, near, 2, `M${x + tilt - 12} ${y + 7}h24M${x + tilt - 9} ${y + 15}h18`);
          }
        });
        meadow(g, 23, 20);
        // What is left of a wall, and what holds it together.
        shade(g, 74, 36);
        const wall = `M41 ${FLOOR + 1}V-31H46V-44H53V-51H66V-57H90V-51H99V-43H107V-30H112V-17H117V${FLOOR + 1}Z`;
        plate(g, joint, wall, 0.9);
        g.save();
        g.clip(new Path2D(wall));
        for (let i = 0; i < 9; i++) for (let k = 0; k < 7; k++) fill(g, brick, `M${35 + 14 * k + (i % 2) * 7} ${FLOOR - 5 - 6.6 * i}h12.8v5.4h-12.8Z`);
        g.restore();
        line(g, rim, 0.9, wall);
        ivy(g, 89, FLOOR, 21, 40, 4, 6.2, 9, { k: 0.9, edge: 0.3, rise: (v) => 1 - 0.5 * v, tints: greens(0.95) });
        grass(g, [[40, 12], [47, 8], [84, 9], [116, 13], [150, 10], [-52, 12], [-96, 9], [-140, 13]], 15);
        // What should be in the wall lies in the grass: this one does not ring.
        rod(g, ebonite, 1.3, `M80 -11Q81 ${FLOOR - 1} 92 ${FLOOR + 0.6}Q108 ${FLOOR + 3} 126 ${FLOOR - 0.6}`, 0.9);
        at(g, 126, FLOOR - 1.4, -0.3, 1.4, () => {
          for (const y of [-2, 1.4]) rod(g, wash(ink.steel, 0.9, 0.85), 1.1, `M8 ${y}h5`, 0.9);
          plate(g, dial, "M0 -1.6L3 -4H8.4V3.4H3L0 1Z", 0.8);
        });
        at(g, FLOWER, FLOOR + 1, 0, 2, () => flower(g, 0, 0, 12, "daisy", () => 0.5, 0.95));
        // The lamp over it.
        shine(g, 80, -80, 48, 1, FLOOR, [-81, 4.6]);
        rod(g, wash(ink.steel, 0.9, 0.7), 1.6, "M101 -40V-84Q101 -91 92 -91Q81 -91 80 -87");
        plate(g, glass(tone(0.24, ink.sun), `rgb(${ink.lamp})`), "M76 -82.6Q80 -77 84 -82.6Z", 0.6);
        plate(g, wash(ink.steel, 0.9, 0.7), "M72.6 -82Q74 -88 80 -88Q86 -88 87.4 -82Z", 0.8);

        // The telephone.
        const { x, y: top, wide, high } = PHONE;
        plate(g, body, `M${x + 3} ${top}H${x + wide - 3}Q${x + wide} ${top} ${x + wide + 0.4} ${top + 3}L${x + wide + 1.6} ${top + high - 3}Q${x + wide + 1.6} ${top + high} ${x + wide - 2} ${top + high}H${x + 2}Q${x - 1.6} ${top + high} ${x - 1.6} ${top + high - 3}L${x - 0.4} ${top + 3}Q${x} ${top} ${x + 3} ${top}Z`, 0.9);
        fill(g, `rgba(255,255,255,${light ? 0.4 : 0.14})`, `M${x + 2} ${top + 2.4}h3l-1 ${high - 6}h-3Z`);
        const [cx, cy] = [x + wide / 2 + 0.6, top + 17.6];
        oval(g, rim, cx, cy, 10.6);
        oval(g, dial, cx, cy, 10);
        for (let i = 0; i < 10; i++) oval(g, dark, cx + 7.2 * Math.cos(-0.9 - i * 0.52), cy + 7.2 * Math.sin(-0.9 - i * 0.52), 1.35);
        oval(g, body, cx, cy, 3.6);
        // Its hook.
        rod(g, wash(ink.steel, 0.9, 0.8), 1.8, `M${x - 1} ${HOOK[1]}H${HOOK[0] + 1}Q${HOOK[0] - 2} ${HOOK[1]} ${HOOK[0] - 2} ${HOOK[1] - 3}`);
      },
      moves: (g, t) => {
        behind(g, () => {
          // Wires that hang loose, and the tall grass under them.
          const swing = 5 * often(t, 7);
          for (const [x, y, to, down] of [[-272, -77, -211, -85], [-187, -85, -115, -79], [-95, -79, -29, -87], [163, -83, 208, -75]] as const) line(g, near, 1.1, `M${x} ${y}Q${(x + to) / 2 + swing} ${y + 26} ${to} ${down}`);
          for (const { x, high, lean } of reeds) {
            const sways = lean + 2.4 * often(t, 12, x * 0.03);
            line(g, pale, 1.8, `M${x} -4Q${x} ${-high * 0.6} ${x + sways} ${-high}`);
          }
        });
        const u = (t + BEGINS) % ROUND;
        const x = GOES(u)[0];
        const speed = (GOES(u + 0.05)[0] - GOES(u - 0.05)[0]) / 0.1;
        const moves = Math.min(1, Math.abs(speed) / 8);
        const runs = smooth(speed / 14);
        const sings = Math.max(momentOf(u, [RINGS[0]], 1.7, 0.14), momentOf(u, [RINGS[1]], 0.9, 0.14), 1 - smooth((u - 0.8) / 0.14));
        /** Who, me? It looks round once whether it still works, and is all innocence again. */
        const away = smooth((u - 3.5) / 0.3) * (1 - smooth((u - 12.6) / 0.35)) * (1 - momentOf(u, [5.6], 1.1, 0.22));
        const laughs = momentOf(u, [13.4], 3.2, 0.2);
        at(g, ...PERCH, 0, 1.2, () => starling(g, {
          away, sings, laughs, lifts: 0.5 * away + 0.08 * away * often(t, 30), swells: smooth((u - 17.8) / 0.9) * (1 - smooth((u - 19.2) / 0.3)),
          open: blinks(t, 9.7), gaze: mix([-0.5, 0.7], [-0.4, -0.7], away),
        }, t));
        rings(g, [PERCH[0] - 22, PERCH[1] - 21.4], sings, t);

        // It turns round when it hears it, and once more when it leans at the wall with the receiver.
        const way = -1 + 2 * smooth((u - 0.7) / 0.3) * (1 - smooth((u - 3.3) / 0.4));
        const turned = Math.abs(way) < 0.3 ? 0.3 * (way < 0 ? -1 : 1) : way;
        const inFrame = ([px, py]: Place): Place => [(px - x) / turned, py - FLOOR];
        // Where the receiver is: on its hook, or at the side of the can where an ear would be.
        const takes = smooth((u - HAS[0] - 0.4) / 0.6) * (1 - smooth((u - HAS[1]) / 0.6));
        const shakes = momentOf(u, [6.7], 1, 0.2) * often(t, 150);
        const place = mix([HOOK[0] - 1, HOOK[1] + 4], [x + 13.4, FLOOR - 28.6 + shakes], takes);
        cord(g, [PHONE.x + 3, PHONE.y + PHONE.high], [place[0] + 2, place[1] + 12]);

        const startles = momentOf(u, [0.4], 0.5, 0.12);
        const reaches = smooth((u - HAS[0]) / 0.4) * (1 - smooth((u - HAS[1] - 0.6) / 0.4));
        const looksUp = smooth((u - LOOKS_UP) / 0.4) * (1 - smooth((u - 12.2) / 0.4));
        const shrugs = momentOf(u, [SHRUGS], 0.8, 0.25);
        const smells = smooth((u - 16.2) / 0.6) + (1 - smooth(u / 0.5));
        shade(g, x, 17);
        at(g, x, FLOOR, 0, 1, () => {
          g.scale(turned, 1);
          robot(g, 0, 0, {
            hip: [0, -17 - 3 * startles - 1.8 * runs * Math.abs(Math.sin((x / 15) * TAU)) + 1.6 * shrugs + 0.4 * often(t, 20)],
            tip: 0.14 * runs - 0.1 * looksUp + 0.16 * smells + 0.03 * often(t, 10),
            feet: threeSteps(speed < 0 ? -x : x, moves),
            hands: [
              // Its hands are on its hips. Hanging down they would be two more legs among the three.
              mix(mix([9.6, -19], [15, -40], Math.max(startles, runs)), [13, -26], shrugs),
              mix(mix([-9.6, -19], [-12, -38], Math.max(startles, runs)), inFrame([place[0] + 2, place[1] + 1]), reaches),
            ],
            elbows: [[1, 0.3], [-1, 0.3]],
            gaze: mix(mix([0.7, 0.2], [0.3, 0.8], smells), [-0.9, -0.9], looksUp),
            glows: 0.4,
            lid: 0.36 * takes * (1 - looksUp) * (1 - momentOf(u, [6.7], 1, 0.2)) + 0.2 * smells * (1 - startles),
          }, () => at(g, 0, 0, 0, 1, () => {
            g.scale(1 / turned, 1);
            receiver(g, [place[0] - x, place[1] - FLOOR], -0.12 * takes);
          }));
        });
      },
    },
  };
};
