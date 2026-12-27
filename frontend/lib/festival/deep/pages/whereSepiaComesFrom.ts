import type { MakeOwnPage } from "../../costume";
import { flowing, tapered } from "../../flowing";
import { TAU, haze, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { seabed } from "./seabed";

/** Where the cuttlefish floats, and where on its own side it dips the pen. */
const [WRITER, WELL] = [{ x: 96, y: -52 }, [122, -46]] as const;
/** The sheet: its left edge, how long a line is, and how high the lines are. */
const [LEFT, LONG, LINES] = [28, 27, [-52, -44, -36, -28]] as const;
/** Seconds of every twenty: from when to when each line is written. The first two are on the new sheet, after the fright. */
const WRITES = [[16.6, 17.7], [17.9, 19], [2, 4.4], [7.2, 9.8]] as const;
const [FRIGHT, CLEARS, NEW_SHEET] = [10.9, 13.8, 15.1];
/** Where the nib is while it does not write. */
const NIB = waypoints([[0, ...WELL], [0.8, ...WELL], [2, LEFT, LINES[2]], [4.4, LEFT + LONG, LINES[2]], [5.4, ...WELL], [6.2, ...WELL], [7.2, LEFT, LINES[3]], [9.8, LEFT + LONG, LINES[3]], [10.8, 66, -40], [FRIGHT + 0.5, 84, -30], [NEW_SHEET + 0.7, 84, -30], [16.6, LEFT, LINES[0]], [17.7, LEFT + LONG, LINES[0]], [17.9, LEFT, LINES[1]], [19, LEFT + LONG, LINES[1]], [20, ...WELL]]);

/** Glossary: the cuttlefish writes with its own ink, for it has some with it all the time. Its name, in Greek, is sepia. */
export const whereSepiaComesFrom: MakeOwnPage = (look) => {
  const { light, wash, rim, soft, outlined, ball, within, sea, bed, pebbles, bubble, shine, burns, pale, near, behind, dark, paper, ...ink } = seabed(look);
  const [skin, skinDark, frill] = [wash([222, 154, 132], 0.9, 0.8), wash([164, 92, 80], 0.9, 0.6), wash([246, 210, 188], 0.94, 0.78)];
  // As it is fresh from the bottle. In the brown of old drawings it looks like dirt on the sheet.
  const sepia = light ? "#232a3d" : "#1c2233";
  const [wood, woodDark, metal] = [wash([206, 160, 104], 0.92, 0.76), wash([160, 114, 70], 0.92, 0.6), wash(ink.brass, 0.86, 0.74)];

  /** An arm from its root to its tip, thinner and thinner. */
  const arm = (g: Pen, places: readonly Place[], thick = 2.7) => outlined(g, skin, tapered(places, (k) => thick * (1 - k) ** 0.7 + 0.8), 0.8);
  /** The cuttlefish without the two arms it works with, 86 long, its nose to the left. `scared` turns it pale, and `waits` is how long it takes. */
  const cuttle = (g: Pen, t: number, { open, down, scared, waits }: { open: number; down: number; scared: number; waits: number }) => {
    const wave = (k: number, late: number) => 2.2 * Math.sin(k * 15 - (t / 60) * TAU * 40 + late);
    const hem = (side: 1 | -1) => {
      const [out, back]: [Place[], Place[]] = [[], []];
      for (let i = 0; i <= 18; i++) {
        const k = i / 18;
        const [x, y] = [-4 + 66 * k, side * (14.6 * Math.sin(Math.PI * (0.22 + 0.74 * k)) ** 0.8) - 1];
        out.push([x + 2.4 * k, y + side * (5.4 * Math.sin(Math.PI * (0.1 + 0.8 * k)) + wave(k, side))]);
        back.push([x, y - side * 2]);
      }
      return `${flowing(out)}${flowing(back.reverse()).replace("M", "L")}Z`;
    };
    for (const side of [-1, 1] as const) outlined(g, frill, hem(side), 0.8);
    const mantle = "M-8 -13C8 -20 38 -19 56 -7Q63 -1 56 4.6C40 14.6 12 17 -8 13Z";
    outlined(g, scared > 0.5 ? frill : skin, mantle);
    within(g, mantle, () => {
      if (scared > 0 && scared < 1) { g.globalAlpha = scared < 0.5 ? scared * 2 : 1 - (scared - 0.5) * 2; fill(g, scared < 0.5 ? frill : skin, mantle); g.globalAlpha = 1; }
      g.globalAlpha = 1 - 0.8 * scared;
      for (let i = 0; i < 7; i++) line(g, skinDark, 2.1 - 0.12 * i, flowing([[1 + i * 8, -20], [4.6 + i * 7.6, -11 + (i % 2)], [0.6 + i * 7.8, -4], [3 + i * 7.4, 1 - (i % 2) * 2]]));
      g.globalAlpha = 1;
    });
    line(g, rim, 0.9, mantle);
    // Its bottle of ink, on a strap.
    within(g, mantle, () => line(g, wood, 2.6, "M27 -22Q29.4 -4 26 20"));
    at(g, WELL[0] - WRITER.x, WELL[1] - WRITER.y, 0, 1, () => {
      const bottle = "M-1.9 -.4V2.4Q-6 3.4 -6 7V12.6Q-6 14.2 -4.4 14.2H4.4Q6 14.2 6 12.6V7Q6 3.4 1.9 2.4V-.4Z";
      outlined(g, light ? "#eef6fa" : wash(ink.water, 1, 0.42), bottle, 0.8);
      within(g, bottle, () => fill(g, sepia, "M-7 6H7V15H-7Z"));
      line(g, rim, 0.8, bottle);
      outlined(g, metal, "M-2.9 -1.8H2.9V.4H-2.9Z", 0.7);
    });
    // The arms that have nothing to do.
    for (const [x, y, late] of [[-27, 6, 0], [-23, 9, 1.2], [-18, 11, 2.2]] as const) {
      const curls = 1.4 * Math.sin((t / 60) * TAU * 9 + late);
      arm(g, [[x + 4, y - 4], [x - 2, y + 4], [x - 1 + curls, y + 11], [x + 4 + curls, y + 13], [x + 5, y + 9]], 2.5);
    }
    outlined(g, scared > 0.5 ? frill : skin, "M-4 -13.6C-14 -17.4 -25 -14 -28.4 -6C-30.4 0 -28 7.6 -20 11C-14 13.4 -8 13.8 -4 13.4C-7 5 -7 -5 -4 -13.6Z", 0.9);
    line(g, rim, 0.8, "M-22.6 7.4q2.2 1.6 4.4 .6");
    // An eye like a small letter W, for that is what it has.
    ball(g, frill, -16, -4, 6.4, 6.4, 0, 0.8);
    ball(g, "#ffffff", -16, -3.8, 5, 5 * Math.max(0.12, open), 0, 0.7);
    if (open > 0.2) at(g, -16.8, -3.6 + 1.2 * down, 0, 1 + 0.2 * scared, () => {
      g.scale(1, open);
      line(g, dark, 1.9, "M-3 -1Q-2.4 1.6 -1.1 .4Q0 -1.2 1.1 .4Q2.4 1.6 3 -1");
    });
    if (waits > 0.05) within(g, "M-22.4 -4a6.4 6.4 0 1 0 12.8 0a6.4 6.4 0 1 0 -12.8 0Z", () => {
      const low = -10.4 + 6.6 * waits;
      fill(g, skin, `M-24 -12H-8V${low}H-24Z`);
      line(g, rim, 0.8, `M-24 ${low}H-8`);
    });
    line(g, rim, 1.1, `M-21.4 ${-11.4 - 1.6 * scared}Q-16.4 ${-13.6 - 1.6 * scared} -11 ${-11.6 - scared}`);
  };
  const quill = (g: Pen, [x, y]: Place, turn: number) => at(g, x, y, turn, 1, () => {
    outlined(g, light ? "#ffffff" : wash([232, 238, 246], 1, 0.86), "M1.4 -5C-2.6 -10 -2 -20 5.4 -27C9.4 -20 8.4 -10 3 -5Z", 0.8);
    line(g, rim, 0.8, "M0 0L2.2 -5Q2.4 -16 5 -24.6");
    line(g, soft, 0.6, "M3 -9L6.6 -11.4M3 -13L7.4 -16M2.6 -10L-.4 -13M3 -15L.6 -18");
    line(g, sepia, 1.4, "M0 0L1 -2.4");
  });
  const wavy = (y: number, until: number) => `M${Array.from({ length: Math.max(2, Math.round(until * 60) + 1) }, (_, i) => `${(LEFT + (i / 60) * LONG).toFixed(2)} ${(y + (1 + 0.6 * Math.sin(i * 0.23 + y)) * Math.sin(i * 0.72)).toFixed(2)}`).join("L")}`;
  /** One sheet of paper; `lines` is how much of each line is on it, and `blot` how much of it the fright has cost. */
  const sheet = (g: Pen, dx: number, dy: number, turn: number, lines: readonly number[], blot: number) => at(g, 41 + dx, -40 + dy, turn, 1, () => {
    g.translate(-41, 40);
    outlined(g, paper, "M22 -61L60 -61Q59.4 -40 60.6 -20L22.4 -19Q21.4 -40 22 -61Z", 0.8);
    lines.forEach((much, i) => { if (much > 0.02) line(g, sepia, 1.1, wavy(LINES[i], much)); });
    if (blot > 0.02) within(g, "M22 -61L60 -61Q59.4 -40 60.6 -20L22.4 -19Q21.4 -40 22 -61Z", () => {
      at(g, 44, -42, 0, blot, () => {
        fill(g, sepia, flowing(Array.from({ length: 23 }, (_, i): Place => { const a = (i / 22) * TAU; const far = i % 2 ? 5.6 : [10.4, 8, 11.6, 7.6, 9.8, 11.8, 8.4, 10.6, 7.4, 11, 9][(i / 2) % 11]; return [far * Math.cos(a), far * Math.sin(a) * 0.9]; })));
        for (const [x, y, r] of [[-15, -6, 1.9], [-17, 4, 1.2], [10.6, -13, 1.8], [-6, -14.6, 1.2], [-9, 13, 1.7], [9.6, 14, 1.2]] as const) oval(g, sepia, x, y, r, r);
      });
    });
  });

  return {
    hasNoSky: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          sea(g, [[-176, 22], [-88, 26], [168, 30]]);
          // The legs of a pier, with what grows on them.
          for (const [x, wide, colour] of [[-214, 9, pale], [-170, 10, near], [-116, 9, pale], [-66, 11, near], [206, 10, near]] as const) {
            fill(g, colour, `M${x} 0L${x + 1.4} -124H${x + wide - 1}L${x + wide} 0Z`);
            for (const [y, r] of [[-12, 3], [-20, 2.4], [-31, 2.8], [-44, 2]] as const) oval(g, colour, x + (y % 4 ? wide : 0), y, r);
          }
          line(g, pale, 3, "M-212 -84L-166 -40M-166 -84L-212 -40M-112 -84L-62 -40M-62 -84L-112 -40");
        });
        bed(g, 21);
        pebbles(g, 150, 0.6, 50, 6);
        shine(g, 4, -25, 56);
        // The easel at which it writes, and the box with the lamp.
        outlined(g, woodDark, "M39 -66H43L46.6 -2.4H42.4Z");
        for (const side of [-1, 1] as const) outlined(g, wood, `M${41 + side * 1.4} -76L${41 + side * 5.4} -75.4L${41 + side * 29} .6H${41 + side * 24}Z`);
        outlined(g, woodDark, "M17.6 -66H64.4V-16H17.6Z");
        outlined(g, wood, "M13 -18.4H69V-14H13Z");
        ball(g, metal, 41, -71, 1.8, 1.8, 0, 0.7);
        outlined(g, woodDark, "M-10.6 .6V-13.6H13V.6Z");
        for (const y of [-13.6, -8.6, -3.6]) outlined(g, wood, `M-11.6 ${y}H14V${y + 3.8}H-11.6Z`, 0.7);
        outlined(g, metal, "M-1.6 -13.8V-16.4H9.6V-13.8ZM-.6 -28H8.6L6.8 -31H1.2Z", 0.8);
        outlined(g, burns ? "#ffe2a0" : light ? "#fdfcf4" : wash(ink.water, 1, 0.3), "M-.4 -16.4Q-2.4 -22 -.4 -28H8.4Q10.4 -22 8.4 -16.4Z", 0.8);
        if (burns) oval(g, "#fff8e2", 4, -20.6, 1.8, 3);
        line(g, rim, 0.9, "M1 -30.8Q4 -37 7 -30.8");
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % 20;
        // The boat up there belongs to somebody who writes nothing.
        behind(g, () => at(g, 60, -118, 0.05 * often(6), 1, () => { fill(g, near, "M-52 -14Q-46 10 -16 13H26Q46 10 58 -14Z"); fill(g, near, "M-8 12H24V17H-4Z"); }));

        const scared = momentOf(s, [FRIGHT], 0.9, 0.2);
        const waits = momentOf(s, [12.2], 3, 0.4);
        const cloud = smooth((s - FRIGHT - 0.05) / 0.7) * (1 - smooth((s - CLEARS) / 1.6));
        const done = WRITES.map(([from, to], i) => (i < 2 && s < NEW_SHEET ? 1 : smooth(s < from ? 0 : (s - from) / (to - from)) * (s < NEW_SHEET + 1 || i < 2 ? 1 : 0)));
        // The spoilt sheet goes off with the water, and there is the next one.
        const leaves = smooth((s - NEW_SHEET + 0.6) / 1.3);
        const blot = smooth((s - FRIGHT - 0.1) / 0.5);
        if (s > NEW_SHEET - 0.6) {
          const comes = smooth((s - NEW_SHEET) / 0.8);
          g.globalAlpha = comes;
          sheet(g, 0, -8 * (1 - comes), 0, [done[0], done[1], 0, 0], 0);
          g.globalAlpha = 1;
        }
        if (leaves < 1) {
          g.globalAlpha = 1 - leaves ** 2;
          sheet(g, -64 * leaves ** 1.4, -20 * leaves, -0.5 * leaves, [1, 1, done[2], done[3]], blot);
          g.globalAlpha = 1;
        }

        const nib = NIB(s);
        const writes = Math.max(...WRITES.map(([from, to]) => smooth((s - from) / 0.3) * (1 - smooth((s - to + 0.3) / 0.3))));
        const [px, py] = [nib[0] + 0.6 * writes * Math.sin(s * 34), nib[1] + 1.2 * writes * Math.sin(s * 34)];
        const back = 7 * smooth((s - FRIGHT) / 0.2) * (1 - smooth((s - 14.6) / 1.2));
        const [wx, wy] = [WRITER.x + back + 0.8 * often(6), WRITER.y + 1.5 * often(9) - 0.3 * back];
        // One arm holds the sheet, or both of them are folded.
        const folds = smooth((s - 11.7) / 0.6) * (1 - smooth((s - 15) / 0.6));
        const holds = mix([61, -26], [wx - 11, wy + 25], folds);
        arm(g, [[wx - 14, wy + 8], [(wx - 14 + holds[0]) / 2 - 2 * (1 - folds) - 10 * folds, (wy + holds[1]) / 2 + 15 - 4 * folds], holds], 2.7);
        at(g, wx, wy, 0, 1, () => cuttle(g, t, { open: Math.min(blinks(t, 5.8), 1) * (1 + 0.16 * scared), down: 0.3 + 0.7 * writes, scared, waits }));
        const dips = Math.max(0, 1 - Math.hypot(nib[0] - WELL[0], nib[1] - WELL[1]) / 30);
        const free = mix([px + 2.4 + 2.6 * dips, py - 8 - 4 * dips], [wx - 24, wy + 23], folds);
        const root: Place = [wx - 19, wy + 6];
        const bow = 8 + 10 * dips;
        quill(g, folds > 0.02 ? [free[0] - 2.4, free[1] + 8] : [px, py], 0.36 + 0.5 * folds);
        arm(g, [root, [(root[0] + free[0]) / 2, Math.max(root[1], free[1]) + bow], [free[0] - (free[0] - root[0]) * 0.12, free[1] + 3], free], 2.7);
        // It grows out of the face, and there it has no line.
        oval(g, scared > 0.5 ? frill : skin, root[0] - 0.4, root[1] - 0.6, 3.1);

        // The bubble that did it. It was its own.
        const rises = s - 8.6;
        if (rises > 0 && rises < 7) bubble(g, wx - 34 - 2 * Math.sin(rises * 2), wy + 16 - 11.4 * rises, 3.4, smooth(rises / 0.3) * (1 - smooth((rises - 6) / 1)));
        if (cloud > 0) for (const [i, [dx, dy, r]] of ([[-30, 12, 14], [-46, 2, 17], [-60, -10, 13], [-42, -14, 13], [-54, 16, 12], [-70, 4, 10]] as const).entries()) {
          const grown = smooth((s - FRIGHT - 0.03 * i) / 1.1);
          haze(g, wx - 14 + (dx + 14) * grown - 1.4 * (s - FRIGHT), wy + dy * grown + 2 * Math.sin(s * 1.3 + i), r * (0.3 + 0.7 * grown), r * (0.26 + 0.6 * grown), 0, light ? "rgb(96,112,146)" : "rgb(120,138,176)", 0.42 * cloud);
          haze(g, wx - 14 + (dx + 14) * grown - 1.4 * (s - FRIGHT), wy + dy * grown + 2 * Math.sin(s * 1.3 + i), r * (0.2 + 0.52 * grown), r * (0.18 + 0.46 * grown), 0, "rgb(24,30,48)", 0.6 * cloud);
        }
      },
    },
  };
};
