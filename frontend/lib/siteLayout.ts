/**
 * Page widths every visitor gets (Settings → Appearance → Layout). Mirrors
 * `backend/src/domain/site_layout.rs`; the boot script turns them into the CSS custom
 * properties below before first paint.
 */

export type PostRails = "both" | "contents-only" | "right" | "none";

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

/** One block of a frame preview: where it starts and how wide it is, in pixels of the window it is drawn for. */
export type PreviewBlock = { role: "rail" | "text" | "centre"; left: number; width: number };

const clamp = (min: number, value: number, max: number) => Math.max(min, Math.min(value, max));
const FRAME_GUTTER = 40;
const READ_GAP = 44;
const PANELS_GAP = 20;

/**
 * The three page frames (Settings → Layout preview, board 17) as the CSS lays them out for a window `width` wide:
 * Read (an article), Panels (Writing, Wiki, Discover, Graph) and Plain (Home). The rail formulas mirror `--panel-l`,
 * `--panel-r` and `--read-rail-l` in `_tokens.scss`.
 */
export function framePreview(layout: SiteLayout, width = 1512): { read: PreviewBlock[]; panels: PreviewBlock[]; plain: PreviewBlock[] } {
  const readLeft = clamp(244, width * 0.17, layout.left_rail);
  const panelLeft = clamp(244, width * 0.22, layout.left_rail);
  const panelRight = clamp(270, width * 0.2, layout.right_rail);
  const pageWidth = Math.min(width, layout.index_pages ?? width);

  const showLeft = layout.post_rails === "both" || layout.post_rails === "contents-only";
  const showRight = layout.post_rails === "both" || layout.post_rails === "right";
  const readRails = (showLeft ? readLeft + READ_GAP : 0) + (showRight ? panelRight + READ_GAP : 0);
  const readFrame = Math.min(width, readRails + layout.reading_column + 2 * FRAME_GUTTER);
  const readText = Math.min(layout.reading_column, readFrame - readRails - 2 * FRAME_GUTTER);
  const read: PreviewBlock[] = [];
  let at = (width - readFrame) / 2 + FRAME_GUTTER;
  if (showLeft) read.push({ role: "rail", left: at, width: readLeft }), (at += readLeft + READ_GAP);
  read.push({ role: "text", left: at, width: readText });
  at += readText + READ_GAP;
  if (showRight) read.push({ role: "rail", left: at, width: panelRight });

  const panelsStart = (width - pageWidth) / 2 + FRAME_GUTTER;
  const panelsCentre = pageWidth - 2 * FRAME_GUTTER - panelLeft - panelRight - 2 * PANELS_GAP;
  const panels: PreviewBlock[] = [
    { role: "rail", left: panelsStart, width: panelLeft },
    { role: "centre", left: panelsStart + panelLeft + PANELS_GAP, width: panelsCentre },
    { role: "rail", left: panelsStart + panelLeft + PANELS_GAP + panelsCentre + PANELS_GAP, width: panelRight },
  ];
  const plain: PreviewBlock[] = [{ role: "centre", left: (width - pageWidth) / 2 + FRAME_GUTTER, width: pageWidth - 2 * FRAME_GUTTER }];
  return { read, panels, plain };
}
