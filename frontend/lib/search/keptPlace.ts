/** Where the owner was in ⌘K's assistant, for this tab: the conversation, what it is called and when they last asked something in it. */
export type KeptPlace = { id: string; title: string; at: string };

const KEY = "genuine:palette.thread";

export function keepPlace(place: KeptPlace | null): void {
  try {
    if (place) window.sessionStorage.setItem(KEY, JSON.stringify(place));
    else window.sessionStorage.removeItem(KEY);
  } catch {
    // Private mode: it is kept until the page is loaded again.
  }
}

export function keptPlace(): KeptPlace | null {
  try {
    const { id, title, at } = JSON.parse(window.sessionStorage.getItem(KEY) ?? "null") as Partial<KeptPlace>;
    return typeof id === "string" && typeof title === "string" && typeof at === "string" ? { id, title, at } : null;
  } catch {
    return null;
  }
}
