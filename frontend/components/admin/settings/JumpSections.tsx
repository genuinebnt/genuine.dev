"use client";

import { useEffect, useState, type ReactNode } from "react";
import ScrollStrip from "../../ui/ScrollStrip";
import { usePhone } from "../../../lib/phone";

export type JumpSection = { id: string; label: string; panel: ReactNode };

/**
 * The cards of a long settings page. On a phone a strip of their names stays under the header: it jumps to a card, and marks the one
 * being read. A wide window shows the cards alone.
 */
export default function JumpSections({ sections, after = [] }: { sections: JumpSection[]; /** Cards the page draws below these, by their ids. */ after?: { id: string; label: string }[] }) {
  const phone = usePhone();
  const [current, setCurrent] = useState(sections[0]?.id);
  const names = [...sections, ...after];
  const ids = names.map((section) => section.id).join(" ");

  useEffect(() => {
    if (!phone) return;
    // The card that crosses a line a third of the way down the screen is the one being read.
    const seen = new IntersectionObserver((entries) => entries.forEach((entry) => entry.isIntersecting && setCurrent(entry.target.id)), { rootMargin: "-33% 0px -66% 0px" });
    ids.split(" ").forEach((id) => {
      const card = document.getElementById(id);
      if (card) seen.observe(card);
    });
    return () => seen.disconnect();
  }, [phone, ids]);

  return (
    <>
      {phone && (
        <nav className="set-jump" aria-label="On this page">
          <ScrollStrip selected={current}>
            {names.map(({ id, label }) => (
              <a key={id} className={current === id ? "k-chip on" : "k-chip"} href={`#${id}`} aria-current={current === id ? "location" : undefined}>
                {label}
              </a>
            ))}
          </ScrollStrip>
        </nav>
      )}
      {sections.map(({ id, panel }) => (
        <div key={id} id={id} className="set-card-at">
          {panel}
        </div>
      ))}
    </>
  );
}
