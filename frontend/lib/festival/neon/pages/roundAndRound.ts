import type { MakeOwnPage } from "../../costume";
import { smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix } from "../../people";
import { blinks } from "../../small";
import { stillAwake } from "./stillAwake";

/** The washing machine, its round window, the basket somebody put down before it, and the shop's front. */
const MACHINE = { x: 142, half: 38, top: -88, eye: [142, -46], glass: 25 } as const;
const [BASKET, SHOP] = [72, { left: -150, right: -20, top: -84, sill: -14 }] as const;
/** Three times a minute it washes, stands still, and washes again. */
const ROUND = 20;
const [SLOWS, STANDS, GOES_ON] = [14, 16, 18.8];
/** A head goes round with the washing, once in six seconds, as far as a neck will go; then it comes all the way back at once. */
const [SPEED, NECK, BACK] = [360 / 6, 200, 1];

/** How far round the washing is after `s` seconds of a round, in degrees: whole turns only, or the next round began with a jump. */
const drum = (s: number) => {
  const slowing = (a: number, b: number, x: number) => { const p = Math.min(1, Math.max(0, (x - a) / (b - a))); return (b - a) * (p - (p * p) / 2); };
  const starting = (a: number, b: number, x: number) => { const p = Math.min(1, Math.max(0, (x - a) / (b - a))); return ((b - a) * p * p) / 2; };
  const gone = Math.min(s, SLOWS) + slowing(SLOWS, STANDS, s) + starting(GOES_ON, ROUND, s);
  const all = SLOWS + (STANDS - SLOWS) / 2 + (ROUND - GOES_ON) / 2;
  return (gone / all) * 360 * Math.round((all * SPEED) / 360);
};

/** Status: three in the morning in the laundrette. An owl looks at the washing, and goes round with it for as long as a neck will allow. */
export const roundAndRound: MakeOwnPage = (look) => {
  const kit = stillAwake(look);
  const { ink, light, tone, pick, wash, rim, shell, shellDark, steel, steelDark, plate, floor, farWindows, farSign, spill, glass, burns, pale, near, hint, window: farLamp, behind, dark, TAU } = kit;
  const [feathers, wing, breast] = [pick("#a58a72", "#8e7560"), pick("#836a55", "#66523f"), pick("#efe2cc", "#d8c6aa")];
  const things = [wash(ink.pink), wash(ink.amber), wash(ink.lime), wash(ink.cyan), wash(ink.violet)];
  const beak = pick("#f0a03c", "#e2953a");

  /** One round head: the face is all that shows which way is up. */
  const head = (g: Pen, turned: number, looks: readonly [number, number], open: number) => at(g, 0, -29, turned, 1, () => {
    plate(g, feathers, "M-12.4 -5L-13.6 -15.6Q-7 -14.6 -4 -11.6Q0 -12.6 4 -11.6Q7 -14.6 13.6 -15.6L12.4 -5C15 3 9 11 0 11S-15 3 -12.4 -5Z", 1.1);
    fill(g, breast, "M0 -7C-3 -10.4 -11.6 -8.6 -11.4 -1C-11.2 6 -4 8.8 0 9C4 8.8 11.2 6 11.4 -1C11.6 -8.6 3 -10.4 0 -7Z");
    for (const x of [-5.4, 5.4]) {
      oval(g, light ? "#ffffff" : "#f6ecd8", x, -1.4, 4.7, Math.max(0.7, 4.7 * open));
      if (open > 0.3) oval(g, dark, x + looks[0], -1.4 + looks[1], 2.7, 2.7 * open);
      if (open > 0.6) oval(g, "#ffffff", x + looks[0] + 0.8, -2.4 + looks[1], 0.8);
    }
    plate(g, beak, "M-2 2.2Q0 1 2 2.2L0 6.4Z", 0.6);
  });

  return {
    isInside: true,
    beside: {
      view: (g) => {
        floor(g);
        // A shop front: one wide pane, and a street with nobody in it.
        const { left, right, top, sill } = SHOP;
        behind(g, () => {
          fill(g, pale, `M${left} ${sill}V-58h30v-12h26V${sill}ZM-66 ${sill}V-66h28v10h18V${sill}Z`);
          farWindows(g, [left + 6, -50], [4, 3], [11, 10], (row, place) => (row * 3 + place) % 5 === 1);
          farSign(g, ink.cyan, `M${left + 40} -64V-44M${left + 44.4} -64V-44`);
          farSign(g, ink.pink, "M-60 -58H-44V-46H-60Z");
          farSign(g, ink.amber, "M-38 -38a6.6 6.6 0 1 0 6 9.4a7.4 7.4 0 0 1 -6 -9.4Z");
        });
        line(g, near, 2.4, `M${left} ${sill}V${top}H${right}V${sill}`);
        line(g, near, 4, `M${left - 6} ${sill}H${right + 6}`);
        line(g, near, 1.4, `M${left} ${top + 11}H${right}M${left + 72} ${top + 11}V${sill}`);

        const { x, half, top: up, eye, glass: r } = MACHINE;
        for (const dx of [-24, 24]) plate(g, steelDark, `M${x + dx - 5} 0V-5h10V0Z`, 0.8);
        plate(g, shell, `M${x - half} -4V${up + 6}Q${x - half} ${up} ${x - half + 6} ${up}H${x + half - 6}Q${x + half} ${up} ${x + half} ${up + 6}V-4Z`, 1.3);
        fill(g, shellDark, `M${x + half - 7} -5V${up + 1}H${x + half - 6}Q${x + half - 1} ${up + 1} ${x + half - 1} ${up + 6}V-5Z`);
        plate(g, steel, `M${x - half + 5} -78V-84h22V-78Z`, 0.8);
        oval(g, rim, x + 20, -81, 4.4);
        oval(g, wash(ink.pink), x + 20, -81, 3.2);
        oval(g, rim, ...eye, r + 5.4);
        oval(g, steel, ...eye, r + 4.2);
        oval(g, rim, ...eye, r + 0.9);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % ROUND;
        behind(g, () => {
          // Out there somebody sweeps, with a small lamp and no hurry.
          const p = (t / 60 + 0.62) % 1;
          const sweeper = SHOP.left - 26 + (SHOP.right - SHOP.left + 52) * p;
          g.save();
          g.beginPath();
          g.rect(SHOP.left + 1, SHOP.top, SHOP.right - SHOP.left - 2, SHOP.sill - SHOP.top - 1);
          g.clip();
          at(g, sweeper, SHOP.sill - 1, 0, 1, () => {
            fill(g, light ? hint(ink.wall, 0.34) : hint(ink.wall, 0.42), "M-16 -3V-13H-4L-1 -21H9L13 -11V-3Z");
            for (const wheel of [-10, 7]) oval(g, near, wheel, -3, 3);
            for (let i = 0; i < 3; i++) { const a = (t / 60) * TAU * 40 + (i * TAU) / 3; line(g, hint(ink.wall, 0.4), 1.6, `M15 -4l${5 * Math.cos(a)} ${2.6 * Math.sin(a)}`); }
            oval(g, burns ? farLamp(ink.lamp, 0.8) : hint(ink.amber, 0.5), 4, -23, 2.2, 1.7);
          });
          g.restore();
        });

        const { eye, glass: r } = MACHINE;
        const [ex, ey] = eye;
        spill(g, ex, ey, 58);
        // The one warm thing in the room, and all that happens in it.
        g.save();
        g.beginPath();
        g.arc(ex, ey, r, 0, TAU);
        g.clip();
        fill(g, glass(tone(0.2, ink.amber), "#f6d597"), `M${ex - r} ${ey - r}h${2 * r}v${2 * r}h${-2 * r}Z`);
        const round = drum(s);
        const pulled = 1 - smooth((s - STANDS + 1) / 1) * (1 - smooth((s - GOES_ON) / 0.8));
        at(g, ex, ey, (round / 360) * TAU, 1, () => {
          for (let i = 0; i < 3; i++) { const a = (i * TAU) / 3; line(g, tone(light ? 0.34 : 0.5, ink.amber), 2.4, `M${(r - 1) * Math.cos(a)} ${(r - 1) * Math.sin(a)}L${(r - 6) * Math.cos(a)} ${(r - 6) * Math.sin(a)}`); }
          // A sock, a shirt, a towel, another sock: one knows them again when they come by.
          at(g, 3, 13, 0.3 + 0.12 * often(33), 1, () => plate(g, things[0], "M-12 -4Q-4 -9 3 -6T13 -5Q15 2 9 5T-6 6Q-14 4 -12 -4Z", 0.8));
          at(g, -13, -3, 1.2 + 0.14 * often(39, 1), 1, () => plate(g, things[4], "M-9 -5L-4 -7Q0 -4 4 -7L9 -5L7 0L4.6 -1V8H-4.6V-1L-7 0Z", 0.8));
          at(g, 11, -8, -0.7 + 0.16 * often(36, 2), 1, () => { plate(g, things[2], "M-3 -9H4V2Q4 5 8 6Q10 10 5 10H0Q-3 9 -3 5Z", 0.8); line(g, shell, 1.3, "M-2.6 -6H3.6M-2.6 -3H3.6"); });
          at(g, -3, -15, 0.5 + 0.14 * often(31, 3), 1, () => plate(g, things[1], "M-8 -3H6Q9 1 6 4H-7Q-10 0 -8 -3Z", 0.8));
        });
        // The water keeps to the bottom, and goes up a little on the side where the drum goes up.
        const slope = 5 * pulled;
        fill(g, `rgba(${light ? "120,176,222" : "96,150,206"},${light ? 0.42 : 0.4})`, `M${ex - r} ${ey + 11 + slope + often(29)}Q${ex} ${ey + 14 + 1.4 * often(43)} ${ex + r} ${ey + 11 - slope - often(29)}V${ey + r}H${ex - r}Z`);
        for (let i = 0; i < 6; i++) {
          const p = ((t / 60) * 20 + i * 0.29) % 1;
          g.save();
          g.globalAlpha = 0.8 * Math.sin(Math.PI * p);
          oval(g, "#ffffff", ex - 15 + i * 6, ey + 20 - 11 * p, 1.6 + 0.5 * (i % 3));
          g.restore();
        }
        g.restore();
        line(g, light ? "rgba(255,255,255,0.8)" : "rgba(255,250,236,0.4)", 2, `M${ex - 16} ${ey - 13}Q${ex - 11} ${ey - 19} ${ex - 4} ${ey - 20.6}`);

        // Whoever it is that owns the basket is asleep somewhere.
        const beats = ROUND / 4;
        const cycle = s < SLOWS + 1 ? s % beats : 0;
        const goes = NECK / SPEED;
        const winding = s < SLOWS + 1 ? (cycle < goes ? NECK * (cycle / goes) : NECK * (1 - smooth((cycle - goes) / BACK))) : 0;
        const looksAtUs = smooth((s - STANDS) / 0.7) * (1 - smooth((s - GOES_ON) / 0.9));
        const hurry = Math.sin(Math.PI * Math.min(1, Math.max(0, (cycle - goes) / BACK)));
        at(g, BASKET, 0, 0, 1, () => {
          plate(g, wash(ink.cyan, 0.7, 0.62), "M-27 -22H27L22.6 -1Q22 0 20 0H-20Q-22 0 -22.6 -1Z", 1.1);
          line(g, wash(ink.cyan, 1, 0.44), 1.5, "M-17 -16L-15 -5M-8.6 -16L-7.6 -5M0 -16V-5M8.6 -16L7.6 -5M17 -16L15 -5");
          plate(g, wash(ink.violet), "M-24 -23Q-20 -31 -13 -26Q-9 -30 -6 -23Z", 0.8);
          line(g, rim, 5.2, "M-28 -23H28");
          line(g, wash(ink.cyan, 0.7, 0.72), 3.4, "M-28 -23H28");
        });
        at(g, BASKET + 6, -25 + 0.5 * often(15), 0, 1, () => {
          line(g, beak, 2.4, `M-4.6 ${1 - 0.5 * often(15)}v1.6M4.6 ${1 - 0.5 * often(15)}v1.6`);
          plate(g, wing, "M-8 -2L-12 7Q-9 9.6 -4 3Z", 0.8);
          plate(g, feathers, "M-11.4 -18Q-14 -4 -6 0H6Q14 -4 11.4 -18Z", 1.1);
          fill(g, breast, "M-7 -18Q-8.6 -5 -3.6 -1.6H3.6Q8.6 -5 7 -18Z");
          line(g, feathers, 1.1, "M-4 -13q1.6 2 3.2 0M1 -13q1.6 2 3.2 0M-1.6 -8.6q1.6 2 3.2 0");
          for (const side of [-1, 1]) at(g, side * 11, -16, side * (-0.05 - 0.5 * hurry), 1, () => plate(g, wing, `M${-side * 2} -1Q${side * 4.4} 3 ${side * 1.6} 13Q${-side * 2.6} 10 ${-side * 2} -1Z`, 0.9));
          const [lx, ly] = mix([1.7, 0.2], [0, 0.3], looksAtUs);
          head(g, (winding / 360) * TAU + 0.42 * looksAtUs + 0.05 * often(23), [lx, ly], blinks(t, 15 / 7));
        });
      },
    },
  };
};
