import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { haze, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { outThere } from "./outThere";

/** The glass of the window, and the sill under it. */
const [LEFT, TOP, RIGHT, SILL] = [-34, -91, 104, -17];
/** The small blue world, exactly in the middle of the house. */
const HOME = { x: 58, y: -47, R: 4.6 };
/** What the finger draws, without a stop: the walls and the roof, the chimney, and then the smoke. */
const WALLS: readonly Place[] = [[44, -33], [44, -53], [58, -67], [72, -53], [72, -33], [44, -33]];
const CHIMNEY: readonly Place[] = [[63.6, -61.4], [63.6, -70], [68, -70], [68, -57]];
const SMOKE: readonly Place[] = Array.from({ length: 22 }, (_, i) => {
  const u = i / 21;
  return [65.6 - 6 * u - 2.8 * Math.sin(u * 8), -72.6 - 10 * u] as const;
});
/** Who draws it: the place on the sill, how large, and how far to lean over for the wall that is furthest away. */
const SITS = { x: 92, size: 1.25, leans: 0.29 };
/** How long half an arm is, and how far the tip of the finger is from the middle of the hand. */
const [HALF_ARM, FINGER] = [13.4, 4.8];
/** Once in twenty seconds. A page opens when only the smoke is left to draw. Then the hand is taken away, the mist goes, there is only that small world, somebody breathes, and it begins again. */
const [ROUND, SMOKES, LEAVES, GOES, GONE, BREATHES, BEGINS, BUILT, ROOFED] = [20, 2.2, 3, 4.4, 8.6, 10.8, 12.2, 16.8, 19.2];
/** From the last wall to the chimney the hand has some way to go, and from there to the smoke not much. */
const [FAR, NEAR] = [0.9, 0.4];
const lengthOf = (points: readonly Place[]) => points.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - points[i][0], y - points[i][1]), 0);
/** So much of a line, `share` from 0 to 1, and where it ends. */
const partOf = (points: readonly Place[], share: number): Place[] => {
  let left = lengthOf(points) * share;
  const part: Place[] = [points[0]];
  for (let i = 1; i < points.length && left > 0; i++) {
    const [[ax, ay], [bx, by]] = [points[i - 1], points[i]];
    const long = Math.hypot(bx - ax, by - ay);
    const k = Math.min(1, left / long);
    part.push([ax + (bx - ax) * k, ay + (by - ay) * k]);
    left -= long;
  }
  return part;
};

/** Glossary: what "home" means. Somebody sits in the window and draws a house in the mist on the glass, exactly round the small blue dot out there. */
export const homeIsThere: MakeOwnPage = (look) => {
  const { light, tone, pick, wash, rim, shell, shellDark, steel, plate, deck, stars, pane, space, skins, head, shine, glass, burns, TAU, ...ink } = outThere(look);
  const [wool, woolDark, woolLight] = [wash(ink.coral, 0.9, 0.76), wash(ink.coral, 1, 0.6), wash(ink.sand, 0.6, 0.84)];
  // Her drawing arm lies before her chest, and is seen there because the chest is a little darker than the sleeve.
  const chest = wash(ink.coral, 0.95, 0.69);
  const [trousers, trousersDark, socks] = [wash(ink.blue, 0.72, 0.6), wash(ink.blue, 0.96, 0.44), pick("#f5e7d2", "#cfc4b6")];
  const { skin, shade } = skins.tan;
  const glassPath = `M${LEFT + 14} ${TOP}H${RIGHT - 14}Q${RIGHT} ${TOP} ${RIGHT} ${TOP + 14}V${SILL}H${LEFT}V${TOP + 14}Q${LEFT} ${TOP} ${LEFT + 14} ${TOP}Z`;

  /** What is round the window: a thick frame with a soft edge, and the sill, on which one can lean. */
  const frame = (g: Pen) => {
    line(g, rim, 9.4, glassPath);
    line(g, shell, 8, glassPath);
    line(g, shellDark, 1.6, `M${LEFT + 14} ${TOP + 3}H${RIGHT - 14}Q${RIGHT - 3} ${TOP + 3} ${RIGHT - 3} ${TOP + 14}V${SILL}M${LEFT + 3} ${SILL}V${TOP + 14}Q${LEFT + 3} ${TOP + 3} ${LEFT + 14} ${TOP + 3}`);
    for (const [x, y] of [[LEFT, -70], [LEFT, -34], [0, TOP], [70, TOP], [RIGHT, -70]] as const) oval(g, steel, x, y, 1.1);
  };
  const sill = (g: Pen) => {
    plate(g, shell, `M${LEFT - 9} ${SILL}H${RIGHT + 46}V${SILL + 5}H${LEFT - 9}Z`);
    fill(g, shellDark, `M${LEFT - 8.6} ${SILL + 3}H${RIGHT + 45.6}V${SILL + 4.8}H${LEFT - 8.6}Z`);
    line(g, rim, 0.8, `M${LEFT + 6} ${SILL + 5}V-2.4M${RIGHT + 30} ${SILL + 5}V-2.4`);
  };
  /** The curtain beside it, with a lamp behind it to read by. Its hem hangs nowhere: it floats. It is drawn so far aside that her elbow is still before it. */
  const curtain = (g: Pen, floats: number) => {
    const hem = (k: number) => SILL - 7 - 4 * Math.sin(k * 5 + 1) - 2.4 * floats * Math.cos(k * 4);
    const [x0, x1] = [RIGHT + 18, RIGHT + 50];
    const at0 = (k: number) => x0 + (x1 - x0) * k + 2.4 * floats * Math.sin(k * 3) * k;
    const wave = Array.from({ length: 13 }, (_, i) => `L${at0(1 - i / 12)} ${hem(1 - i / 12)}`).join("");
    fill(g, burns ? tone(light ? 0.5 : 0.62, [214, 176, 196]) : wash(ink.violet, 0.4, 0.5), `M${x0} -89H${x1}${wave}Z`);
    for (const k of [0.16, 0.36, 0.58, 0.8]) line(g, burns ? tone(light ? 0.7 : 0.48, [186, 140, 176]) : wash(ink.violet, 0.6, 0.4), 1.4, `M${x0 + (x1 - x0) * k} -88Q${x0 + (x1 - x0) * k + 2} -60 ${at0(k)} ${hem(k) - 3}`);
    line(g, rim, 3.4, `M${x0 - 3} -90H${x1 + 4}`);
    line(g, shell, 2, `M${x0 - 3} -90H${x1 + 4}`);
  };
  const lamp = (g: Pen) => {
    line(g, rim, 2, `M${RIGHT + 46} ${SILL}Q${RIGHT + 76} ${SILL - 6} ${RIGHT + 64} -74`);
    plate(g, wash(ink.teal, 0.86, 0.6), `M${RIGHT + 56} -70L${RIGHT + 60} -81H${RIGHT + 68}L${RIGHT + 72} -70Z`);
    fill(g, glass("#f1ecdc", "#ffe6b0"), `M${RIGHT + 57} -69.6H${RIGHT + 71}Q${RIGHT + 64} -64.6 ${RIGHT + 57} -69.6Z`);
  };
  /** An arm in a woollen sleeve with a cuff that has been turned up, and at its end a hand that points the way it does as far as `points` says. */
  const arm = (g: Pen, shoulder: Place, hand: Place, bends: Place, points: number, way: number) => {
    const joint = elbow(shoulder, hand, HALF_ARM, bends);
    const cuff = mix(hand, joint, 0.3);
    for (const [colour, wide] of [[woolDark, 7], [wool, 6]] as const) line(g, colour, wide, `M${shoulder}L${joint}L${cuff}`);
    for (const [colour, wide] of [[woolDark, 7.8], [woolLight, 6.8]] as const) line(g, colour, wide, `M${cuff}L${mix(hand, joint, 0.24)}`);
    at(g, ...hand, way, 1, () => {
      oval(g, skin, 0, 0, 3.1, 2.8);
      line(g, skin, 1.9, `M1 -.6L${1.6 + (FINGER - 2.5) * points} -.2`);
      line(g, shade, 0.6, "M1.6 1.2q1.2 .4 .8 1.4M.2 1.6q1 .6 .6 1.4");
    });
  };
  /** Whoever it is, on the sill with both legs drawn up, 62 high from there. All of it but the arms and the head. */
  const sitter = (g: Pen, breath: number) => {
    for (const side of [1, -1]) {
      fill(g, side < 0 ? trousers : trousersDark, `M${-side * 3} -12.6C${side * 8} -16 ${side * 18} -13 ${side * 17} -6.6C${side * 16} -1.6 ${side * 4} 0 ${-side * 8} -.4L${-side * 8} -6Q${side * 4} -6.6 ${side * 6} -8Z`);
      fill(g, socks, `M${-side * 7} -6Q${-side * 14} -6.6 ${-side * 14.4} -2.6Q${-side * 14} .4 ${-side * 7} -.2Z`);
    }
    fill(g, chest, `M-9 -8C${-10.8 - breath * 0.3} -18 -10 -27 -5.4 -30.4H5.4C10 -27 ${10.8 + breath * 0.3} -18 9 -8Q0 -5.8 -9 -8Z`);
    line(g, woolDark, 0.8, Array.from({ length: 7 }, (_, i) => `M${-7.2 + i * 2.4} -10.6v3.2`).join(""));
    line(g, woolDark, 1, "M-9 -11Q0 -8.8 9 -11");
    line(g, woolLight, 4, "M-4.6 -29.6Q0 -27.6 4.6 -29.6");
  };

  return {
    isInside: true,
    beside: {
      view: (g) => {
        deck(g);
        pane(g, glassPath, () => stars(g, [LEFT, TOP], [RIGHT, SILL], 46, 14));
        frame(g);
        sill(g);
        shine(g, RIGHT + 64, -60, 38, 1, [-69.6, 7]);
        lamp(g);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % ROUND;
        const { x, y, R } = HOME;
        // The mist: it comes with a breath, and goes from its edges inwards.
        const comes = smooth((s - BREATHES) / 1.3);
        const mist = s < BREATHES ? 1 - smooth((s - GOES) / (GONE - GOES)) : comes;
        const [wide, high] = [38 * (0.12 + 0.88 * mist), 32 * (0.12 + 0.88 * mist)];
        const [mx, my] = [x + 3 + 10 * (s > BREATHES ? 1 - comes : 0), y - 5];
        g.save();
        g.clip(new Path2D(glassPath));
        if (mist > 0) haze(g, mx, my, wide, high, 0, light ? "rgb(255,255,255)" : "rgb(176,190,222)", (light ? 0.98 : 0.62) * Math.min(1, mist * 2.4));
        // What is drawn is only where the mist is not: when that has gone, so has the house.
        const isOld = s < BREATHES;
        const [walls, chimney, smoke] = [isOld ? 1 : smooth((s - BEGINS) / 0.3) * Math.min(1, Math.max(0, (s - BEGINS) / (BUILT - BEGINS))), isOld ? 1 : Math.min(1, Math.max(0, (s - BUILT - FAR) / (ROOFED - BUILT - FAR))), isOld ? 0.3 + 0.7 * Math.min(1, s / SMOKES) : 0.3 * Math.min(1, Math.max(0, (s - ROOFED - NEAR) / (ROUND - ROOFED - NEAR)))];
        g.beginPath();
        g.ellipse(mx, my, wide * 1.06, high * 1.06, 0, 0, TAU);
        g.clip();
        g.globalAlpha = Math.min(1, mist * 2.4);
        const parts = [[WALLS, walls], [CHIMNEY, chimney], [SMOKE, smoke]] as const;
        for (const [points, share] of parts) if (share > 0) line(g, light ? tone(0.5, ink.blue) : space, 2.5, `M${partOf(points, share).join("L")}`);
        g.restore();

        // Its light side moves by a hair.
        oval(g, wash(ink.blue, 0.96, 0.9), x, y, R);
        g.save();
        g.beginPath();
        g.arc(x, y, R, 0, TAU);
        g.clip();
        fill(g, wash(ink.mint, 0.96, 0.9), `M${x - 4} ${y - 1}q2 -4 5 -2.4q-1 3 -5 2.4ZM${x + 0.6} ${y + 1.6}q2 -1 3.4 .4q-1.4 2.4 -3.4 -.4Z`);
        g.fillStyle = light ? "rgba(40,52,110,.24)" : "rgba(6,10,30,.5)";
        g.beginPath();
        g.rect(x - 9, y - 9, 18, 18);
        g.arc(x - 2.2 + 0.7 * often(1), y - 1, R, 0, TAU);
        g.fill("evenodd");
        g.restore();

        const [active, share] = [...parts].reverse().find(([, much]) => much > 0) ?? parts[0];
        const drawn = partOf(active, share).at(-1)!;
        const knee: Place = [73, -30.6];
        const away = isOld ? smooth((s - LEAVES) / 1) : 1 - smooth((s - BEGINS + 1.1) / 1);
        const hops = s > BUILT && s < BUILT + FAR ? smooth((s - BUILT) / FAR) : s > ROOFED && s < ROOFED + NEAR ? smooth((s - ROOFED) / NEAR) : -1;
        const from = s < ROOFED ? WALLS.at(-1)! : CHIMNEY.at(-1)!;
        const next = s < ROOFED ? CHIMNEY[0] : SMOKE[0];
        const finger: Place = hops < 0 ? drawn : [from[0] + (next[0] - from[0]) * hops, from[1] + (next[1] - from[1]) * hops];
        const tip = mix(finger, knee, away);
        // The further away the finger has to go, the further over leans whoever it belongs to.
        const breathes = momentOf(s, [BREATHES - 0.5], 1, 0.35);
        const leans = -SITS.leans * smooth((80 - tip[0]) / 34) * (1 - away) - 0.12 * breathes + 0.008 * often(7);
        const [dx, dy] = [(tip[0] - SITS.x) / SITS.size, (tip[1] - SILL) / SITS.size];
        const at0: Place = [dx * Math.cos(leans) + dy * Math.sin(leans), dy * Math.cos(leans) - dx * Math.sin(leans)];
        const [near, far]: [Place, Place] = [[-7, -26.4], [7, -26.4]];
        const way = Math.atan2(at0[1] - near[1], at0[0] - near[0]);
        at(g, SITS.x, SILL, leans, SITS.size, () => {
          sitter(g, often(15));
          arm(g, far, [11, -10.6], [1, 0.1], 0, 1.2);
          const seesHome = Math.max(away * (1 - breathes), 0);
          const eyesOn: Place = [Math.max(-1, Math.min(0, (tip[0] - 82) / 24)), Math.max(-1, Math.min(1, (tip[1] + 58) / 20))];
          at(g, 0, -31, 0.06 * often(5) - 0.5 * leans, 1, () => head(g, { skin: skins.tan, hair: "bob", ink: pick("#3a2f45", "#54486a") }, { gaze: mix(eyesOn, [-1, 0.3], seesHome), open: blinks(t, 7), says: 0.9 * breathes, laughs: 0.5 * away * (1 - breathes), brows: 0.8 * breathes }));
          arm(g, near, [at0[0] - FINGER * Math.cos(way), at0[1] - FINGER * Math.sin(way)], [-0.3, 1], 1 - away, way);
        });
        curtain(g, often(6));
      },
    },
  };
};
