import { twoDigits } from "../dates";

/**
 * Wall-clock times in named time zones, using the browser's own zone database
 * (`Intl`), so daylight-saving rules are never copied into this code.
 */

const ZONE_NAMES: Record<string, string> = {
  utc: "UTC", gmt: "UTC", z: "UTC", zulu: "UTC",
  est: "America/New_York", edt: "America/New_York", et: "America/New_York", eastern: "America/New_York",
  cst: "America/Chicago", cdt: "America/Chicago", ct: "America/Chicago", central: "America/Chicago",
  mst: "America/Denver", mdt: "America/Denver", mt: "America/Denver", mountain: "America/Denver",
  pst: "America/Los_Angeles", pdt: "America/Los_Angeles", pt: "America/Los_Angeles", pacific: "America/Los_Angeles",
  ist: "Asia/Kolkata", jst: "Asia/Tokyo", kst: "Asia/Seoul",
  cet: "Europe/Berlin", cest: "Europe/Berlin", eet: "Europe/Athens", bst: "Europe/London",
  aest: "Australia/Sydney", aedt: "Australia/Sydney", nzst: "Pacific/Auckland",
  london: "Europe/London", dublin: "Europe/Dublin", lisbon: "Europe/Lisbon", paris: "Europe/Paris", berlin: "Europe/Berlin",
  madrid: "Europe/Madrid", rome: "Europe/Rome", amsterdam: "Europe/Amsterdam", zurich: "Europe/Zurich", stockholm: "Europe/Stockholm",
  warsaw: "Europe/Warsaw", athens: "Europe/Athens", istanbul: "Europe/Istanbul", moscow: "Europe/Moscow", kyiv: "Europe/Kyiv",
  "new york": "America/New_York", nyc: "America/New_York", boston: "America/New_York", toronto: "America/Toronto",
  chicago: "America/Chicago", denver: "America/Denver", phoenix: "America/Phoenix",
  "los angeles": "America/Los_Angeles", la: "America/Los_Angeles", "san francisco": "America/Los_Angeles", sf: "America/Los_Angeles",
  seattle: "America/Los_Angeles", vancouver: "America/Vancouver", "mexico city": "America/Mexico_City",
  "sao paulo": "America/Sao_Paulo", "são paulo": "America/Sao_Paulo", "buenos aires": "America/Argentina/Buenos_Aires",
  cairo: "Africa/Cairo", lagos: "Africa/Lagos", nairobi: "Africa/Nairobi", johannesburg: "Africa/Johannesburg",
  dubai: "Asia/Dubai", tehran: "Asia/Tehran", karachi: "Asia/Karachi", delhi: "Asia/Kolkata", mumbai: "Asia/Kolkata",
  bangalore: "Asia/Kolkata", kolkata: "Asia/Kolkata", chennai: "Asia/Kolkata", kathmandu: "Asia/Kathmandu", dhaka: "Asia/Dhaka",
  bangkok: "Asia/Bangkok", jakarta: "Asia/Jakarta", singapore: "Asia/Singapore", "hong kong": "Asia/Hong_Kong",
  shanghai: "Asia/Shanghai", beijing: "Asia/Shanghai", taipei: "Asia/Taipei", seoul: "Asia/Seoul", tokyo: "Asia/Tokyo",
  sydney: "Australia/Sydney", melbourne: "Australia/Melbourne", perth: "Australia/Perth", auckland: "Pacific/Auckland",
  honolulu: "Pacific/Honolulu", anchorage: "America/Anchorage",
};

function isKnownZone(name: string): boolean {
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: name });
    return true;
  } catch {
    return false;
  }
}

/** The IANA name for what was typed ("tokyo", "pst", "Europe/Paris"), or `null`. */
export function resolveZone(text: string, localZone: string): string | null {
  const key = text.trim().toLowerCase().replace(/\s+/g, " ");
  if (key === "local" || key === "here" || key === "my time") return localZone;
  if (ZONE_NAMES[key]) return ZONE_NAMES[key];
  // Area/City, as the zone database spells it.
  if (/^[a-z_]+\/[a-z_/+-]+$/.test(key)) {
    const spelled = key.split("/").map((part) => part.split("_").map((w) => w[0].toUpperCase() + w.slice(1)).join("_")).join("/");
    return isKnownZone(spelled) ? spelled : null;
  }
  return null;
}

export type WallTime = { year: number; month: number; day: number; hour: number; minute: number };

function partsIn(instant: number, zone: string): WallTime {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric",
  }).formatToParts(instant);
  const get = (type: string) => Number(parts.find((p) => p.type === type)!.value);
  return { year: get("year"), month: get("month"), day: get("day"), hour: get("hour"), minute: get("minute") };
}

export function wallTimeIn(instant: number, zone: string): WallTime {
  return partsIn(instant, zone);
}

/** The instant (ms since epoch) at which `zone`'s clocks read `wall`. A time skipped by a clock change resolves to just after it. */
export function instantAt(wall: WallTime, zone: string): number {
  const asIfUtc = Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute);
  let guess = asIfUtc;
  // Two passes settle the offset even when the guess lands on the far side of a clock change.
  for (let pass = 0; pass < 2; pass++) {
    const seen = partsIn(guess, zone);
    const offset = Date.UTC(seen.year, seen.month - 1, seen.day, seen.hour, seen.minute) - guess;
    guess = asIfUtc - offset;
  }
  return guess;
}

/** "JST", "GMT+5:30": what the zone calls itself at that instant. */
export function zoneLabel(instant: number, zone: string): string {
  const name = new Intl.DateTimeFormat("en-GB", { timeZone: zone, timeZoneName: "short" }).formatToParts(instant).find((p) => p.type === "timeZoneName");
  return name?.value ?? zone;
}

export function clock({ hour, minute }: Pick<WallTime, "hour" | "minute">): string {
  return `${twoDigits(hour)}:${twoDigits(minute)}`;
}
