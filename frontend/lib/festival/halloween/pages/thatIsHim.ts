import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { elbow } from "../../joints";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { blinks, momentOf } from "../../small";
import { quietEve } from "./quietEve";

const [BOOK, FROG, CAULDRON] = [6, 60, 126];
const TABLE = { y: -20, from: -48, to: 86 };
/** Half the width of the open book, and how high it is. */
const [PAGE, HIGH] = [34, 46] as const;
/** Seconds of every twenty: it has looked at the picture long enough; it is gone; it comes up and turns the page back, to the soup of carrots; and then on again, for it wants to know what comes next. */
const [GULPS, DUCKS, BACK, ON] = [2.4, 4.4, 9.4, 16] as const;

/** Wiki: a frog reads in the witch's cookery book. It turns the page, and stops: that is him. */
export const thatIsHim: MakeOwnPage = (look) => {
  const { light } = look;
  const { floor, pick, ink, lamp, shine, dark } = quietEve(look);
  const { pale, near, behind } = farAway(look, { day: [112, 104, 122], night: [156, 150, 178] });
  const [skin, skinDark, belly] = [ink(0.94, 0.8, [112, 178, 82]), ink(0.96, 0.66, [74, 134, 62]), ink(0.9, 0.82, [222, 232, 158])];
  const [page, pageDark, words] = [pick("#fbf2df", "#ddd1bc"), pick("#eadcc2", "#c2b49e"), pick("#a79688", "#857767")];
  const [cover, coverDark] = [ink(0.88, 0.7, [122, 84, 150]), ink(0.92, 0.56, [92, 60, 118])];
  const [iron, ironDark, ironLight] = [pick("#5a5766", "#4c4a5c"), pick("#45424f", "#3a3848"), pick("#7e7b8c", "#6a6880")];
  const [wood, woodDark] = [ink(0.8, 0.6, [158, 116, 88]), ink(0.86, 0.5, [122, 86, 66])];
  const carrot = ink(0.94, 0.8, [232, 138, 62]);

  /** A shelf that has had to carry too much for a hundred years. */
  const shelf = (g: Pen) => {
    fill(g, near, "M-262 -47L-104 -53L-103.6 -49L-262 -43Z");
    line(g, near, 1.8, "M-248 -43L-240 -30M-120 -48L-130 -36");
    fill(g, pale, "M-250 -48V-62Q-250 -67 -245 -67V-74H-238V-67Q-233 -67 -233 -62V-48.6ZM-184 -50L-192 -58Q-197 -66 -188 -71L-186 -80H-178L-176 -71Q-167 -66 -172 -58L-178 -50ZM-128 -52L-129 -66Q-129 -69 -126 -69H-112Q-109 -69 -109.6 -66L-111 -53Z");
    fill(g, near, "M-246 -74H-237V-78H-246ZM-129.6 -69H-108.6V-73H-129.6ZM-222 -48.6V-64H-214V-48.8ZM-212 -49V-70H-205V-49.2ZM-160 -51Q-164 -57 -158 -62Q-153 -66 -148 -61Q-144 -56 -147 -51.6Z");
  };
  /** In the round bottle something bubbles all on its own. */
  const bubbles = (g: Pen, t: number) => {
    for (let i = 0; i < 4; i++) {
      const up = (t / 6 + i / 4) % 1;
      g.globalAlpha = Math.min(1, up * 5, (1 - up) * 4);
      oval(g, near, -182 + 2.6 * Math.sin(up * 7 + i * 2), -58 - 40 * up, 1.2 + 1.6 * up);
    }
    g.globalAlpha = 1;
  };

  const table = (g: Pen) => {
    // A chest of drawers: whoever ducks behind it is gone.
    fill(g, woodDark, `M${TABLE.from + 4} -17H${TABLE.to - 4}V1H${TABLE.from + 4}Z`);
    for (const x of [TABLE.from + 9, TABLE.from + 51, TABLE.from + 93]) {
      fill(g, wood, `M${x} -13.4H${x + 34}V-2.6H${x}Z`);
      oval(g, woodDark, x + 17, -8, 1.5);
    }
    fill(g, wood, `M${TABLE.from} ${TABLE.y}H${TABLE.to}V${TABLE.y + 4.4}H${TABLE.from}Z`);
    line(g, woodDark, 0.7, `M${TABLE.from + 10} ${TABLE.y + 2.4}H${TABLE.from + 50}M${TABLE.to - 44} ${TABLE.y + 1.8}H${TABLE.to - 14}`);
  };
  const half = (side: number) => `M0 -1Q${side * 14} -5 ${side * PAGE} -2.4L${side * (PAGE - 2.4)} ${-HIGH}Q${side * 13} ${-HIGH - 2.4} 0 ${-HIGH + 1.6}Z`;
  /** What is on the page to the right: a soup of carrots. */
  const soup = (g: Pen) => {
    line(g, words, 1, "M8 -38Q16 -39.6 26 -38.4M9 -12Q16 -13.6 27 -12M9 -7.6Q14 -9 21 -8.4");
    for (const [x, y, turn] of [[12, -25, 0.5], [18.6, -26.4, 0.1], [25, -24.6, -0.4]] as const) at(g, x, y, turn, 1, () => {
      fill(g, carrot, "M-2.8 -4.6Q0 -6 2.8 -4.6Q2.4 2 0 7Q-2.4 2 -2.8 -4.6Z");
      line(g, skinDark, 1, "M0 -5L-2 -9M0 -5V-9.6M0 -5L2 -9");
    });
  };
  /** A frog of a few strokes: once in the book, and once before it. `look` is where its eyes go, `startled` how wide they are, `glad` whether it grins. */
  const frog = (g: Pen, [gazeX, gazeY]: readonly [number, number], open: number, startled: number, glad: number) => {
    fill(g, skinDark, "M-15 0C-20 -3 -18 -12 -10 -12L-6 0ZM15 0C20 -3 18 -12 10 -12L6 0Z");
    line(g, skinDark, 2.4, "M-16 -.6H-9M16 -.6H9");
    fill(g, skin, "M-10 0C-13 -9 -12 -17 -9 -21H9C12 -17 13 -9 10 0Z");
    fill(g, belly, "M-6.4 0C-8.6 -7 -8 -13 -5.6 -16H5.6C8 -13 8.6 -7 6.4 0Z");
    // The head is almost all mouth, and the eyes sit on top of it.
    for (const x of [-6.8, 6.8]) oval(g, skin, x, -33.6, 5.4, 5.2);
    fill(g, skin, "M-14 -24C-14.6 -31 -8 -34 0 -34S14.6 -31 14 -24C13.4 -17.6 7 -16.4 0 -16.4S-13.4 -17.6 -14 -24Z");
    for (const [x, y, r] of [[-3, -31, 1.3], [1.4, -32, 0.9], [11, -11, 1.3], [-10.8, -8, 1.2]] as const) oval(g, skinDark, x, y, r);
    for (const x of [-6.8, 6.8]) {
      const r = 3.7 + 0.6 * startled;
      if (open < 0.25) line(g, skinDark, 1, `M${x - 3} -33.6q3 1.8 6 0`);
      else {
        oval(g, "#fdf8e6", x, -34, r, r * open);
        oval(g, dark, x + gazeX * 1.7, -34 + gazeY * 1.6, 1.9 - 0.5 * startled, (2.1 - 0.5 * startled) * open);
      }
    }
    line(g, skinDark, 0.8, "M-1.4 -27.4V-26.6M1.4 -27.4V-26.6");
    const [wide, bend] = [9.6 - 5.4 * startled, 1.4 + 3.4 * glad - 2.6 * startled];
    line(g, dark, 1, `M${-wide} ${-22.6 + 0.6 * startled}Q0 ${-22.6 + bend * 1.6} ${wide} ${-22.6 + 0.6 * startled}`);
  };
  /** And this is what is on the next one. */
  const recipe = (g: Pen) => {
    line(g, words, 1, "M8 -40Q16 -41.6 26 -40.4M9 -7.6Q16 -9 25 -8.4");
    // In a bowl, with a sprig of parsley.
    at(g, 17.6, -15, 0, 0.56, () => frog(g, [0, 0], 1, 0, 0.5));
    fill(g, iron, "M6 -20.4H29.4Q28.6 -11.6 17.7 -11.6T6 -20.4Z");
    line(g, ironLight, 0.9, "M5 -20.6H30.4");
    line(g, skinDark, 1.1, "M25 -20.6L28 -26M26.4 -23.4L29.6 -23.8M27 -25L25 -26.6");
  };
  /** What is written on every page to the left. */
  const lines = (g: Pen) => line(g, words, 1, "M-27 -38Q-18 -39.6 -10 -38M-27.4 -33Q-16 -34.8 -7 -33M-27.6 -28Q-18 -29.6 -8 -28M-28 -23Q-20 -24.4 -13 -23.4M-28.4 -16Q-18 -17.6 -7 -16M-28.6 -11Q-20 -12.4 -11 -11");
  /** `back` is how far the page with the soup has come over from the left, and `on` how far it has gone back there. */
  const book = (g: Pen, back: number, on: number) => at(g, BOOK, TABLE.y, 0, 1, () => {
    fill(g, coverDark, `M${-PAGE - 3} 0L${-PAGE} ${-HIGH - 2.4}H${PAGE}L${PAGE + 3} 0Z`);
    fill(g, cover, `M${-PAGE - 3} 0L${-PAGE} ${-HIGH - 2.4}H-3V0ZM${PAGE + 3} 0L${PAGE} ${-HIGH - 2.4}H3V0Z`);
    fill(g, page, half(-1));
    fill(g, page, half(1));
    lines(g);
    // The frog is on the page under the soup: there as long as that page is not wholly over it.
    const turns = on > 0 ? on : 1 - back;
    if (turns > 0) recipe(g);
    else soup(g);
    if (turns <= 0 || turns >= 1) return line(g, pageDark, 0.8, `M0 ${-HIGH + 1.6}V-1`);
    // The page stands up, seen from its edge in the middle of its way, and lies down on the other side.
    const lies = Math.cos(turns * Math.PI);
    at(g, 0, 0, 0, 1, () => {
      const lift = 5 * Math.sin(turns * Math.PI);
      const [x, y] = [PAGE * lies, -2.4 - lift];
      const leaf = `M0 -1Q${x * 0.44} ${-5 - lift} ${x} ${y}L${x * 0.93} ${-HIGH - lift}Q${x * 0.4} ${-HIGH - 2.4 - lift} 0 ${-HIGH + 1.6}Z`;
      fill(g, page, leaf);
      // Its other side is in the shade until it lies down.
      if (lies < 0) {
        g.globalAlpha = 1 + lies;
        fill(g, pageDark, leaf);
        g.globalAlpha = 1;
      }
      if (Math.abs(lies) < 0.2) return;
      g.scale(Math.abs(lies), 1);
      if (lies > 0) soup(g);
      else lines(g);
    });
    line(g, pageDark, 0.8, `M0 ${-HIGH + 1.6}V-1`);
  });

  /** The cauldron stands on its three legs over a small fire, and is in no hurry. */
  const cauldron = (g: Pen, t: number) => at(g, CAULDRON, 0, 0, 1, () => {
    line(g, woodDark, 3, "M-13 -1.4L12 -3.6M-10 -3.8L13 -1.2");
    for (const [x, high, late] of [[-8, 9, 0], [0, 12.6, 1.6], [8, 8.4, 3]] as const) {
      const h = high * (1 + 0.16 * Math.sin((t / 60) * TAU * 47 + late) + 0.1 * Math.sin((t / 60) * TAU * 83 + late));
      const bend = 1.6 * Math.sin((t / 60) * TAU * 31 + late);
      fill(g, "#f08a34", `M${x - 4} -1.6C${x - 5} ${-h * 0.5} ${x - 1} ${-h * 0.6} ${x + bend} ${-h - 1.6}C${x + 1} ${-h * 0.6} ${x + 5} ${-h * 0.5} ${x + 4} -1.6Z`);
      fill(g, "#ffd98a", `M${x - 2} -1.6C${x - 2.4} ${-h * 0.4} ${x - 0.4} ${-h * 0.4} ${x + bend * 0.4} ${-h * 0.62 - 1.6}C${x + 0.6} ${-h * 0.4} ${x + 2.4} ${-h * 0.4} ${x + 2} -1.6Z`);
    }
    line(g, ironDark, 3.4, "M-15 -17L-19 0M15 -17L19 0M0 -14V-9");
    fill(g, iron, "M-20 -44C-30 -36 -28 -14 0 -12C28 -14 30 -36 20 -44Z");
    fill(g, ironDark, "M8 -12.6C28 -15 30 -36 20 -44H13C22 -34 20 -18 8 -12.6Z");
    line(g, ironLight, 1.6, "M-22 -33Q-22.6 -26 -18.6 -21");
    oval(g, ironDark, 0, -44.6, 23.4, 4.6);
    oval(g, ink(0.8, 0.66, [150, 190, 96]), 0, -44.2, 20, 3.2);
    for (const [x, every, late] of [[-10, 4, 0], [2, 5, 0.4], [11, 3, 0.7]] as const) {
      const up = (t / every + late) % 1;
      if (up < 0.8) oval(g, ink(0.86, 0.76, [190, 218, 130]), x, -44.6 - 1.4 * up, 1 + 2.2 * up, 0.8 + 2.2 * up);
    }
    for (const side of [-1, 1]) line(g, ironLight, 1.8, `M${side * 23} -42Q${side * 29} -40 ${side * 26} -34`);
  });

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => shelf(g));
        floor(g, [-330, 290], light ? [150, 140, 150] : [80, 78, 100]);
        table(g);
      },
      moves: (g, seconds) => {
        behind(g, () => bubbles(g, seconds));
        const often = (times: number, late = 0) => Math.sin((seconds / 60) * TAU * times + late);
        const t = seconds % 20;
        shine(g, CAULDRON, -10, 58, 1.1 + 0.08 * often(37) + 0.05 * often(83));
        cauldron(g, seconds);
        const [backwards, onwards] = [smooth((t - BACK - 0.6) / 1.1), smooth((t - ON - 0.4) / 1.1)];
        book(g, backwards, onwards);
        const hides = smooth((t - DUCKS) / 0.9) * (1 - smooth((t - BACK + 1.2) / 0.8));
        const peeps = momentOf(t, [DUCKS + 1.8], 1.7, 0.35);
        const startled = Math.max(1 - smooth((t - BACK - 0.6) / 0.6), smooth((t - ON - 1.3) / 0.2));
        const atUs = momentOf(t, [GULPS], 1.5, 0.2);
        const glad = smooth((t - BACK - 1.4) / 0.6) * (1 - smooth((t - ON - 1) / 0.3));
        const reads = glad * (1 - momentOf(t, [ON - 0.6], 1.8, 0.3));
        const gulp = momentOf(t, [GULPS + 0.7], 0.25, 0.18);
        const gaze = [-0.95 + 1.1 * atUs + 0.25 * reads * often(40), 0.2 * reads + 0.15 * (1 - atUs)] as const;
        const down = 40 * hides - 19 * peeps * hides + 1.2 * gulp;
        const reaches = Math.max(momentOf(t, [BACK], 0.7, 0.4), momentOf(t, [ON - 0.3], 0.7, 0.4));
        const points = reads;
        g.save();
        g.beginPath();
        // Whoever ducks behind a table is behind it.
        g.rect(FROG - 40, -99, 80, 99 + (hides > 0.01 ? TABLE.y : 0));
        g.clip();
        at(g, FROG, TABLE.y + down, 0.03 * often(13) - 0.05 * reaches, 1, () => {
          frog(g, gaze, blinks(t, 12.6), startled, glad);
          line(g, skin, 2.8, "M10 -14Q14 -9 10.4 -4");
          // One arm reads along with its finger, turns the page, or holds on to the table.
          const reads = points * (1 - reaches);
          const [x, y] = [-10 - 9 * reads - 11.4 * reaches, -4 - (9 + 3 * often(20)) * reads - 16 * reaches];
          line(g, skin, 2.8, `M-9.6 -14L${elbow([-9.6, -14], [x, y], 7, [-1, 0.6])}L${x} ${y}`);
          line(g, skin, 1.2, `M${x} ${y}l-3 -1.4M${x} ${y}l-3.2 .4M${x} ${y}l-2.4 2`);
        });
        g.restore();
        if (!light) at(g, CAULDRON, -10, 0, 1, () => fill(g, `rgba(${lamp},.05)`, "M-20 -34C-30 -26 -28 -4 0 -2C28 -4 30 -26 20 -34Z"));
      },
    },
  };
};
