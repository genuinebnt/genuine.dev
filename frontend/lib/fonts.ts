/**
 * Site font catalog — UI/body fonts (`--sans`) and coding/terminal fonts
 * (`--mono`/`--mono-code`). Keys must match `UI_FONT_KEYS`/`CODE_FONT_KEYS`
 * in `domain/fonts.rs`.
 *
 * `hasLigatures` is not a marketing claim — every `true` here was verified
 * against the font's actual GSUB table (and for the coding fonts, real
 * HarfBuzz shaping of `!=`/`->`) before being added, not assumed from
 * reputation. See the 2026-07-20 changelog entries for the verification
 * that earned each one its spot.
 */

export interface FontOption {
  key: string;
  label: string;
  /** CSS `font-family` value (unquoted family names get quoted by callers). */
  family: string;
  /** Google Fonts `family=` query param, or `null` for a system/self-hosted-only face. */
  googleFont: string | null;
  /** Whether this face has real ligature substitutions worth toggling. */
  hasLigatures: boolean;
  /** One line of prose shown in the UI-font preview. */
  previewText: string;
}

export interface CodeFontOption extends FontOption {
  /** Self-hosted Nerd Font icon-glyph subset family name, or `null` if this
   *  font has no icon fallback hosted (pasted terminal icons will show as
   *  tofu boxes if selected — an accepted trade-off for the no-ligature
   *  "classic" options, not worth a ~1MB font file for). */
  nerdFontFamily: string | null;
}

export const UI_FONTS: FontOption[] = [
  {
    key: "inter",
    label: "Inter",
    family: "Inter",
    googleFont: "Inter:wght@400;500",
    hasLigatures: true, // arrow ligatures only (->,  =>) — not != (verified)
    previewText: "The quick brown fox jumps over the lazy dog.",
  },
  {
    key: "lilex-duo",
    label: "Lilex Duo",
    family: "Lilex Duo",
    googleFont: null, // not on Google Fonts — self-hosted
    hasLigatures: true,
    previewText: "The quick brown fox jumps over the lazy dog.",
  },
  {
    key: "roboto",
    label: "Roboto",
    family: "Roboto",
    googleFont: "Roboto:wght@400;500",
    hasLigatures: false,
    previewText: "The quick brown fox jumps over the lazy dog.",
  },
  {
    key: "open-sans",
    label: "Open Sans",
    family: "Open Sans",
    googleFont: "Open+Sans:wght@400;500",
    hasLigatures: false,
    previewText: "The quick brown fox jumps over the lazy dog.",
  },
  {
    key: "georgia",
    label: "Georgia",
    family: "Georgia, 'Iowan Old Style', serif",
    googleFont: null, // OS-installed serif — no hosting needed
    hasLigatures: false,
    previewText: "The quick brown fox jumps over the lazy dog.",
  },
  {
    key: "lora",
    label: "Lora",
    family: "Lora",
    googleFont: "Lora:wght@400;500",
    hasLigatures: false,
    previewText: "The quick brown fox jumps over the lazy dog.",
  },
  {
    key: "system-ui",
    label: "System UI",
    family: "system-ui",
    googleFont: null,
    hasLigatures: false,
    previewText: "The quick brown fox jumps over the lazy dog.",
  },
];

export const CODE_FONTS: CodeFontOption[] = [
  {
    key: "lilex",
    label: "Lilex",
    family: "Lilex",
    googleFont: "Lilex:wght@400;500",
    hasLigatures: true,
    nerdFontFamily: "Lilex Nerd Font Mono",
    previewText: "if x != y { ptr = ptr.wrapping_add(1) } // -> => === !important",
  },
  {
    key: "fira-code",
    label: "Fira Code",
    family: "Fira Code",
    googleFont: "Fira+Code:wght@400;500",
    hasLigatures: true,
    nerdFontFamily: "FiraCode Nerd Font Mono",
    previewText: "if x != y { ptr = ptr.wrapping_add(1) } // -> => === !important",
  },
  {
    key: "jetbrains-mono",
    label: "JetBrains Mono",
    family: "JetBrains Mono",
    googleFont: "JetBrains+Mono:wght@400;500",
    hasLigatures: true,
    nerdFontFamily: "JetBrainsMono Nerd Font Mono",
    previewText: "if x != y { ptr = ptr.wrapping_add(1) } // -> => === !important",
  },
  {
    key: "cascadia-code",
    label: "Cascadia Code",
    family: "Cascadia Code",
    googleFont: "Cascadia+Code:wght@400;500",
    hasLigatures: true,
    nerdFontFamily: "CascadiaCode Nerd Font Mono",
    previewText: "if x != y { ptr = ptr.wrapping_add(1) } // -> => === !important",
  },
  {
    key: "victor-mono",
    label: "Victor Mono",
    family: "Victor Mono",
    googleFont: "Victor+Mono:wght@400;500",
    hasLigatures: true,
    nerdFontFamily: "VictorMono Nerd Font Mono",
    previewText: "if x != y { ptr = ptr.wrapping_add(1) } // -> => === !important",
  },
  {
    key: "ibm-plex-mono",
    label: "IBM Plex Mono",
    family: "IBM Plex Mono",
    googleFont: "IBM+Plex+Mono:wght@400;500",
    hasLigatures: false, // verified: zero calt/liga glyphs, even Nerd-Font-patched
    nerdFontFamily: null,
    previewText: "if x != y { ptr = ptr.wrapping_add(1) } // -> => === !important",
  },
  {
    key: "space-mono",
    label: "Space Mono",
    family: "Space Mono",
    googleFont: "Space+Mono:wght@400;500",
    hasLigatures: false, // verified: no ligature glyphs — retro typewriter face
    nerdFontFamily: null,
    previewText: "if x != y { ptr = ptr.wrapping_add(1) } // -> => === !important",
  },
  {
    key: "system-mono",
    label: "System Monospace",
    family: "ui-monospace",
    googleFont: null,
    hasLigatures: false, // varies by OS/browser default; not something to promise
    nerdFontFamily: null,
    previewText: "if x != y { ptr = ptr.wrapping_add(1) } // -> => === !important",
  },
];

export function findUiFont(key: string): FontOption {
  return UI_FONTS.find((f) => f.key === key) ?? UI_FONTS[0];
}

export function findCodeFont(key: string): CodeFontOption {
  return CODE_FONTS.find((f) => f.key === key) ?? CODE_FONTS[0];
}

/** `font-family` fallback stack a `<FontOption>` resolves to, quoting the primary
 *  face and (for code fonts) inserting the self-hosted Nerd Font icon layer. */
export function fontFamilyStack(font: FontOption, fallback: string): string {
  const primary = font.googleFont === null && !font.family.includes(",") ? font.family : `'${font.family}'`;
  const nerd = "nerdFontFamily" in font ? (font as CodeFontOption).nerdFontFamily : null;
  return [primary, nerd ? `'${nerd}'` : null, fallback].filter(Boolean).join(", ");
}

/** Field names match the JSON wire format directly (`domain::FontSettings` on
 *  the backend), same convention as `SiteTheme`'s `page_overrides` — no
 *  camelCase mapping layer. */
export interface FontSettings {
  ui_font: string;
  code_font: string;
  ligatures_enabled: boolean;
  use_code_font_for_ui: boolean;
}

export const DEFAULT_FONT_SETTINGS: FontSettings = {
  ui_font: "inter",
  code_font: "jetbrains-mono",
  ligatures_enabled: true,
  use_code_font_for_ui: false,
};

/** Live preview only — mirrors `previewAccent` in `lib/theme.ts`: mutates the
 *  root custom properties directly, no localStorage, no persistence. Callers
 *  are responsible for restoring the prior values on unmount. */
export function previewFonts(fonts: FontSettings) {
  const root = document.documentElement.style;
  const codeStack = fontFamilyStack(findCodeFont(fonts.code_font), "ui-monospace, monospace");
  const sansStack = fonts.use_code_font_for_ui
    ? codeStack
    : fontFamilyStack(findUiFont(fonts.ui_font), "system-ui, sans-serif");
  root.setProperty("--sans", sansStack);
  root.setProperty("--mono", codeStack);
  root.setProperty("--mono-code", codeStack);
  if (fonts.ligatures_enabled) {
    root.removeProperty("font-feature-settings");
    root.removeProperty("font-variant-ligatures");
    delete document.documentElement.dataset.ligatures;
  } else {
    root.setProperty("font-feature-settings", "normal");
    root.setProperty("font-variant-ligatures", "none");
    // Prose opts into extra ligatures by default; this attribute is what lets it back off.
    document.documentElement.dataset.ligatures = "off";
  }
}

/** Every Google Fonts family query this settings combination needs loaded,
 *  deduped — used to build the single `<link>` `href` for both the public
 *  site (only the active selection) and the admin settings page (every
 *  catalog option at once, for live preview). */
export function googleFontsQuery(fonts: FontOption[]): string {
  const families = fonts
    .map((f) => f.googleFont)
    .filter((f): f is string => f !== null);
  return families.map((f) => `family=${f}`).join("&");
}
