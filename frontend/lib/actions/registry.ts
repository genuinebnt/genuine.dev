import { pageActions } from "./app";
import { CHAT_ACTIONS, CHAT_NAMES, type ChatInputs } from "./chat";
import type { ActionCommand, NamesOf } from "./commands";
import type { EditorInputs } from "./editor";
import { invalidInput } from "./schema";
import { currentSurface, type Surfaces } from "./surfaces";
import { AGENT_TIERS, refused, type Action, type ActionResult, type Origin } from "./types";

/** An action and the surface it acts on. The surface's type is checked where the action is written; here it is only passed on. */
export type Entry = { surface: keyof Surfaces; action: Action<never, never> };

const entries = (surface: keyof Surfaces, actions: object): Entry[] => Object.values(actions as Record<string, Action<never, never>>).map((action) => ({ surface, action }));

/** What a surface of its own brings: its actions, and what the assistant is told of it when it looks at the page. */
type Brought<Key extends keyof Surfaces, Inputs> = { actions: object; names: NamesOf<Inputs>; describe: (surface: Surfaces[Key]) => object };
const brought: { editor: Brought<"editor", EditorInputs> | null } = { editor: null };

/**
 * Adds the editor's actions. `lib/actions/editor.ts` calls it when it is loaded, which only the editor does: they work on the open
 * document with the editor's own library, and a page that imports the registry (every page, for the assistant) must not carry it.
 */
export function bringEditor(editor: Brought<"editor", EditorInputs>) {
  brought.editor = editor;
}

const PAGE_ACTIONS = [...entries("page", pageActions({ tools: availableTools, editor: describeEditor })), ...entries("chat", CHAT_ACTIONS)];

/** Every action that can be run now: those of any page and of the chat, and the editor's once it is loaded. */
export const allActions = (): readonly Entry[] => [...PAGE_ACTIONS, ...(brought.editor ? entries("editor", brought.editor.actions) : [])];

/** What goes back to the run: a tool result always has content or says why there is none. */
export type AgentResult = { ok: true; content: unknown; /** The content may hold words the owner did not write. */ outside: boolean } | { ok: false; message: string };

type Inputs = EditorInputs & ChatInputs;
export type ActionId = keyof Inputs;
type Arguments<Input> = Record<string, never> extends Input ? [input?: Input, origin?: Origin] : [input: Input, origin?: Origin];

const find = (id: string) => allActions().find((entry) => entry.action.id === id);

const NO_EDITOR = "Open a document in the editor first.";
/** Why an action cannot be found: the editor that brings it is not open, or there is none by that name. */
const missing = (id: string, none: string) => (id.startsWith("editor.") && !brought.editor ? NO_EDITOR : none);

/** What the assistant is told of the open editor, null when none is open. */
function describeEditor(): object | null {
  const surface = currentSurface("editor");
  return surface && brought.editor ? brought.editor.describe(surface) : null;
}

/** The assistant's tools whose action can run on what is on screen. */
function availableTools(): string[] {
  return allActions().flatMap(({ surface: key, action }) => {
    const surface = currentSurface(key);
    const { agent, enabled } = action as unknown as Action<unknown, unknown>;
    return agent && surface && enabled(surface, {}) === true ? [agent.tool] : [];
  });
}

function perform({ surface: key, action }: Entry, input: unknown, origin: Origin): ActionResult {
  const surface = currentSurface(key);
  if (!surface) return refused(key === "editor" ? NO_EDITOR : "This page cannot do that.");
  const problem = invalidInput(action.input, input);
  if (problem) return refused(problem);
  // The one place a surface and an input meet the action they were written for.
  const typed = action as unknown as Action<unknown, unknown>;
  const enabled = typed.enabled(surface, input as Partial<unknown>);
  if (enabled !== true) return refused(enabled);
  return typed.run(surface, input, origin);
}

/** A person's press: a button, a shortcut or ⌘K. */
export function runAction<Id extends ActionId>(id: Id, ...[input, origin]: Arguments<Inputs[Id]>): ActionResult {
  const found = find(id);
  return found ? perform(found, input ?? {}, origin ?? {}) : refused(missing(id, `There is no action called ${id}.`));
}

/** What can be asked for by name on this screen, for ⌘K and the assistant's `/` menu. An action that cannot run now is left out. */
export function actionCommands(): ActionCommand[] {
  const names = { ...CHAT_NAMES, ...brought.editor?.names } as Record<string, NamesOf<Record<string, unknown>>[string] | undefined>;
  return allActions().flatMap((entry) => {
    const { surface: key, action } = entry;
    const named = names[action.id];
    const surface = currentSurface(key);
    if (key === "page" || !surface || !named || "because" in named) return [];
    const enabled = action.enabled as unknown as Action<unknown, unknown>["enabled"];
    return named
      .filter(({ input = {} }) => enabled(surface, input as object) === true)
      .map(({ input = {}, ...said }) => ({ ...said, of: key, run: () => void perform(entry, input, {}) }));
  });
}

/**
 * The assistant's call. Only an action with a tool, in a tier the assistant may run, is run; the others are refused here as
 * well as never being offered to the model. A preference it changes is said in the editor with a button that puts it back.
 */
export function runAgentAction(id: string, args: unknown): AgentResult {
  const no = (message: string): AgentResult => ({ ok: false, message });
  const found = find(id);
  if (!found) return no(missing(id, `This browser has no action called ${id}.`));
  const { agent, tier } = found.action;
  if (!agent || !AGENT_TIERS.includes(tier)) return no("That action is not one the assistant may run.");
  const input = args ?? {};
  const problem = invalidInput(agent.input ?? found.action.input, input);
  if (problem) return no(problem);
  const result = perform(found, input, {});
  if (!result.ok) return result;
  if (result.undo) currentSurface("editor")?.announce(`Assistant: ${agent.title.toLowerCase()}`, result.undo);
  return { ok: true, content: result.content ?? {}, outside: result.outside ?? false };
}
