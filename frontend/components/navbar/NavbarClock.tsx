"use client";

import { useEffect, useState } from "react";
import { readClockTz } from "../../lib/siteExtras";

/** Fixed locale so Node SSR and browser agree when the clock is live. */
const CLOCK_LOCALE = "en-GB";

function useLiveClock(tickMs = 1000) {
  const [mounted, setMounted] = useState(false);
  const [now, setNow] = useState<Date | null>(null);
  const [tz, setTz] = useState("UTC");

  useEffect(() => {
    setMounted(true);
    setNow(new Date());
    setTz(readClockTz());
    const id = window.setInterval(() => setNow(new Date()), tickMs);
    return () => window.clearInterval(id);
  }, [tickMs]);

  useEffect(() => {
    if (!mounted) return;
    const sync = () => setTz(readClockTz());
    window.addEventListener("clock-tz-updated", sync);
    return () => window.removeEventListener("clock-tz-updated", sync);
  }, [mounted]);

  return { mounted, now, tz };
}

const timeFmt: Intl.DateTimeFormatOptions = {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
};

const dateFmt: Intl.DateTimeFormatOptions = {
  weekday: "short",
  month: "short",
  day: "numeric",
};

/** Time over date/timezone, both flush right against the divider that follows. */
export default function NavbarClock() {
  const { mounted, now, tz } = useLiveClock();

  if (!mounted || !now) {
    return (
      <div className="nav-clock" aria-hidden>
        <time className="nav-clock-time" dateTime="" suppressHydrationWarning>
          --:--:--
        </time>
        <span className="nav-clock-meta">— · …</span>
      </div>
    );
  }

  const tzShort = tz.split("/").pop() ?? tz;

  return (
    <div className="nav-clock">
      <time className="nav-clock-time" dateTime={now.toISOString()}>
        <span className="nav-clock-live" aria-hidden />
        {now.toLocaleTimeString(CLOCK_LOCALE, { ...timeFmt, timeZone: tz })}
      </time>
      <span className="nav-clock-meta" title={tz}>
        {now.toLocaleDateString(CLOCK_LOCALE, { ...dateFmt, timeZone: tz })} · {tzShort}
      </span>
    </div>
  );
}
