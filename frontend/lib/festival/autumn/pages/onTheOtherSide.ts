import type { MakeOwnPage } from "../../costume";
import { TAU, haze, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { blinks, momentOf } from "../../small";
import { quietWood } from "./quietWood";

/** The far bank, and who stands on it. */
const [BANK, STAG] = [-13, 66];
/** Seconds of every twenty: the mist closes, and it lifts again. */
const [CLOSES, LIFTS] = [9.6, 16.8];

/** TIL: the mist lifts from the lake for a moment, and somebody has been looking at us the whole time. */
export const onTheOtherSide: MakeOwnPage = (look) => {
  const { light, ground, lantern, pick, ink, dark, pale, near, behind, wood, woodDark } = quietWood(look);
  const [coat, coatDark, mane, horn, horn2] = [ink(0.86, 0.62, [168, 106, 68]), ink(0.88, 0.5, [122, 74, 50]), ink(0.88, 0.54, [138, 86, 60]), ink(0.84, 0.76, [196, 160, 118]), ink(0.84, 0.6, [150, 116, 82])];
  const [hull, hullDark, rim] = [ink(0.88, 0.6, [82, 124, 140]), ink(0.9, 0.48, [54, 90, 106]), pick("#f4ead6", "#b8ae9c")];
  const [water, glint] = [ink(0.2, 0.3, light ? [110, 146, 170] : [70, 92, 124]), ink(0.36, 0.46, light ? [130, 166, 190] : [110, 134, 168])];
  const veil = light ? "rgb(236,236,238)" : "rgb(74,76,90)";

  /** A stag from the side, 74 high with its antlers, that has turned its head to us. */
  const stag = (g: Pen, { ears, turns, open, breath }: { ears: number; turns: number; open: number; breath: number }) => {
    for (const [x, lean] of [[-7, 0.6], [17, -0.6]] as const) line(g, coatDark, 3, `M${x} -18Q${x + lean} -8 ${x + lean * 2} 0`);
    fill(g, coat, `M-15 -30C-10 -36 10 ${-33 - breath} 20 -33C28 -32 28 -20 22 -15C12 -12 -4 -11 -12 -15C-18 -20 -18 -26 -15 -30Z`);
    fill(g, pick("#f3e6d2", "#b7aa98"), "M23.6 -31.4C28.4 -30 28 -21 24.6 -18.6Q22.6 -24 23.6 -31.4Z");
    line(g, coatDark, 2.6, "M24.6 -31Q28.4 -29 27.6 -24.6");
    for (const [x, lean] of [[-12, -0.6], [21, 0.8]] as const) { line(g, coat, 3.4, `M${x} -18Q${x + lean} -8 ${x + lean} -1`); line(g, coatDark, 3.4, `M${x + lean} -2V0`); }
    fill(g, mane, "M-22.6 -45C-26 -34 -21 -22 -13 -17C-6 -20 -4 -30 -11 -35C-13 -39 -12 -42 -12.6 -46Z");
    at(g, -17.4, -47, 0.12 * turns, 1, () => {
      for (const side of [-1, 1]) {
        // Three points and the end of the beam.
        line(g, side < 0 ? horn : horn2, 1.9, `M${side * 2.6} -5.4C${side * 8} -9 ${side * 14.4} -13 ${side * 11.6} -26.4M${side * 5} -7.4Q${side * 8.6} -7 ${side * 9.4} -11.6M${side * 10.6} -13Q${side * 15.4} -14.4 ${side * 17} -19M${side * 12.6} -19.4Q${side * 16.4} -21.6 ${side * 16.8} -25.4`);
        at(g, side * 4.4, -3, side * (0.24 + 0.5 * ears * (side < 0 ? 1 : 0.2)), 1, () => fill(g, side < 0 ? coat : mane, `M0 -1.6Q${side * 6} -5 ${side * 10} -2Q${side * 6} 2 0 1.6Z`));
      }
      fill(g, coat, "M-5 -5.4Q0 -8 5 -5.4C6 0 4 6 2.8 9Q0 11.4 -2.8 9C-4 6 -6 0 -5 -5.4Z");
      fill(g, pick("#e9d3b8", "#a8917a"), "M-3 6.4Q0 4.6 3 6.4Q3 10.8 0 10.8Q-3 10.8 -3 6.4Z");
      oval(g, dark, 0, 7.4, 2, 1.4);
      for (const side of [-1, 1]) {
        if (open > 0.3) { oval(g, dark, side * 3.3, -0.6, 1.2, 1.5 * open); oval(g, light ? "#ffffff" : "#ffe2a4", side * 3.3 - 0.3, -1.2, light ? 0.4 : 0.6); }
        else line(g, dark, 0.8, `M${side * 3.3 - 1.2} -.4q1.2 .9 2.4 0`);
      }
    });
  };

  return {
    // The lake is still, and so is the air.
    nothingFalls: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          // The wood on the far bank.
          fill(g, pale, `M-330 ${BANK}V-34L-316 -48L-302 -36L-290 -58L-276 -38L-262 -52L-246 -32L-228 -46L-212 -30L-190 -40L-172 -26L-140 -34L-120 -22L-60 -26L-20 -21L20 -24L60 -20L108 -26L128 -44L144 -28L160 -52L178 -30L196 -46L212 -30L230 -40V${BANK}Z`);
          fill(g, near, `M-330 ${BANK + 1}V-20Q-240 -25 -150 -19Q-40 -16 60 -17Q150 -21 230 -19V${BANK + 1}Z`);
        });
        // The lake, up to the bank.
        const across = g.createLinearGradient(-330, 0, 230, 0);
        for (const [share, alpha] of [[0, 0], [0.2, 0.8], [0.84, 0.8], [1, 0.7 * look.hour.warm]] as const) across.addColorStop(share, `rgba(${water.slice(4, -1)},${alpha})`);
        fill(g, across, `M-330 ${BANK}H230V1H-330Z`);
        ground(g, light ? [170, 190, 200] : [66, 82, 104]);
      },
      moves: (g, t) => {
        const since = t % 20;
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const mist = smooth((since - CLOSES) / 2.6) * (1 - smooth((since - LIFTS) / 2.6));
        if (mist < 0.99) {
          const who = { ears: momentOf(since, [1.4, 6], 0.5, 0.16), turns: 0.4 * often(4) + 0.6 * momentOf(since, [4], 2, 0.6), open: blinks(t, 3.4), breath: 0.8 * often(13) };
          // It stands in the water a second time.
          g.save();
          g.globalAlpha = 0.2;
          g.beginPath();
          g.rect(-60, BANK, 300, -BANK - 1);
          g.clip();
          at(g, STAG, BANK, 0, 1, () => { g.scale(1, -0.5); stag(g, who); });
          g.restore();
          at(g, STAG, BANK + 1, 0, 1, () => stag(g, who));
          // One sees that it breathes.
          const k = ((since + 1) % 5) / 5;
          haze(g, STAG - 18 - 14 * k, BANK - 38 - 5 * k, 3 + 9 * k, 2 + 4 * k, 0, light ? "rgb(214,216,222)" : "rgb(190,194,206)", 0.6 * Math.sin(k * Math.PI));
          // The mist comes up from the water and takes away the legs first and the antlers last. Nothing else is on this sheet by then.
          const takes = g.createLinearGradient(0, 0, 0, -96);
          const front = mist * 1.5;
          takes.addColorStop(Math.max(0, Math.min(1, front - 0.5)), `rgba(0,0,0,${Math.min(1, front * 2)})`);
          takes.addColorStop(Math.min(1, front), `rgba(0,0,0,${Math.max(0, front * 2 - 2)})`);
          g.save();
          g.globalCompositeOperation = "destination-out";
          fill(g, takes, "M-60 4H230V-111H-60Z");
          g.restore();
        }
        for (const [x, y, wide, late] of [[-10, -10, 16, 0], [104, -8, 20, 1.4], [142, -4.4, 14, 2.6], [30, -3.4, 18, 3.6], [-136, -9, 14, 5]] as const) {
          g.globalAlpha = 0.55 + 0.4 * often(9, late);
          line(g, glint, 1, `M${x + 3 * often(5, late)} ${y}h${wide}`);
        }
        g.globalAlpha = 1;
        // The mist: some of it always lies there.
        for (const [x, y, wide, high, turns, much] of [[62, -34, 120, 15, 1, 0.95], [96, -58, 96, 13, 2, 0.85], [26, -20, 130, 9, 1, 0.95], [70, -74, 70, 10, 3, 0.7]] as const) haze(g, x + (1 - mist) * 60 * Math.sign(x - 60) + 16 * often(turns, y), y, wide, high, 0, veil, much * mist);
        haze(g, -120 + 40 * often(1), -18, 120, 6, 0, veil, light ? 0.8 : 0.5);
        haze(g, 150 + 26 * often(1, 2), -14, 80, 5, 0, veil, light ? 0.75 : 0.45);
        // On this side a jetty, and a boat that somebody has tied up.
        for (const x of [-196, -160, -124, -84]) line(g, woodDark, 3.4, `M${x} 1V-13`);
        fill(g, wood, "M-210 -11.6H-74V-8.4H-210Z");
        line(g, woodDark, 0.8, "M-190 -11.4V-8.6M-170 -11.4V-8.6M-150 -11.4V-8.6M-130 -11.4V-8.6M-110 -11.4V-8.6M-92 -11.4V-8.6");
        line(g, woodDark, 4, "M-78 1V-21");
        const rocks = 0.022 * often(12);
        const rises = 0.6 * often(16, 1);
        line(g, rim, 1, `M-78 -17Q-70 -8 ${-57} ${-9 + rises - 28 * rocks}`);
        at(g, -28, -1 + rises, rocks, 1, () => {
          line(g, woodDark, 1.8, "M-8 -9L16 -17");
          fill(g, hullDark, "M-31 -11Q0 -5.6 31 -11L27 -7H-27Z");
          fill(g, hull, "M-32 -11Q0 -4.6 32 -11Q28 1 18 2.4H-18Q-28 1 -32 -11Z");
          line(g, rim, 1.8, "M-32 -11Q0 -4.6 32 -11");
          fill(g, wood, "M14 -18.6Q22 -21 24.6 -18.4Q22 -15 14.6 -15.8Z");
        });
        lantern(g, -90, -11.6, false);
        if (!light) haze(g, -88, -1, 50, 4, 0, "rgb(252,204,126)", 0.3);
      },
    },
  };
};
