"use client";

import { useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { getPendingHeadline, subscribePendingHeadline } from "../../lib/navMotion";

/** In a loading skeleton: the clicked title, already where the page's headline will be, under the line that names its series if it has
 * one, or `fallback` when it is not known. */
export default function PendingHeadline({ fallback }: { fallback: ReactNode }) {
  const path = usePathname();
  const pending = useSyncExternalStore(subscribePendingHeadline, getPendingHeadline, () => null);
  if (pending?.path !== path) return fallback;
  return (
    <div>
      {pending.series && (
        <div className="ly-crumb" style={{ "--c": "var(--vio)" } as CSSProperties}>
          <span>{pending.series}</span>
          <i>/</i>
          <span className="k-sk" />
        </div>
      )}
      <h1 className="h-hero vt-headline">{pending.title}</h1>
    </div>
  );
}
