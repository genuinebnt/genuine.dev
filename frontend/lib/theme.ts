import { applyPanelChoices, PANEL_STORAGE_KEY, panelKind } from "./panels";
import { customAccent } from "./accentCustom";
import { COMFORT_PREFS_KEY } from "./comfort";
import { MOTION_PREFS_KEY, applyMotion, readMotionPrefs, revealChange } from "./motion";
import { BROWSER_COLOR_META_ID, FALLBACK_BROWSER_COLOR } from "./browserColor";
import { saveSiteTheme } from "./siteTheme";
import { CODE_FONTS, DEFAULT_FONT_SETTINGS, UI_FONTS, fontFamilyStack, type FontSettings } from "./fonts";
import { DEFAULT_SITE_LAYOUT, layoutProperties, type SiteLayout } from "./siteLayout";
import { DEFAULT_SITE_READING, motionAttributes, readingDefaults, type SiteReading } from "./siteReading";

export const THEME_PRESETS = [
  "genuine", "genuine-light",
  "nord", "gruvbox", "rose",
  "nord-light", "gruvbox-light", "rose-light",
  "catppuccin", "catppuccin-light", "one", "one-light",
  "marginal", "marginal-light",
] as const;
export type ThemeKey = (typeof THEME_PRESETS)[number];

// `color-scheme` is a reliable light/dark signal for every variant; comparing
// `data-theme` against the literal "light" would misread variants like
// nord-light as dark.
export function isLightTheme(): boolean {
  if (typeof window === "undefined") return false;
  return getComputedStyle(document.documentElement).colorScheme === "light";
}

/** Light/dark selection, independent of which theme family is chosen. `system` follows the OS. */
export type ThemeMode = "system" | "dark" | "light";

/**
 * A theme family with a dark and/or light variant (VS Code style: pick the family, a
 * mode switch chooses the variant). A family key is stored as the site theme; the
 * resolved variant is what becomes `data-theme`.
 */
export interface ThemeFamily {
  key: string;
  name: string;
  /** One word for its character, under the name in the picker (Themes board). */
  mood: string;
  dark?: ThemeKey;
  light?: ThemeKey;
}

export const THEME_FAMILIES: ThemeFamily[] = [
  { key: "genuine", name: "genuine.dev", mood: "default", dark: "genuine", light: "genuine-light" },
  { key: "nord", name: "Nord", mood: "cool", dark: "nord", light: "nord-light" },
  { key: "gruvbox", name: "Gruvbox", mood: "warm", dark: "gruvbox", light: "gruvbox-light" },
  { key: "rose", name: "Rosé Pine", mood: "soft", dark: "rose", light: "rose-light" },
  { key: "catppuccin", name: "Catppuccin", mood: "pastel", dark: "catppuccin", light: "catppuccin-light" },
  { key: "one", name: "One Dark", mood: "classic", dark: "one", light: "one-light" },
  { key: "marginal", name: "Paper", mood: "print", dark: "marginal", light: "marginal-light" },
];

/** The family that owns a variant key, for reverse lookup. */
export function familyOfVariant(variant: string): string {
  const fam = THEME_FAMILIES.find((f) => f.dark === variant || f.light === variant);
  return fam?.key ?? variant;
}

/** Resolve a family key to the `data-theme` variant for a light or dark preference. */
export function resolveFamily(familyKey: string, light: boolean): ThemeKey {
  const family = THEME_FAMILIES.find((f) => f.key === familyKey) ?? THEME_FAMILIES[0];
  return (light ? (family.light ?? family.dark) : (family.dark ?? family.light)) ?? "genuine";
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

export const THEME_PREFS_KEY = "themePrefs";

/**
 * A reader's own picks, kept in this browser. A missing field means no pick: the owner's family, the device's light or dark,
 * the theme's own accent. Family and mode are kept apart so "Nord, following my device" can be expressed.
 */
export interface ThemePrefs {
  family?: string;
  mode?: "dark" | "light";
  accent?: string;
  /** The dark and light values a custom accent was adjusted to, so the boot script applies them without recomputing. */
  tones?: [string, string];
}

export function parseThemePrefs(raw: string | null): ThemePrefs {
  let stored: Record<string, unknown> = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === "object") stored = parsed as Record<string, unknown>;
  } catch {
    // An unreadable value is the same as none.
  }
  const { family, mode, accent, tones } = stored;
  return {
    family: typeof family === "string" ? family : undefined,
    mode: mode === "dark" || mode === "light" ? mode : undefined,
    accent: typeof accent === "string" ? accent : undefined,
    tones: Array.isArray(tones) && tones.length === 2 && tones.every((tone) => typeof tone === "string") ? (tones as [string, string]) : undefined,
  };
}

export function readThemePrefs(): ThemePrefs {
  if (typeof window === "undefined") return {};
  try {
    return parseThemePrefs(localStorage.getItem(THEME_PREFS_KEY));
  } catch {
    return {};
  }
}

function writeThemePrefs(change: ThemePrefs) {
  try {
    localStorage.setItem(THEME_PREFS_KEY, JSON.stringify({ ...readThemePrefs(), ...change }));
  } catch {
    // Storage refused: there is nowhere to keep the pick.
  }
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
 * The theming precedence, as a pure function so it can be tested in one place: the
 * reader's family if the owner still offers it, else the owner's default; in the
 * reader's mode, else the device's. The inline boot script (`__applyRouteTheme`)
 * MUST mirror this, or the theme flashes on hydration.
 */
export function resolveTheme(input: {
  site: SiteTheme;
  prefs: ThemePrefs;
  systemPrefersLight: boolean;
}): { theme: ThemeKey; accent: string | null } {
  const { site, prefs } = input;
  const picked = pickableFamilies(site).find((f) => f.key === prefs.family);
  const light = prefs.mode ? prefs.mode === "light" : input.systemPrefersLight;
  return { theme: resolveFamily(picked?.key ?? site.theme, light), accent: prefs.accent || null };
}

/** The theme and accent this page renders with right now. */
export function currentTheme(): { theme: ThemeKey; accent: string | null } {
  return resolveTheme({ site: siteTheme(), prefs: readThemePrefs(), systemPrefersLight: systemPrefersLight() });
}

/** The reader's mode; `system` until they pick one. */
export function readerMode(): ThemeMode {
  return readThemePrefs().mode ?? "system";
}

declare global {
  interface Window {
    __setTheme?: (theme: string) => void;
    __applyRouteTheme?: () => void;
    /** The owner's appearance settings, published by the boot script from server-rendered data. */
    __siteTheme?: SiteTheme;
  }
}

/** Accents the header picker offers by name; CSS gives each a dark and a light value. */
export const ACCENT_PRESETS = ["red", "teal", "orange", "blue", "purple", "yellow", "copper", "rose", "sky"] as const;
export type AccentPreset = (typeof ACCENT_PRESETS)[number];

export function isAccentPreset(value: string | null | undefined): value is AccentPreset {
  return (ACCENT_PRESETS as readonly string[]).includes(value ?? "");
}

/** A reader-picked colour rather than one of the named presets. */
export function isCustomAccent(value: string | null | undefined): value is string {
  return /^#[0-9a-f]{6}$/.test(value ?? "");
}

/** Applies the reader's accent pick by attribute (per-mode CSS), or the theme's own. */
function applyAccent(accent: string | null) {
  const root = document.documentElement;
  const { tones } = readThemePrefs();
  if (isAccentPreset(accent)) root.setAttribute("data-accent", accent);
  else if (isCustomAccent(accent) && tones) {
    root.setAttribute("data-accent", "custom");
    root.style.setProperty("--acc-custom-dark", tones[0]);
    root.style.setProperty("--acc-custom-light", tones[1]);
    return;
  } else root.removeAttribute("data-accent");
  root.style.removeProperty("--acc-custom-dark");
  root.style.removeProperty("--acc-custom-light");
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
  // A named accent outranks the topic's colour; a custom one yields to it (the CSS drops it where a topic is set).
  if (isAccentPreset(readThemePrefs().accent)) return;

  const normalized = topic.toLowerCase();
  const root = document.documentElement;
  if (!normalized) {
    clearPostTopic();
    return;
  }
  // The `[data-topic]` rule the layout generates from the topic record sets the
  // accent; an inline accent left by an earlier page would outrank it.
  root.setAttribute("data-topic", normalized);
  for (const prop of ["--acc", "--acc-bg", "--sel"]) root.style.removeProperty(prop);
}

export function clearPostTopic() {
  const root = document.documentElement;
  root.removeAttribute("data-topic");
  for (const prop of ["--acc", "--acc-bg", "--sel"]) root.style.removeProperty(prop);
}

/**
 * Save the owner's appearance settings, then apply them here. A new default family drops this browser's pick so the owner
 * sees what a new visitor will. The page only changes once the write succeeds.
 */
export async function persistSiteTheme(next: SiteTheme): Promise<void> {
  const previous = siteTheme().theme;
  await saveSiteTheme(next);
  window.__siteTheme = next;
  if (next.theme !== previous) writeThemePrefs({ family: undefined });
  applyMotion(readMotionPrefs(), next.accent_words);
  applyTheme();
}

/** Header picker: this reader's family, in whatever mode they're in. */
export function setReaderFamily(family: string) {
  writeThemePrefs({ family });
  applyTheme();
}

/** Header picker: this reader's mode; `system` follows the device again. */
export function setReaderMode(mode: ThemeMode) {
  writeThemePrefs({ mode: mode === "system" ? undefined : mode });
  revealChange(applyTheme);
}

/** The header's sun/moon button and `T`: the other of light and dark. Landing on the device's own setting follows the device again. */
export function toggleMode() {
  const wanted = isLightTheme() ? "dark" : "light";
  setReaderMode((wanted === "light") === systemPrefersLight() ? "system" : wanted);
}

/** The site's accent-words default, for the reader's own Motion switch. */
export function siteAccentWords(): boolean {
  return siteTheme().accent_words;
}

/** Header picker: this reader's accent; empty means the theme's own. */
export function setReaderAccent(accent: string) {
  writeThemePrefs(accentPrefs(accent));
  applyTheme();
}

/** An accent pick as it is kept: a custom colour carries the dark and light values it was adjusted to. */
function accentPrefs(accent: string): Pick<ThemePrefs, "accent" | "tones"> {
  const custom = isCustomAccent(accent) ? customAccent(accent) : null;
  return { accent: accent || undefined, tones: custom ? [custom.dark.hex, custom.light.hex] : undefined };
}

/** What someone looks at the site in: a family in one mode, and an accent (empty is the theme's own). */
export interface ReaderLook {
  family: string;
  light: boolean;
  accent: string;
}

/** Settings → Appearance: keep the look being previewed as this browser's own. The default family is not kept, so it goes on following the default. */
export function keepLook({ family, light, accent }: ReaderLook) {
  writeThemePrefs({ family: family === siteTheme().theme ? undefined : family, ...accentPrefs(accent) });
  if (light === isLightTheme()) applyTheme();
  else toggleMode();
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
  fonts: FontSettings = DEFAULT_FONT_SETTINGS,
  layout: SiteLayout = DEFAULT_SITE_LAYOUT,
  reading: SiteReading = DEFAULT_SITE_READING,
): string {
  // Resolved here so the boot script only writes plain CSS strings.
  const uiFont = UI_FONTS.find((f) => f.key === fonts.ui_font) ?? UI_FONTS[0];
  const codeFont = CODE_FONTS.find((f) => f.key === fonts.code_font) ?? CODE_FONTS[0];
  const codeStack = fontFamilyStack(codeFont, "ui-monospace, monospace");
  const sansStack = fontFamilyStack(uiFont, "system-ui, sans-serif");
  const families = Object.fromEntries(THEME_FAMILIES.map((f) => [f.key, { d: f.dark, l: f.light }]));
  const widths = layoutProperties(layout);
  const readerDefaults = readingDefaults(reading);
  return `(function(){
var __fam=${scriptSafeJson(families)};
window.__siteTheme=${scriptSafeJson(site)};
var __sr=${scriptSafeJson(readerDefaults)};
window.__siteReading=__sr;
function __setTheme(t){var r=document.documentElement;r.setAttribute('data-theme',t);var l=/light$/.test(t);r.dataset.scheme=l?'light':'dark';__browserBar(l);}
// The browser bar before the stylesheet can be read; components/BrowserColor swaps in the page's real colour.
function __browserBar(l){var h=document.head;if(!h)return;var m=document.getElementById('${BROWSER_COLOR_META_ID}');if(!m){m=document.createElement('meta');m.id='${BROWSER_COLOR_META_ID}';m.name='theme-color';h.appendChild(m);}m.content=l?'${FALLBACK_BROWSER_COLOR.light}':'${FALLBACK_BROWSER_COLOR.dark}';var i=document.getElementById('${BROWSER_COLOR_META_ID}-ios');if(!i){i=document.createElement('meta');i.id='${BROWSER_COLOR_META_ID}-ios';i.name='apple-mobile-web-app-status-bar-style';h.appendChild(i);}i.content=l?'default':'black-translucent';}
var __presets=${JSON.stringify(ACCENT_PRESETS)};
function __applyRouteTheme(){
  // Mirrors resolveTheme: the reader's family if still offered else the owner's, in the reader's mode
  // else the device's. Keep the two in lockstep.
  var d=document.documentElement,s=window.__siteTheme,p={};
  try{p=JSON.parse(localStorage.getItem('${THEME_PREFS_KEY}')||'{}')||{};}catch(e){}
  var known=function(k){return Object.prototype.hasOwnProperty.call(__fam,k);};
  var offered=s.reader_families.filter(known);
  var pick=known(p.family)&&(!offered.length||offered.indexOf(p.family)>=0)?p.family:s.theme;
  var f=known(pick)?__fam[pick]:__fam.genuine;
  var light=p.mode==='light'||p.mode==='dark'?p.mode==='light':matchMedia('(prefers-color-scheme: light)').matches;
  __setTheme(light?(f.l||f.d):(f.d||f.l));
  d.style.removeProperty('--acc-custom-dark');d.style.removeProperty('--acc-custom-light');
  if(__presets.indexOf(p.accent)>=0)d.setAttribute('data-accent',p.accent);
  else if(/^#[0-9a-f]{6}$/.test(p.accent)&&p.tones&&p.tones.length===2){d.setAttribute('data-accent','custom');d.style.setProperty('--acc-custom-dark',p.tones[0]);d.style.setProperty('--acc-custom-light',p.tones[1]);}
  else d.removeAttribute('data-accent');
}
window.__setTheme=__setTheme;window.__applyRouteTheme=__applyRouteTheme;
try{__applyRouteTheme();}catch(e){}
// The device switching light or dark, or a pick made in another tab, shows live.
function __follow(){try{if(!document.documentElement.dataset.zenPage)__applyRouteTheme();}catch(e){}}
try{matchMedia('(prefers-color-scheme: light)').addEventListener('change',__follow);window.addEventListener('storage',function(e){if(e.key==='${THEME_PREFS_KEY}'||e.key===null)__follow();});}catch(e){}
// Motion: the reader's own switches, else the owner's accent-words default (mirrors applyMotion).
try{var __sm=${scriptSafeJson(motionAttributes(reading))};for(var __a in __sm){if(Object.prototype.hasOwnProperty.call(__sm,__a))document.documentElement.dataset[__a]=__sm[__a];}var __mp=JSON.parse(localStorage.getItem('${MOTION_PREFS_KEY}')||'{}');var __aw=typeof __mp.accentWords==='boolean'?__mp.accentWords:window.__siteTheme.accent_words;if(!__aw)document.documentElement.dataset.accentWords='off';if(__mp.reduceMotion===true)document.documentElement.dataset.motion='reduce';}catch(e){}
// Comfort: page size, high contrast, readable font, slow motion and list density (mirrors applyComfort).
try{var __cp=JSON.parse(localStorage.getItem('${COMFORT_PREFS_KEY}')||'{}');if(__cp.zoom==='110'||__cp.zoom==='125')document.documentElement.dataset.zoom=__cp.zoom;if(__cp.highContrast===true)document.documentElement.dataset.contrast='high';if(__cp.readableFont===true)document.documentElement.dataset.readable='on';if(__cp.slowMotion===true)document.documentElement.dataset.slowMotion='x5';if(__cp.density==='compact')document.documentElement.dataset.density='compact';if(__cp.adminDensity==='compact')document.documentElement.dataset.adminDensity='compact';}catch(e){}
// Reading width/focus before first paint, so articles don't flash a wider column.
try{var __rp=JSON.parse(localStorage.getItem('readingPrefs')||'{}');var __rd=document.documentElement;__rd.dataset.proseWidth=__rp.proseWidth||'standard';__rd.dataset.fontScale=__rp.fontScale||__sr.fontScale;__rd.dataset.fontFamily=__rp.fontFamily||'sans';__rd.dataset.letterSpacing=__rp.letterSpacing||'normal';__rd.dataset.wordSpacing=__rp.wordSpacing||'normal';__rd.dataset.lineSpacing=__rp.lineSpacing||__sr.lineSpacing;__rd.dataset.paragraphSpacing=__rp.paragraphSpacing||'normal';__rd.dataset.notes=__rp.notes||__sr.notes;__rd.dataset.codeLines=__rp.codeLines||__sr.codeLines;__rd.dataset.codeTheme=__rp.codeTheme||'site';if(__rp.ligatures===false)__rd.classList.add('nolig');if(__rp.focusMode)__rd.classList.add('focus-mode');if(__rp.focusParagraph!==false)__rd.classList.add('focus-para');if(__rp.hideImages)__rd.classList.add('hide-images');if(__rp.ambient)__rd.classList.add('ambient');}catch(e){}
// Owner-chosen fonts and page widths, before first paint. Inline styles on html win
// over the stylesheet's defaults for the same custom properties.
try{
  var __fd=document.documentElement.style;
  __fd.setProperty('--sans',${scriptSafeJson(sansStack)});
  __fd.setProperty('--mono-code',${scriptSafeJson(codeStack)});
  ${fonts.ligatures_enabled ? "" : "__fd.setProperty('font-feature-settings','normal');__fd.setProperty('font-variant-ligatures','none');document.documentElement.dataset.ligatures='off';"}
  var __w=${scriptSafeJson(widths)};
  for(var __k in __w){if(Object.prototype.hasOwnProperty.call(__w,__k))__fd.setProperty(__k,__w[__k]);}
  document.documentElement.dataset.postRails=${scriptSafeJson(layout.post_rails)};
}catch(e){}
// Side panels the reader hid or asked for on this kind of page (lib/panels.ts).
try{(${applyPanelChoices.toString()})(document.documentElement,(${panelKind.toString()})(location.pathname),localStorage.getItem('${PANEL_STORAGE_KEY}'));}catch(e){}
})();`;
}
