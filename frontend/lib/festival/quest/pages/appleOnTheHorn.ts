import type { MakeOwnPage } from "../../costume";
import { TAU, seeded, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { blinks, momentOf } from "../../small";
import { workday } from "./workday";

/** Where the unicorn stands, and the apple tree it has come from. */
const [STANDS, TREE] = [44, 176];
/** The apples that still hang in the tree. */
const APPLES = [[-33, -60], [-19, -73], [4, -82], [25, -73], [37, -58], [10, -62], [-8, -56]] as const;
/** Its leaves, bough by bough: where they are, how wide and high, and how many small bumps go round them. */
const BOUGHS = [[-31, -63, 17, 11, 15], [34, -61, 17, 11, 15], [-15, -77, 17, 11, 15], [19, -78, 18, 11.6, 16], [2, -64, 20, 12, 17]] as const;

/** One topic: it has wanted an apple all day. Now one sits on its horn, and it squints up at it with both eyes. Shaking does not help, and its tongue is too short. */
export const appleOnTheHorn: MakeOwnPage = (look) => {
  const { light, inks, wash, edge, soft, dark, inked, limb, ground, grass, inside, pale, near, behind, pick } = workday(look);
  const [coat, coatDark, mane, maneDark] = [wash([246, 240, 236], 0.98), wash([214, 206, 214], 0.98), wash([172, 164, 200], 0.94), wash([140, 132, 172], 0.94)];
  const [hoof, nose, horn, tongue] = [wash([160, 144, 130], 0.94), wash([236, 204, 196], 0.98), wash([232, 196, 112], 0.98), wash([222, 124, 124], 0.98)];
  const [apple, appleDark, green, greenDark, trunk] = [wash([200, 62, 52], 0.98), wash([162, 44, 44], 0.98), wash([140, 172, 116], 0.8), wash([108, 146, 96], 0.8), wash([150, 116, 86], 0.86)];
  const [moon, glint] = [pick("rgba(255,255,255,0)", "rgba(206,216,240,.5)"), pick("rgba(255,255,255,.8)", "rgba(255,236,226,.5)")];

  /** An apple whose middle is 0, 0. */
  const fruit = (g: Pen, r: number, wide = 0.9) =>
    at(g, 0, 0, 0, r / 6, () => {
      const skin = "M0 -4.4C3 -6.6 7.4 -4.6 6.6 .6C6 4.6 3 6.8 0 5.6C-3 6.8 -6 4.6 -6.6 .6C-7.4 -4.6 -3 -6.6 0 -4.4Z";
      inked(g, apple, skin, (wide * 6) / r);
      inside(g, skin, () => fill(g, appleDark, "M7 -4C6 3 1 5 -5 4.4L-2 8H8Z"));
      line(g, glint, 1.2, "M-4 -1.8Q-3.8 -3 -2.8 -3.4");
      line(g, edge, 1.1, "M0 -4.2Q.2 -6.6 1.8 -8");
    });

  /** The leaves of one bough round 0, 0, light from above. */
  const leaves = (g: Pen, wide: number, high: number, bumps: number, seed: number) => {
    const q = seeded(seed);
    const rim = Array.from({ length: bumps }, (_, i) => {
      const a = ((i + 0.3 * q()) / bumps) * TAU;
      const far = 0.9 + 0.14 * q();
      return [wide * far * Math.cos(a), high * far * Math.sin(a)] as const;
    });
    const shape = `M${rim[bumps - 1].join(" ")}${rim.map(([x, y], i) => {
      const [px, py] = rim[(i + bumps - 1) % bumps];
      return `Q${((x + px) / 2) * 1.26} ${((y + py) / 2) * 1.3} ${x} ${y}`;
    }).join("")}Z`;
    inked(g, green, shape, 0.8);
    inside(g, shape, () => {
      fill(g, greenDark, `M${-wide - 4} ${high * 0.1}Q${-wide * 0.5} ${high * 0.7} 0 ${high * 0.36}Q${wide * 0.5} ${high * 0.76} ${wide + 4} 0V${high + 6}H${-wide - 4}Z`);
      let small = "";
      for (let i = 0; i < 9; i++) {
        const [x, y, way] = [(q() - 0.5) * wide * 1.6, (q() - 0.5) * high * 1.4, q() < 0.5 ? -1 : 1];
        small += `M${x} ${y}q${1.6 * way} -2.4 ${3.8 * way} -1.8q${-1 * way} 2 ${-3.8 * way} 1.8`;
      }
      line(g, soft, 0.6, small);
    });
  };

  /** The head from the front, 0, 0 between the ears. */
  const face = (g: Pen, { squints, open, ears, licks, sighs }: { squints: number; open: number; ears: number; licks: number; sighs: number }) => {
    for (const side of [-1, 1]) at(g, side * 6.4, -0.4, side * (0.36 + 1.15 * ears), 1, () => {
      inked(g, coat, "M-3 2.6C-4.4 -4 -2 -10 0 -12.4C2 -10 4.4 -4 3 2.6Z");
      fill(g, nose, "M-1.3 .6C-1.8 -4 -.8 -7.6 0 -9.4C.8 -7.6 1.8 -4 1.3 .6Z");
    });
    // The tongue goes up along the nose, as far as a tongue goes.
    const lip = 27 + 0.5 * sighs;
    const skull = `M-8.6 .4C-10.4 6 -8.6 13 -6.4 18C-8 ${lip - 5} -6.6 ${lip} 0 ${lip}C6.6 ${lip} 8 ${lip - 5} 6.4 18C8.6 13 10.4 6 8.6 .4Q4.4 -4.6 0 -4.6Q-4.4 -4.6 -8.6 .4Z`;
    inked(g, coat, skull);
    inside(g, skull, () => { fill(g, nose, `M-10 18.4Q0 14.6 10 18.4V${lip + 2}H-10Z`); fill(g, coatDark, "M8 2C5.4 8 5 13 6 18L11 16V0Z"); });
    line(g, edge, 0.9, skull);
    for (const side of [-1, 1]) {
      oval(g, dark, side * 3.1, 20.4, 0.9, 1.4 + 0.3 * sighs, side * 0.4);
      at(g, side * 6, 6.4, 0, 1, () => {
        if (open < 0.3) return line(g, dark, 0.9, "M-2.4 0q2.4 1.6 4.8 0");
        oval(g, light ? "#fffaf2" : "#d8cfc2", 0, 0, 2.7, 3.1 * open);
        g.strokeStyle = edge;
        g.lineWidth = 0.7;
        g.stroke();
        // Both look up to where the apple is, and so towards each other.
        oval(g, dark, -side * 1.1 * squints, 0.6 - 1.7 * squints, 1.6, 1.8 * open);
        oval(g, "#ffffff", -side * 1.1 * squints - 0.4, -1.8 * squints, 0.45);
        // The lids, when it gives up.
        if (squints < 0.5) { fill(g, coat, "M-3 -.4Q0 -1.4 3 -.4V-3.8H-3Z"); line(g, edge, 0.8, "M-2.8 -.4Q0 -1.4 2.8 -.4"); }
      });
    }
    line(g, dark, 0.8, licks > 0.05 ? `M-2.6 ${lip - 3}Q0 ${lip - 1.8} 2.6 ${lip - 3}` : `M-2.8 ${lip - 2.4}Q0 ${lip - 3.4 + 0.8 * (1 - ears)} 2.8 ${lip - 2.4}`);
    if (licks > 0.05) {
      const tip = lip - 3 - 13 * licks;
      const bends = 6.6 * Math.sin(Math.min(1, licks * 1.4) * Math.PI * 0.5);
      limb(g, tongue, 2.6, `M.4 ${lip - 2.6}Q${bends} ${lip} ${bends} ${(lip + tip) / 2}Q${bends - 0.4} ${tip + 2} ${bends - 2.4} ${tip}`);
    }
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // An orchard on its slope, with a ladder in one of the trees.
          fill(g, pale, "M-330 0V-18Q-250 -30 -170 -40Q-110 -46 -60 -36Q20 -20 110 -16Q180 -14 230 -18V0Z");
          for (const [x, y, r] of [[-206, -36, 8], [-178, -40, 9], [-146, -43, 9], [-112, -42, 8], [-82, -38, 7], [-192, -20, 10], [-154, -23, 11], [-114, -23, 10]] as const) {
            line(g, near, 1.6, `M${x} ${y + 9}V${y - 2}`);
            fill(g, near, `M${x - r} ${y - 2}C${x - r - 2} ${y - r} ${x - r * 0.6} ${y - r * 1.5} ${x} ${y - r * 1.4}C${x + r * 0.7} ${y - r * 1.5} ${x + r + 2} ${y - r} ${x + r} ${y - 2}Q${x} ${y + 3} ${x - r} ${y - 2}Z`);
          }
          line(g, near, 0.9, "M-144 -12L-150 -36M-140 -12L-146 -36M-143.4 -16H-141M-144.4 -20H-142M-145.4 -24H-143M-146.4 -28H-144");
          fill(g, near, "M-330 0V-8Q-220 -12 -110 -9Q20 -5 120 -8L230 -6V0Z");
        });
        ground(g);
        for (const [x, wide, seed] of [[-84, 16, 3], [-24, 9, 8], [118, 14, 5], [200, 12, 11]] as const) grass(g, x, 0.6, wide, seed);
        // The tree. One stalk has nothing on it any more.
        at(g, TREE, 0, 0, 0.92, () => {
          for (const [wide, way] of [[4.4, "M1 -36Q-12 -46 -26 -58"], [4.4, "M2 -36Q16 -44 31 -56"], [3.6, "M-2 -38Q-8 -54 -12 -70"], [3.8, "M3 -38Q12 -54 17 -70"], [2, "M-20 -53Q-36 -52 -45 -46"]] as const) limb(g, trunk, wide, way);
          inked(g, trunk, "M-9 .8Q-4 -3 -4.6 -14Q-7.4 -26 -5.6 -40H7.6Q4 -28 6 -17Q6 -5 12 .8Q6 -.6 3 .8Q-3 -.8 -9 .8Z");
          line(g, soft, 0.7, "M-1 -3Q1 -14 -1.6 -26Q-2 -34 -.6 -39M3 -8Q2.4 -18 2.4 -28M-3.4 -20Q-2 -22 -3 -25");
          // Of one stalk something has been taken.
          line(g, edge, 0.9, "M-45 -46Q-48 -45.4 -48.6 -41.6");
          BOUGHS.forEach(([x, y, wide, high, bumps], i) => at(g, x, y, 0, 1, () => leaves(g, wide, high, bumps, 11 + i * 7)));
          for (const [x, y] of APPLES) at(g, x, y, 0, 1, () => fruit(g, 3.1, 0.7));
        });
      },
      moves: (g, t) => {
        const since = t % 20;
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => {
          // A cart, so far away that it takes all day.
          const x = -290 + ((t / 60 + 0.42) % 1) * 480;
          at(g, x, -8 + 0.2 * often(60), 0, 1, () => {
            fill(g, near, "M-9 -3.4L-10.4 -8.4H5L4 -3.4ZM-8 -8Q-3 -13.6 3 -8Z");
            for (const wheel of [-6, 1.4]) oval(g, near, wheel, -2, 2.4, 2.4);
            line(g, near, 0.8, "M4.6 -5H9");
            fill(g, near, "M8 -4.6Q8 -7.4 11 -7.4H14L17 -10.4L19 -8.2L16.8 -6.4L16 -4V0H15V-3.6H10V0H9Z");
          });
        });

        // It squints, shakes its head, tries it with its tongue, and gives up for a while.
        const shakes = Math.sin((t / 60) * TAU * 168) * momentOf(since, [4.4], 1.2, 0.3);
        const licks = momentOf(since, [8, 9.6, 11.2], 0.9, 0.36);
        const sighs = momentOf(since, [14], 3.6, 0.5);
        const lowers = 3.4 * sighs + 0.7 * often(12);
        const tail = 0.12 * often(8) + 0.1 * often(13, 1);

        at(g, STANDS, 0, 0, 1, () => {
          at(g, -29, -41, tail, 1, () => { inked(g, mane, "M3 -4C-5 -6 -10 1 -10 11C-10 20 -14 24 -17 25.6Q-8 29 -3.6 22C-.6 16 -3 10 3.6 4.4Z"); line(g, maneDark, 0.9, "M-1 -1Q-6 4 -6.4 12Q-7 20 -10 24"); });
          for (const [x, y] of [[-17, -1.4], [18, -1.8]] as const) { limb(g, coatDark, 4.2, `M${x} -26Q${x + 1.4} -14 ${x} -4`); inked(g, hoof, `M${x - 2.6} ${y - 3}H${x + 2.4}L${x + 3.4} ${y + 1}H${x - 3.4}Z`, 0.7); }
          const breath = 0.4 * often(12);
          const body = `M-30 -40C-29 -50 -18 -51 -6 -${48 + breath}C2 -47 10 -51 17 -52C28 -50 29 -34 22 -26C14 -21 0 -20.6 -10 -22C-22 -21 -31 -27 -30 -40Z`;
          for (const x of [-24, 12]) { limb(g, coat, 4.6, `M${x} -27Q${x + 1} -14 ${x} -4`); inked(g, hoof, `M${x - 2.8} -3.4H${x + 2.8}L${x + 3.8} .6H${x - 3.8}Z`, 0.7); }
          inked(g, coat, body);
          inside(g, body, () => { fill(g, coatDark, "M-34 -26Q-10 -25 24 -31V-16H-34Z"); line(g, soft, 0.7, "M-17 -44Q-13 -36 -17 -28M13 -32Q9 -36 10 -42"); });
          fill(g, coat, "M-26.2 -28H-21.8V-20H-26.2ZM9.8 -28H14.2V-20H9.8Z");
          line(g, moon, 1, "M-28 -45C-24 -51 -14 -50 -6 -48.4C2 -47 8 -50 13 -51.4");

          // The neck comes towards us, with the mane over one side of it.
          const [x, y] = [27 + 0.5 * often(7), -62.6 + lowers];
          fill(g, coat, `M${x - 8} ${y + 4}C${x - 9} ${y + 14} 6 -46 6 -36C12 -26 20 -25 23 -27C31 -38 ${x + 10} ${y + 18} ${x + 7} ${y + 6}Z`);
          line(g, edge, 0.9, `M23 -27C31 -38 ${x + 10} ${y + 18} ${x + 7} ${y + 6}`);
          line(g, soft, 0.7, `M22 -29Q15 -28 10 -33`);
          const falls = 0.7 * shakes + 0.4 * often(10);
          inked(g, mane, `M${x - 5} ${y - 4}C${x - 15} ${y - 2} ${x - 16} ${y + 8} ${x - 19} ${y + 15}Q${x - 21} ${y + 22} ${x - 26 + falls} ${y + 26}Q${x - 19} ${y + 28} ${x - 15 + falls} ${y + 25}Q${x - 15} ${y + 30} ${x - 18 + falls} ${y + 34}Q${x - 8} ${y + 31} ${x - 7} ${y + 20}Z`);
          line(g, maneDark, 0.8, `M${x - 9} ${y + 1}Q${x - 14} ${y + 12} ${x - 19 + falls} ${y + 24}M${x - 8} ${y + 8}Q${x - 9} ${y + 20} ${x - 13 + falls} ${y + 28}`);

          at(g, x, y, 0.26 * shakes - 0.05 + 0.02 * often(9), 1, () => {
            face(g, { squints: 1 - sighs, open: blinks(t, 2.6) * blinks(t, 13.2) * (1 - 0.2 * sighs), ears: 0.85 * sighs + 0.06 * often(14), licks, sighs });
            // The horn, and what sits on it.
            const spike = "M-3.4 -2L0 -35L3.4 -2Q0 0 -3.4 -2Z";
            inked(g, horn, spike);
            line(g, soft, 0.7, "M-3 -5.4L2.6 -7.4M-2.5 -10L2.1 -12M-2 -14.4L1.7 -16");
            at(g, 0.1, -23.4, 0.16 - 0.14 * shakes, 1, () => {
              fruit(g, 5.6);
              at(g, 1.6, -7.2, 0.12 * often(10) - 0.5 * shakes, 1, () => inked(g, wash(inks.leaf, 0.96), "M0 0C1.4 -3 5 -4 8 -2C6 1 2.6 1.6 0 0Z", 0.7));
            });
            // The tip has come out at the top.
            inked(g, horn, "M-.9 -28L0 -35.4L.9 -28Z", 0.8);
            // A lock of the mane falls over the forehead.
            inked(g, mane, `M-3.4 -4.6C-5.6 -2 -5.4 3 -2.4 ${6.4}Q-2 3.4 -.4 2Q0 4.6 ${1.6 + falls * 0.4} 7.4Q4.4 1.6 2.6 -4.4Q0 -5.6 -3.4 -4.6Z`, 0.8);
            if (!light) line(g, moon, 1.1, "M8.8 1.4C10 6 8.4 12.6 6.8 17.4");
          });
        });
      },
    },
  };
};
