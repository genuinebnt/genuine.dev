import { createListeners } from "../listeners";

/** A question that has just been put to the assistant: its conversation, and the run that answers it. */
export type NewTurn = { thread: string; run: string };

const KEY = "genuine:assistant.new-turn";
const listeners = createListeners<[NewTurn]>();

/** Tells the site's other tabs. The tab that writes to the store hears nothing of it, so the chat never hears of its own question. */
export function tellOtherTabs(turn: NewTurn): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(turn));
  } catch {
    // Private mode: another tab shows the question once it is loaded again.
  }
}

/** Tells the chat on this page and the other tabs of a question asked outside the chat. */
export function tellNewTurn(turn: NewTurn): void {
  listeners.tell(turn);
  tellOtherTabs(turn);
}

/** Hears of each question asked outside this page's chat: in ⌘K, on a card, in another tab. Returns what stops it. */
export function onNewTurn(hear: (turn: NewTurn) => void): () => void {
  const leave = listeners.subscribe(hear);
  const fromStore = ({ key, newValue }: StorageEvent) => {
    if (key !== KEY || !newValue) return;
    try {
      const { thread, run } = JSON.parse(newValue) as Partial<NewTurn>;
      if (typeof thread === "string" && typeof run === "string") hear({ thread, run });
    } catch {
      // Not something this page wrote.
    }
  };
  window.addEventListener("storage", fromStore);
  return () => {
    leave();
    window.removeEventListener("storage", fromStore);
  };
}
