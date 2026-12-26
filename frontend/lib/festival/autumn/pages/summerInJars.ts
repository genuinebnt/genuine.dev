import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { momentOf } from "../../small";
import { quietWood } from "./quietWood";

/** How high the board lies, and where the jars stand on it, in the order in which it all got ripe. The last one is still open. */
const [BOARD, JARS] = [-26, [38, 66, 94, 124]] as const;
const LAST = JARS.length - 1;
const [LID, RIM] = [BOARD - 40, BOARD - 36];
/** A wasp tries one lid after the other, and in every round it ends up where nobody has put one on yet: the second of every twenty at which it lands on each, and how long it stays. */
const TRIES = [[4.2, 1.7], [7.4, 1.7], [10.6, 1.7], [14, 6.6]] as const;
/** At the beginning it sits there. */
const BEGINS = 15;
/** What is in each jar: whole plums, halves of pears, wedges of quince, rings of apple. Where each piece lies in it, and how it is turned. */
const LAID: readonly (readonly (readonly [x: number, y: number, turn: number])[])[] = [
  [[-10.4, -28.6, 0.4], [0.4, -29, 1.2], [10.8, -28, 0.2], [-5.4, -21.8, -0.5], [5.8, -21.2, 0.7], [-10.6, -13.8, 1], [0, -13.6, 0.2], [10.6, -13, -0.4], [-5.8, -5.6, -0.2], [5.2, -5.2, 0.9]],
  [[-5.6, -23.4, 0.22], [5.6, -24, -0.2], [-6, -8.4, -0.16], [5.4, -9, 0.24]],
  [[-4, -27.4, 0.2], [6.4, -24, -0.7], [-6.4, -20, 0.5], [3.4, -17.4, -0.1], [-5, -12, -0.4], [6.4, -10.4, 0.6], [-3.6, -4.6, 0.1], [7.4, -3.6, -0.2]],
  [[5, -26, 0.2], [-4.6, -23.6, -0.2], [5.4, -16.4, 0.1], [-4.8, -13.4, 0.3], [4.6, -7, -0.2], [-5.2, -4.4, 0.1]],
];
/** The storm lantern stands on the floor, twice as high as a jar. */
const LANTERN = 190;
/** The low window of the cellar. */
const PANE = "M-150 -44V-66Q-150 -84 -112 -84Q-74 -84 -74 -66V-44Z";

/** Series: the summer is put into jars, one after the other: plums, pears, quinces, apples. A wasp has gone along the whole row to see whether one is still open. */
export const summerInJars: MakeOwnPage = (look) => {
  const { light, ground, shine, burns, glass: panes, pick, ink, pale, near, dusk, behind, wood, woodDark } = quietWood(look);
  const [cloth, clothDark] = [ink(0.94, 0.72, [204, 74, 60]), ink(0.94, 0.56, [156, 46, 42])];
  const [glass, edge, gleam] = [pick("rgba(214,226,232,.5)", "rgba(160,172,190,.24)"), pick("#a9b6bf", "#79818c"), pick("rgba(255,255,255,.8)", "rgba(255,240,220,.34)")];
  const syrup = [ink(0.86, 0.6, [150, 82, 128]), ink(0.74, 0.54, [204, 200, 122]), ink(0.94, 0.66, [238, 178, 72]), ink(0.9, 0.66, [232, 146, 92])];
  const [plum, bloom, pear, core, quince, peel, apple, rind] = [
    ink(0.96, 0.6, [82, 40, 88]), ink(0.6, 0.5, [154, 128, 178]), ink(0.92, 0.8, [246, 240, 198]), ink(0.8, 0.6, [206, 194, 128]),
    ink(0.96, 0.84, [252, 220, 134]), ink(0.96, 0.66, [214, 140, 42]), ink(0.94, 0.84, [252, 236, 206]), ink(0.96, 0.76, [196, 48, 44]),
  ];
  const fruit: readonly ((g: Pen) => void)[] = [
    (g) => {
      oval(g, plum, 0, 0, 5.6, 4.7);
      line(g, syrup[0], 0.8, "M-4.6 -1.4Q0 1.8 4.8 -.8");
      oval(g, bloom, -1.8, -2.6, 1.7, 0.8, -0.3);
    },
    (g) => {
      line(g, woodDark, 1.2, "M.2 -8Q.4 -10.4 1.8 -11.6");
      fill(g, pear, "M0 -8.6C2.8 -8.6 2.4 -4 4 -1C6.8 4 4.4 7.6 0 7.6C-4.4 7.6 -6.8 4 -4 -1C-2.4 -4 -2.8 -8.6 0 -8.6Z");
      line(g, core, 0.8, "M0 -7.4V-.6M0 -.6C2.4 .8 2.4 4.4 0 5.2C-2.4 4.4 -2.4 .8 0 -.6");
      oval(g, woodDark, -0.8, 2.6, 0.5, 0.9, 0.2);
      oval(g, woodDark, 0.8, 2.6, 0.5, 0.9, -0.2);
    },
    (g) => {
      fill(g, quince, "M-7.4 -2.6C-5 4.6 5 4.6 7.4 -2.6C4.4 .2 2.8 -1.6 0 -1.6C-2.8 -1.6 -4.4 .2 -7.4 -2.6Z");
      line(g, peel, 1.1, "M-7.4 -2.6C-5 4.6 5 4.6 7.4 -2.6");
    },
    (g) => {
      oval(g, rind, 0, 0, 7.2, 5.4);
      oval(g, apple, 0, 0, 6, 4.3);
      oval(g, syrup[3], 0, 0, 1.9, 1.4);
    },
  ];
  const [yellow, dark, veil] = [ink(0.98, 0.84, [244, 190, 44]), pick("#33262a", "#54424a"), pick("rgba(130,150,180,.42)", "rgba(210,216,240,.34)")];

  const jar = (g: Pen, i: number) => {
    fill(g, glass, "M-10.6 0Q-12.6 0 -12.6 -2.4V-24Q-12.6 -30 -8.4 -31.4V-36H8.4V-31.4Q12.6 -30 12.6 -24V-2.4Q12.6 0 10.6 0Z");
    const inside = `M-10 -1Q-11.4 -1 -11.4 -2.8V-24Q-11.4 -29 -7.4 -30.4${i === LAST ? "V-33.6H7.4V-30.4" : "H7.4"}Q11.4 -29 11.4 -24V-2.8Q11.4 -1 10 -1Z`;
    fill(g, syrup[i], inside);
    g.save();
    g.clip(new Path2D(inside));
    for (const [x, y, turn] of LAID[i]) at(g, x, y, turn, 1, () => fruit[i](g));
    g.restore();
    line(g, gleam, 1.7, "M-8.6 -22V-9");
    line(g, edge, 0.8, "M-10.6 0Q-12.6 0 -12.6 -2.4V-24Q-12.6 -30 -8.4 -31.4V-36M8.4 -36V-31.4Q12.6 -30 12.6 -24V-2.4Q12.6 0 10.6 0");
    if (i === LAST) return line(g, edge, 1.4, "M-8.8 -36H8.8");
    fill(g, cloth, "M-9.4 -34.6C-10.4 -41.6 10.4 -41.6 9.4 -34.6L14 -28.4Q10.6 -30.4 8 -27.6Q4 -30.4 0 -27.4Q-4 -30.4 -8 -27.6Q-10.6 -30.4 -14 -28.4Z");
    line(g, clothDark, 1.4, "M-9.2 -34.4Q0 -32.4 9.2 -34.4");
  };
  /** A storm lantern as large as one is beside a jar. */
  const lantern = (g: Pen) => {
    const [iron, ironDark] = [ink(0.84, 0.62, [104, 98, 102]), ink(0.9, 0.5, [70, 64, 72])];
    line(g, ironDark, 1.3, "M-13.6 -38C-23 -56 -13 -67 0 -67S23 -56 13.6 -38");
    line(g, iron, 2.4, "M-12.6 -10C-18 -24 -16 -40 -6 -46M12.6 -10C18 -24 16 -40 6 -46");
    fill(g, panes(pick("rgba(214,226,232,.6)", ""), "#ffdf9c"), "M-6.4 -15.6C-12 -23 -10 -34 -6 -39.4H6C10 -34 12 -23 6.4 -15.6Z");
    if (burns) fill(g, "#fff6d8", "M-3.4 -17C-4 -23 -1 -26 0 -31C1 -26 4 -23 3.4 -17Q0 -14.6 -3.4 -17Z");
    else line(g, ironDark, 1.4, "M0 -15V-18.6");
    line(g, ironDark, 0.8, "M-10.4 -27Q0 -24.6 10.4 -27M-6.4 -15.6C-12 -23 -10 -34 -6 -39.4M6.4 -15.6C12 -23 10 -34 6 -39.4");
    fill(g, iron, "M-14.6 0V-7.6Q-14.4 -11 -10 -11.4L-7 -15.8H7L10 -11.4Q14.4 -11 14.6 -7.6V0ZM-8 -39H8L6 -44.6H-6ZM-5 -44V-50H5V-44Z");
    fill(g, ironDark, "M-15.6 -1.6H15.6V1H-15.6ZM-7.4 -49.6H7.4L5 -53.4H-5ZM-8.6 -39.8H8.6V-38H-8.6ZM8 -11.4V-13.6H12V-11Z");
    line(g, pick("rgba(255,255,255,.4)", "rgba(255,226,190,.3)"), 1.3, "M-11 -8.4V-4");
  };
  /** A wasp 17 long that looks to the right. `sits` is whether its wings lie still, and `dips` how far its head is down. */
  const wasp = (g: Pen, sits: number, dips: number, beats: number) => {
    line(g, dark, 0.8, "M-1.6 2.4L-3.4 6.4M1 2.6L1.4 6.6M3 2L5.6 5.4");
    at(g, -3.4, 0.6, 0.24 + 0.1 * dips, 1, () => {
      const belly = "M1.6 -2.4C-3 -4.8 -9 -3.4 -12.4 1.4C-8 4.6 -2 4.2 1.6 1.8Z";
      fill(g, yellow, belly);
      g.save();
      g.clip(new Path2D(belly));
      line(g, dark, 1.7, "M-1.8 -5V6M-5.4 -5V6M-9 -5V6");
      g.restore();
    });
    oval(g, dark, 0.4, 0, 3.4, 3);
    at(g, 4.6, -0.4, 0.5 * dips, 1, () => {
      line(g, dark, 0.7, "M1.4 -2Q3.4 -5.4 6 -4.6M1 -2Q1.8 -5.8 4 -6.6");
      oval(g, yellow, 0.6, 0, 3, 2.8);
      oval(g, dark, 1.6, -0.6, 1.1, 1.4);
    });
    for (const lean of [0, 0.34]) at(g, -0.4, -2, (0.25 + lean) * sits + (1.15 + lean + 0.42 * beats) * (1 - sits), 1, () => oval(g, veil, -6, 0, 6.6, 2.3));
  };
  /** Where it is, and how much it sits. */
  const way = (since: number) => {
    const places = TRIES.map(([when, stays], i) => ({ when, leaves: when + stays, x: JARS[i] - (i === LAST ? 7 : 1), y: (i === LAST ? RIM - 5 : LID - 6) }));
    const next = places.findIndex(({ when }) => since < when);
    const to = places[next < 0 ? LAST : next];
    const from = places[(next < 0 ? LAST : next + LAST) % places.length];
    const left = next === 0 ? from.leaves - 20 : from.leaves;
    if (since <= left || next < 0) return { x: from.x, y: from.y, flies: 0 };
    const k = smooth((since - left) / (to.when - left));
    return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k - (next === 0 ? 17 : 13) * Math.sin(k * Math.PI), flies: smooth((since - left) / 0.25) * (1 - smooth((since - to.when + 0.25) / 0.25)) };
  };

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          // The window, and the vine that grows before it.
          fill(g, pale, PANE);
          dusk(g, PANE, [-84, -44]);
          line(g, near, 3, `${PANE}M-112 -84V-44`);
          line(g, near, 1.3, "M-150 -74Q-128 -66 -112 -76T-76 -72");
          fill(g, near, "M-156 -44H-68V-40H-156Z");
        });
        ground(g, light ? [186, 172, 154] : [84, 76, 70]);
        // A board on two barrels.
        for (const x of [48, 134]) {
          fill(g, wood, `M${x - 11} 1Q${x - 15} -11 ${x - 11} -22.6H${x + 11}Q${x + 15} -11 ${x + 11} 1Z`);
          line(g, woodDark, 1.5, `M${x - 12.8} -17Q${x} -15.6 ${x + 12.8} -17M${x - 12.8} -5Q${x} -3.6 ${x + 12.8} -5`);
        }
        fill(g, woodDark, `M14 ${BOARD}H150V${BOARD + 4}H14Z`);
        shine(g, LANTERN, -26, 80);
        at(g, LANTERN, 0, 0, 1, () => lantern(g));
        JARS.forEach((x, i) => at(g, x, BOARD, 0, 1, () => jar(g, i)));
        // What has run over.
        const run = syrup[LAST];
        const last = JARS[LAST];
        line(g, run, 1.8, `M${last + 3} ${RIM + 0.4}H${last + 7}Q${last + 9.6} ${RIM + 1} ${last + 9.4} ${RIM + 4.6}Q${last + 13.4} ${RIM + 7} ${last + 13} ${RIM + 12}V${BOARD - 13}`);
        oval(g, run, last + 13, BOARD - 0.4, 4, 1.1);
      },
      moves: (g, t) => {
        const now = (t + BEGINS) % 60;
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => {
          g.save();
          g.clip(new Path2D(PANE));
          for (const [x, y, size, late] of [[-142, -72, 1, 0], [-127, -66, 1.25, 1], [-104, -73, 1.1, 2.1], [-88, -70, 0.9, 3], [-82, -79, 0.8, 4]] as const) at(g, x, y, 0.3 * Math.sin(late * 5) + 0.16 * often(11, late), size, () => fill(g, near, "M0 -1L4 1.6L8.6 .6L7.4 6L9 10.4L4.4 10.6L0 15L-4.4 10.6L-9 10.4L-7.4 6L-8.6 .6L-4 1.6Z"));
          g.restore();
        });
        // The last drop takes its time.
        const drips = (now % 10) / 10;
        const fell = Math.max(0, drips - 0.82) / 0.18;
        const from = BOARD - 13;
        oval(g, syrup[LAST], JARS[LAST] + 13, from + 1.6 * smooth(drips / 0.8) + 11 * fell * fell, 1.9 * smooth(drips / 0.5) * (1 - smooth((fell - 0.9) / 0.1)), 2.5 * smooth(drips / 0.6) * (1 - smooth((fell - 0.9) / 0.1)));
        const since = now % 20;
        const { x, y, flies } = way(since);
        // On a lid it knocks with its head: closed. At the last one it does nothing but drink.
        const knocks = momentOf(since, TRIES.slice(0, LAST).map(([when]) => when + 0.4), 0.9, 0.2);
        const [comes, stays] = TRIES[LAST];
        const there = (since - comes + 20) % 20;
        const drinks = smooth(there / 0.5) * (1 - smooth((there - stays + 0.5) / 0.5));
        const dips = knocks * (0.7 + 0.5 * Math.sin(since * 16)) + drinks * (0.9 + 0.25 * often(80));
        const homeward = momentOf(since, [0.7], 2.7, 0.35);
        at(g, x + flies * 1.2 * often(90), y + flies * 1.8 * often(118), 0.3 * drinks - 0.14 * flies, 1, () => { g.scale(1 - 2 * homeward, 1); wasp(g, 1 - flies, dips, Math.sin(t * 60)); });
      },
    },
  };
};
