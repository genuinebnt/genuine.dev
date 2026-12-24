import { DAY_MS } from "../dates";

const TAU = Math.PI * 2;

/** What a scene shows of the reader's hour. Outside dawn and dusk it stands still: day in the light look, night in the dark one. */
export type Hour = {
  /** How much of the sunset or sunrise is in the sky, 0 to 1. */
  warm: number;
  /** Whether the sun is coming up, not going down. */
  rising: boolean;
  /** How far the sun has gone down, 0 to 1. */
  down: number;
  /** How many of the lamps are on, 0 to 1. */
  lamps: number;
  /** From dusk to dawn. */
  isEvening: boolean;
  /** After midnight, when most people sleep. */
  isLate: boolean;
};

/** Dawn and dusk go by in steps this long, each drawn once. */
const STEP_MIN = 10;
/** A dusk begins this long before sunset and a dawn this long before sunrise, and both take this long. */
const BEFORE = { set: 60, rise: 40 };
const LASTS = 100;
const SMALL_HOURS_END = 5 * 60;

const minutesOf = (now: Date) => now.getHours() * 60 + now.getMinutes();
/** East of Greenwich, in minutes. */
const zoneOn = (day: Date) => -day.getTimezoneOffset();
/** How far north a clock is, in degrees. Nobody is asked where they are: a clock that goes forward for the summer is far from the equator, on the side that has summer then. */
function latitudeOf(year: number): number {
  const [january, july] = [zoneOn(new Date(year, 0, 1)), zoneOn(new Date(year, 6, 1))];
  return january === july ? 20 : july > january ? 47 : -37;
}
/** Sunrise and sunset on a day, in minutes after midnight by the reader's clock, within half an hour or so. */
export function sunOn(now: Date): { rise: number; set: number } {
  const year = now.getFullYear();
  const standard = Math.min(zoneOn(new Date(year, 0, 1)), zoneOn(new Date(year, 6, 1)));
  const noon = 12 * 60 + zoneOn(now) - standard;
  const dayOfYear = (Date.UTC(year, now.getMonth(), now.getDate()) - Date.UTC(year, 0, 1)) / DAY_MS;
  const radians = TAU / 360;
  const tilt = -23.44 * Math.cos((TAU * (dayOfYear + 11)) / 365.25) * radians;
  const halfDay = (Math.acos(-Math.tan(latitudeOf(year) * radians) * Math.tan(tilt)) / TAU) * 24 * 60;
  return { rise: noon - halfDay, set: noon + halfDay };
}

const share = (value: number) => Math.min(1, Math.max(0, value));

/** In the light look the first lamp comes on at `from` this much warmth in the sky, and all are on at `all`. */
const LAMPLIGHT = { from: 0.4, all: 0.85 };

/**
 * The hour as a scene shows it. The light look is daytime and the dark one night whatever the clock says; round sunrise and sunset both
 * warm up and the lamps come on or go out one by one. The light look is day again after that, so there its lamps burn only while the sky
 * is warm: under a noon sky they look like a fault.
 */
export function hourAt(now: Date, light: boolean): Hour {
  const { rise, set } = sunOn(now);
  const minutes = Math.floor(minutesOf(now) / STEP_MIN) * STEP_MIN;
  const [dawn, dusk] = [(minutes - rise + BEFORE.rise) / LASTS, (minutes - set + BEFORE.set) / LASTS];
  const isDawn = dawn > 0 && dawn < 1;
  const isDusk = dusk > 0 && dusk < 1;
  if (isDawn || isDusk) {
    const gone = isDawn ? dawn : dusk;
    const warm = Math.sin(Math.PI * gone) ** 0.75;
    const moved = share((gone - 0.15) / 0.65);
    const down = isDawn ? 1 - moved : moved;
    return { warm, rising: isDawn, down, lamps: light ? share((warm - LAMPLIGHT.from) / (LAMPLIGHT.all - LAMPLIGHT.from)) : down, isEvening: isDusk, isLate: false };
  }
  return light ? plainHour(light) : { ...plainHour(light), isLate: minutes < SMALL_HOURS_END };
}
/** Away from Home nothing follows the clock. */
export const plainHour = (light: boolean): Hour => ({ warm: 0, rising: false, down: light ? 0 : 1, lamps: light ? 0 : 1, isEvening: !light, isLate: false });
export const isSameHour = (a: Hour, b: Hour) => (Object.keys(a) as (keyof Hour)[]).every((key) => a[key] === b[key]);

/** Milliseconds until a scene may look different. */
export const untilNextStep = (now: Date) => (STEP_MIN - (now.getMinutes() % STEP_MIN)) * 60_000 - now.getSeconds() * 1000 - now.getMilliseconds();

/** Whether the lamp at `place` is on: each has its own turn, the same every evening. */
export const lampIsOn = ({ lamps }: Hour, place: number) => (Math.abs(place * 0.618034) % 1) < lamps;
