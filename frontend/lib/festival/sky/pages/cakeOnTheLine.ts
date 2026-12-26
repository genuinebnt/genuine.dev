import type { MakeOwnPage } from "../../costume";
import { elbow, reachOf } from "../../joints";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place, type Skin } from "../../people";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { aloft } from "./aloft";

/** Twice in the minute a cake goes over: it arrives, its candles are blown out, it is eaten up, and what is left of it goes home. */
const [ROUND, ARRIVES, BLOWN, EATS, LEAVES, HOME] = [30, 5.4, 6.5, 7.5, 12.2, 20.6];
/** The two wheels, one at each end of the line, and how large they are. */
const [LEFT, RIGHT, WHEEL] = [{ x: -134, y: -80 }, { x: 192, y: -80 }, 10];
/** Where the walls of the two houses begin, behind which whatever is taken in is gone. */
const WALLS = [-146, 204] as const;
/** The rail of both balconies, the ground behind it, and how far under the line the board hangs. */
const [RAIL, FLOOR, HANGS] = [-25, -9, 35];
/** Where the board is hung up and by whom, where it is awaited and by whom, and how large the two are. */
const [FROM, BAKES, TO, STANDS, SIZE] = [-107, -134, 150, 181, 0.86];
/** Half an arm of theirs. */
const UPPER = 9.2;
/** Where the board is, from the second at which it is hung up. */
const WAY = waypoints([[0, FROM, 0], [5 + ARRIVES, TO, 0], [5 + LEAVES, TO, 0], [5 + HOME, FROM, 0], [26, FROM, 0], [27.3, -178, 0], [27.9, -178, 0], [29.2, FROM, 0], [ROUND, FROM, 0]]);
/** Three helpings. So long each of them takes, and so far the cake still goes after it. */
const [HELPING, LEFT_OVER] = [1.2, [15, 5, -5, -16]] as const;
/** From the hand to the end of the fork. */
const FORK = 14;
/** The line gives way a little where most of it is. */
const sags = (x: number, much: number) => much * (1 - ((x - (FROM + TO) / 2) / 150) ** 2);

/** Graph: between two balconies runs a line. On one of them somebody has a birthday, and what goes back is a plate with crumbs. */
export const cakeOnTheLine: MakeOwnPage = (look) => {
  const { ink, light, tone, wash, rim, white, shade, plate, bank, keel, floor, stands, shine, glass, pale, near, hint, behind, skins, head } = aloft(look);
  const [back, front] = [bank(31, 13, false), bank(12, 8, true)];
  const [sponge, icing, cherry] = [wash(ink.gold, 0.62, 0.66), light ? tone(0.36, ink.coral) : tone(0.72, [236, 176, 170]), wash(ink.coral, 1, 0.84)];
  const wax = [wash(ink.teal, 0.8, 0.7), wash(ink.leaf, 0.86, 0.7)] as const;

  /** The rail at the edge of a balcony, from `from` to `to`. */
  const rail = (g: Pen, from: number, to: number) => {
    let posts = "";
    for (let x = from + 3; x < to; x += 9.4) posts += `M${x} ${RAIL}V${FLOOR}`;
    line(g, rim, 0.9, posts);
    plate(g, white, `M${from} ${RAIL - 1.4}H${to}V${RAIL + 1.4}H${from}Z`, 0.7);
  };
  const guest = { coat: wash(ink.teal, 0.74, 0.62), coatDark: wash(ink.teal, 1, 0.46), legs: wash(ink.line, 0.8, 0.4), shoes: wash(ink.line, 1, 0.58) };
  const baker = { ...guest, coat: wash(ink.leaf, 0.76, 0.66), coatDark: wash(ink.leaf, 1, 0.52) };
  const crumb = light ? tone(1, [206, 150, 60]) : tone(0.86, [214, 168, 96]);

  /** The cake on the board that hangs on the line: `until` is how far of it there still is to the right, and `burning` from 0 to 1 how much its candles burn. */
  const board = (g: Pen, t: number, until: number, burning: number) => {
    line(g, rim, 0.7, `M-12 0L-22 ${HANGS}M12 0L22 ${HANGS}`);
    line(g, rim, 1.3, "M-12 -1.4a1.6 1.6 0 1 1 1.6 1.6M12 -1.4a1.6 1.6 0 1 0 -1.6 1.6");
    plate(g, wash(ink.gold, 0.4, 0.44), `M-25 ${HANGS}H25V${HANGS + 2.4}H-25Z`, 0.6);
    at(g, 0, HANGS, 0, 1, () => {
      plate(g, white, "M-19 -3.4Q-13 -.2 -8 0H8Q13 -.2 19 -3.4Q0 -5 -19 -3.4Z", 0.7);
      // What it was, one can still see: crumbs, a little cream, and the candles.
      const gone = 1 - smooth((until + 15) / 24);
      if (gone > 0) {
        g.globalAlpha = gone;
        for (const [x, y, r] of [[-12, -4.6, 1.3], [-8.4, -4.4, 0.9], [-3.4, -5, 1.5], [1.4, -4.6, 1], [5, -5, 1.3], [11.6, -4.6, 1]] as const) oval(g, crumb, x, y, r, r * 0.8);
        line(g, icing, 1.8, "M-14.6 -4.2Q-11 -3.4 -7.4 -3.8M6.6 -3.8Q9 -3.2 13 -4");
        line(g, wax[0], 1.5, "M-7 -5.2L-1.6 -6.4");
        line(g, wax[1], 1.5, "M8.4 -5L13.6 -6");
        g.globalAlpha = 1;
      }
      if (until <= -15.9) return;
      shine(g, 0, -27, 34, burning);
      g.save();
      g.clip(new Path2D(`M-30 -40H${until}V-16Q${until - 2.6} -13 ${until} -10Q${until - 3} -6.6 ${until} -3V2H-30Z`));
      // Two layers, with icing that has run down a little.
      at(g, 0, -3, 0, 1, () => {
        plate(g, sponge, "M-14 0V-7.6H14V0Z", 0.6);
        plate(g, icing, "M-14.4 -7.6V-5.8Q-12.4 -2.6 -10.4 -5.6Q-8 -1.6 -5.6 -5.6Q-3 -3.2 -.6 -5.6Q2 -2 4.4 -5.6Q7 -2.6 9.4 -5.6Q12.2 -2 14.4 -5.8V-7.6Z", 0.5);
        plate(g, sponge, "M-10 -7.6V-13.6H10V-7.6Z", 0.6);
        plate(g, icing, "M-10.4 -16V-12Q-8 -8.6 -6 -11.8Q-3.4 -9 -1 -11.8Q1.6 -8.4 4 -11.8Q7 -9.4 10.4 -12V-16Q0 -17.4 -10.4 -16Z", 0.5);
        for (const x of [-12.2, 12.2]) oval(g, cherry, x, -8.8, 1.5);
        for (const [i, x] of [-6.6, -2.2, 2.4, 6.8].entries()) {
          line(g, wax[i % 2], 1.7, `M${x} -16.4V-20.6`);
          const burns = Math.min(1, burning * 1.6 + 0.2 * i * burning);
          if (burns < 0.05) continue;
          // When somebody blows, the flames lie down first.
          const leans = 0.5 * Math.sin((t / 60) * TAU * 30 + i * 2.1) + 0.3 * Math.sin((t / 60) * TAU * 74 + i) - 3.4 * (1 - burns);
          at(g, x, -21, 0, burns, () => {
            fill(g, wash(ink.gold, 1, 0.98), `M0 0Q-1.7 -2 ${leans} -4.8Q1.7 -2 0 0Z`);
            fill(g, light ? "#fff3c9" : "#fffbe8", `M0 -.2Q-.8 -1.4 ${leans * 0.6} -2.8Q.8 -1.4 0 -.2Z`);
          });
        }
      });
      g.restore();
    });
  };
  /** A helping in a hand, as large as it still is. */
  const helping = (g: Pen, x: number, y: number, size: number) => at(g, x, y, 0.1, size, () => {
    plate(g, sponge, "M-4.4 3.4V-3H4.4V3.4Z", 0.5);
    plate(g, icing, "M-4.8 -5V-2Q-3 .6 -1.4 -1.8Q0 1 1.6 -1.8Q3.4 .4 4.8 -2V-5Z", 0.5);
  });
  /** An arm, up to the hand, and to which side it bends. */
  const arm = (g: Pen, from: Place, to: Place, bends: Place, { coat, coatDark }: typeof guest, { skin }: Skin) => {
    const hand = reachOf(from, to, 2 * UPPER);
    const joint = elbow(from, hand, UPPER, bends);
    const path = `M${from}L${joint}L${mix(hand, joint, 0.2)}`;
    line(g, coatDark, 6, path);
    line(g, coat, 4.9, path);
    oval(g, skin, ...hand, 2.6, 2.4);
    return [joint, hand] as const;
  };
  /** An open hand at 0, 0 that waves. */
  const palm = (g: Pen, { skin }: Skin, much: number) => {
    line(g, skin, 1.8, `M-2 -1L${-2 - 1.6 * much} ${-1 - 4.4 * much}M-.7 -1.6L${-0.7 - 0.4 * much} ${-1.6 - 5 * much}M.8 -1.6L${0.8 + 0.7 * much} ${-1.6 - 4.8 * much}M2 -1L${2 + 1.8 * much} ${-1 - 3.8 * much}M2 1L${2 + 3.2 * much} ${1 - 1.2 * much}`);
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // Roof gardens, one over the other.
          g.translate(-52, 6);
          fill(g, pale, "M-74 4V-10H-32V-20H6V-31H50V-22H84V-12H120V4Z");
          fill(g, near, "M-77 -11.6H-30V-9H-77ZM-34 -21.6H8V-19H-34ZM4 -32.6H53V-30H4ZM48 -23.6H87V-21H48ZM82 -13.6H123V-11H82Z");
          for (const [x, y, r] of [[-66, -14, 4], [-59, -14.6, 5], [-44, -13.6, 3], [-24, -24, 4], [76, -26, 4], [70, -25, 3], [112, -16, 4.4], [104, -15, 3]] as const) oval(g, near, x, y, r);
          for (const [x, y] of [[-10, -15], [22, -24], [34, -24], [62, -15], [96, -6]] as const) fill(g, hint(ink.lamp, light ? 0 : 0.34), `M${x} ${y}h4v5h-4Z`);
          g.translate(52, -6);
        });
        back(g);
        // Two houses: of the one on the right one sees no more than its wall.
        keel(g, `M-204 ${FLOOR + 3}Q-184 6 -156 5Q-126 4 -106 ${FLOOR + 3}Z`, FLOOR + 6, -188, -126);
        keel(g, `M164 ${FLOOR + 3}Q186 4 236 5V${FLOOR + 3}Z`, FLOOR + 6, 182, 236);
        floor(g, -206, -104, FLOOR);
        floor(g, 162, 236, FLOOR);
        for (const [x, w] of [[-196, 50], [204, 34]] as const) {
          plate(g, white, `M${x} ${FLOOR}V-92H${x + w}V${FLOOR}Z`);
          plate(g, wash(ink.coral, 0.7, 0.6), `M${x - 4} -92H${x + w + 4}V-95.4H${x - 4}Z`, 0.6);
        }
        plate(g, glass(light ? tone(0.26, ink.teal) : tone(0.2, ink.teal), tone(0.6, ink.lamp)), "M-180 -42V-63Q-180 -71 -171.5 -71Q-163 -71 -163 -63V-42Z", 0.6);
        plate(g, wash(ink.leaf, 0.8, 0.6), "M-184 -42Q-184 -47 -180 -46.4Q-177 -50 -174 -46.6Q-171 -50 -168 -46.4Q-164 -49 -162.4 -46Q-159 -46.4 -159 -42Z", 0.5);
        plate(g, wash(ink.coral, 0.5, 0.5), "M-185 -42H-158V-38.6H-185Z", 0.6);
        for (const [{ x, y }, wall] of [[LEFT, WALLS[0]], [RIGHT, WALLS[1]]] as const) line(g, rim, 1.8, `M${wall} ${y}H${x}M${wall} ${y + 15}L${x} ${y}`);
      },
      moves: (g, t) => {
        const s = t % ROUND;
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        // The swing up there has been given a push.
        const [sx, sy] = [-70 + 7 * often(14), -19.4 + 1.4 * Math.abs(often(14))];
        line(g, near, 1, `M-77 -15L-70 -34L-63 -15M-70 -33L${sx - 2} ${sy}M-70 -33L${sx + 2} ${sy}M${sx - 3} ${sy}H${sx + 3}`);

        const [x] = WAY((s + 5) % ROUND);
        const onLine = Math.max(FROM, Math.min(TO, x));
        // Taken off the line it goes in under the wheel.
        const y = LEFT.y + WHEEL + sags(x, 2.6) + 8 * smooth((FROM - x) / 18);

        // The line and its two wheels, which turn as far as it goes.
        for (const wheel of [LEFT, RIGHT]) {
          plate(g, wash(ink.coral, 0.8, 0.68), `M${wheel.x - WHEEL} ${wheel.y}a${WHEEL} ${WHEEL} 0 1 0 ${WHEEL * 2} 0a${WHEEL} ${WHEEL} 0 1 0 ${-WHEEL * 2} 0Z`, 0.7);
          oval(g, light ? "#fbfcfe" : shade, wheel.x, wheel.y, WHEEL - 2.6);
          for (let i = 0; i < 3; i++) {
            const a = -(onLine - FROM) / WHEEL + (i * Math.PI) / 3;
            line(g, wash(ink.coral, 0.8, 0.68), 1.2, `M${wheel.x + (WHEEL - 2) * Math.cos(a)} ${wheel.y + (WHEEL - 2) * Math.sin(a)}L${wheel.x - (WHEEL - 2) * Math.cos(a)} ${wheel.y - (WHEEL - 2) * Math.sin(a)}`);
          }
          oval(g, rim, wheel.x, wheel.y, 1.6);
        }
        const strand = (high: number, where: number, dip: number) => line(g, rim, 1, `M${LEFT.x} ${high}Q${(LEFT.x + where) / 2} ${high + dip * 0.7} ${where} ${high + dip}Q${(RIGHT.x + where) / 2} ${high + dip * 0.7} ${RIGHT.x} ${high}`);
        strand(LEFT.y - WHEEL, (FROM + TO) / 2, 1.2);
        strand(LEFT.y + WHEEL, onLine, sags(onLine, 2.6));

        // What comes out of a house comes from behind its wall.
        g.save();
        g.beginPath();
        g.rect(WALLS[0], -110, WALLS[1] - WALLS[0], 120);
        g.clip();
        /** Which helping it is, and how far it has got with that. */
        const nth = Math.max(0, Math.min(2, Math.floor((s - EATS) / HELPING)));
        const f = (s - EATS - nth * HELPING) / HELPING;
        const isEating = s > EATS && s < EATS + 3 * HELPING;
        const isNew = s > HOME + 1.6;
        const until = isNew ? LEFT_OVER[0] : isEating ? LEFT_OVER[nth] + (LEFT_OVER[nth + 1] - LEFT_OVER[nth]) * smooth((f - 0.26) / 0.12) : s < EATS ? LEFT_OVER[0] : LEFT_OVER[3];
        const swings = 0.02 * Math.sin((t / 60) * TAU * 18) + 0.04 * Math.sin((t / 60) * TAU * 30) * momentOf(s, [ARRIVES - 0.3, LEAVES, 24.3], 0.9, 0.3);

        // Whoever has a birthday has seen it from far away.
        const [glad, blows] = [smooth((s - 1.5) / 3) * (1 - smooth((s - 21) / 1)), momentOf(s, [BLOWN - 0.7], 0.9, 0.25)];
        const hops = 1.6 * Math.abs(Math.sin((t / 60) * TAU * 32)) * momentOf(s, [2.6], 3, 0.6);
        const leans = -0.07 * momentOf(s, [ARRIVES - 0.4], 2, 0.5) - (isEating ? 0.07 * (1 + nth) * momentOf(f, [0.04], 0.36, 0.2) : 0);
        const chews = isEating && f > 0.6 ? 1 : 0;
        const full = s < EATS ? 0 : Math.min(1, smooth((s - EATS - 0.7) / 0.2) * (1 - smooth((s - LEAVES - 0.4) / 0.5)));
        const creamy = smooth((s - EATS - HELPING * 1.6) / 0.3) * (1 - smooth((s - 21.4) / 0.2));
        const onBody = (dx: number, up: number): Place => [STANDS + SIZE * (dx + up * leans), FLOOR - hops - SIZE * up];
        at(g, x, y, swings, 1, () => board(g, t, until, isNew ? 1 : 1 - smooth((s - BLOWN) / 0.35)));
        // A little smoke where they were.
        if (s > BLOWN && s < EATS + 1) {
          g.globalAlpha = 0.8 * smooth((s - BLOWN - 0.2) / 0.3) * (1 - smooth((s - EATS) / 0.8));
          for (const dx of [-6.6, -2.2, 2.4, 6.8]) line(g, light ? tone(0.6, ink.shell) : tone(0.6, ink.shell), 0.8, `M${x + dx} ${y + HANGS - 25}q${1.6 * Math.sin(s * 5 + dx)} -2.6 0 ${-5 - 2 * (s - BLOWN)}`);
          g.globalAlpha = 1;
        }

        // On the other side stands whoever has baked it: waves until the cake is there, and takes in what comes back.
        const takesIn = momentOf(s, [HOME - 0.4], 4.4, 0.6);
        const waves = 1 - takesIn;
        const looksUp = momentOf(s, [2.4, 14.6], 1.8, 0.4);
        at(g, BAKES, FLOOR, 0, SIZE, () => {
          stands(g, baker);
          line(g, baker.coatDark, 0.8, "M0 -31V-13");
          at(g, 0.6, -32, 0.05 * often(16) * waves, 1, () => head(g, { skin: skins.fair, hair: "bun", ink: light ? "#b98a4e" : "#a07c4c" }, { gaze: [0.95, 0.4 * takesIn - 0.1 * looksUp], open: blinks(t, 6.2), laughs: 0.4 + 0.4 * looksUp, brows: 0.5 * waves }));
        });
        const bakes = (dx: number, up: number): Place => [BAKES + SIZE * dx, FLOOR - SIZE * up];
        arm(g, bakes(-7, 27), [BAKES - 7, FLOOR - 5.6], [-1, 0], baker, skins.fair);
        at(g, STANDS, FLOOR - hops, leans, SIZE, () => {
          stands(g, guest);
          line(g, guest.coatDark, 0.8, "M0 -31V-13");
          at(g, -0.6, -32, 0.04 * often(20) * glad - 0.05 * blows, 1, () => {
            head(g, { skin: skins.brown, hair: "short", ink: light ? "#3b2f3c" : "#4b4050" }, {
              gaze: [-0.95, isEating || (s > ARRIVES && s < LEAVES) ? 0.5 : 0.1],
              open: blinks(t, 3.4),
              laughs: 0.25 + 0.65 * glad * (1 - full),
              says: blows * 0.8 + 0.25 * chews * (0.5 + 0.5 * Math.sin(s * 16)),
              brows: 0.8 * glad,
              isMerry: s > EATS + HELPING * 0.7 && s < 15.4,
              fullCheek: full,
            });
            if (creamy > 0) {
              const cream = light ? "#fffdf8" : tone(0.96, [240, 236, 232]);
              g.globalAlpha = creamy;
              for (const [cx, cy, r] of [[-3, -7.2, 1.3], [-5, -4.6, 1.9], [-1.6, -4.5, 2]] as const) oval(g, cream, cx, cy, r, r * 0.8);
              g.globalAlpha = 1;
            }
            // The hat that says whose day it is.
            at(g, 0.6, -16.4, 0.1, 1, () => {
              plate(g, wash(ink.coral, 0.9, 0.78), "M-7 0L0 -12.4L7 0Q0 2.4 -7 0Z", 0.7);
              line(g, wash(ink.gold, 0.96, 0.86), 1.9, "M-5 -2.6Q0 -.6 5 -2.6M-2.8 -6.8Q0 -5.6 2.8 -6.8");
              oval(g, wash(ink.gold, 1, 0.9), 0, -12.6, 2.3);
            });
          });
        });
        rail(g, WALLS[0], -106);
        rail(g, 164, WALLS[1]);

        // One hand holds the fork, and has held it for a long time. The other one lies on the rail, and then waves its thanks.
        const mouth = onBody(-5, 34.6);
        const slice: Place = [x + LEFT_OVER[nth] - 4, y + HANGS - 8];
        const [takes, brings] = [smooth(f / 0.26), smooth((f - 0.36) / 0.26)];
        const atWork = smooth((s - EATS + 0.5) / 0.5) * (1 - smooth((s - EATS - 3 * HELPING) / 0.6));
        // How far the fork is from the cake, 0, to the mouth, 1. Between them it goes up and over.
        const turned = nth ? Math.max(1 - takes, brings) : brings;
        const ready: Place = [STANDS - 16, RAIL - 4.4 - 2.4 * glad * (1 - full) - 1.4 * hops];
        // At the cake it points up, so that the hand stays under the chin.
        const points = (0.5 - Math.PI) * (1 - turned) - 0.5 * (1 - turned) * turned;
        const tip = mix(slice, [mouth[0] - 3.4, mouth[1]], turned);
        const eats: Place = [tip[0] - FORK * Math.cos(points), tip[1] - FORK * Math.sin(points) - 5 * Math.sin(turned * Math.PI)];
        const first = mix(ready, eats, atWork);
        const aims = (-Math.PI / 2) * (1 - atWork) + points * atWork + 0.04 * often(20) * (1 - atWork);
        const thanks = momentOf(s, [LEAVES + 0.8], 5.8, 0.5);
        const wave: Place = [STANDS + 14 + 2.4 * Math.sin((t / 60) * TAU * 60), -49];
        const second = mix(mix([STANDS + 13, RAIL - 2.4], wave, thanks), mouth, momentOf(s, [21], 0.7, 0.35));
        const [, open] = arm(g, onBody(7, 27), second, [0.5, 1], guest, skins.brown);
        at(g, ...open, 0.3, 0.9, () => palm(g, skins.brown, thanks));
        const shoulder = onBody(-7, 27);
        const held = reachOf(shoulder, first, 2 * UPPER);
        at(g, ...held, aims, 1, () => {
          line(g, rim, 1.2, `M-3 0H${FORK - 4}`);
          line(g, rim, 0.7, `M${FORK - 4} -1.8V1.8M${FORK - 4} -1.8H${FORK + 1}M${FORK - 4} 0H${FORK + 1}M${FORK - 4} 1.8H${FORK + 1}`);
        });
        if (isEating && f > 0.26 && f < 0.74) helping(g, held[0] + FORK * Math.cos(aims), held[1] + FORK * Math.sin(aims) - 1, 1 - smooth((f - 0.58) / 0.16));
        arm(g, shoulder, first, [-0.5, 1], guest, skins.brown);

        const greets: Place = [BAKES + 17 + 3.4 * Math.sin((t / 60) * TAU * 46), -46];
        const [bend, far] = arm(g, bakes(7, 27), mix(greets, [Math.max(BAKES, x - 8), y + HANGS + 0.4], takesIn), [0.5, 1], baker, skins.fair);
        at(g, ...far, 0.5 * Math.atan2(far[0] - bend[0], bend[1] - far[1]), 0.9, () => palm(g, skins.fair, waves));
        g.restore();
        front(g, 5 * often(1));
      },
    },
  };
};
