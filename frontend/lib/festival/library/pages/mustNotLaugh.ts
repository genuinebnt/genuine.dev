import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks } from "../../small";
import { waypoints } from "../../waypoints";
import { quietRoom } from "./quietRoom";
import { readers, type Reader } from "./readers";
import { volumes } from "./volumes";

/** How high the seats of the two armchairs are, and how large the two of them are in them. */
const [SEAT, SIZE] = [-24, 1.12];
/** How hard he has to laugh, second by second of every twenty: it is over, he takes a breath, reads the line once more, and it begins again. */
const laughter = waypoints([[8.6, 1, 0], [10.4, 0.1, 0], [11, 0.1, 0], [12.4, 0, 1], [14.6, 0, 1], [15.4, 0.35, 1], [16, 0.2, 1], [17.2, 1, 0], [20, 1, 0]]);

/** Today I learned: in the quietest room of the world somebody has come to a very funny place. */
export const mustNotLaugh: MakeOwnPage = (look) => {
  const room = quietRoom(look);
  const { ink, light, wash, rim, soft, inked, round, pipe, reach, floor, shine, glass, paper, edge, white, dark, skins, pick, dusk, pale, near, behind } = room;
  const { front, hand } = readers(room);
  const { writing } = volumes(room);
  const he: Reader = { skin: skins.fair, hair: "parted", ink: pick("#a8683c", "#8f5b38"), moustache: pick("#b57444", "#9a643d") };
  const she: Reader = { skin: skins.brown, hair: "bob", ink: pick("#8e8a8c", "#7d7a7e"), glasses: "half" };
  const [tweed, tweedDark] = [wash([132, 142, 104]), wash([108, 118, 84])];
  const [dress, dressDark] = [wash([148, 96, 112]), wash([124, 78, 94])];
  const [wood, brass] = [wash(ink.wood), wash(ink.brass, 0.95, 0.82)];
  type Cover = readonly [top: string, low: string, button: string];
  const [blue, mustard]: readonly Cover[] = [[wash([106, 130, 150]), wash([84, 106, 126]), wash([72, 92, 110])], [wash([206, 166, 92]), wash([178, 138, 72]), wash([156, 118, 58])]];

  /** An armchair from the front, 62 wide: its high back with buttons in it, its cushion, and an arm to each side. The middle of its feet is at 0, 0. */
  const armchair = (g: Pen, [top, low, button]: Cover) => {
    for (const side of [-1, 1]) inked(g, wood, `M${side * 19} -4H${side * 26}L${side * 24.6} .2H${side * 20.6}Z`, 0.8);
    inked(g, top, "M-26 -8V-52Q-28 -70 -15 -71Q0 -74 15 -71Q28 -70 26 -52V-8Z");
    line(g, soft, 0.9, "M-19 -30V-54Q-19 -65 -11 -66Q0 -68 11 -66Q19 -65 19 -54V-30");
    for (const [x, y] of [[-10, -58], [10, -58], [-15, -44], [15, -44]] as const) oval(g, button, x, y, 1.3);
    inked(g, low, "M-22 -18H22V-3H-22Z");
    inked(g, top, `M-22 ${SEAT + 0.6}Q0 ${SEAT - 2} 22 ${SEAT + 0.6}Q24 ${SEAT + 4} 22 ${SEAT + 7}H-22Q-24 ${SEAT + 4} -22 ${SEAT + 0.6}Z`, 0.9);
    for (const side of [-1, 1]) {
      inked(g, low, `M${side * 20} -3V-32Q${side * 20} -39 ${side * 26} -39T${side * 32} -32V-3Z`);
      line(g, soft, 0.9, `M${side * 23} -31.6a3 3 0 1 0 ${side * 6} 0a3 3 0 1 0 ${side * -6} 0`);
    }
  };
  /** The opening in the middle of the dome, as an eye that looks at the sky. */
  const EYE = "M-124 -94Q-124 -104 -96 -104T-68 -94T-96 -84T-124 -94Z";

  /** A book that lies open before somebody, seen over its lower edge. */
  const open = (g: Pen, x: number, cloth: string) => at(g, x, SEAT + 2, 0, 1, () => {
    inked(g, cloth, "M-25 0L-20 -8H20L25 0Z", 0.8);
    for (const side of [-1, 1]) {
      inked(g, paper, `M0 -1.6Q${side * 9} -5.4 ${side * 23} -2.6L${side * 19} -9.4Q${side * 8} -12 0 -8.4Z`, 0.7);
      inked(g, edge, `M0 -1.6Q${side * 9} -5.4 ${side * 23} -2.6V-.4H0Z`, 0.5);
    }
    writing(g, -17, -7.4, 14, 2, 2.4, 4, 1); writing(g, 4, -7.4, 14, 2, 2.4, 7, 1);
  });

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          // A round tower full of books, storey over storey, and the sky in the middle of its roof.
          fill(g, pale, "M-206 2V-62Q-206 -114 -96 -114T14 -62V2Z");
          fill(g, light ? "#fdfdfb" : "#141826", EYE);
          dusk(g, EYE, [-104, -84]);
          line(g, near, 2.4, EYE);
          for (const [y, bend] of [[-58, 9], [-33, 6], [-8, 3]] as const) {
            line(g, near, 2.4, `M-206 ${y}Q-96 ${y + bend * 2} 14 ${y}`);
            line(g, near, 0.8, `M-206 ${y - 9}Q-96 ${y - 9 + bend * 2} 14 ${y - 9}`);
            for (let i = -9; i <= 9; i++) {
              // The bays get narrower to both sides, as they do in what is round.
              const x = -96 + 110 * Math.sin((i / 9) * 1.36);
              const next = -96 + 110 * Math.sin(((i + 0.76) / 9) * 1.36);
              const low = (at: number) => y - 11 + bend * (1 - ((at + 96) / 110) ** 2);
              if (i < 9) fill(g, near, `M${x} ${low(x)}L${next} ${low(next)}V${low(next) - 11}L${x} ${low(x) - 11}Z`);
            }
          }
          for (let i = -4; i <= 4; i++) line(g, near, 0.9, `M${-96 + i * 6.6} ${-85 + Math.abs(i) * 1.6}Q${-96 + i * 18} -75 ${-96 + i * 26} -66`);
        }, [-236, 30]);
        floor(g, "carpet");
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % 20;
        behind(g, () => {
          // A pigeon walks over the glass up there, and has no idea.
          const x = -96 + 25 * often(1);
          const step = Math.sin(t * 3.2);
          at(g, x, -97, 0, 1, () => { g.scale(Math.cos((t / 60) * TAU) >= 0 ? 1 : -1, 1); fill(g, near, "M-6 1Q-4 -4 1 -3.6Q3 -7 5 -6Q6.6 -5 5.4 -3Q4 2 0 2.4Q-3 2.6 -6 1Z"); line(g, near, 0.8, `M-1 2l${step} 3M1 2l${-step} 3`); });
        }, [-236, 30]);

        // In the third of the minute's three rounds the one beside him has read it too.
        const both = t >= 40;
        const [laughs, reads] = laughter(s);
        const shakes = laughs * (Math.sin(s * TAU * 2.9) * 0.6 + Math.sin(s * TAU * 1.3) * 0.3);
        const catches = both ? smooth((s - 4) / 1.6) * (1 - smooth((s - 9.4) / 1)) : 0;
        const herShakes = 0.7 * catches * Math.sin(s * TAU * 2.6);
        const curious = 1 - catches;

        const sitter = (x: number, who: "he" | "she") => {
          const isHe = who === "he";
          const [top, low, person] = isHe ? [tweed, tweedDark, he] : [dress, dressDark, she];
          const shake = isHe ? shakes : herShakes;
          const laugh = isHe ? laughs : catches;
          at(g, x, 0, 0, SIZE, () => {
          for (const side of [-1, 1]) {
            pipe(g, isHe ? wash([110, 98, 88]) : low, 7.4, `M${side * 5.4} -21L${side * 7} ${-19 + 0.4 * shake}L${side * 6.4} -4`);
            inked(g, isHe ? wash([96, 72, 56]) : dark, `M${side * 6.4 - 4.6} .2Q${side * 6.4 - 5.2} -5.4 ${side * 6.4} -5.6Q${side * 6.4 + 5.2} -5.4 ${side * 6.4 + 4.6} .2Z`, 0.8);
          }
          at(g, 0, -24 + 1.1 * shake, 0.02 * shake + (isHe ? -0.05 * laugh : -0.07 * curious), 1, () => {
            const rise = 2.4 * laugh + 1.2 * Math.abs(shake);
            inked(g, top, `M-15 6L-14.8 ${-24 - rise}Q-14 ${-33 - rise} -5 -35H5Q14 ${-33 - rise} 14.8 ${-24 - rise}L15 6Z`);
            inked(g, person.skin.shade, "M-3.4 -40H3.4V-33.6Q0 -31.4 -3.4 -33.6Z", 0.7);
            if (isHe) { inked(g, white, "M-6 -35.4L0 -29L6 -35.4L8 -31.6L3 -26.4L0 -29.4L-3 -26.4L-8 -31.6Z", 0.7); inked(g, wash(ink.oxblood), "M0 -28.4L-5.4 -31.4V-25ZM0 -28.4L5.4 -31.4V-25Z", 0.7); round(g, wash(ink.oxblood), 0, -28.4, 1.6, 1.6, 0, 0.6); }
            else { line(g, white, 1.6, "M-6 -34Q0 -26 6 -34"); oval(g, wash(ink.brass, 1, 0.9), 0, -29, 1.4); }
            const looks = isHe ? 0 : curious;
            at(g, -1.6 * looks, -46.6 + (isHe ? 1.6 * reads + 1 * laugh : 0.8 * catches), (isHe ? 0.05 * Math.sin(s * 9) * laugh : 0.04 * looks), 1.08, () => front(g, person, isHe
              ? { gaze: [0.7 * Math.sin(s * 3.4) * reads, 0.2 + 0.8 * reads], open: laugh > 0.6 ? 1 : blinks(t, 13.6), isMerry: laugh > 0.5, brows: 1 + laugh * 1.4 + 0.8 * reads, cheeks: laugh, blush: 0.5 + 1.2 * laugh, laughs: 0.25 * laugh, smile: 0.4 + 0.8 * (1 - reads), tears: laugh > 0.7 ? 0.001 + ((s * 0.7) % 1) : 0 }
              : { turn: -0.85 * looks, gaze: [-0.9 * looks, 0.3 * looks + 0.9 * (both ? smooth((s - 2) / 0.8) * (1 - smooth((s - 4.4) / 0.4)) : 0)], open: catches > 0.6 ? 1 : blinks(t, 5.4), isMerry: catches > 0.6, brows: 1.3 * looks + 1.2 * catches, cheeks: catches, blush: 0.4 + 1.2 * catches, smile: 0.5, tears: catches > 0.8 ? (s * 0.8) % 1 : 0 }));

            // One hand before the mouth, as well as it goes.
            const covers = isHe ? Math.max(laugh, 0.0) : catches;
            const mouth: Place = [0.6, -39.6];
            for (const side of [-1, 1] as const) {
              const isMouth = side === (isHe ? 1 : -1);
              const rest: Place = [side * 15, -10.4];
              const to = isMouth ? mix(rest, mouth, smooth(covers * 1.1)) : rest;
              const [elbow, wrist] = reach({ from: [side * 13, -27 - rise], to, half: 13, bends: [side, 0.8] });
              pipe(g, top, 7, `M${side * 13} ${-27 - rise}L${elbow}L${mix(elbow, wrist, 0.76)}`);
              if (isMouth && covers > 0.5) inked(g, person.skin.skin, `M${wrist[0] - 7.6} ${wrist[1] + 1}Q${wrist[0] - 7.4} ${wrist[1] - 3.6} ${wrist[0] - 1} ${wrist[1] - 3.8}Q${wrist[0] + 6} ${wrist[1] - 3.4} ${wrist[0] + 6.4} ${wrist[1] + 0.6}Q${wrist[0] + 4} ${wrist[1] + 5} ${wrist[0] - 2} ${wrist[1] + 4.4}ZM${wrist[0] - 6.4} ${wrist[1] - 1}h5M${wrist[0] - 6.4} ${wrist[1] + 1.6}h5`, 0.8);
              else at(g, wrist[0], wrist[1], Math.atan2(wrist[1] - elbow[1], wrist[0] - elbow[0]), 0.96, () => { g.scale(1, side); hand(g, person.skin); });
            }
          });
          // The book on his knees shakes too.
          at(g, 0, 0.9 * shake, 0.02 * shake, 1, () => open(g, 0, isHe ? wash(ink.ochre) : wash(ink.slate)));
          });
        };
        // His chair trembles with him, and so does the lamp between the two.
        const trembles = shakes * 0.6 + herShakes * 0.5;
        at(g, 137, 0, 0.012 * trembles, 1, () => {
          shine(g, 0, -84, 58, -2, { mouth: [-84, 14] });
          inked(g, brass, "M-8 .2Q-7 -3 0 -3T8 .2Z", 0.8);
          pipe(g, brass, 2, "M0 -3V-92", 1.6);
          oval(g, glass("#ffffff", "#fff0c4"), 0, -86, 3.6);
          at(g, 0, -100, 0.05 * trembles, 1, () => {
            line(g, wash(ink.oxblood, 0.9), 1.4, Array.from({ length: 11 }, (_, i) => `M${-15 + i * 3} 14l${0.9 * trembles * Math.sin(s * 14 + i)} 4.6`).join(""));
            inked(g, wash([214, 150, 118], 0.86, 0.8), "M-8 0H8Q10 9 17.4 14.6H-17.4Q-10 9 -8 0Z");
            line(g, soft, 0.7, "M-3.4 .6Q-3.6 9 -6 14M3.4 .6Q3.6 9 6 14");
          });
        });
        for (const [x, who, cover, shake] of [[100, "he", blue, shakes], [174, "she", mustard, herShakes]] as const) {
          at(g, x, 0, 0.006 * shake, 1, () => armchair(g, cover));
          sitter(x, who);
        }
        // It shakes the air round him.
        if (laughs > 0.5) { g.globalAlpha = smooth((laughs - 0.5) / 0.3); line(g, pick("rgba(110,98,102,.5)", "rgba(222,212,204,.4)"), 1.1, `M${83 - 1.4 * Math.abs(shakes)} -86q-4 5 0 10M${77 - 1.4 * Math.abs(shakes)} -88q-5 7 0 14M${117 + 1.4 * Math.abs(shakes)} -85q3.6 4.6 0 9`); g.globalAlpha = 1; }
        // What is to be done here, for those who have forgotten it.
        line(g, rim, 3.2, "M36 -1V-48"); line(g, brass, 1.8, "M36 -1V-48");
        inked(g, brass, "M27 .2Q28 -3 36 -3T45 .2Z", 0.8);
        at(g, 36, -56, 0, 1, () => {
          round(g, white, 0, 0, 13.4, 13.4, 0, 1);
          inked(g, white, "M0 -8.4C6 -8.4 9 -5.8 9 -2.6S6 3 2 3.2L-3.4 7.4L-2.6 3.1C-6.4 2.6 -9 .4 -9 -2.6S-6 -8.4 0 -8.4Z", 1.2);
          // Three dots, and the bar goes between two of them.
          for (const x of [-4.9, 0, 4.9]) oval(g, dark, x, -2.6, 1.25);
          line(g, wash([200, 74, 64], 0.95, 0.86), 2.3, "M-11.4 0A11.4 11.4 0 1 0 11.4 0A11.4 11.4 0 1 0 -11.4 0M-8 -8L8 8");
        });
      },
    },
  };
};
