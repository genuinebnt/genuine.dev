import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { TAU, smooth } from "../../look";
import { oval } from "../../oval";
import { mix } from "../../paint";
import { at, fill, line } from "../../pen";
import { blinks, momentOf } from "../../small";
import { quietWood } from "./quietWood";

/** The book lies on the floor: its two ends, and how thick it is. The leaves are between its two halves. */
const [FROM, TO, THICK, LEAVES] = [-22, 70, 28, -13];
const [GIRL, LAMP] = [22, 90];
/** The first and the last letters, where a thumb finds them. */
const LETTERS = [[-13, "A"], [-1, "B"], [47, "Y"], [59, "Z"]] as const;
/** Seconds of every twenty at which she jumps up and comes down again, as heavy as she can. */
const JUMPS = [2.6, 4.2, 5.8];
const LONG = 0.7;
/** How long each half of her arms is. */
const ARM = 10.4;

/** Glossary: the thickest dictionary in the house. One can look up words in it, and one can press leaves in it, if somebody sits on it who is heavy enough. */
export const pressedFlat: MakeOwnPage = (look) => {
  const { light, ground, shine, glass, maple, oak, pick, ink, pale, near, dusk, behind, woodDark, skinOf, hairOf, face, warmEdge } = quietWood(look);
  const own = skinOf("tan");
  const hair = hairOf([48, 38, 46]);
  const [cover, coverDark, gold] = [ink(0.92, 0.64, [52, 104, 106]), ink(0.94, 0.5, [32, 72, 76]), ink(0.96, 0.8, [232, 180, 78])];
  const [pages, pagesDark] = [pick("#fbf3e2", "#cfc5b2"), pick("#dccfb4", "#978c78")];
  const [dress, dressDark, tights] = [ink(0.94, 0.7, [214, 86, 62]), ink(0.94, 0.56, [166, 54, 42]), ink(0.88, 0.62, [92, 102, 146])];
  const inks = [ink(0.94, 0.78, [226, 150, 52]), ink(0.94, 0.74, [196, 66, 48]), ink(0.94, 0.78, [214, 178, 76])];

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          // The bookcase with its ladder, and a window.
          fill(g, pale, "M-206 0V-88H-96V0Z");
          for (const [y, books] of [[-64, [-200, -190, -182, -170, -146, -138, -126, -112]], [-38, [-198, -186, -160, -152, -142, -130, -120, -108]], [-12, [-200, -188, -178, -168, -156, -124, -114, -104]]] as const) {
            fill(g, near, `M-206 ${y}H-96V${y + 2.6}H-206Z`);
            books.forEach((x, i) => fill(g, near, `M${x} ${y}V${y - 14 - ((i * 5) % 6)}H${x + 5 + (i % 3)}V${y}Z`));
          }
          line(g, near, 2, "M-122 0L-104 -84M-108 0L-94 -84M-119.6 -12H-106M-117 -24H-104M-114.4 -36H-102M-111.8 -48H-100M-109.2 -60H-98M-106.8 -72H-96");
          const pane = "M152 -82H204V-34H152Z";
          fill(g, pale, pane);
          dusk(g, pane, [-82, -34]);
          line(g, near, 3, `${pane}M178 -82V-34M152 -58H204`);
          fill(g, near, "M146 -34H210V-30H146Z");
        }, [-330, 316]);
        ground(g, light ? [200, 170, 140] : [100, 80, 66]);
        // The lamp for reading beside it.
        shine(g, LAMP, -48, 62);
        line(g, woodDark, 2, `M${LAMP} 0V-54`);
        fill(g, woodDark, `M${LAMP - 9} 1Q${LAMP} -5 ${LAMP + 9} 1Z`);
        fill(g, light ? glass(ink(0.8, 0.6, [240, 204, 128]), "#ffe2a4") : "#ffe2a4", `M${LAMP - 13} -50L${LAMP - 8} -68H${LAMP + 8}L${LAMP + 13} -50Z`);
      },
      moves: (g, t) => {
        const since = t % 20;
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => {
          // A bare branch before the window.
          g.save();
          g.clip(new Path2D("M152 -82H204V-34H152Z"));
          at(g, 210, -40, 0.05 * often(7) + 0.03 * often(11, 1), 1, () => line(g, near, 1.8, "M0 0Q-20 -14 -46 -20M-20 -11Q-26 -24 -38 -30M-34 -17Q-42 -12 -52 -12"));
          g.restore();
        }, [-330, 316]);
        const jump = Math.max(...JUMPS.map((when) => { const k = (since - when) / LONG; return k > 0 && k < 1 ? 4 * k * (1 - k) : 0; }));
        /** How much the upper half gives way when she has come down. */
        const gives = JUMPS.reduce((sum, when) => { const ago = since - when - LONG; return ago > 0 && ago < 1.4 ? sum + 1.4 * Math.exp(-ago * 4) * Math.sin(ago * 14) : sum; }, 0);
        const top = -THICK + 1.6 * gives;
        const crouches = Math.max(...JUMPS.map((when) => momentOf(since, [when - 0.32], 0.1, 0.18)));
        const throws = momentOf(since, JUMPS.map((when) => when - 0.1), LONG + 0.2, 0.26);
        // The leaves between its two halves: only their tips look out, and a stalk.
        const flaps = 0.12 * gives + 0.02 * often(13);
        maple(g, FROM + 0.6, LEAVES + 0.8, -1.75 + flaps, 18, inks[1], 0.8);
        line(g, inks[2], 1, `M${FROM + 2} ${LEAVES}Q${FROM - 4} ${LEAVES - 1 + 8 * flaps} ${FROM - 7} ${LEAVES + 2 + 12 * flaps}`);
        // The lower half of the book.
        fill(g, coverDark, `M${FROM - 3} 1V-2.6H${TO + 2}V1Z`);
        fill(g, pages, `M${FROM} -2.4H${TO}V${LEAVES}H${FROM}Z`);
        line(g, pagesDark, 0.6, `M${FROM} -5H${TO}M${FROM} -7.6H${TO}M${FROM} -10.2H${TO}`);
        maple(g, -1, LEAVES - 1.6, 3, 18, inks[0], 0.9);
        oak(g, 35, LEAVES - 7, 1.5, 14, inks[2]);
        maple(g, 53, LEAVES - 1.2, 3.4, 17, inks[1], 0.9);
        // The upper half, and its cover with the letters on the back.
        fill(g, pages, `M${FROM} ${LEAVES}H${TO}V${top + 3}H${FROM}Z`);
        line(g, pagesDark, 0.6, `M${FROM} ${LEAVES}H${TO}M${FROM} ${LEAVES - 3}H${TO}M${FROM} ${LEAVES - 6}H${TO}M${FROM} ${LEAVES - 8.6 + 0.8 * gives}H${TO}`);
        g.font = "700 6px ui-sans-serif, system-ui, sans-serif";
        g.textAlign = "center";
        for (const [x, letter] of LETTERS) {
          fill(g, coverDark, `M${x - 4.4} ${top + 3}H${x + 4.4}Q${x + 4.4} ${top + 11.4} ${x} ${top + 11.4}Q${x - 4.4} ${top + 11.4} ${x - 4.4} ${top + 3}Z`);
          g.fillStyle = gold;
          g.fillText(letter, x, top + 9);
        }
        fill(g, cover, `M${FROM - 3} ${top + 3.4}V${top}H${TO + 2}V${top + 3.4}Z`);
        fill(g, cover, `M${TO - 1} 1H${TO + 3}Q${TO + 8} ${top / 2} ${TO + 3} ${top}H${TO - 1}Z`);
        line(g, gold, 1.4, `M${TO + 1.4} ${top + 5}Q${TO + 4} ${top + 5} ${TO + 5} ${top + 5.6}M${TO + 1.4} -4.4Q${TO + 4} -4.4 ${TO + 5} -5`);
        const checks = momentOf(since, [7.6, 15.8], 3.2, 0.5);
        const y = top - 13 * jump + 1.4 * crouches;
        at(g, GIRL, y, -0.12 * checks, 1, () => {
          const swing = (late: number) => 0.24 * often(24, late) * (1 - jump) + 0.5 * jump;
          for (const [x, late] of [[-5, 0], [5.4, 2.2]] as const) at(g, x, -2, swing(late) * (x < 0 ? 1 : -1), 1, () => {
            line(g, tights, 5.6, "M0 0V13");
            fill(g, ink(0.9, 0.56, [118, 72, 60]), "M-3.4 11.4H3.4V14.4Q3.8 18.6 0 18.6Q-3.8 18.6 -3.4 14.4Z");
          });
          fill(g, dress, "M-12 .6C-11.4 -8 -8.4 -18 -5 -20.6Q0 -22.6 5 -20.6C8.4 -18 11.4 -8 12 .6Q0 4.4 -12 .6Z");
          line(g, dressDark, 0.9, "M-5 -3Q-4.4 -8 -3 -11M5 -3Q4.4 -8 3 -11");
          // She holds on to the edge, or throws both arms up.
          for (const side of [-1, 1]) {
            const [hx, hy] = mix([side * 13.4, 0.4], [side * 18.4, -32.4], throws);
            const [ex, ey] = elbow([side * 6, -18.4], [hx, hy], ARM, [side, 0.4]);
            const [wx, wy] = [hx + (ex - hx) * 0.2, hy + (ey - hy) * 0.2];
            line(g, dressDark, 5.4, `M${side * 6} -18.4L${ex} ${ey}L${wx} ${wy}`);
            line(g, dress, 4.4, `M${side * 6} -18.4L${ex} ${ey}L${wx} ${wy}`);
            oval(g, own.skin, hx, hy, 2.6);
          }
          const strains = momentOf(since, [JUMPS[0] - 0.4], JUMPS[2] - JUMPS[0] + 1.3, 0.3);
          at(g, 0, -30 + 0.4 * often(15) + crouches, -0.16 * checks, 1, () => {
            const turn = -0.75 * checks + 0.12 * often(3);
            for (const side of [-1, 1]) at(g, side * 9 - turn * 2, 1.4, side * (-0.3 - 0.4 * jump), 1, () => {
              line(g, hair, 4, "M0 0V10");
              line(g, gold, 2.4, "M-1.4 6.6H1.4");
            });
            oval(g, hair, -turn * 1.8, -1.6, 10, 9.6);
            face(g, own, hair, { turn, down: 0.2 + 1.7 * checks, open: strains > 0.5 ? 0 : blinks(t, 12), lift: 0.3 + 0.6 * checks - 0.5 * strains, smile: 1.2 - 1.6 * strains, blush: 0.7 * strains, r: 1.6 });
            at(g, -turn * 1.7, 0, 0, 1, () => fill(g, hair, "M-9.4 1C-10.8 -8 -7 -11.8 0 -11.8C7 -11.8 10.8 -8 9.4 1Q8.6 -3.6 6 -4.4Q0 -5.6 -6 -4.4Q-8.6 -3.6 -9.4 1Z"));
            warmEdge(g, 1, 9.6, 9.4, -1.8);
          });
        });
        // What comes out of a book that nobody has opened for years.
        for (const when of JUMPS) {
          const k = (since - when - LONG) / 1.5;
          if (k > 0 && k < 1) for (const side of [-1, 1]) { g.globalAlpha = 0.6 * (1 - smooth(k)); oval(g, pagesDark, side < 0 ? FROM - 8 - 12 * k : TO + 10 + 10 * k, LEAVES - 3 * k, 2 + 4 * k, 1.4 + 2.4 * k); }
        }
        g.globalAlpha = 1;
      },
    },
  };
};
