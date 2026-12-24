/**
 * The words typed between pressing ⌘K and the search box being there to take them, which on a page that has just opened
 * is as long as the box's script takes to arrive.
 */
export type EarlyWords = {
  /** Search was asked for: from here every key belongs to the box. */
  begin: () => void;
  /** Whether the key was the box's, in which case the page must not act on it. */
  take: (key: Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "altKey">) => boolean;
  /** The words so far, handed over once. The keys are the page's again. */
  hand: () => string;
};

export function earlyWords(): EarlyWords {
  let words: string | null = null;
  return {
    begin: () => {
      words ??= "";
    },
    take: ({ key, metaKey, ctrlKey, altKey }) => {
      if (words === null || metaKey || ctrlKey || altKey) return false;
      if (key === "Backspace") words = words.slice(0, -1);
      else if (key.length === 1) words += key;
      else return false;
      return true;
    },
    hand: () => {
      const typed = words ?? "";
      words = null;
      return typed;
    },
  };
}
