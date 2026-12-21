"use client";

import { setTimeSettings, type TimeSettings } from "../lib/dates";

/**
 * Hands the server-read time settings to the browser's copy of `lib/dates.ts` before anything renders a date, so server
 * and browser write the same text. Sets during render on purpose: an effect would run after the first dates were drawn.
 */
export default function TimeSettingsBoot({ settings }: { settings: TimeSettings }) {
  setTimeSettings(settings);
  return null;
}
