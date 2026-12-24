/**
 * What a person calls an action, for the places where actions are found by name: ⌘K and the assistant's `/` menu
 * (docs/AGENT-PLAN.md §41). Both list the same commands, so neither offers something the other lacks.
 */
export type Named<Input> = {
  /** Kept when a command is renamed: what the owner pinned and used most in ⌘K is remembered by it. */
  id: string;
  label: string;
  sub?: string;
  keywords?: string[];
  /** The keys that do the same. */
  keys?: string;
  /** Listed in ⌘K before anything is typed; the others wait for a search. */
  listed?: true;
  /** What the action is run with. Left out for one that takes nothing. */
  input?: Input;
};

/** Why an action has no name of its own: what it needs beside a name, or the action that offers the same. */
export type Unnamed = { because: string };

/** The names of every action of a surface, or why it has none: leaving one out does not compile. */
export type NamesOf<Inputs> = { [Id in keyof Inputs]: readonly Named<Inputs[Id]>[] | Unnamed };

/** A command that can be run now, on what is on screen. */
export type ActionCommand = Omit<Named<never>, "input"> & { of: "editor" | "chat"; run: () => void };
