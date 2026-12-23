"use client";

import Link from "next/link";
import type { ExtrasKey, ExtrasTab } from "../../lib/extras";
import ScrollStrip from "../ui/ScrollStrip";

/** The Extras pages in one row on a phone, scrolling sideways where they do not fit. A desktop has the same tabs in the header, right above. */
export function ExtrasSwitcher({ tabs, current }: { tabs: ExtrasTab[]; current: ExtrasKey }) {
  return (
    <nav className="xt-switch" aria-label="Extras">
      <ScrollStrip className="xt-switch-row" selected={current}>
        {tabs.map((tab) => (
          <Link key={tab.key} href={tab.href} aria-current={tab.key === current ? "page" : undefined}>
            {tab.label}
            <i>{tab.count}</i>
          </Link>
        ))}
      </ScrollStrip>
    </nav>
  );
}
