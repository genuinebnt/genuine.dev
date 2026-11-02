import { contrastRatio, parseHex } from "./contrast";
import { THEME_PALETTES } from "./themePalettes";

/** Accent text needs to read as body-size text on the page, so it clears WCAG AA for normal text. */
export const ACCENT_CONTRAST_MIN = 4.5;

export interface AccentTone {
  hex: string;
  /** Contrast against the hardest-to-read theme background of this mode. */
  ratio: number;
  /** Whether the picked colour had to be lightened or darkened to be readable. */
  adjusted: boolean;
}

export interface CustomAccent {
  dark: AccentTone;
  light: AccentTone;
}

/** Backgrounds an accent sits on in each mode: every built-in theme's page and panel colour. */
const BACKGROUNDS = {
  dark: THEME_PALETTES.filter((p) => !p.key.endsWith("-light")).flatMap((p) => [p.bg, p.surface]),
  light: THEME_PALETTES.filter((p) => p.key.endsWith("-light")).flatMap((p) => [p.bg, p.surface]),
};

function hexToHsl(hex: string): [number, number, number] {
  const [r, g, b] = (parseHex(hex) ?? [0, 0, 0]).map((c) => c / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lightness = (max + min) / 2;
  if (max === min) return [0, 0, lightness];
  const span = max - min;
  const saturation = lightness > 0.5 ? span / (2 - max - min) : span / (max + min);
  const hue = max === r ? (g - b) / span + (g < b ? 6 : 0) : max === g ? (b - r) / span + 2 : (r - g) / span + 4;
  return [hue * 60, saturation, lightness];
}

function hslToHex(hue: number, saturation: number, lightness: number): string {
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const channel = (offset: number) => {
    const k = (offset + hue / 30) % 12;
    return lightness - (chroma / 2) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return `#${[0, 8, 4].map((n) => Math.round(channel(n) * 255).toString(16).padStart(2, "0")).join("")}`;
}

function worstRatio(hex: string, backgrounds: string[]): number {
  return Math.min(...backgrounds.map((bg) => contrastRatio(hex, bg)));
}

/** Moves the lightness toward white (dark mode) or black (light mode), keeping hue, until the colour is readable. */
function toneFor(hex: string, mode: "dark" | "light"): AccentTone {
  const backgrounds = BACKGROUNDS[mode];
  const [hue, saturation, start] = hexToHsl(hex);
  const step = mode === "dark" ? 0.01 : -0.01;
  let lightness = start;
  let candidate = hex;
  while (worstRatio(candidate, backgrounds) < ACCENT_CONTRAST_MIN && lightness >= 0 && lightness <= 1) {
    lightness += step;
    candidate = hslToHex(hue, saturation, Math.min(1, Math.max(0, lightness)));
  }
  return { hex: candidate, ratio: worstRatio(candidate, backgrounds), adjusted: candidate !== hex };
}

/** The dark- and light-mode values of a picked colour, each adjusted so accent text reads on every theme of that mode. */
export function customAccent(hex: string): CustomAccent {
  return { dark: toneFor(hex, "dark"), light: toneFor(hex, "light") };
}
