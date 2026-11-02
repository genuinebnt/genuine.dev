import Link from "next/link";
import type { CSSProperties } from "react";

export type DockArea = { id: string; label: string; href: string; color: string; ring: number };

/** The admin areas' glyphs, as the Mobile2 board draws them. */
const ADMIN_GLYPHS: Record<string, string> = { library: "▤", analytics: "▥", settings: "⚙" };

function ExploreIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <circle cx="4" cy="4" r="2" />
      <circle cx="12" cy="6" r="2" />
      <circle cx="7" cy="12" r="2" />
      <path d="M5.8 4.6 10 5.5M11 7.7 8.2 10.4M4.6 5.9 6.3 10" />
    </svg>
  );
}

/**
 * The phone's bottom bar (Mobile boards): the header's area pills, moved under the thumb.
 * Public areas keep their read-progress rings and Explore its graph icon; admin areas show
 * their glyphs. Hidden above phone width, where the pills sit in the header.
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
            style={{ "--c": area.color } as CSSProperties}
          >
            {admin ? (
              <i aria-hidden="true">{ADMIN_GLYPHS[area.id]}</i>
            ) : area.id === "explore" ? (
              <ExploreIcon />
            ) : (
              <span className="hd-ring" style={{ "--p": area.ring, "--c": area.color } as CSSProperties} aria-hidden="true" />
            )}
            {area.label}
          </Link>
        );
      })}
    </nav>
  );
}
