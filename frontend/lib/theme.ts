import { applyPanelChoices, PANEL_STORAGE_KEY, panelKind } from "./panels";
import { customAccent } from "./accentCustom";
import { COMFORT_PREFS_KEY } from "./comfort";
import { MOTION_PREFS_KEY, applyMotion, readMotionPrefs, revealChange } from "./motion";
import { BROWSER_COLOR_META_ID, FALLBACK_BROWSER_COLOR } from "./browserColor";
import { saveSiteTheme } from "./siteTheme";
import { CODE_FONTS, DEFAULT_FONT_SETTINGS, UI_FONTS, fontFamilyStack, type FontSettings } from "./fonts";
import { DEFAULT_SITE_LAYOUT, layoutProperties, type SiteLayout } from "./siteLayout";
import { DEFAULT_SITE_READING, motionAttributes, readingDefaults, type SiteReading } from "./siteReading";
import { storedRecord } from "./storedRecord";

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
export const THEME_MODES = ["system", "dark", "light"] as const;
export type ThemeMode = (typeof THEME_MODES)[number];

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
  /** The mode the site opens in for a visitor who has not picked one. */
  default_mode: ThemeMode;
  /** The family a first-time visitor sees in dark mode. */
  dark_theme: string;
  /** The accent that goes with it: a preset's name, a hex colour, or null for the theme's own. */
  dark_accent: string | null;
  /** The family a first-time visitor sees in light mode. */
  light_theme: string;
  light_accent: string | null;
  /** The families the header's picker offers. */
  reader_families: string[];
  /** Whether the multicolour accent words animate. */
  accent_words: boolean;
}

export const SITE_THEME_FALLBACK: SiteTheme = {
  default_mode: "system",
  dark_theme: "genuine",
  dark_accent: null,
  light_theme: "genuine",
  light_accent: null,
  reader_families: THEME_FAMILIES.map((f) => f.key),
  accent_words: true,
};

/** A family with the accent it is shown in; no accent is the theme's own. */
export interface DefaultLook {
  family: string;
  accent: string | null;
}

/** What a visitor who picked nothing sees in light or in dark. */
export function defaultLook(site: SiteTheme, light: boolean): DefaultLook {
  return light ? { family: site.light_theme, accent: site.light_accent } : { family: site.dark_theme, accent: site.dark_accent };
}

/** The settings as the page carries them: with the value each mode's custom accent was adjusted to, so the boot script need not compute it. */
export interface PublishedSiteTheme extends SiteTheme {
  tones: [string, string];
}

function published(site: SiteTheme): PublishedSiteTheme {
  const tone = (accent: string | null, mode: "dark" | "light") => (isCustomAccent(accent) ? customAccent(accent)[mode].hex : "");
  return { ...site, tones: [tone(site.dark_accent, "dark"), tone(site.light_accent, "light")] };
}

/** The families the header's theme picker offers, in catalogue order. */
export function pickableFamilies(site: SiteTheme = siteTheme()): ThemeFamily[] {
  const picks = THEME_FAMILIES.filter((f) => site.reader_families.includes(f.key));
  return picks.length > 0 ? picks : THEME_FAMILIES;
}

export const THEME_PREFS_KEY = "themePrefs";

/**
 * A reader's own picks, kept in this browser. A missing field means no pick: the owner's mode, and their
 * family and accent for it. Family and mode are kept apart so "Nord, following my device" can be expressed.
 */
export interface ThemePrefs {
  family?: string;
  /** `system` is a pick too: it is kept when the owner's default mode is another one. */
  mode?: ThemeMode;
  accent?: string;
  /** The dark and light values a custom accent was adjusted to, so the boot script applies them without recomputing. */
  tones?: [string, string];
}

export function parseThemePrefs(raw: string | null): ThemePrefs {
  const stored = storedRecord(raw);
  const { family, mode, accent, tones } = stored;
  return {
    family: typeof family === "string" ? family : undefined,
    mode: THEME_MODES.find((known) => known === mode),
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

/** Site default published by the boot script, so client code reads what SSR rendered. */
function siteTheme(): PublishedSiteTheme {
  return (typeof window === "undefined" ? undefined : window.__siteTheme) ?? published(SITE_THEME_FALLBACK);
}

export function isThemeKey(value: string): value is ThemeKey {
  return (THEME_PRESETS as readonly string[]).includes(value);
}

function systemPrefersLight(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: light)").matches;
}

function isLightMode(mode: ThemeMode, systemPrefersLight: boolean): boolean {
  return mode === "system" ? systemPrefersLight : mode === "light";
}

/**
 * The mode one press further than `mode`: from system to the look the device is not in, then the one it is in, then system again.
 * In this order a press on a device's own look always shows; only the step back to system looks the same.
 */
export function modeAfter(mode: ThemeMode, systemPrefersLight: boolean): ThemeMode {
  const [device, other] = systemPrefersLight ? (["light", "dark"] as const) : (["dark", "light"] as const);
  if (mode === "system") return other;
  return mode === other ? device : "system";
}

/** The next step of `modeAfter` for this reader on this device. */
export function nextReaderMode(): ThemeMode {
  return modeAfter(readerMode(), systemPrefersLight());
}

export interface ResolvedTheme {
  theme: ThemeKey;
  /** Null is the theme's own. */
  accent: string | null;
  /** Whether the accent is the owner's default, which gives way to a topic's colour where a reader's named pick does not. */
  accentIsDefault: boolean;
}

/**
 * The theming precedence, as a pure function so it can be tested in one place: the
 * reader's mode, else the owner's default one, where `system` is the device's; the reader's family if the owner still offers it,
 * else the owner's default for that mode; the reader's accent, else the one the owner
 * set for that default (another family keeps its own). The inline boot script
 * (`__applyRouteTheme`) MUST mirror this, or the theme flashes on hydration.
 */
export function resolveTheme(input: { site: SiteTheme; prefs: ThemePrefs; systemPrefersLight: boolean }): ResolvedTheme {
  const { site, prefs } = input;
  const light = isLightMode(prefs.mode ?? site.default_mode, input.systemPrefersLight);
  const fallback = defaultLook(site, light);
  const family = pickableFamilies(site).find((f) => f.key === prefs.family)?.key ?? fallback.family;
  const theme = resolveFamily(family, light);
  if (prefs.accent) return { theme, accent: prefs.accent, accentIsDefault: false };
  const accent = (family === fallback.family && fallback.accent) || null;
  return { theme, accent, accentIsDefault: accent !== null };
}

/** The theme and accent this page renders with right now. */
export function currentTheme(): ResolvedTheme {
  return resolveTheme({ site: siteTheme(), prefs: readThemePrefs(), systemPrefersLight: systemPrefersLight() });
}

/** The reader's mode; the owner's default until they pick one. */
export function readerMode(): ThemeMode {
  return readThemePrefs().mode ?? siteTheme().default_mode;
}

declare global {
  interface Window {
    __setTheme?: (theme: string) => void;
    __applyRouteTheme?: () => void;
    /** The owner's appearance settings, published by the boot script from server-rendered data. */
    __siteTheme?: PublishedSiteTheme;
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
  return /^#[0-9a-f]{6}$/i.test(value ?? "");
}

/** Applies an accent by attribute (per-mode CSS), or the theme's own. `data-accent-default` marks the owner's, for the topic rule. */
function applyAccent({ accent, accentIsDefault }: ResolvedTheme) {
  const root = document.documentElement;
  const tones = accentIsDefault ? siteTheme().tones : readThemePrefs().tones;
  const custom = isCustomAccent(accent) && tones;
  root.toggleAttribute("data-accent-default", accentIsDefault);
  if (isAccentPreset(accent)) root.setAttribute("data-accent", accent);
  else if (custom) root.setAttribute("data-accent", "custom");
  else root.removeAttribute("data-accent");
  for (const [index, property] of ["--acc-custom-dark", "--acc-custom-light"].entries()) {
    if (custom) root.style.setProperty(property, tones[index]);
    else root.style.removeProperty(property);
  }
}

/** The accent goes on first, so that `__setTheme` puts both on in one step when light and dark swap. */
function show(look: ResolvedTheme) {
  applyAccent(look);
  window.__setTheme?.(look.theme);
}

/**
 * Re-applies the theme and accent; the topic tint is reapplied by the post that owns it. `data-theme-mode` is the mode asked for,
 * which the look alone does not tell: the header's button is drawn from it (mirrored in the boot script).
 */
export function applyTheme() {
  if (typeof window === "undefined") return;
  document.documentElement.dataset.themeMode = readerMode();
  show(currentTheme());
}

/** Shows this page in the look the reader has in the other mode, without keeping it (Zen's page colour, the draft preview). */
export function showInMode(mode: "dark" | "light") {
  show(resolveTheme({ site: siteTheme(), prefs: { ...readThemePrefs(), mode }, systemPrefersLight: false }));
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
  if (root.dataset.topic !== normalized) root.dataset.topic = normalized;
  for (const prop of ["--acc", "--acc-bg", "--sel"]) root.style.removeProperty(prop);
}

/**
 * `applyPostTopic` for the page's first load, run while its HTML arrives: set after that, the colour has the browser style the whole
 * article a second time. The boot script has put the reader's accent on `html` by then.
 */
export function postTopicBootScript(topic: string): string {
  return `(function(d){var a=d.dataset.accent;if(!a||a==='custom'||'accentDefault'in d.dataset)d.dataset.topic=${scriptSafeJson(topic.toLowerCase())}})(document.documentElement)`;
}

export function clearPostTopic() {
  const root = document.documentElement;
  root.removeAttribute("data-topic");
  for (const prop of ["--acc", "--acc-bg", "--sel"]) root.style.removeProperty(prop);
}

/**
 * Save the owner's appearance settings, then apply them here. A new default mode, family or accent drops this browser's pick of
 * one, so the owner sees what a new visitor will. The page only changes once the write succeeds.
 */
export async function persistSiteTheme(next: SiteTheme): Promise<void> {
  const previous = siteTheme();
  await saveSiteTheme(next);
  window.__siteTheme = published(next);
  if (next.default_mode !== previous.default_mode) writeThemePrefs({ mode: undefined });
  if (next.dark_theme !== previous.dark_theme || next.light_theme !== previous.light_theme) writeThemePrefs({ family: undefined });
  if (next.dark_accent !== previous.dark_accent || next.light_accent !== previous.light_accent) writeThemePrefs(accentPrefs(""));
  applyMotion(readMotionPrefs(), next.accent_words);
  applyTheme();
}

/** Header picker: this reader's family, in both modes. Picking the default of the mode on show goes back to following the defaults. */
export function setReaderFamily(family: string) {
  writeThemePrefs({ family: family === defaultLook(siteTheme(), isLightTheme()).family ? undefined : family });
  applyTheme();
}

/**
 * Header picker: this reader's mode. Picking the owner's default one goes back to following it. The new look opens from `control`
 * when it was asked for there.
 */
export function setReaderMode(mode: ThemeMode, control?: Element) {
  writeThemePrefs({ mode: mode === siteTheme().default_mode ? undefined : mode });
  // Following the device can land on the look already shown: nothing to open then.
  if (currentTheme().theme.endsWith("light") === isLightTheme()) applyTheme();
  else revealChange(applyTheme, control);
}

/** The header's button and `T`: light, dark and system in turn (`modeAfter`). Returns the mode it went to. */
export function cycleMode(control?: Element): ThemeMode {
  const next = nextReaderMode();
  setReaderMode(next, control);
  return next;
}

/** The site's accent-words default, for the reader's own Motion switch. */
export function siteAccentWords(): boolean {
  return siteTheme().accent_words;
}

/** This reader's accent pick; empty while they follow the default. */
export function readerAccent(): string {
  return readThemePrefs().accent ?? "";
}

/** Header picker: this reader's accent; empty follows the default again. */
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

/**
 * Settings → Appearance: keep the look being previewed as this browser's own. What the saved default already gives is not
 * kept, so it goes on following the default.
 */
export function keepLook({ family, light, accent }: ReaderLook) {
  const site = siteTheme();
  const fallback = defaultLook(site, light);
  const isDefault = family === fallback.family;
  writeThemePrefs({ family: isDefault ? undefined : family, ...accentPrefs(isDefault && accent === fallback.accent ? "" : accent) });
  if (light === isLightTheme()) return applyTheme();
  const givenByDefault = light === isLightMode(site.default_mode, systemPrefersLight());
  setReaderMode(givenByDefault ? site.default_mode : light ? "light" : "dark");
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
window.__siteTheme=${scriptSafeJson(published(site))};
var __sr=${scriptSafeJson(readerDefaults)};
window.__siteReading=__sr;
// Swapping light and dark recolours the whole page in one step: otherwise every control fades at its own speed and the page
// is a patchwork of both. Measuring the page settles the new colours while \`data-recolour\` holds the fades off. Lifting it restyles
// every element once more, so while a circle opens (\`data-reveal\`) that is left to lib/motion.ts, for when the circle is done.
function __setTheme(t){
  var r=document.documentElement,l=/light$/.test(t),scheme=l?'light':'dark',swaps=r.dataset.scheme&&r.dataset.scheme!==scheme&&document.body;
  if(swaps)r.dataset.recolour='';
  r.setAttribute('data-theme',t);r.dataset.scheme=scheme;__browserBar(l);
  if(swaps){void document.body.offsetHeight;if(r.dataset.reveal===undefined)delete r.dataset.recolour;}
}
// The browser bar before the stylesheet can be read; components/BrowserColor swaps in the page's real colour.
function __browserBar(l){var h=document.head;if(!h)return;var m=document.getElementById('${BROWSER_COLOR_META_ID}');if(!m){m=document.createElement('meta');m.id='${BROWSER_COLOR_META_ID}';m.name='theme-color';h.appendChild(m);}m.content=l?'${FALLBACK_BROWSER_COLOR.light}':'${FALLBACK_BROWSER_COLOR.dark}';var i=document.getElementById('${BROWSER_COLOR_META_ID}-ios');if(!i){i=document.createElement('meta');i.id='${BROWSER_COLOR_META_ID}-ios';i.name='apple-mobile-web-app-status-bar-style';h.appendChild(i);}i.content=l?'default':'black-translucent';}
var __presets=${JSON.stringify(ACCENT_PRESETS)};
function __applyRouteTheme(){
  // Mirrors resolveTheme and applyAccent. Keep them in lockstep.
  var d=document.documentElement,s=window.__siteTheme,p={};
  try{p=JSON.parse(localStorage.getItem('${THEME_PREFS_KEY}')||'{}')||{};}catch(e){}
  var known=function(k){return Object.prototype.hasOwnProperty.call(__fam,k);};
  var mode=${JSON.stringify(THEME_MODES)}.indexOf(p.mode)>=0?p.mode:s.default_mode;
  d.dataset.themeMode=mode;
  var light=mode==='light'||(mode!=='dark'&&matchMedia('(prefers-color-scheme: light)').matches);
  var own=light?s.light_theme:s.dark_theme;
  var offered=s.reader_families.filter(known);
  var pick=known(p.family)&&(!offered.length||offered.indexOf(p.family)>=0)?p.family:own;
  var f=known(pick)?__fam[pick]:__fam.genuine;
  var dflt=!p.accent&&pick===own&&(light?s.light_accent:s.dark_accent)||'';
  var acc=p.accent||dflt,tones=dflt?s.tones:p.tones;
  d.style.removeProperty('--acc-custom-dark');d.style.removeProperty('--acc-custom-light');
  if(dflt)d.setAttribute('data-accent-default','');else d.removeAttribute('data-accent-default');
  if(__presets.indexOf(acc)>=0)d.setAttribute('data-accent',acc);
  else if(/^#[0-9a-f]{6}$/i.test(acc)&&tones&&tones.length===2){d.setAttribute('data-accent','custom');d.style.setProperty('--acc-custom-dark',tones[0]);d.style.setProperty('--acc-custom-light',tones[1]);}
  else d.removeAttribute('data-accent');
  __setTheme(light?(f.l||f.d):(f.d||f.l));
}
window.__setTheme=__setTheme;window.__applyRouteTheme=__applyRouteTheme;
try{__applyRouteTheme();}catch(e){}
// The device switching light or dark, or a pick made in another tab, shows live.
function __follow(){try{if(!document.documentElement.dataset.zenPage)__applyRouteTheme();}catch(e){}}
try{matchMedia('(prefers-color-scheme: light)').addEventListener('change',__follow);window.addEventListener('storage',function(e){if(e.key==='${THEME_PREFS_KEY}'||e.key===null)__follow();});}catch(e){}
// Motion: the reader's own switches, else the owner's accent-words default (mirrors applyMotion).
try{var __sm=${scriptSafeJson(motionAttributes(reading))};for(var __a in __sm){if(Object.prototype.hasOwnProperty.call(__sm,__a))document.documentElement.dataset[__a]=__sm[__a];}var __mp=JSON.parse(localStorage.getItem('${MOTION_PREFS_KEY}')||'{}');var __aw=typeof __mp.accentWords==='boolean'?__mp.accentWords:window.__siteTheme.accent_words;if(!__aw)document.documentElement.dataset.accentWords='off';if(__mp.reduceMotion===true)document.documentElement.dataset.motion='reduce';}catch(e){}
// Comfort: page size, high contrast, slow motion and list density (mirrors applyComfort).
try{var __cp=JSON.parse(localStorage.getItem('${COMFORT_PREFS_KEY}')||'{}');if(__cp.zoom==='110'||__cp.zoom==='125')document.documentElement.dataset.zoom=__cp.zoom;if(__cp.highContrast===true)document.documentElement.dataset.contrast='high';if(__cp.slowMotion===true)document.documentElement.dataset.slowMotion='x5';if(__cp.density==='compact')document.documentElement.dataset.density='compact';if(__cp.adminDensity==='compact')document.documentElement.dataset.adminDensity='compact';}catch(e){}
// Comfort's "Readable font" switch became the font choice Clear: a browser that had it on moves over once.
try{var __of=JSON.parse(localStorage.getItem('${COMFORT_PREFS_KEY}')||'{}');if(__of.readableFont===true){var __nf=JSON.parse(localStorage.getItem('readingPrefs')||'{}');__nf.fontFamily='clear';localStorage.setItem('readingPrefs',JSON.stringify(__nf));delete __of.readableFont;localStorage.setItem('${COMFORT_PREFS_KEY}',JSON.stringify(__of));}}catch(e){}
// The reader's font, reading width and focus before first paint, so no page flashes another font and articles no wider column.
try{var __rp=JSON.parse(localStorage.getItem('readingPrefs')||'{}');var __rd=document.documentElement;__rd.dataset.proseWidth=__rp.proseWidth||'standard';__rd.dataset.fontScale=__rp.fontScale||__sr.fontScale;__rd.dataset.fontFamily=__rp.fontFamily||'sans';__rd.dataset.letterSpacing=__rp.letterSpacing||'normal';__rd.dataset.wordSpacing=__rp.wordSpacing||'normal';__rd.dataset.lineSpacing=__rp.lineSpacing||__sr.lineSpacing;__rd.dataset.paragraphSpacing=__rp.paragraphSpacing||'normal';__rd.dataset.notes=__rp.notes||__sr.notes;__rd.dataset.codeLines=__rp.codeLines||__sr.codeLines;__rd.dataset.codeTheme=__rp.codeTheme||'site';if(__rp.ligatures===false)__rd.classList.add('nolig');if(__rp.focusMode)__rd.classList.add('focus-mode');if(__rp.focusParagraph!==false)__rd.classList.add('focus-para');if(__rp.hideImages)__rd.classList.add('hide-images');if(__rp.ambient)__rd.classList.add('ambient');}catch(e){}
// Owner-chosen fonts and page widths, before first paint. Inline styles on html win
// over the stylesheet's defaults for the same custom properties.
try{
  var __fd=document.documentElement.style;
  __fd.setProperty('--site-sans',${scriptSafeJson(sansStack)});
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
