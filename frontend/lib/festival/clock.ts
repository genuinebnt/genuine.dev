import { TAU } from "./look";

/** The hands of a clock, in radians from the top, and the seconds of its hour. */
export type Hands = { hour: number; minute: number; seconds: number };

/** The reader's own time. */
export function timeNow(): Hands {
  const now = new Date();
  const minutes = now.getMinutes() + now.getSeconds() / 60;
  return { hour: (((now.getHours() % 12) + minutes / 60) / 12) * TAU, minute: (minutes / 60) * TAU, seconds: minutes * 60 + now.getMilliseconds() / 1000 };
}
