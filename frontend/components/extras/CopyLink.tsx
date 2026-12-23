"use client";

import { useCopied } from "../ui/useCopied";

/** Copies the whole address of `href`, which may be a path on this site, and says so. */
export function CopyLink({ href, label = "Copy", name }: { href: string; label?: string; name: string }) {
  const { outcome, copy, said } = useCopied();
  return (
    <button type="button" className={outcome === "copied" ? "k-cp ok" : "k-cp"} onClick={() => void copy(new URL(href, window.location.origin).href)} aria-label={`${label} ${name}`}>
      <span aria-live="polite">{said(label)}</span>
    </button>
  );
}
