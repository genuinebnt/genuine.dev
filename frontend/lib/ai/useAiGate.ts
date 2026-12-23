"use client";

import { useCallback, useEffect, useState } from "react";
import { authed, type AiFeature } from "../admin/client";
import type { Reads } from "../agent/files";
import { fetchCompanionState } from "../companion/client";
import { budgetHint, reasonFor, settingsFor, stateOf, type AiAvailability, type AiState } from "./gate";
import { createListeners } from "../listeners";

const FRESH_FOR_MS = 30_000;

let cached: { at: number; value: AiAvailability | null } | null = null;
let inflight: Promise<AiAvailability | null> | null = null;
const listeners = createListeners<[AiAvailability | null]>();

async function load(): Promise<AiAvailability | null> {
  try {
    const res = await authed("/api/admin/ai/availability");
    return res.ok ? ((await res.json()) as AiAvailability) : null;
  } catch {
    return null;
  }
}

function fetchAvailability(force: boolean): Promise<AiAvailability | null> {
  if (!force && cached && Date.now() - cached.at < FRESH_FOR_MS) return Promise.resolve(cached.value);
  inflight ??= load().then((value) => {
    cached = { at: Date.now(), value };
    inflight = null;
    listeners.tell(value);
    return value;
  });
  return inflight;
}

/** Drops what was learned, so every control re-asks. Call it after Settings → AI saves or a call is refused. */
export function refreshAiGate(): Promise<unknown> {
  return fetchAvailability(true);
}

export interface AiGate {
  state: AiState;
  ready: boolean;
  model: string | null;
  /** Why the feature cannot be used, null while it can (or while still checking). */
  reason: string | null;
  /** The place in Settings → AI where that is changed. */
  settings: string;
  /** "$1.20 of $10 used this month", for the cost hint. */
  budget: string | null;
  /** The owner's "Send only the selected block": the server strips the draft from every ask about a selection. */
  selectionOnly: boolean;
  /** Whether the same setting also keeps back the section a figure or a code block stands in. */
  hidesSection: boolean;
  /** Whether the model behind the editor's tools can be shown a picture. */
  seesPictures: boolean;
  /** What the assistant's model is shown of an attached file; null until the server has said. */
  reads: Reads | null;
  /** Who writes down the owner's speech; null when nobody does, undefined until the server has said. */
  listener: string | null | undefined;
}

/**
 * The one answer to "may this place offer AI?" for the signed-in owner: a key resolves, the
 * feature's switch is on and the month's cap has room. Every Ask AI control reads it, so a
 * rule changed in Settings → AI changes all of them together. `enabled: false` (signed out)
 * skips the lookup and reports "checking".
 */
export function useAiGate(feature: AiFeature, enabled = true): AiGate {
  const [answer, setAnswer] = useState<{ value: AiAvailability | null } | null>(cached ? { value: cached.value } : null);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const listener = (value: AiAvailability | null) => {
      if (alive) setAnswer({ value });
    };
    const leave = listeners.subscribe(listener);
    void fetchAvailability(false).then(listener);
    const onFocus = () => void fetchAvailability(false);
    window.addEventListener("focus", onFocus);
    return () => {
      alive = false;
      leave();
      window.removeEventListener("focus", onFocus);
    };
  }, [enabled]);

  const availability = answer?.value ?? null;
  const state = enabled ? stateOf(availability, answer !== null, feature) : "checking";
  return {
    state,
    ready: state === "ready",
    model: availability?.model || null,
    reason: reasonFor(state),
    settings: settingsFor(state),
    budget: budgetHint(availability),
    selectionOnly: availability?.selection_only ?? false,
    hidesSection: (availability?.selection_only && !availability.section_with_block) ?? false,
    seesPictures: availability?.reads?.pictures ?? false,
    reads: availability?.assistant_reads ?? null,
    listener: availability?.listener,
  };
}

/** The reader-side gate: the public companion endpoint, which only ever says off, ready or paused. */
export function useReaderAiGate(): { state: AiState; ready: boolean; reason: string | null } {
  const [state, setState] = useState<AiState>("checking");
  const check = useCallback(() => {
    void fetchCompanionState().then((next) => setState(next === "ready" ? "ready" : next === "paused" ? "cap-reached" : "switched-off"));
  }, []);
  useEffect(check, [check]);
  return { state, ready: state === "ready", reason: state === "cap-reached" ? "AI answers are paused until next month." : null };
}
