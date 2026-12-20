import type { ReactNode } from "react";

/**
 * A keyboard shortcut shown as a hint ("⌘K", "↵ send"). Every hint goes through here so a touch
 * screen, which has no keyboard to press it on, hides them all with one rule (`.k-hint` in `_kit.scss`).
 * `as="span"` is for a hint that reads as plain text rather than a keycap.
 */
export function KeyHint({ as: Tag = "kbd", children }: { as?: "kbd" | "span"; children: ReactNode }) {
  return <Tag className="k-hint">{children}</Tag>;
}
