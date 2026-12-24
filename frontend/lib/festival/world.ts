import { SCENE } from "./backdrop";
import { CLEAR_CORNER, NO_DAY, PLAIN_NUMBERS, LOW, around, edge, standingRoom, cardEnd, isTooClose, type Costume, type Drawing, type Footer, type Part, type Parts } from "./costume";
import { iconOnMark } from "./icon";
import { seeded, smooth, type Box, type Look, type Pen, type Rand } from "./look";
import type { OnCards } from "./standing";
import { worldTools, type WorldTools } from "./worldTools";

/** What a world of its own says about each part of the page. Everything measured from a middle has the pen there already. */
export type WorldParts = Pick<Costume, "icon" | "sign" | "tale" | "secret"> & {
  period: number;
  avatarMargin?: string;
  scene: Costume["scene"][number];
  cards: Omit<OnCards, "trifle"> & {
    /**
     * What lies along the edge, at most 7 high and 56 wide: cards of a list are 8 px apart. Its middle is at x where it lies alone; where something
     * stands at x it is `aside` from there, or right under it if it is ground to stand on. Several take turns, so a whole list never looks stamped.
     */
    edge: (g: Pen, x: number, index: number, aside: number) => void;
  };
  tile: (g: Pen, box: Box, index: number) => void;
  /** On the left end of every other button. */
  button: (g: Pen, x: number) => void;
  bar: (g: Pen, x: number, big: boolean, index: number) => void;
  /** Drawn for an avatar 34 wide. */
  avatar: (g: Pen) => void;
  /** The line's own length is 0 to `w`, along y 0. The ground under it is already cleared. */
  rule: (g: Pen, w: number, rand: Rand, index: number) => void;
  ring: (g: Pen, radius: number, share: number) => void;
  tools: (g: Pen, radius: number) => void;
  /** `right` turns a place on the scene's sheet into one from the footer's right end. The ground is y 0. */
  footer: (g: Pen, footer: Footer & { right: (x: number) => number }) => void;
  /** What moves in the footer, with the area it needs. */
  footerMoves?: (right: (x: number) => number) => Drawing;
  /** On top of a tall day in the footer's timeline. */
  bars: (g: Pen, bar: Box, index: number) => void;
  /** What drifts in the page's margins: rounds of the period it takes, up or down. */
  air: { count: number; rounds: number; rises: boolean; draw: (g: Pen, x: number, y: number, index: number, size: number, turn: number) => void };
  /** The pages beyond Home, and the site's own tools. */
  beyond: WorldTools;
};

/** The room a bar's small thing needs to each side and over it. Cards that follow each other closely have it too, every other one. */
const BAR = { half: 12, tall: 16 };
/** How far beside something the middle of what lies along the edge is. */
const BESIDE = 22;

/** Where a card of a list has its thing, as shares of its width: never under the one before, as things are that somebody put down. */
const PUT_DOWN = [0.74, 0.3, 0.55, 0.84, 0.42, 0.66, 0.22];
/** The least room over a card for something small, and how much more than that room it may say it needs: none of them is as tall as `BAR` allows. */
const ROOM = { least: 10, spare: 2 };

type Small = (g: Pen, x: number, part: Part) => void;
type Low = (g: Pen, x: number, index: number) => void;
/** What a card wears close under another: something small, no taller than the gap, by turns with what lies along the edge, or only that. Nothing where words come down to it. */
const inList =
  (small: Small, low: Low, half: number, least: number) =>
  (part: Part): Drawing | null => {
    const { box, index, roomOver } = part;
    const place = (reach: number, tall: number) => {
      const inset = box.r + reach;
      return standingRoom(part, Math.min(box.w - inset, Math.max(inset, box.w * PUT_DOWN[index % PUT_DOWN.length])), reach, tall);
    };
    const room = Math.min(roomOver(), BAR.tall);
    const area = edge(box, BAR.tall + 1, 9);
    const hasSmall = room >= least;
    const turn = hasSmall ? Math.floor(index / 2) : index;
    const x = hasSmall && index % 2 === 0 ? place(half, room) : null;
    if (x !== null) {
      const size = Math.min(1, (room + ROOM.spare) / BAR.tall);
      const still = (g: Pen) => {
        g.save();
        g.translate(x, 0);
        g.scale(size, size);
        small(g, 0, { ...part, index: turn });
        g.restore();
      };
      return { area, still };
    }
    const middle = place(LOW.half, LOW.tall);
    return middle === null ? null : { area, still: (g) => low(g, middle, turn) };
  };

/** What a theme has on a bar: something small near one end, the other one for every other bar. A block without room for a figure wears what the cards of a list do, the small thing from `least` of room on. */
export function onBar(small: Small, low: Low, half = BAR.half, least = ROOM.least) {
  const onBlock = inList(small, low, half, least);
  return (part: Part): Drawing | null => {
    const { box, index, isBlock } = part;
    if (isBlock) return onBlock(part);
    const x = standingRoom(part, index % 2 ? box.r + half : box.w - box.r - half - 4, half, BAR.tall);
    return x === null ? null : { area: edge(box, BAR.tall + 1, 9), still: (g) => small(g, x, part) };
  };
}

/** The costume of a world that lasts all year. It keeps to the rules every world has in common: nothing over words, and nothing else on the admin than what the festivals have there. */
export function worldCostume({ ground }: Look, parts: WorldParts): Costume {
  const fromMiddle = ({ box }: Part, by: number, draw: (g: Pen, box: Box) => void): Drawing => ({
    area: around(box, by),
    still: (g) => {
      g.save();
      g.translate(box.w / 2, box.h / 2);
      draw(g, box);
      g.restore();
    },
  });

  const small: Small = (g, x, { box, index }) => parts.bar(g, x, box.w > 200, index);
  const low: Low = (g, x, index) => parts.cards.edge(g, x, index, 0);
  const close = inList(small, low, BAR.half, ROOM.least);
  const card = (part: Part): Drawing | null => {
    const { box, index } = part;
    const { things, half, tall, edge: along } = parts.cards;
    if (isTooClose(part, tall)) return part.isBlock || index % 2 ? null : close(part);
    const x = standingRoom(part, cardEnd(box, index + 3, 28), half, tall);
    if (x === null) return null;
    const aside = (x > box.w / 2 ? -1 : 1) * (half + BESIDE);
    const draw = (g: Pen, on: number, since: number) => {
      along(g, x, index, aside);
      things[index % things.length](g, x, on, since);
    };
    const area = edge(box, tall + 14, 9);
    return { area, still: (g) => draw(g, 0, 0), touched: { area, lasts: 0, draw } };
  };

  const dressed: Parts = {
    ...worldTools(parts.beyond),
    card,
    // Every other one: the same thing on all four reads as a pattern.
    tile: ({ box, index }) => (index % 2 ? null : { area: around(box, 18), still: (g) => parts.tile(g, box, index) }),
    button: ({ box, index }) => (index % 2 ? null : { area: edge(box, 14, 5), still: (g) => parts.button(g, box.r + 6) }),
    bar: onBar(small, low),
    avatar: (part) =>
      fromMiddle(part, 16, (g, { w }) => {
        g.scale(w / 34, w / 34);
        parts.avatar(g);
      }),
    mark: iconOnMark(parts.icon),
    rule: ({ box, index }) => ({
      area: around(box, 13),
      still: (g) => {
        g.translate(0, box.h / 2);
        g.fillStyle = ground;
        g.fillRect(0, -2, box.w, 4);
        parts.rule(g, box.w, seeded(index * 29 + 6), index);
      },
    }),
    ring: (part) => fromMiddle(part, 10, (g, { w }) => parts.ring(g, w / 2, part.share)),
    tools: (part) => fromMiddle(part, 13, (g, { w }) => parts.tools(g, w / 2)),
    numeral: PLAIN_NUMBERS,
    day: NO_DAY.world,
    date: NO_DAY.world,
  };

  const footer: Costume["footer"] = (foot) => {
    const right = (x: number) => foot.w - SCENE.sheet + x;
    const moves = parts.footerMoves?.(right);
    const still: Drawing = {
      area: { x: 0, y: -124, w: foot.w, h: 124 + Math.max(8, foot.ground) },
      still: (g) => {
        parts.footer(g, { ...foot, right });
        foot.bars.forEach((bar, i) => bar.h >= 14 && parts.bars(g, bar, i));
      },
    };
    return moves ? [still, moves] : [still];
  };

  const air: Costume["air"] = (g, t, { w, h, left, right }) => {
    const { count, rounds, rises, draw } = parts.air;
    const r = seeded(9);
    const turn = t / parts.period;
    for (let i = 0; i < count; i++) {
      const margin = i % 2 ? right : left;
      const [u, v, size] = [r(), r(), r()];
      if (margin < 14) continue;
      const inner = 6 + u * Math.min(28, margin - 12);
      const way = ((v + turn * (rounds + (i % 2))) % 1) * 1.08 - 0.04;
      draw(g, i % 2 ? w - inner : inner, (rises ? 1 - way : way) * h, i, size, turn);
    }
  };

  const { period, avatarMargin, icon, sign, tale, secret } = parts;
  return { period, day: NO_DAY.world, avatarMargin, scene: [parts.scene], corner: CLEAR_CORNER, parts: dressed, footer, air, icon, sign, tale, secret };
}

/** A scene fades out under the tiles and towards the headline. */
export function fadeScene(g: Pen, fadeLeft: (g: Pen, from: number, to: number) => void, from = 184) {
  g.globalCompositeOperation = "destination-in";
  const under = g.createLinearGradient(0, from, 0, from + 48);
  under.addColorStop(0, "#000");
  under.addColorStop(1, "transparent");
  g.fillStyle = under;
  g.fillRect(SCENE.left, 0, SCENE.width, SCENE.height);
  g.globalCompositeOperation = "source-over";
  fadeLeft(g, 800, 1040);
}

/** The height of the ground in a footer: it rises to `by` at each of the middles given. */
export const banks = (...hills: [middle: number, wide: number, by: number][]) => (x: number) => hills.reduce((y, [middle, wide, by]) => y - by * Math.exp(-(((x - middle) / wide) ** 2)), 0);
/** Fades a bank out at its inner end. */
export const tail = (x: number, from: number, to: number) => smooth((x - from) / (to - from));
