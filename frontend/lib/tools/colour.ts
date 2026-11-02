/**
 * Colour conversion between hex, rgb, hsl and oklch (the site's own colour space),
 * and WCAG contrast between two colours.
 */

import type { ToolResult } from "./types";

type Rgb = { r: number; g: number; b: number; a: number };

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const round = (value: number, places = 0) => Number(value.toFixed(places));

function parseHex(text: string): Rgb | null {
  const m = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(text);
  if (!m) return null;
  const digits = m[1].length <= 4 ? m[1].split("").map((d) => d + d).join("") : m[1];
  const byte = (at: number) => parseInt(digits.slice(at, at + 2), 16);
  return { r: byte(0), g: byte(2), b: byte(4), a: digits.length === 8 ? byte(6) / 255 : 1 };
}

/** Numbers inside `fn( … )`, split on commas, spaces or a slash; `%` is kept so each reader can scale it. */
function functionArguments(text: string, name: string): string[] | null {
  const m = new RegExp(`^${name}a?\\(\\s*([^)]*)\\)$`).exec(text);
  if (!m) return null;
  const parts = m[1].split(/[\s,/]+/).filter(Boolean);
  return parts.length >= 3 && parts.length <= 4 ? parts : null;
}

function number(part: string, percentScale: number): number | null {
  const m = /^(-?\d*\.?\d+)(%|deg)?$/.exec(part);
  if (!m) return null;
  return m[2] === "%" ? (Number(m[1]) / 100) * percentScale : Number(m[1]);
}

function alpha(parts: string[]): number {
  return parts[3] === undefined ? 1 : clamp(number(parts[3], 1) ?? 1, 0, 1);
}

function parseRgb(text: string): Rgb | null {
  const parts = functionArguments(text, "rgb");
  if (!parts) return null;
  const [r, g, b] = parts.slice(0, 3).map((part) => number(part, 255));
  return r == null || g == null || b == null ? null : { r: clamp(r, 0, 255), g: clamp(g, 0, 255), b: clamp(b, 0, 255), a: alpha(parts) };
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}

function parseHsl(text: string): Rgb | null {
  const parts = functionArguments(text, "hsl");
  if (!parts) return null;
  const h = number(parts[0], 360);
  const s = number(parts[1], 1);
  const l = number(parts[2], 1);
  if (h == null || s == null || l == null || !parts[1].endsWith("%") || !parts[2].endsWith("%")) return null;
  const [r, g, b] = hslToRgb(((h % 360) + 360) % 360, clamp(s, 0, 1), clamp(l, 0, 1));
  return { r, g, b, a: alpha(parts) };
}

const toLinear = (channel: number) => {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const fromLinear = (linear: number) => {
  const c = linear <= 0.0031308 ? linear * 12.92 : 1.055 * linear ** (1 / 2.4) - 0.055;
  return clamp(c, 0, 1) * 255;
};

/** Björn Ottosson's OKLab, the space `oklch()` is cut from. */
function rgbToOklch({ r, g, b }: Rgb): { l: number; c: number; h: number } {
  const [lr, lg, lb] = [toLinear(r), toLinear(g), toLinear(b)];
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  const lightness = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const chroma = Math.hypot(a, bb);
  return { l: lightness, c: chroma, h: chroma < 1e-4 ? 0 : ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360 };
}

function parseOklch(text: string): Rgb | null {
  const parts = functionArguments(text, "oklch");
  if (!parts) return null;
  const lightness = number(parts[0], 1);
  const chroma = number(parts[1], 0.4);
  const hue = number(parts[2], 360);
  if (lightness == null || chroma == null || hue == null) return null;
  const a = chroma * Math.cos((hue * Math.PI) / 180);
  const b = chroma * Math.sin((hue * Math.PI) / 180);
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return {
    r: fromLinear(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    g: fromLinear(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    b: fromLinear(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
    a: alpha(parts),
  };
}

function parseColour(text: string): Rgb | null {
  const t = text.trim().toLowerCase();
  return parseHex(t) ?? parseRgb(t) ?? parseHsl(t) ?? parseOklch(t);
}

function toHsl({ r, g, b }: Rgb): { h: number; s: number; l: number } {
  const [rn, gn, bn] = [r / 255, g / 255, b / 255];
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === rn ? ((gn - bn) / d) % 6 : max === gn ? (bn - rn) / d + 2 : (rn - gn) / d + 4;
  return { h: (h * 60 + 360) % 360, s, l };
}

function forms(colour: Rgb) {
  const byte = (v: number) => Math.round(v);
  const hex = `#${[colour.r, colour.g, colour.b].map((v) => byte(v).toString(16).padStart(2, "0")).join("")}${colour.a < 1 ? byte(colour.a * 255).toString(16).padStart(2, "0") : ""}`;
  const withAlpha = colour.a < 1 ? ` / ${round(colour.a, 2)}` : "";
  const hsl = toHsl(colour);
  const ok = rgbToOklch(colour);
  return {
    hex,
    rgb: `rgb(${byte(colour.r)} ${byte(colour.g)} ${byte(colour.b)}${withAlpha})`,
    hsl: `hsl(${round(hsl.h)} ${round(hsl.s * 100)}% ${round(hsl.l * 100)}%${withAlpha})`,
    oklch: `oklch(${round(ok.l * 100, 1)}% ${round(ok.c, 3)} ${round(ok.h, 1)}${withAlpha})`,
  };
}

function luminance({ r, g, b }: Rgb): number {
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function contrastRatio(a: Rgb, b: Rgb): number {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

const WORD_COLOURS: Record<string, string> = { white: "#ffffff", black: "#000000" };

function colourOrWord(text: string): Rgb | null {
  const t = text.trim().toLowerCase();
  return parseColour(WORD_COLOURS[t] ?? t);
}

export function recogniseColours(raw: string): ToolResult[] | null {
  const text = raw.trim();
  const contrast = /^contrast\s+([^\s(]+\([^)]*\)|\S+)\s+(?:(?:on|vs|and|against|with)\s+)?(.+)$/i.exec(text);
  if (contrast) {
    const [foreground, background] = [colourOrWord(contrast[1]), colourOrWord(contrast[2])];
    if (!foreground || !background) return null;
    const ratio = contrastRatio(foreground, background);
    const verdict = (needed: number) => (ratio >= needed ? "pass" : "fail");
    return [{
      id: "colour:contrast",
      kind: "colour",
      title: `${round(ratio, 2)} : 1`,
      sub: `contrast of ${forms(foreground).hex} on ${forms(background).hex}`,
      copy: `${round(ratio, 2)}:1`,
      swatch: forms(foreground).hex,
      facts: [["AA text", verdict(4.5)], ["AA large text", verdict(3)], ["AAA text", verdict(7)]],
    }];
  }
  const colour = parseColour(text);
  if (!colour) return null;
  const all = forms(colour);
  // Show the form the reader did not type first, since that is the one they came for.
  const typedHex = text.startsWith("#");
  const answer = typedHex ? all.rgb : all.hex;
  return [{
    id: "colour:convert",
    kind: "colour",
    title: answer,
    sub: `colour ${text.toLowerCase()}`,
    copy: answer,
    swatch: all.hex,
    facts: [["Hex", all.hex], ["RGB", all.rgb], ["HSL", all.hsl], ["OKLCH", all.oklch]],
  }];
}
