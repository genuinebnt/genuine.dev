/**
 * "Ask the assistant" from a list, a card or a day (docs/redesign Agent.dc.html, "The assistant, throughout the application"): the
 * panel opens with a drafted question, never a sent one, and what the question is about as a chip the owner can remove.
 */
import { provideContext, restoreContext, type ContextItem } from "./context";
import { openAssistant } from "./dock";

/** `outside` says whether `text` holds words the owner did not write, as `ContextItem` has it. */
export type AskedThing = Omit<ContextItem, "text" | "outside"> & { text: string; outside: boolean };

let asked: { path: string; withdraw: () => void } | null = null;

/** Opens the panel on `thing` with `draft` in the box. The thing stays a chip until another ask or until the page is left. */
export function askAbout(thing: AskedThing, draft: string): void {
  asked?.withdraw();
  restoreContext(thing.id);
  asked = { path: window.location.pathname, withdraw: provideContext(() => [{ ...thing, text: () => thing.text, outside: () => thing.outside }]) };
  openAssistant({ draft });
}

/** The owner is at `pathname` now: what was asked about on another page is no longer handed over. */
export function leaveAsked(pathname: string): void {
  if (!asked || asked.path === pathname) return;
  asked.withdraw();
  asked = null;
}
