"use client";

import { useEffect, useState } from "react";

/** Re-reads the clock this often; the display shows minutes, so a few seconds of lag is invisible. */
const CLOCK_REFRESH_MS = 15_000;

/** The time over the short date (anneal's header clock). Empty until mounted so the server and browser never disagree about the time. */
export function HeaderClock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), CLOCK_REFRESH_MS);
    return () => window.clearInterval(id);
  }, []);
  if (!now) return <span className="hd-clock" aria-hidden="true" />;
  return (
    <span className="hd-clock" data-tip={now.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long", year: "numeric" })}>
      <b>{now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</b>
      <span>{now.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" })}</span>
    </span>
  );
}
