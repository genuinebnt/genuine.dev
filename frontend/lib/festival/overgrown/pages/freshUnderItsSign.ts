import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import type { Place } from "../../people";
import { momentOf } from "../../small";
import { FLOOR, grownOver } from "./grownOver";

/** Three times a minute every aisle gets something new, one after the other. */
const ROUND = 20;
/** In a round: when an apple comes off, when the ripe puffball goes off, and when one of the lanterns is tried. */
const [APPLE, PUFF, TRIED] = [5.1, 11.3, 16.6] as const;
/** How far the trolley rolls when an apple has dropped into it. */
const ROLLS = 9;
/** The middle of each aisle: the fruit, the mushrooms and the lamps. */
const [FRUIT, FUNGI, LAMPS] = [60, 121, 182] as const;
/** The beam the signs hang from, and the upper edge of the signs. */
const [BEAM, SIGN] = [-95, -86] as const;
/** The boards of the shelf, from the top one down. */
const BOARDS = [-48, -28, -8] as const;
/** The apples on the tree, counted from the middle of its crown. The first one is the one that falls. */
const APPLES: readonly Place[] = [[-11, 3.6], [-7.6, -8], [4, -9.6], [0.4, 1.6], [11.4, 4.4]];
const CROWN: Place = [FRUIT, -48];
/** Where the lanterns hang, how large each of them is, and the one with the loose contact. */
const LANTERNS = [[-15, -36, 0.9], [-6.6, -45, 1.05], [4, -36.6, 0.94], [9, -49, 1], [16, -38, 1.04]] as const;
const LOOSE = 3;
/** By day one of them is always on trial, as in a shop: from this second of a round on this one, until the next one has its turn. */
const TRIALS = [[3.6, 0], [8.8, 4], [13.2, 1], [TRIED + 0.9, LOOSE]] as const;
/** How brightly lantern `i` burns by day. It flickers twice before it stays lit. */
const onTrial = (i: number, u: number) => {
  const turn = TRIALS.findIndex(([, which]) => which === i);
  if (turn < 0) return 0;
  const from = TRIALS[turn][0];
  const lasts = (TRIALS[(turn + 1) % TRIALS.length][0] - from + ROUND) % ROUND;
  const since = (u - from + ROUND) % ROUND;
  return Math.max(momentOf(u, [from - 0.9, from - 0.5], 0.14, 0.06), smooth(since / 0.08) * (1 - smooth((since - lasts) / 0.08)));
};

/** Topics: the signs over the aisles of the supermarket are still right. Under the apple hang apples, under the mushroom stand mushrooms, and under the lamp grow lanterns. */
export const freshUnderItsSign: MakeOwnPage = (look) => {
  const { ink, light, tone, wash, rim, white, plate, rod, leaf, greens, shade, meadow, grass, trail, fern, shed, burns, often, near, pale, behind, farTree } = grownOver(look);
  const [steel, steelLight, wood, woodDark] = [wash(ink.steel, 0.92, 0.7), wash([228, 232, 228], 0.97, 0.7), wash([198, 158, 112], 0.95, 0.7), wash([160, 120, 84], 0.95, 0.62)];
  const [red, redDark, shine] = [wash([218, 74, 62], 0.97, 0.88), wash([170, 48, 48], 0.95, 0.76), `rgba(255,255,255,${light ? 0.6 : 0.34})`];
  const [brown, flesh, fleshDark, gold] = [wash([190, 120, 78], 0.96, 0.78), wash([250, 240, 220], 0.98, 0.84), wash([222, 204, 176], 0.96, 0.7), wash([244, 182, 72], 0.97, 0.84)];
  const [orange, orangeDark] = [wash([242, 136, 58], 0.98, 0.9), wash([206, 98, 42], 0.96, 0.78)];
  const grains = light ? "#e6b65e" : "#f6dfa8";
  const tints = greens(0.95);
  /** The signs: what colour each one has, and what is on it. */
  const signs = [
    { x: FRUIT, colour: wash([200, 84, 70], 0.96, 0.78), picture: "M0 -4.6C-2.6 -6.8 -7 -5.2 -6.6 -.4C-6.4 3.4 -3.4 7 0 5.6C3.4 7 6.4 3.4 6.6 -.4C7 -5.2 2.6 -6.8 0 -4.6ZM.4 -5.6C.4 -7.6 2 -9 4.4 -9C4.2 -6.8 2.6 -5.6 .4 -5.6Z" },
    { x: FUNGI, colour: wash([184, 134, 74], 0.96, 0.74), picture: "M-8 .4C-8 -9.6 8 -9.6 8 .4C8 1.6 6.4 1.8 5 1.8H-5C-6.4 1.8 -8 1.6 -8 .4ZM-2.6 2.8H2.6C2.4 5 3.4 6.2 3 7.2H-3C-3.4 6.2 -2.4 5 -2.6 2.8Z" },
    { x: LAMPS, colour: wash([84, 128, 168], 0.96, 0.76), picture: "M0 -8.6C-4.4 -8.6 -6.4 -5.4 -6.2 -2.6C-6 .4 -3.4 1.4 -3 3.6H3C3.4 1.4 6 .4 6.2 -2.6C6.4 -5.4 4.4 -8.6 0 -8.6ZM-2.8 4.6H2.8V6H-2.8ZM-1.8 7H1.8V8H-1.8Z" },
  ];
  const sign = (g: Pen, { x, colour, picture }: (typeof signs)[number], swings: number) => at(g, x, BEAM + 5, swings, 1, () => {
    line(g, rim, 1, `M-11 0V${SIGN - BEAM - 5}M11 0V${SIGN - BEAM - 5}`);
    const y = SIGN - BEAM - 5;
    plate(g, colour, `M-16 ${y + 2}Q-16 ${y} -14 ${y}H14Q16 ${y} 16 ${y + 2}V${y + 17}Q16 ${y + 19} 14 ${y + 19}H-14Q-16 ${y + 19} -16 ${y + 17}Z`, 0.9);
    at(g, 0, y + 9.9, 0, 0.94, () => fill(g, white, picture));
  });

  const apple = (g: Pen, x: number, y: number, r = 3.6) => {
    oval(g, rim, x, y, r + 0.5);
    oval(g, red, x, y, r);
    oval(g, shine, x - r * 0.34, y - r * 0.36, r * 0.26, r * 0.36);
    line(g, woodDark, 0.8, `M${x} ${y - r + 0.4}q.2 -1.4 1.2 -2`);
  };
  /** The tree that has come up in the trolley. Its foot is hidden by what lies there. `grows` is how large its youngest apple is. */
  const appleTree = (g: Pen, grows: number) => {
    const [x, y] = CROWN;
    rod(g, woodDark, 3.4, `M${x + 0.4} -20Q${x + 1.6} -28 ${x} ${y}`);
    const heads = [[-10, 3, 9], [10, 3.4, 8.6], [-6.6, -7, 9], [7, -6.4, 9], [0, 1, 11]] as const;
    for (const [dx, dy, r] of heads) oval(g, rim, x + dx, y + dy, r + 0.8);
    for (const [dx, dy, r] of heads) oval(g, tints[1], x + dx, y + dy, r);
    // Light comes from above, so the leaves on top are the fresh ones.
    for (let i = 0; i < 34; i++) {
      const [turn, r] = [i * 2.4, 2.6 * Math.sqrt(i)];
      const [dx, dy] = [r * 1.06 * Math.cos(turn), r * 0.8 * Math.sin(turn) - 1.4];
      leaf(g, x + dx, y + dy, 5.4, 2.4, 0.5 + 0.9 * Math.sin(i * 5), tints[dy < -3 ? 3 : dy > 4 ? 0 : 2]);
    }
    for (const [i, [dx, dy]] of APPLES.entries()) if (i || grows > 0.05) apple(g, x + dx, y + dy, 3.6 * (i ? 1 : grows));
  };
  /** The trolley: what is in it is drawn by `holds`, before its wires are. It has rolled so far. */
  const trolley = (g: Pen, rolls: number, holds: () => void) => {
    const basket = "M-21 -29H22L17 -13H-15Z";
    fill(g, tone(light ? 0.2 : 0.16, ink.steel), basket);
    g.save();
    g.clip(new Path2D("M-24 -80H26V-29L17 -13H-15L-21 -29H-24Z"));
    holds();
    g.restore();
    line(g, steel, 0.8, "M-19.4 -24H20.4M-17.6 -18.6H18.8M-14 -29L-9.6 -13M-7 -29L-4 -13M.6 -29V-13M8 -29L6.6 -13M15 -29L12 -13");
    line(g, rim, 2.6, `${basket}M-15 -13L-17 -7.4H16`);
    line(g, steelLight, 1.4, `${basket}M-15 -13L-17 -7.4H16`);
    // The bar one pushes it by.
    line(g, rim, 2.6, "M-21 -29L-25 -35");
    line(g, steelLight, 1.4, "M-21 -29L-25 -35");
    rod(g, redDark, 2.2, "M-27.4 -35.6H-22.4");
    for (const x of [-14, 13]) {
      oval(g, rim, x, -3.6, 3.2);
      oval(g, steel, x, -3.6, 2.4);
      at(g, x, -3.6, rolls / 3.2, 1, () => line(g, white, 0.8, "M-1.8 0H1.8M0 -1.8V1.8"));
    }
  };

  const boletus = (g: Pen, x: number, y: number, size: number) => at(g, x, y, 0, size, () => {
    plate(g, flesh, "M-2.6 -8C-2.6 -5 -4.6 -2.4 -3.8 0H3.8C4.6 -2.4 2.6 -5 2.6 -8Z", 0.7);
    plate(g, brown, "M-7.6 -7C-8 -13.4 8 -13.4 7.6 -7C7 -5.4 -7 -5.4 -7.6 -7Z", 0.8);
    fill(g, shine, "M-5.4 -8.6C-5 -10.8 -2.4 -11.4 -.6 -11.2C-2.6 -10.6 -4 -9.8 -4.4 -8.4Z");
  });
  const chanterelle = (g: Pen, x: number, y: number, size: number) => at(g, x, y, 0, size, () => {
    plate(g, gold, "M-6.4 -9.4Q-4 -11 -2 -9.8T2.4 -10T6.4 -9.2C5 -5.6 2.4 -4.4 2 0H-2C-2.4 -4.4 -5 -5.6 -6.4 -9.4Z", 0.8);
    line(g, brown, 0.6, "M-3.4 -7.4Q-1.4 -4 -1 -1.6M0 -8V-1.6M3.4 -7.2Q1.4 -4 1 -1.6");
  });
  /** A puffball. `full` is how large it is, up to 1, when it is ripe. */
  const puffball = (g: Pen, x: number, y: number, full: number) => {
    if (full < 0.06) return;
    at(g, x, y, 0, full, () => {
      plate(g, flesh, "M-3 0C-8.4 -3.4 -6.4 -11.4 0 -11.4S8.4 -3.4 3 0Z", 0.8 / full);
      for (const [dx, dy] of [[-2.6, -8], [1, -9], [3.4, -6], [-.6, -5.6], [-4, -4.6]] as const) oval(g, fleshDark, dx, dy, 0.7);
    });
  };
  /** The shelf: two posts, three boards, and a rail along each for the prices. */
  const shelf = (g: Pen) => {
    shade(g, FUNGI, 26);
    for (const x of [-21, 21]) rod(g, steel, 2, `M${FUNGI + x} ${FLOOR + 0.6}V-60`);
    for (const y of BOARDS) {
      plate(g, steelLight, `M${FUNGI - 24} ${y}H${FUNGI + 24}V${y + 4.4}H${FUNGI - 24}Z`, 0.8);
      for (const x of [-15, 0, 15]) fill(g, wash([252, 210, 90], 0.98, 0.8), `M${FUNGI + x - 3.4} ${y + 1}h6.8v2.5h-6.8Z`);
    }
  };

  /** A lantern as this plant has them, hanging from x, y. `on` is how brightly it burns. */
  const lantern = (g: Pen, x: number, y: number, size: number, turn: number, on: number) => at(g, x, y, turn, size, () => {
    const paper = "M0 0C-1.6 .8 -6 2 -5.6 6.6C-5.2 10 -1.6 10.8 0 14C1.6 10.8 5.2 10 5.6 6.6C6 2 1.6 .8 0 0Z";
    plate(g, orange, paper, 0.8);
    if (on > 0.02) {
      g.globalAlpha = on;
      fill(g, light ? (burns ? "#ffcf74" : "#ffe998") : "#ffd98e", paper);
      g.globalAlpha = 1;
    }
    line(g, orangeDark, 0.7, "M0 .6C-2.6 3.6 -2.6 8 0 13M0 .6C2.6 3.6 2.6 8 0 13M0 .6V12.6");
    fill(g, tints[1], "M-2 .8Q0 -1.6 2 .8Q0 2 -2 .8Z");
    // By day one could miss that it is on, so it gets a few short rays.
    if (!burns && on > 0.5) line(g, wash([240, 176, 52], 1), 1.1, "M-7.6 5.6L-10 4.8M-6.6 10.4L-8.6 12M7.6 5.6L10 4.8M6.6 10.4L8.6 12M0 16.4V18.8");
  });
  const lampPlant = (g: Pen) => {
    const [x, y] = [LAMPS, -18];
    for (const [to, up, bend] of [[-17, -37, -13], [-7, -52, -8], [10, -56, 3], [18, -43, 12]] as const) {
      line(g, tints[0], 1.5, `M${x + to * 0.16} ${y + 1}Q${x + bend * 0.7} ${y + (up - y) * 0.7} ${x + to} ${up}`);
    }
    for (const [dx, dy, turn, long] of [[-6, -30, -2.7, 9], [-3, -38, -0.3, 8.4], [5, -34, -0.2, 9], [9, -43, -2.8, 8], [-12, -39, -2.5, 8], [12, -28, -0.4, 9], [-8, -51, -2.2, 7], [10, -56, -1.2, 7], [17, -43, -0.7, 7], [0, -26, -2.9, 8], [2, -48, -1.9, 7]] as const) {
      leaf(g, x + dx, dy, long, long * 0.42, turn, tints[dx % 2 ? 1 : 2], 0.4);
    }
  };
  const crate = (g: Pen) => {
    shade(g, LAMPS, 21);
    plate(g, wash([96, 72, 58], 0.96, 0.6), `M${LAMPS - 17} -18Q${LAMPS} -21 ${LAMPS + 17} -18V-14H${LAMPS - 17}Z`, 0.6);
    for (const y of [-17.4, -10.4]) plate(g, wood, `M${LAMPS - 19} ${y}h38v5.8h-38Z`, 0.8);
    for (const x of [-17.6, 13.6]) plate(g, woodDark, `M${LAMPS + x} -18.6h4v${18.6 + FLOOR + 1}h-4Z`, 0.7);
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // The other aisles: long shelves, and between them it has become a small wood.
          for (const [x, high] of [[-300, 66], [-206, 74], [-112, 64], [-20, 72], [210, 60]] as const) farTree(g, x, -4, high, pale, 3);
          for (const x of [-284, -190, -96, -2]) {
            fill(g, near, [-52, -36, -20, -6].map((y) => `M${x} ${y}h62v2.4h-62Z`).join("") + `M${x} -58h2v54h-2ZM${x + 60} -58h2v54h-2Z`);
            fill(g, pale, [[6, -36], [20, -36], [40, -36], [10, -20], [34, -20], [48, -20], [4, -6], [28, -6]].map(([dx, y]) => `M${x + dx} ${y}v-9h8v9Z`).join(""));
          }
        });
        meadow(g, 71, 20);
        // What is left of the roof: one beam on two posts.
        for (const x of [24, 216]) {
          shade(g, x, 7);
          rod(g, steel, 3, `M${x} ${FLOOR + 0.6}V${BEAM + 2}`);
        }
        line(g, steel, 0.9, Array.from({ length: 16 }, (_, i) => `M${24 + 12 * i} ${BEAM + 5}L${30 + 12 * i} ${BEAM}L${36 + 12 * i} ${BEAM + 5}`).join(""));
        rod(g, steel, 1.6, `M20 ${BEAM}H220M20 ${BEAM + 5}H220`, 1);
        shelf(g);
        for (const [x, size] of [[-13, 0.92], [1, 1.12], [14, 0.86]] as const) boletus(g, FUNGI + x, BOARDS[0], size);
        for (const [x, size] of [[-14, 0.86], [-2, 1.06], [12, 0.94]] as const) chanterelle(g, FUNGI + x, BOARDS[2], size);
        for (const [x, full] of [[-13, 0.8], [15, 0.68]] as const) puffball(g, FUNGI + x, BOARDS[1], full);
        lampPlant(g);
        crate(g);
        grass(g, [[26, 11], [33, 8], [92, 9], [148, 10], [208, 12], [214, 8], [-40, 9], [-84, 11]], 33);
        fern(g, 222, FLOOR + 1, 13, 0.9);
      },
      moves: (g, t) => {
        const u = t % ROUND;
        behind(g, () => {
          // The signs over the other aisles, too far off to be read.
          for (const [i, x] of [-253, -159, -65].entries()) at(g, x, -92, 0.07 * often(t, 9, i * 1.7), 1, () => fill(g, near, "M-9 0h1v9h-1ZM8 0h1v9h-1ZM-14 8h28v14h-28Z"));
        });
        for (const [i, one] of signs.entries()) sign(g, one, 0.022 * often(t, 11, i * 1.9) + 0.05 * momentOf(u, [[APPLE, PUFF, TRIED][i] + 0.5], 0.3, 0.2) * often(t, 48));

        // An apple comes off, straight into the trolley, and the trolley rolls a hand's breadth and back. Where it hung another one grows.
        const falls = u - APPLE;
        const lands = 0.42;
        const since = falls - lands;
        const rolls = ROLLS * (smooth(since / 0.8) - smooth((since - 1.5) / 1.7));
        const sways = since > 0 ? 0.07 * Math.exp(-since * 0.9) * Math.sin(since * 7) : 0;
        const grows = falls < 0 ? 1 : smooth((falls - 4) / 5);
        const drops = falls < 0 ? 0 : 21 * Math.min(1, falls / lands) ** 2 - 3.4 * Math.max(0, Math.sin(Math.min(1, Math.max(0, since / 0.36)) * Math.PI));
        shade(g, FRUIT + rolls, 23);
        at(g, FRUIT + rolls, -20, -sways, 1, () => {
          g.translate(-FRUIT, 20);
          appleTree(g, grows);
        });
        at(g, FRUIT + rolls, FLOOR + 3.6, 0, 1, () => trolley(g, rolls, () => {
          // What it has gathered.
          if (falls > 0 && falls < 7) {
            g.globalAlpha = 1 - smooth((falls - 6) / 1);
            apple(g, APPLES[0][0], CROWN[1] + APPLES[0][1] - FLOOR - 3.6 + drops);
            g.globalAlpha = 1;
          }
          for (const [dx, dy] of [[-13, -20], [-5.4, -21], [3, -20.4], [11, -21], [16.4, -23], [-9, -15.6], [-1, -15.6], [7, -15.6], [13, -16]]) apple(g, dx, dy);
        }));

        // The ripe puffball trembles, and then all that is in it comes out at its top: a breath of pale dust, and a few grains that rise. Soon there is another one in its place.
        const goes = u - PUFF;
        const trembles = smooth((goes + 1.4) / 0.6) * (goes < 0 ? 1 : 0);
        const ripe = goes < 0 ? 1.08 + 0.1 * trembles : 1.18 - 0.83 * smooth(goes / 1.1) - 0.35 * smooth((goes - 2.2) / 0.5) + 1.08 * smooth((goes - 3) / 4);
        puffball(g, FUNGI + 1 + 0.5 * trembles * often(t, 540), BOARDS[1], ripe);
        if (goes > 0 && goes < 3.6) {
          const k = goes / 3.6;
          const out = 1 - (1 - k) ** 4;
          const [x, y] = [FUNGI + 1, BOARDS[1] - 10];
          const dust = new Path2D();
          for (const [dx, dy, r] of [[0, -5, 5.4], [-6.4, -3, 4], [6.6, -4, 4.4], [-3, -10, 4], [4, -11, 3.6]]) {
            const wide = r * (0.3 + 0.7 * out + 0.3 * k);
            dust.moveTo(x + dx * out + wide, y + dy * out - 3 * k);
            dust.arc(x + dx * out, y + dy * out - 3 * k, wide, 0, TAU);
          }
          g.globalAlpha = (light ? 0.75 : 0.42) * Math.min(1, k * 12) * (1 - smooth((k - 0.2) / 0.6));
          g.fillStyle = light ? "#faebca" : "#f0e8d6";
          g.fill(dust);
          for (let i = 0; i < 12; i++) {
            const rises = Math.max(0, Math.min(1, (goes - 0.1 * i) / 2.4));
            const far = 1 - (1 - rises) ** 2.4;
            g.globalAlpha = Math.min(1, rises * 10) * (1 - smooth((rises - 0.45) / 0.55));
            oval(g, grains, x + (2.4 + 13 * far) * Math.sin(i * 2.4) + 0.8 * often(t, 24, i), y - (9 + 5 * (i % 5)) * far, 0.5 + 0.16 * (i % 3));
          }
          g.globalAlpha = 1;
        }

        // The lanterns. By night one of them has a loose contact, as there is one in every shop; by day they are tried, one after the other.
        const flickers = momentOf(u, [TRIED, TRIED + 0.4], 0.14, 0.06);
        const off = Math.max(flickers, momentOf(u, [TRIED + 0.9], 1.2, 0.08));
        if (burns) shed(g, LAMPS, -38, 42, 0.34 - 0.05 * off);
        for (const [i, [dx, y, size]] of LANTERNS.entries()) {
          const isLoose = i === LOOSE;
          const byNight = isLoose ? 1 - off : 0.92 + 0.08 * often(t, 14 + i, i);
          lantern(g, LAMPS + dx, y, size, 0.08 * often(t, 8 + i, i * 2) + (isLoose ? 0.14 * off * often(t, 120) : 0), burns ? byNight : onTrial(i, u));
        }
        for (const [x, long, seed] of [[31, 26, 5], [89, 13, 9], [150, 16, 4], [208, 30, 7]] as const) trail(g, x + 0.5 * often(t, 9, seed), BEAM + 1, long, 4.4, ((n) => () => ((n = (n * 16807) % 2147483647) - 1) / 2147483646)(seed * 131), 0.9);
      },
    },
  };
};
