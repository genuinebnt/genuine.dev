import { cloneElement, isValidElement, type CSSProperties, type ReactElement, type ReactNode } from "react";
import { CX, WIDE_CX } from "./draw";

/**
 * Most motifs are authored on the narrow 240-wide canvas; a card's cover frame is much wider, so they
 * are drawn on the wide one by spreading every horizontal coordinate around the centre by `SPREAD`.
 * Widths and horizontal travel grow with it, so boxes get wider and bolder, while heights, radii and
 * strokes stay put, so circles stay circles. Motifs authored on the wide canvas (`NATIVE_WIDE_MOTIFS`)
 * skip this.
 */
export const SPREAD = 1.6;
/** Dots and discs grow a little too, since the spread alone would leave them looking small beside wide boxes. */
const DISC_GROWTH = 1.25;

type Mapper = { x: (x: number) => number; length: (length: number) => number };
const spreadBy = (factor: number): Mapper => ({ x: (x) => +(WIDE_CX + (x - CX) * factor).toFixed(2), length: (length) => +(length * factor).toFixed(2) });
const mapNumber = (value: unknown, map: (n: number) => number) => (typeof value === "number" || (typeof value === "string" && value.trim() !== "" && !Number.isNaN(+value)) ? map(+value) : value);

/** Spreads the x coordinates of a path: absolute ones are re-centred, relative ones (`l`, `h`, ...) grow. */
const widePath = (d: string, m: Mapper) =>
  d.replace(/([MLHVQTCSmlhvqtcs])([^MLHVQTCSZAmlhvqtcszaZ]*)/g, (_, command: string, numbers: string) => {
    const values = numbers.match(/-?\d*\.?\d+/g) ?? [];
    const relative = command === command.toLowerCase();
    if (command.toLowerCase() === "v") return command + values.join(" ");
    const horizontalOnly = command.toLowerCase() === "h";
    const spreadValue = (value: string) => String(relative ? m.length(+value) : m.x(+value));
    return command + values.map((value, i) => (horizontalOnly || i % 2 === 0 ? spreadValue(value) : value)).join(" ");
  });

const widePoints = (points: string, m: Mapper) => points.replace(/(-?[\d.]+),(-?[\d.]+)/g, (_, x: string, y: string) => `${m.x(+x)},${y}`);

/** `translate(x y)` travel in a transform attribute (a resting pose) and `rotate(deg x y)` pivots. */
const wideTransform = (transform: string, m: Mapper) =>
  transform
    .replace(/translate\((-?[\d.]+)([ ,])/g, (_, x: string, sep: string) => `translate(${m.length(+x)}${sep}`)
    .replace(/rotate\((-?[\d.]+) (-?[\d.]+) /g, (_, degrees: string, x: string) => `rotate(${degrees} ${m.x(+x)} `);

/**
 * The wide drawing's own name for a script's keyframes. Both drawings are in the page at once and the last keyframes with a name win,
 * so under the narrow one's name the wide drawing would move the narrow one's shorter distances.
 */
const wideName = (name: string) => `${name}w`;

/** Keyframes written by `Script.play`: every stop is `translate(Xpx,Ypx)`. */
const wideKeyframes = (css: string, m: Mapper) =>
  css.replace(/@keyframes ([\w-]+)/g, (_, name: string) => `@keyframes ${wideName(name)}`).replace(/translate\((-?[\d.]+)px,/g, (_, x: string) => `translate(${m.length(+x)}px,`);

const wideStyle = (style: CSSProperties & Record<string, unknown>, m: Mapper) => {
  const wide = { ...style };
  const dx = style["--dx"];
  if (typeof dx === "string" && dx.endsWith("px")) wide["--dx"] = `${m.length(parseFloat(dx))}px`;
  if (typeof style.animationName === "string") wide.animationName = wideName(style.animationName);
  return wide;
};

const ATTRIBUTES: Record<string, (value: unknown, m: Mapper) => unknown> = {
  x: (v, m) => mapNumber(v, m.x),
  cx: (v, m) => mapNumber(v, m.x),
  x1: (v, m) => mapNumber(v, m.x),
  x2: (v, m) => mapNumber(v, m.x),
  width: (v, m) => mapNumber(v, m.length),
  r: (v) => mapNumber(v, (r) => +(r * DISC_GROWTH).toFixed(2)),
  d: (v, m) => (typeof v === "string" ? widePath(v, m) : v),
  points: (v, m) => (typeof v === "string" ? widePoints(v, m) : v),
  transform: (v, m) => (typeof v === "string" ? wideTransform(v, m) : v),
};

/** Spreads a drawing built on the narrow canvas across the wide one. */
export const widen = (node: ReactNode): ReactNode => spreadNode(node, SPREAD);

/**
 * Inside a rotating group (`a-spin`) the factor drops to 1: turning stretched geometry would not be a
 * rigid rotation (an arm would outgrow the circle it sweeps), so the group is moved to the wide
 * canvas's centre, not stretched.
 */
function spreadNode(node: ReactNode, factor: number): ReactNode {
  if (Array.isArray(node)) return node.map((child) => spreadNode(child, factor));
  if (!isValidElement(node)) return node;
  const element = node as ReactElement<Record<string, unknown>>;
  // Function components here (`Hop`, `Link`, the keyframe sheet) are pure, so they are expanded and spread.
  if (typeof element.type === "function") {
    const expanded = spreadNode((element.type as (props: unknown) => ReactNode)(element.props), factor);
    // The key sat on the component, and React still needs it on the list item that replaces it.
    return element.key !== null && isValidElement(expanded) ? cloneElement(expanded, { key: element.key }) : expanded;
  }
  const { children, style, className, ...attributes } = element.props;
  const inside = typeof className === "string" && className.split(" ").includes("a-spin") ? 1 : factor;
  const mapper = spreadBy(factor);
  const spread: Record<string, unknown> = {};
  const isShape = typeof element.type === "string" && element.type !== "style";
  for (const [name, value] of Object.entries(attributes)) {
    const map = isShape ? ATTRIBUTES[name] : undefined;
    // A rect's `rx` is a corner radius and stays; only an ellipse's `rx` is a width.
    if (map) spread[name] = map(value, mapper);
    else if (isShape && name === "rx" && element.type === "ellipse") spread[name] = mapNumber(value, mapper.length);
  }
  if (style) spread.style = wideStyle(style as CSSProperties & Record<string, unknown>, mapper);
  if (element.type === "style" && typeof children === "string") return cloneElement(element, spread, wideKeyframes(children, mapper));
  // Spread as separate children so React does not ask for keys on what was a static child list.
  return Array.isArray(children) ? cloneElement(element, spread, ...children.map((child) => spreadNode(child, inside))) : cloneElement(element, spread, spreadNode(children as ReactNode, inside));
}
