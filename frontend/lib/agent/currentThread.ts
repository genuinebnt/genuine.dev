/**
 * The conversation that is open, kept in the browser so a reload comes back to it. A tab keeps its own answer, so two tabs on two
 * conversations each come back to theirs; a new tab opens the one opened last.
 */
const KEY = "genuine:assistant.thread";

export function rememberThread(id: string | null): void {
  try {
    // An empty value is this tab's "New chat": it must not fall back to what another tab opened.
    window.sessionStorage.setItem(KEY, id ?? "");
    if (id) window.localStorage.setItem(KEY, id);
    else window.localStorage.removeItem(KEY);
  } catch {
    // Private mode: a reload starts fresh.
  }
}

export function rememberedThread(): string | null {
  try {
    return (window.sessionStorage.getItem(KEY) ?? window.localStorage.getItem(KEY)) || null;
  } catch {
    return null;
  }
}
