import { authed } from "./admin/client";
import type { TimeSettings } from "./dates";

export { DEFAULT_TIME_SETTINGS, type Clock, type DateStyle, type TimeSettings, type WeekStart } from "./dates";

/** Admin save. The public read lives in `lib/siteTheme.ts` with the other server-read settings. */
export async function saveTimeSettings(settings: TimeSettings): Promise<void> {
  await authed("/api/admin/time-settings", { method: "PUT", body: JSON.stringify(settings) });
}

/** Every zone the browser knows, for the picker; a short list where `Intl.supportedValuesOf` is missing. */
export function knownTimeZones(): string[] {
  const supported = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf;
  const zones = supported ? supported("timeZone") : ["Europe/London", "Europe/Berlin", "America/New_York", "America/Los_Angeles", "Asia/Kolkata", "Asia/Tokyo", "Australia/Sydney"];
  return zones.includes("UTC") ? zones : ["UTC", ...zones];
}
