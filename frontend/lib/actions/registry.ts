import { pageActions } from "./app";
import { EDITOR_ACTIONS } from "./editor";
import { invalidInput } from "./schema";
import { currentSurface, type Surfaces } from "./surfaces";
import { AGENT_TIERS, refused, type Action, type ActionResult, type Origin } from "./types";

/** An action and the surface it acts on. The surface's type is checked where the action is written; here it is only passed on. */
export type Entry = { surface: keyof Surfaces; action: Action<never, never> };

const entries = (surface: keyof Surfaces, actions: object): Entry[] => Object.values(actions as Record<string, Action<never, never>>).map((action) => ({ surface, action }));

/** Every action there is. */
export const ACTIONS: readonly Entry[] = [...entries("page", pageActions(availableTools)), ...entries("editor", EDITOR_ACTIONS)];

/** What goes back to the run: a tool result always has content or says why there is none. */
export type AgentResult = { ok: true; content: unknown; /** The content may hold words the owner did not write. */ outside: boolean } | { ok: false; message: string };

type InputOf<A> = A extends { run: (surface: never, input: infer Input, origin: never) => unknown } ? Input : never;
type EditorInputs = { [Key in keyof typeof EDITOR_ACTIONS as `editor.${Key}`]: InputOf<(typeof EDITOR_ACTIONS)[Key]> };
export type EditorActionId = keyof EditorInputs;
type Arguments<Input> = Record<string, never> extends Input ? [input?: Input, origin?: Origin] : [input: Input, origin?: Origin];

const find = (id: string) => ACTIONS.find((entry) => entry.action.id === id);

/** The assistant's tools whose action can run on what is on screen. */
function availableTools(): string[] {
  return ACTIONS.flatMap(({ surface: key, action }) => {
    const surface = currentSurface(key);
    const { agent, enabled } = action as unknown as Action<unknown, unknown>;
    return agent && surface && enabled(surface, {}) === true ? [agent.tool] : [];
  });
}

function perform({ surface: key, action }: Entry, input: unknown, origin: Origin): ActionResult {
  const surface = currentSurface(key);
  if (!surface) return refused(key === "editor" ? "Open a document in the editor first." : "This page cannot do that.");
  const problem = invalidInput(action.input, input);
  if (problem) return refused(problem);
  // The one place a surface and an input meet the action they were written for.
  const typed = action as unknown as Action<unknown, unknown>;
  const enabled = typed.enabled(surface, input as Partial<unknown>);
  if (enabled !== true) return refused(enabled);
  return typed.run(surface, input, origin);
}

/** A person's press: a button, a shortcut or ⌘K. */
export function runAction<Id extends EditorActionId>(id: Id, ...[input, origin]: Arguments<EditorInputs[Id]>): ActionResult {
  const found = find(id);
  return found ? perform(found, input ?? {}, origin ?? {}) : refused(`There is no action called ${id}.`);
}

/**
 * The assistant's call. Only an action with a tool, in a tier the assistant may run, is run; the others are refused here as
 * well as never being offered to the model. A preference it changes is said in the editor with a button that puts it back.
 */
export function runAgentAction(id: string, args: unknown): AgentResult {
  const no = (message: string): AgentResult => ({ ok: false, message });
  const found = find(id);
  if (!found) return no(`This browser has no action called ${id}.`);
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
