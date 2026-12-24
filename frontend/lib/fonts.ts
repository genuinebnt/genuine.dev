/**
 * Site font catalog — UI/body fonts (`--site-sans`) and coding/terminal fonts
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
  /** A local face tuned to this font's metrics (see `_theme.scss`), shown until the web font arrives so text does not jump when it swaps in. */
  metricFallback?: string;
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
    googleFont: "Inter:wght@400;500;600;700;800",
    metricFallback: "Inter Fallback",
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
    googleFont: "Roboto:wght@400;500;600;700;800",
    hasLigatures: false,
    previewText: "The quick brown fox jumps over the lazy dog.",
  },
  {
    key: "open-sans",
    label: "Open Sans",
    family: "Open Sans",
    googleFont: "Open+Sans:wght@400;500;600;700;800",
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
    googleFont: "Lora:wght@400;500;600;700;800",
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
  const metric = font.metricFallback ? `'${font.metricFallback}'` : null;
  return [primary, metric, nerd ? `'${nerd}'` : null, fallback].filter(Boolean).join(", ");
}

/** Field names match the JSON wire format directly (`domain::FontSettings` on
 *  the backend), same convention as `SiteTheme` — no camelCase mapping layer. */
export interface FontSettings {
  ui_font: string;
  code_font: string;
  ligatures_enabled: boolean;
}

export const DEFAULT_FONT_SETTINGS: FontSettings = {
  ui_font: "inter",
  code_font: "fira-code",
  ligatures_enabled: true,
};

/** Applies saved fonts to the open page, as the boot script does on the next load. */
export function applyFonts(fonts: FontSettings) {
  loadFonts(fonts);
  const root = document.documentElement.style;
  const codeStack = fontFamilyStack(findCodeFont(fonts.code_font), "ui-monospace, monospace");
  const sansStack = fontFamilyStack(findUiFont(fonts.ui_font), "system-ui, sans-serif");
  root.setProperty("--site-sans", sansStack);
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

/** Fetches the faces of `fonts`: the page came with only those of the fonts it was made with. */
function loadFonts(fonts: FontSettings) {
  const href = googleFontsHref(fonts);
  if (document.querySelector(`link[rel="stylesheet"][href="${CSS.escape(href)}"]`)) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = href;
  document.head.append(link);
}

/** The chrome font for labels, numbers and keys. Fixed by the design (the boards' `--mono`), so it
 *  is not a Settings choice and always loads; only the code font is the owner's pick. */
const CHROME_MONO_GOOGLE_FONT = "JetBrains+Mono:wght@400;500;600;700";

/** The one Google Fonts stylesheet with the fonts in play plus the chrome font. */
export function googleFontsHref({ ui_font, code_font }: FontSettings): string {
  const families = new Set([CHROME_MONO_GOOGLE_FONT]);
  const loadedNames = new Set([CHROME_MONO_GOOGLE_FONT.split(":")[0]]);
  for (const font of [findUiFont(ui_font), findCodeFont(code_font)]) {
    const name = font.googleFont?.split(":")[0];
    if (font.googleFont && name && !loadedNames.has(name)) {
      families.add(font.googleFont);
      loadedNames.add(name);
    }
  }
  return `https://fonts.googleapis.com/css2?${[...families].map((f) => `family=${f}`).join("&")}&display=swap`;
}
