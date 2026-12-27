import type { MakeOwnPage } from "../../costume";
import { TAU, haze, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { blinks, momentOf } from "../../small";
import { drawn, softly, workday, type Place } from "./workday";

/** The middle of the knot, and the seconds of every twenty: they pull, they rest, one loop comes out with great care, they breathe again, and it is back in. */
const KNOT: Place = [36, -35];
const [PULLS, REST, OUT, BACK] = [2.2, 7, 9, 14.6];
type Neck = { way: readonly Place[]; cuts: readonly number[]; layers: readonly number[]; free: number };
/**
 * Each neck from the water to its head. It goes over one of the others and under the next: `cuts` says where it changes from the one to the other, counted in its
 * places, and `layers` how far in front each piece is; 0 goes under. `free` is the place of the loop that comes out.
 */
const NECKS: readonly Neck[] = [
  { way: [[5, 4], [5, -9], [19, -18.5], [46, -25.5], [65, -35], [58, -51], [32, -51], [9, -41], [-15, -46], [-22, -58]], cuts: [2.45, 3.2, 5.2, 5.78, 6.75], layers: [2, 0, 5, 0, 8, 0], free: 5 },
  { way: [[35, 5], [32, -6], [17, -10], [4, -18], [11, -29], [31, -33], [50, -40], [47, -54], [38, -60], [36, -65]], cuts: [3.4, 5.16, 6.4], layers: [0, 7, 0, 10], free: 4 },
  { way: [[65, 4], [65, -10], [53, -19.5], [27, -27.5], [1, -37], [7, -52], [30, -50], [49, -37], [73, -37], [92, -47], [95, -58]], cuts: [3.3, 3.92, 5.05, 6.2, 7.6], layers: [6, 0, 9, 0, 1, 0], free: 5 },
];
/** So many small steps from one of these places to the next. */
const STEPS = 20;

/** Graph: all of it hangs together. The water dragon has three heads on three long necks, and they have got into a knot. Each looks at the next one: that was you. */
export const threeHeadsOneKnot: MakeOwnPage = (look) => {
  const { light, ink, wash, edge, soft, dark, white, inked, round, pale, near, behind } = workday(look);
  /** Each neck has a green of its own, or nobody could follow it through the knot. */
  const scales = [wash([92, 152, 128], 0.92), wash([128, 172, 116], 0.92), wash([70, 134, 138], 0.92)];
  const [scale, belly, fin, finDark] = [wash([92, 152, 128], 0.92), wash([206, 220, 176], 0.94), wash([222, 146, 92], 0.92), wash([176, 100, 66], 0.9)];
  const [water, glint, pink] = [light ? [150, 186, 200] : [44, 68, 86], ink(0.34, 0.5, light ? [84, 128, 156] : [160, 194, 214]), wash([226, 150, 130], 0.9)] as const;

  type Mood = { eyes: number; looks: number; squints?: number; mouth: number; ears: number };
  /** A head that looks to the right, its neck at 0, 0: as mild as that of a cow. */
  const head = (g: Pen, skin: string, { eyes: open, looks, squints = 0, mouth, ears }: Mood) => {
    for (const [x, y, turn] of [[-7.4, -6.6, -0.5], [-3, -9.4, -0.1]] as const) at(g, x, y, turn + 0.3 * ears, 1, () => { inked(g, fin, "M-2.6 1C-6 -4 -6.4 -9 -4 -13Q1.6 -8 3 0Z", 0.8); line(g, finDark, 0.6, "M-.6 -1.4L-3.4 -8.6"); });
    inked(g, skin, "M-9 5C-12 -3 -8.6 -11 0 -11.4C5.6 -11.6 9 -8.4 10.6 -4.6C16 -5.6 20.6 -2.8 20.4 1.6C20.2 6.4 15 8.4 8 8C2 8.6 -6 9.4 -9 5Z");
    fill(g, belly, "M4 7.6C6 3 13 1.6 19.8 3.4C18.4 7 13.4 8 8 7.7Z");
    line(g, dark, 0.9, `M5.4 ${4.4 - 0.6 * mouth}Q11 ${5 + 2.4 * mouth} 17.4 ${3.2 - 0.6 * mouth}`);
    oval(g, dark, 17.6, -1.4, 0.9, 1.1);
    oval(g, dark, 14, -1.8, 0.9, 1.1);
    oval(g, pink, 2.4, 1.8, 2.4, 1.5);
    for (const [x, side] of [[-1.6, 1], [6, -1]] as const) {
      if (open < 0.3) { line(g, dark, 0.9, `M${x - 2.4} -4q2.4 1.6 4.8 0`); continue; }
      round(g, white, x, -5, 3, 3.4 * open, 0, 0.7);
      oval(g, dark, x + 1.2 * looks * (1 - squints) + 1.5 * side * squints, -4.8 + 0.6 * squints, 1.5, 1.7 * open);
      oval(g, "#ffffff", x + 1.2 * looks * (1 - squints) + 1.5 * side * squints + 0.4, -5.6 + 0.6 * squints, 0.45);
    }
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          fill(g, pale, "M-330 0V-26Q-270 -40 -214 -30Q-160 -22 -110 -26Q-60 -30 -10 -22V0ZM100 0V-20Q150 -32 230 -26V0Z");
          // The bridge has lost its middle.
          fill(g, near, "M-330 -32H-108L-104 -27L-109 -22L-106 -17H-112V0H-124V-8Q-124 -21 -140 -21T-156 -8V0H-170V-8Q-170 -21 -186 -21T-202 -8V0H-216V-8Q-216 -21 -232 -21T-248 -8V0H-330Z");
          fill(g, near, "M230 -32H152L156 -26L150 -21L154 -16L152 0H166V-8Q166 -21 182 -21T198 -8V0H212V-8Q212 -20 230 -21Z");
          fill(g, near, "M-92 0L-90 -6L-82 -8L-76 0ZM128 0L132 -5L139 -4L141 0Z");
        });
        // The lake.
        const across = g.createLinearGradient(-480, 0, 230, 0);
        for (const [share, much] of [[0, 0], [0.4, 0.5], [0.85, 0.72], [1, 0.4]] as const) across.addColorStop(share, `rgba(${water},${much})`);
        fill(g, across, "M-480 1V-5Q-200 -8 0 -7.4T230 -6V1Z");
      },
      moves: (g, t) => {
        const since = t % 20;
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => {
          for (const [x, y, late] of [[-190, -10, 0], [-60, -15, 2], [150, -11, 4]] as const) haze(g, x + 26 * often(1, late), y, 66, 5, 0, light ? "rgb(255,255,255)" : "rgb(120,140,150)", light ? 0.75 : 0.14);
        });
        const pulls = momentOf(since, [PULLS], REST - PULLS - 1, 0.7);
        const out = smooth((since - OUT) / 2.2) * (1 - smooth((since - BACK) / 1.4));
        const relief = momentOf(since, [OUT + 1.8], BACK - OUT - 2.6, 0.5);
        const breath = often(12);
        const strains = pulls * Math.sin(t * TAU * 1.5) * 0.5;
        // It is one beast: three necks, one back, and its tail.
        inked(g, scale, `M-66 1C-62 ${-15 - breath} -46 ${-21 - breath} -28 ${-18 - breath}C-14 ${-15 - breath} -8 -6 -6 1Z`);
        for (const [x, y] of [[-55, -13.6], [-45, -18], [-34, -18.8], [-23, -16]] as const) inked(g, fin, `M${x - 4} ${y + 1.6 - breath}Q${x - 1} ${y - 6 - breath} ${x + 3.4} ${y - 7 - breath}Q${x + 2.4} ${y - 2 - breath} ${x + 4.4} ${y + 1 - breath}Z`, 0.8);
        at(g, -92, 0, 0.12 * often(9) + 0.1 * pulls, 1, () => { inked(g, scale, "M-6 1C-8 -8 -6 -15 2 -20C-1 -12 1 -6 8 1Z"); inked(g, fin, "M1 -17C-5 -20 -6 -26 -4 -30Q1 -29 3.4 -25Q8 -28 12 -26Q11 -20 4 -17Z", 0.8); });

        const ways = NECKS.map(({ way, free }, which) => {
          const [tight, loose] = [0.13 * pulls, which === 0 ? out : 0];
          const last = way.length - 1;
          return softly(way.map(([x, y], i): Place => {
            // The knot gets smaller, and the heads go away from it.
            const inKnot = i > 1 && i < last - 1;
            const share = inKnot ? tight - 0.05 * relief : 0;
            const comes = Math.max(0, 1 - Math.abs(i - free) / 1.6) * loose;
            const [goes, side] = [i >= last - 1 ? 1 : 0, which - 1];
            return [
              x + (KNOT[0] - x) * share + 13 * comes + goes * (side * (5 * pulls - 3 * relief) + 0.9 * often(7, which * 2) + strains) + (inKnot ? strains * 0.6 : 0),
              y + (KNOT[1] - y) * share - 9 * comes + goes * (which === 1 ? -2.4 * pulls : 1.6 * pulls) + goes * 1.1 * often(12, which * 1.4) + 0.8 * breath * (i > 1 ? 1 : 0),
            ];
          }), STEPS);
        });
        const pieces = ways.flatMap((points, which) => {
          const { way, cuts, layers } = NECKS[which];
          const ends = [0, ...cuts, way.length - 1].map((place) => Math.round(place * STEPS));
          return ends.slice(1).map((to, n) => ({ which, layer: layers[n], from: ends[n], to, points }));
        }).sort((a, b) => a.layer - b.layer);
        /** A stroke that ends where it ends, for the next piece goes on from there. */
        const band = (colour: string, wide: number, places: readonly Place[]) => {
          g.strokeStyle = colour;
          g.lineWidth = wide;
          g.lineCap = "butt";
          g.lineJoin = "round";
          g.stroke(new Path2D(drawn(places)));
        };
        for (const { which, from, to, points } of pieces) {
          const wide = 8.6;
          const longer = points.slice(Math.max(0, from - 3), to + 4);
          band(edge, wide + 1.8, points.slice(Math.max(0, from - 1), to + 2));
          band(scales[which], wide, longer);
          // The pale scales of its throat, and the rings across them.
          const under = (i: number, share: number): Place => {
            const [[ax, ay], [bx, by]] = [points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]];
            const long = Math.hypot(bx - ax, by - ay) || 1;
            const side = which === 2 ? 1 : -1;
            return [points[i][0] - (((by - ay) / long) * wide * share * side), points[i][1] + ((bx - ax) / long) * wide * share * side];
          };
          band(belly, wide * 0.3, longer.map((_, i) => under(Math.max(0, from - 3) + i, 0.29)));
          for (let i = Math.ceil(from / 7) * 7; i < to; i += 7) line(g, soft, 0.6, drawn([under(i, 0.17), under(i, 0.42)]));
        }
        const strained = { mouth: -0.7 * pulls + 0.9 * relief, ears: 0.5 * pulls - 0.3 * relief };
        const shuts = 1 - relief * (since > OUT + 2.6 ? 1 : 0);
        ways.forEach((points, which) => {
          const [x, y] = points[points.length - 1];
          const side = which === 2 ? -1 : 1;
          at(g, x, y - 4, (which === 1 ? 0.1 : 0.16) * side + 0.03 * often(9, which) - 0.1 * relief * side, 1, () => {
            g.scale(side * 0.94, 0.94);
            head(g, scales[which], { eyes: Math.min(blinks(t, 5.4 + which * 3.1), shuts), looks: 1, squints: which === 1 ? pulls : 0, ...strained });
          });
        });
        // The water round them.
        for (const [x, wide, late] of [[5, 11, 0], [35, 10, 1.4], [65, 11, 2.6]] as const) line(g, glint, 0.9, `M${x - wide} ${-1.6 + 0.4 * often(15, late)}Q${x} ${1 + 0.6 * often(15, late)} ${x + wide} ${-1.6 + 0.4 * often(15, late)}`);
        line(g, glint, 0.8, `M${-120 + 8 * often(3)} -3h14M${104 + 8 * often(4, 1)} -2.6h18M${168 + 6 * often(3, 2)} -4h12`);
      },
    },
  };
};
