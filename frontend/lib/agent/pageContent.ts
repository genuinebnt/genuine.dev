/**
 * What the open page knows about itself, for the assistant's "look at the open page" tool (docs/AGENT-PLAN.md §52, "Page awareness").
 * A page that holds more than it shows, such as the editor with its whole draft, registers a function that returns it; every other
 * page is read from what is on screen. Pages are never scraped beyond that, and the owner can remove the "Looking at" chip to send
 * none of it.
 */
export type PageContent = {
  text: string;
  /** Whether some of it may be words the owner did not write, such as a reader's comment or an imported draft. */
  outside: boolean;
};

const providers: { id: symbol; read: () => PageContent }[] = [];

/** Registers what a page can say about itself; returns the function that takes it back when the page goes. The newest wins. */
export function registerPageContent(read: () => PageContent): () => void {
  const id = Symbol("page content");
  providers.push({ id, read });
  return () => {
    const at = providers.findIndex((provider) => provider.id === id);
    if (at >= 0) providers.splice(at, 1);
  };
}

/** The words on the page as a reader sees them: the main area's text with blank runs squeezed, or empty when there is none. */
export function visibleText(root: Element | null): string {
  const text = root instanceof HTMLElement ? root.innerText : "";
  return text.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

/**
 * What the page says about itself now: its own account when it gave one, else what its main area shows. That can be anyone's
 * words (a comment, a referrer, a guestbook note), so it counts as outside.
 */
export function readPageContent(): PageContent {
  return providers.at(-1)?.read() ?? { text: typeof document === "undefined" ? "" : visibleText(document.querySelector("main")), outside: true };
}
