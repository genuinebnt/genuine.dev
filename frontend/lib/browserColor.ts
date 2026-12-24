/** The browser's own chrome (address bar, PWA status bar) takes its colour from the page. */

export const BROWSER_COLOR_META_ID = "browser-color";

/** What the boot script paints before the stylesheet is readable; the real colour replaces it on hydration. */
export const FALLBACK_BROWSER_COLOR = { dark: "#0d0f12", light: "#f6f7f9" } as const;

/**
 * The colour the browser bar takes: the page's own background everywhere, the topic's
 * accent only on that topic's own page (where `<html data-topic>` is set).
 */
export function browserColor(input: { page: string; accent: string; onTopicPage: boolean }): string {
  return input.onTopicPage ? input.accent : input.page;
}

/**
 * iOS standalone apps only offer these two bar styles: translucent (white text over the page)
 * suits a dark page, `default` (dark text) a light one.
 */
export function statusBarStyle(scheme: "light" | "dark"): "black-translucent" | "default" {
  return scheme === "light" ? "default" : "black-translucent";
}

function metaTag(name: string, id: string): HTMLMetaElement {
  const existing = document.getElementById(id);
  if (existing instanceof HTMLMetaElement) return existing;
  const meta = document.createElement("meta");
  meta.id = id;
  meta.name = name;
  document.head.appendChild(meta);
  return meta;
}

/**
 * Writes the browser bar colour and the iOS status bar style for what the page shows right now. `probe` has the page's colour as its
 * background and the accent as its text, so both are read resolved. It is part of the page: one put in for the reading and taken out
 * again would have the browser style a long article twice.
 */
export function syncBrowserColor(probe: Element): void {
  const root = document.documentElement;
  const { backgroundColor: page, color: accent } = getComputedStyle(probe);
  const scheme = getComputedStyle(root).colorScheme === "light" ? "light" : "dark";
  metaTag("theme-color", BROWSER_COLOR_META_ID).content = browserColor({
    page,
    accent,
    onTopicPage: root.hasAttribute("data-topic"),
  });
  metaTag("apple-mobile-web-app-status-bar-style", `${BROWSER_COLOR_META_ID}-ios`).content = statusBarStyle(scheme);
}

/** The attributes whose change can move the page colour: theme variant, accent pick, topic page, contrast. */
export const BROWSER_COLOR_ATTRIBUTES = ["data-theme", "data-accent", "data-topic", "data-contrast"];
