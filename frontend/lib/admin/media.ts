import { authed } from "./client";

/** An asset in the media library. `url` is the public path it's served at. */
export interface MediaAsset {
  url: string;
  original_name: string;
  mime: string;
  byte_size: number;
  created_at: string;
  /** Nothing refers to it, so it is safe to delete. */
  unused: boolean;
  /** Made by the image generator (N15); its prompt is stored with the upload. */
  generated: boolean;
}

export const listMedia = async (): Promise<MediaAsset[]> =>
  (await authed("/api/admin/media")).json();

export async function deleteMedia(url: string): Promise<void> {
  await authed(`/api/admin/media?url=${encodeURIComponent(url)}`, { method: "DELETE" });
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
