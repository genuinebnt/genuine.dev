import { authed } from "./admin/client";

/** How uploaded images are stored, and whether alt text is required. Mirrors `backend/src/domain/media_settings.rs`. */
export type Quality = "compact" | "balanced" | "sharp";
export type MaxWidth = "1600" | "2400" | "3200" | "original";

export type MediaSettings = {
  quality: Quality;
  max_width: MaxWidth;
  /** A JPEG is stored without its camera data, GPS position included. */
  strip_location: boolean;
  /** The editor's checks treat an image without alt text as an error. */
  alt_required: boolean;
};

export const DEFAULT_MEDIA_SETTINGS: MediaSettings = { quality: "balanced", max_width: "original", strip_location: false, alt_required: false };

export async function fetchMediaSettings(): Promise<MediaSettings> {
  return { ...DEFAULT_MEDIA_SETTINGS, ...((await (await authed("/api/admin/media-settings")).json()) as Partial<MediaSettings>) };
}

export async function saveMediaSettings(settings: MediaSettings): Promise<void> {
  await authed("/api/admin/media-settings", { method: "PUT", body: JSON.stringify(settings) });
}
