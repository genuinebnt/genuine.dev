import { cloneElement, isValidElement, type CSSProperties, type ReactElement, type ReactNode } from "react";
import { CX, WIDE_CX } from "./draw";

/**
 * Most motifs are authored on the narrow 240-wide canvas; a card's cover frame is much wider, so they
 * are drawn on the wide one by spreading every horizontal coordinate around the centre by `SPREAD`.
 * Widths and horizontal travel grow with it, so boxes get wider and bolder, while heights, radii and
 * strokes stay put, so circles stay circles. Motifs authored on the wide canvas (`NATIVE_WIDE_MOTIFS`)
 * skip this.
 */
export const SPREAD = 1.5;

const wideX = (x: number) => +(WIDE_CX + (x - CX) * SPREAD).toFixed(2);
const wideLength = (length: number) => +(length * SPREAD).toFixed(2);
const mapNumber = (value: unknown, map: (n: number) => number) => (typeof value === "number" || (typeof value === "string" && value.trim() !== "" && !Number.isNaN(+value)) ? map(+value) : value);

/** Spreads the x coordinates of a path: absolute ones are re-centred, relative ones (`l`, `h`, ...) grow. */
const widePath = (d: string) =>
  d.replace(/([MLHVQTCSmlhvqtcs])([^MLHVQTCSZAmlhvqtcszaZ]*)/g, (_, command: string, numbers: string) => {
    const values = numbers.match(/-?\d*\.?\d+/g) ?? [];
    const relative = command === command.toLowerCase();
    if (command.toLowerCase() === "v") return command + values.join(" ");
    const horizontalOnly = command.toLowerCase() === "h";
    const spreadValue = (value: string) => String(relative ? wideLength(+value) : wideX(+value));
    return command + values.map((value, i) => (horizontalOnly || i % 2 === 0 ? spreadValue(value) : value)).join(" ");
  });

const widePoints = (points: string) => points.replace(/(-?[\d.]+),(-?[\d.]+)/g, (_, x: string, y: string) => `${wideX(+x)},${y}`);

/** `translate(x y)` travel in a transform attribute (a resting pose) and `rotate(deg x y)` pivots. */
const wideTransform = (transform: string) =>
  transform
    .replace(/translate\((-?[\d.]+)([ ,])/g, (_, x: string, sep: string) => `translate(${wideLength(+x)}${sep}`)
    .replace(/rotate\((-?[\d.]+) (-?[\d.]+) /g, (_, degrees: string, x: string) => `rotate(${degrees} ${wideX(+x)} `);

/** Keyframes written by `Script.play`: every stop is `translate(Xpx,Ypx)`. */
const wideKeyframes = (css: string) => css.replace(/translate\((-?[\d.]+)px,/g, (_, x: string) => `translate(${wideLength(+x)}px,`);

const wideStyle = (style: CSSProperties & Record<string, unknown>) => {
  const dx = style["--dx"];
  return typeof dx === "string" && dx.endsWith("px") ? { ...style, "--dx": `${wideLength(parseFloat(dx))}px` } : style;
};

const SPREAD_ATTRIBUTES: Record<string, (value: unknown) => unknown> = {
  x: (v) => mapNumber(v, wideX),
  cx: (v) => mapNumber(v, wideX),
  x1: (v) => mapNumber(v, wideX),
  x2: (v) => mapNumber(v, wideX),
  width: (v) => mapNumber(v, wideLength),
  rx: (v) => mapNumber(v, wideLength),
  d: (v) => (typeof v === "string" ? widePath(v) : v),
  points: (v) => (typeof v === "string" ? widePoints(v) : v),
  transform: (v) => (typeof v === "string" ? wideTransform(v) : v),
};

/** Spreads a drawing built on the narrow canvas across the wide one. */
export function widen(node: ReactNode): ReactNode {
  if (Array.isArray(node)) return node.map(widen);
  if (!isValidElement(node)) return node;
  const element = node as ReactElement<Record<string, unknown>>;
  // Function components here (`Hop`, `Link`, the keyframe sheet) are pure, so they are expanded and spread.
  if (typeof element.type === "function") return widen((element.type as (props: unknown) => ReactNode)(element.props));
  const { children, style, ...attributes } = element.props;
  const spread: Record<string, unknown> = {};
  const isShape = typeof element.type === "string" && element.type !== "style";
  for (const [name, value] of Object.entries(attributes)) {
    // A rect's `rx` is a corner radius, only an ellipse's is a width.
    const map = isShape && !(name === "rx" && element.type !== "ellipse") ? SPREAD_ATTRIBUTES[name] : undefined;
    if (map) spread[name] = map(value);
  }
  if (style) spread.style = wideStyle(style as CSSProperties & Record<string, unknown>);
  if (element.type === "style" && typeof children === "string") return cloneElement(element, spread, wideKeyframes(children));
  // Spread as separate children so React does not ask for keys on what was a static child list.
  return Array.isArray(children) ? cloneElement(element, spread, ...children.map(widen)) : cloneElement(element, spread, widen(children as ReactNode));
}
