import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { quietRoom } from "./quietRoom";
import { volumes } from "./volumes";

/** The fold of the book, how wide one half of it is and how thick; and how its far edge lies to its near one. */
const [FOLD, HALF, THICK, DEPTH] = [128, 44, 7, [5, -11] as Place];
/** Second by second of every twenty: her two paws, the one at our left and the one at our right. */
const left = waypoints([[3.4, 117, -31], [4.4, 118, -34], [5, 118, -34], [5.5, 137, -24], [5.9, 121, -36], [6.3, 100, -23], [6.8, 137, -24], [7.2, 121, -36], [7.6, 100, -23], [8.1, 100, -22], [9.3, 112, -22], [10, 118, -34], [12.6, 118, -34], [13.7, 119, -28], [15.6, 119, -28], [16, 94, -24], [16.5, 114, -42], [17.2, 118, -34], [17.8, 117, -31]]);
const right = waypoints([[3.4, 134, -44], [4, 154, -46], [5.2, 154, -46], [5.8, 160, -36], [9.2, 160, -36], [9.9, 171, -29], [10.3, 171, -29], [11.2, 158, -40], [12, 119, -9], [12.4, 119, -9], [12.8, 160, -18], [13.2, 142, -42], [13.9, 138, -28], [16.6, 138, -28], [16.8, 119, -9], [17.1, 119, -9], [17.7, 140, -22]]);
/** How far she leans over with her chest and her head, and how far down: towards the cheese, and to the fold of the book. */
const leans = waypoints([[9.2, 0, 0], [9.8, 6, 1], [10.4, 6, 1], [11.3, 0, 0], [12, -6, 5], [12.5, -6, 5], [12.9, 0, 0], [16.4, 0, 0], [16.8, -6, 5], [17.1, -6, 5], [17.6, 0, 0]]);
/** How long a slice is and half of how broad, and how far it is turned while she eats it. */
const [WHOLE, BROAD, SLANT] = [42, 6, 0.54];
/** How much of the slice is eaten, and how far it is away from her mouth while she chews: a bite, and then she holds it so that one sees where that was. */
const eaten = waypoints([[0, 0.24, 1], [0.6, 0.24, 1], [1.1, 0.26, 0], [1.4, 0.5, 0], [1.9, 0.5, 1], [2.4, 0.5, 1], [2.9, 0.54, 0], [3.3, 0.86, 0], [10.05, 0.86, 0], [10.6, 0, 0], [17.4, 0, 0], [17.65, 0.1, 0], [18, 0.1, 1], [18.9, 0.1, 1], [19.3, 0.12, 0], [19.55, 0.24, 0], [20, 0.24, 1]]);
/** How far the book is shut, from 0 to 1. */
const shut = waypoints([[12.8, 0, 0], [13.7, 1, 0], [16.05, 1, 0], [16.9, 0, 0]]);

/** Discover: where was I? She had put in a slice of cheese, to mark the place. */
export const theBookmarkWasCheese: MakeOwnPage = (look) => {
  const room = quietRoom(look);
  const { ink, light, wash, rim, soft, inked, round, pipe, reach, inside, floor, shine, white, paper, edge, dark, pick, dusk, pale, near, behind } = room;
  const { writing } = volumes(room);
  const [fur, furLight, ear] = [pick("#a3adbb", "#7c8596"), pick("#f6f3ee", "#cbc7c4"), pick("#e9b4b0", "#b88683")];
  const [cheese, cheeseDark] = [pick("#f4cf5e", "#c9a144"), pick("#dba83c", "#a98230")];
  const cover = wash(ink.moss);
  const tassel = pick("#c8463e", "#a83f39");
  /** The window at the foot of the street. */
  const HALF_MOON = "M-122 -58A33 33 0 0 1 -56 -58Z";

  /** One slice, its eaten end at 0, 0 and the rest to the right, a red tassel at its other end, which hangs down whichever way it is turned. */
  const slice = (g: Pen, gone: number, turn: number) => {
    const long = WHOLE * (1 - gone);
    // Two bites next to each other, with a point between them: that is how one sees what it is.
    const deep = Math.min(8 * smooth(gone / 0.08), long - 2);
    const bite = `Q${deep * 1.3} ${-BROAD * 0.3} ${deep * 0.34} -.3Q${deep * 1.4} .3 ${deep * 0.76} ${BROAD}`;
    const shape = `M${deep * 0.94} ${-BROAD}${bite}H${long}V${-BROAD}Z`;
    at(g, long, 0, -turn, 1, () => { line(g, tassel, 1.1, "M0 0Q2.6 .6 2.6 4"); inked(g, tassel, "M.8 4H4.4L5.6 11.4L4.2 10.6L2.6 12L1 10.6L-.4 11.4Z", 0.5); });
    inked(g, cheese, shape, 0.8);
    inside(g, shape, () => { for (const [x, y, r] of [[38, -2.6, 1.8], [31, 1.8, 2.5], [23, -2.4, 1.9], [15.6, 1.6, 2.3], [8.6, -2.4, 1.7], [3.6, 2, 1.4]] as const) oval(g, cheeseDark, x - WHOLE * gone, y, r); fill(g, cheeseDark, `M0 ${BROAD - 1.2}H${long}V${BROAD + 0.4}H0Z`); });
  };
  /** One half of the book, `open` from 0, flat at the right, over upright to 1, flat at the left on top of the other. */
  const half = (g: Pen, over: number, isLeft = false) => {
    const thick = THICK;
    const rise = (2 * THICK + 1.6) * over;
    const a = over * Math.PI;
    const [u, n]: readonly Place[] = isLeft ? [[-1, 0], [0, -1]] : [[Math.cos(a), -Math.sin(a)], [-Math.sin(a), -Math.cos(a)]];
    const p = (along: number, up: number, back = 0) => `${(FOLD + u[0] * along + n[0] * up + DEPTH[0] * back).toFixed(1)} ${(-2.6 - rise + u[1] * along + n[1] * up + DEPTH[1] * back).toFixed(1)}`;
    const isOver = over > 0.5;
    // Its board, which one sees from the outside once it is on its way over.
    if (isOver) inked(g, cover, `M${p(0, 0)}L${p(HALF + 2, 0)}L${p(HALF + 2, 0, 1)}L${p(0, 0, 1)}Z`, 0.9);
    inked(g, cover, `M${p(-1, 0)}L${p(HALF + 2.4, 0)}L${p(HALF + 2.4, 1.8)}L${p(-1, 1.8)}Z`, 0.8);
    if (!isOver) {
      const page = `M${p(0, thick * 0.8)}Q${p(HALF * 0.4, thick + 2.4)} ${p(HALF, thick)}L${p(HALF, thick, 1)}Q${p(HALF * 0.4, thick + 2.4, 1)} ${p(0, thick * 0.8, 1)}Z`;
      inked(g, paper, page, 0.7);
      if (over < 0.1) inside(g, page, () => at(g, FOLD + (isLeft ? -HALF : 1), -11.4, 0, 1, () => { g.transform(1, 0, DEPTH[0] / DEPTH[1], 1, 0, 0); writing(g, 5, -7.4, HALF - 9, 3, 3.4, isLeft ? 5 : 12, 1.2); }));
    }
    const block = `M${p(0, 1.8)}L${p(HALF, 1.8)}L${p(HALF, thick)}Q${p(HALF * 0.4, thick + 2.4)} ${p(0, thick * 0.8)}Z`;
    inked(g, edge, block, 0.7);
    line(g, soft, 0.4, [0.36, 0.58, 0.8].map((k) => `M${p(1, thick * k)}L${p(HALF - 0.6, thick * k + 0.4)}`).join(""));
  };

  /** The slice as a mark: what of it lies between the pages, and what looks out. */
  const lies = (g: Pen, isOut: boolean) => {
    const [x, y] = [FOLD - 11, -8.6];
    if (!isOut) return inked(g, cheese, `M${x - BROAD} ${y}H${x + BROAD}L${x + BROAD + DEPTH[0]} ${y + DEPTH[1]}H${x - BROAD + DEPTH[0]}Z`, 0.8);
    line(g, tassel, 1.1, `M${x + 3} -2Q${x + 9} -5 ${x + 10} -3`); inked(g, tassel, `M${x + 9} -4L${x + 12} -3.4L${x + 17} .4L${x + 9} .4Z`, 0.5);
    inked(g, cheese, `M${x - BROAD} ${y}H${x + BROAD}V-.6H${x - BROAD}Z`, 0.8);
    oval(g, cheeseDark, x - 1.4, -5, 1.6); oval(g, cheeseDark, x + 2.4, -3, 1);
  };

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          // The cellar: its vaults, and one window as high as the pavement.
          fill(g, pale, "M-210 2V-122H60V2Z");
          for (const x of [-196, -138]) { fill(g, light ? "rgba(255,255,255,.55)" : "rgba(8,10,16,.4)", `M${x} 2V-18Q${x} -44 ${x + 22} -44Q${x + 44} -44 ${x + 44} -18V2Z`); }
          fill(g, light ? "#fdfdfb" : "#141826", HALF_MOON);
          dusk(g, HALF_MOON, [-91, -58]);
          for (const x of [-230, -150, 28]) fill(g, near, `M${x} -122Q${x + 4} -90 ${x + 2} 2H${x + 16}Q${x + 14} -90 ${x + 18} -122Z`);
          line(g, near, 3, "M-222 -60Q-186 -112 -146 -60M-136 -50V-64Q-130 -108 -89 -108Q-48 -108 -42 -64V-50M-40 -76Q-4 -106 28 -76");
          // Two barrels lie there too, and what is in them has more years than the books.
          for (const x of [-74, -34]) { fill(g, near, `M${x - 18} -14A18 18 0 1 0 ${x + 18} -14A18 18 0 1 0 ${x - 18} -14Z`); line(g, light ? "rgba(255,255,255,.6)" : "rgba(8,10,16,.5)", 1, `M${x - 13} -14A13 13 0 1 0 ${x + 13} -14A13 13 0 1 0 ${x - 13} -14ZM${x} -27V-1`); }
        }, [-240, 40]);
        floor(g, "stone");
        // The candle end beside her.
        shine(g, 68, -25, 52, -1);
        inked(g, wash(ink.brass, 0.95, 0.82), "M54 -5H82Q80 .2 74 .2H62Q56 .2 54 -5Z");
        line(g, rim, 3, "M81 -4Q88 -5 87 -9Q85 -12 81 -9"); line(g, wash(ink.brass, 0.95, 0.82), 1.6, "M81 -4Q88 -5 87 -9Q85 -12 81 -9");
        inked(g, white, "M63 -5V-16Q63 -18 65 -17.4Q68 -19 71 -17.4Q73 -18 73 -16V-5L71.4 -7.6L70 -5Z", 0.8);
        line(g, dark, 1, "M68 -18V-21");
        // The cheese.
        inked(g, wash(ink.wood, 0.9), "M164 .2V-3H214V.2Z", 0.8);
        inked(g, cheeseDark, "M170 -3V-20L206 -3Z", 0.9);
        inked(g, cheese, "M170 -3V-24L210 -14V-3Z", 0.9);
        inked(g, pick("#f9e08a", "#dab55c"), "M170 -24L182 -30L210 -14Z", 0.9);
        for (const [x, y, r] of [[178, -12, 3.2], [190, -8, 2.4], [200, -10, 1.8], [186, -16.6, 1.8]] as const) round(g, cheeseDark, x, y, r, r * 0.86, 0, 0.6);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % 20;
        behind(g, () => {
          // Up in the street somebody goes by, of whom one sees only the feet. The next one goes the other way.
          const walking = t % 30;
          const back = t >= 30;
          const x = -150 + walking * 6.6;
          if (x < -40) inside(g, HALF_MOON, () => at(g, back ? -178 - x : x, 0, 0, 1, () => { g.scale(back ? -1 : 1, 1); for (const k of [0, 1]) { const swing = Math.sin(walking * 5 + k * Math.PI); line(g, near, back ? 3.4 : 4.6, `M0 -96L${swing * 6} ${-61 - 2.4 * Math.max(0, Math.cos(walking * 5 + k * Math.PI))}h4.4`); } if (back) fill(g, near, "M-9 -96L-11 -76H11L9 -96Z"); }));
          line(g, near, 2.4, HALF_MOON); line(g, near, 1.4, "M-89 -91V-58M-106 -86V-58M-72 -86V-58");
        }, [-240, 40]);
        if (room.burns) {
          const [lean, high] = [0.8 * often(21) + 0.5 * often(34, 1), 1 + 0.08 * often(47)];
          fill(g, light ? "#f0a040" : "#ffb648", `M68 -20Q63.6 -24 ${68 + lean} ${-21 - 11 * high}Q72.4 -24 68 -20Z`);
          fill(g, light ? "#ffe08a" : "#fff0c0", `M68 -20.4Q66 -23 ${68 + 0.6 * lean} ${-21 - 6 * high}Q70 -23 68 -20.4Z`);
        }

        const [gone, away] = eaten(s);
        const [over] = shut(s);
        /** While she eats she holds the slice at a slant: level it would be a mouth organ, and straight down a flute. */
        const eats = s < 10 ? 1 - smooth((s - 3.3) / 0.6) : smooth((s - 16.95) / 0.45);
        const share = 0.6 + 0.4 * Math.max(smooth((gone - 0.6) / 0.2), 0.1 * eats);
        const L = left(s);
        const R = mix(right(s), [132 + 7 * away + WHOLE * (1 - gone) * share * Math.cos(SLANT), -47 + 5 * away + WHOLE * (1 - gone) * share * Math.sin(SLANT)], eats);
        const chews = smooth((3.4 - s) / 0.4) + smooth((s - 17.65) / 0.3);
        const chewing = chews * Math.sin(s * TAU * 2.4);
        const full = Math.max(smooth((s - 17.55) / 0.35), 1 - smooth((s - 3.6) / 1.4));
        /** How she looks: to the left or right, up or down, by turns. */
        const [turn, down] = waypoints([[0, 0, 0], [3.2, 0, 0], [3.9, 0.9, 0.3], [4.9, 0.9, 0.3], [5.5, 0.5, 1], [6.3, -0.6, 1], [6.8, 0.5, 1], [7.6, -0.6, 1], [8.1, -0.7, 1], [9.3, -0.2, 1], [9.9, 1, 0.4], [10.5, 1, 0.3], [11.4, 0.2, 0.8], [12.4, 0.1, 1], [13.4, 0.3, 0.2], [13.9, 0, 0], [14.6, 0, 0], [14.8, 0.1, 1], [15.1, 0.1, 1], [15.4, -1, -0.4], [15.8, -1, -0.4], [16.1, -0.3, 0.8], [17, 0.1, 0.8], [17.8, 0, 0]])(s);
        const puzzled = momentOf(s, [4, 5.6], 1.4, 0.3) + momentOf(s, [6.9], 1, 0.3);

        // ── The mouse, behind her book ──
        const y = 0.5 * often(18);
        const tail = `M146 -8Q168 -4 172 ${-16 + 2 * often(6)}Q${176 + 3 * often(4)} -34 ${190 + 3 * often(4)} ${-40 + 2 * often(7)}`;
        line(g, rim, 4.2, tail); line(g, ear, 2.6, tail);
        const [aside, lower] = leans(s);
        const leaning = (draw: () => void) => { g.save(); g.transform(1, 0, -aside / 40, 1 - lower / 44, 0, 0); draw(); g.restore(); };
        leaning(() => inked(g, fur, `M111 0Q104 -20 114 -36Q120 -44 128 -44Q136 -44 142 -36Q152 -20 145 0Z`, 1));
        for (const x of [116, 140]) inked(g, ear, `M${x - 7} .4Q${x - 7} -5 ${x} -5T${x + 7} .4Z`, 0.8);
        leaning(() => inked(g, furLight, "M117 0Q113 -18 120 -32H136Q143 -18 139 0Z", 0));
        at(g, 128 + aside + 2 * turn, -56 + lower + y + 1.6 * down, 0.05 * turn + 0.03 * puzzled, 1.1, () => {
          for (const side of [-1, 1]) at(g, side * 13.6 - turn * 1.6, -7.4 - down * 0.8, side * 0.62 + 0.05 * often(13, side), 1, () => { round(g, fur, 0, -6.4, 11.6, 11.8, 0, 1); oval(g, ear, 0.6 * side, -5.4, 8.2, 8.6); });
          const wide = 13 + 7 * full;
          inked(g, fur, `M-12 -5C-11 -14.6 11 -14.6 12 -5C${wide + 1} 1 ${wide} 11 5 12.4H-5C${-wide} 11 ${-wide - 1} 1 -12 -5Z`, 1);
          line(g, rim, 3, "M-3.4 -12Q-4.4 -15.4 -7.4 -15.6M0 -12.4Q.6 -16.8 -1.8 -18.6M3 -12Q5.2 -14.6 4.4 -17.4"); line(g, fur, 1.5, "M-3.4 -11.4Q-4.4 -15.4 -7.4 -15.6M0 -11.6Q.6 -16.8 -1.8 -18.6M3 -11.4Q5.2 -14.6 4.4 -17.4");
          const x = turn * 4;
          at(g, x, down * 3, 0, 1, () => {
            inked(g, furLight, `M-5 .4C${-8 - 3.4 * full} 1 ${-8.6 - 3.8 * full} ${8 + 0.6 * chewing} -3 ${9.6 - down}H3C${8.6 + 3.8 * full} ${8 - 0.6 * chewing} ${8 + 3.4 * full} 1 5 .4Q0 -2 -5 .4Z`, 0);
            const open = Math.min(blinks(t, 14.4), 1);
            for (const side of [-1, 1]) {
              if (open < 0.3) line(g, dark, 1.2, `M${side * 5.2 - 2.8} -3.4q2.8 2 5.6 0`);
              else { round(g, white, side * 5, -3.6, 3.9, 4.2 * open, 0, 0.8); oval(g, dark, side * 5 + 1.5 * turn, -3.4 + 1.4 * down, 1.9, Math.min(2.2, 3.4 * open)); }
              line(g, soft, 1, `M${side * 5.6 - 2.2} ${-9.6 - 1.8 * puzzled}q2.2 -1.4 4.4 0`);
              line(g, rim, 0.55, `M${side * 5} 4.6L${side * (17 + 2 * full)} ${2.4 + 0.5 * chewing}M${side * 5} 5.8L${side * (17 + 2 * full)} ${7 + 0.5 * chewing}`);
            }
            const sniffs = momentOf(s, [14.6], 1, 0.15) * Math.sin(s * 22) * 0.6;
            round(g, pick("#d9786f", "#b8645d"), 0, 1.4 + sniffs, 3.5, 2.5, 0, 0.8);
            if (full > 0.5) line(g, dark, 1, `M-2.4 ${6.4 + 0.5 * chewing}q2.4 1.6 4.8 0`);
            else { inked(g, white, "M-1.9 6H1.9V9.2H-1.9Z", 0.6); line(g, rim, 0.5, "M0 6V9"); line(g, dark, 1, "M0 3.8V5.6M-4 5.2Q-2.4 7.4 0 6Q2.4 7.4 4 5.2"); }
            // What always gives her away.
            if (gone > 0.05) for (const [cx, cy] of [[-7, 7.4], [6.4, 8.8]] as const) oval(g, cheese, cx - 2 * full, cy, 1.1);
          });
        });

        // ── The book ──
        half(g, 0, true);
        const laid = s < 14 ? smooth((s - 12) / 0.25) : 1 - smooth((s - 16.85) / 0.25);
        if (over < 0.5) half(g, over);
        // The page she turns.
        const [flips] = waypoints([[5.5, 0, 0], [6.3, 1, 0], [6.301, 0, 0], [6.8, 0, 0], [7.6, 1, 0]])(s);
        if (flips > 0.01 && flips < 0.99) { const a = flips * Math.PI; const [ex, ey] = [FOLD + HALF * Math.cos(a), -10 - (HALF - 4) * Math.sin(a)]; const bow = 8 * Math.sin(a); inked(g, paper, `M${FOLD} -8Q${(FOLD + ex) / 2 + bow} ${ey * 0.6 - 6} ${ex} ${ey}L${ex + DEPTH[0]} ${ey + DEPTH[1]}Q${(FOLD + ex) / 2 + bow + DEPTH[0]} ${ey * 0.6 - 6 + DEPTH[1]} ${FOLD + DEPTH[0]} ${-8 + DEPTH[1]}Z`, 0.7); }
        // It lies in the fold and hangs out in front, its tassel on the floor.
        const lying = (isOut: boolean) => { if (laid <= 0) return; g.globalAlpha = laid; lies(g, isOut); g.globalAlpha = 1; };
        lying(false);
        if (over >= 0.5) half(g, over);
        lying(true);

        // ── Her arms, and what is in her paws ──
        /** How far it is turned over to go into the fold, as it will lie there. */
        const laying = s < 14 ? smooth((s - 11) / 0.95) : 1 - smooth((s - 17.1) / 0.6);
        const inHand = () => {
          const k = laying;
          const long = WHOLE * (1 - gone);
          const a = k * (Math.PI / 2 + 0.25) + (1 - k) * SLANT * eats;
          // Near her mouth she holds it by its eaten end, and else by the other one.
          at(g, R[0], R[1], a, 1, () => { g.scale(1 - 0.52 * k, 1); at(g, -long * share, 0, 0, 1, () => slice(g, gone, a + k * 1.45)); });
        };
        /** One arm, what its paw holds, and over that the paw. */
        const arm = (from: Place, to: Place, side: 1 | -1, holds?: () => void) => {
          // The elbow of the arm with the cheese hangs down, so that the forearm comes up to the slice from below and is not hidden behind it.
          const [elbow, paw] = reach({ from, to, half: 14, bends: side > 0 ? [0.3, 1] : [-1, 0.5] });
          pipe(g, fur, 6.4, `M${from}L${elbow}L${paw}`);
          holds?.();
          round(g, furLight, paw[0], paw[1], 4.2, 3.8, 0, 0.9);
          line(g, soft, 0.7, `M${paw[0] - 1.4} ${paw[1] - 2}v2.6M${paw[0] + 1.2} ${paw[1] - 2}v2.6`);
        };
        const letsGo = s < 14 ? smooth((s - 12.2) / 0.2) : 1 - smooth((s - 16.7) / 0.2);
        arm([115 + aside, -36 + lower], L, -1);
        arm([141 + aside, -36 + lower], R, 1, () => { if (letsGo < 1) { g.globalAlpha = 1 - letsGo; inHand(); g.globalAlpha = 1; } });
      },
    },
  };
};
