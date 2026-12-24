import type { Dress } from "./costume";
import { TAU, type Pen } from "./look";

/** One outline of an icon, on a sheet 40 by 40 whose middle is 20, 18. The first ones are at the back. */
export type Shape = {
  /** An SVG path. */
  d: string;
  fill?: string;
  line?: string;
  /** Of `line`; 1 where nothing is said. */
  width?: number;
  /** Turned clockwise round the icon's middle, in degrees. */
  turn?: number;
};
/** The colours of Articles, Series, Wiki and Explore. The first three are also the squares of the site's mark, whose fourth stays empty. */
type AreaColours = readonly [writing: string, series: string, wiki: string, explore: string];
/**
 * A theme's own sign in a few flat shapes. They are written down and not drawn, because three places show them: the browser's tab, the
 * site's mark, and Settings → Festivals.
 */
export type Icon = {
  shapes: readonly Shape[];
  /** How far down the sheet its lowest line reaches: that stands on the squares of the mark. */
  foot: number;
  /** The mark and the menu in the theme's colours. The page has them from styles/_festival-colours.scss, which is written from here. */
  colours: { light: AreaColours; dark: AreaColours };
};
export const ICON = 40;
/** What its shapes turn round. */
export const MIDDLE = { x: 20, y: 18 };
/** The sheet for an SVG. */
export const ICON_BOX = `${MIDDLE.x - ICON / 2} ${MIDDLE.y - ICON / 2} ${ICON} ${ICON}`;

/** A circle, or an oval, as a path. */
export const round = (x: number, y: number, a: number, b = a) => `M${x - a} ${y}a${a} ${b} 0 1 0 ${a * 2} 0a${a} ${b} 0 1 0 ${-a * 2} 0Z`;

/** Draws it with its top left corner at 0, 0, `size` across. */
export function drawIcon(g: Pen, { shapes }: Icon, size: number) {
  g.save();
  g.scale(size / ICON, size / ICON);
  g.translate(ICON / 2 - MIDDLE.x, ICON / 2 - MIDDLE.y);
  g.lineCap = g.lineJoin = "round";
  for (const { d, fill, line, width = 1, turn = 0 } of shapes) {
    g.save();
    g.translate(MIDDLE.x, MIDDLE.y);
    g.rotate((turn / 360) * TAU);
    g.translate(-MIDDLE.x, -MIDDLE.y);
    const path = new Path2D(d);
    if (fill) {
      g.fillStyle = fill;
      g.fill(path);
    }
    if (line) {
      g.strokeStyle = line;
      g.lineWidth = width;
      g.stroke(path);
    }
    g.restore();
  }
  g.restore();
}

/** How large it is on the site's mark. */
const ON_MARK = 15;
/** The theme's icon standing on the two upper squares of the site's mark, so that all four are seen. */
export const iconOnMark =
  (icon: Icon): Dress =>
  ({ box }) => {
    const x = (box.w - ON_MARK) / 2;
    const y = -((icon.foot - MIDDLE.y) / ICON + 0.5) * ON_MARK;
    return {
      area: { x, y, w: ON_MARK, h: ON_MARK },
      still: (g) => {
        g.translate(x, y);
        drawIcon(g, icon, ON_MARK);
      },
    };
  };
