import Link from "next/link";
import type { CSSProperties } from "react";
import type { HeaderArea } from "../../lib/navigation";
import { AreaMark } from "./AreaMark";

export type DockArea = { id: HeaderArea; label: string; href: string; color: string; ring: number; small: string; tip: string };

/**
 * The phone's bottom bar (Mobile boards): the header's areas, moved under the thumb. Icons only,
 * and the current area opens to its name and count. Hidden above phone width, where the tabs sit
 * in the header.
 */
export function Dock({ areas, current, admin }: { areas: DockArea[]; current: string; admin: boolean }) {
  return (
    <nav className="dock" aria-label={admin ? "Admin areas" : "Areas"}>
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
            <AreaMark id={area.id} ring={area.ring} color={area.color} current={on} />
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
