"use client";

import { useEffect, useState } from "react";
import { untilOccasion } from "../../lib/festival/occasion";
import { FESTIVALS, today } from "../../lib/festivals";
import { formatDay, formatTime, getTimeSettings } from "../../lib/dates";

/** The visitor's own clock: their zone, in the site's date style and clock. The owner's chosen zone is for the owner's screens. */
const own = () => ({ local: true, settings: { ...getTimeSettings(), time_zone: "" } });

/** Re-reads the clock this often; the display shows minutes, so a few seconds of lag is invisible. */
const CLOCK_REFRESH_MS = 15_000;
const UNIX_REFRESH_MS = 1000;

/** What the clock tells, in the order a press goes through them. */
const FACES = ["own", "utc", "unix"] as const;
type Face = (typeof FACES)[number];
const FACE_NAMES: Record<Face, string> = { own: "your own time", utc: "UTC", unix: "Unix time" };

const after = (face: Face): Face => FACES[(FACES.indexOf(face) + 1) % FACES.length];

/** The two lines of a face at `now`. */
function reading(face: Face, now: Date): [string, string] {
  if (face === "unix") return [String(Math.floor(now.getTime() / 1000)), "seconds since 1970"];
  const zone = own();
  if (face === "own") return [formatTime(now, zone), formatDay(now, { ...zone, weekday: "short" })];
  const utc = { settings: { ...zone.settings, time_zone: "UTC" } };
  return [formatTime(now, utc), `UTC · ${formatDay(now, { ...utc, weekday: "short" })}`];
}

/** The days left to the festival the site is dressed for. */
function festivalWords() {
  const showing = FESTIVALS.find((festival) => festival === document.documentElement.dataset.festival);
  return showing && untilOccasion(showing, today());
}

/** The time over the short date (anneal's header clock). A press turns it to UTC, then to Unix time, then back. Empty until mounted so the server and browser never disagree about the time. */
export function HeaderClock() {
  const [now, setNow] = useState<Date | null>(null);
  const [face, setFace] = useState<Face>("own");
  useEffect(() => {
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), face === "unix" ? UNIX_REFRESH_MS : CLOCK_REFRESH_MS);
    return () => window.clearInterval(id);
  }, [face]);
  if (!now) return <span className="hd-clock" aria-hidden="true" />;
  const [time, about] = reading(face, now);
  const day = [formatDay(now, { ...own(), weekday: "long", month: "long", year: "always" }), festivalWords()].filter(Boolean).join(" · ");
  return (
    <button type="button" className="hd-clock" data-face={face} data-tip={`${day}\nPress for ${FACE_NAMES[after(face)]}`} onClick={() => setFace(after(face))}>
      <b>{time}</b>
      <span>{about}</span>
    </button>
  );
}
