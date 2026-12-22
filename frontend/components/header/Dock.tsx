"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useCallback, useOptimistic, useRef, type CSSProperties } from "react";
import { useDockGlide } from "../../hooks/useDockGlide";
import { usePillDrag } from "../../hooks/usePillDrag";
import type { HeaderArea } from "../../lib/navigation";
import { AreaIcon } from "./AreaIcon";

export type DockArea = { id: HeaderArea; label: string; href: string; color: string; small: string; tip: string };

/**
 * The phone's bottom bar (Mobile boards): the header's areas, moved under the thumb. Icons only,
 * and the current area opens to its name and count. One highlight glides from the area left to the one picked, as
 * soon as it is picked rather than when its page arrives, and goes back if it never does. Hidden above phone width, where the tabs sit
 * in the header.
 */
export function Dock({ areas, current, admin }: { areas: DockArea[]; current: string; admin: boolean }) {
  const router = useRouter();
  const dock = useRef<HTMLElement>(null);
  const [shown, showAt] = useOptimistic(current);
  // One transition for both, which is how long the optimistic area holds: until the page is there.
  const go = useCallback(
    (area: string, href: string) =>
      startTransition(() => {
        showAt(area);
        router.push(href);
      }),
    [router, showAt],
  );
  const pick = useCallback((item: HTMLElement) => go(item.dataset.area ?? "", item.getAttribute("href") ?? "/"), [go]);
  usePillDrag(dock, "a", pick);
  useDockGlide(dock, shown, areas.map((area) => area.id).join());
  return (
    <nav className="dock pd-host" ref={dock} aria-label={admin ? "Admin areas" : "Areas"}>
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
          aria-label={area.tip}
          style={{ "--c": area.color } as CSSProperties}
        >
          <AreaIcon id={area.id} />
          <span className="lbl">
            <b>{area.label}</b>
            {area.small && <small>{area.small}</small>}
          </span>
        </Link>
      ))}
    </nav>
  );
}
