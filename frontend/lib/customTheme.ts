/**
 * Custom themes: an owner defines a palette once, stored in the database, and it works
 * everywhere a built-in theme does — no code change, no rebuild.
 *
 * A theme is only four colours (background, surface, text, accent) — the same "pywal"
 * derivation used by the built-in invented families (Default/Midnight/Sepia/Matrix, see
 * `derive-hue`/`derive-mix` in globals.scss) generates the rest at runtime: structural
 * tokens (borders, muted text, surface2) are mixed from bg/text with `color-mix`, and the
 * semantic family (blue/purple/pink/green/warn) uses CSS relative-color syntax to take the
 * accent's saturation at a fixed, *absolute* target hue per slot — absolute, not an offset
 * from the accent's own hue, so "green" always reads as green even when the accent itself
 * is green (an offset would land wherever the accent's hue points, which is how the
 * built-in Matrix theme first shipped with a broken "green" that came out blue-violet).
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

/** Absolute target hues — must match the $hue-… constants in globals.scss. */
const HUE_TARGETS = { warn: 40, green: 145, blue: 215, purple: 265, pink: 325 };

/** Reserved slugs a custom theme may not use (they'd shadow a built-in). */
export const BUILTIN_THEME_KEYS = [
  "dark", "light", "nord", "gruvbox", "rose",
  "nord-light", "gruvbox-light", "rose-light",
  "catppuccin", "catppuccin-light", "one", "one-light",
  "ayu", "ayu-light",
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

/**
 * Best-effort import of a theme JSON found in the wild — a VS Code color theme, a base16
 * scheme, or a terminal palette — into our four inputs. Returns `null` when no known
 * shape matches. Each colour is normalised to `#rrggbb`.
 */
export function parseWildTheme(json: unknown): Omit<CustomTheme, "slug"> | null {
  if (!json || typeof json !== "object") return null;
  const obj = json as Record<string, unknown>;
  const str = (v: unknown): string | undefined =>
    typeof v === "string" ? normalizeHex(v) : undefined;

  // VS Code color theme: { name, colors: { "editor.background": … } }
  const colors = obj.colors as Record<string, unknown> | undefined;
  if (colors && typeof colors === "object") {
    const bg = str(colors["editor.background"]);
    const text = str(colors["editor.foreground"]);
    if (bg && text) {
      const surface =
        str(colors["editorWidget.background"]) ??
        str(colors["sideBar.background"]) ??
        str(colors["editorGroupHeader.tabsBackground"]) ??
        mixHex(bg, text, 6);
      const accent =
        str(colors["button.background"]) ??
        str(colors["activityBarBadge.background"]) ??
        str(colors["focusBorder"]) ??
        str(colors["textLink.foreground"]) ??
        text;
      return { name: nameOf(obj) ?? "Imported", bg, surface, text, accent };
    }
  }

  // base16: { base00 … base0F } (or nested under `palette`).
  const base = (obj.base00 ? obj : (obj.palette as Record<string, unknown> | undefined)) ?? obj;
  const b00 = str((base as Record<string, unknown>)["base00"]);
  if (b00) {
    const bref = base as Record<string, unknown>;
    return {
      name: nameOf(obj) ?? "base16",
      bg: b00,
      surface: str(bref["base01"]) ?? mixHex(b00, "#ffffff", 6),
      text: str(bref["base05"]) ?? "#dddddd",
      accent: str(bref["base0D"]) ?? str(bref["base0B"]) ?? "#4078f2",
    };
  }

  // Terminal-style: { background, foreground, cursor|accent|color4 }
  const bg = str(obj.background);
  const text = str(obj.foreground);
  if (bg && text) {
    return {
      name: nameOf(obj) ?? "Terminal",
      bg,
      surface: mixHex(bg, text, 6),
      text,
      accent: str(obj.accent) ?? str(obj.cursor) ?? str(obj.color4) ?? str(obj.blue) ?? text,
    };
  }

  return null;
}

function nameOf(obj: Record<string, unknown>): string | undefined {
  const n = obj.name ?? obj.scheme;
  return typeof n === "string" && n.trim() ? n.trim().slice(0, 60) : undefined;
}

/** Normalise `#rgb`, `#rrggbb`, `#rrggbbaa` or bare hex to `#rrggbb`; `undefined` if invalid. */
function normalizeHex(value: string): string | undefined {
  let h = value.trim().replace(/^#/, "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  if (h.length === 8) h = h.slice(0, 6);
  return /^[0-9a-fA-F]{6}$/.test(h) ? `#${h.toLowerCase()}` : undefined;
}

/** Mix two hex colours by percent, returning a concrete `#rrggbb` (not a CSS expression). */
function mixHex(a: string, b: string, pct: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (shift: number) => {
    const ca = (pa >> shift) & 255;
    const cb = (pb >> shift) & 255;
    return Math.round(ca + ((cb - ca) * pct) / 100);
  };
  return `#${[ch(16), ch(8), ch(0)].map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

/** `--bg: …; --surface: …; …` — the full variable set for one custom theme. */
export function paletteVars(theme: CustomTheme): string {
  const { bg, surface, text, accent } = theme;
  const light = isLightTheme(theme) ? 40 : 68;
  const mix = (a: string, b: string, pct: number) => `color-mix(in srgb, ${a}, ${b} ${pct}%)`;
  const alpha = (c: string, pct: number) => `color-mix(in srgb, ${c} ${pct}%, transparent)`;
  // Reads `--acc-base`, not `--acc` — a per-topic page overrides `--acc` (see the
  // `$topics` map in globals.scss) to borrow one of these very hues, which would create a
  // circular custom-property dependency if the hues were derived from `--acc` itself
  // (every derived color would then silently go invalid — this is exactly the bug that
  // first broke callouts/asides on topic pages for the built-in invented themes).
  const hue = (target: number) => `hsl(from var(--acc-base) ${target} s ${light}%)`;

  return [
    `--bg:${bg}`,
    `--surface:${surface}`,
    `--surface2:${mix("var(--surface)", "var(--text)", 7)}`,
    `--border:${mix("var(--bg)", "var(--text)", 16)}`,
    `--border2:${mix("var(--bg)", "var(--text)", 26)}`,
    `--text:${text}`,
    `--muted:${mix("var(--text)", "var(--bg)", 45)}`,
    `--faint:${mix("var(--text)", "var(--bg)", 68)}`,
    `--acc-base:${accent}`,
    `--acc:var(--acc-base)`,
    `--acc-bg:${alpha("var(--acc)", 9)}`,
    `--acc-border:${alpha("var(--acc)", 24)}`,
    `--blue:${hue(HUE_TARGETS.blue)}`,
    `--blue-bg:${alpha("var(--blue)", 8)}`,
    `--purple:${hue(HUE_TARGETS.purple)}`,
    `--purple-bg:${alpha("var(--purple)", 8)}`,
    `--pink:${hue(HUE_TARGETS.pink)}`,
    `--green:${hue(HUE_TARGETS.green)}`,
    `--green-bg:${alpha("var(--green)", 7)}`,
    `--warn:${hue(HUE_TARGETS.warn)}`,
    `--warn-bg:${alpha("var(--warn)", 8)}`,
    `--warn-border:${alpha("var(--warn)", 22)}`,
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
