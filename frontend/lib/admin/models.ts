import { authed } from "./client";
import type { AiProviderKind, OfferedModel } from "./client";

/** Wire shapes of `/api/admin/ai/models` and `/api/admin/agent/swarm` (backend `api/ai/extra_models.rs`, `api/agent.rs`). */
export type ModelTier = "fast" | "balanced" | "deep";

export interface ExtraModelView {
  route: string;
  provider: AiProviderKind;
  model: string | null;
  /** What will be asked for: the name typed, or the provider's default for the tier. */
  model_in_use: string | null;
  tier: ModelTier;
  api_key_masked: string | null;
  base_url: string | null;
}

/** What is sent for one model. A key left out keeps the stored one. */
export interface ExtraModelUpdate {
  route: string;
  provider: AiProviderKind;
  model: string | null;
  tier: ModelTier;
  api_key?: string;
  base_url: string | null;
}

export interface Swarm {
  /** How many models may sit on a panel; 1 means none. */
  size: number;
  max: number;
  /** The main model and the extras. */
  models: number;
}

/** The route names the built-in models use; an extra model cannot take one. */
export const RESERVED_ROUTES = ["balanced", "fast", "deep"];

/** Where the host knows a default name for a provider's tier (Anthropic); elsewhere the owner must name the model. */
const DEFAULTS: Partial<Record<AiProviderKind, Record<ModelTier, string>>> = {
  anthropic: { fast: "claude-haiku-5-5", balanced: "claude-sonnet-5-5", deep: "claude-opus-5-5" },
};

export function defaultModel(provider: AiProviderKind, tier: ModelTier): string | null {
  return DEFAULTS[provider]?.[tier] ?? null;
}

/** Why a route name cannot be used, in the owner's words, or null when it can. */
export function routeProblem(route: string, existing: string[]): string | null {
  if (!/^[a-z][a-z0-9-]{0,31}$/.test(route)) return "Use lowercase letters, digits and dashes, starting with a letter.";
  if (RESERVED_ROUTES.includes(route)) return `"${route}" is already used by the built-in models.`;
  if (existing.includes(route)) return "A model with this name exists already.";
  return null;
}

/** What is saved for the models already there: everything as it is, with their keys left alone. */
export function keepAll(models: ExtraModelView[]): ExtraModelUpdate[] {
  return models.map((m) => ({ route: m.route, provider: m.provider, model: m.model, tier: m.tier, base_url: m.base_url }));
}

/** Whether a panel could use this size: it needs that many models set up. */
export function sizeNeedsMoreModels(size: number, models: number): boolean {
  return size > 1 && size > models;
}

export const adminExtraModels = async (): Promise<ExtraModelView[]> => (await authed("/api/admin/ai/models")).json();

export const adminPutExtraModels = async (models: ExtraModelUpdate[]): Promise<void> => {
  await authed("/api/admin/ai/models", { method: "PUT", body: JSON.stringify(models) });
};

/** Asks one extra model a one-word question. */
export const adminTestExtraModel = async (route: string): Promise<{ latency_ms: number }> =>
  (await authed(`/api/admin/ai/models/${encodeURIComponent(route)}/test`, { method: "POST" })).json();

export const adminSwarm = async (): Promise<Swarm> => (await authed("/api/admin/agent/swarm")).json();

export const adminPutSwarm = async (size: number): Promise<Swarm> =>
  (await authed("/api/admin/agent/swarm", { method: "PUT", body: JSON.stringify({ size }) })).json();

export interface AgentRoutes {
  /** The owner's choices: agent name to route name. */
  choices: Record<string, string>;
  /** The model each agent tries first when its own fails: agent name to route name. */
  fallbacks: Record<string, string>;
  agents: string[];
  routes: string[];
  /** The routes the owner switched off for every agent. */
  off: string[];
  /** The agents that ask the next size up for a step when the checker has turned their proposals back twice in a row. */
  escalate: string[];
  /** The models that are on for only some runs: how many in a hundred. */
  shares: Record<string, number>;
}

export const adminAgentRoutes = async (): Promise<AgentRoutes> => (await authed("/api/admin/agent/routes")).json();

export const adminPutAgentRoutes = async (choices: Record<string, string>, fallbacks: Record<string, string>, escalate: string[]): Promise<AgentRoutes> =>
  (await authed("/api/admin/agent/routes", { method: "PUT", body: JSON.stringify({ choices, fallbacks, escalate }) })).json();

/** The agents that move up a size, after `agent` is switched on or off. */
export function withEscalation(escalate: string[], agent: string, on: boolean): string[] {
  const without = escalate.filter((name) => name !== agent);
  return on ? [...without, agent] : without;
}

/** What a provider offers for a key, from the provider's own list. The key is used for the one request and not kept. */
export const adminAvailableModels = async (request: { provider: AiProviderKind; base_url?: string | null; api_key?: string; route?: string }): Promise<OfferedModel[]> =>
  (await authed("/api/admin/agent/models/available", { method: "POST", body: JSON.stringify(request) })).json();

/** Switches one model on or off for every agent; from the next run each uses the next model behind it. */
export const adminSwitchRoute = async (route: string, on: boolean, percent?: number): Promise<void> => {
  await authed(`/api/admin/agent/routes/${encodeURIComponent(route)}/switch`, { method: "POST", body: JSON.stringify({ on, percent }) });
};

/** The choices after `agent` is given `route`; null puts it back on its contract's own model. */
export function withChoice(choices: Record<string, string>, agent: string, route: string | null): Record<string, string> {
  const next = { ...choices };
  if (route === null) delete next[agent];
  else next[agent] = route;
  return next;
}
