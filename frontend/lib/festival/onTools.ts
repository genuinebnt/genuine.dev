import { around, type Area, type Drawing, type Part } from "./costume";
import type { Look, Pen, Rgb } from "./look";
import { at, fill } from "./pen";

// What the festivals' drawings on the site's own tools have in common: where they go and what they follow.

/** A ring narrower than this is the header's. The timer's card has a large one. */
const SMALL_RING = 40;
/** How far round a timer is, 0 to 1. While the reader rests it stays full. */
const timeSpent = (ring: HTMLElement) => (ring.hasAttribute("data-rest") ? 1 : (Number(ring.style.getPropertyValue("--p")) || 0) / 100);

/** A drawing in place of the focus timer's ring. `draw` has the ring's middle at 0, 0, and draws outwards: inside are the timer's words. */
export const timerRing = ({ box, element }: Part, draw: (g: Pen, R: number, share: number, small: boolean) => void): Drawing => {
  const small = box.w < SMALL_RING;
  return {
    area: around(box, 14),
    replaces: true,
    follows: { element, read: timeSpent, draw: (g, share) => at(g, box.w / 2, box.h / 2, 0, 1, () => draw(g, box.w / 2 - (small ? 1.5 : 1), share, small)) },
  };
};

/** The assistant's four-pointed star, about 9 high. */
export const assistantStar = (g: Pen, { light }: Look) => fill(g, light ? "#8a63d2" : "#b69cf4", "M0 -4.6 Q.7 -.7 4.4 0 Q.7 .7 0 4.6 Q-.7 .7 -4.4 0 Q-.7 -.7 0 -4.6 Z");
/** The sign that the assistant works, in place of its own. `draw` has the sign's middle at 0, 0 and 15 each way. */
export const workingSign = ({ box }: Part, draw: (g: Pen, t: number) => void): Drawing => ({
  area: { x: box.w / 2 - 15, y: box.h / 2 - 15, w: 30, h: 30 },
  replaces: true,
  isSign: true,
  move: (g, t) => at(g, box.w / 2, box.h / 2, 0, 1, () => draw(g, t)),
});

/** The ground the assistant's sign stands on before a conversation, across. */
export const WELCOME = 250;
/** What stands on both sides of that sign. `draw` has the middle of the ground at 0, 0. */
export const besideSign = ({ box }: Part, draw: (g: Pen) => void): Drawing => ({
  area: { x: (box.w - WELCOME) / 2 - 10, y: -16, w: WELCOME + 20, h: box.h + 28 },
  still: (g) => at(g, box.w / 2, box.h + 2, 0, 1, () => draw(g)),
});
/**
 * The whole stretch beside a title. A scene keeps together at its end; what lies far behind it, and what is spread out by nature, has all
 * of it. It only grows to the left: right of the scene come the title's boxes.
 */
export const wholeStretch = ({ x, w, free }: NonNullable<Part["room"]>) => ({ x: x + w - free, w: free });
/** The canvas of a scene beside a title that uses all of the stretch, as high as `tall`. */
export const stretchArea = (room: NonNullable<Part["room"]>, tall: number): Area => {
  const { x, w } = wholeStretch(room);
  return { x: x - 10, y: room.floor - tall, w: w + 20, h: tall + 4 };
};
/** What is spread over the stretch left of `from`, each `off` further to the left, as far as there is room for it. */
export const spread = <T extends { off: number }>(room: NonNullable<Part["room"]>, from: number, things: readonly T[], margin = 60): (T & { x: number })[] =>
  things.map((thing) => ({ ...thing, x: from - thing.off })).filter(({ x }) => x > wholeStretch(room).x + margin);
/** An ink that thins out at both ends of a strip from `x`, `w` long. */
export const thinningOut = (g: Pen, x: number, w: number, ink: Rgb, alpha: number, ends = 0.18) => {
  const G = g.createLinearGradient(x, 0, x + w, 0);
  for (const [share, a] of [[0, 0], [ends, alpha], [1 - ends, alpha], [1, 0]]) G.addColorStop(share, `rgba(${ink},${a})`);
  return G;
};

/** What hangs down the left of a series' parts, at `x`, as far as `foot`. */
export const besideParts = ({ rows, box }: Part, draw: (g: Pen, x: number, foot: number, rows: Part["rows"], phone: boolean) => void): Drawing | null => {
  const last = rows.at(-1);
  if (!last) return null;
  const phone = box.w < 500;
  return { area: { x: -24, y: -14, w: 30, h: last.y + 30 }, still: (g) => draw(g, phone ? -7 : -8.5, last.y, rows, phone) };
};

/** Under this width a card has a phone's shape. */
const PHONE = 600;
/** The foot of a card that says there is nothing here: a page that is not found, or a search. */
export type Nowhere = { w: number; h: number; phone: boolean; headroom: number; ground: number; area: Area; sky: number; number: string; besideNumber: number; clip: (g: Pen) => void };
/** `deep` is how much of the card the scene's ground takes, `headroom` how far above it the scene may reach, on each kind of card. */
export const footOf = ({ kind, box, element }: Part, deep: { phone: number; wide: number }, headroom: { phone: number; empty: number; lost: number }): Nowhere => {
  const { w, h, r } = box;
  const phone = w < PHONE;
  const above = headroom[phone ? "phone" : kind === "empty" ? "empty" : "lost"];
  const ground = h - (phone ? deep.phone : deep.wide);
  const code = element.querySelector<HTMLElement>(".st-code");
  return {
    w,
    h,
    phone,
    headroom: above,
    ground,
    area: { x: 0, y: ground - above, w, h: h - ground + above },
    /** Where something may come down from: under the big 404 and its caption. A phone has them higher up. */
    sky: phone || !code ? ground - above : Math.max(ground - above, code.offsetTop + code.offsetHeight + 14),
    /** What the card says in large type, for a scene that has it in the drawing too. An offline page says none. */
    number: kind === "empty" ? "404" : (code?.textContent?.match(/\d+/)?.[0] ?? "0"),
    /** Where the big 404 begins, or the card's right side. */
    besideNumber: code?.offsetLeft ?? w,
    clip: (g) => {
      g.beginPath();
      g.roundRect(1, 1, w - 2, h - 2, Math.max(0, r - 1));
      g.clip();
    },
  };
};

/** How high the ground's band is under the words of a fact over ⌘K's rows (`_search.scss`), and what fits on it at full size. */
const BAND = 38;
const FULL = 58;
/** Half of what stands there, across, and how far apart they stand where a fact has the row to itself. */
const HALF = 30;
const APART = 150;
const ROOMY = 600;
/** What a festival draws on the facts over ⌘K's rows. */
type OnFacts = {
  /** The ground along the foot of all of them, from `x`, `w` wide: they are windows on one landscape. */
  ground: (g: Pen, x: number, w: number, floor: number) => void;
  /** What stands on it, one in each from the last to the first, about 50 high with its foot at 0, 0. */
  stands: ((g: Pen) => void)[];
};
/** One landscape under the words of the facts over ⌘K's rows, however many there are. */
export const onFacts = ({ box, row, isBare }: Part, { ground, stands }: OnFacts): Drawing | null => {
  if (!row) return null;
  const { x, w, after } = row;
  const placed = stands.slice(after, box.w > ROOMY ? undefined : after + 1).map((stand, i) => {
    const middle = box.w - HALF - 14 - i * APART;
    return { stand, middle, size: isBare({ x: middle - HALF, y: box.h - FULL, w: HALF * 2, h: FULL }) ? 1 : BAND / FULL };
  });
  return {
    area: { x: 0, y: 0, w: box.w, h: box.h },
    still: (g) => {
      g.save();
      g.beginPath();
      g.roundRect(0, 0, box.w, box.h, box.r);
      g.clip();
      ground(g, x, w, box.h);
      for (const { stand, middle, size } of placed) at(g, middle, box.h - 4, 0, size, () => stand(g));
      g.restore();
    },
  };
};
