"use client";

import Link from "next/link";
import type { ExtrasKey, ExtrasTab } from "../../lib/extras";
import ScrollStrip from "../ui/ScrollStrip";

/** The six Extras pages in one row; it scrolls sideways where they do not fit. */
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
