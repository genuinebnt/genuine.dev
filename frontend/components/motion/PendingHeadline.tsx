"use client";

import { useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { getPendingHeadline, subscribePendingHeadline } from "../../lib/navMotion";

/** In a loading skeleton: the clicked title, already where the page's headline will be, under the line that names its series if it has
 * one, or `fallback` when it is not known. `path` is the page being waited for. */
export default function PendingHeadline({ path, fallback }: { path: string; fallback: ReactNode }) {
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
