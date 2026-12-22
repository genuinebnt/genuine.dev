import { attachedSentence, currentAttached } from "./attached";
import { joined, pageContext, type Background } from "./context";

/**
 * What goes with a message from a place that shows the page's chips: where the owner is (when that place says it), what the
 * page offers and was not removed, and the words picked with "Ask about this". Read when the message is sent.
 */
export function pageBackground(looking = ""): Background | undefined {
  const attached = currentAttached();
  return joined([{ text: looking, outside: false }, pageContext(), attached ? { text: attachedSentence(attached), outside: attached.outside } : undefined]);
}
