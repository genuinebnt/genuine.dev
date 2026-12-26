import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { blinks } from "../../small";
import { workday } from "./workday";

/** Where she stands, how far in front of her the bean has come up, how far above her feet the belly of a cow is, and how much higher the stalk lifts it. */
const [COW, BEFORE, LEGS, HIGH] = [126, 38, 13, 43];
/** How far to the right the stable stands, and where the milking stool. */
const [STABLE, STOOL] = [56, 173];
/** Seconds of every twenty: bite by bite she comes down, stands in the grass for a moment, and the next leaf is under her. */
const [BITE, BITES, GROWS, UP] = [1.5, 9, 15.6, 3.4];

/** One series: what comes about bit by bit. Overnight a bean has come up beside the cow, and has lifted her on its largest leaf. She is higher than the roof of the stable and has not noticed. She chews, and what she chews is the stalk. */
export const cowGoesUp: MakeOwnPage = (look) => {
  const { inks, wash, edge, soft, dark, white, whiteDark, inked, limb, inside, ground, grass, pale, near, behind } = workday(look);
  const [green, greenDark, greenLight] = [wash([116, 158, 92], 0.94), wash([78, 122, 76], 0.94), wash([164, 194, 120], 0.94)];
  const [patch, pink, hoof, horn, bell] = [wash([150, 96, 66], 0.94), wash([232, 170, 154], 0.96), wash([112, 86, 68]), wash([226, 210, 176]), wash(inks.gold, 0.96)];
  const [plank, plankDark, straw, strawDark] = [wash([178, 134, 92], 0.8), wash([134, 96, 66], 0.8), wash([222, 188, 116], 0.86), wash([190, 150, 84], 0.86)];

  /** A bean leaf that grows out of 0, 0 to the right, `long` long. */
  const leaf = (g: Pen, long: number, colour = green) =>
    at(g, 0, 0, 0, long / 20, () => {
      inked(g, colour, "M0 0C3 -8 11 -9.4 21 -1.4C14 6 5 6.4 0 0Z", (0.9 * 20) / long);
      line(g, soft, (0.6 * 20) / long, "M1 0Q9 -1.6 17 -1.4M7 -.8L10 -4.4M7 -.8L10.6 2.4M12 -1.4L14 -3.8M12 -1.2L14.4 1.4");
    });
  /** A leg from the hip or the shoulder at 0, 0. It grows out of the belly without a seam. Of a near one one sees at its `inner` side how far up it goes. */
  const leg = (g: Pen, colour: string, inner: -1 | 0 | 1) => {
    fill(g, colour, "M-5 1L-3.8 3.4Q-3.4 5.6 -2.1 8.6L-1.9 14H2.1L2.3 8.8Q3.2 6 4 3.2L5.4 1Z");
    line(g, edge, 0.9, "M-3.8 3.4Q-3.4 5.6 -2.1 8.6L-1.9 13.4M4 3.2Q3.2 6 2.3 8.8L2.1 13.4");
    if (inner) line(g, soft, 0.8, inner < 0 ? "M-3.8 3.4Q-5.4 -1 -3 -6" : "M4 3.2Q5.8 -1 3.6 -6");
    inked(g, hoof, "M-2.3 13.2H2.5L2.9 16.8H-3Z", 0.7);
  };
  /** The leaf that carries her, seen from a little above, so that there is room on it for four hooves. It comes out of the stalk before her, hangs down in the middle where she stands and goes up again to its tip; `wide` from 0 to 1. */
  const tray = (g: Pen, wide: number) => {
    const y = (at: number) => (13 + (at - 13) * wide).toFixed(2);
    const [far, near] = [`M${-BEFORE} ${y(9)}C-32 ${y(1.6)} -16 ${y(4)} 0 ${y(6.4)}C14 ${y(7.4)} 26 ${y(5)} 34 ${y(-2)}`, `C32 ${y(9)} 21 ${y(20)} 2 ${y(20.6)}C-16 ${y(21)} -33 ${y(18)} ${-BEFORE} ${y(9)}Z`];
    // Its edge before us is turned down a little, and one sees that it is thick.
    inked(g, greenDark, `${far}C33 ${y(12)} 21 ${y(23.4)} 2 ${y(24)}C-17 ${y(24)} -34 ${y(20)} ${-BEFORE} ${y(9)}Z`);
    inked(g, greenLight, far + near);
    g.save();
    g.clip(new Path2D(far + near));
    line(g, green, 1.6, `M${-BEFORE} ${y(9)}C-20 ${y(12.4)} 12 ${y(15.6)} 34 ${y(-2)}`);
    line(g, green, 0.9, `M-26 ${y(11)}Q-22 ${y(7)} -15 ${y(4)}M-10 ${y(12.8)}Q-5 ${y(9.6)} 3 ${y(6)}M7 ${y(12.4)}Q12 ${y(9.4)} 20 ${y(6)}M-28 ${y(11)}Q-22 ${y(15)} -13 ${y(20)}M-12 ${y(12.8)}Q-5 ${y(16)} 3 ${y(21)}M6 ${y(12.6)}Q12 ${y(14)} 18 ${y(18)}M20 ${y(8.6)}Q26 ${y(9)} 30 ${y(9)}`);
    // Where she stands it gives way.
    for (const [x, at] of [[-6.6, 10.6], [9.4, 10.6], [-12.4, 13.8], [15, 13.8]] as const) oval(g, green, x, Number(y(at)), 5, 1.7 * wide);
    g.restore();
  };
  /** The head looks to the left, its neck at 0, 0. */
  const cowHead = (g: Pen, jaw: number, open: number, ears: number) => {
    line(g, edge, 3.2, "M-11 -11.6Q-14 -14.4 -13 -18M-3 -13Q-1 -16 -2.8 -19");
    line(g, horn, 1.8, "M-11 -11.6Q-14 -14.4 -13 -18M-3 -13Q-1 -16 -2.8 -19");
    at(g, -1.4, -9.6, 0.3 + 0.5 * ears, 1, () => { inked(g, white, "M0 -1.6Q6 -4.6 9.4 -1Q6 2.6 0 1.6Z"); line(g, pink, 1.4, "M2.4 0L6.4 -.8"); });
    inked(g, white, "M2 -2.4C2 -9 -1.4 -13.6 -7 -13.4C-12.6 -13.2 -14.6 -9 -14.6 -4L-14 3Q-8 6.6 -3 3.6Z");
    fill(g, patch, "M-1.2 -11.6C2 -9 2 -4 1 -.4Q-4.4 -1.4 -5.4 -6Q-5.2 -10.6 -1.2 -11.6Z");
    at(g, jaw, 0.7 * Math.abs(jaw), 0, 1, () => {
      inked(g, pink, "M-15.8 0Q-16.6 7.4 -9.4 7.8Q-2.4 7.6 -3 1Q-9 -3 -15.8 0Z");
      oval(g, dark, -12.6, 2.6, 0.9, 1.2);
      oval(g, dark, -7.6, 2.8, 0.9, 1.2);
      line(g, dark, 0.7, "M-12.6 5.6Q-9.4 7 -6 5.4");
    });
    for (const x of [-11.6, -4.4]) {
      if (open > 0.3) {
        oval(g, dark, x, -5.6, 1.5, 1.7 * open);
        oval(g, "#ffffff", x - 0.4, -6.2, 0.45);
        // Heavy lids: nothing in the world can worry her.
        fill(g, x < -8 ? white : patch, `M${x - 2.1} -6.2Q${x} -8.2 ${x + 2.1} -6.2V-8.4H${x - 2.1}Z`);
        line(g, dark, 0.7, `M${x - 2} -5.8Q${x} -7.6 ${x + 2} -5.8`);
      } else line(g, dark, 0.8, `M${x - 1.7} -5.8q1.7 1.3 3.4 0`);
    }
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          fill(g, pale, "M-330 0V-30Q-270 -52 -210 -40Q-150 -26 -96 -22Q-30 -18 40 -22Q120 -28 172 -44Q204 -52 230 -46V0Z");
          fill(g, near, "M-206 -20V-33L-194 -43L-182 -33V-20ZM-176 -18V-29H-181L-164 -42H-140L-128 -29H-132V-18Z");
          fill(g, near, "M-330 0V-14Q-230 -24 -150 -20Q-60 -14 20 -12Q130 -12 230 -18V0Z");
        });
        ground(g);
        // The stable she lives in.
        at(g, STABLE, 0, 0, 1, () => {
          inked(g, plank, "M-46 .4V-23H10V.4Z");
          line(g, soft, 0.6, "M-39 0V-23M-32 0V-23M-5 0V-23M2 0V-23");
          fill(g, dark, "M-27 .4V-18Q-18.6 -21 -10 -18V.4Z");
          inked(g, plankDark, "M-27 .4V-9H-10V.4Z");
          line(g, soft, 0.8, "M-18.6 -9V0M-26 -4.4H-11");
          const roof = "M-53 -21Q-46 -32 -39 -41Q-18 -44 4 -41Q11 -32 17 -21Q-18 -25 -53 -21Z";
          inked(g, straw, roof);
          inside(g, roof, () => line(g, strawDark, 0.8, "M-46 -22L-37 -40M-38 -22L-30 -41M-29 -23L-24 -42M-20 -23V-42M-11 -23L-13 -42M-2 -22L-7 -42M7 -21L-1 -41M-34 -30L-32 -34M3 -28L1 -33M-16 -30V-35"));
          line(g, edge, 1.6, "M-39 -41.4Q-18 -44.6 4 -41.4");
        });
        // Somebody wanted to milk her.
        for (const [x, lean] of [[-6, -2], [6, 2], [0, 0]] as const) limb(g, plankDark, 2, `M${STOOL + x * 0.7} -9L${STOOL + x + lean * 0.4} -.4`);
        inked(g, plank, `M${STOOL - 9} -12.4Q${STOOL} -13.8 ${STOOL + 9} -12.4V-9.4Q${STOOL} -8.2 ${STOOL - 9} -9.4Z`, 0.8);
        line(g, edge, 0.9, `M${STOOL + 12.4} -11Q${STOOL + 19} -21 ${STOOL + 25.6} -11`);
        inked(g, wash([176, 184, 192], 0.94), `M${STOOL + 12} -11.4H${STOOL + 26}L${STOOL + 24} .6H${STOOL + 14}Z`, 0.8);
        line(g, soft, 0.7, `M${STOOL + 12.6} -8.4H${STOOL + 25.4}M${STOOL + 13.6} -2.4H${STOOL + 24.4}`);
        grass(g, -20, 0.6, 14, 4);
        grass(g, 216, 0.6, 16, 9);
        grass(g, 82, 0.6, 14, 6);
      },
      moves: (g, t) => {
        const since = t % 20;
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => {
          const x = -330 + ((t / 60 + 0.36) % 1) * 640;
          fill(g, pale, `M${x} -74Q${x + 2} -82 ${x + 14} -81Q${x + 20} -92 ${x + 34} -87Q${x + 46} -88 ${x + 48} -79Q${x + 60} -78 ${x + 60} -73Z`);
        });
        const eaten = Math.min(BITES, Math.floor(since / BITE) + smooth(((since % BITE) - 1.1) / 0.4)) / BITES;
        const grown = smooth((since - GROWS) / UP);
        const high = since < GROWS ? 1 - eaten : grown + 0.05 * Math.sin(grown * Math.PI);
        const [sways, rests] = [1.6 * often(7) * high, 0.5 * often(12)];
        const belly = -LEGS - HIGH * high + rests * Math.min(1, high * 4);
        // The stalk goes up in windings, and its leaves go up with it.
        const up = (k: number) => [COW - BEFORE + 5 * Math.sin(k * 6.6) * (0.4 + 0.6 * high) + sways * k * k, (belly + 9) * k] as const;
        const stalk = `M${Array.from({ length: 21 }, (_, i) => up(i / 20).join(" ")).join("L")}`;
        const leaves = [[0.2, -1, 12], [0.36, 1, 17], [0.54, -1, 14], [0.7, 1, 18]] as const;
        for (const [k, side, long] of leaves) {
          const [x, y] = up(k);
          at(g, x, y, 0, 1, () => { g.scale(side, 1); g.rotate(-0.24 + 0.09 * often(14, k * 9)); leaf(g, 0.1 + long * smooth(high * 2.4), k > 0.5 ? greenLight : green); });
        }
        limb(g, greenDark, 4.4, stalk);
        line(g, greenLight, 0.9, stalk);
        const [topX] = up(1);
        const cowX = topX + BEFORE;
        const jaw = Math.sin((t / 60) * TAU * 80);
        const nods = 1.4 * smooth(((since % BITE) - 1) / 0.2) * (1 - smooth(((since % BITE) - 1.2) / 0.3)) * (since < BITE * BITES ? 1 : 0);
        at(g, cowX, belly, 0.012 * often(7, 0.6), 1, () => {
          // Down in the grass it lies flat, and is gone.
          const held = smooth(high * 3.6);
          if (held > 0.01) {
            g.save();
            g.globalAlpha = smooth(held * 6);
            tray(g, held);
            g.restore();
          }
          for (const x of [-6.6, 9.4]) at(g, x, -6.6, 0, 1, () => leg(g, whiteDark, 0));
          // The end of the stalk goes on up into her mouth, and with every bite a leaf on it comes nearer.
          const [from, to] = since < GROWS ? [smooth((since - GROWS + 1.4) / 1.2), 1] : [0, smooth(grown * 1.5)];
          const bobs = 0.8 * often(16);
          const thin = (k: number) => [-BEFORE - 7 * Math.sin(k * Math.PI) + 2.6 * k, 9 - 17.6 * k + bobs * Math.sin(k * Math.PI)] as const;
          if (to - from > 0.02) {
            const path = `M${Array.from({ length: 11 }, (_, i) => thin(from + ((to - from) * i) / 10).join(" ")).join("L")}`;
            limb(g, greenDark, 2.6, path);
            for (const late of [0, 0.5]) {
              const k = 0.9 * (((eaten * BITES) / 3 + late) % 1);
              const [x, y] = thin(k);
              const long = 10 * smooth(k / 0.2) * smooth((0.9 - k) / 0.14) * smooth((to - k) / 0.1) * smooth((k - from) / 0.1 + 1);
              if (long > 0.2) at(g, x, y, late ? 3.5 : 2.6, 1, () => leaf(g, long, greenLight));
            }
          }
          at(g, 21, -15, 0.2 + 0.24 * often(13), 1, () => { line(g, edge, 2, "M0 0Q6 4 5 13"); line(g, whiteDark, 0.9, "M0 0Q6 4 5 13"); inked(g, patch, "M5 11.4Q8 15 5.4 19Q2 16 5 11.4Z", 0.7); });
          const body = "M-20 -13C-20 -20 -12 -21 0 -20.4C12 -20 21 -21 22.6 -13C23.4 -6 21 .6 14 1Q-2 2.6 -13 .6Q-20 -2 -20 -13Z";
          inked(g, white, body);
          inside(g, body, () => { fill(g, patch, "M-6 -22C-9 -12 0 -9 5 -12C10 -15 7 -22 6 -23ZM15 -22C12 -12 16 -5 25 -4V-22ZM-14 3C-13 -4 -5 -5 -3 3Z"); line(g, soft, 0.6, "M-4 -.4Q3 -1 8 -1.6"); });
          inked(g, pink, "M5 1.4Q6 5.4 10 5.2Q13.4 5 13.4 .8Z", 0.7);
          for (const [x, inner] of [[-12.4, 1], [15, -1]] as const) at(g, x, -3.4, 0, 1, () => leg(g, white, inner));
          at(g, -18, -14, 0.05 * often(9) + 0.1 * nods, 1, () => {
            fill(g, white, "M5 -5Q-4 -8 -7 -3Q-6 6 5 8.4Z");
            line(g, edge, 0.9, "M3 -5.4Q-4 -8 -7 -3Q-6 6 3 8");
            at(g, -3.4, 6, 0.24 * often(26), 1, () => { inked(g, bell, "M-2.6 4.6Q-2.4 0 0 0Q2.4 0 2.6 4.6Z", 0.7); oval(g, dark, 0, 5.2, 0.9); });
            line(g, patch, 1.6, "M-7 2Q-3 6.6 4 6.4");
            at(g, -3.6, -4 + nods, 0, 1, () => {
              cowHead(g, jaw * 0.9, blinks(t, 9.6) * blinks(t, 17), 0.4 * often(17) + 0.4 * often(41));
            });
          });
        });
      },
    },
  };
};
