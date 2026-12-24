import type { Tier } from "../admin/packs";

/**
 * One thing a person can do in the app (docs/AGENT-PLAN.md §31, docs/AGENT-ARCHITECTURE.md §10). Buttons, shortcuts, ⌘K and the
 * assistant all run the same action, so the assistant can do nothing the UI cannot and the two cannot drift apart.
 *
 * Tiers: T0 looks (nothing saved), T1 changes a draft, T2 changes a preference of this browser or
 * types into a form that the owner saves, T3 is publish-class (readers see
 * it, something is sent or deleted, or it cannot be undone).
 */
export type Property = {
  type?: "string" | "boolean" | "integer" | "object" | "array";
  /** What an array holds; left out, it may hold anything. */
  items?: { type: "string" };
  maxItems?: number;
  enum?: readonly string[];
  description?: string;
};

/** The part of JSON Schema the actions use: an object with named, typed properties and nothing else. */
export type Schema = {
  type: "object";
  properties: Record<string, Property>;
  required?: readonly string[];
  additionalProperties: false;
};

export type ActionResult = { ok: true; content?: unknown; /** The content may hold words the owner did not write. */ outside?: boolean; /** Puts back what a preference change altered. */ undo?: () => void; /** For work that goes on after the press: whether it was done in the end. */ settled?: Promise<boolean> } | { ok: false; message: string };

/** Where a person's press came from, for the menus and popovers that open beside it. The assistant has none. */
export type Origin = { anchor?: HTMLElement };

/** How the assistant's tool for an action is described to the model. */
export type AgentTool = {
  tool: string;
  title: string;
  description: string;
  /** The tool's own arguments when it takes fewer than the action does. */
  input?: Schema;
};

type Common<Surface, Input> = {
  id: string;
  input: Schema;
  /** True when it can run now, else why not, in words for the assistant. */
  enabled: (surface: Surface, input: Partial<Input>) => true | string;
  run: (surface: Surface, input: Input, origin: Origin) => ActionResult;
};

/**
 * Only a look (T0) or what stays in this browser (T2: a preference, a form nobody saved yet) may have an assistant tool. A draft edit (T1) reaches the assistant
 * through the server's `docs.*` tools, which journal it with Undo; a publish-class action (T3) is the owner's press.
 */
export type Exposure = { tier: "T0" | "T2"; agent?: AgentTool } | { tier: "T1" | "T3"; agent?: never };

export type Action<Surface, Input> = Common<Surface, Input> & Exposure;

/** The tiers the assistant may run, the same pair {@link Exposure} allows a tool for. */
export const AGENT_TIERS: readonly Tier[] = ["T0", "T2"];

export const NOTHING: Schema = { type: "object", properties: {}, additionalProperties: false };

export const always = () => true as const;

export const done = (content?: unknown): ActionResult => ({ ok: true, content });
export const refused = (message: string): ActionResult => ({ ok: false, message });
