import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { blinks, eyes, momentOf } from "../../small";
import { seabed } from "./seabed";

/** How high the seat of the bench is, and from where to where it goes. */
const SEAT = { y: -30, from: 22, to: 143 };
/** Seconds of every twenty: each of them works for five, and then all three look along the plank. */
const [SAWS, HAMMERS, SEWS, LOOKS] = [-0.6, 5, 10, 15.4];
/** So far to the right the workshop stands, for on the large card the left of a picture fades out. */
const SHOP = 12;
/** Where the nails are, and where the mast stands. */
const [NAIL, MAST] = [124, 96];
/** The hammer swings as a hammer does, round the far end of its handle: where that is in the hammerhead's own drawing, and its size here. */
const [HANDLE, SIZE] = [[50, -16], 0.9] as const;

/** Topics: the joiners of the reef. Each of them brought its tool into the world with it: one the hammer, one the saw and one the needle. */
export const theJoiners: MakeOwnPage = (look) => {
  const { light, wash, rim, soft, outlined, ball, within, sea, bed, pebbles, shine, burns, pale, near, behind, dark, ...ink } = seabed(look);
  const [wood, woodDark] = [wash([206, 160, 104], 0.92, 0.76), wash([160, 114, 70], 0.92, 0.62)];
  const [grey, greyDark, belly] = [wash([122, 150, 172], 0.86, 0.72), wash([86, 116, 144], 0.9, 0.58), wash([236, 242, 242], 0.96, 0.8)];
  const [ochre, ochreDark] = [wash([190, 160, 110], 0.86, 0.72), wash([150, 120, 78], 0.9, 0.58)];
  const [silver, silverDark] = [wash([96, 178, 178], 0.8, 0.72), wash([48, 132, 146], 0.9, 0.62)];
  const [canvas, stripe, patch, twine] = [wash([252, 246, 230], 1, 0.84), wash([246, 190, 80], 0.94, 0.78), wash([84, 130, 200], 0.9, 0.74), wash([252, 250, 240], 1, 0.92)];

  const eyeAt = (g: Pen, x: number, y: number, r: number, open: number) => { ball(g, "#ffffff", x, y, r, r, 0, 0.7); eyes(g, [[x, y + 0.2]], r * 0.56, open, dark); };

  /** The sawfish, seen from the side, 84 long with its saw: the tip of that is at 0, 0, and it looks to the right. */
  const sawfish = (g: Pen, wag: number, open: number) => {
    outlined(g, ochreDark, `M-72 -5L-86 ${-15 + wag}Q-83 ${-5 + wag} -85 ${3 + wag}Z`, 0.9);
    outlined(g, ochreDark, "M-52 -10L-58 -20L-44 -11.6Z", 0.8);
    const body = `M-76 ${-5 + wag * 0.4}C-62 -13 -44 -14.4 -31 -6.4L-27 -3.4C-28 0 -32 2 -40 2.6C-54 3 -66 0 -76 ${-4 + wag * 0.4}Z`;
    outlined(g, ochre, body);
    within(g, body, () => { fill(g, belly, "M-78 -1C-60 -2.6 -44 -1.4 -26 -3V6H-78Z"); for (const [x, y] of [[-60, -8], [-53, -10], [-47, -7.4], [-65, -6]] as const) oval(g, ochreDark, x, y, 1.1, 0.8); });
    line(g, rim, 0.9, body);
    // The saw it was born with, flat and with its teeth downwards.
    outlined(g, light ? "#f4f6f4" : wash([214, 222, 230], 1, 0.8), `M-29 -5L0 -1.6L-.4 1L${Array.from({ length: 9 }, (_, i) => `${-1.4 - i * 3} 1.2L${-2.6 - i * 3} 4`).join("L")}L-29 0Z`, 0.8);
    outlined(g, ochreDark, `M-46 0Q-52 ${7 + wag * 0.5} -59 ${8 + wag * 0.6}Q-56 2 -53 .4Z`, 0.8);
    line(g, ochreDark, 0.8, "M-42 -8q1.6 3 0 6M-45 -8.4q1.6 3 0 6");
    eyeAt(g, -34, -5.8, 2.1, open);
    line(g, rim, 0.8, "M-33 .6Q-36 1.6 -38 .4");
  };
  /** The hammerhead, seen from the side and a little from above: it has to turn its head to hit anything. The middle of its hammer is at 0, 0. */
  const hammerhead = (g: Pen, wag: number, open: number, other: number) => {
    outlined(g, greyDark, `M56 -18L74 ${-34 + wag}Q68 ${-20 + wag * 0.6} 70 ${-8 + wag}Z`, 0.9);
    outlined(g, greyDark, "M28 -17Q34 -33 42 -34Q40 -26 42 -18Z", 0.9);
    const body = `M60 ${-19 + wag * 0.4}C46 -23 26 -22 14 -12L5 -5L8 4C16 5 28 0 38 -6C48 -11 54 -14 60 ${-16 + wag * 0.4}Z`;
    outlined(g, grey, body);
    within(g, body, () => fill(g, belly, "M62 -17C44 -11 28 -4 4 0V10H62Z"));
    line(g, rim, 0.9, body);
    line(g, greyDark, 0.9, "M18 -10q2.4 2.6 2 6M21.6 -11.6q2.4 2.6 2 6M25 -13q2.4 2.6 2 6");
    outlined(g, greyDark, `M26 -3Q30 ${8 + wag * 0.4} 40 ${10 + wag * 0.6}Q38 0 36 -5Z`, 0.8);
    // The hammer: upright, with an eye at either end.
    outlined(g, grey, "M7.6 -3Q5.4 -14 2.4 -17.6Q-3.4 -20 -6 -16.4Q-4.4 -8 -4 0Q-3.8 8 -5.4 14.4Q-2.6 18 3 15.6Q6.4 11 8 2Z", 1);
    line(g, greyDark, 1.1, "M-2.4 -13Q-1 -1 -2.2 11.4");
    eyeAt(g, 0.6, -15.4, 2.3, other);
    eyeAt(g, 1.2, 13, 2.3, open);
  };
  /** The needlefish, 58 long and as thin as its name, its point at 0, 0 and looking down to the left. */
  const needlefish = (g: Pen, wag: number, open: number) => {
    outlined(g, silverDark, `M50 -.4L60 ${-6 + wag}Q57 ${wag * 0.6} 60 ${5 + wag}Z`, 0.8);
    outlined(g, silverDark, "M40 -3L46 -8L48 -2Z", 0.7);
    const body = `M52 ${wag * 0.2}C42 -4.6 26 -5 18 -3.4L0 0L18 2.4C28 4.6 42 3.6 52 ${wag * 0.2}Z`;
    outlined(g, silver, body, 0.85);
    within(g, body, () => fill(g, belly, "M54 .6C40 1.6 24 1.4 -2 .6V8H54Z"));
    line(g, rim, 0.85, body);
    line(g, rim, 0.6, "M18 -.4L3 0");
    eyeAt(g, 21.6, -1, 1.9, open);
    outlined(g, silverDark, "M30 1.4Q34 5.6 39 5.6Q37 2 35 .6Z", 0.6);
  };

  return {
    hasNoSky: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          sea(g, [[-96, 20], [40, 34], [196, 18]]);
          // The ribs of a ship that nobody has made a bench of yet.
          for (const [x, high, lean] of [[-206, 52, -20], [-180, 70, -20], [-152, 82, -17], [-122, 86, -12], [-92, 82, -7], [-62, 70, -1], [-34, 50, 5]] as const) {
            line(g, pale, 4.4, `M${x + 24} 0Q${x + lean} ${-high * 0.32} ${x + lean * 0.6} ${-high}`);
          }
          fill(g, near, "M-240 0Q-226 -13 -190 -13H-20Q0 -13 14 -24L18 -21Q8 -4 -10 0Z");
          fill(g, pale, "M-345 0V-5Q-120 -10 276 -4V0Z");
        });
        bed(g, 6);
        g.save();
        g.translate(SHOP, 0);
        shine(g, 106, SEAT.y - 13, 54);
        pebbles(g, -30, 0.6, 44, 2);
        outlined(g, woodDark, `M${MAST - 1.6} .6L${MAST - 1} -92Q${MAST + 0.4} -94 ${MAST + 1.8} -92L${MAST + 2.4} .6Z`);
        // A bench, or at least most of one.
        for (const x of [46, 118]) {
          outlined(g, woodDark, `M${x - 4} ${SEAT.y + 4}L${x - 9} .6H${x - 3}L${x} ${SEAT.y + 10}L${x + 3} .6H${x + 9}L${x + 4} ${SEAT.y + 4}Z`);
        }
        line(g, rim, 4.6, "M46 -12H118");
        line(g, woodDark, 2.8, "M46 -12H118");
        for (const x of [160, 166, 173]) outlined(g, wood, `M${x} .6L${x + 26} -4L${x + 27} -1L${x + 6} .6Z`, 0.7);
        // The lamp stands at the end that is ready.
        outlined(g, wash(ink.brass, 0.86, 0.74), `M101 ${SEAT.y - 1.4}V${SEAT.y - 4}H111V${SEAT.y - 1.4}ZM101.6 ${SEAT.y - 15}H110.4L108.6 ${SEAT.y - 18}H103.4Z`, 0.8);
        outlined(g, burns ? "#ffe2a0" : light ? "#fdfcf4" : wash(ink.water, 1, 0.3), `M102.4 ${SEAT.y - 4}Q100.6 ${SEAT.y - 9.4} 102.4 ${SEAT.y - 15}H109.6Q111.4 ${SEAT.y - 9.4} 109.6 ${SEAT.y - 4}Z`, 0.8);
        line(g, rim, 0.9, `M103 ${SEAT.y - 17.6}Q106 ${SEAT.y - 24} 109 ${SEAT.y - 17.6}`);
        g.restore();
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % 20;
        behind(g, () => {
          const swings = 7 * often(3);
          line(g, near, 1, `M-140 -78Q${-140 + swings * 0.4} -52 ${-140 + swings} -30m-3 3a3 3.6 0 1 0 6 0a3 3.6 0 1 0 -6 0`);
        });
        g.save();
        g.translate(SHOP, 0);
        const during = (from: number, long: number) => Math.max(momentOf(s, [from], long, 0.4), momentOf(s, [from + 20], long, 0.4));
        const [saws, hammers, sews] = [during(SAWS, 5), during(HAMMERS, 4.4), during(SEWS, 4.6)];
        const looks = during(LOOKS, 3.4);
        const strokes = (t / 60) * TAU * 54;
        const cut = 0.2 + 0.8 * smooth(s / 5) * (1 - smooth((s - 18.6) / 1));

        // The plank; the end that is too long hangs a little lower with every stroke.
        const top = `M${SEAT.from} ${SEAT.y}H${SEAT.to}V${SEAT.y + 5}H${SEAT.from}Z`;
        outlined(g, wood, top);
        line(g, soft, 0.7, `M${SEAT.from + 22} ${SEAT.y + 1.8}q14 -1 26 0M64 ${SEAT.y + 3.2}q14 .8 26 0M104 ${SEAT.y + 1.8}q12 -.8 20 .2M130 ${SEAT.y + 3.2}h8`);
        line(g, rim, 1.2, `M35 ${SEAT.y}v${4.4 * cut}`);
        // The nail goes in with every blow.
        const blows = 6;
        const beat = Math.max(0, Math.min(blows - 0.001, (s - HAMMERS - 0.4) / 0.72));
        const [hits, part] = [Math.floor(beat), beat % 1];
        const isAtIt = s > HAMMERS + 0.4 && s < HAMMERS + 0.4 + blows * 0.72;
        const driven = s < HAMMERS ? 0 : Math.min(1, (hits + (part > 0.5 ? 1 : 0)) / blows) * (1 - smooth((s - 19) / 0.5));
        line(g, rim, 2, `M${NAIL} ${SEAT.y}V${SEAT.y - 9 + 8 * driven}`);
        line(g, light ? "#dfe6ea" : "#c4ced8", 1, `M${NAIL} ${SEAT.y}V${SEAT.y - 9 + 8 * driven}`);
        line(g, rim, 1.8, `M${NAIL - 2.4} ${SEAT.y - 9 + 8 * driven}h4.8`);

        // The sail on its mast, and on it the patch; then the thread behind the needlefish: in, and out again.
        const stitches = (s - SEWS - 0.4) / 0.9;
        const isSewn = Math.max(0, Math.min(5, stitches)) * (1 - smooth((s - 18.8) / 0.8));
        line(g, rim, 3.6, `M${MAST - 47} ${SEAT.y - 2.6}H${MAST}`);
        line(g, woodDark, 2, `M${MAST - 47} ${SEAT.y - 2.6}H${MAST}`);
        const [foot, fills] = [SEAT.y - 5, 2.4 * often(4) + 1.4 * often(7, 1)];
        const sail = `M${MAST - 1} ${foot - 55}C${MAST - 8 + fills * 0.5} ${foot - 36} ${MAST - 24 + fills} ${foot - 14} ${MAST - 46} ${foot}Q${MAST - 22} ${foot + 2.6} ${MAST - 1} ${foot}Z`;
        outlined(g, canvas, sail);
        within(g, sail, () => { for (const up of [4, 21, 38]) fill(g, stripe, `M${MAST - 50} ${foot - up + 4}Q${MAST - 22 + fills} ${foot - up + 6} ${MAST + 2} ${foot - up}V${foot - up - 8.4}Q${MAST - 22 + fills} ${foot - up - 2.4} ${MAST - 50} ${foot - up - 4.4}Z`); });
        line(g, rim, 0.9, sail);
        const seam = (i: number) => 73 + i * 4;
        outlined(g, patch, `M71.6 ${SEAT.y - 17}L92 ${SEAT.y - 18}L92.6 ${SEAT.y - 8.6}L71 ${SEAT.y - 8.2}Z`, 0.8);
        for (let i = 0; i < Math.floor(isSewn); i++) { line(g, rim, 2.1, `M${seam(i) - 1} ${SEAT.y - 7.4}l2.2 -3.8`); line(g, twine, 1, `M${seam(i) - 1} ${SEAT.y - 7.4}l2.2 -3.8`); }

        // The saw.
        const pushes = 9 * Math.sin(strokes) * saws;
        // To see whether something is straight one shuts one eye. Of two of them that is the one we do not see.
        const looksHard = (late: number) => blinks(t, 3.4 + late) * (1 - 0.36 * looks);
        at(g, 46 + pushes - 26 * looks + 2 * often(5) * (1 - saws), SEAT.y - 1.4 + 4 * cut * saws - 4.4 * (1 - saws) + 9 * looks + 1.2 * often(7) * (1 - saws), 0.24 * saws - 0.05 * looks, 1, () => sawfish(g, 2.4 * often(saws > 0.5 ? 54 : 24), looksHard(0)));
        // Its dust goes up instead of down.
        for (let i = 0; i < 7; i++) {
          const up = ((t / 60) * 30 + i / 7) % 1;
          const shows = saws * Math.min(1, up * 6) * (1 - up);
          if (shows > 0.02) { g.globalAlpha = shows; oval(g, woodDark, 35 + (i % 3) * 2 - 2 + 6 * Math.sin(up * 5 + i), SEAT.y - 2 - 34 * up, 1.1, 0.8, up * 4 + i); g.globalAlpha = 1; }
        }
        // The hammer comes from the side.
        const nailTop = SEAT.y - 9 + 8 * driven;
        const lifted = isAtIt ? (part < 0.5 ? 1 - (part / 0.5) ** 2 : smooth((part - 0.5) / 0.5)) : 1;
        const floats = 1 - hammers;
        const [ax, ay] = [NAIL + 47 + 7 * floats + 12 * looks, nailTop * hammers + (SEAT.y - 14) * floats - 29 + 18 * looks + 2 * often(6, 2) * floats];
        const blow = isAtIt ? smooth(1 - Math.abs(part - 0.5) / 0.16) : 0;
        at(g, ax, ay, (0.42 * lifted + 0.02) * hammers + 0.04 * floats, SIZE, () => {
          g.translate(-HANDLE[0], -HANDLE[1]);
          hammerhead(g, 2.6 * often(26, 1), blinks(t, 5) * (1 - 0.9 * blow), Math.min(blinks(t, 5), 1 - 0.9 * blow, 1 - looks));
        });

        // The needle.
        const [i, k] = [Math.max(0, Math.min(4, Math.floor(stitches))), Math.max(0, Math.min(1, stitches - Math.floor(stitches)))];
        const dips = sews * (stitches > 0 && stitches < 5 ? Math.sin(k * Math.PI) : 0);
        const [nx, ny] = [seam(i) + 4 * sews, SEAT.y - 21 + 13 * dips];
        const [px, py] = [nx * sews + (1 - sews) * 20, ny * sews + (1 - sews) * (SEAT.y - 50 + 14 * looks)];
        const turn = -0.72 * sews - 0.06 * (1 - sews);
        const eyeOf = [px + 50 * Math.cos(turn), py + 50 * Math.sin(turn)] as const;
        line(g, rim, 0.7, `M${seam(Math.min(4, Math.floor(isSewn)))} ${SEAT.y - 8}Q${(px + eyeOf[0]) / 2 + 12} ${(py + eyeOf[1]) / 2 + 22 + 3 * often(9)} ${eyeOf[0]} ${eyeOf[1]}`);
        at(g, px, py, turn, 1, () => needlefish(g, 1.8 * often(30, 2), looksHard(3)));
        g.restore();
      },
    },
  };
};
