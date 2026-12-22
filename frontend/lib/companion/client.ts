import { API } from "../api";
import { takeEvents, type AnswerFailure, type StreamEvent } from "./answer";

export type CompanionState = "off" | "ready" | "paused";

/** Whether the companion can answer right now; "off" when the API can't be reached too, so the AI parts stay hidden. */
export async function fetchCompanionState(): Promise<CompanionState> {
  try {
    const res = await fetch(`${API}/api/agent/guest/status`, { cache: "no-store" });
    if (!res.ok) return "off";
    return ((await res.json()) as { state: CompanionState }).state;
  } catch {
    return "off";
  }
}

/** What a request is about: a post, a series, or (for a reading path) the whole site. */
export type CompanionRequest = {
  slug?: string;
  /** The series being read, instead of a post. */
  series?: string;
  task: "ask" | "tldr" | "explain" | "path";
  question?: string;
  selection?: string;
  /** Heading text of the section the reader is in. */
  through?: string;
};

/** A refusal before any text: the API's own words for it, and which cause it was. */
export class CompanionRefused extends Error {
  constructor(
    readonly reason: AnswerFailure,
    message: string,
  ) {
    super(message);
  }
}

/** Beyond this "in a minute" would be untrue. */
const LONG_WAIT_SECONDS = 120;

/** One id per tab and visit, so the server can count one sitting's questions. It is random, says nothing about the reader and is not kept. */
let sitting: string | null = null;
const sittingId = () => (sitting ??= crypto.randomUUID());

async function refusal(res: Response): Promise<CompanionRefused> {
  const body = (await res.json().catch(() => null)) as { error?: string; message?: string } | null;
  const message = body?.error ?? body?.message ?? "";
  if (res.status === 403) return new CompanionRefused(/cap|paused/i.test(message) ? "paused" : "off", message);
  if (res.status === 429 && Number(res.headers.get("retry-after") ?? 0) > LONG_WAIT_SECONDS)
    return new CompanionRefused("limited", "That's all the questions for now. Try again later; the posts are all here to read.");
  if (res.status === 429) return new CompanionRefused("limited", "That's a lot of questions at once. Try again in a minute.");
  return new CompanionRefused("failed", "The companion couldn't answer. Try again in a moment.");
}

/** Sends a request to the guests' helper (the companion's engine) and hands each streamed event to `onEvent` as it arrives. Throws [`CompanionRefused`] before the first one. */
export async function streamCompanion(request: CompanionRequest, onEvent: (event: StreamEvent) => void, signal: AbortSignal) {
  const res = await fetch(`${API}/api/agent/guest/ask`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...request, session: sittingId() }),
    signal,
  });
  if (!res.ok || !res.body) throw await refusal(res);
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const { events, rest } = takeEvents(buffer + value);
    buffer = rest;
    events.forEach(onEvent);
  }
}
