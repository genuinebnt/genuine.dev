export const THEME_PRESETS = ["dark", "light", "midnight", "sepia", "matrix"] as const;
export type ThemeKey = (typeof THEME_PRESETS)[number];

export type PageOverrideKey = "home" | "writing" | "projects" | "about" | "posts";

export interface PageOverride {
  theme?: ThemeKey | null;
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

export const STORAGE = {
  // Permanent site default — set by admin theme settings (localStorage).
  theme: "theme",
  accent: "accent",
  pageOverrides: "pageThemeOverrides",
  // Per-session visitor override — set by the navbar theme picker
  // (sessionStorage; survives reloads within the tab, gone on a new session).
  sessionTheme: "themeSession",
  sessionAccent: "accentSession",
} as const;

const THEME_LABELS: Record<ThemeKey, string> = {
  dark: "Dark",
  light: "Light",
  midnight: "Midnight",
  sepia: "Sepia",
  matrix: "Matrix",
};

export function themeLabel(key: ThemeKey): string {
  return THEME_LABELS[key];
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

function readStoredOverrides(): Partial<Record<PageOverrideKey, PageOverride | null>> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(STORAGE.pageOverrides);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<Record<PageOverrideKey, PageOverride | null>>;
  } catch {
    return {};
  }
}

/** Merged view for the admin UI — stored values win; unset keys fall back to code defaults. */
export function readPageOverrides(): Partial<Record<PageOverrideKey, PageOverride>> {
  const stored = readStoredOverrides();
  const out: Partial<Record<PageOverrideKey, PageOverride>> = {};
  for (const def of PAGE_OVERRIDE_DEFS) {
    if (def.key in stored) {
      const val = stored[def.key];
      if (val) out[def.key] = val;
    } else if (def.defaultOverride) {
      out[def.key] = def.defaultOverride;
    }
  }
  return out;
}

export function writePageOverrides(overrides: Partial<Record<PageOverrideKey, PageOverride | null>>) {
  localStorage.setItem(STORAGE.pageOverrides, JSON.stringify(overrides));
}

export function effectiveOverride(key: PageOverrideKey): PageOverride | undefined {
  const stored = readStoredOverrides();
  if (key in stored) {
    const val = stored[key];
    return val ?? undefined;
  }
  return PAGE_OVERRIDE_DEFS.find((d) => d.key === key)?.defaultOverride;
}

export function resolveThemeForPath(pathname: string): {
  theme: ThemeKey;
  accent: string | null;
  perTopic: boolean;
} {
  // Base = session override (navbar picker) → permanent default (admin) → system.
  const siteTheme = (typeof window !== "undefined"
    ? sessionStorage.getItem(STORAGE.sessionTheme) ?? localStorage.getItem(STORAGE.theme)
    : null) as ThemeKey | null;
  const siteAccent =
    typeof window !== "undefined"
      ? sessionStorage.getItem(STORAGE.sessionAccent) ?? localStorage.getItem(STORAGE.accent)
      : null;
  const fallbackTheme: ThemeKey =
    siteTheme && isThemeKey(siteTheme)
      ? siteTheme
      : typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: light)").matches
        ? "light"
        : "dark";

  const pageKey = matchPageKey(pathname);
  if (!pageKey) {
    return { theme: fallbackTheme, accent: siteAccent, perTopic: false };
  }

  const override = effectiveOverride(pageKey);
  const theme = override?.theme ?? fallbackTheme;
  const perTopic = override?.accent === "per-topic";
  const accent = perTopic ? null : (override?.accent ?? siteAccent);

  return { theme, accent, perTopic };
}

declare global {
  interface Window {
    __a?: (hex: string, alpha: number) => string;
    __setTheme?: (theme: string) => void;
    __setAccent?: (hex: string) => void;
    __resetAccent?: () => void;
    __applyRouteTheme?: (pathname?: string) => void;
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
export function previewTheme(theme: ThemeKey) {
  document.documentElement.setAttribute("data-theme", theme);
}

/** Live preview only — does not touch localStorage (admin theme settings). */
export function previewAccent(hex: string) {
  const root = document.documentElement;
  root.style.setProperty("--acc", hex);
  root.style.setProperty("--acc-bg", accentAlpha(hex, 0.08));
  root.style.setProperty("--acc-border", accentAlpha(hex, 0.25));
}

/** Persist site theme + accent to localStorage and the DOM (public chrome).
 * Admin save is authoritative: it clears any per-session navbar override so the
 * new permanent default takes effect immediately. */
export function persistSiteTheme(theme: ThemeKey, accent: string) {
  localStorage.setItem(STORAGE.theme, theme);
  localStorage.setItem(STORAGE.accent, accent);
  sessionStorage.removeItem(STORAGE.sessionTheme);
  sessionStorage.removeItem(STORAGE.sessionAccent);
  window.__setTheme?.(theme);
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
  theme: ThemeKey;
  accent: string;
  pageOverrides: Partial<Record<PageOverrideKey, PageOverride | null>>;
};

export function exportThemeBundle(): ThemeBundle {
  return {
    version: 1,
    theme: (localStorage.getItem(STORAGE.theme) as ThemeKey) || "dark",
    accent: localStorage.getItem(STORAGE.accent) ?? "#00d4a4",
    pageOverrides: readStoredOverrides(),
  };
}

export function importThemeBundle(bundle: ThemeBundle) {
  if (!isThemeKey(bundle.theme)) throw new Error("Invalid theme in bundle");
  persistSiteTheme(bundle.theme, bundle.accent);
  writePageOverrides(bundle.pageOverrides ?? {});
}

/** Inline boot script — keeps theme/accent/page overrides in sync before first paint. */
export function themeBootScript(): string {
  return `(function(){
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
  try{
    var raw=localStorage.getItem('pageThemeOverrides');
    if(!raw){
      return {projects:{accent:'#7c8cff'},posts:{accent:'per-topic'}};
    }
    var stored=JSON.parse(raw);
    var defs={projects:{accent:'#7c8cff'},posts:{accent:'per-topic'}};
    var out={};
    for(var k in defs){if(defs.hasOwnProperty(k))out[k]=defs[k];}
    for(var k2 in stored){
      if(!stored.hasOwnProperty(k2))continue;
      if(stored[k2]===null){delete out[k2];}else{out[k2]=stored[k2];}
    }
    return out;
  }catch(e){return {projects:{accent:'#7c8cff'},posts:{accent:'per-topic'}};}
}
function __applyRouteTheme(path){
  if(path.indexOf('/admin')===0)return;
  var siteTheme=sessionStorage.getItem('themeSession')||localStorage.getItem('theme')||(matchMedia('(prefers-color-scheme: light)').matches?'light':'dark');
  var siteAccent=sessionStorage.getItem('accentSession')||localStorage.getItem('accent');
  var key=__matchPageKey(path);
  var ov=key?__readOverrides()[key]:null;
  var theme=(ov&&ov.theme)?ov.theme:siteTheme;
  document.documentElement.setAttribute('data-theme',theme);
  document.documentElement.removeAttribute('data-topic');
  if(ov&&ov.accent==='per-topic'){
    __resetAccent();
  }else if(ov&&ov.accent){
    __setAccent(ov.accent);
  }else if(siteAccent){
    __setAccent(siteAccent);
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
