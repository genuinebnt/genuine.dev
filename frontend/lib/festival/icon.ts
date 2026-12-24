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
/**
 * A theme's own sign in a few flat shapes. They are written down and not drawn, because three places show them: the browser's tab, the
 * site's mark in the header, and Settings → Festivals.
 */
export type Icon = readonly Shape[];
export const ICON = 40;
/** What its shapes turn round. */
export const MIDDLE = { x: 20, y: 18 };
/** The sheet for an SVG. */
export const ICON_BOX = `${MIDDLE.x - ICON / 2} ${MIDDLE.y - ICON / 2} ${ICON} ${ICON}`;

/** A circle, or an oval, as a path. */
export const round = (x: number, y: number, a: number, b = a) => `M${x - a} ${y}a${a} ${b} 0 1 0 ${a * 2} 0a${a} ${b} 0 1 0 ${-a * 2} 0Z`;

/** Draws it with its top left corner at 0, 0, `size` across. */
export function drawIcon(g: Pen, icon: Icon, size: number) {
  g.save();
  g.scale(size / ICON, size / ICON);
  g.translate(ICON / 2 - MIDDLE.x, ICON / 2 - MIDDLE.y);
  g.lineCap = g.lineJoin = "round";
  for (const { d, fill, line, width = 1, turn = 0 } of icon) {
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

/** How large it is on the site's mark in the header, whose corner it sits on. */
const ON_MARK = 15;
/** The theme's icon on the upper right corner of the site's mark, as a pin on a lapel. */
export const iconOnMark =
  (icon: Icon): Dress =>
  ({ box }) => ({
    area: { x: box.w - ON_MARK * 0.62, y: -ON_MARK * 0.42, w: ON_MARK, h: ON_MARK },
    still: (g) => {
      g.translate(box.w - ON_MARK * 0.62, -ON_MARK * 0.42);
      drawIcon(g, icon, ON_MARK);
    },
  });
