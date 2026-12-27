import type { MakeOwnPage } from "../../costume";
import { TAU, haze, seeded, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { FLOOR, onBoard, type Doing, type Who } from "./onBoard";

/** Three times a minute the fan stops for a moment. In a round: when they come down, when it begins again; the minute begins in the middle of it. */
const [ROUND, BEGINS, FALLS, RISES] = [20, 5.5, 13, 18.6];
/** The toothpick with the paper flag, and then the pins they hang on to: where, and how high they hold on. */
const STICK = -64;
const PINS = [{ x: -20, holds: 40 }, { x: 46, holds: 52 }, { x: 112, holds: 42 }] as const;
const PIN_TOP = 72;
const SIZE = 0.84;
/** What is over the pin while they fly: a place between their hands, beside their head. */
const GRIP: Place = [-0.6, -43];
/** How far they lie in the wind. */
const LIES = -1.25;
/** How far the fan has turned in a round: it runs down before they do, hardly moves, and starts again. In a round that is a whole number of turns. */
const SPINS = (() => {
  /** What has been covered `x` after a start in which the speed goes from nought to one. */
  const since = (x: number) => (x <= 0 ? 0 : x >= 1 ? x - 0.5 : x ** 3 - x ** 4 / 2);
  const far = (u: number) => u - 0.96 * 1.4 * since((u - FALLS + 0.8) / 1.4) + 0.96 * since(u - RISES + 0.5);
  return (u: number) => (21 * far(u)) / far(ROUND);
})();
/** Balls of dust that are on their way: when, and for how long. */
const ROLLS = [{ when: 4, long: 3.4 }, { when: 24, long: 3 }, { when: 43.4, long: 3.2 }] as const;
/** The fan: its middle, and how wide and high it is from where we stand. */
const FAN = { x: -128, y: -46, rx: 15, ry: 36 };
/** What gets the heat out of the machine: where each block of fins stands, how many it has, and how high it is. */
const FINS = [[-322, 7, 78], [-232, 5, 52], [-168, 9, 88], [-50, 6, 58], [32, 8, 82], [134, 6, 62], [212, 3, 84]] as const;

/** Changelog: the fan has been switched on. Who was just out for a walk holds on to a pin and flies in the wind like the flag beside them. */
export const holdTight: MakeOwnPage = (look) => {
  const { ink, light, tone, wash, rim, plate, rod, board, rays, shine, glass, person, faces, often, pale, near, behind } = onBoard(look);
  const crew: readonly Who[] = [
    { size: SIZE, head: faces.red, coat: ink.leaf, legs: ink.slate },
    { size: SIZE, head: faces.bun, coat: ink.gold, legs: ink.denim },
    { size: SIZE, head: faces.perm, coat: ink.plum, legs: ink.slate },
  ];
  const wood = wash([226, 196, 146], 0.94, 0.76);
  const [frame, frameDark, blade] = [wash(ink.slate, 0.84, 0.7), wash(ink.slate, 1, 0.5), wash(ink.dimm, 0.86, 0.76)];
  const q = seeded(14);
  const streaks = Array.from({ length: 11 }, () => ({ y: -14 - 78 * q(), late: q(), long: 12 + 22 * q(), runs: 34 + Math.floor(12 * q()) }));

  const bag = (g: Pen) => {
    line(g, rim, 1, "M-3.4 7Q0 -4 3.4 7");
    plate(g, wash([240, 226, 200], 0.96, 0.8), "M-6 6.6H6L5.2 19H-5.2Z", 0.7);
    line(g, wash(ink.leaf, 0.95, 0.8), 2, "M-2.6 6.4L-5 -1M-1.6 6.4L-1.4 -2");
    rod(g, wash([214, 160, 96], 0.95, 0.76), 2.4, "M3 6.6L6.4 -1");
    line(g, wash(ink.red, 0.7, 0.6), 1, "M-3 12.6H3");
  };
  const tumbles = (g: Pen) => {
    oval(g, wash(ink.dust, 0.42, 0.42), 0, 0, 10.4);
    line(g, wash(ink.dust, 0.95, 0.9), 0.8, "M-9 -3Q-2 -12 7 -7M-10 3Q-4 -6 9 -4M-7 8Q2 2 10 3M-3 11Q7 9 8 -8M-10 -1Q-8 9 3 10M-4 -10Q-9 2 -1 9M4 -10Q-2 0 6 9M-6 -8Q6 -6 9 5");
  };

  /** The square frame of the fan, seen from the side a little, and the hole its blades turn in. Round it goes a ring of light, as in all those that like to be seen. */
  const housing = (g: Pen) => {
    const { x, y, rx, ry } = FAN;
    plate(g, frameDark, `M${x - rx - 15} ${y - ry - 2}L${x - rx - 3} ${y - ry - 6}V${y + ry + 6}L${x - rx - 15} ${y + ry + 3}Z`, 0.8);
    plate(g, frame, `M${x - rx - 3} ${y - ry - 6}H${x + rx + 1}Q${x + rx + 4} ${y - ry - 6} ${x + rx + 4} ${y - ry - 2}V${y + ry + 2}Q${x + rx + 4} ${y + ry + 6} ${x + rx + 1} ${y + ry + 6}H${x - rx - 3}Z`, 0.8);
    oval(g, rim, x, y, rx + 0.8, ry + 0.8);
    oval(g, glass(tone(0.5, ink.yellow), `rgb(${ink.lamp})`), x, y, rx + 0.2, ry + 0.2);
    oval(g, rim, x, y, rx - 1.2, ry - 2.2);
    oval(g, light ? tone(0.82, [58, 70, 88]) : "#10151c", x, y, rx - 1.5, ry - 2.6);
    for (const dy of [-1, 1]) for (const dx of [-1, 1]) oval(g, wash(ink.tin, 0.95, 0.8), x + dx * (rx + 0.6), y + dy * (ry + 1.4), 1.3, 1.9);
  };
  const blades = (g: Pen, turn: number) => {
    const { x, y, rx, ry } = FAN;
    g.save();
    g.translate(x, y);
    g.scale((rx - 1.5) / (ry - 2.6), (ry - 2.6) / ry);
    for (let i = 0; i < 7; i++) at(g, 0, 0, turn + (i / 7) * TAU, 1, () => fill(g, blade, `M4 -5C14 -14 26 -15 ${ry - 3} -8C${ry - 2} -1 ${ry - 4} 4 ${ry - 8} 7C22 2 12 2 5 5Z`));
    oval(g, frameDark, 0, 0, 11);
    oval(g, wash(ink.red, 0.9, 0.8), 0, 0, 6.4);
    g.restore();
  };

  return {
    hasNoSky: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          for (const [x, many, high] of FINS) {
            for (let i = 0; i < many; i++) fill(g, i % 2 ? pale : near, `M${x + 10.4 * i} -4V${-high + 3}q0 -3 2.6 -3t2.6 3V-4Z`);
            fill(g, near, `M${x - 4} -4V-13H${x + 10.4 * many}V-4Z`);
          }
          rays(g, [[-196, 14], [-20, 22], [140, 13]]);
        });
        board(g, 23);
        shine(g, FAN.x, FAN.y, 66, 0.9, FLOOR);
        housing(g);
        // The toothpick with its flag, and its foot.
        plate(g, wood, `M${STICK - 2} ${FLOOR + 1}L${STICK - 1.8} -86L${STICK} -93L${STICK + 1.8} -86L${STICK + 2} ${FLOOR + 1}Z`, 0.8);
        oval(g, wash(ink.gold, 0.9, 0.66), STICK, FLOOR + 1.2, 6, 1.7);
        // The pins in their black strip.
        for (const { x } of PINS) {
          plate(g, wash(ink.gold, 0.96, 0.76), `M${x - 2.4} ${FLOOR}V${-PIN_TOP + 2.4}L${x - 1.2} ${-PIN_TOP}H${x + 1.2}L${x + 2.4} ${-PIN_TOP + 2.4}V${FLOOR}Z`, 0.8);
          line(g, light ? "rgba(255,255,255,.75)" : "rgba(255,255,255,.35)", 0.9, `M${x - 1} ${-PIN_TOP + 5}V${FLOOR - 10}`);
          plate(g, wash([70, 78, 92], 0.92, 0.6), `M${x - 9} ${FLOOR + 0.6}V${FLOOR - 6}L${x - 6} ${FLOOR - 9}H${x + 6}L${x + 9} ${FLOOR - 6}V${FLOOR + 0.6}Z`, 0.8);
        }
        // A pencil sharpener says how large all this is.
        at(g, 200, FLOOR + 1, 0.04, 1, () => {
          const metal = wash(ink.tin, 0.7, 0.84);
          plate(g, metal, "M-19 0Q-15 -27 -19 -54H19Q15 -27 19 0Z", 0.9);
          for (const side of [-1, 1]) for (let y = -45; y < -8; y += 5) line(g, wash(ink.tin, 1, 0.56), 0.9, `M${side * 17.4} ${y}H${side * 13.6}`);
          plate(g, wash(ink.tin, 0.24, 0.96), "M-9.6 -51H8.6L11.6 -4H-6.6Z", 0.8);
          line(g, rim, 0.6, "M5.4 -50.6L8.4 -4.4");
          oval(g, rim, 0, -28, 5);
          oval(g, metal, 0, -28, 4.2);
          line(g, rim, 1.2, "M-2.6 -30L2.6 -26");
        });
        // What it has left: a curl of wood with a red edge.
        plate(g, wash([232, 200, 152], 0.95, 0.76), `M166 ${FLOOR + 1}C162 -16 172 -22 181 -17L185 ${FLOOR + 1}Q176 -9 166 ${FLOOR + 1}Z`, 0.7);
        line(g, wash(ink.red, 0.9, 0.8), 1.7, `M166 ${FLOOR}C162 -16 172 -22 181 -17`);
      },
      moves: (g, t) => {
        const u = (t + BEGINS) % ROUND;
        /** How strongly it blows, and how far up each of them is: the last one comes down last. */
        const wind = 1 - smooth((u - FALLS + 0.3) / 0.6) + smooth((u - RISES) / 0.5);
        const isUp = (i: number) => 1 - smooth((u - FALLS - 0.12 * i) / 0.7) + smooth((u - RISES - 0.2 - 0.12 * i) / 0.7);
        // It runs down, stands almost still, and starts again; in a round it turns a whole number of times.
        blades(g, TAU * SPINS(u));

        behind(g, () => {
          // The dust leaves between the fins.
          for (const [x, y, late] of [[-250, -44, 0], [-120, -66, 0.4], [20, -40, 0.75], [120, -70, 0.2]] as const) {
            const k = (t / 6 + late) % 1;
            haze(g, x + 90 * k, y - 8 * k, 26 + 12 * k, 9 + 3 * k, 0, `rgb(${ink.dust})`, (light ? 0.34 : 0.2) * wind * Math.sin(Math.PI * k));
          }
        });
        for (const { y, late, long, runs } of streaks) {
          const k = ((t / 60) * runs + late) % 1;
          if (wind < 0.05) break;
          g.globalAlpha = 0.55 * wind * Math.sin(Math.PI * k);
          line(g, tone(light ? 0.4 : 0.44, [150, 164, 178]), 1, `M${-150 + 370 * k} ${y}q${long / 2} -2 ${long} 0`);
        }
        g.globalAlpha = 1;
        // Its flag of paper, with two points.
        const waves = (x: number) => wind * 3 * Math.sin(x / 7 - (t / 60) * TAU * 130) * (x / 34) + (1 - wind) * x * 0.5;
        const across = (x: number) => STICK + 1 + x * (1 - 0.6 * (1 - wind));
        const cloth = (from: number, to: number) => {
          let [upper, lower] = ["", ""];
          for (let x = 0; x <= 40; x += 4) {
            upper += `${x ? "L" : "M"}${across(x)} ${-84 + from + waves(x)}`;
            lower = `L${across(x)} ${-84 + to + waves(x)}${lower}`;
          }
          return `${upper}L${across(30)} ${-84 + (from + to) / 2 + waves(30)}${lower}Z`;
        };
        plate(g, wash(ink.gold, 0.92, 0.8), cloth(0, 20), 0.8);

        for (const { when, long } of ROLLS) {
          const k = (t - when) / long;
          if (k <= 0 || k >= 1) continue;
          const x = -96 + 300 * k;
          g.globalAlpha = smooth(k * 8) * smooth((1 - k) * 8);
          at(g, x, FLOOR - 8 - 8 * Math.abs(Math.sin(k * Math.PI * 3.5)), x / 9, 0.8, () => tumbles(g));
          g.globalAlpha = 1;
        }

        for (const [i, who] of crew.entries()) {
          const up = isUp(i);
          const { x: pin, holds } = PINS[i];
          const turn = up * (LIES + 0.05 * often(t, 34, -i * 1.1));
          const seen = ([px, py]: Place): Place => [SIZE * (px * Math.cos(turn) - py * Math.sin(turn)), SIZE * (px * Math.sin(turn) + py * Math.cos(turn))];
          const [gx, gy] = seen(GRIP);
          const [x, y] = mix([pin + 19, FLOOR], [pin - gx, -holds - gy], up);
          const flaps = 1.8 * often(t, 80, i) * up;
          const tidies = momentOf(u, [FALLS + 1.3 + 0.3 * i], 2.2, 0.3);
          const stands: readonly NonNullable<Doing["hands"]>[] = [[[-21.6, -31], [7, -21 + often(t, 90)]], [[-21.6, -31], [12.2, -42.4 + often(t, 70)]], [[-21.6, -31], [10, -18]]];
          const isLast = i === crew.length - 1;
          // Drawn the other way round, so that the upper arm is the one behind their head.
          at(g, x, y, turn, 1, () => {
            g.scale(-1, 1);
            person(g, 0, 0, who, {
              // All of them have both hands on it, except her: one is for the shopping.
              hands: [mix(mix([-9.4, -15], [-stands[i][1][0], stands[i][1][1]], tidies), isLast ? [-18.6, -17 + 2 * flaps] : [-9, -45], up), mix([-stands[i][0][0], stands[i][0][1]], [11.4, -39], up)],
              elbows: [[-1, 0.2], [1, 0.2]], hips: [-0.5 * flaps, -14], isBehind: up > 0.5,
              feet: [[-3.6 + 0.9 * up - flaps, 0], [3.6 - 0.9 * up - 0.6 * flaps, 0]], knees: [-0.4, 0], tilt: -1.02 * up,
              mood: { gaze: mix([i ? -0.4 : -0.9, 0.3 * tidies], [-0.2, -0.1], up), open: blinks(t + 5 * i, 4) * (1 - 0.2 * up), laughs: 0.3 + 0.7 * up, isMerry: up > 0.9 && i === 1 },
            }, ([left]) => {
              // Her shopping flies as well.
              if (isLast) at(g, ...left, up * (0.5 + 0.05 * flaps), 0.8, () => bag(g));
            });
          });
        }
      },
    },
  };
};
