/**
 * The assistant's stream as the server sends it: one JSON line per frame. These types follow
 * `backend/crates/agent-core/contract/agent-wire.schema.json`; `wire.test.ts` fails when the contract and this file disagree.
 */

export const CONTRACT_VERSION = "0.14.0";

/** Why a run is waiting before it goes on. */
export type WaitReason = "retrying" | "rate_limited" | "circuit_open";

export type Site = "server" | "client";

export type ToolCall = { id: string; tool: string; args: unknown };

/** One thing the checker found wrong with a proposal. */
export type Finding = { rule: string; detail: string };

export type Effect =
  | { effect: "call_model"; step: number; nudge?: unknown }
  | { effect: "run_tool"; call: ToolCall; site: Site }
  | { effect: "request_owner"; call: ToolCall }
  | { effect: "report_denied"; call: ToolCall; reason: string }
  | { effect: "suspend" }
  | { effect: "hold" }
  | { effect: "release" }
  | { effect: "stop"; reason: unknown }
  | { effect: "finish" }
  | { effect: "fail"; class: string };

export type StopReason = { rule: string; [more: string]: unknown };

export type Failure = { kind: "stopped"; reason: StopReason } | { kind: "model"; class: string };

export type RunState =
  | { state: "queued" | "running" | "awaiting_client_tool" | "awaiting_owner" | "budget_stopped" | "paused" | "done" | "cancelled" }
  | ({ state: "failed" } & Failure);

export type Usage = { input_tokens: number; output_tokens: number; cost_micros: number; cache_read_tokens?: number };

/** `worked_ms` is how long it worked, waits for the owner left out; absent in runs recorded before it was kept. */
export type Run = { id: string; state: RunState; steps: number; usage: Usage; worked_ms?: number; [more: string]: unknown };

export type Frame =
  | { t: "started"; run: string; contract: string }
  | { t: "text"; text: string }
  | { t: "composing"; tool: string; call: number; json: string; first?: boolean }
  | { t: "effect"; effect: Effect }
  | { t: "progress"; call: string; note: string; done?: number; total?: number }
  | { t: "partial"; call: string; content: unknown }
  | { t: "heartbeat"; call: string; note?: string; done?: number; total?: number }
  | { t: "tool_done"; call: string; ok: boolean; ms: number }
  | { t: "checking"; call: string }
  | { t: "checked"; call: string; findings: Finding[] }
  | { t: "waiting"; why: WaitReason; ms: number }
  | { t: "answering"; model: string }
  | { t: "finished"; run: Run }
  | { t: "failed"; message: string };

/** Every value the contract allows for a frame's `t`, an effect's `effect` and a run state's `state`. */
export const FRAME_KINDS = ["started", "text", "composing", "effect", "progress", "partial", "heartbeat", "tool_done", "checking", "checked", "waiting", "answering", "finished", "failed"] as const;
export const EFFECT_KINDS = [
  "call_model",
  "run_tool",
  "request_owner",
  "report_denied",
  "suspend",
  "hold",
  "release",
  "stop",
  "finish",
  "fail",
] as const;
export const RUN_STATES = [
  "queued",
  "running",
  "awaiting_client_tool",
  "awaiting_owner",
  "budget_stopped",
  "paused",
  "done",
  "failed",
  "cancelled",
] as const;
