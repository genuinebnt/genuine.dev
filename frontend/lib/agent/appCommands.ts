import type { ActionCommand } from "../actions/commands";
import type { Command as PaletteCommand } from "../search/palette";
import type { Command } from "./composer";

/** A label as one word to type: "Settings · Topics" is `settings-topics`. */
const typed = (label: string) =>
  label
    .toLowerCase()
    .replace(/^go to /, "")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const hintOf = ({ label, sub }: { label: string; sub?: string }) => (sub ? `${label} · ${sub}` : label);

/** The chat's own actions, under the short names they are known by: `/pause`, `/new`. */
export const chatCommands = (actions: readonly ActionCommand[]): Command[] =>
  actions.filter(({ of }) => of === "chat").map((action) => ({ name: action.id, hint: hintOf(action), keywords: action.keywords?.join(" "), does: "call", run: action.run }));

/** Everything ⌘K can do, as commands to type in the chat. Left out is what only makes sense inside ⌘K, and what opens the chat you are in. */
export const appCommands = (palette: readonly PaletteCommand[]): Command[] =>
  palette
    .filter(({ id, stays }) => !stays && !id.startsWith("chat-") && id !== "assistant-open")
    .map((command) => ({ name: typed(command.label), hint: hintOf(command), keywords: command.keywords?.join(" "), does: "call", run: command.run }));
