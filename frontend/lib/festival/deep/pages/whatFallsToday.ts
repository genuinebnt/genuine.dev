import type { MakeOwnPage } from "../../costume";
import { flowing, tapered } from "../../flowing";
import { elbow } from "../../joints";
import { TAU, haze, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import type { Place } from "../../people";
import { blinks, eyes, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { seabed } from "./seabed";

/** Where the two chairs stand, and where things come down. */
const [CHAIRS, FALLS] = [[-16, 46], 142] as const;
/** When something appears up there, counted from the full twenty seconds, and when it has come to rest. A hat takes its time. */
const [STARTS, LANDS] = [-7, [5.4, 5, 7.4]] as const;
/** The crab that fetches it all: in from the right, takes hold, and out again, backwards. */
const [COMES, HAS, GONE] = [7.8, 9.8, 13];
const CRAB = waypoints([[COMES, 262, 0], [HAS, FALLS + 29, 0], [HAS + 0.4, FALLS + 29, 0], [GONE, 290, 0]]);

/** Follow: two old lobsters in their deck chairs, heads back. Something always comes down from up there. Today it has been a teapot so far. */
export const whatFallsToday: MakeOwnPage = (look) => {
  const { light, wash, rim, soft, outlined, ball, tube, within, sea, bed, bedAt, pebbles, blade, shine, burns, pale, near, behind, dark, white, ...ink } = seabed(look);
  /** She is red, and he is blue, as lobsters are. Each: the shell, what is in the shade, and what is in the light. */
  const [HIS, HERS] = [
    [wash([86, 122, 184], 0.92, 0.82), wash([58, 88, 148], 0.94, 0.66), wash([160, 188, 222], 0.94, 0.78)],
    [wash([222, 88, 78], 0.92, 0.82), wash([178, 58, 60], 0.94, 0.66), wash([240, 158, 134], 0.94, 0.78)],
  ] as const;
  const [wood, metal] = [wash([190, 144, 96], 0.9, 0.72), wash(ink.brass, 0.86, 0.74)];
  const cloths = [[wash([238, 192, 96], 0.8, 0.66), white], [wash(ink.kelp, 0.7, 0.62), white]] as const;

  /** A deck chair that looks to the right. It is 46 wide. */
  const chair = (g: Pen, [cloth, stripe]: readonly [string, string]) => {
    for (const [colour, wide] of [[rim, 3.8], [wood, 2.2]] as const) line(g, colour, wide, "M-33 -64L17 .4M24 -18L-15 .4M-6 -4H14");
    outlined(g, cloth, "M-34.4 -64L-29.4 -66C-24 -46 -12 -22 -2 -15C6 -11.4 16 -14 24.4 -20L25.6 -16.4C17 -8 4 -5 -5 -10C-17 -18 -30 -46 -34.4 -64Z", 0.9);
    line(g, stripe, 1.4, "M-31.4 -62C-26 -44 -14 -20.6 -3.4 -12.6C5 -8.4 16 -11 24 -17.6");
  };
  /** An old lobster in it, its head at the upper end. `nod` turns the head to the other one or back up; `claw` lifts the front claw. */
  const lobster = (g: Pen, { nod, breath, open, claw, sways, isShe }: { nod: number; breath: number; open: number; claw: number; sways: number; isShe: boolean }) => {
    const [red, redDark, redLight] = isShe ? HERS : HIS;
    // The tail hangs over the edge of the chair, with its fan.
    const tail: Place[] = [[-4, -20], [6, -17 - breath * 0.4], [16, -21], [23, -20], [27, -12], [28, -6]];
    outlined(g, redDark, "M28 -8L22 .6L27 1.6L30 -3L33.4 1L37 -1.6L31 -9Z", 0.8);
    outlined(g, red, tapered(tail, (k) => 6.8 - 3.4 * k), 0.9);
    line(g, redDark, 0.9, "M4 -24L5 -11.6M10.4 -25L11 -13M16.4 -27L18 -15.4M22 -26L25.6 -16M30.4 -15L24 -12");
    // Legs that are folded over the belly, for there is nowhere to go.
    for (const [x, y] of [[-9, -25], [-5, -22], [-1, -20.4]] as const) { line(g, rim, 2.6, `M${x} ${y}l6 -4.6l5 4`); line(g, redDark, 1.3, `M${x} ${y}l6 -4.6l5 4`); }
    const back = `M-20 -46C-15 -${50 + breath * 0.6} -8 -46 -4 -38C-1 -${32 + breath * 0.4} 0 -25 -2 -18C-6 -13.6 -10 -16 -12.6 -21C-17 -29 -21 -38 -20 -46Z`;
    outlined(g, red, back, 0.95);
    within(g, back, () => { fill(g, redLight, "M-9 -47C-3 -40 0 -30 -1 -16H4V-50Z"); line(g, redDark, 0.9, "M-15.6 -32Q-9 -33 -4 -38M-12 -24Q-7 -25 -2.6 -28"); });
    // The two claws: one on the arm rest, one that has something to say.
    const pincer = (x: number, y: number, turn: number, s: number) => at(g, x, y, turn, s, () => {
      outlined(g, red, "M-1.6 -2C1 -6 7 -8 12 -6.4C15 -5.4 17 -3 17.6 -1L9.6 -1.4L16.4 2C14 5 8 6 4 4.4C1 3.4 -1.4 1.4 -1.6 -2Z", 0.9 / s);
      line(g, redLight, 0.9, "M3 -3.4Q7 -5.4 11 -4.6");
    });
    tube(g, wood, 2, "M-17 -28.6H12M9 -28V-14");
    tube(g, red, 3.4, "M-13 -39Q-11 -31.4 -4 -31.4");
    pincer(-4, -31.6, 0.02, 0.84);
    const [hx, hy] = [1 + 4 * claw, -35.4 - 12 * claw];
    tube(g, red, 3.4, `M-7 -42L${elbow([-7, -42], [hx, hy], 7, [0, 1])}L${hx} ${hy}`);
    pincer(hx, hy, 0.1 - 0.7 * claw, 0.92);
    at(g, -14, -47, -0.62 + 0.52 * nod, 1, () => {
      // The feelers go first, then the head with its eyes on two stalks.
      const feelers = `M6 -10Q${20 + sways} -23 ${37 + sways * 2} ${-22 - sways}M4 -11Q${10 + sways} -28 ${26 + sways * 2.4} ${-31 + sways}`;
      line(g, rim, 1.7, feelers);
      line(g, red, 0.8, feelers);
      outlined(g, red, "M-7 1C-9 -6 -6 -13 0 -14C7 -14.6 13 -11 14.4 -5C14 -.6 9 2.4 4 3C-1 3.6 -5.6 3.4 -7 1Z", 0.95);
      line(g, redDark, 0.8, "M-3 -9Q-5 -4 -3 1");
      for (const [x, y] of [[2.6, -14], [9.4, -12.4]] as const) {
        line(g, rim, 2.7, `M${x} ${y + 1}L${x + 0.8} ${y - 3}`);
        line(g, red, 1.4, `M${x} ${y + 1}L${x + 0.8} ${y - 3}`);
        ball(g, "#ffffff", x + 1, y - 5.4, 3, 3, 0, 0.7);
        eyes(g, [[x + 2, y - 5.6]], 1.6, open, dark);
      }
      if (isShe) line(g, metal, 1.1, "M.4 -19.6a3.6 3.6 0 1 0 7.2 0a3.6 3.6 0 1 0 -7.2 0M7.4 -19a3.6 3.6 0 1 0 7 1M7.4 -20l.4 .4");
      // Age shows: he has a moustache with two ends that curl up.
      if (!isShe) {
        outlined(g, white, "M13 -3.8Q15.6 -5 17.4 -2.8Q18.6 -1.4 20.2 -3Q20.6 .6 17.4 .8Q14.4 .8 13 -1.4Q11.4 1.8 7.6 2Q3.2 2 2.4 -2.2Q4.4 -.8 6 -2.4Q9 -5.6 13 -3.8Z", 0.7);
        line(g, soft, 0.6, "M12 -2.8Q9 -2.8 6.4 -.2M14.2 -2.8Q16 -2.6 17.4 -1");
      }
      else line(g, rim, 0.9, "M8 -1Q10.6 .4 12.6 -1.6");
      oval(g, light ? "rgba(255,196,170,.6)" : "rgba(255,196,170,.3)", 3, -4.4, 2, 1.3);
    });
  };

  const things = [
    // The teapot, with its lid still on.
    (g: Pen) => {
      line(g, rim, 4, "M-10 -14Q-19 -14 -17.6 -7Q-16 -2.4 -9 -3.4");
      line(g, white, 2, "M-10 -14Q-19 -14 -17.6 -7Q-16 -2.4 -9 -3.4");
      outlined(g, white, "M9 -12Q15 -12 16.6 -17.4L20.4 -16.4Q18.6 -6 8 -3.4Z", 0.9);
      const pot = "M-11.6 -9C-11.6 -16 -6 -18 0 -18C6 -18 11.6 -16 11.6 -9C11.6 -3 7 0 5 0H-5C-7 0 -11.6 -3 -11.6 -9Z";
      outlined(g, white, pot, 0.95);
      within(g, pot, () => { line(g, wash(ink.water, 0.94, 0.8), 1.8, "M-13 -5H13"); for (const x of [-5.6, 0, 5.6]) oval(g, wash(ink.water, 0.94, 0.8), x, -10, 1.6); });
      outlined(g, white, "M-6 -17.6Q0 -21.6 6 -17.6Z", 0.8);
      ball(g, wash(ink.water, 0.94, 0.8), 0, -21, 1.7, 1.7, 0, 0.7);
    },
    // A boot.
    (g: Pen) => {
      outlined(g, wash([150, 106, 72], 0.92, 0.72), "M-10 -25H3L4 -11C8 -9 15 -9 16 -3.4V-1H-10Z", 0.95);
      line(g, rim, 0.9, "M-10 -21H3.4");
      outlined(g, wash([92, 66, 52], 0.94, 0.62), "M-11 -1.6H17V1H1V0H-2V1H-11Z", 0.8);
      line(g, white, 0.9, "M.6 -19l3 1M1 -16l3 1M1.4 -13l3.4 1M4 -18q4 -3 6 0M4 -17q3 4 6 3");
    },
    // A straw hat, with a ribbon.
    (g: Pen) => {
      outlined(g, wash([232, 202, 130], 0.92, 0.78), "M-21 -2Q-12 -6 0 -6Q12 -6 21 -2Q12 2 0 2Q-12 2 -21 -2Z", 0.9);
      outlined(g, wash([240, 214, 148], 0.92, 0.82), "M-10.6 -4C-11 -13 -7 -16.4 0 -16.4C7 -16.4 11 -13 10.6 -4Q0 -1 -10.6 -4Z", 0.9);
      line(g, wash(ink.pink, 0.94, 0.8), 3, "M-10 -6Q0 -3.4 10 -6");
      line(g, soft, 0.6, "M-8 -11Q0 -8.6 8 -11M-16 -2.4Q0 .8 16 -2.4");
    },
  ];
  /** The small crab. It walks to the side, as crabs do, and has got strong from it. */
  const crab = (g: Pen, step: number, holds: number, open: number) => {
    for (const side of [-1, 1]) for (const [dx, late] of [[5, 0], [8, 2], [10, 4]] as const) line(g, wash([176, 130, 70], 0.92, 0.66), 1.3, `M${side * (dx - 3)} -5L${side * (dx + 1.4)} ${-7 + 0.6 * Math.sin(step + late)}L${side * (dx + 3) + 1.2 * Math.sin(step + late)} ${-Math.max(0, 1.4 * Math.cos(step + late * side))}`);
    outlined(g, wash([224, 176, 100], 0.92, 0.78), "M-9 -7C-8 -12 8 -12 9 -7C8 -2.6 -8 -2.6 -9 -7Z", 0.8);
    for (const x of [-3, 2.4]) { line(g, rim, 1, `M${x} -10.6V-13`); ball(g, "#ffffff", x, -14, 1.7, 1.7, 0, 0.6); eyes(g, [[x - 0.4, -14]], 1, open, dark); }
    line(g, rim, 0.8, "M-2 -6.4Q0 -5 2 -6.4");
    for (const [from, x, y] of [[-8, -11 - 3 * holds, -10.6 - 1.4 * holds], [-5.4, -8 - 4 * holds, -13.4 - 4 * holds]] as const) {
      line(g, wash([176, 130, 70], 0.92, 0.66), 1.7, `M${from} -8.6L${x + 0.4} ${y}`);
      at(g, x, y, Math.PI + 0.3, 0.42, () => outlined(g, wash([224, 176, 100], 0.92, 0.78), "M-1.6 -2C1 -6 7 -8 12 -6.4C15 -5.4 17 -3 17.6 -1L9.6 -1.4L16.4 2C14 5 8 6 4 4.4C1 3.4 -1.4 1.4 -1.6 -2Z", 1.6));
    }
  };

  return {
    hasNoSky: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          sea(g, [[-190, 30], [-30, 20], [112, 40]]);
          fill(g, pale, "M-345 0V-14C-260 -24 -170 -8 -80 -12C20 -16 120 -6 276 -14V0Z");
        });
        bed(g, 11);
        pebbles(g, 84, 0.6, 40, 10);
        if (burns) shine(g, CHAIRS[1] - 2, -6, 48);
        CHAIRS.forEach((x, i) => at(g, x, 0, 0, 1, () => chair(g, cloths[i])));
        // Under one of the chairs stands the lamp, for later.
        at(g, CHAIRS[1] + 1, 0, 0, 0.72, () => {
          outlined(g, metal, "M-5 .4V-2.4H5V.4ZM-4.4 -13H4.4L2.6 -16H-2.6Z", 0.9);
          outlined(g, burns ? "#ffe2a0" : light ? "#fdfcf4" : wash(ink.water, 1, 0.3), "M-3.6 -2.4Q-5.6 -8 -3.6 -13H3.6Q5.6 -8 3.6 -2.4Z", 0.9);
          line(g, rim, 0.9, "M-3 -15.6Q0 -21 3 -15.6");
        });
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % 20;
        const round = Math.floor(t / 20);
        behind(g, () => {
          // The world ends up there with a line. Whoever goes over it loses something every time.
          const x = 420 - (860 * ((t + 14) % 60)) / 60;
          const rides = 0.6 * often(9);
          fill(g, near, `M${x - 62} -124Q${x - 58} ${-96 + rides} ${x - 26} ${-92 + rides}H${x + 34}Q${x + 52} ${-94 + rides} ${x + 58} -124Z`);
          fill(g, near, `M${x - 14} ${-92.4 + rides}H${x + 22}V${-88 + rides}H${x - 8}Z`);
          line(g, near, 1.6, flowing(Array.from({ length: 53 }, (_, i): Place => [-350 + i * 12, -101 + 1.6 * Math.sin(i * 1.05 + (t / 60) * TAU * 6)])));
        });
        for (const [x, high, late, k] of [[-74, 26, 0, 0.62], [-67, 38, 0.8, 0.86], [-81, 19, 1.6, 0.62]] as const) blade(g, wash(ink.kelp, k, 0.56), x, 0, high, 4 + 3 * often(5, late), 4);

        // What is on its way: one thing that is coming down, or lies there and is fetched.
        const isNext = s > 20 + STARTS;
        const which = (round + (isNext ? 1 : 0)) % 3;
        const since = isNext ? s - 20 : s;
        const lands = LANDS[which];
        const down = Math.max(0, Math.min(1, (since - STARTS) / (lands - STARTS)));
        const isLight = which === 2;
        const swings = (1 - smooth((down - 0.86) / 0.14)) * Math.sin(down * TAU * (isLight ? 2.5 : 2) + 0.4);
        const [crabX] = CRAB(since);
        const towed = since > HAS ? crabX - (FALLS + 29) : 0;
        const ground = bedAt(FALLS) + 1.6;
        const x = FALLS + (isLight ? 25 : 16) * swings + towed;
        const y = -134 + (ground + 134) * (0.86 * down + 0.14 * smooth(down)) - (isLight ? 7 : 3) * Math.abs(swings);
        const settled = smooth((down - 0.9) / 0.1);
        if (since < GONE) at(g, x, y, (isLight ? 0.5 : 0.42) * swings * (1 - settled) - 0.1 * momentOf(since, [HAS], GONE - HAS, 0.3), which === 1 ? 0.96 : 1.06, () => things[which](g));
        // It sets itself down, with a small cloud.
        const puff = since - lands + 0.3;
        if (puff > 0 && puff < 2.6) for (const [dx, r] of [[-18, 7], [-9, 9], [2, 8], [12, 9], [21, 6]] as const) haze(g, FALLS + dx * (0.6 + 0.4 * smooth(puff)), -2 - 5 * smooth(puff / 1.6), r * (0.5 + 0.6 * smooth(puff)), 0.6 * r * (0.4 + 0.6 * smooth(puff)), 0, wash([206, 178, 130], 1, 0.6), 0.75 * smooth(puff / 0.2) * (1 - smooth((puff - 0.7) / 1.9)));
        if (since > COMES && since < GONE) at(g, crabX, ground - 0.6 - (since > HAS + 0.4 ? 0.8 * Math.abs(Math.sin(since * 9)) : 0), 0, 1.15, () => crab(g, crabX * 0.9, smooth((since - HAS + 0.3) / 0.4), blinks(t, 11.4)));

        // They look at each other, and nod. That was a good one.
        const looks = momentOf(s, [lands * (isNext ? 0 : 1) + 0.6 + (isNext ? 40 : 0)], 1.9, 0.4);
        const nods = looks * Math.max(0, Math.sin((s - lands - 1) * 5.6)) * 0.34;
        CHAIRS.forEach((cx, i) => at(g, cx, 0, 0, 1, () => {
          const isShe = i === 1;
          lobster(g, { nod: (isShe ? -0.9 : 0.9) * looks * 0.5 + nods + 0.05 * often(6, i * 2) + 0.3 * momentOf(s, [HAS + 0.6], 2, 0.5), breath: 0.9 * often(isShe ? 9 : 8, i), open: Math.min(blinks(t, 3.2 + i * 6.6), 1), claw: (isShe ? 1 : 0.4) * looks + 0.03 + 0.03 * often(10, i), sways: 2.4 * often(7, i * 1.8), isShe });
        }));
      },
    },
  };
};
