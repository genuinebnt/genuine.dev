import type { AiFeature } from "./client";

/** How each AI feature is described in Settings → AI (copy from the `Settings` board). */
export const FEATURE_COPY: Record<
  AiFeature,
  { title: string; detail: string; where: string; readersSee: boolean; usageLabel: string }
> = {
  rewrite: {
    title: "Rewrite, shorten, expand, fix tone",
    detail: "On a selection or the whole draft, shown as a diff to accept or discard.",
    where: "editor",
    readersSee: false,
    usageLabel: "Editor actions",
  },
  continue: {
    title: "Continue writing",
    detail: "New text at the cursor from an instruction, using what the site already says.",
    where: "editor",
    readersSee: false,
    usageLabel: "Continue writing",
  },
  ask: {
    title: "Ask",
    detail: "Questions in ⌘K, answered from your posts with their sources.",
    where: "⌘K · signed in",
    readersSee: false,
    usageLabel: "Ask",
  },
  passages: {
    title: "Matches by meaning in search",
    detail: "Embedding search over paragraphs, below the title and text matches.",
    where: "public · ⌘K",
    readersSee: true,
    usageLabel: "Meaning search",
  },
  analytics: {
    title: "Ask your analytics",
    detail: "Plain-language questions over the readers data.",
    where: "analytics",
    readersSee: false,
    usageLabel: "Ask your analytics",
  },
  brief: {
    title: "This week on the Library",
    detail: "Three cards on what to schedule, revisit or write next, from your documents and views.",
    where: "library",
    readersSee: false,
    usageLabel: "Library brief",
  },
  companion: {
    title: "Reading companion",
    detail: "Readers can ask about a post, get a TL;DR or have a passage explained. Off until you switch it on; it spends from the cap below.",
    where: "public · every post",
    readersSee: true,
    usageLabel: "Reading companion",
  },
};

/** Dollars as the Usage panel shows them: cents under a dollar, two decimals above. */
export function formatCost(usd: number): string {
  if (usd > 0 && usd < 0.01) return `${(usd * 100).toFixed(1)}¢`;
  if (usd > 0 && usd < 1) return `${Math.round(usd * 100)}¢`;
  return `$${usd.toFixed(2).replace(/\.00$/, "")}`;
}

export function monthName(date: Date): string {
  return date.toLocaleString("en", { month: "long", timeZone: "UTC" });
}
