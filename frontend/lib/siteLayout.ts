/**
 * Page widths every visitor gets (Settings → Appearance → Layout). Mirrors
 * `backend/src/domain/site_layout.rs`; the boot script turns them into the CSS custom
 * properties below before first paint.
 */

export type PostRails = "both" | "contents-only" | "none";

export interface SiteLayout {
  reading_column: number;
  /** `null` lets index pages run the full width of the window. */
  index_pages: number | null;
  left_rail: number;
  right_rail: number;
  post_rails: PostRails;
}

/** The widths the boards are drawn at. */
export const DEFAULT_SITE_LAYOUT: SiteLayout = {
  reading_column: 720,
  index_pages: null,
  left_rail: 360,
  right_rail: 320,
  post_rails: "both",
};

/** Allowed range for each width, in CSS pixels; must match the backend's. */
export const WIDTH_RANGES = {
  reading_column: { min: 560, max: 960 },
  index_pages: { min: 960, max: 1600 },
  left_rail: { min: 240, max: 440 },
  right_rail: { min: 240, max: 400 },
} as const;

/** The custom properties a layout sets on `html`. */
export function layoutProperties(layout: SiteLayout): Record<string, string> {
  return {
    "--read-w": `${layout.reading_column}px`,
    "--page-w-index": layout.index_pages === null ? "none" : `${layout.index_pages}px`,
    "--rail-lw": `${layout.left_rail}px`,
    "--rail-rw": `${layout.right_rail}px`,
  };
}

/** Applies a layout to the live page, for the settings preview and after a save. */
export function applyLayout(layout: SiteLayout) {
  const root = document.documentElement;
  for (const [name, value] of Object.entries(layoutProperties(layout))) root.style.setProperty(name, value);
  root.dataset.postRails = layout.post_rails;
}
