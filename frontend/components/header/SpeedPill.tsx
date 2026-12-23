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

/** How long the server takes just now and how long the way to it is, side by side, so a slow moment says which half it is. */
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
  const dot = (color: string) => <i style={{ "--c": color } as CSSProperties} />;
  return (
    <span className="hd-speed hd-widget" ref={wrap}>
      <button type="button" aria-label={`Server ${Math.round(answered)} ms, network ${Math.round(now.network)} ms`} data-tip={open ? undefined : "Server and network, right now"} aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen((shown) => !shown)}>
        {dot(slow === "server" ? "var(--bad)" : "var(--grn)")}
        <span>Server</span> <b>{Math.round(answered)} ms</b>
        {dot(slow === "network" ? "var(--bad)" : PART.network.color)}
        <span>Network</span> <b>{Math.round(now.network)} ms</b>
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
