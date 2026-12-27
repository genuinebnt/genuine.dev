import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { blinks, momentOf } from "../../small";
import { cats, type Coat, type Manner } from "./cats";
import { holidays } from "./holidays";

/** One of the five: where it sits, how it sits there, and how far round its head is when it looks at the others. Nobody has its back to us, or its head would have to go all the way round. */
type Member = { x: number; y: number; size: number; sits: "fromTheSide" | "fromTheFront"; isMirrored?: boolean; rest: number; coat: Coat };
/** Who notices us first: another one in every third of the minute. */
const NOTICES = [4, 0, 3];

/** Discover: the wrong turning, that is all. Five cats sit on the small square, say nothing, and look round at us. */
export const theCatsHaveAMeeting: MakeOwnPage = (look) => {
  const kit = holidays(look);
  const { ink, light, wash, soft, inked, pipe, ground, shine, burns, glass, pick, pale, near, behind } = kit;
  const drawn = cats(kit);
  const cream = pick("#fff8ec", "#cfcad6");
  const eye = { yellow: pick("#f2c84b", "#ffe27a"), green: pick("#a9cf5e", "#cdf58c"), blue: pick("#7fc3e0", "#a4e4ff") };
  const members: readonly Member[] = [
    { x: 113, y: -13.6, size: 0.9, sits: "fromTheFront", rest: -0.5, coat: { fur: cream, light: cream, patch: wash([224, 142, 74], 0.9), marks: pick("#5b5160", "#565067"), eye: eye.green } },
    { x: 80, y: -9.4, size: 0.98, sits: "fromTheFront", rest: 0.78, coat: { fur: wash([150, 156, 168], 0.86), light: pick("#e3e5ea", "#b9bccb"), marks: wash([102, 108, 124], 0.9), eye: eye.green } },
    { x: 146, y: -9.4, size: 0.98, sits: "fromTheFront", rest: -0.78, coat: { fur: cream, light: cream, patch: wash([170, 160, 160], 0.9), eye: eye.blue, collar: wash(ink.red) } },
    { x: 48, y: -1.6, size: 1.12, sits: "fromTheSide", rest: 0.92, coat: { fur: wash(ink.ginger, 0.86), light: cream, marks: wash([196, 112, 54], 0.86), eye: eye.yellow } },
    { x: 180, y: -1.6, size: 1.12, sits: "fromTheSide", isMirrored: true, rest: 0.92, coat: { fur: pick("#4b485a", "#4e4c66"), light: cream, eye: eye.yellow } },
  ];

  return {
    beside: {
      view: (g) => {
        behind(g, () => at(g, 0, -13, 0, 0.94, () => {
          // Steps go up the hill between two walls, with houses on both sides.
          fill(g, pale, "M-340 6C-280 -8 -240 -62 -200 -84Q-162 -98 -128 -80C-90 -58 -60 -30 6 6Z");
          for (const [x, y, w] of [[-300, -30, 56], [-262, -52, 44], [-110, -40, 50], [-70, -24, 44]] as const) { fill(g, pale, `M${x} 0V${y}H${x + w}V0Z`); fill(g, near, `M${x - 4} ${y}L${x + w * 0.24} ${y - 12}H${x + w * 0.76}L${x + w + 4} ${y}Z`); }
          fill(g, pale, "M-196 0L-172 -78H-152L-122 0Z");
          for (let i = 0; i < 13; i++) { const k = (i / 13) ** 0.72; line(g, near, 1.7 - k, `M${-196 + 24 * k} ${-78 * k}L${-122 - 30 * k} ${-78 * k}`); }
          fill(g, near, "M-212 0V-20L-176 -84H-171L-195 0ZM-108 0V-20L-148 -84H-153L-123 0Z");
        }));
        ground(g, "street", 19);
        line(g, soft, 0.6, "M30 -9Q54 -14 82 -9M94 -16.4Q124 -13.6 150 -16.4M150 -4.6Q184 -7.4 214 -4.6M20 -3.4Q40 -5 60 -3.4");
        // The lamp of the square.
        shine(g, 62, -82, 74, -8, [-82.6, 11]);
        pipe(g, wash(ink.roof, 0.86, 0.7), 2.6, "M26 -4V-80Q26 -94 40 -94H54Q62 -94 62 -89", 1.6);
        inked(g, wash(ink.roof, 0.86, 0.7), "M22 0Q22 -7 26 -7Q30 -7 30 0Z", 0.8);
        inked(g, glass("#fffbe8", "#ffe9b4"), "M57.6 -83Q62 -76 66.4 -83Z", 0.8);
        inked(g, wash(ink.teal, 0.8, 0.7), "M50 -82.6Q52 -90 62 -90Q72 -90 74 -82.6Z", 0.9);
        // Two pots by a door that one does not see.
        for (const [x, high] of [[202, 15], [216, 20]] as const) {
          for (const [dx, dy] of [[-4, 0], [0, -4], [4, -1], [1, 3]] as const) oval(g, wash(ink.leaf, 0.8, 0.7), x + dx, -11 - high * 0.5 + dy, 4.6, 5);
          inked(g, wash(ink.tile, 0.8, 0.66), `M${x - 6} -12H${x + 6}L${x + 4.4} -2H${x - 4.4}Z`, 0.8);
        }
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % 20;
        behind(g, () => {
          // The lamp at the top of the steps hangs in the wind from the sea.
          line(g, near, 1.6, "M-152 -86V-103H-146");
          at(g, -146, -103, 0.12 * often(8), 1, () => { fill(g, near, "M-4.6 4Q0 -1 4.6 4Z"); oval(g, burns ? kit.window(ink.lamp, 0.7) : near, 0, 5, 2.2, 2.4); });
        });

        const first = NOTICES[Math.floor(t / 20)];
        const before = NOTICES[(Math.floor(t / 20) + 2) % 3];
        const sits = (g: Pen, { x, y, size, sits: how, isMirrored, rest, coat }: Member, i: number) => {
          // They turn back one after the other. Then one notices that we are still there, and it says so with its head.
          const away = smooth((s - 5.4 - ((i * 2 + before) % 5) * 0.8) / 0.8);
          const again = smooth((s - (i === first ? 15.6 : 16.8 + ((i * 3) % 5) * 0.17)) / 0.45);
          const others = away * (1 - again);
          const wanders = 0.12 * often(7 + i, i * 2) + 0.26 * momentOf(s, [10.4 + i * 0.7], 1.4, 0.4) * (i % 2 ? 1 : -1);
          const manner: Manner = {
            looks: others * (rest + wanders),
            open: blinks(t, 2.4 + i * 0.6) * blinks(t, 12.6 + i * 0.5) * (1 - 0.26 * others),
            down: 1.2 * others,
            ear: momentOf(s, [3.4 + i * 0.9, 11.4 + i * 0.8], 0.16, 0.12),
            tail: 0.5 + 0.5 * Math.sin((t / 60) * TAU * (14 + i * 2) + i * 1.7),
          };
          g.fillStyle = light ? "rgba(90,84,96,.16)" : "rgba(0,0,0,.34)";
          g.beginPath(); g.ellipse(x, y, 17 * size, 2.6, 0, 0, TAU); g.fill();
          at(g, x, y, 0, size, () => { if (isMirrored) g.scale(-1, 1); drawn[how](g, coat, manner); });
        };
        members.forEach((member, i) => sits(g, member, i));
      },
    },
  };
};
