// The one panel that opens an answer a card is too small for (board 39, M419-M425). A card publishes what it holds under its own
// id (the question, the answer as it streams, how to ask a follow-up) and asks for the panel; the panel, mounted once in the root
// layout, draws whichever card is open. Cards keep the answer, so closing the panel loses nothing, and a panel never opens by itself.

import { useSyncExternalStore } from "react";
import type { Heading } from "../api";
import type { LinkPolicy } from "../agent/answer";
import type { AnswerState } from "../companion/answer";

/** What a card hands the panel to draw. `tone` picks the accent: the reader's accent, or the owner's violet. */
export type PanelSession = {
  id: string;
  /** The card's title, for the panel header and its accessible name ("Ask this post"). */
  about: string;
  question: string;
  answer: AnswerState;
  headings: Heading[];
  links: LinkPolicy;
  tone: "acc" | "vio";
  /** Asks a follow-up through the same card, replacing the answer. */
  follow: (text: string) => void;
  stop: () => void;
};

export type PanelSnapshot = { open: boolean; session: PanelSession | null };

const sessions = new Map<string, PanelSession>();
let openId: string | null = null;
let opener: HTMLElement | null = null;
let snapshot: PanelSnapshot = { open: false, session: null };
const listeners = new Set<() => void>();

function refresh() {
  const session = openId ? (sessions.get(openId) ?? null) : null;
  snapshot = { open: session !== null, session };
  listeners.forEach((listener) => listener());
}

/** A card keeps the panel's copy of its answer current while it streams. */
export function publishAnswer(session: PanelSession) {
  sessions.set(session.id, session);
  if (openId === session.id) refresh();
}

/** A card going away takes its answer with it and closes the panel if that card was open. */
export function withdrawAnswer(id: string) {
  sessions.delete(id);
  if (openId === id) {
    openId = null;
    opener = null;
    refresh();
  }
}

/** Opens the panel on a card's answer; `from` is the Open button that gets the focus back when the panel closes. */
export function openAnswer(id: string, from: HTMLElement | null) {
  if (!sessions.has(id)) return;
  openId = id;
  opener = from;
  refresh();
}

export function closeAnswer() {
  if (!openId) return;
  const back = opener;
  openId = null;
  opener = null;
  refresh();
  back?.focus({ preventScroll: true });
}

export function isAnswerOpen(id: string): boolean {
  return openId === id;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const SERVER_SNAPSHOT: PanelSnapshot = { open: false, session: null };

export function useAnswerPanel(): PanelSnapshot {
  return useSyncExternalStore(subscribe, () => snapshot, () => SERVER_SNAPSHOT);
}
