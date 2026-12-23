/** The part of a reader's day, as a scene's sky shows it. */
export type TimeOfDay = "morning" | "day" | "evening" | "dusk" | "night" | "small hours" | "dawn";

/**
 * What a scene's sky shows at `hour` (0 to 23) by the reader's own clock. The light theme is always daytime and the dark one always
 * night, whatever the hour: the clock only says which part of it.
 */
export function timeOfDay(hour: number, light: boolean): TimeOfDay {
  if (light) return hour < 9 ? "morning" : hour < 16 ? "day" : "evening";
  if (hour < 5) return "small hours";
  if (hour < 8) return "dawn";
  return hour >= 16 && hour < 19 ? "dusk" : "night";
}

/** Milliseconds until the clock shows the next full hour, when the sky may change. */
export const untilNextHour = (now: Date) => 3_600_000 - (now.getMinutes() * 60 + now.getSeconds()) * 1000 - now.getMilliseconds();
