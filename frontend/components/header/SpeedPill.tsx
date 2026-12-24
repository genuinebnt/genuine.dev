"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { PART, msText } from "../../lib/admin/speed";
import { leaveMotion } from "../../lib/leaveMotion";
import { onOutsidePress } from "../../lib/outsidePress";
import { usePhone } from "../../lib/phone";
import { slowHalf, useRightNow } from "../../lib/speed/rightNow";
import { PartsBar } from "../admin/analytics/speed/PartsBar";
import { NowSentence, nowParts } from "../admin/analytics/speed/SpeedNow";

/** How long the site takes to answer just now, as one figure. A slow moment names the half it is in, the server or the network; a press shows both. */
export default function SpeedPill() {
  // The phone's header has no room for it.
  const right = useRightNow(!usePhone());
  const { now } = right;
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    const stop = onOutsidePress((target) => Boolean(wrap.current?.contains(target)), () => setOpen(false));
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      stop();
    };
  }, [open]);

  if (!now) return null;
  const slow = slowHalf(right);
  const answered = now.server + now.database;
  const halves = { server: answered, network: now.network };
  const inWords = `Server ${Math.round(answered)} ms, network ${Math.round(now.network)} ms`;
  return (
    <span className="hd-speed hd-widget" ref={wrap}>
      <button type="button" aria-label={inWords} data-tip={open ? undefined : inWords} aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen((shown) => !shown)}>
        <i style={{ "--c": slow ? "var(--bad)" : "var(--grn)" } as CSSProperties} />
        {slow && PART[slow].name} <b>{Math.round(slow ? halves[slow] : answered + now.network)} ms</b>
      </button>
      {open && (
        <div ref={leaveMotion} className="hd-speed-pop" role="dialog" aria-label="How fast the server is right now">
          <p className="spd-say">
            <NowSentence {...right} />
          </p>
          <PartsBar parts={nowParts(now)} top={now.network + answered} />
          <ul className="aiu-leg">
            {(["network", "server", "database"] as const).map((part) => (
              <li key={part} style={{ "--c": PART[part].color } as CSSProperties}>
                <i className="aiu-dot" />
                {PART[part].name}
                <b>{msText(now[part])}</b>
              </li>
            ))}
          </ul>
          <Link className="aiu-lk" href="/admin/analytics/speed" onClick={() => setOpen(false)}>
            See the last 7 days
          </Link>
        </div>
      )}
    </span>
  );
}
