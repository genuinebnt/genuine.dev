import { SCENE } from "./backdrop";
import { around, edge, standingRoom, type Costume, type Drawing, type Footer, type Part } from "./costume";
import { seeded, smooth, type Box, type Look, type Pen, type Rand } from "./look";
import { worldTools, type WorldTools } from "./worldTools";

/** Something that stands on a card with its feet at x, 0. `on` from 0 to 1 is how awake it is, `since` the seconds it has been. */
export type Standing = (g: Pen, x: number, on: number, since: number) => void;

/** What a world of its own says about each part of the page. Everything measured from a middle has the pen there already. */
export type WorldParts = {
  period: number;
  avatarMargin?: string;
  scene: Costume["scene"][number];
  fromHeader?: Drawing;
  cards: {
    things: Standing[];
    /** The room one of them needs. */
    half: number;
    tall: number;
    /** What lies along the edge on every card, whether or not anything stands there. */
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

/** The costume of a world that lasts all year. It keeps to the rules every world has in common: nothing over words, nothing on the admin. */
export function worldCostume({ ground }: Look, parts: WorldParts): Costume {
  const beyond = worldTools(parts.beyond);
  const spot = (box: Box, seed: number) => {
    const q = seeded(seed * 41 + 7);
    const inset = box.r + 28 + q() * Math.min(46, box.w * 0.1);
    return q() < 0.66 ? box.w - inset : inset;
  };
  const fromMiddle = ({ box }: Part, by: number, draw: (g: Pen, box: Box) => void): Drawing => ({
    area: around(box, by),
    still: (g) => {
      g.save();
      g.translate(box.w / 2, box.h / 2);
      draw(g, box);
      g.restore();
    },
  });

  const card = (part: Part): Drawing => {
    const { box, index } = part;
    const { things, half, tall, edge: along } = parts.cards;
    const free = standingRoom(part, spot(box, index + 3), half, tall);
    const x = free ?? spot(box, index + 3);
    const draw = (g: Pen, on: number, since: number) => {
      along?.(g, box, x, index, on);
      if (free !== null) things[index % things.length](g, x, on, since);
    };
    const area = edge(box, tall + 14, 9);
    return { area, still: (g) => draw(g, 0, 0), touched: { area, lasts: 0, draw } };
  };

  const dress: Costume["dress"] = (part) => {
    const { box, index } = part;
    switch (part.kind) {
      case "card":
        return card(part);
      case "tile":
        return { area: around(box, 8), still: (g) => parts.tile(g, box, index) };
      case "button":
        return index % 2 ? null : { area: edge(box, 14, 5), still: (g) => parts.button(g, box.r + 6) };
      case "bar": {
        const big = box.w > 200;
        const x = standingRoom(part, index % 2 ? box.r + 12 : box.w - box.r - 16, 12, 16);
        return x === null ? null : { area: edge(box, 17, 7), still: (g) => parts.bar(g, x, big, index) };
      }
      case "avatar":
        return fromMiddle(part, 16, (g) => {
          g.scale(box.w / 34, box.w / 34);
          parts.avatar(g);
        });
      case "rule":
        return {
          area: around(box, 13),
          still: (g) => {
            g.translate(0, box.h / 2);
            g.fillStyle = ground;
            g.fillRect(0, -2, box.w, 4);
            parts.rule(g, box.w, seeded(index * 29 + 6), index);
          },
        };
      case "ring":
        return fromMiddle(part, 10, (g) => parts.ring(g, box.w / 2, part.share));
      case "tools":
        return fromMiddle(part, 13, (g) => parts.tools(g, box.w / 2));
      default:
        return beyond(part);
    }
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

  return { period: parts.period, avatarMargin: parts.avatarMargin, scene: [parts.scene], fromHeader: parts.fromHeader, dress, footer, air };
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
