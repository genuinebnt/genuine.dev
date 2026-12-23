"use client";

import { useEffect, useState } from "react";
import { untilOccasion } from "../../lib/festival/occasion";
import { FESTIVALS, today } from "../../lib/festivals";
import { formatDay, formatTime, getTimeSettings } from "../../lib/dates";

/** The visitor's own clock: their zone, in the site's date style and clock. The owner's chosen zone is for the owner's screens. */
const own = () => ({ local: true, settings: { ...getTimeSettings(), time_zone: "" } });

/** Re-reads the clock this often; the display shows minutes, so a few seconds of lag is invisible. */
const CLOCK_REFRESH_MS = 15_000;

/** The days left to the festival the site is dressed for. */
function festivalWords() {
  const showing = FESTIVALS.find((festival) => festival === document.documentElement.dataset.festival);
  return showing && untilOccasion(showing, today());
}

/** The time over the short date (anneal's header clock). Empty until mounted so the server and browser never disagree about the time. */
export function HeaderClock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), CLOCK_REFRESH_MS);
    return () => window.clearInterval(id);
  }, []);
  if (!now) return <span className="hd-clock" aria-hidden="true" />;
  const OWN = own();
  return (
    <span className="hd-clock" data-tip={[formatDay(now, { ...OWN, weekday: "long", month: "long", year: "always" }), festivalWords()].filter(Boolean).join(" · ")}>
      <b>{formatTime(now, OWN)}</b>
      <span>{formatDay(now, { ...OWN, weekday: "short" })}</span>
    </span>
  );
}
