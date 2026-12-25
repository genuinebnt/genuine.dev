"use client";

import { Children, type ReactNode } from "react";
import { useWrittenKeys } from "../lib/keyNames";

/**
 * A keyboard shortcut shown as a hint ("⌘K", "↵ send"), written as this reader's keyboard names it ("Ctrl+K" off a Mac). Every hint
 * goes through here so a touch screen, which has no keyboard to press it on, hides them all with one rule (`.k-hint` in `_kit.scss`).
 * `as="span"` is for a hint that reads as plain text rather than a keycap.
 */
export function KeyHint({ as: Tag = "kbd", className, children }: { as?: "kbd" | "span"; className?: string; children: ReactNode }) {
  const written = useWrittenKeys();
  return (
    <Tag className={className ? `k-hint ${className}` : "k-hint"}>
      {Children.map(children, (child) => (typeof child === "string" ? written(child) : child))}
    </Tag>
  );
}

/** Words with keys in them, for a sentence rather than a hint: a touch screen keeps them. */
export function KeyWords({ children }: { children: string }) {
  return <>{useWrittenKeys()(children)}</>;
}
