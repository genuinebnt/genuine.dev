import { SCENE } from "./backdrop";
import { CLEAR_CORNER, NO_DAY, PLAIN_NUMBERS, around, edge, lowRoom, standingRoom, cardEnd, isTooClose, type Costume, type Drawing, type Footer, type Part, type Parts } from "./costume";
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
    /** What lies along the edge beside it. */
    edge?: (g: Pen, box: Box, x: number, index: number, on: number) => void;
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

  const card = (part: Part): Drawing | null => {
    const { box, index } = part;
    const { things, half, tall, edge: along } = parts.cards;
    const low = isTooClose(part, tall);
    if (low && index % 2) return null;
    const x = standingRoom(part, cardEnd(box, index + 3, 28), low ? BAR.half : half, low ? BAR.tall : tall);
    if (x === null) return null;
    const draw = (g: Pen, on: number, since: number) => {
      along?.(g, box, x, index, on);
      if (low) parts.bar(g, x, false, index);
      else things[index % things.length](g, x, on, since);
    };
    const area = edge(box, (low ? BAR.tall : tall) + 14, 9);
    return { area, still: (g) => draw(g, 0, 0), touched: { area, lasts: 0, draw } };
  };

  const dressed: Parts = {
    ...worldTools(parts.beyond),
    card,
    // Every other one: the same thing on all four reads as a pattern.
    tile: ({ box, index }) => (index % 2 ? null : { area: around(box, 18), still: (g) => parts.tile(g, box, index) }),
    button: ({ box, index }) => (index % 2 ? null : { area: edge(box, 14, 5), still: (g) => parts.button(g, box.r + 6) }),
    bar: (part) => {
      const { box, index } = part;
      const big = box.w > 200;
      const x = standingRoom(part, index % 2 ? box.r + 12 : box.w - box.r - 16, BAR.half, BAR.tall);
      if (x !== null) return { area: edge(box, 17, 7), still: (g) => parts.bar(g, x, big, index) };
      const { edge: along } = parts.cards;
      const at = along ? lowRoom(part) : null;
      return at === null ? null : { area: edge(box, 17, 9), still: (g) => along?.(g, box, at, index, 0) };
    },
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
