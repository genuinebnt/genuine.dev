/** What an empty assistant pane says before the first message (board: option A, chosen 2026-12-22): a greeting for the hour,
 * the owner's name where the site's name gives it, and one line about the page they are on. */
import { areaForPath } from "../navigation";
import { pageKind } from "./looking";

export function greeting(hour: number): string {
  if (hour >= 5 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 17) return "Good afternoon";
  return "Good evening";
}

/**
 * A first name read from the site's name: "Genuine's blog" and "genuine.dev" both give "Genuine". A name that is not one word,
 * possessive or a domain ("Notes from the trenches") gives nothing, so the greeting goes without one rather than guess.
 */
export function greetingName(brand: string): string | null {
  const match = /^([\p{L}-]+)(?:['’]s\b.*|\.[a-z]{2,})?$/u.exec(brand.trim());
  if (!match) return null;
  const word = match[1];
  return word.charAt(0).toUpperCase() + word.slice(1);
}

export type WelcomeKind = "explore" | ReturnType<typeof pageKind>;

/** The page's kind for the welcome and its starters; Explore has its own, which the actions of the other kinds do not fit. */
export function welcomeKind(pathname: string): WelcomeKind {
  return areaForPath(pathname) === "explore" ? "explore" : pageKind(pathname);
}

const LINES: Record<WelcomeKind, string> = {
  explore: "You’re exploring the graph. Want help with how your pages connect?",
  editor: "You’re editing a post. Shall we make it better?",
  reader: "You’re reading a post. Ask about it, or about your others.",
  library: "Your library is open. What should move forward?",
  analytics: "Your numbers are open. Ask what they mean.",
  settings: "You’re in Settings. Ask what a setting does.",
  other: "Ask about your posts, or say what to change.",
};

export const welcomeLine = (pathname: string): string => LINES[welcomeKind(pathname)];

/** How long ago, short enough for the end of a list row: "now", "12 min", "3 h", "yesterday", "5 d". Older dates are the caller's. */
export function ago(iso: string, now: number): string | null {
  const minutes = Math.floor((now - Date.parse(iso)) / 60_000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} h`;
  const days = Math.floor(minutes / (24 * 60));
  if (days === 1) return "yesterday";
  return days < 7 ? `${days} d` : null;
}
