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
