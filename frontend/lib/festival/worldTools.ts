import { edge, type Costume, type Drawing, type Part } from "./costume";
import { smooth, type Box, type Pen } from "./look";
import { besideParts, besideSign, footOf, onFacts, timerRing, workingSign, type Nowhere } from "./onTools";
import { at } from "./pen";
import { onStrip, type AlongStrip } from "./strip";

/** One thing in a place: how far from its middle it stands, what it is with its foot at 0, 0, and its size. What is further back comes first. */
export type Stand = readonly [from: number, draw: (g: Pen) => void, size?: number];

/** What a world of its own draws on the pages beyond Home and on the site's own tools. Everything stands with its foot at 0, 0. */
export type WorldTools = {
  /** A strip of the world from `x`, `w` wide: its ground is at `y`, and what is far behind is up to `high` tall. It thins out at both ends. */
  land: (g: Pen, x: number, w: number, y: number, high: number) => void;
  /**
   * The one place beside the Articles page's title, and the corner of it that fits there on a phone. Its things keep together however wide
   * the page is, within `WIDE_PLACE` and `SMALL_PLACE`, and nothing is taller than 116.
   */
  shelf: { stands: readonly Stand[]; few: readonly Stand[]; moves?: (g: Pen, put: (...stand: Stand) => void, t: number, wide: boolean) => void };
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
  timer: (g: Pen, R: number, share: number, small: boolean) => void;
  strip: AlongStrip;
  parts: (g: Pen, x: number, foot: number, rows: Part["rows"], phone: boolean) => void;
  /** Round the medal of a finished post, its middle at 0, 0. Words begin 14 to its right: nothing there reaches further than 8 out. `p` goes from 0 to 1 when the post has just been finished. */
  medal: (g: Pen, R: number, p: number) => void;
};

/** Narrower than this nothing fits beside the title, and under `WIDE` only a few things do. */
const NARROWEST = 60;
const WIDE = 300;
const TALLEST = 124;
/** How much ground the place beside the title takes, across, with its thin ends, and on a phone. */
const WIDE_PLACE = 460;
const SMALL_PLACE = 170;
const PERCH = 76;
/** Seconds in which a medal's own things come. */
const MEDAL = 1.4;

/** A world's drawings for those parts, or `null` for a part that is not one of them. */
export function worldTools(tools: WorldTools): Costume["dress"] {
  const shelf = ({ room }: Part): Drawing | null => {
    if (!room || room.w < NARROWEST) return null;
    const wide = room.w >= WIDE;
    const across = wide ? WIDE_PLACE : SMALL_PLACE;
    const size = Math.min(1, room.w / across);
    // Whole pixels, for a world that is drawn in them.
    const [middle, y] = [Math.round(room.x + room.w - (across * size) / 2), room.floor - 1];
    const { stands, few, moves } = tools.shelf;
    const inPlace = (g: Pen, draw: () => void) => at(g, middle, y, 0, size, draw);
    const put = (g: Pen) => (from: number, draw: (g: Pen) => void, scale = 1) => at(g, from, 0, 0, scale, () => draw(g));
    return {
      area: { x: middle - (across * size) / 2 - 10, y: y - TALLEST, w: across * size + 20, h: TALLEST + 5 },
      still: (g) =>
        inPlace(g, () => {
          tools.land(g, -across / 2, across, 0, wide ? 34 : 22);
          for (const stand of wide ? stands : few) put(g)(...stand);
        }),
      move: moves && ((g, t) => inPlace(g, () => moves(g, put(g), t, wide))),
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

  return (part) => {
    const { box, index } = part;
    switch (part.kind) {
      case "shelf":
        return shelf(part);
      case "lost":
      case "empty":
        return nowhere(part);
      case "search":
        return search(part);
      case "panel":
        return panel(part);
      case "lead":
        return onFacts(part, { ground: (g, x, w, floor) => tools.land(g, x, w, floor - 1, 19), stands: [...tools.facts] });
      case "key":
        return { area: edge(box, 7, 3), still: (g) => tools.key(g, box.w, index) };
      case "welcome":
        return besideSign(part, tools.welcome);
      case "thinking":
        return workingSign(part, tools.working);
      case "timer":
        return timerRing(part, tools.timer);
      case "strip":
        return onStrip(tools.strip)(part);
      case "parts":
        return besideParts(part, tools.parts);
      case "medal":
        return medal(part);
      default:
        return null;
    }
  };
}
