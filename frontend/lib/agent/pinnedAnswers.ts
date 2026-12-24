/** Questions pinned to the admin home with their newest answer (AGENT-PLAN §67). One is asked again only when the owner presses for it. */

import { authed } from "../admin/client";
import { createListeners } from "../listeners";
import { failureWords } from "../failureWords";
import { showToast } from "../toast";
import { ago } from "./time";

export type PinnedAnswer = {
  /** The turn that was pinned, which names the card. */
  run_id: string;
  thread_id: string;
  prompt: string;
  /** The start of the newest finished answer, in Markdown. */
  answer: string;
  answered_at: string;
  /** It was asked again and the answer is not here yet. */
  asking: boolean;
  /** Its conversation is paused: a question asked again waits until the owner goes on with it. */
  paused: boolean;
  /** Why there is no newer answer, when it was asked again and got none. */
  problem: string | null;
};

const ROUTE = "/api/admin/agent/pinned";

const changes = createListeners();
/** Hears of a card pinned or taken off anywhere on the page. */
export const onPinnedAnswers = changes.subscribe;

export async function getPinnedAnswers(): Promise<PinnedAnswer[]> {
  return (await (await authed(ROUTE)).json()) as PinnedAnswer[];
}

export async function unpinAnswer(run: string): Promise<void> {
  await authed(`${ROUTE}/${run}`, { method: "DELETE" });
}

/** Asks the question again. It waits its turn with the owner's other messages. */
export async function askPinnedAgain(run: string): Promise<void> {
  await authed(`${ROUTE}/${run}/ask`, { method: "POST" });
}

/** Pins the answer of `run` to the admin home and says so. */
export async function pinAnswer(run: string): Promise<void> {
  try {
    const pinned = (await (await authed(ROUTE, { method: "POST", body: JSON.stringify({ run }) })).json()) as { run: string; added: boolean };
    changes.tell();
    if (!pinned.added) return void showToast({ text: "Already pinned to your home" });
    const takeOff = () => void unpinAnswer(pinned.run).then(changes.tell, (error: unknown) => showToast({ tone: "error", text: failureWords(error, "The card could not be taken off. Try again on your home.") }));
    showToast({ tone: "ok", text: "Pinned to your home", detail: "Ask it again there whenever you like", action: { label: "Undo", run: takeOff } });
  } catch (error) {
    showToast({ tone: "error", text: failureWords(error, "The answer could not be pinned. Try again.") });
  }
}

/** The grey line under a pinned answer. */
export function pinnedMeta({ asking, paused, problem, answered_at }: PinnedAnswer, now: number = Date.now()): string {
  if (asking) return paused ? "waits, the conversation is paused" : "being asked again";
  return problem ? `answer from ${ago(answered_at, now)}` : `answered ${ago(answered_at, now)}`;
}
