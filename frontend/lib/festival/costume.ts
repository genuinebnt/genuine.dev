import type { Icon } from "./icon";
import { seeded, type Box, type Look, type Pen } from "./look";
import type { Falling } from "./scatter";
import type { Sign } from "./sign";
import type { SitePage, TitledPage } from "./sitePage";
import type { Vista } from "./vista";
import type { OnPage } from "./world";

/** The parts of a page a festival rests on, stands on or redraws. */
export type PartKind =
  | "card"
  | "tile"
  | "button"
  | "numeral"
  | "rule"
  | "ring"
  | "tools"
  | "bar"
  | "avatar"
  | "mark"
  | "lost"
  | "medal"
  | "parts"
  | "heading"
  | "calendar"
  | "day"
  /** The room beside the Articles page's title, standing on the card under it. */
  | "shelf"
  /** The room beside the title of any other page, or over it on a phone. */
  | "place"
  /** What opens over a page: ⌘K, the assistant. */
  | "panel"
  /** ⌘K itself, whose top edge has room over it for something to stand on. */
  | "search"
  /** One of the facts over ⌘K's rows. */
  | "lead"
  /** The keys named along ⌘K's foot. */
  | "key"
  /** ⌘K with nothing found. */
  | "empty"
  /** The assistant's sign before a conversation, and while it works. */
  | "welcome"
  | "thinking"
  /** The header's clock, on the festival's own day. */
  | "date"
  /** The line across the page's top that shows how far down a reader is. */
  | "strip";

export type Part = {
  kind: PartKind;
  element: HTMLElement;
  /** The page it is on, for a theme that has other things on each. */
  page: SitePage;
  /** Its own box, with x and y at 0: a drawing never needs to know where on the page the part is. */
  box: Box;
  /** Which of its kind it is, so neighbours do not look alike. */
  index: number;
  /** Where its left edge falls on the scene's sheet (see `SCENE`), for light that comes from the scene. */
  sheetX: number;
  /** For a card: whether it is a block of what is read from top to bottom, an article or a series. All of those wear something, or a reader sees some dressed and some not. */
  isBlock: boolean;
  /** For a block: whether the owner wants it calm where it is, in an article or in the middle of a series. */
  isCalm: boolean;
  /** 0 to 1, for a progress ring. */
  share: number;
  /** For the medal of a finished post: whether it was finished just now, so what comes with it may play once. */
  fresh: boolean;
  /** For the list of a series' parts: the middle of each, and whether the reader has finished it. */
  rows: { y: number; read: boolean }[];
  /**
   * For the row a page's title stands in: the stretch beside the title with nothing in it, how far down the ground is, and how far over the
   * ground that row begins. A scene keeps to `w`, at the end of the row; `free` is how wide it would be without that limit. In a page's large
   * card the room `isDeep`: a scene fills its height, and what is too much at the left fades out towards the words. A phone has a `isStrip`, from edge to edge.
   */
  room: Room | null;
  /** For a fact over ⌘K's rows: the row they stand in, from its own left edge, and how many come after it. */
  row: { x: number; w: number; after: number } | null;
  /** For a phone's bar at the foot of the window, which the page scrolls away under: how wide the page's margin beside its words is. */
  margin: number | null;
  /** How much is free over it: up to the box above it, or over the header to the edge of the window. */
  roomOver: () => number;
  /** Whether a stretch of it holds no words, for what hangs into a card. */
  isEmpty: (area: Area) => boolean;
  /** Whether it holds nothing at all there: no words, no card in it and no part of a drawing. */
  isBare: (area: Area) => boolean;
  /** Whether a stretch over it holds no words, for something tall that stands on its top edge. */
  isClearOver: (area: Area) => boolean;
};

export type Room = { x: number; w: number; floor: number; tall: number; free: number; isDeep?: true; isStrip?: true };
export type Area = { x: number; y: number; w: number; h: number };

/** One drawing: `area` is the canvas it needs, measured from the part's top left corner. */
export type Drawing = {
  area: Area;
  still?: (g: Pen) => void;
  /** `t` is seconds into the costume's loop, or into a `loop` of its own. */
  move?: (g: Pen, t: number) => void;
  loop?: number;
  /** The part of `area` that `move` stays in, where that is much less: the browser puts together every pixel of a canvas that changes. */
  movesIn?: Area;
  /** What comes once and stays, over `still`: `p` runs from 0 to 1 in `lasts` seconds where it `plays`, and is 1 from the start where not. */
  arrives?: { lasts: number; plays: boolean; draw: (g: Pen, p: number) => void };
  /**
   * What happens when a reader points at the part. `away` goes from 0 to 1 while they do and back again after; `since`
   * is the seconds since they first did. It is drawn in place of `still` until both have run out.
   */
  touched?: { area: Area; lasts: number; draw: (g: Pen, away: number, since: number) => void };
  /** What goes with a number the page keeps on an element (how far a reader is): drawn again when the number changes. */
  follows?: { element: HTMLElement; read: (element: HTMLElement) => number; draw: (g: Pen, value: number) => void };
  /** Drawn in place of what the site shows there, which `[data-worn]` in the stylesheet hides. */
  replaces?: true;
  /** A sign that something is going on, so it moves in the admin too. A reader's "no motion" still stops it. */
  isSign?: true;
};

/** An upright strip of the page with nothing in it, from edge to edge. */
export type Strip = { from: number; to: number };
/** The page's empty places, in window pixels: nothing may drift over words. */
export type Air = {
  w: number;
  h: number;
  /** Where what comes down a margin has to be gone: a phone's bar at the foot of the window has something standing on it there. */
  ends: number;
  /** The width of the page's own margins. */
  left: number;
  right: number;
  /** The part of each margin, left and right, where something may drift. What reaches over its edge is cut off there. */
  margins: (Strip | null)[];
  /** Where one small thing after another can come down, at the left and at the right: beside an article where there is one, or in the margins. */
  sides: (Strip | null)[];
  /** Whether that is beside an article. */
  reading: boolean;
  page: SitePage;
  /** Whether the page has Home's scene, in sight or not. */
  home: boolean;
  /** Whether Home's scene is in sight, so that anything may drift in front of it. */
  overScene: boolean;
  /** Whether a point is clear. `nearScene` says whether that is because the scene is behind it, not a margin. */
  clear: (x: number, y: number) => false | "margin" | "scene";
};

export type Footer = {
  w: number;
  /** The newsletter field, and the timeline's bars (one for each day, standing on `ground`), from the footer's top edge. */
  field: Box | null;
  bars: Box[];
  ground: number;
  /** On a phone a card ends right above, so nothing here is taller than about 58. */
  isLow: boolean;
};

/** Why a theme has nothing for a part of the page. */
export type LeftOut = { leftOut: string };
export const leftOut = (reason: string): LeftOut => ({ leftOut: reason });
/** What a theme has there, if anything. */
export const drawnFor = <T>(part: T | LeftOut): T | null => (typeof part === "object" && part !== null && "leftOut" in part ? null : (part as T));
/** Snow is the only thing thin enough to lie on a digit and leave it easy to read. */
export const PLAIN_NUMBERS = leftOut("A number has to stay easy to read, and only snow is thin enough to lie on one.");
/** What a festival's own day has in the admin's calendar and the header's clock. */
export const NO_DAY = {
  season: leftOut("A season is not about one day."),
  world: leftOut("A world lasts all year and has no day of its own."),
  moon: leftOut("Its day goes by the moon, so it is kept in the settings (`MOVING`)."),
  stars: leftOut("Meteors come on several nights of the year, and the calendar has no one day for them."),
};
/** Until every theme has a picture for each page, one stands beside the title of Articles. */
export const ONE_SCENE = leftOut("It has one scene for a title, beside that of Articles.");
/** A theme that is not about one thing coming down everywhere. */
export const NOTHING_FALLS = leftOut("Nothing comes down in all of its places. Where something does, it belongs to that one picture.");
/** Home's words begin right under its other corner. */
export const CLEAR_CORNER = leftOut("Only what grows in from the edge of a page or spins a web there has a place over the headline.");
export type Dress = (part: Part) => Drawing | null;
/** What a theme draws for every part a page can have. A part is never simply missing: it is drawn, or it is left out for a reason. The picture beside a title is not in here: each comes with its page (`Theme.pages`). */
export type Parts = Record<Exclude<PartKind, "place">, Dress | LeftOut>;
export type AllParts = Parts & { place: Dress | LeftOut };

/** What a theme draws on a part. A card where its own things have no room wears what a bar does: all of them wear something, or a reader sees some dressed and some not. */
export function dressed(parts: AllParts, part: Part): Drawing | null {
  const drawing = drawnFor(parts[part.kind])?.(part) ?? null;
  return drawing || part.kind !== "card" ? drawing : (drawnFor(parts.bar)?.(part) ?? null);
}

/** What a finger can press, in pixels: a smaller `Secret.spot` is made this large round its middle. */
export const PRESSABLE = 44;
/** Something in Home's scene that is a little further along every day of a festival, or every week of a world. It is drawn once and then stands still. */
export type Tale = {
  chapters: number;
  /** From chapter 0 to the last one, over everything that stands still in the scene. */
  draw: (g: Pen, chapter: number) => void;
};
/** How much has come of a scene's hidden thing: nothing yet, pressed today, or what is there from the next day on. */
export type Found = 0 | 1 | 2;
/** Something small in Home's scene that answers when it is pressed, and is still changed when the reader comes back. */
export type Secret = {
  /** Where it is pressed, on the scene's sheet. A phone shows the sheet from x 840. */
  spot: Area;
  draw: (g: Pen, found: Found) => void;
};

/**
 * One theme, drawn for one look: a festival or a world of its own. THIS IS THE LIST of everything a theme has. A new part of any theme goes in
 * here, so that the site does not build until every other theme has it too (docs/THEMES.md). Everything in it keeps still when `moving` is
 * off, and nothing is left hanging in the air.
 */
export type Costume = {
  /** Seconds until everything is back where it began. */
  period: number;
  /** Room for what grows out of the header's avatar, as a CSS margin. */
  avatarMargin?: string;
  /**
   * Home's corner, back to front; every layer covers the whole of `SCENE`. It has a dawn and a dusk of its own: the sky is `twilight`, and
   * what gives light comes on one by one (`look.isLit`), in the light look too.
   */
  scene: Omit<Drawing, "area" | "touched">[];
  /** Home's other corner, at the left edge. */
  corner: Drawing | LeftOut;
  /** The festival's own day in the admin's calendar, as the end of its date: `12-25`, or a whole one where it moves by a rule. */
  day: string | LeftOut;
  parts: AllParts;
  /** What stands before the scene of an error page, with a picture of what is wrong on it. */
  sign: Sign;
  tale: Tale;
  secret: Secret;
  /** The theme's own sign, for the browser's tab and the settings. */
  icon: Icon;
  footer: (footer: Footer) => Drawing[];
  air: (g: Pen, t: number, air: Air) => void;
  /** What comes down through the picture beside the title of every page, the one of Articles too: snow, petals, leaves. */
  falls: Falling | LeftOut;
};

/** What a theme has on one page and nowhere else: the picture beside its title, and what is on its cards, on its bars and in its margins if that is not the same everywhere. */
export type OwnPage = {
  beside: Vista;
  /** What comes down in the theme's other pictures stays out of this one, for it is inside a house or about one single flake; or only out of a part of it, a path round what is under a roof. */
  nothingFalls?: true | string;
  /** It is inside a house. Nothing comes down in it, and the low sky of dawn and dusk is in its window and nowhere else (`skyInWindow`). */
  isInside?: true;
  /** It is under the ground or behind the screens. There is no sky at dawn and at dusk, and only its lamps tell the hour. */
  hasNoSky?: true;
  onPage?: OnPage;
};
export type MakeOwnPage = (look: Look) => OwnPage;
/** Each comes with its page and no other, so a theme with thirteen pictures is as quick as one with a single one. */
export type OwnPages = Record<TitledPage, () => Promise<MakeOwnPage>>;
/** `here` is what the theme has on the page that is showing, and nowhere else. */
export type MakeCostume = (look: Look, moving: boolean, here: OwnPage | null) => Omit<Costume, "parts"> & { parts: Parts };
export type Theme = { make: MakeCostume; pages: OwnPages | LeftOut };

/** How much of a thing may stand before the foot of the card above it. Never where it is calm: between two blocks of an article it looks like a mistake. */
const OVERLAP = 0.35;
/** Cards that follow each other closely have no room for something as tall as that. */
export const isTooClose = (part: Part, tall: number) => part.roomOver() < (part.isCalm ? tall : tall * (1 - OVERLAP));

/** What is kept free round something that stands on a card. */
export const AIR = 3;
/**
 * Where something `half` to each side and `tall` can stand on a card without touching words: at x, at the card's other end, or nowhere. A block keeps off the one above it
 * too; with words over both of its ends, as a list has its name and its count, it is tried between them.
 */
export function standingRoom(part: Part, x: number, half: number, tall: number): number | null {
  const { box, isBlock, isClearOver } = part;
  if (isBlock && isTooClose(part, tall)) return null;
  // Between two cards there is no air to keep, only the gap itself.
  const high = Math.min(tall + AIR, Math.max(tall, part.roomOver() - 0.5));
  return [x, box.w - x, ...(isBlock ? [box.w * 0.64, box.w * 0.36] : [])].find((at) => isClearOver({ x: at - half - AIR, y: -high, w: (half + AIR) * 2, h: high })) ?? null;
}

/** What lies along an edge without standing up: so low that it fits between two cards of a list. */
export const LOW = { half: 30, tall: 6 };

/** Where something stands on a card's top edge: near one end, more often the right one, and at least `from` past the corner. */
export function cardEnd(box: Box, seed: number, from = 26): number {
  const q = seeded(seed * 41 + 7);
  const inset = box.r + from + q() * Math.min(46, box.w * 0.1);
  return q() < 0.66 ? box.w - inset : inset;
}

/** A strip along the top edge of a part: `above` over it and `below` down its front. */
export const edge = (box: Box, above: number, below: number): Area => ({ x: 0, y: -above, w: box.w, h: above + below });
/** The whole part, and `by` around it. */
export const around = (box: Box, by: number): Area => ({ x: -by, y: -by, w: box.w + by * 2, h: box.h + by * 2 });
/** The same drawing at another size, still measured from the same corner. */
export function scaled({ area, still, move, movesIn }: Drawing, scale: number): Drawing {
  const at = <T extends unknown[]>(draw: (g: Pen, ...rest: T) => void) => (g: Pen, ...rest: T) => {
    g.save();
    g.scale(scale, scale);
    draw(g, ...rest);
    g.restore();
  };
  const sized = ({ x, y, w, h }: Area): Area => ({ x: x * scale, y: y * scale, w: w * scale, h: h * scale });
  return { area: sized(area), still: still && at(still), move: move && at(move), movesIn: movesIn && sized(movesIn) };
}
/** What two areas share. */
export function shared(a: Area, b: Area): Area {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  return { x, y, w: Math.max(0, Math.min(a.x + a.w, b.x + b.w) - x), h: Math.max(0, Math.min(a.y + a.h, b.y + b.h) - y) };
}
/** The same drawing, gone below `to` and fading from `from` on. Drawn into it: as a CSS mask the browser would make it again for every frame. */
export function fadedBelow(drawing: Drawing, from: number, to: number): Drawing {
  const { area, still, move, movesIn = area } = drawing;
  const fade = (g: Pen, { x, y, w, h }: Area) => {
    const G = g.createLinearGradient(0, from, 0, to);
    G.addColorStop(0, "#000");
    G.addColorStop(1, "transparent");
    g.globalCompositeOperation = "destination-in";
    g.fillStyle = G;
    g.fillRect(x, y, w, h);
    g.globalCompositeOperation = "source-over";
  };
  return {
    ...drawing,
    still:
      still &&
      ((g) => {
        still(g);
        fade(g, area);
      }),
    move:
      move &&
      ((g, t) => {
        move(g, t);
        if (movesIn.y + movesIn.h > from) fade(g, movesIn);
      }),
  };
}
