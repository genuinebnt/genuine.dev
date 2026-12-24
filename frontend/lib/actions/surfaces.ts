import type { PageContent } from "../agent/pageContent";
import type { ChatSurface } from "./chat";
import type { EditorSurface } from "./editor";

/** What the actions act on: the open editor, the chat on screen, and the page as a whole. Each is registered by the component that owns it. */
export type Surfaces = {
  editor: EditorSurface;
  chat: ChatSurface;
  page: PageSurface;
};

export type PageSurface = {
  navigate: (path: string) => void;
  /** The page as it is now. */
  read: () => { pathname: string; title: string; selection: string } & PageContent;
};

const registered: { [Key in keyof Surfaces]: (() => Surfaces[Key])[] } = { editor: [], chat: [], page: [] };

/**
 * Registers how to reach a surface; returns the function that takes it back when its component goes. It is read at each
 * action, so it always sees the latest render, and the newest registration wins.
 */
export function registerSurface<Key extends keyof Surfaces>(key: Key, read: () => Surfaces[Key]): () => void {
  registered[key].push(read);
  return () => {
    const at = registered[key].lastIndexOf(read);
    if (at >= 0) registered[key].splice(at, 1);
  };
}

export function currentSurface<Key extends keyof Surfaces>(key: Key): Surfaces[Key] | null {
  return registered[key].at(-1)?.() ?? null;
}
