import { saveSiteTheme } from "./siteTheme";

export const THEME_PRESETS = [
  "dark", "light", "midnight", "sepia", "matrix", "nord", "gruvbox", "dracula", "rose",
  "nord-light", "gruvbox-light", "dracula-light", "rose-light",
] as const;
export type ThemeKey = (typeof THEME_PRESETS)[number];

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
  { key: "writing", page: "Articles", url: "genuine.dev/blog" },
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
    url: "genuine.dev/blog/*",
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

export interface SiteTheme {
  theme: ThemeValue;
  accent: string;
  page_overrides: Partial<Record<PageOverrideKey, PageOverride>>;
}

export const SITE_THEME_FALLBACK: SiteTheme = {
  theme: "auto",
  accent: "#00d4a4",
  page_overrides: {},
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
} as const;

/** Site default published by the boot script, so client code reads what SSR rendered. */
function siteTheme(): SiteTheme {
  if (typeof window === "undefined") return SITE_THEME_FALLBACK;
  return window.__siteTheme ?? SITE_THEME_FALLBACK;
}

const THEME_LABELS: Record<ThemeKey, string> = {
  dark: "Dark",
  light: "Light",
  midnight: "Midnight",
  sepia: "Sepia",
  matrix: "Matrix",
  nord: "Nord",
  gruvbox: "Gruvbox",
  dracula: "Dracula",
  rose: "Rosé Pine",
  "nord-light": "Nord Light",
  "gruvbox-light": "Gruvbox Light",
  "dracula-light": "Dracula (Alucard)",
  "rose-light": "Rosé Pine Dawn",
};

export function themeLabel(key: string): string {
  return THEME_LABELS[key as ThemeKey] ?? key;
}

export function isThemeKey(value: string): value is ThemeKey {
  return (THEME_PRESETS as readonly string[]).includes(value);
}

export function matchPageKey(pathname: string): PageOverrideKey | null {
  if (pathname === "/") return "home";
  if (pathname === "/blog") return "writing";
  if (pathname.startsWith("/blog/")) return "posts";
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
  });
}

export interface ThemeInputs {
  site: SiteTheme;
  override: PageOverride | undefined;
  sessionTheme: string | null;
  sessionAccent: string | null;
  systemPrefersLight: boolean;
}

/**
 * The theming precedence, as a pure function so it can be tested and reviewed in one
 * place: a visitor's explicit navbar choice for this session wins over the owner's
 * per-page override, which wins over the site default, which resolves `auto` against the
 * system preference. The inline boot script (`__applyRouteTheme`) MUST mirror this — the
 * two run at different times (pre-paint vs. hydration) and a mismatch flashes the theme.
 */
export function resolveTheme(input: ThemeInputs): {
  theme: ThemeValue;
  accent: string | null;
  perTopic: boolean;
} {
  const base: ThemeValue = input.systemPrefersLight
    ? input.site.theme === "auto"
      ? "light"
      : input.site.theme
    : input.site.theme === "auto"
      ? "dark"
      : input.site.theme;

  const theme: ThemeValue =
    input.sessionTheme && isThemeKey(input.sessionTheme)
      ? input.sessionTheme
      : (input.override?.theme ?? base);

  // A session accent is always a real colour (the navbar sets a hex), so it never means
  // per-topic; only an unshadowed page-override accent of "per-topic" does.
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
  }
}

export function applyThemeForPath(pathname: string) {
  if (typeof window === "undefined") return;
  if (pathname.startsWith("/admin")) return;

  const { theme, accent, perTopic } = resolveThemeForPath(pathname);
  window.__setTheme?.(theme);

  if (perTopic) {
    window.__resetAccent?.();
  } else if (accent) {
    window.__setAccent?.(accent);
  } else {
    window.__resetAccent?.();
  }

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
  if (normalized) {
    document.documentElement.setAttribute("data-topic", normalized);
  } else {
    document.documentElement.removeAttribute("data-topic");
  }
}

export function clearPostTopic() {
  document.documentElement.removeAttribute("data-topic");
}

function accentAlpha(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

/** Live preview only — does not touch localStorage (admin theme settings). */
export function previewTheme(theme: string) {
  document.documentElement.setAttribute("data-theme", theme);
}

/** Live preview only — does not touch localStorage (admin theme settings). */
export function previewAccent(hex: string) {
  const root = document.documentElement;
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
): Promise<void> {
  const next: SiteTheme = { theme, accent, page_overrides: pageOverrides };
  await saveSiteTheme(next);

  window.__siteTheme = next;
  sessionStorage.removeItem(STORAGE.sessionTheme);
  sessionStorage.removeItem(STORAGE.sessionAccent);
  window.__setTheme?.(resolveAuto(theme));
  window.__setAccent?.(accent);
}

/** Navbar theme picker — override the theme for this session only (sessionStorage).
 * Applied to the DOM but never written to localStorage, so it resets on a new session. */
export function setSessionTheme(theme: ThemeKey) {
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
  accent: string;
  pageOverrides: Partial<Record<PageOverrideKey, PageOverride>>;
};

export function exportThemeBundle(): ThemeBundle {
  const site = siteTheme();
  return {
    version: 1,
    theme: site.theme,
    accent: site.accent,
    pageOverrides: site.page_overrides,
  };
}

export async function importThemeBundle(bundle: ThemeBundle): Promise<void> {
  if (bundle.theme !== "auto" && !isThemeKey(bundle.theme)) {
    throw new Error("Invalid theme in bundle");
  }
  await persistSiteTheme(bundle.theme, bundle.accent, bundle.pageOverrides ?? {});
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
export function themeBootScript(site: SiteTheme): string {
  const defaults = Object.fromEntries(
    PAGE_OVERRIDE_DEFS.filter((d) => d.defaultOverride).map((d) => [d.key, d.defaultOverride]),
  );
  return `(function(){
var __site=${scriptSafeJson(site)};
var __defs=${scriptSafeJson(defaults)};
window.__siteTheme=__site;
function __a(h,a){var n=parseInt(h.slice(1),16);return 'rgba('+((n>>16)&255)+','+((n>>8)&255)+','+(n&255)+','+a+')'}
function __setTheme(t){document.documentElement.setAttribute('data-theme',t);}
function __setAccent(h){var d=document.documentElement;d.style.setProperty('--acc',h);d.style.setProperty('--acc-bg',__a(h,0.08));d.style.setProperty('--acc-border',__a(h,0.25));}
function __resetAccent(){var d=document.documentElement;d.style.removeProperty('--acc');d.style.removeProperty('--acc-bg');d.style.removeProperty('--acc-border');}
function __matchPageKey(p){
  if(p==='/'||p==='')return 'home';
  if(p==='/blog')return 'writing';
  if(p.indexOf('/blog/')===0)return 'posts';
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
function __applyRouteTheme(path){
  if(path.indexOf('/admin')===0)return;
  // Precedence mirrors resolveThemeForPath: session override > page override > site
  // default > system. Keep the two in lockstep or the theme flips after hydration.
  var base=__site.theme==='auto'?(matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'):__site.theme;
  var sessionTheme=sessionStorage.getItem('themeSession');
  var sessionAccent=sessionStorage.getItem('accentSession');
  var key=__matchPageKey(path);
  var ov=key?__readOverrides()[key]:null;
  document.documentElement.setAttribute('data-theme', sessionTheme || (ov&&ov.theme) || base);
  document.documentElement.removeAttribute('data-topic');
  if(sessionAccent){
    __setAccent(sessionAccent);
  }else if(ov&&ov.accent==='per-topic'){
    __resetAccent();
  }else if(ov&&ov.accent){
    __setAccent(ov.accent);
  }else if(__site.accent){
    __setAccent(__site.accent);
  }else{
    __resetAccent();
  }
}
window.__a=__a;window.__setTheme=__setTheme;window.__setAccent=__setAccent;window.__resetAccent=__resetAccent;window.__applyRouteTheme=__applyRouteTheme;
try{__applyRouteTheme(location.pathname);}catch(e){}
// Reading width/focus before first paint, so articles don't flash a wider column.
try{var __rp=JSON.parse(localStorage.getItem('readingPrefs')||'{}');document.documentElement.dataset.proseWidth=__rp.proseWidth||'default';if(__rp.focusMode)document.documentElement.classList.add('focus-mode');}catch(e){}
})();`;
}
