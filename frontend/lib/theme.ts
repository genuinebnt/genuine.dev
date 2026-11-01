import { saveSiteTheme } from "./siteTheme";
import { CODE_FONTS, DEFAULT_FONT_SETTINGS, UI_FONTS, fontFamilyStack, type FontSettings } from "./fonts";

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

export type PageOverrideKey = "home" | "writing" | "projects" | "about" | "posts";

export interface PageOverride {
  theme?: ThemeValue | null;
  accent?: string | null;
}

export const PAGE_OVERRIDE_DEFS: Array<{
  key: PageOverrideKey;
  page: string;
  url: string;
  defaultOverride?: PageOverride;
}> = [
  { key: "home", page: "Home", url: "genuine.dev/" },
  { key: "writing", page: "Articles", url: "genuine.dev/writing" },
  {
    key: "projects",
    page: "Projects",
    url: "genuine.dev/projects",
    defaultOverride: { accent: "#7c8cff" },
  },
  { key: "about", page: "About", url: "genuine.dev/about" },
  {
    key: "posts",
    page: "Post pages",
    url: "genuine.dev/writing/*",
    defaultOverride: { accent: "per-topic" },
  },
];

/**
 * The site default, stored in Postgres and served to every visitor. It used to live
 * in the admin's own localStorage, which meant the "site default" only ever applied
 * to the browser that set it.
 *
 * A page key present in `page_overrides` wins — including an empty `{}`, which means
 * "no override for this page", so the owner can switch off a built-in default.
 */
/**
 * A `data-theme` value: a built-in {@link ThemeKey}, an owner-defined custom slug, or the
 * `auto` sentinel. It's a plain string because custom slugs aren't known at compile time;
 * the backend validates it against the built-ins plus the stored custom themes.
 */
export type ThemeValue = ThemeKey | "auto" | (string & {});

/** Light/dark selection, independent of which theme family is chosen. */
export type ThemeMode = "auto" | "dark" | "light";

/**
 * A theme family with a dark and/or light variant (VS Code style: pick the family, a
 * mode switch chooses the variant). A family key is stored as the site theme; the
 * resolved variant is what becomes `data-theme`. Some families ship only one variant.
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
  { key: "one", name: "One", dark: "one", light: "one-light" },
  { key: "ayu", name: "Ayu", dark: "ayu", light: "ayu-light" },
  { key: "marginal", name: "Marginal", dark: "marginal", light: "marginal-light" },
];

/** The family that owns a variant key (or a custom slug), for reverse lookup. */
export function familyOfVariant(variant: string): string {
  const fam = THEME_FAMILIES.find((f) => f.dark === variant || f.light === variant);
  return fam?.key ?? variant;
}

/**
 * Resolve a family key + mode to the `data-theme` variant. A custom slug is its own
 * single palette, so it's returned unchanged. `auto` follows the system preference.
 */
export function resolveFamily(
  familyKey: string,
  mode: ThemeMode,
  systemPrefersLight: boolean,
  customSlugs: string[] = [],
): string {
  if (customSlugs.includes(familyKey)) return familyKey;
  const family = THEME_FAMILIES.find((f) => f.key === familyKey) ?? THEME_FAMILIES[0];
  const wantLight = mode === "light" || (mode === "auto" && systemPrefersLight);
  return (wantLight ? (family.light ?? family.dark) : (family.dark ?? family.light)) ?? "dark";
}

export interface SiteTheme {
  /** A theme *family* key (or a custom slug). The variant is chosen by `mode`. */
  theme: ThemeValue;
  /** Light/dark selection. Defaults to `auto`. */
  mode?: ThemeMode;
  accent: string;
  /** Overrides for the *current* family (`theme` above) — mirrors `family_overrides[theme]`. */
  page_overrides: Partial<Record<PageOverrideKey, PageOverride>>;
  /** Snapshot of `page_overrides` for every family the owner has customised, so switching
   *  families back and forth restores each family's own overrides instead of losing them. */
  family_overrides?: Partial<Record<string, Partial<Record<PageOverrideKey, PageOverride>>>>;
}

export const SITE_THEME_FALLBACK: SiteTheme = {
  theme: "genuine",
  mode: "auto",
  // Empty = the theme's own accent, so each family and mode keeps its tuned colour.
  accent: "",
  page_overrides: {},
  family_overrides: {},
};

/** Resolve `auto` against the visitor's system preference; any other value is passed through. */
export function resolveAuto(theme: ThemeValue): string {
  if (theme !== "auto") return theme;
  const light =
    typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: light)").matches;
  return light ? "light" : "dark";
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
export function resolveVariantForMode(wanted: "light" | "dark"): string {
  const pathname = typeof window !== "undefined" ? window.location.pathname : "/";
  const currentVariant = resolveThemeForPath(pathname).theme;
  const family =
    THEME_FAMILIES.find((f) => f.key === familyOfVariant(currentVariant)) ?? THEME_FAMILIES[0];
  return (wanted === "light" ? (family.light ?? family.dark) : (family.dark ?? family.light)) ?? wanted;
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

const THEME_LABELS: Record<ThemeKey, string> = {
  genuine: "genuine.dev",
  "genuine-light": "genuine.dev Light",
  marginal: "Marginal",
  "marginal-light": "Marginal Light",
  dark: "Dark",
  light: "Light",
  nord: "Nord",
  gruvbox: "Gruvbox",
  rose: "Rosé Pine",
  "nord-light": "Nord Light",
  "gruvbox-light": "Gruvbox Light",
  "rose-light": "Rosé Pine Dawn",
  catppuccin: "Catppuccin Mocha",
  "catppuccin-light": "Catppuccin Latte",
  one: "One Dark",
  "one-light": "One Light",
  ayu: "Ayu Dark",
  "ayu-light": "Ayu Light",
};

export function themeLabel(key: string): string {
  return THEME_LABELS[key as ThemeKey] ?? key;
}

export function isThemeKey(value: string): value is ThemeKey {
  return (THEME_PRESETS as readonly string[]).includes(value);
}

export function matchPageKey(pathname: string): PageOverrideKey | null {
  if (pathname === "/") return "home";
  if (pathname === "/writing") return "writing";
  if (pathname.startsWith("/writing/")) return "posts";
  if (pathname === "/projects") return "projects";
  if (pathname === "/about" || pathname === "/now" || pathname === "/uses") return "about";
  return null;
}

/** Merged view for the admin UI — saved values win; unset keys fall back to code defaults. */
export function readPageOverrides(): Partial<Record<PageOverrideKey, PageOverride>> {
  const saved = siteTheme().page_overrides;
  const out: Partial<Record<PageOverrideKey, PageOverride>> = {};
  for (const def of PAGE_OVERRIDE_DEFS) {
    if (def.key in saved) {
      const value = saved[def.key];
      if (value) out[def.key] = value;
    } else if (def.defaultOverride) {
      out[def.key] = def.defaultOverride;
    }
  }
  return out;
}

export function effectiveOverride(key: PageOverrideKey): PageOverride | undefined {
  const saved = siteTheme().page_overrides;
  // An explicit entry wins even when empty — that's how the owner switches off a
  // built-in default rather than merely leaving it unset.
  if (key in saved) return saved[key];
  return PAGE_OVERRIDE_DEFS.find((d) => d.key === key)?.defaultOverride;
}

export function resolveThemeForPath(pathname: string): {
  theme: ThemeValue;
  accent: string | null;
  perTopic: boolean;
} {
  const site = siteTheme();
  const pageKey = matchPageKey(pathname);
  return resolveTheme({
    site,
    override: pageKey ? effectiveOverride(pageKey) : undefined,
    sessionTheme:
      typeof window !== "undefined" ? sessionStorage.getItem(STORAGE.sessionTheme) : null,
    sessionAccent:
      typeof window !== "undefined" ? sessionStorage.getItem(STORAGE.sessionAccent) : null,
    systemPrefersLight:
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-color-scheme: light)").matches,
    customSlugs: typeof window !== "undefined" ? (window.__customThemeSlugs ?? []) : [],
  });
}

export interface ThemeInputs {
  site: SiteTheme;
  override: PageOverride | undefined;
  sessionTheme: string | null;
  sessionAccent: string | null;
  systemPrefersLight: boolean;
  customSlugs?: string[];
}

/**
 * The theming precedence, as a pure function so it can be tested and reviewed in one
 * place: a visitor's explicit navbar choice for this session wins over the owner's
 * per-page override, which wins over the site default. The stored theme is a *family*
 * key, resolved to its dark/light variant by the site `mode` (auto → system). The inline
 * boot script (`__applyRouteTheme`) MUST mirror this, or the theme flashes on hydration.
 */
export function resolveTheme(input: ThemeInputs): {
  theme: ThemeValue;
  accent: string | null;
  perTopic: boolean;
} {
  const mode: ThemeMode = input.site.mode ?? "auto";
  const family = input.override?.theme ?? input.site.theme;
  const resolved = resolveFamily(family, mode, input.systemPrefersLight, input.customSlugs);

  // A session theme is a direct variant/custom pick from the navbar, so it wins outright.
  const theme: ThemeValue =
    input.sessionTheme && (isThemeKey(input.sessionTheme) || (input.customSlugs ?? []).includes(input.sessionTheme))
      ? input.sessionTheme
      : resolved;

  // A session accent is a header pick (a preset name), so it never means per-topic;
  // only an unshadowed page-override accent of "per-topic" does.
  if (input.sessionAccent) {
    return { theme, accent: input.sessionAccent, perTopic: false };
  }
  if (input.override?.accent === "per-topic") {
    return { theme, accent: null, perTopic: true };
  }
  return { theme, accent: input.override?.accent ?? input.site.accent, perTopic: false };
}

declare global {
  interface Window {
    __a?: (hex: string, alpha: number) => string;
    __setTheme?: (theme: string) => void;
    __setAccent?: (hex: string) => void;
    __resetAccent?: () => void;
    __applyRouteTheme?: (pathname?: string) => void;
    /** Site default, published by the boot script from server-rendered data. */
    __siteTheme?: SiteTheme;
    /** Custom-theme slugs, published by the boot script so the resolver knows them. */
    __customThemeSlugs?: string[];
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

/** Applies a resolved accent: a preset by attribute (per-mode CSS), a hex inline, or neither. */
function applyAccent(accent: string | null) {
  const root = document.documentElement;
  if (isAccentPreset(accent)) {
    window.__resetAccent?.();
    root.setAttribute("data-accent", accent);
    return;
  }
  root.removeAttribute("data-accent");
  if (accent) window.__setAccent?.(accent);
  else window.__resetAccent?.();
}

export function applyThemeForPath(pathname: string) {
  if (typeof window === "undefined") return;

  const { theme, accent, perTopic } = resolveThemeForPath(pathname);
  window.__setTheme?.(theme);

  applyAccent(perTopic ? null : accent);

  if (!perTopic || matchPageKey(pathname) !== "posts") {
    document.documentElement.removeAttribute("data-topic");
  }
}

export function applyPostTopic(topic: string) {
  if (typeof window === "undefined") return;
  const pageKey = matchPageKey(window.location.pathname);
  if (pageKey !== "posts") return;

  // A session accent (navbar pick) outranks per-topic tinting, same as everywhere else.
  if (sessionStorage.getItem(STORAGE.sessionAccent)) return;

  const override = effectiveOverride("posts");
  const perTopic = !override?.accent || override.accent === "per-topic";
  if (!perTopic) return;

  const normalized = topic.toLowerCase();
  const root = document.documentElement;
  if (normalized) {
    root.setAttribute("data-topic", normalized);
    // An owner-set custom color (new topic, or an override of a curated one) isn't in the
    // static `$topics` CSS map — apply it inline instead, same mechanism as an accent
    // override. Absent a custom color, the static `[data-topic]` rule (if any) still wins.
    const custom = window.__topicColors?.[normalized];
    if (custom) {
      root.style.setProperty("--acc", custom);
      root.style.setProperty("--acc-bg", accentAlpha(custom, 0.09));
      root.style.setProperty("--acc-border", accentAlpha(custom, 0.28));
    } else {
      root.style.removeProperty("--acc");
      root.style.removeProperty("--acc-bg");
      root.style.removeProperty("--acc-border");
    }
  } else {
    root.removeAttribute("data-topic");
  }
}

export function clearPostTopic() {
  const root = document.documentElement;
  root.removeAttribute("data-topic");
  root.style.removeProperty("--acc");
  root.style.removeProperty("--acc-bg");
  root.style.removeProperty("--acc-border");
}

function accentAlpha(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

/** Live preview only — does not touch localStorage (admin theme settings). */
export function previewTheme(theme: string) {
  document.documentElement.setAttribute("data-theme", theme);
}

/** Live preview only — does not touch localStorage (admin theme settings).
 *  An empty `hex` previews the theme's own accent. */
export function previewAccent(hex: string) {
  const root = document.documentElement;
  if (!hex) {
    for (const prop of ["--acc", "--acc-bg", "--acc-border"]) root.style.removeProperty(prop);
    return;
  }
  root.style.setProperty("--acc", hex);
  root.style.setProperty("--acc-bg", accentAlpha(hex, 0.08));
  root.style.setProperty("--acc-border", accentAlpha(hex, 0.25));
}

/**
 * Save the site default to the server, then apply it here. Admin save is authoritative:
 * it clears any per-session navbar override so the new default takes effect immediately.
 * The DOM is only updated once the write succeeds, so a failed save can't leave the page
 * showing a theme nobody stored.
 */
export async function persistSiteTheme(
  theme: SiteTheme["theme"],
  accent: string,
  pageOverrides: Partial<Record<PageOverrideKey, PageOverride>> = {},
  mode: ThemeMode = "auto",
  familyOverrides: SiteTheme["family_overrides"] = {},
): Promise<void> {
  const next: SiteTheme = {
    theme,
    mode,
    accent,
    page_overrides: pageOverrides,
    family_overrides: { ...familyOverrides, [theme]: pageOverrides },
  };
  await saveSiteTheme(next);

  window.__siteTheme = next;
  sessionStorage.removeItem(STORAGE.sessionTheme);
  sessionStorage.removeItem(STORAGE.sessionAccent);
  sessionStorage.removeItem(STORAGE.sessionThemeAuto);
  const systemLight =
    typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: light)").matches;
  window.__setTheme?.(resolveFamily(theme, mode, systemLight, window.__customThemeSlugs ?? []));
  window.__setAccent?.(accent);
}

/** Navbar theme picker — override the theme for this session only (sessionStorage).
 * Applied to the DOM but never written to localStorage, so it resets on a new session. */
export function setSessionTheme(theme: string) {
  sessionStorage.setItem(STORAGE.sessionTheme, theme);
  if (typeof window !== "undefined") applyThemeForPath(window.location.pathname);
}

/** Navbar accent picker — session-only override (see `setSessionTheme`). */
export function setSessionAccent(accent: string) {
  sessionStorage.setItem(STORAGE.sessionAccent, accent);
  if (typeof window !== "undefined") applyThemeForPath(window.location.pathname);
}

/** Drop the session override and fall back to the permanent (admin) default. */
export function clearSessionTheme() {
  sessionStorage.removeItem(STORAGE.sessionTheme);
  sessionStorage.removeItem(STORAGE.sessionAccent);
  sessionStorage.removeItem(STORAGE.sessionThemeAuto);
  if (typeof window !== "undefined") applyThemeForPath(window.location.pathname);
}

/** True when a per-session navbar override is currently active. */
export function hasSessionTheme(): boolean {
  if (typeof window === "undefined") return false;
  return (
    sessionStorage.getItem(STORAGE.sessionTheme) !== null ||
    sessionStorage.getItem(STORAGE.sessionAccent) !== null
  );
}

export type ThemeBundle = {
  version: 1;
  theme: SiteTheme["theme"];
  mode?: ThemeMode;
  accent: string;
  pageOverrides: Partial<Record<PageOverrideKey, PageOverride>>;
};

export function exportThemeBundle(): ThemeBundle {
  const site = siteTheme();
  return {
    version: 1,
    theme: site.theme,
    mode: site.mode ?? "auto",
    accent: site.accent,
    pageOverrides: site.page_overrides,
  };
}

export async function importThemeBundle(bundle: ThemeBundle): Promise<void> {
  const known =
    THEME_FAMILIES.some((f) => f.key === bundle.theme) ||
    (window.__customThemeSlugs ?? []).includes(bundle.theme);
  if (!known) throw new Error("Invalid theme in bundle");
  await persistSiteTheme(bundle.theme, bundle.accent, bundle.pageOverrides ?? {}, bundle.mode ?? "auto");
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
 * Inline boot script — applies theme/accent/page overrides before first paint.
 *
 * `site` is rendered by the server, so a visitor's very first paint uses the owner's
 * configured theme. Precedence: page override → this tab's navbar override → site
 * default → the visitor's system preference (when the default is `auto`).
 */
export function themeBootScript(
  site: SiteTheme,
  customSlugs: string[] = [],
  topicColors: Record<string, string> = {},
  fonts: FontSettings = DEFAULT_FONT_SETTINGS,
): string {
  // Resolved before the template literal below so the boot script only ever
  // writes plain CSS strings — no font-catalog lookup logic needs to exist
  // client-side at all, unlike the theme resolver above (which genuinely
  // needs to react to `prefers-color-scheme`/session overrides at runtime).
  const uiFont = UI_FONTS.find((f) => f.key === fonts.ui_font) ?? UI_FONTS[0];
  const codeFont = CODE_FONTS.find((f) => f.key === fonts.code_font) ?? CODE_FONTS[0];
  const codeStack = fontFamilyStack(codeFont, "ui-monospace, monospace");
  const sansStack = fonts.use_code_font_for_ui ? codeStack : fontFamilyStack(uiFont, "system-ui, sans-serif");
  // Turning a feature a font has no rule for on/off is a no-op either way
  // (verified repeatedly this session) — no need to also gate this on
  // whichever font happens to be active, `ligatures_enabled` alone is enough.
  const ligaturesOn = fonts.ligatures_enabled;
  const defaults = Object.fromEntries(
    PAGE_OVERRIDE_DEFS.filter((d) => d.defaultOverride).map((d) => [d.key, d.defaultOverride]),
  );
  // family key → { d: darkVariant, l: lightVariant } for the inline resolver.
  const families = Object.fromEntries(
    THEME_FAMILIES.map((f) => [f.key, { d: f.dark, l: f.light }]),
  );
  return `(function(){
var __site=${scriptSafeJson(site)};
var __defs=${scriptSafeJson(defaults)};
var __fam=${scriptSafeJson(families)};
var __custom=${scriptSafeJson(customSlugs)};
var __topics=${scriptSafeJson(topicColors)};
window.__siteTheme=__site;
window.__customThemeSlugs=__custom;
window.__topicColors=__topics;
function __a(h,a){var n=parseInt(h.slice(1),16);return 'rgba('+((n>>16)&255)+','+((n>>8)&255)+','+(n&255)+','+a+')'}
function __setTheme(t){document.documentElement.setAttribute('data-theme',t);}
function __setAccent(h){var d=document.documentElement;d.style.setProperty('--acc',h);d.style.setProperty('--acc-bg',__a(h,0.08));d.style.setProperty('--acc-border',__a(h,0.25));}
function __resetAccent(){var d=document.documentElement;d.style.removeProperty('--acc');d.style.removeProperty('--acc-bg');d.style.removeProperty('--acc-border');}
var __presets=${JSON.stringify(ACCENT_PRESETS)};
function __applyAccent(a){var d=document.documentElement;if(a&&__presets.indexOf(a)>=0){__resetAccent();d.setAttribute('data-accent',a);return;}d.removeAttribute('data-accent');if(a)__setAccent(a);else __resetAccent();}
function __matchPageKey(p){
  if(p==='/'||p==='')return 'home';
  if(p==='/writing')return 'writing';
  if(p.indexOf('/writing/')===0)return 'posts';
  if(p==='/projects')return 'projects';
  if(p==='/about'||p==='/now'||p==='/uses')return 'about';
  return null;
}
function __readOverrides(){
  var out={};
  for(var k in __defs){if(Object.prototype.hasOwnProperty.call(__defs,k))out[k]=__defs[k];}
  var saved=__site.page_overrides||{};
  // A saved key wins even when empty — that's how a built-in default is switched off.
  for(var k2 in saved){if(Object.prototype.hasOwnProperty.call(saved,k2))out[k2]=saved[k2];}
  return out;
}
function __resolveFamily(fk){
  if(__custom.indexOf(fk)>=0)return fk;
  var f=__fam[fk]||__fam.default;
  var light=__site.mode==='light'||(__site.mode!=='dark'&&matchMedia('(prefers-color-scheme: light)').matches);
  return (light?(f.l||f.d):(f.d||f.l))||'dark';
}
function __applyRouteTheme(path){
  // Precedence mirrors resolveTheme: session variant > page-override family > site family,
  // each resolved to a dark/light variant by the mode. Keep the two in lockstep.
  var sessionTheme=sessionStorage.getItem('${STORAGE.sessionTheme}');
  var sessionAccent=sessionStorage.getItem('${STORAGE.sessionAccent}');
  var key=__matchPageKey(path);
  var ov=key?__readOverrides()[key]:null;
  var theme=sessionTheme||__resolveFamily((ov&&ov.theme)||__site.theme);
  document.documentElement.setAttribute('data-theme', theme);
  document.documentElement.removeAttribute('data-topic');
  // Mirrors resolveTheme + applyAccent: session > page override (per-topic = none) > site.
  __applyAccent(sessionAccent||(ov&&ov.accent==='per-topic'?'':(ov&&ov.accent)||__site.accent||''));
}
window.__a=__a;window.__setTheme=__setTheme;window.__setAccent=__setAccent;window.__resetAccent=__resetAccent;window.__applyRouteTheme=__applyRouteTheme;
try{__applyRouteTheme(location.pathname);}catch(e){}
// Reading width/focus before first paint, so articles don't flash a wider column.
try{var __rp=JSON.parse(localStorage.getItem('readingPrefs')||'{}');var __rd=document.documentElement;__rd.dataset.proseWidth=__rp.proseWidth||'standard';__rd.dataset.fontScale=__rp.fontScale||'default';__rd.dataset.fontFamily=__rp.fontFamily||'sans';__rd.dataset.lineSpacing=__rp.lineSpacing||'default';__rd.dataset.notes=__rp.notes||'side';if(__rp.ligatures===false)__rd.classList.add('nolig');if(__rp.focusMode)__rd.classList.add('focus-mode');}catch(e){}
// Owner-chosen fonts, before first paint — inline styles win over the SCSS
// defaults on --sans/--mono/--mono-code (higher specificity than a class-
// level rule), and over the global ligature rule on html itself, without
// needing a second stylesheet pass.
try{
  var __fd=document.documentElement.style;
  __fd.setProperty('--sans','${sansStack.replace(/'/g, "\\'")}');
  __fd.setProperty('--mono','${codeStack.replace(/'/g, "\\'")}');
  __fd.setProperty('--mono-code','${codeStack.replace(/'/g, "\\'")}');
  ${ligaturesOn ? "" : "__fd.setProperty('font-feature-settings','normal');__fd.setProperty('font-variant-ligatures','none');document.documentElement.dataset.ligatures='off';"}
}catch(e){}
})();`;
}
