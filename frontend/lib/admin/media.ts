import { plural } from "../plural";
import { authed, trashEntry } from "./client";

/** An asset in the media library. `url` is the public path it's served at. */
export interface MediaAsset {
  url: string;
  original_name: string;
  mime: string;
  byte_size: number;
  created_at: string;
  /** Nothing refers to it, not even an older version or the Trash, so it is safe to delete. */
  unused: boolean;
  /** How many places show it as the site stands; 0 with `unused` false means only older versions or the Trash hold it. */
  places: number;
  /** Made by the image generator (N15); its prompt is stored with the upload. */
  generated: boolean;
}

export const listMedia = async (): Promise<MediaAsset[]> =>
  (await authed("/api/admin/media")).json();

/** Moves an image to the Trash; the Trash entry it became. */
export const deleteMedia = async (url: string) =>
  trashEntry(await authed(`/api/admin/media?url=${encodeURIComponent(url)}`, { method: "DELETE" }));

/** One place that shows an image. */
export type ImageUse = {
  title: string;
  /** "block 6, with alt text", "cover image", "only in older versions". */
  at: string;
  /** The document to open; `null` for the Trash and the site's settings. */
  slug: string | null;
};

export const listImageUses = async (url: string): Promise<ImageUse[]> =>
  (await authed(`/api/admin/media/uses?url=${encodeURIComponent(url)}`)).json();

export type ImageFilter = "all" | "used" | "unused";
export type ImageSort = "newest" | "largest" | "name";
export const IMAGE_SORTS: Record<ImageSort, string> = { newest: "Newest", largest: "Largest", name: "Name" };

/** "3 places", "not used", or who else still holds it. */
export function placesInWords(asset: Pick<MediaAsset, "unused" | "places">): string {
  if (asset.unused) return "not used";
  if (asset.places === 0) return "older versions only";
  return plural(asset.places, "place");
}

/** The images the page shows for what is typed and picked. */
export function findImages(assets: MediaAsset[], query: string, filter: ImageFilter, sort: ImageSort): MediaAsset[] {
  const wanted = query.trim().toLowerCase();
  const found = assets.filter((asset) => asset.original_name.toLowerCase().includes(wanted) && (filter === "all" || asset.unused === (filter === "unused")));
  const order: Record<ImageSort, (a: MediaAsset, b: MediaAsset) => number> = {
    newest: (a, b) => b.created_at.localeCompare(a.created_at),
    largest: (a, b) => b.byte_size - a.byte_size,
    name: (a, b) => a.original_name.localeCompare(b.original_name, "en", { numeric: true }),
  };
  return found.sort(order[sort]);
}

export const totalBytes = (assets: MediaAsset[]) => assets.reduce((sum, asset) => sum + asset.byte_size, 0);

/** "1600 × 900", from the address: an upload carries its size in its name. `null` for older uploads and drawings. */
export function imageDimensions(url: string): string | null {
  const [, width, height] = /-(\d+)x(\d+)\.\w+$/.exec(url) ?? [];
  return width ? `${width} × ${height}` : null;
}

/** The smallest copy that still looks sharp in a grid: photos wider than it have one, everything else is shown as it is. */
const THUMB_WIDTH = 480;
export function thumbnail(url: string): string {
  const [, stem, width, extension] = /^(.*-(\d+)x\d+)\.(\w+)$/.exec(url) ?? [];
  return stem && Number(width) > THUMB_WIDTH && ["png", "jpg", "webp"].includes(extension) ? `${stem}-${THUMB_WIDTH}w.webp` : url;
}

/** Human-readable size, e.g. "1.4 MB". */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(value < 10 ? 1 : 0)} ${units[unit]}`;
}

/** Mirrors the server's upload cap (`MAX_UPLOAD_BYTES`), so an oversized file is refused before it is sent. */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** The image types the server accepts; it still sniffs the bytes itself. */
export const IMAGE_ACCEPT = "image/png,image/jpeg,image/gif,image/webp,image/svg+xml";

/** Shown under every upload control so the limits are known before choosing a file. */
export const IMAGE_LIMITS_HINT = "PNG, JPG, GIF, WebP or SVG · up to 5 MB";

/** Why `file` can't be uploaded as an image, or null when it can. Also guards drag-and-drop, which ignores `accept`. */
export function imageFileProblem(file: File): string | null {
  if (!IMAGE_ACCEPT.split(",").includes(file.type)) return `${file.name} isn't a PNG, JPG, GIF, WebP or SVG image.`;
  if (file.size > MAX_IMAGE_BYTES) return `${file.name} is ${formatBytes(file.size)}; the limit is ${formatBytes(MAX_IMAGE_BYTES)}.`;
  return null;
}
