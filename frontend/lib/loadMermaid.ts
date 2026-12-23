import type { default as Mermaid } from "mermaid";

/**
 * Mermaid, with its own drawing on page load off. It listens for `load` from the moment it arrives, and `initialize` only turns that off
 * once it is called: a page that finishes loading in between has every chart drawn in Mermaid's default colours, in place of its source.
 */
export async function loadMermaid(): Promise<typeof Mermaid> {
  const { default: mermaid } = await import("mermaid");
  mermaid.startOnLoad = false;
  return mermaid;
}
