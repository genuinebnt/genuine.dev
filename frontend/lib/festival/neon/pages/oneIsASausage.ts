import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import type { Head, Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { stillAwake } from "./stillAwake";

/** Where the child stands, and the three who have been looking. */
const [CHILD, LIFTER, LONG_ONE, BALL] = [-102, -4, 97, 189];
/** Half an arm of a child of this size: hanging down, its hand is at the middle of the thigh. */
const ARM = 6.8;
/** Three times a minute each of them holds up what it has found, one after the other. */
const [ROUND, SHOWS] = [20, [0.8, 7.2, 13.4]] as const;
/** The one it is all about comes once a minute, sits down behind her for a while, and goes to look for her round the corner. */
const [COMES, SITS, GETS_UP, GONE] = [33.6, 39, 50, 56.6];
const WAY = waypoints([[COMES, -336, 0], [SITS, -137, 0], [GETS_UP, -137, 0], [GONE, -336, 0]]);
/** The roof with the park on it, its swing, and its trees. */
const [ROOF, SWING, TREES] = [-31, -160, [[-206, 0.9], [-24, 1.1], [52, 0.8], [146, 1.1], [222, 0.9]]] as const;

/** Discover: a child has drawn the dog that ran away; its lead and its collar are still there. Three finders are back, each with what it has found under this word. */
export const oneIsASausage: MakeOwnPage = (look) => {
  const kit = stillAwake(look);
  const { ink, light, tone, pick, wash, rim, shell, shellDark, steel, steelDark, screen, plate, street, shade, pale, near, behind, farWindows, farSign, rain, skins, head, arm, dark, TAU } = kit;
  const child: Head = { skin: skins.dark, hair: "perm", ink: pick("#3f3038", "#5a4852") };
  const [coat, coatDark] = [wash(ink.amber, 0.78, 0.78), wash(ink.amber, 1, 0.56)];
  /** The lost one: white, one brown ear. It has slipped out of its collar. */
  const [white, brown] = [light ? "#ffffff" : tone(0.84, [232, 226, 226]), pick("#a8714e", "#9a6d53")];
  const eyeInk = light ? tone(0.5, ink.cyan) : wash(ink.cyan, 1, 1);
  const [leash, collar] = [wash(ink.violet, 0.9, 0.9), wash(ink.pink, 0.94, 0.9)];

  /** The one that is looked for, sitting (`sits` 1) or on its four legs, its nose to the right. */
  const lost = (g: Pen, sits: number, wags: number, trots: number, facing: number) => at(g, 0, 0, 0, 1, () => {
    g.scale(facing, 1);
    const hip: Place = [-8, -10 + 4 * sits];
    const chest: Place = [6 - 2 * sits, -11 - 3 * sits];
    line(g, rim, 4.4, `M${hip[0] - 2} ${hip[1] - 2}Q${-15} ${hip[1] - 5} ${-14 + 3 * wags} ${hip[1] - 11}`);
    line(g, white, 3, `M${hip[0] - 2} ${hip[1] - 2}Q${-15} ${hip[1] - 5} ${-14 + 3 * wags} ${hip[1] - 11}`);
    const leg = (from: Place, foot: number, colour: string) => { line(g, rim, 4.6, `M${from}L${foot} -1.4`); line(g, colour, 3.2, `M${from}L${foot} -1.4`); };
    for (const [i, x] of [-10, -6].entries()) leg([hip[0] + i * 3, hip[1] + 2], x + 3 * trots * (i ? 1 : -1) + 5 * sits, i ? white : shellDark);
    for (const [i, x] of [5, 9].entries()) leg([chest[0] + i * 2 - 1, chest[1] + 3], x + 3 * trots * (i ? -1 : 1) - 1.4 * sits, i ? white : shellDark);
    line(g, rim, 12.4, `M${hip}L${chest}`);
    line(g, white, 11, `M${hip}L${chest}`);
    at(g, chest[0] + 4, chest[1] - 7, 0, 1, () => {
      oval(g, rim, 0, -3, 7.4, 6.9);
      oval(g, white, 0, -3, 6.7, 6.2);
      oval(g, rim, 6, -0.8, 4.4, 3.4);
      oval(g, white, 5.8, -0.8, 3.8, 2.8);
      oval(g, dark, 9, -2, 1.7, 1.4);
      fill(g, brown, "M-5 -8C-9 -8 -10 -1 -7.4 3C-4 3 -2.4 -3 -2.6 -8.4Z");
      oval(g, dark, 2, -4.4, 1.2);
    });
  });
  /** The drawing: it is in there, all of it. */
  const drawing = (g: Pen) => {
    plate(g, pick("#fffdf8", "#ded8d2"), "M-15 -11.6L15 -12.4L15.6 11L-14.6 12Z", 0.8);
    const crayon = pick("#4a4658", "#4a4658");
    line(g, crayon, 1.3, "M-9 0C-8 -4 4 -4 5 0C6 4 -9 4.4 -9 0M-7 3V8.6M-4 3.6V8.8M1.4 3.6V8.6M4 3V8.4M-9 -1Q-12.4 -3 -11.6 -6.4M4 -3.6C4 -8.6 11.6 -8.4 11.4 -3.6C11.2 0 5 .4 4 -3.6");
    fill(g, "#a8714e", "M4.4 -6.6C1.8 -6.6 1.4 -1.8 3 .2C5 0 5.4 -3 4.4 -6.6Z");
    oval(g, "#d63e86", 4.4, 0.6, 1.4);
    oval(g, crayon, 8, -4.6, 0.8);
    oval(g, crayon, 11.4, -3.6, 1);
  };
  const rod = (g: Pen, colour: string, wide: number, path: string) => { line(g, rim, wide + 1.4, path); line(g, colour, wide, path); };
  /** The first: a crate on two tracks, and in its arms a dog that is larger than it is. */
  const lifter = (g: Pen, up: number, gaze: number, pants: number) => {
    plate(g, steelDark, "M-19 -9Q-19 -11 -17 -11H17Q19 -11 19 -9V-3Q19 0 16 0H-16Q-19 0 -19 -3Z", 0.9);
    for (const x of [-12, -4, 4, 12]) oval(g, steel, x, -5.4, 2.8);
    plate(g, wash(ink.cyan, 0.7, 0.58), "M-16 -11V-33H16V-11Z", 1);
    plate(g, screen, "M-11.6 -28H11.6V-18.6H-11.6Z", 0.7);
    for (const x of [-5, 5]) plate(g, eyeInk, `M${x - 2.4 + 2 * gaze} -26h4.8v5.2h-4.8Z`, 0.01);
    const y = -42 - 6 * up;
    // It is a very good dog, and it does not mind.
    const fur = wash(ink.amber, 0.5, 0.56);
    line(g, brown, 8, `M27 ${y - 5}Q35 ${y - 5} 36 ${y + 6}`);
    for (const x of [-15, -5, 13, 22]) { line(g, rim, 9.4, `M${x} ${y}V${y + 9}`); line(g, x < 0 ? fur : brown, 8, `M${x} ${y}V${y + 9}`); }
    plate(g, brown, `M-20 ${y - 3}C-20 ${y - 20} 30 ${y - 19} 31 ${y - 3}C31 ${y + 6} -20 ${y + 6} -20 ${y - 3}Z`, 0.9);
    fill(g, fur, `M-20 ${y - 3}C-20 ${y - 12} -8 ${y - 14} -4 ${y - 3}C-2 ${y + 5} -19 ${y + 6} -20 ${y - 3}Z`);
    at(g, -22, y - 13, 0.06 * pants, 1, () => {
      plate(g, fur, "M-13 -3C-13 -13 12 -13 12 -2C12 8 -13 9 -13 -3Z", 0.9);
      fill(g, brown, "M-9 -9.4C-15 -9 -16 2 -12 8C-7 7 -7 -4 -9 -9.4ZM8 -9.6C15 -9 16 2 12 8C7 7 6 -4 8 -9.6Z");
      plate(g, white, "M-7 1.6C-7 -3.4 6 -3.4 6 1.6C6 7 -7 7 -7 1.6Z", 0.6);
      oval(g, dark, -0.6, -0.6, 2.8, 1.9);
      fill(g, wash(ink.pink, 0.8, 0.8), `M-2.6 4.6H1.6V${9 + 1.2 * pants}Q-.4 ${11.6 + 1.2 * pants} -2.6 ${9 + 1.2 * pants}Z`);
      for (const x of [-4.8, 3.8]) oval(g, dark, x, -4.6, 1.5);
    });
    for (const side of [-1, 1]) rod(g, shell, 3.6, `M${side * 16} -25L${side * 22} ${-22 - 3 * up}L${side * 15 + 4} ${y + 6}`);
    for (const side of [-1, 1]) { oval(g, rim, side * 15 + 4, y + 5, 3.8); oval(g, wash(ink.cyan, 0.9, 0.44), side * 15 + 4, y + 5, 3); }
  };
  /** The second: a lamp-post of a thing on one wheel, and a dog that does not end. */
  const longOne = (g: Pen, up: number, gaze: number, wags: number) => {
    oval(g, screen, 0, -7, 7.4);
    oval(g, steel, 0, -7, 4);
    rod(g, steel, 3, "M0 -8V-24");
    plate(g, wash(ink.violet, 0.66, 0.6), "M-8 -22L-6 -47H6L8 -22Z", 1);
    rod(g, steel, 3, "M0 -52V-46");
    plate(g, wash(ink.violet, 0.66, 0.6), "M-6 -66Q0 -71 6 -66V-50H-6Z", 1);
    plate(g, screen, "M-4 -64H4V-53H-4Z", 0.6);
    oval(g, eyeInk, 1.2 * gaze, -58.6, 2.2, 3);
    line(g, steelDark, 1.2, "M0 -68.4V-74");
    oval(g, wash(ink.pink, 1, 0.9), 0, -75, 1.8);
    const y = -34 - 5 * up;
    const fur = pick("#9c5f45", "#8c5d49");
    const furDark = pick("#7d4a36", "#6f4a3c");
    for (const x of [-31, -26, 28, 33]) { line(g, rim, 5.4, `M${x} ${y + 3}v7`); line(g, furDark, 4, `M${x} ${y + 3}v7`); }
    line(g, furDark, 2.6, `M37 ${y}Q44 ${y - 2} ${45 + 2 * wags} ${y - 9}`);
    const back = `M-32 ${y + 1}Q-16 ${y + 6.4 - 1.4 * up} 0 ${y + 4.4}T34 ${y + 1}`;
    line(g, rim, 12.4, back);
    line(g, fur, 11, back);
    at(g, -37, y - 5, -0.04 * wags, 1, () => {
      plate(g, fur, "M7 -4C6 -10 -3 -10 -6 -5L-16 -1.6Q-18.4 .4 -16 2.4C-8 5.4 6 6 7 -4Z", 0.8);
      oval(g, dark, -16.4, -0.6, 1.7, 1.5);
      oval(g, dark, -5.4, -4.4, 1.3);
      fill(g, furDark, "M1 -8C-3 -4 -2.4 5 2 8.6C7 7 7.4 -4 5 -8.4Z");
    });
    for (const side of [-1, 1]) {
      rod(g, shell, 3, `M${side * 7} -43L${side * 17} -37L${side * 15} ${y + 9}`);
      oval(g, rim, side * 15, y + 9, 3.6);
      oval(g, wash(ink.violet, 0.9, 0.44), side * 15, y + 9, 2.8);
    }
  };
  /** The third: a ball that beams, for it has the best one of all. */
  const ball = (g: Pen, up: number, sways: number) => {
    plate(g, steelDark, "M-10 0Q-10 -5 0 -5T10 0Z", 0.8);
    at(g, 0, -21, 0.05 * sways, 1, () => {
      oval(g, rim, 0, 0, 18.4);
      oval(g, wash(ink.pink, 0.74, 0.64), 0, 0, 17.4);
      line(g, wash(ink.pink, 1, 0.46), 1.4, "M-17 4Q0 11 17 4");
      plate(g, screen, "M-12.4 -9Q0 -14 12.4 -9Q14 -2 12 2Q0 5.6 -12 2Q-14 -2 -12.4 -9Z", 0.7);
      line(g, eyeInk, 1.8, "M-7.6 -4.4q2.6 -4 5.2 0M2.4 -4.4q2.6 -4 5.2 0M-3.4 -.8q3.4 3.4 6.8 0");
    });
    const y = -47 - 7 * up;
    for (const side of [-1, 1]) rod(g, shell, 3, `M${side * 16} -25L${side * 22} ${-34 - 3 * up}L${side * 11} ${y + 5}`);
    at(g, 0, y, 0.05 * sways, 1.1, () => {
      const [bun, bunDark, sausage] = [pick("#e3ae6c", "#d6a46c"), pick("#c98f4e", "#b28150"), pick("#c4513f", "#bf5a48")];
      plate(g, bunDark, "M-15 -1C-15 -8 15 -8 15 -1V2H-15Z", 0.8);
      line(g, rim, 7.6, "M-16 -3H16");
      line(g, sausage, 6.2, "M-16 -3H16");
      line(g, light ? "#f2c230" : "#f0ca58", 1.6, "M-14 -4.4q3 -2.6 5 0t5 0t5 0t5 0t5 0t3 0");
      plate(g, bun, "M-16 0C-16 -2.6 16 -2.6 16 0C16 7.4 -16 7.4 -16 0Z", 0.8);
    });
    for (const side of [-1, 1]) { oval(g, rim, side * 11, y + 6, 3.5); oval(g, wash(ink.pink, 0.9, 0.44), side * 11, y + 6, 2.7); }
  };

  return {
    nothingFalls: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          fill(g, pale, `M-330 0V${ROOF}H230V0Z`);
          farWindows(g, [-322, -25], [46, 3], [12, 8], (row, place) => (row * 7 + place * 5) % 11 === 3, 0.3);
          fill(g, near, `M-330 ${ROOF - 2.4}H230V${ROOF}H-330Z`);
          farSign(g, ink.pink, "M-150 -25V-9M-145.6 -25V-9");
          farSign(g, ink.cyan, "M30 -21h11v4q0 5 -5.5 5t-5.5 -5ZM41 -20q4.6 .4 -.6 4.6");
          farSign(g, ink.amber, "M152 -24a6.6 6.6 0 1 0 6 9.4a7.4 7.4 0 0 1 -6 -9.4Z");
          farSign(g, ink.violet, "M204 -25V-9M208.4 -25V-9");
          for (const [x, size] of TREES) at(g, x, ROOF - 2, 0, size, () => {
            fill(g, near, "M-6 0L-7 -6H7L6 0ZM-1 -6V-14H1V-6Z");
            for (const [dx, dy, R] of [[0, -20, 8], [-6, -15, 5.6], [6, -15.6, 6]] as const) oval(g, near, dx, dy, R);
          });
          line(g, near, 1.7, `M${SWING - 20} ${ROOF - 2}l6 -25h28l6 25M${SWING - 14} ${ROOF - 27}l6 25M${SWING + 14} ${ROOF - 27}l-6 25`);
        });
        street(g, 4);
        for (const [x, half] of [[CHILD, 15], [LIFTER, 26], [LONG_ONE, 14], [BALL, 17]] as const) shade(g, x, -0.8, half);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % ROUND;
        behind(g, () => at(g, SWING, ROOF - 26, 0.34 * often(18), 1, () => { line(g, near, 1, "M-4 0V18M4 0V18"); fill(g, near, "M-6 17H6V19.4H-6Z"); }));

        rain(g, t, 18, 23, [-170, 226], () => -1);

        const [first, second, third] = SHOWS.map((when) => momentOf(s, [when], 3.4, 0.7));
        const looksAt = 0.5 * first + 0.1;
        at(g, LIFTER, -0.6, 0, 0.98, () => lifter(g, first + 0.05 * often(21), -0.9, Math.sin((t / 60) * TAU * 80)));
        at(g, LONG_ONE, -0.6, 0, 0.98, () => longOne(g, second + 0.05 * often(18, 2), -0.9, Math.sin((t / 60) * TAU * 70)));
        at(g, BALL, -0.6 - 1.4 * third * Math.abs(Math.sin(s * 7)), 0, 1, () => ball(g, third, often(15)));

        // Whoever comes home by itself.
        const [x] = WAY(t);
        if (t > COMES && t < GONE) {
          const sits = smooth((t - SITS + 0.1) / 0.6) * (1 - smooth((t - GETS_UP + 0.6) / 0.6));
          const turned = 1 - 2 * smooth((t - GETS_UP + 0.5) / 0.5);
          const runs = Math.sin(t * 13) * (1 - sits) * smooth((t - COMES) / 0.4);
          shade(g, x, -0.8, 12);
          at(g, x, -0.8 - 1.4 * Math.abs(runs), 0, 0.92, () => lost(g, sits, Math.sin(t * 15), runs, Math.abs(turned) < 0.12 ? 0.12 : turned));
          // It has been out in the rain.
          for (let i = 0; i < 3; i++) {
            const p = (t * 0.9 + i / 3) % 1;
            g.save();
            g.globalAlpha = 0.8 * sits * (1 - p);
            oval(g, light ? tone(0.5, [84, 104, 178]) : tone(0.6, [190, 204, 255]), x - 8 + i * 6, -7 + 6 * p * p, 0.8, 1.1);
            g.restore();
          }
        }

        const no = first + second + third;
        const shakes = Math.sin(s * 6.6) * smooth(no);
        at(g, CHILD, -0.6, 0, 1, () => {
          const paper: Place = [27.8, -45.4 + 0.6 * often(11)];
          for (const dx of [-4.6, 4.6]) {
            line(g, child.skin.shade, 4.4, `M${dx} -12V-5`);
            plate(g, wash(ink.pink, 0.86, 0.74), `M${dx - 3.4} 0V-7.4H${dx + 3}V-3.6Q${dx + 6.6} -3 ${dx + 6.4} 0Z`, 0.7);
          }
          const [shoulder, hand]: readonly Place[] = [[-7, -23.6], [4.4, -17]];
          plate(g, coat, "M-8 -27Q0 -30 8 -27C11 -20 13 -13 13 -8Q0 -5 -13 -8C-13 -13 -11 -20 -8 -27Z", 0.9);
          line(g, coatDark, 1, "M0 -27V-7");
          for (const y of [-21, -14]) oval(g, coatDark, 2.4, y, 1);
          at(g, 0.6, -27, 0, 0.94, () => head(g, child, { gaze: [0.75 + 0.35 * shakes, -0.35 + 0.3 * looksAt], open: blinks(t, 5.8), brows: 1.4 * no, laughs: 0 }));
          at(g, ...paper, 0.04 * often(7), 1, () => drawing(g));
          const top: Place = [paper[0] - 14, paper[1] + 11];
          const back: Place = [7, -23.6];
          arm(g, coatDark, 5.6, child.skin, back, elbow(back, top, ARM, [0.83, 0.55]), top);
          // What it was tied to: a lead, and at its end a collar with nobody in it.
          const [cx, cy]: Place = [36, -8.8];
          const lead = `M${hand[0] - 1} ${hand[1] + 1}C${hand[0] - 3} ${hand[1] + 14} ${hand[0] + 4 + 0.6 * often(11)} 1.6 ${cx - 7.4} ${cy + 1.6}`;
          rod(g, leash, 1.7, lead);
          for (const [colour, wide] of [[rim, 4.2], [collar, 2.8]] as const) { g.strokeStyle = colour; g.lineWidth = wide; g.beginPath(); g.ellipse(cx, cy, 7.6, 4.6, 0, 0, TAU); g.stroke(); }
          for (const [colour, r] of [[rim, 2.1], [steel, 1.4]] as const) oval(g, colour, cx - 7.6, cy + 1.4, r);
          plate(g, wash(ink.amber, 0.9, 0.9), `M${cx - 0.6} ${cy + 7.2}a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0 -4.4 0Z`, 0.6);
          // Its loop is round the wrist.
          rod(g, leash, 1.7, `M${hand[0] - 1} ${hand[1] - 2.4}q-4.4 2.6 0 5`);
          arm(g, coat, 5.6, child.skin, shoulder, elbow(shoulder, hand, ARM, [-0.5, 0.86]), hand);
        });
      },
    },
  };
};
