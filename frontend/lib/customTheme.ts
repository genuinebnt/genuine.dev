/**
 * Custom themes: an owner defines a palette once, stored in the database, and it works
 * everywhere a built-in theme does — no code change, no rebuild.
 *
 * A theme is only four colours (background, surface, text, accent). The rest of the ~20
 * CSS variables the app needs are *derived* here, so the builder stays simple and the
 * result stays coherent. Structural tokens (borders, muted text, surface2) are mixed
 * from those four with `color-mix`; the semantic family (blue/purple/green/…), used by
 * callouts, topics and charts, is inherited from the built-in dark or light palette
 * depending on whether the background is light.
 */

export interface CustomTheme {
  /** `data-theme` value; also the id. Lowercase, hyphenated, not a built-in key. */
  slug: string;
  name: string;
  bg: string;
  surface: string;
  text: string;
  accent: string;
}

/** The semantic accent family, inherited by custom themes from the closest built-in. */
const SEMANTIC_DARK = { blue: "#60a5fa", purple: "#a78bfa", pink: "#e879f9", green: "#34d399", warn: "#f59e0b" };
const SEMANTIC_LIGHT = { blue: "#2563eb", purple: "#7c3aed", pink: "#c026d3", green: "#059669", warn: "#c2740a" };

/** Reserved slugs a custom theme may not use (they'd shadow a built-in). */
export const BUILTIN_THEME_KEYS = [
  "dark", "light", "midnight", "sepia", "matrix", "nord", "gruvbox", "dracula", "rose",
  "nord-light", "gruvbox-light", "dracula-light", "rose-light",
];

/** Relative luminance of a `#rrggbb` colour, 0 (black) – 1 (white). */
export function luminance(hex: string): number {
  const n = parseInt(hex.replace("#", ""), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function isLightTheme(theme: Pick<CustomTheme, "bg">): boolean {
  return luminance(theme.bg) > 0.5;
}

/** Validation: `null` when valid, else a human message. */
export function validateCustomTheme(theme: CustomTheme, existingSlugs: string[]): string | null {
  const hex = /^#[0-9a-fA-F]{6}$/;
  if (!/^[a-z][a-z0-9-]{1,30}$/.test(theme.slug)) {
    return "Slug must be lowercase letters, numbers and hyphens.";
  }
  if (BUILTIN_THEME_KEYS.includes(theme.slug)) return `"${theme.slug}" is a built-in theme name.`;
  if (existingSlugs.includes(theme.slug)) return `A theme named "${theme.slug}" already exists.`;
  if (!theme.name.trim()) return "Give the theme a name.";
  for (const [k, v] of [["background", theme.bg], ["surface", theme.surface], ["text", theme.text], ["accent", theme.accent]] as const) {
    if (!hex.test(v)) return `The ${k} colour must be a #rrggbb value.`;
  }
  return null;
}

/** `--bg: …; --surface: …; …` — the full variable set for one custom theme. */
export function paletteVars(theme: CustomTheme): string {
  const { bg, surface, text, accent } = theme;
  const sem = isLightTheme(theme) ? SEMANTIC_LIGHT : SEMANTIC_DARK;
  const mix = (a: string, b: string, pct: number) => `color-mix(in srgb, ${a}, ${b} ${pct}%)`;
  const alpha = (c: string, pct: number) => `color-mix(in srgb, ${c} ${pct}%, transparent)`;

  return [
    `--bg:${bg}`,
    `--surface:${surface}`,
    `--surface2:${mix(surface, text, 7)}`,
    `--border:${mix(bg, text, 16)}`,
    `--border2:${mix(bg, text, 26)}`,
    `--text:${text}`,
    `--muted:${mix(text, bg, 45)}`,
    `--faint:${mix(text, bg, 68)}`,
    `--acc:${accent}`,
    `--acc-bg:${alpha(accent, 9)}`,
    `--acc-border:${alpha(accent, 24)}`,
    `--blue:${sem.blue}`,
    `--blue-bg:${alpha(sem.blue, 8)}`,
    `--purple:${sem.purple}`,
    `--purple-bg:${alpha(sem.purple, 8)}`,
    `--pink:${sem.pink}`,
    `--green:${sem.green}`,
    `--green-bg:${alpha(sem.green, 7)}`,
    `--warn:${sem.warn}`,
    `--warn-bg:${alpha(sem.warn, 8)}`,
    `--warn-border:${alpha(sem.warn, 22)}`,
    `--red:#ef4444`,
    `--red-bg:rgba(239,68,68,0.06)`,
  ].join(";");
}

/**
 * CSS for every custom theme, safe to inline in a `<style>`. Each becomes a
 * `[data-theme="slug"]` rule plus its `color-scheme`, so a custom theme is selected and
 * applied exactly like a built-in.
 */
export function customThemesCss(themes: CustomTheme[]): string {
  return themes
    .map((t) => {
      const scheme = isLightTheme(t) ? "light" : "dark";
      return `[data-theme="${t.slug}"]{${paletteVars(t)};color-scheme:${scheme};}`;
    })
    .join("\n");
}
