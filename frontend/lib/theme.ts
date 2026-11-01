import { saveSiteTheme } from "./siteTheme";
import { CODE_FONTS, DEFAULT_FONT_SETTINGS, UI_FONTS, fontFamilyStack, type FontSettings } from "./fonts";
import { DEFAULT_SITE_LAYOUT, layoutProperties, type SiteLayout } from "./siteLayout";

export const THEME_PRESETS = [
  "genuine", "genuine-light",
  "dark", "light", "nord", "gruvbox", "rose",
  "nord-light", "gruvbox-light", "rose-light",
  "catppuccin", "catppuccin-light", "one", "one-light",
  "ayu", "ayu-light",
  "marginal", "marginal-light",
] as const;
export type ThemeKey = (typeof THEME_PRESETS)[number];

// `color-scheme` is a reliable light/dark signal for every variant; comparing
// `data-theme` against the literal "light" would misread variants like
// ayu-light as dark.
export function isLightTheme(): boolean {
  if (typeof window === "undefined") return false;
  return getComputedStyle(document.documentElement).colorScheme === "light";
}

/** Light/dark selection, independent of which theme family is chosen. */
export type ThemeMode = "auto" | "dark" | "light";

/**
 * A theme family with a dark and/or light variant (VS Code style: pick the family, a
 * mode switch chooses the variant). A family key is stored as the site theme; the
 * resolved variant is what becomes `data-theme`.
 */
export interface ThemeFamily {
  key: string;
  name: string;
  dark?: ThemeKey;
  light?: ThemeKey;
}

export const THEME_FAMILIES: ThemeFamily[] = [
  { key: "genuine", name: "genuine.dev", dark: "genuine", light: "genuine-light" },
  { key: "default", name: "Default", dark: "dark", light: "light" },
  { key: "nord", name: "Nord", dark: "nord", light: "nord-light" },
  { key: "gruvbox", name: "Gruvbox", dark: "gruvbox", light: "gruvbox-light" },
  { key: "rose", name: "Rosé Pine", dark: "rose", light: "rose-light" },
  { key: "catppuccin", name: "Catppuccin", dark: "catppuccin", light: "catppuccin-light" },
  { key: "one", name: "One Dark", dark: "one", light: "one-light" },
  { key: "ayu", name: "Ayu", dark: "ayu", light: "ayu-light" },
  { key: "marginal", name: "Paper", dark: "marginal", light: "marginal-light" },
];

/** The family that owns a variant key, for reverse lookup. */
export function familyOfVariant(variant: string): string {
  const fam = THEME_FAMILIES.find((f) => f.dark === variant || f.light === variant);
  return fam?.key ?? variant;
}

/** Resolve a family key to the `data-theme` variant for a light or dark preference. */
export function resolveFamily(familyKey: string, light: boolean): ThemeKey {
  const family = THEME_FAMILIES.find((f) => f.key === familyKey) ?? THEME_FAMILIES[0];
  return (light ? (family.light ?? family.dark) : (family.dark ?? family.light)) ?? "dark";
}

/**
 * The owner's appearance settings (Settings → Appearance), stored in Postgres and
 * served to every visitor. Mirrors `backend/src/domain/theme.rs`.
 */
export interface SiteTheme {
  /** The family a first-time visitor sees; light or dark follows their system. */
  theme: string;
  /** The families the header's picker offers. */
  reader_families: string[];
  /** Whether the multicolour accent words animate. */
  accent_words: boolean;
}

export const SITE_THEME_FALLBACK: SiteTheme = {
  theme: "genuine",
  reader_families: THEME_FAMILIES.map((f) => f.key),
  accent_words: true,
};

/** The families the header's theme picker offers, in catalogue order. */
export function pickableFamilies(site: SiteTheme = siteTheme()): ThemeFamily[] {
  const picks = THEME_FAMILIES.filter((f) => site.reader_families.includes(f.key));
  return picks.length > 0 ? picks : THEME_FAMILIES;
}

export const STORAGE = {
  // Per-session visitor override — set by the navbar theme picker
  // (sessionStorage; survives reloads within the tab, gone on a new session).
  sessionTheme: "themeSession",
  sessionAccent: "accentSession",
  // Set when the navbar's appearance toggle is in "follow time of day" mode —
  // `sessionTheme` alone can't distinguish "the visitor picked dark" from "it's
  // currently dark because it's night", and the toggle needs to know which one
  // it's in to keep recomputing (or not) as the clock moves.
  sessionThemeAuto: "themeAutoSession",
} as const;

/** Simple day/night split for the navbar's "auto" appearance mode — light during
 *  the hours a screen is usually read in daylight, dark otherwise. Not a sunrise/
 *  sunset calculation (would need geolocation); a fixed local-hour split is the
 *  same trade-off the OS-level "auto" already makes for `prefers-color-scheme`,
 *  just keyed on the clock instead of the system setting. */
export function resolveTimeOfDay(hour: number = new Date().getHours()): "light" | "dark" {
  return hour >= 7 && hour < 19 ? "light" : "dark";
}

/** Resolve `wanted` (light/dark) against the *current* theme family, so a mode
 *  switch preserves the active family (Nord, Gruvbox, ...) instead of reverting
 *  to the default family's plain "light"/"dark". */
export function resolveVariantForMode(wanted: "light" | "dark"): ThemeKey {
  const currentVariant = currentTheme().theme;
  const family =
    THEME_FAMILIES.find((f) => f.key === familyOfVariant(currentVariant)) ?? THEME_FAMILIES[0];
  return resolveFamily(family.key, wanted === "light");
}

/** Turn on "follow time of day" for this session and apply it immediately. */
export function setSessionThemeAutoByTime() {
  sessionStorage.setItem(STORAGE.sessionThemeAuto, "1");
  setSessionTheme(resolveVariantForMode(resolveTimeOfDay()));
}

export function isSessionThemeAutoByTime(): boolean {
  if (typeof window === "undefined") return false;
  return sessionStorage.getItem(STORAGE.sessionThemeAuto) === "1";
}

/** Site default published by the boot script, so client code reads what SSR rendered. */
function siteTheme(): SiteTheme {
  if (typeof window === "undefined") return SITE_THEME_FALLBACK;
  return window.__siteTheme ?? SITE_THEME_FALLBACK;
}

export function isThemeKey(value: string): value is ThemeKey {
  return (THEME_PRESETS as readonly string[]).includes(value);
}

function systemPrefersLight(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: light)").matches;
}

/**
 * The theming precedence, as a pure function so it can be tested in one place: a
 * reader's header pick for this session wins over the owner's default family, which
 * resolves to its light or dark variant by the reader's system. The inline boot script
 * (`__applyRouteTheme`) MUST mirror this, or the theme flashes on hydration.
 */
export function resolveTheme(input: {
  site: SiteTheme;
  sessionTheme: string | null;
  sessionAccent: string | null;
  systemPrefersLight: boolean;
}): { theme: ThemeKey; accent: string | null } {
  const theme =
    input.sessionTheme && isThemeKey(input.sessionTheme)
      ? input.sessionTheme
      : resolveFamily(input.site.theme, input.systemPrefersLight);
  return { theme, accent: input.sessionAccent || null };
}

/** The theme and accent this page renders with right now. */
export function currentTheme(): { theme: ThemeKey; accent: string | null } {
  return resolveTheme({
    site: siteTheme(),
    sessionTheme: typeof window !== "undefined" ? sessionStorage.getItem(STORAGE.sessionTheme) : null,
    sessionAccent: typeof window !== "undefined" ? sessionStorage.getItem(STORAGE.sessionAccent) : null,
    systemPrefersLight: systemPrefersLight(),
  });
}

declare global {
  interface Window {
    __setTheme?: (theme: string) => void;
    __applyRouteTheme?: () => void;
    /** The owner's appearance settings, published by the boot script from server-rendered data. */
    __siteTheme?: SiteTheme;
    /** Owner topic-accent overrides/additions, keyed by topic. */
    __topicColors?: Record<string, string>;
  }
}

/** Accents the header picker offers by name; CSS gives each a dark and a light value. */
export const ACCENT_PRESETS = ["copper", "teal", "violet", "blue", "rose", "gold"] as const;
export type AccentPreset = (typeof ACCENT_PRESETS)[number];

export function isAccentPreset(value: string | null | undefined): value is AccentPreset {
  return (ACCENT_PRESETS as readonly string[]).includes(value ?? "");
}

/** Applies the reader's accent pick by attribute (per-mode CSS), or the theme's own. */
function applyAccent(accent: string | null) {
  const root = document.documentElement;
  if (isAccentPreset(accent)) root.setAttribute("data-accent", accent);
  else root.removeAttribute("data-accent");
}

/** Re-applies the theme and accent; the topic tint is reapplied by the post that owns it. */
export function applyTheme() {
  if (typeof window === "undefined") return;
  const { theme, accent } = currentTheme();
  window.__setTheme?.(theme);
  applyAccent(accent);
}

/**
 * Tints a post page with its topic's colour. A reader's accent pick outranks it, as
 * it does everywhere else.
 */
export function applyPostTopic(topic: string) {
  if (typeof window === "undefined") return;
  if (sessionStorage.getItem(STORAGE.sessionAccent)) return;

  const normalized = topic.toLowerCase();
  const root = document.documentElement;
  if (!normalized) {
    clearPostTopic();
    return;
  }
  root.setAttribute("data-topic", normalized);
  // An owner-set colour (a new topic, or an override of a curated one) isn't in the
  // static `$topics` CSS map, so it's applied inline instead.
  const custom = window.__topicColors?.[normalized];
  if (custom) {
    root.style.setProperty("--acc", custom);
    root.style.setProperty("--acc-bg", accentAlpha(custom, 0.09));
    root.style.setProperty("--acc-border", accentAlpha(custom, 0.28));
  } else {
    for (const prop of ["--acc", "--acc-bg", "--acc-border"]) root.style.removeProperty(prop);
  }
}

export function clearPostTopic() {
  const root = document.documentElement;
  root.removeAttribute("data-topic");
  for (const prop of ["--acc", "--acc-bg", "--acc-border"]) root.style.removeProperty(prop);
}

function accentAlpha(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

/**
 * Save the owner's appearance settings, then apply them here. Saving the site default
 * clears this tab's header picks so the owner sees what a new visitor will. The page
 * only changes once the write succeeds.
 */
export async function persistSiteTheme(next: SiteTheme): Promise<void> {
  await saveSiteTheme(next);
  window.__siteTheme = next;
  sessionStorage.removeItem(STORAGE.sessionTheme);
  sessionStorage.removeItem(STORAGE.sessionAccent);
  sessionStorage.removeItem(STORAGE.sessionThemeAuto);
  applyAccentWords(next.accent_words);
  applyTheme();
}

/** Animated accent words on or off, as the owner set them. */
export function applyAccentWords(on: boolean) {
  if (on) delete document.documentElement.dataset.accentWords;
  else document.documentElement.dataset.accentWords = "off";
}

/** Header picker: this reader's theme for the session. */
export function setSessionTheme(theme: string) {
  sessionStorage.setItem(STORAGE.sessionTheme, theme);
  applyTheme();
}

/** Header picker: this reader's accent for the session; empty means the theme's own. */
export function setSessionAccent(accent: string) {
  if (accent) sessionStorage.setItem(STORAGE.sessionAccent, accent);
  else sessionStorage.removeItem(STORAGE.sessionAccent);
  applyTheme();
}

/** Drop the reader's picks and fall back to the owner's default. */
export function clearSessionTheme() {
  sessionStorage.removeItem(STORAGE.sessionTheme);
  sessionStorage.removeItem(STORAGE.sessionAccent);
  sessionStorage.removeItem(STORAGE.sessionThemeAuto);
  applyTheme();
}

/**
 * Serialize for embedding inside an inline `<script>`. JSON is not script-safe on its
 * own: a `</script>` sequence inside a string would close the tag early. The backend
 * validates every field, so this is belt-and-braces rather than the only guard.
 */
function scriptSafeJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

/**
 * Inline boot script: applies the theme, accent, fonts and page widths before first
 * paint. `site`, `fonts` and `layout` are rendered by the server, so a visitor's very
 * first paint is already the owner's.
 */
export function themeBootScript(
  site: SiteTheme,
  topicColors: Record<string, string> = {},
  fonts: FontSettings = DEFAULT_FONT_SETTINGS,
  layout: SiteLayout = DEFAULT_SITE_LAYOUT,
): string {
  // Resolved here so the boot script only writes plain CSS strings.
  const uiFont = UI_FONTS.find((f) => f.key === fonts.ui_font) ?? UI_FONTS[0];
  const codeFont = CODE_FONTS.find((f) => f.key === fonts.code_font) ?? CODE_FONTS[0];
  const codeStack = fontFamilyStack(codeFont, "ui-monospace, monospace");
  const sansStack = fontFamilyStack(uiFont, "system-ui, sans-serif");
  const families = Object.fromEntries(THEME_FAMILIES.map((f) => [f.key, { d: f.dark, l: f.light }]));
  const widths = layoutProperties(layout);
  return `(function(){
var __site=${scriptSafeJson(site)};
var __fam=${scriptSafeJson(families)};
var __topics=${scriptSafeJson(topicColors)};
window.__siteTheme=__site;
window.__topicColors=__topics;
function __setTheme(t){document.documentElement.setAttribute('data-theme',t);}
var __presets=${JSON.stringify(ACCENT_PRESETS)};
function __applyRouteTheme(){
  // Mirrors resolveTheme: the reader's session pick, else the owner's family in the
  // reader's system light or dark. Keep the two in lockstep.
  var d=document.documentElement;
  var sessionTheme=sessionStorage.getItem('${STORAGE.sessionTheme}');
  var sessionAccent=sessionStorage.getItem('${STORAGE.sessionAccent}');
  var f=__fam[__site.theme]||__fam.genuine;
  var light=matchMedia('(prefers-color-scheme: light)').matches;
  __setTheme(sessionTheme||(light?(f.l||f.d):(f.d||f.l)));
  if(sessionAccent&&__presets.indexOf(sessionAccent)>=0)d.setAttribute('data-accent',sessionAccent);else d.removeAttribute('data-accent');
}
window.__setTheme=__setTheme;window.__applyRouteTheme=__applyRouteTheme;
try{__applyRouteTheme();}catch(e){}
try{if(!__site.accent_words)document.documentElement.dataset.accentWords='off';}catch(e){}
// Reading width/focus before first paint, so articles don't flash a wider column.
try{var __rp=JSON.parse(localStorage.getItem('readingPrefs')||'{}');var __rd=document.documentElement;__rd.dataset.proseWidth=__rp.proseWidth||'standard';__rd.dataset.fontScale=__rp.fontScale||'default';__rd.dataset.fontFamily=__rp.fontFamily||'sans';__rd.dataset.lineSpacing=__rp.lineSpacing||'default';__rd.dataset.notes=__rp.notes||'side';if(__rp.ligatures===false)__rd.classList.add('nolig');if(__rp.focusMode)__rd.classList.add('focus-mode');}catch(e){}
// Owner-chosen fonts and page widths, before first paint. Inline styles on html win
// over the stylesheet's defaults for the same custom properties.
try{
  var __fd=document.documentElement.style;
  __fd.setProperty('--sans',${scriptSafeJson(sansStack)});
  __fd.setProperty('--mono',${scriptSafeJson(codeStack)});
  __fd.setProperty('--mono-code',${scriptSafeJson(codeStack)});
  ${fonts.ligatures_enabled ? "" : "__fd.setProperty('font-feature-settings','normal');__fd.setProperty('font-variant-ligatures','none');document.documentElement.dataset.ligatures='off';"}
  var __w=${scriptSafeJson(widths)};
  for(var __k in __w){if(Object.prototype.hasOwnProperty.call(__w,__k))__fd.setProperty(__k,__w[__k]);}
  document.documentElement.dataset.postRails=${scriptSafeJson(layout.post_rails)};
}catch(e){}
})();`;
}
