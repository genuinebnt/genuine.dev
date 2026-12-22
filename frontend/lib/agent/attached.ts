import { useSyncExternalStore } from "react";

/** A quoted selection is cut to this many characters before it is sent with a question. */
export const QUOTE_CHARS = 1200;

/**
 * The text the owner selected in the editor and asked about (AGENT-PLAN §64.1 S3): shown in the assistant panel as a quote,
 * sent with each question until it is dropped, and the way back to the editor for "Suggest a fix as a diff".
 */
export type Attached = {
  /** The selected words, as they were when the question was asked. */
  quote: string;
  /** Where in the draft: "¶ 4 · 2 sentences". */
  label: string;
  /** The title of the document the text is from. */
  document: string;
  /** Whether that document was imported, so the words may be someone else's. */
  outside: boolean;
  /** Asks the editor for a block diff that applies what the assistant said; it finds the quote again by its words. */
  suggestFix: (answer: string) => void;
};

let current: Attached | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

export function attachSelection(next: Attached) {
  current = next;
  emit();
}

export function detachSelection() {
  if (!current) return;
  current = null;
  emit();
}

/** The selection attached now, for code that reads it at send time rather than while rendering. */
export const currentAttached = (): Attached | null => current;

export function useAttached(): Attached | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => current,
    () => null,
  );
}

/** The sentence sent with a question so the assistant knows which words are meant, and that answering is not editing. */
export function attachedSentence(attached: Attached): string {
  const quote = attached.quote.length > QUOTE_CHARS ? `${attached.quote.slice(0, QUOTE_CHARS)}…` : attached.quote;
  const from = attached.document.trim() ? ` of “${attached.document.trim()}”` : "";
  return `The owner has this text selected in the editor (${attached.label}${from}): “${quote}”. Questions about it are questions, not edit requests: answer them, and say what you would change rather than changing anything.`;
}
