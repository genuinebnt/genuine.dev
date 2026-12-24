// @vitest-environment jsdom
import { expect, it } from "vitest";
import { measureFooter } from "./page";

/** An element whose box on the glass is given; jsdom lays nothing out. */
function put(tag: string, className: string, [x, y, w, h]: number[], style = "") {
  const element = document.createElement(tag);
  element.className = className;
  element.style.cssText = style;
  element.getBoundingClientRect = () => new DOMRect(x, y, w, h);
  return element;
}

/** A footer at y 1000 with one bar of 40 in its timeline, which is drawn as tall as `grown` says. */
function footerWithBar(grown: number) {
  const footer = put("footer", "ft2", [0, 1000, 1200, 500]);
  const track = put("div", "ft2-track", [20, 1100, 1100, 76]);
  track.append(put("i", "ft2-bar", [120, 1176 - 40 * grown, 6, 40 * grown], "left: 100px; top: 36px; width: 6px; height: 40px; border-top-left-radius: 2px"));
  footer.append(track);
  document.body.replaceChildren(footer);
  return footer;
}

it("measures a timeline bar where it will stand while it is still growing", () => {
  const stands = measureFooter(footerWithBar(1));
  expect(stands?.bars).toEqual([expect.objectContaining({ x: 120, y: 136, w: 6, h: 40 })]);
  expect(measureFooter(footerWithBar(0.3))).toEqual(stands);
});
