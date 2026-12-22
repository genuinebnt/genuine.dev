import { attachedSentence, currentAttached } from "./attached";
import { contextText } from "./context";

/**
 * What goes with a message from a place that shows the page's chips: where the owner is (when that place says it), what the
 * page offers and was not removed, and the words picked with "Ask about this". Read when the message is sent.
 */
export function pageBackground(looking = ""): string | undefined {
  const attached = currentAttached();
  const parts = [looking, contextText() ?? "", attached ? attachedSentence(attached) : ""].filter(Boolean);
  return parts.length ? parts.join("\n\n") : undefined;
}
