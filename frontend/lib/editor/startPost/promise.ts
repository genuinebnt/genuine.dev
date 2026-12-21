/** The promise field's local check (docs/AGENT-PLAN.md §68.1, N5): one sentence that says what the reader can do. No model is asked. */
export const PROMISE_LIMIT = 140;

/** Words a topic starts with ("A look at…", "How…", "Overview of…"); a promise starts with something the reader does. */
const TOPIC_STARTERS = new Set(["a", "an", "the", "how", "why", "what", "when", "about", "overview", "intro", "introduction", "thoughts", "notes", "everything", "all", "my", "our", "some", "this", "these"]);

export type PromiseTone = "empty" | "vague" | "long" | "many" | "good";

export type PromiseCheck = {
  tone: PromiseTone;
  chars: number;
  /** True for a promise the check has nothing to add to. */
  good: boolean;
  /** One nudge, never a block; `null` when there is nothing to say. */
  nudge: string | null;
};

export function checkPromise(text: string): PromiseCheck {
  const trimmed = text.trim();
  const chars = trimmed.length;
  if (!trimmed) return { tone: "empty", chars, good: false, nudge: null };
  if (/[.!?]\s+\p{L}/u.test(trimmed)) return { tone: "many", chars, good: false, nudge: "That is more than one sentence. A promise is one claim; keep the one the whole post is for." };
  const first = trimmed.split(/\s+/)[0].toLowerCase().replace(/[^\p{L}]/gu, "");
  if (TOPIC_STARTERS.has(first) || /ing$/.test(first) && first.length > 5) {
    return { tone: "vague", chars, good: false, nudge: `"${trimmed.length > 60 ? `${trimmed.slice(0, 57)}…` : trimmed}" says what the post is about, not what the reader gets. Try starting with a verb the reader does.` };
  }
  if (chars > PROMISE_LIMIT) return { tone: "long", chars, good: false, nudge: "Long for one sentence. Cut it to the one thing the reader will be able to do." };
  return { tone: "good", chars, good: true, nudge: "Starts with what the reader does. Good." };
}

/** An example in grey for the chosen kind, never filled in for the owner. */
export const PROMISE_EXAMPLES: Record<string, string> = {
  tutorial: "set up X and run Y on their own machine.",
  "post-mortem": "spot the same failure early and fix it in their own system.",
  benchmark: "reproduce these numbers and judge whether they apply to their case.",
  "deep-dive": "explain how X works and where it stops working.",
  comparison: "pick between X and Y for their own case.",
  explainer: "explain X to someone else in a sentence.",
};
