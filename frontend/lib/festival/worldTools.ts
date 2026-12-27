import { edge, type Drawing, type Part, type PartKind, type Parts } from "./costume";
import { TAU, seeded, smooth, type Box, type Pen } from "./look";
import { besideParts, besideSign, footOf, onFacts, workingSign, type Nowhere } from "./onTools";
import { at } from "./pen";
import { onStrip, type AlongStrip } from "./strip";
import { HIGHEST, LONGEST, OVER_ROW, TALLEST, WIDE_PLACE, vistaIn, type Vista } from "./vista";

/** One thing in a place: how far from its middle it stands, what it is with its foot at 0, 0, and its size. What is further back comes first. */
export type Stand = readonly [from: number, draw: (g: Pen) => void, size?: number];

/**
 * One place beside a page's title. Its things keep together within `WIDE_PLACE`, and nothing is taller than 116. Where there is more room
 * the world goes on to the left of them (`WorldTools.onward`).
 */
export type Place = {
  stands: readonly Stand[];
  /** What is further along, left of -230, or simply far away: each is drawn only where there is room for it. */
  farther?: readonly Stand[];
  /** What moves in it. Its ground begins at `from`; on a phone there is only a corner of it, and `from` is nearly 0. */
  moves?: (g: Pen, put: (...stand: Stand) => void, t: number, from: number) => void;
};

/** What a world of its own draws on the pages beyond Home and on the site's own tools. Everything stands with its foot at 0, 0. */
export type WorldTools = {
  /** A strip of the world from `x`, `w` wide: its ground is at `y`, and what is far behind is up to `high` tall. It thins out at both ends. */
  land: (g: Pen, x: number, w: number, y: number, high: number) => void;
  /** The land where a wide page has room for more of it: from `x` to the end of the place, whose things that belong together stand on the last `WIDE_PLACE` of it. */
  onward: (g: Pen, x: number, w: number, high: number) => void;
  /** For a world whose ground hangs in the air beside a title: by how much, what is under it, and what it is there in place of `land`: something in the air has two ends. */
  aloft?: { by: number; under: (g: Pen, x: number, w: number) => void; land: WorldTools["land"] };
  /** Beside the Articles page's title, and `few`: the corner of it that fits beside any title on a phone, within `SMALL_PLACE`. */
  shelf: (Place | Vista) & { few: readonly Stand[]; fewMove?: Place["moves"] };
  /** Beside the titles of the owner's Library and Calendar. */
  library: Place | Vista;
  calendar: Place | Vista;
  /** On the facts over ⌘K's rows, about 50 high: one in each from the last to the first, and all three where one has the row to itself. */
  facts: readonly [(g: Pen) => void, (g: Pen) => void, (g: Pen) => void];
  /** On the right end of ⌘K's top edge: up to 72 high, and 130 to the left of its foot. */
  perch: (g: Pen) => void;
  /** What lies along the top edge of anything that opens over a page. */
  panel: (g: Pen, box: Box) => void;
  /** On the edge of one of the keys along ⌘K's foot. */
  key: (g: Pen, w: number, index: number) => void;
  /** Where a page, or a search, comes to nothing. `s` is how large things are there. */
  lost: { deep: { phone: number; wide: number }; headroom: { phone: number; empty: number; lost: number }; draw: (g: Pen, foot: Nowhere, s: number) => void };
  /** On both sides of the assistant's sign, which takes the middle 60. */
  welcome: (g: Pen) => void;
  /** In place of that sign while it works. */
  working: (g: Pen, t: number) => void;
  strip: AlongStrip;
  parts: (g: Pen, x: number, foot: number, rows: Part["rows"], phone: boolean) => void;
  /** Round the medal of a finished post, its middle at 0, 0. Words begin 14 to its right: nothing there reaches further than 8 out. `p` goes from 0 to 1 when the post has just been finished. */
  medal: (g: Pen, R: number, p: number) => void;
};

/** How tall what is far away is along a stretch from 0 to 1: it gathers round `middle` and is low elsewhere, so nothing repeats at even distances. */
export const gathers = (middle: number, wide = 0.2, low = 0.36) => (u: number) => low + (1 - low) * Math.exp(-(((u - middle) / wide) ** 2));
/** The stars over a stretch of ground, fewer at both ends and low down. */
export function nightStars(g: Pen, x: number, w: number) {
  const q = seeded(12);
  for (let i = 0; i < w / 9; i++) {
    const [u, up, size] = [q(), q(), q()];
    g.fillStyle = `rgba(214,222,255,${(0.2 + size * 0.5) * smooth(u * 6) * smooth((1 - u) * 6)})`;
    g.beginPath();
    g.arc(x + u * w, -26 - Math.sqrt(up) * 92, 0.4 + size ** 4 * 0.7, 0, TAU);
    g.fill();
  }
}
/** Whether only a corner of a place is drawn, as on a phone. */
export const isCorner = (from: number) => from > -SMALL_PLACE;
/** Narrower than this nothing fits beside the title, and under `WIDE` only a few things do. */
const NARROWEST = 60;
const WIDE = 300;
/** How much of it a phone has beside a row of controls. */
const SMALL_PLACE = 90;
/** The ground thins out at its end: nothing stands on the last of it. */
export const THIN = 84;
const PERCH = 76;
/** Seconds in which a medal's own things come. */
const MEDAL = 1.4;

/** The parts of a page beyond Home, and of the site's own tools. */
type Beyond = Extract<PartKind, "shelf" | "heading" | "calendar" | "lost" | "empty" | "search" | "panel" | "lead" | "key" | "welcome" | "thinking" | "strip" | "parts" | "medal">;

export function worldTools(tools: WorldTools): Pick<Parts, Beyond> {
  const { few } = tools.shelf;
  const up = tools.aloft?.by ?? 0;
  const land = tools.aloft?.land ?? tools.land;
  const besideTitle = ({ room }: Part, place: Place | Vista): Drawing | null => {
    if (!room || room.w < NARROWEST) return null;
    const wide = room.w >= WIDE;
    if (wide && "view" in place) return vistaIn(room, place);
    const { stands, farther = [], moves: movesThere } = "view" in place ? { stands: [] } : place;
    // A phone shows the same corner on every page, and what moves in it is part of that corner.
    const moves = wide ? movesThere : (tools.shelf.fewMove ?? ("view" in tools.shelf ? undefined : tools.shelf.moves));
    const across = wide ? WIDE_PLACE : SMALL_PLACE;
    // A low row, as in Analytics, has a smaller place: at full size its roofs would be cut off by the bar above.
    const size = Math.min(1, room.w / across, wide ? (room.tall + OVER_ROW) / HIGHEST : 1);
    // Whole pixels, for a world that is drawn in them.
    const [middle, y] = [Math.round(room.x + room.w - (across * size) / 2), room.floor - 1];
    const ground = y - Math.round(up * size);
    const inPlace = (g: Pen, draw: () => void) => at(g, middle, ground, 0, size, draw);
    const put = (g: Pen) => (from: number, draw: (g: Pen) => void, scale = 1) => at(g, from, 0, 0, scale, () => draw(g));
    const long = Math.min(room.free / size, LONGEST);
    const from = wide && long > across + THIN ? across / 2 - long : -across / 2;
    // A phone's strip goes from edge to edge of the screen, and wider than that the page could be pushed sideways.
    const sides = room.isStrip ? { x: room.x, w: room.w } : { x: middle + from * size - 10, w: (across / 2 - from) * size + 20 };
    return {
      area: { ...sides, y: y - TALLEST, h: TALLEST + 5 },
      still: (g) =>
        inPlace(g, () => {
          at(g, 0, up, 0, 1, () => tools.aloft?.under(g, from, across / 2 - from));
          if (from < -across / 2) tools.onward(g, from, across / 2 - from, 34);
          else land(g, -across / 2, across, 0, wide ? 34 : 22);
          for (const stand of wide ? [...farther.filter(([x]) => x > from + THIN), ...stands] : few) put(g)(...stand);
        }),
      move: moves && ((g, t) => inPlace(g, () => moves(g, put(g), t, from))),
    };
  };
  const nowhere = (part: Part): Drawing => {
    const { deep, headroom, draw } = tools.lost;
    const foot = footOf(part, deep, headroom);
    return {
      area: foot.area,
      still: (g) => {
        g.save();
        foot.clip(g);
        draw(g, foot, foot.phone ? 0.8 : 1.45);
        g.restore();
      },
    };
  };
  const panel = ({ box }: Part, above = 16): Drawing => ({ area: { x: -8, y: -above, w: box.w + 16, h: above + 12 }, still: (g) => tools.panel(g, box) });
  const search = (part: Part): Drawing => {
    const { box } = part;
    return {
      ...panel(part, PERCH),
      still: (g) => {
        g.save();
        // Light from there stays behind the box.
        g.beginPath();
        g.rect(-8, -PERCH, box.w + 16, PERCH + 1);
        g.clip();
        at(g, box.w - 30, 0, 0, 1, () => tools.perch(g));
        g.restore();
        tools.panel(g, box);
      },
    };
  };
  const medal = ({ box, fresh }: Part): Drawing => ({
    area: { x: -34, y: -34, w: box.w + 68, h: box.h + 68 },
    arrives: { lasts: MEDAL, plays: fresh, draw: (g, p) => at(g, box.w / 2, box.h / 2, 0, 1, () => tools.medal(g, box.w / 2, smooth(p))) },
  });

  return {
    shelf: (part) => besideTitle(part, tools.shelf),
    heading: (part) => besideTitle(part, tools.library),
    calendar: (part) => besideTitle(part, tools.calendar),
    lost: nowhere,
    empty: nowhere,
    search,
    panel: (part) => panel(part),
    lead: (part) => onFacts(part, { ground: (g, x, w, floor) => tools.land(g, x, w, floor - 1, 19), stands: [...tools.facts] }),
    key: ({ box, index }) => ({ area: edge(box, 7, 3), still: (g) => tools.key(g, box.w, index) }),
    welcome: (part) => besideSign(part, tools.welcome),
    thinking: (part) => workingSign(part, tools.working),
    strip: onStrip(tools.strip),
    parts: (part) => besideParts(part, tools.parts),
    medal,
  };
}
