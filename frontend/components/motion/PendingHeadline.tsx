"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { getPendingHeadline, subscribePendingHeadline } from "../../lib/navMotion";

/** In a loading skeleton: the clicked title, already where the page's headline will be, or `fallback` when it is not known. */
export default function PendingHeadline({ fallback }: { fallback: ReactNode }) {
  const path = usePathname();
  const pending = useSyncExternalStore(subscribePendingHeadline, getPendingHeadline, () => null);
  if (pending?.path !== path) return fallback;
  return <h1 className="h-hero vt-headline">{pending.title}</h1>;
}
