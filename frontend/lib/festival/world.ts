import { inMargins, type Adrift } from "./adrift";
import { SCENE } from "./backdrop";
import { AIR, CLEAR_CORNER, NO_DAY, PLAIN_NUMBERS, LOW, around, edge, standingRoom, cardEnd, isTooClose, type Costume, type Drawing, type Footer, type Part, type Parts } from "./costume";
import { iconOnMark } from "./icon";
import { seeded, smooth, type Box, type Look, type Pen, type Rand } from "./look";
import type { SitePage } from "./sitePage";
import type { OnCards } from "./standing";
import { worldTools, type Places, type WorldTools } from "./worldTools";

/** What only one page of a world has on its cards and bars, and in its margins. */
export type OnPage = Pick<WorldParts["cards"], "things" | "edge"> & Pick<WorldParts, "bar"> & { drifts: Adrift["one"] };
/** A world made of many places: another one on every page, beside its title and on its cards. */
export type Districts = { beside: Places; onPage: Record<SitePage, OnPage> };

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
  tile: (g: Pen, box: Box, index: number, page: SitePage) => void;
  /** On the left end of every other button, `BUTTON.half` to each side of its middle at most. */
  button: (g: Pen, x: number, part: Part) => void;
  bar: (g: Pen, x: number, big: boolean, index: number) => void;
  /** Drawn for an avatar 34 wide. */
  avatar: (g: Pen) => void;
  /** The line's own length is 0 to `w`, along y 0. The ground under it is already cleared. */
  rule: (g: Pen, w: number, rand: Rand, index: number, page: SitePage) => void;
  ring: (g: Pen, radius: number, share: number) => void;
  tools: (g: Pen, radius: number) => void;
  /** `right` turns a place on the scene's sheet into one from the footer's right end. The ground is y 0. */
  footer: (g: Pen, footer: Footer & { right: (x: number) => number }) => void;
  /** What moves in the footer, with the area it needs. */
  footerMoves?: (right: (x: number) => number) => Drawing;
  /** On top of a tall day in the footer's timeline. */
  bars: (g: Pen, bar: Box, index: number) => void;
  /** What drifts in the page's margins. */
  air: Adrift;
  /** The pages beyond Home, and the site's own tools. */
  beyond: WorldTools;
  /** What is different from page to page, where the world has that. */
  districts?: Districts;
};

/** The room a bar's small thing needs to each side and over it. Cards have it too where nothing larger stands on them, every other one. */
const BAR = { half: 12, tall: 16 };
/** The same on a button. */
const BUTTON = { half: 9, tall: 13 };
/** How far beside something the middle of what lies along the edge is. */
const BESIDE = 22;

/** Where a card of a list has its thing, as shares of its width: never under the one before, as things are that somebody put down. */
const PUT_DOWN = [0.74, 0.3, 0.55, 0.84, 0.42, 0.66, 0.22];
/** The least room over a card for something small, and how much more than that room it may say it needs: none of them is as tall as `BAR` allows. */
const ROOM = { least: 10, spare: 2 };

type Small = (g: Pen, x: number, part: Part) => void;
type Low = (g: Pen, x: number, index: number, page: SitePage) => void;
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
    const isSmallsTurn = hasSmall && index % 2 === 0;
    const turn = hasSmall ? Math.floor(index / 2) : index;
    const x = isSmallsTurn ? place(half, room - AIR) : null;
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
    // Where words are in the small thing's way there is a low one, and not that of the card before or after: they have the turn before this one and this one.
    return middle === null ? null : { area, still: (g) => low(g, middle, isSmallsTurn ? turn + 2 : turn, part.page) };
  };

/**
 * What a theme has on a bar: something small near one end, the other one for every other bar, or what lies along an edge where the window ends right over it, as over the header's.
 * A card without room for a figure wears what those of a list do, the small thing from `least` of room on.
 */
export function onBar(small: Small, low: Low, half = BAR.half, least = ROOM.least) {
  const onCard = inList(small, low, half, least);
  return (part: Part): Drawing | null => {
    const { kind, box, index, margin, roomOver } = part;
    if (kind === "card") return onCard(part);
    const area = edge(box, BAR.tall + 1, 9);
    const fromEnd = (inset: number) => (index % 2 ? box.r + inset : box.w - box.r - inset - 4);
    if (margin) {
      // The page goes by behind it, so it stands in the margin, where no words come.
      const size = Math.min(1, (margin + 4) / (2 * half));
      return { area, still: (g) => (g.translate(box.w - margin / 2 - 1, 0), g.scale(size, size), small(g, 0, part)) };
    }
    if (roomOver() < BAR.tall) return { area, still: (g) => low(g, fromEnd(LOW.half), index, part.page) };
    const x = standingRoom(part, fromEnd(half), half, BAR.tall);
    return x === null ? null : { area, still: (g) => small(g, x, part) };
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

  const { districts } = parts;
  const here = (page: SitePage) => districts?.onPage[page] ?? { ...parts.cards, bar: parts.bar };
  const small: Small = (g, x, { box, index, page }) => here(page).bar(g, x, box.w > 200, index);
  const low: Low = (g, x, index, page) => here(page).edge(g, x, index, 0);
  const card = (part: Part): Drawing | null => {
    const { box, index, page } = part;
    const { half, tall } = parts.cards;
    const { things, edge: along } = here(page);
    if (isTooClose(part, tall)) return null;
    const x = standingRoom(part, cardEnd(box, index + 3, 28), half, tall);
    if (x === null) return null;
    const aside = (x > box.w / 2 ? -1 : 1) * (half + BESIDE);
    const draw = (g: Pen, on: number, since: number) => {
      along(g, x, index, aside);
      things[index % things.length](g, x, on, since);
    };
    // The light round a lamp goes well over it, and may not end in a straight line.
    const area = edge(box, tall + 26, 9);
    return { area, still: (g) => draw(g, 0, 0), touched: { area, lasts: 0, draw } };
  };

  const dressed: Parts = {
    ...worldTools(parts.beyond, districts?.beside),
    card,
    // By turns: the same thing on all four reads as a pattern.
    tile: ({ box, index, page }) =>
      index % 2
        ? { area: edge(box, BAR.tall + 1, 9), still: (g) => low(g, box.w * 0.6, (index - 1) / 2, page) }
        : { area: around(box, 18), still: (g) => parts.tile(g, box, index, page) },
    button: (part) => {
      const { box, index } = part;
      // A button close under another has no room for it, and there is none where words come down to it.
      if (index % 2 || standingRoom(part, box.r + 6 + BUTTON.half, BUTTON.half, BUTTON.tall) !== box.r + 6 + BUTTON.half) return null;
      return { area: edge(box, BUTTON.tall + 12, 5), still: (g) => parts.button(g, box.r + 6, part) };
    },
    bar: onBar(small, low),
    avatar: (part) =>
      fromMiddle(part, 16, (g, { w }) => {
        g.scale(w / 34, w / 34);
        parts.avatar(g);
      }),
    mark: iconOnMark(parts.icon),
    rule: ({ box, index, page }) => ({
      area: around(box, 18),
      still: (g) => {
        g.translate(0, box.h / 2);
        g.fillStyle = ground;
        g.fillRect(0, -2, box.w, 4);
        parts.rule(g, box.w, seeded(index * 29 + 6), index, page);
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

  const { period, avatarMargin, icon, sign, tale, secret } = parts;
  const air: Costume["air"] = (g, t, at) => inMargins(period, { ...parts.air, one: districts?.onPage[at.page].drifts ?? parts.air.one })(g, t, at);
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
