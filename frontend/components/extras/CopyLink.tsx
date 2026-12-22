"use client";

import { useState } from "react";

/** Copies the whole address of `href`, which may be a path on this site, and says so. */
export function CopyLink({ href, label = "Copy", name }: { href: string; label?: string; name: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    void navigator.clipboard.writeText(new URL(href, window.location.origin).href).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    });
  };
  return (
    <button type="button" className={copied ? "k-cp ok" : "k-cp"} onClick={copy} aria-label={`${label} ${name}`}>
      <span aria-live="polite">{copied ? "Copied" : label}</span>
    </button>
  );
}
