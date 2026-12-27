import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { waypoints } from "../../waypoints";
import { FLOOR, grownOver } from "./grownOver";

/** Three times a minute it nearly gets there. The minute begins with its tip a hand's breadth from the upper floor. */
const [ROUND, BEGINS] = [20, 9.9];
/** The escalator: where its lowest step comes out, how far one step is, and how many of them there are. It runs down, so many steps in a second. */
const FOOT: Place = [76, -10];
const STEP = { wide: 13, high: 7.4 };
const [STEPS, DOWN] = [7.8, 0.6] as const;
const HEAD: Place = [FOOT[0] + STEPS * STEP.wide, FOOT[1] - STEPS * STEP.high];
/** In a round the tip takes twelve steps up, one every so often, and has as many as the escalator takes back: then it is where it was. */
const HOPS = { many: 12, first: 0.5, every: 0.78, long: 0.34 };
/** On which step it stands when a round begins. */
const STARTS = 1.05;
/** The sign at its foot. */
const SIGN: Place = [44, -62];
/** The rail one holds on to, so far over the steps. */
const RAIL = 23;

/** Changelog: the escalator of the old store still runs, and it runs down. The vine wants up. One step, another one, and it is carried down again; by now a whole heap of it lies at the bottom, in flower. */
export const theVineWantsUp: MakeOwnPage = (look) => {
  const { ink, light, wash, rim, white, plate, rod, shade, meadow, grass, fern, burns, often, near, pale, behind, trail } = grownOver(look);
  const [steel, steelDark, steelLight] = [wash(ink.steel, 0.92, 0.66), wash([92, 106, 114], 0.95, 0.56), wash([214, 222, 222], 0.97, 0.72)];
  const [cream, creamDark, rubber] = [wash([238, 226, 200], 0.97, 0.66), wash([212, 194, 160], 0.96, 0.56), wash([58, 66, 72], 0.97, 0.7)];
  const [stalk, leafy, leafyLight, leafyDark] = [wash([112, 162, 82], 0.96, 0.84), wash([126, 180, 92], 0.96, 0.84), wash([164, 206, 110], 0.96, 0.88), wash([84, 138, 80], 0.96, 0.74)];
  const [violet, violetDark, pink, pinkDark] = [wash([150, 122, 206], 0.96, 0.9), wash([112, 84, 170], 0.95, 0.8), wash([238, 150, 178], 0.97, 0.9), wash([206, 104, 140], 0.95, 0.8)];
  const panel = wash([214, 232, 234], 0.9, 0.24);

  /** A place on the stairs, counted in steps from the foot, and so much over the line that joins their edges. */
  const onSlope = (steps: number, over = 0): Place => [FOOT[0] + steps * STEP.wide, FOOT[1] - Math.max(0, steps) * STEP.high - over];
  const heart = (g: Pen, x: number, y: number, size: number, turn: number, colour: string) => at(g, x, y, turn, size, () => {
    plate(g, colour, "M0 0C.3 -.7 1.2 -.8 1.4 -.1C1.5 .5 .7 1.1 0 1.9C-.7 1.1 -1.5 .5 -1.4 -.1C-1.2 -.8 -.3 -.7 0 0Z", 0.6 / size);
    line(g, stalk, 0.5 / size, "M0 .2V1.3");
  });
  /** A bindweed's bloom, seen from in front. */
  const bloom = (g: Pen, x: number, y: number, r: number, turn: number, isPink = false) => at(g, x, y, turn, r, () => {
    plate(g, isPink ? pink : violet, "M0 -1C.42 -1.06 .62 -.86 .95 -.31C1.14 .1 .96 .4 .59 .81C.28 1.1 -.28 1.1 -.59 .81C-.96 .4 -1.14 .1 -.95 -.31C-.62 -.86 -.42 -1.06 0 -1Z", 0.7 / r);
    line(g, isPink ? pinkDark : violetDark, 0.9 / r, "M0 -.86V0M.82 -.27L0 0M.5 .7L0 0M-.5 .7L0 0M-.82 -.27L0 0");
    oval(g, white, 0, 0, 0.34);
    oval(g, wash([250, 206, 96], 0.97, 0.9), 0, 0, 0.17);
  });

  /** What holds the steps, behind them and before them. */
  const back = (g: Pen) => {
    const [[fx, fy], [hx, hy]] = [FOOT, HEAD];
    plate(g, panel, `M${fx - 16} ${FLOOR + 1}V${fy - RAIL + 8}Q${fx - 14} ${fy - RAIL} ${fx - 4} ${fy - RAIL + 1}L${hx - 4} ${hy - RAIL}Q${hx} ${hy - RAIL - 1} ${hx + 6} ${hy - RAIL - 1}H${hx + 18}Q${hx + 26} ${hy - RAIL - 1} ${hx + 26} ${hy - RAIL + 9}V${hy + 1}H${hx + 1}V${hy + 11}L${fx + 8} ${fy + 6}Z`, 0.8);
    if (burns) {
      // From dusk on a light shines down from under the rail.
      const [mx, my] = onSlope(STEPS / 2, RAIL);
      const falls = g.createLinearGradient(mx, my, mx + 11, my + 19);
      const warm = light ? [255, 206, 116] : ink.lamp;
      for (const [share, much] of [[0, light ? 0.95 : 0.8], [0.3, light ? 0.55 : 0.36], [1, 0]] as const) falls.addColorStop(share, `rgba(${warm},${much})`);
      fill(g, falls, `M${fx - 15} ${fy + 2}V${fy - RAIL + 8}Q${fx - 14} ${fy - RAIL} ${fx - 4} ${fy - RAIL + 1}L${hx - 4} ${hy - RAIL}H${hx + 25}V${hy + 1}H${hx}L${fx} ${fy + 4}Z`);
    }
    line(g, `rgba(255,255,255,${light ? 0.8 : 0.16})`, 1.2, [0.18, 0.42, 0.66, 0.9].map((k) => { const [x, y] = onSlope(STEPS * k); return `M${x - 6} ${y - 5}l9 -13`; }).join(""));
    const rail = `M${fx - 14} ${fy - 6}C${fx - 24} ${fy - 9} ${fx - 20} ${fy - RAIL - 2} ${fx - 5} ${fy - RAIL}L${hx - 4} ${hy - RAIL - 1}Q${hx} ${hy - RAIL - 3} ${hx + 6} ${hy - RAIL - 3}H${hx + 18}C${hx + 32} ${hy - RAIL - 3} ${hx + 32} ${hy - 7} ${hx + 22} ${hy - 7}`;
    rod(g, rubber, 3.2, rail, 1);
  };
  const front = (g: Pen) => {
    const [[fx, fy], [hx, hy]] = [FOOT, HEAD];
    // The body of it, and the upper floor it comes from.
    plate(g, cream, `M${fx - 14} ${FLOOR + 1}V${fy - 0.4}H${fx + 2}L${fx + 11} ${fy + 3}L${hx + 2} ${hy + 9}V${hy + 21}L${fx + 37} ${FLOOR + 1}Z`, 0.9);
    fill(g, creamDark, `M${hx + 1.6} ${hy + 16.6}V${hy + 20.4}L${fx + 36} ${FLOOR + 0.6}H${fx + 28}Z`);
    // Which way it goes, as it is painted on its side.
    for (const k of [0.3, 0.55, 0.8]) {
      const [x, y] = onSlope(STEPS * k, -16.4);
      line(g, wash([84, 128, 168], 0.96, 0.8), 2.2, `M${x + 8.6} ${y - 5.4}L${x - 3.6} ${y + 1.6}M${x + 0.6} ${y - 5}L${x - 3.8} ${y + 1.7}L${x + 4} ${y + 2.8}`);
    }
    plate(g, steelLight, `M${fx - 15} ${fy - 2}H${fx + 3}L${fx + 5} ${fy}H${fx - 15}Z`, 0.7);
  };
  /** What it says at the foot of a stair that comes down: no way up. */
  const noEntry = (g: Pen) => {
    rod(g, steel, 2.4, `M${SIGN[0]} ${FLOOR}V${SIGN[1]}`);
    oval(g, rim, ...SIGN, 12);
    oval(g, white, ...SIGN, 11.2);
    oval(g, wash([212, 62, 56], 0.98, 0.88), ...SIGN, 9.8);
    fill(g, white, `M${SIGN[0] - 6.6} ${SIGN[1] - 2.1}h13.2v4.2h-13.2Z`);
  };
  const upperFloor = (g: Pen) => {
    const [hx, hy] = HEAD;
    shade(g, 212, 9);
    plate(g, creamDark, `M206 ${FLOOR + 0.6}V${hy + 8}H218V${FLOOR + 0.6}Z`, 0.9);
    plate(g, cream, `M${hx + 1} ${hy + 1}H236V${hy + 11}H${hx + 1}Z`, 0.9);
    plate(g, steelLight, `M${hx - 4} ${hy - 1.4}H${hx + 16}V${hy + 1.4}H${hx + 1}Z`, 0.7);
  };
  /** The steps, `gone` so many further down than at the start of the round. */
  const stairs = (g: Pen, gone: number) => {
    g.save();
    g.beginPath();
    const [[fx, fy], [hx, hy]] = [FOOT, HEAD];
    for (const place of [[fx, fy - 9], [hx, hy - 9], [hx, hy + 14], [fx + 14, fy + 6.6], [fx, fy + 6.6]] as const) g.lineTo(...place);
    g.clip();
    for (let n = Math.floor(gone) - 1; n < gone + STEPS + 1; n++) {
      const [x, y] = onSlope(n - gone);
      fill(g, steelDark, `M${x.toFixed(2)} ${y.toFixed(2)}h${STEP.wide + 0.4}v14h${-STEP.wide - 0.4}Z`);
      fill(g, steel, `M${(x + 2).toFixed(2)} ${(y + 2.6).toFixed(2)}h${STEP.wide - 1.8}v14h${1.8 - STEP.wide}Z`);
      line(g, steelLight, 1.7, `M${x.toFixed(2)} ${y.toFixed(2)}h${STEP.wide}`);
      line(g, wash([244, 200, 84], 0.97, 0.84), 1.7, `M${x.toFixed(2)} ${y.toFixed(2)}h2.6`);
      line(g, rim, 0.6, `M${x.toFixed(2)} ${(y + 0.8).toFixed(2)}v${STEP.high}`);
    }
    g.restore();
  };

  /** The vine as it lies on the steps, from the heap to its tip, `tip` steps up. Its leaves stay on the step they have grown on. */
  const vine = (g: Pen, gone: number, on: number, { rears, reaches, droops, t }: { rears: number; reaches: number; droops: number; t: number }) => {
    const [low, last] = [Math.floor(gone) - 3, Math.floor(on)];
    const hop = on - last;
    const lies = (n: number): Place => { const [x, y] = onSlope(n - gone); return [x + STEP.wide * 0.5, y - 1.6]; };
    let path = `M${lies(low)}`;
    for (let n = low; n < last; n++) {
      const [x, y] = onSlope(n + 1 - gone);
      path += n + 1 - gone < 0.2 ? `L${lies(n + 1)}` : `Q${x - 1} ${y + STEP.high - 1.4} ${x - 0.6} ${y - 0.4}Q${x + 0.4} ${y - 3.4} ${lies(n + 1)}`;
    }
    // From the last step it holds on to, the tip rises, and with a leap it sets itself down on the next one.
    const from = lies(last);
    const to = lies(last + 1);
    const lands = mix(from, to, smooth(hop));
    const leap = Math.sin(Math.PI * hop);
    const base: Place = [lands[0], lands[1] - 6 * leap];
    const tip: Place = [base[0] + 5 + 3.4 * rears + 11 * reaches + 3 * droops, base[1] - 11 - 3 * rears - 3 * reaches + 5.4 * droops];
    const neck = `L${base}C${base[0] + 3 - 3 * droops} ${base[1] - 5 * droops} ${base[0] - 1 + 3 * reaches} ${tip[1] - 0.6 - 7 * droops} ${tip}`;
    const knee = hop > 0.02 ? `Q${(from[0] + base[0]) / 2} ${from[1] - 1 - 5 * leap} ${base}` : "";
    const whole = path + knee + neck;
    line(g, rim, 3.6, whole);
    line(g, stalk, 2.3, whole);
    for (let n = low; n <= last; n++) {
      const [x, y] = lies(n);
      const k = ((n % 12) + 12) % 12;
      const grown = smooth((on - n + 0.5) / 1.4);
      if (grown < 0.1) continue;
      const sways = 0.08 * often(t, 14, k);
      heart(g, x - 2.4, y - 0.6, 4.3 * grown, 2.6 + 0.3 * (k % 3) + sways, k % 2 ? leafy : leafyLight);
      heart(g, x + 3, y - 1, 3.9 * grown, -2.5 - 0.25 * (k % 2) + sways, k % 3 ? leafyDark : leafy);
      const opens = smooth((on - n - 1.6) / 1.4);
      if (k % 3 === 1 && opens > 0.05) bloom(g, x + 0.6, y - 5.4 * opens, 4.6 * opens, 0.2 * k + sways, k % 2 > 0);
    }
    // Its tip: two young leaves like hands, and a tendril that feels for the next step.
    const [x, y] = tip;
    const feels = 0.3 * often(t, 33);
    const [cx, cy] = [x + 6 + 5 * reaches - 3 * droops, y - 2.6 + 9 * droops - 1 * reaches + feels];
    const curl = `M${x} ${y}Q${x + 3 + 3 * reaches} ${y - 2.4} ${cx} ${cy}q3 .4 2.6 2.8q-.6 1.9 -2.3 1.1q-1.2 -.9 -.1 -1.7`;
    line(g, rim, 2, curl);
    line(g, leafyLight, 1.1, curl);
    heart(g, x, y, 3.8, 2.7 - 0.5 * rears - 1.9 * droops, leafyLight);
    heart(g, x + 0.6, y + 0.4, 3.4, -1.9 + 0.5 * rears + 1.5 * droops - 0.3 * reaches, leafy);
  };
  /** What lies at the bottom by now: where each leaf of it is, and how it is turned. The upper ones are drawn last. */
  const heap = Array.from({ length: 44 }, (_, i) => {
    const k = (i * 0.618) % 1;
    const side = 2 * k - 1;
    const up = (((i * 7) % 44) / 44) * (1 - side ** 2) ** 0.7;
    return { x: 39 + 25 * side, y: FLOOR - 6 - 16 * up, turn: 0.9 * side * -1 + 0.6 * Math.sin(i * 3.7), size: 4.8 + 1.3 * Math.sin(i * 2.3), tint: i % 5 };
  }).sort((a, b) => b.y - a.y || a.x - b.x).reverse();
  const flowers = [[22, -10, 4.8, 0], [31, -19, 5.6, 1], [43, -23, 6, 0], [41, -9, 5.2, 1], [54, -15, 5.6, 0], [61, -7, 4.6, 1]] as const;

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // The other floors of the store: galleries over arches, and it has all become a hanging garden.
          for (const [x, wide] of [[-326, 78], [-240, 78], [-154, 78], [30, 78], [116, 78]] as const) for (const [floor, high] of [[-4, 40], [-52, 34]] as const) {
            fill(g, pale, `M${x} ${floor}V${floor - high - 8}H${x + wide + 8}V${floor}H${x + wide}V${floor - high * 0.6}Q${x + wide} ${floor - high} ${x + wide / 2 + 4} ${floor - high}Q${x + 8} ${floor - high} ${x + 8} ${floor - high * 0.6}V${floor}Z`);
          }
          line(g, near, 1.4, "M-326 -62H-68M-326 -56H-68M30 -62H202M30 -56H202");
          for (let x = -320; x < 200; x += 8) if (x < -68 || x > 30) line(g, near, 0.8, `M${x} -62v6`);
          // The shaft of the lift.
          line(g, pale, 2.4, "M-52 -4V-100H2V-4M-52 -52H2");
        });
        meadow(g, 83, 20);
        upperFloor(g);
        noEntry(g);
        shade(g, 100, 40);
        back(g);
        grass(g, [[134, 9], [150, 12], [168, 8], [196, 11], [224, 10], [-30, 9], [-74, 11]], 51);
        fern(g, 158, FLOOR + 1, 16, 0.9);
        fern(g, 226, FLOOR + 1, 13, 0.9);
      },
      moves: (g, t) => {
        behind(g, () => {
          // The lift works too. A small tree goes up in it, and down.
          const up = 44 * (0.5 - 0.5 * Math.cos((t / 30) * TAU));
          line(g, near, 1, `M-25 -100V${-38 - up}`);
          fill(g, near, `M-46 ${-6 - up}V${-38 - up}H-4V${-6 - up}H-7V${-34 - up}H-43V${-6 - up}Z`);
          oval(g, near, -25, -22 - up, 10, 9);
          fill(g, near, `M-26 ${-16 - up}h2v6h-2ZM-31 ${-11 - up}h12l-2 6h-8Z`);
          for (const [x, y, long] of [[-290, -56, 22], [-214, -56, 16], [-120, -56, 24]] as const) {
            const sways = 2 * often(t, 7, x);
            line(g, near, 1.6, `M${x} ${y}q1 ${long * 0.6} ${sways} ${long}M${x + 7} ${y}q1 ${long * 0.4} ${sways * 0.7} ${long * 0.66}M${x - 7} ${y}q1 ${long * 0.4} ${sways * 0.6} ${long * 0.5}`);
          }
        });
        const u = (t + BEGINS) % ROUND;
        const gone = DOWN * u;
        const steps = (u - HOPS.first) / HOPS.every;
        const hop = Math.min(HOPS.many, Math.max(0, Math.floor(steps)) + (steps < 0 ? 0 : Math.min(1, ((steps % 1) * HOPS.every) / HOPS.long)));
        const isUp = HOPS.first + HOPS.many * HOPS.every;
        stairs(g, gone + 0.5);
        front(g);
        const climbs = u < isUp ? Math.max(0, 1 - Math.abs((((steps % 1) + 1) % 1) * HOPS.every - HOPS.long * 0.5) / 0.4) : 0;
        const [reaches, droops] = waypoints([[isUp - 0.6, 0, 0], [isUp + 0.5, 1, 0], [isUp + 2.2, 1, 0], [isUp + 3.4, 0, 0.9], [ROUND - 1.6, 0, 0.9], [ROUND - 0.4, 0, 0]])(u);
        vine(g, gone + 0.5, STARTS + 0.45 - 0.5 + hop, { rears: climbs, reaches, droops, t });
        for (const [i, { x, y, turn, size, tint }] of heap.entries()) heart(g, x, y, size, turn + 0.05 * often(t, 9 + (i % 4), i), [leafyDark, leafy, leafyDark, leafyLight, leafy][tint]);
        for (const [i, [x, y, r, isPink]] of flowers.entries()) bloom(g, x, y, r, i + 0.08 * often(t, 11, i * 2), isPink > 0);
        for (const [x, long, seed] of [[208, 19, 5], [226, 26, 8]] as const) trail(g, x + 0.5 * often(t, 8, seed), HEAD[1] + 10, long, 4.6, ((n) => () => ((n = (n * 16807) % 2147483647) - 1) / 2147483646)(seed * 71), 0.9);
      },
    },
  };
};
