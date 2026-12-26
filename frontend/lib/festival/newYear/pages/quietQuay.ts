import { haze, seeded, type Look, type Pen } from "../../look";
import { at, dayOrNight, fill, line } from "../../pen";
import { streetLamp } from "../../streetLamp";
import { RIGHT } from "../../vista";
import { partyInks } from "../inks";
import { partyPaper } from "../paper";

/** Something that stands on the quay: where, and how large, from 0 to 1. What is smaller is further off and paler. */
export type Post = readonly [x: number, size: number];
/** Where nothing else is any more, a few posts go on, lower and lower, and then there is only the page. Each picture has one of these three ends, so that they do not all stand on the same stage. */
const LAST: readonly { lamps: readonly Post[]; bollards: readonly Post[] }[] = [
  { lamps: [[-306, 0.74], [-428, 0.5]], bollards: [[-250, 0.86], [-372, 0.6]] },
  { lamps: [[-352, 0.62]], bollards: [[-262, 0.84], [-292, 0.76], [-424, 0.5]] },
  { lamps: [[-262, 0.8], [-400, 0.54]], bollards: [[-330, 0.68]] },
];
/** So far to the left the stones and the confetti lie. */
const QUAY_ENDS = -480;
const JOINT = 17;

/** What the quiet pictures have in common: they stand on a thin line of quay, now and then under a street lamp, among last night's confetti, and the page is their sky. */
export function quietQuay(look: Look) {
  const { light, tone } = look;
  const inks = partyInks(look);
  const { lamp } = inks;
  const { bit, balloon } = partyPaper(look);
  const pick = dayOrNight(look);
  const iron = pick(tone(0.7, [66, 76, 98]), tone(0.44, [150, 160, 184]));
  const rope = pick("#b79a72", "#9a8468");
  const [brightLamp, faintLamp] = [streetLamp(look, lamp), streetLamp(look, lamp, true)];

  /** A bollard 9 high with a turn of rope, its foot at 0, 0. */
  const bollard = (g: Pen) => {
    fill(g, iron, "M-2.4 1 V-6 h4.8 V1 z M-3.6 -5.8 q0 -3 3.6 -3 q3.6 0 3.6 3 z");
    line(g, rope, 1, "M-2.8 -3.6 h5.6 M-2.8 -2.4 h5.6");
  };
  /** A paper streamer that somebody threw and that came to lie at `x`, 34 wide: one open loop, and the rest of it loose. */
  const streamer = (g: Pen, x: number, ink: readonly number[]) =>
    at(g, x, 0.2, 0, 1, () => line(g, tone(light ? 0.86 : 0.74, ink), 1.5, "M-17 -.4 C-12 -.6 -9 -6.4 -4 -6 C1 -5.4 -1 -.4 -5 -.8 C-9 -1.4 -3 -4.6 3 -2.8 C8 -1.2 10 .4 17 -1.6"));
  /** Confetti on the stones, `n` bits round `x`, and a streamer among them if it has an `ink`. No more than five of the thirteen pictures have one. */
  const litter = (g: Pen, x: number, w: number, n: number, ink?: readonly number[]) => {
    const q = seeded(Math.round(x) + 700);
    for (let i = 0; i < n; i++) bit(g, x + (q() + q() - 1) * w * 0.5, -0.5 - q() * 1.1, q, 0, 0.5);
    if (ink) streamer(g, x, ink);
  };
  /**
   * The quay itself: draw it first, with the posts and `bollards` of the picture. The lamps on those posts are faint. `lit` is the one that
   * sheds light, if there is one: no more than one a picture, and none where the thing shines by itself. `end` is how it goes on at the far left.
   */
  const quay = (g: Pen, posts: readonly Post[], bollards: readonly Post[] = [], { lit, end = 0 }: { lit?: Post; end?: 0 | 1 | 2 } = {}) => {
    const across = (rgb: string, alpha: number) => {
      const ink = g.createLinearGradient(QUAY_ENDS, 0, RIGHT, 0);
      for (const [share, much] of [[0, 0], [0.4, 0.7], [0.85, 1], [1, 0.5]] as const) ink.addColorStop(share, `rgba(${rgb},${alpha * much})`);
      return ink;
    };
    g.fillStyle = light ? across("168,170,178", 0.75) : across("96,108,134", 0.7);
    g.fillRect(QUAY_ENDS, -2, RIGHT - QUAY_ENDS, 3);
    g.fillStyle = light ? across("110,114,126", 0.7) : across("40,48,66", 0.7);
    for (let x = QUAY_ENDS + JOINT; x < RIGHT; x += JOINT) g.fillRect(x, -1.8, 0.6, 2.8);
    const stand = (posts: readonly Post[], post: (g: Pen) => void) => {
      for (const [x, size] of posts) {
        g.globalAlpha = 0.3 + 0.7 * size;
        at(g, x, 0, 0, size, () => post(g));
      }
      g.globalAlpha = 1;
    };
    if (lit && !light) haze(g, lit[0], -1, 40 * lit[1], 4, 0, `rgb(${lamp})`, 0.34 * lit[1]);
    stand([...LAST[end].lamps, ...posts], faintLamp);
    if (lit) stand([lit], brightLamp);
    stand([...LAST[end].bollards, ...bollards], bollard);
    for (const [x, w, n] of [[-210, 70, 9], [-290, 60, 6], [-352, 50, 4], [-440, 40, 2]] as const) litter(g, x, w, n);
  };
  return { ...inks, iron, rope, quay, bollard, litter, streamer, balloon, pick };
}
