/**
 * WCAG contrast for the topic colours. A topic keeps one fixed hex across every theme,
 * so the Topics settings check it against each theme a reader can pick and, when it
 * falls short, suggest the nearest colour of the same hue that doesn't.
 */

/**
 * The bar a topic colour has to clear: WCAG AA for large text and UI parts (3:1).
 * The stricter 4.5:1 can't hold for one fixed colour across dark and light themes at
 * once (it would need to be lighter than ~18% and darker than ~17% luminance), and
 * topic colours mark pills, bars and headings rather than body text.
 */
export const TOPIC_CONTRAST_MIN = 3;

export type Background = { name: string; bg: string };

/** `#rrggbb` → [r, g, b] in 0–255, or null for anything else. */
export function parseHex(hex: string): [number, number, number] | null {
  const match = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return null;
  const value = parseInt(match[1], 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/** WCAG relative luminance, 0 (black) to 1 (white). */
export function relativeLuminance(hex: string): number {
  const rgb = parseHex(hex);
  if (!rgb) return 0;
  const [r, g, b] = rgb.map((channel) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two colours, 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** The background this colour reads worst on, and how badly. */
export function worstContrast(color: string, backgrounds: Background[]): { ratio: number; against: string } {
  let worst = { ratio: Infinity, against: "" };
  for (const { name, bg } of backgrounds) {
    const ratio = contrastRatio(color, bg);
    if (ratio < worst.ratio) worst = { ratio, against: name };
  }
  return worst;
}

/**
 * The colour of the same hue and saturation, with the lightness closest to the original,
 * that clears `min` on every background; null when no lightness does.
 */
export function suggestPassing(color: string, backgrounds: Background[], min = TOPIC_CONTRAST_MIN): string | null {
  const rgb = parseHex(color);
  if (!rgb) return null;
  const [h, s, l] = rgbToHsl(rgb);
  let best: { hex: string; distance: number } | null = null;
  for (let step = 0; step <= 100; step += 1) {
    const hex = rgbToHex(hslToRgb([h, s, step / 100]));
    if (worstContrast(hex, backgrounds).ratio < min) continue;
    const distance = Math.abs(step / 100 - l);
    if (!best || distance < best.distance) best = { hex, distance };
  }
  return best?.hex ?? null;
}

function rgbToHsl([r, g, b]: [number, number, number]): [number, number, number] {
  const [rn, gn, bn] = [r / 255, g / 255, b / 255];
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === rn ? (gn - bn) / d + (gn < bn ? 6 : 0) : max === gn ? (bn - rn) / d + 2 : (rn - gn) / d + 4;
  return [h / 6, s, l];
}

function hslToRgb([h, s, l]: [number, number, number]): [number, number, number] {
  if (s === 0) return [l, l, l].map((c) => Math.round(c * 255)) as [number, number, number];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const channel = (t: number) => {
    const tt = t < 0 ? t + 1 : t > 1 ? t - 1 : t;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  return [channel(h + 1 / 3), channel(h), channel(h - 1 / 3)].map((c) => Math.round(c * 255)) as [number, number, number];
}

function rgbToHex(rgb: [number, number, number]): string {
  return `#${rgb.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}
