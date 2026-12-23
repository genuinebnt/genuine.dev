"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useOptimistic, useRef, type CSSProperties } from "react";
import { FestivalLayer } from "../FestivalLayer";
import { usePillDrag } from "../../hooks/usePillDrag";
import type { HeaderArea } from "../../lib/navigation";
import { LogoMark } from "../ui/LogoMark";
import { AreaIcon } from "./AreaIcon";

export type DockArea = { id: HeaderArea; label: string; href: string; color: string; small: string; detail: string };

/** An area's small count, "3/40", which is read out as what it means. */
export function AreaCount({ area }: { area: DockArea }) {
  return area.small && <small role="img" aria-label={area.detail}>{area.small}</small>;
}

/**
 * The phone's bottom bar (Refresh board 55): Home and the header's areas, moved under the thumb, each with its icon and its name in
 * one place that never moves. One highlight glides from the area left to the one picked, as soon as it is picked rather than when
 * its page arrives, and goes back if it never does. Hidden above phone width, where the tabs sit in the header.
 */
export function Dock({ areas, current, admin }: { areas: Omit<DockArea, "small" | "detail">[]; current: HeaderArea; admin: boolean }) {
  const router = useRouter();
  const dock = useRef<HTMLElement>(null);
  const [shown, showAt] = useOptimistic(current);
  // One transition for both, which is how long the optimistic area holds: until the page is there.
  const go = (area: HeaderArea, href: string) =>
    startTransition(() => {
      showAt(area);
      router.push(href);
    });
  usePillDrag(dock, "a");
  const at = areas.findIndex((area) => area.id === shown);
  return (
    <nav className="dock pd-host" ref={dock} aria-label={admin ? "Admin areas" : "Areas"} style={{ "--n": areas.length, "--at": Math.max(0, at), "--s": areas[at]?.color } as CSSProperties}>
      {at >= 0 && <span className="dock-pill" aria-hidden="true" />}
      {areas.map((area) => (
        <Link
          key={area.id}
          className={area.id === shown ? "on" : undefined}
          href={area.href}
          data-area={area.id}
          onNavigate={(event) => {
            event.preventDefault();
            go(area.id, area.href);
          }}
          aria-current={area.id === current ? "page" : undefined}
          style={{ "--c": area.color } as CSSProperties}
        >
          {area.id === "home" ? <LogoMark /> : <AreaIcon id={area.id} />}
          <b>{area.label}</b>
        </Link>
      ))}
      <FestivalLayer />
    </nav>
  );
}
