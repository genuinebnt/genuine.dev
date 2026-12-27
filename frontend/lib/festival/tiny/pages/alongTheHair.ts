import type { MakeOwnPage } from "../../costume";
import { TAU, seeded, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { FLOOR, onBoard, type Who } from "./onBoard";

/** The hair: from the pin on the high tower to the one on the low house, and how much it hangs through. */
const [HIGH, LOW, SAGS]: [Place, Place, number] = [[-172, -92], [196, -45], 8];
/** Where they get in, and where the cushion is. */
const [TOP, STOP] = [-74, 104];
/** Three times a minute: when they are down, how long they sit there, and when they are up again. The minute begins on the way down. */
const [ROUND, BEGINS, DOWN, STAYS, UP] = [20, 3.7, 6.6, 3.4, 8];
const SIZE = 0.56;
/** So far below the hair is the wire they sit on. */
const HANGS = 38;
const ROOF = FLOOR - 45;

/** The threads of which a ball of fluff is made: short bends that lie across one another, and some that stand off. */
const THREADS = (() => {
  const q = seeded(8);
  return Array.from({ length: 34 }, () => {
    const [turn, far, long, bend] = [TAU * q(), 3 + 9 * q(), 0.4 + 0.7 * q(), 2.4 * (q() - 0.3)];
    const spot = (a: number, r: number) => `${(r * Math.cos(a)).toFixed(1)} ${(r * Math.sin(a) - 0.6).toFixed(1)}`;
    return `M${spot(turn, far)}Q${spot(turn + long / 2, far + bend)} ${spot(turn + long, far + bend * 0.8)}`;
  }).join("");
})();

/** Graph: a hair has been lost in here, and hangs from the high tower to the low house. It has become a cable railway, with a paper clip for a car. */
export const alongTheHair: MakeOwnPage = (look) => {
  const { ink, light, tone, wash, rim, plate, rod, board, rays, shine, glass, person, faces, often, pale, near, behind, window, pick } = onBoard(look);
  const riders: readonly (Who & { x: number })[] = [
    { x: -21, size: SIZE, head: faces.bob, coat: ink.plum, legs: ink.slate },
    { x: -1.5, size: SIZE, head: faces.crop, coat: ink.gold, legs: ink.denim },
    { x: 18, size: SIZE, head: faces.red, coat: ink.leaf, legs: ink.slate },
  ];
  const winder: Who = { size: 0.5, head: faces.scarf, coat: ink.blue, legs: ink.slate };
  const hair = pick("#8a5f45", "#a67c62");
  const thread = wash(ink.red, 0.9, 0.86);
  const steel = wash(ink.tin, 1, 0.92);

  const { ends, windows } = (() => {
    const q = seeded(31);
    const flats = [[-252, 78, 3], [-122, 60, 2], [-34, 84, 3], [66, 66, 2], [150, 80, 3]] as const;
    return {
      ends: flats,
      windows: flats.flatMap(([x, , floors]) => Array.from({ length: floors * 3 }, (_, i) => ({ x: x + 7 + 13 * (i % 3), y: -20 - 21 * Math.floor(i / 3), from: 4 + 50 * q(), isLit: q() < 0.5 }))),
    };
  })();

  /** How high the hair is at x, with the car at `car`: it gives a little under it, and trembles. */
  const hairAt = (x: number, car: number, trembles: number) => {
    const s = (x - HIGH[0]) / (LOW[0] - HIGH[0]);
    const ends = 4 * s * (1 - s);
    return HIGH[1] + (LOW[1] - HIGH[1]) * s + ends * (SAGS + trembles) + 3 * ends * Math.max(0, 1 - Math.abs(x - car) / 90);
  };
  /** The car, its longest wire on y 0: one wire with three bends, as they all are. */
  const wires = "M28 -28H-36A14 14 0 0 0 -36 0H40A11.6 11.6 0 0 0 40 -23.2H-25A8.6 8.6 0 0 0 -25 -6H22";

  return {
    hasNoSky: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          // Round towers, and flats one on the other on their short legs.
          for (const [x, wide, high] of [[-300, 34, 66], [-190, 40, 84], [-158, 26, 52], [24, 30, 58], [126, 22, 46], [204, 30, 60]] as const) {
            fill(g, pale, `M${x} -4V${-high}Q${x + wide / 2} ${-high - 5} ${x + wide} ${-high}V-4Z`);
            fill(g, near, `M${x + wide - 9} -4V${1 - high}l5 1V-4Z`);
          }
          for (const [x, , floors] of ends) for (let i = 0; i < floors; i++) {
            fill(g, near, `M${x} ${-12 - 21 * i}h46v-15h-46Z`);
            for (let leg = 0; leg < 4; leg++) fill(g, near, `M${x + 4 + 11.6 * leg} ${-13 - 21 * i}h3v8h-3Z`);
          }
          for (const { x, y, isLit } of windows) if (!light && isLit) fill(g, window(ink.lamp, 0.34), `M${x} ${y}h6v-5.6h-6Z`);
          rays(g, [[-140, 18], [10, 13], [120, 22]]);
        });
        board(g, 33);
        // The high tower: a can with its stripe. On it, the pin that holds the hair.
        const can = [wash(ink.dimm, 0.8, 0.72), wash(ink.dimm, 1, 0.56), wash(ink.cream, 0.96, 0.8)];
        plate(g, can[0], `M-210 ${FLOOR}V${ROOF}H-124V${FLOOR}Q-167 ${FLOOR + 5} -210 ${FLOOR}Z`, 0.8);
        fill(g, can[1], `M-210 ${FLOOR}V${ROOF}H-200V${FLOOR + 1.6}Z`);
        fill(g, can[2], `M-150 ${FLOOR + 2}V${ROOF}H-134V${FLOOR + 1.2}Z`);
        for (const y of [-38, -28, -18]) line(g, can[1], 2.4, `M-146 ${y}H-138`);
        plate(g, wash(ink.tin, 0.8, 0.76), `M-210 ${ROOF}Q-167 ${ROOF - 6} -124 ${ROOF}Q-167 ${ROOF + 6} -210 ${ROOF}Z`, 0.8);
        // The low house, with the cushion in front of it.
        plate(g, wash(ink.slate, 0.94, 0.72), `M166 ${FLOOR - 4}V${FLOOR - 30}H224V${FLOOR - 4}Z`, 0.8);
        for (let x = 171; x < 224; x += 12) plate(g, wash(ink.tin, 0.9, 0.7), `M${x} ${FLOOR - 4}h4.4v5h-4.4Z`, 0.6);
        plate(g, wash(ink.gold, 0.8, 0.6), `M188 ${FLOOR - 4}V${FLOOR - 20}Q188 ${FLOOR - 24} 193 ${FLOOR - 24}Q198 ${FLOOR - 24} 198 ${FLOOR - 20}V${FLOOR - 4}Z`, 0.7);
      },
      moves: (g, t) => {
        // One window after the other goes on, and in the end they go to bed.
        for (const { x, y, from, isLit } of windows) {
          const on = isLit ? 0 : momentOf(t, [from * 0.72], 14, 1.2);
          if (on < 0.02) continue;
          g.globalAlpha = on;
          fill(g, light ? pale : window(ink.lamp, 0.34), `M${x} ${y}h6v-5.6h-6Z`);
          g.globalAlpha = 1;
        }

        const u = (t + BEGINS) % ROUND;
        const isUp = u > DOWN + STAYS;
        const since = u - DOWN;
        const bounce = since > 0 && !isUp ? Math.exp(-since * 2.2) * Math.sin(since * 7) : 0;
        const k = u < DOWN ? (u / DOWN) ** 1.5 : isUp ? 1 - smooth((u - DOWN - STAYS) / UP) : 1;
        const x = TOP + (STOP - TOP) * k - 7 * Math.abs(bounce);
        const loose = 1 - 0.6 * smooth(since / 0.6) + 0.6 * smooth((u - ROUND + 1) / 0.9);
        const trembles = 3 * bounce + 0.7 * often(t, 60) * loose;
        const wheel: Place = [x, hairAt(x, x, trembles)];

        // They wind it up again. The thread is red.
        const [spool, winds] = [[-157, ROOF - 9] as Place, smooth((since - STAYS + 0.2) / 0.5) * (1 - smooth((u - ROUND + 0.8) / 0.6))];
        const turns = TAU * 7 * k;
        rod(g, steel, 2, `M${HIGH[0]} ${ROOF}V${HIGH[1] - 2}`);
        line(g, thread, 1, `M${spool[0]} ${spool[1] - 5}L${HIGH[0] + 3} ${HIGH[1] + 5}${Array.from({ length: 12 }, (_, i) => {
          const s = (i + 1) / 12;
          const at = HIGH[0] + 3 + (x - HIGH[0] - 3) * s;
          return `L${at} ${hairAt(at, x, trembles) + 5 * (1 - s) + (1 - winds) * 14 * s * (1 - s) + 2 * s}`;
        }).join("")}`);
        oval(g, rim, HIGH[0] + 0.5, HIGH[1] + 6, 3.2);
        for (const side of [-1, 1]) plate(g, wash(ink.gold, 0.9, 0.72), `M${spool[0] + side * 6 - 1.2} ${spool[1] - 9}h2.4v18h-2.4Z`, 0.6);
        plate(g, thread, `M${spool[0] - 4.8} ${spool[1] - 4 - 2 * (1 - k)}h9.6v${8 + 4 * (1 - k)}h-9.6Z`, 0.6);
        const crank: Place = [spool[0] + 11 + 1.4 * Math.sin(turns), spool[1] - 1 - 4.4 * Math.cos(turns)];
        rod(g, steel, 1.1, `M${spool[0] + 7} ${spool[1]}H${spool[0] + 9}L${crank}h3.4`);
        const stands: Place = [-137, ROOF + 1.6];
        const inHand = ([px, py]: Place): Place => [(px - stands[0]) / 0.5, (py - stands[1]) / 0.5];
        person(g, ...stands, winder, {
          hands: [inHand([crank[0] + 2, crank[1]]), mix([10, -14], [15, -36], (1 - winds) * momentOf(t, [ROUND - BEGINS + 0.6, 2 * ROUND - BEGINS + 0.6, 3 * ROUND - BEGINS + 0.6 - 60], 3, 0.5))],
          mood: { gaze: mix([0.8, 0.1], [-0.6, 0.4], winds), open: blinks(t, 5), laughs: 0.4 },
        });

        // The hair, with an end that curls where nobody needs it.
        let path = `M${HIGH[0] - 26} ${HIGH[1] + 15}C${HIGH[0] - 34} ${HIGH[1] + 4} ${HIGH[0] - 18} ${HIGH[1] - 6} ${HIGH}`;
        for (let at = HIGH[0] + 8; at < LOW[0]; at += 8) path += `L${at} ${hairAt(at, x, trembles).toFixed(2)}`;
        rod(g, wash(ink.tin, 1, 0.9), 2, `M${LOW[0]} ${FLOOR - 30}V${LOW[1] - 2}`);
        line(g, hair, 1.7, `${path}L${LOW}C${LOW[0] + 14} ${LOW[1] + 1} ${LOW[0] + 24} ${LOW[1] + 6} ${LOW[0] + 17} ${LOW[1] + 12}`);

        // A ball of fluff stops them.
        const squeezed = Math.max(0, x + 53 - 154);
        at(g, 160 + squeezed * 0.4, FLOOR - 12, 0, 1, () => fluff(g, 1 - squeezed * 0.05));

        // The paper clip, those who sit in it, and its lamp.
        const swing = 0.05 * often(t, 14) * loose + 0.12 * bounce;
        at(g, wheel[0], wheel[1], swing, 1, () => {
          line(g, rim, 0.9, `M0 0L-30 ${HANGS - 28}M0 0L30 ${HANGS - 28 + 4.4}`);
          const lampAt: Place = [-37, HANGS - 32.6];
          shine(g, lampAt[0], lampAt[1], 40);
          at(g, 0, HANGS, 0, 1, () => rod(g, steel, 2.3, wires));
          plate(g, glass(tone(0.24, ink.yellow), `rgb(${ink.lamp})`), `M${lampAt[0] - 3} ${lampAt[1] + 3.4}v-4q0 -3.4 3 -3.4q3 0 3 3.4v4Z`, 0.7);
          for (const [i, who] of riders.entries()) {
            const hops = 5 * Math.abs(bounce) * (1 - 0.2 * i);
            const cheers = momentOf(u, [0.4], DOWN - 0.2 - 0.3 * i, 0.5);
            const sways = 1.2 * often(t, 24, i);
            const sits = HANGS + 14 * SIZE - 1 - hops;
            person(g, who.x, sits, who, {
              hands: [mix([-6.6, -22.4], [-11.6 + sways, -45], i === 0 ? 0 : cheers), mix([6.6, -22.4], [11.6 + sways, -45], cheers)],
              feet: [[-3.4 + sways * 0.8, 1.4], [3.4 + sways * 0.8, 0.6 + 0.8 * often(t, 20, i * 2)]],
              mood: { gaze: mix([0.8, 0.1], [-0.7, -0.4], winds), open: blinks(t + 6 * i, 8), laughs: 0.25 + 0.7 * cheers },
            }, () => at(g, -who.x / SIZE, (HANGS - sits) / SIZE, 0, 1 / SIZE, () => {
              // They sit on the lower wire, and the inner one goes across their laps.
              g.beginPath();
              g.rect(who.x - 9.75, -10, 19.5, 7.6);
              g.clip();
              rod(g, steel, 2.3, wires);
            }));
          }
        });
        oval(g, rim, wheel[0], wheel[1], 3.6);
        oval(g, steel, wheel[0], wheel[1], 2.4);
        // Some of it flies up.
        if (since > 0 && since < 3) for (let i = 0; i < 6; i++) {
          const age = since / 3;
          g.globalAlpha = 0.7 * (1 - age);
          oval(g, wash(ink.dust, 0.7, 0.7), 152 + 5 * i - 14 * age + 8 * Math.sin(i * 2), FLOOR - 24 - 16 * smooth(age * 1.5) - (i % 3) * 4, 1 + (i % 2) * 0.6);
          g.globalAlpha = 1;
        }
      },
    },
  };

  /** Dust that has rolled itself up: soft, with threads that stand off. */
  function fluff(g: Pen, wide: number) {
    g.scale(wide, 1);
    const [body, dark] = [wash(ink.dust, 0.5, 0.62), wash(ink.dust, 0.8, 0.84)];
    oval(g, body, 0, -0.6, 11.4, 11);
    line(g, dark, 0.6, THREADS);
  }
};
