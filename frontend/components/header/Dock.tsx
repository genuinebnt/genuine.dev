"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useRef, type CSSProperties } from "react";
import { usePillDrag } from "../../hooks/usePillDrag";
import type { HeaderArea } from "../../lib/navigation";
import { AreaIcon } from "./AreaIcon";

export type DockArea = { id: HeaderArea; label: string; href: string; color: string; small: string; tip: string };

/**
 * The phone's bottom bar (Mobile boards): the header's areas, moved under the thumb. Icons only,
 * and the current area opens to its name and count. Hidden above phone width, where the tabs sit
 * in the header.
 */
export function Dock({ areas, current, admin }: { areas: DockArea[]; current: string; admin: boolean }) {
  const router = useRouter();
  const dock = useRef<HTMLElement>(null);
  const pick = useCallback((item: HTMLElement) => router.push(item.getAttribute("href") ?? "/"), [router]);
  usePillDrag(dock, "a", pick);
  return (
    <nav className="dock pd-host" ref={dock} aria-label={admin ? "Admin areas" : "Areas"}>
      {areas.map((area) => {
        const on = area.id === current;
        return (
          <Link
            key={area.id}
            className={on ? "on" : undefined}
            href={area.href}
            aria-current={on ? "page" : undefined}
            aria-label={area.tip}
            style={{ "--c": area.color } as CSSProperties}
          >
            <AreaIcon id={area.id} />
            <span className="lbl">
              <span>
                <b>{area.label}</b>
                {area.small && <small>{area.small}</small>}
              </span>
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
