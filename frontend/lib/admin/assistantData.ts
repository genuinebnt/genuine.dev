import { plural } from "../plural";
import { saveFile } from "../saveFile";
import { authed } from "./client";

/** How long the assistant's data is kept; null keeps every conversation. */
export type Keeping = { run_detail_days: number; conversation_months: number | null };

export type KeptKind = "conversations" | "runs" | "memories" | "files" | "proposals" | "journal" | "answers" | "tests";
/** How much there is of one kind of data. */
export type Kept = { kind: KeptKind; rows: number; bytes: number; oldest: string | null };

/** What someone outside this server is sent. */
export type Gets = "questions" | "speech" | "passages" | "searches" | "pictures" | "reads" | "tool_calls";
export type Receiver = { name: string; gets: Gets };

export type AssistantData = { keeping: Keeping; kept: Kept[]; conversations_to_delete: number; runs_with_details: number; receivers: Receiver[] };

export const adminAssistantData = async (): Promise<AssistantData> => (await authed("/api/admin/agent/data")).json();

export const adminPutKeeping = async (keeping: Keeping): Promise<void> => {
  await authed("/api/admin/agent/data/keeping", { method: "PUT", body: JSON.stringify(keeping) });
};

/** Hands the browser everything the assistant keeps, as one zip. */
export async function downloadAssistantData(): Promise<void> {
  const res = await authed("/api/admin/agent/data/export");
  saveFile(await res.blob(), `assistant-export-${new Date().toISOString().slice(0, 10)}.zip`);
}

/** Hands the browser the steps of every answer, which the zip leaves out: one JSON object a line. */
export async function downloadAnswerSteps(): Promise<void> {
  const res = await authed("/api/admin/agent/data/steps");
  saveFile(await res.blob(), `assistant-steps-${new Date().toISOString().slice(0, 10)}.jsonl`);
}

/** Moves every conversation to Deleted; `deleted_at` is what brings the same ones back. */
export const adminDeleteConversations = async (): Promise<{ conversations: number; deleted_at: string }> =>
  (await authed("/api/admin/agent/data/conversations/delete", { method: "POST" })).json();

export const adminRestoreConversations = async (deletedAt: string): Promise<void> => {
  await authed("/api/admin/agent/data/conversations/restore", { method: "POST", body: JSON.stringify({ deleted_at: deletedAt }) });
};

/** Deletes the steps of every finished answer for good. */
export const adminDeleteRunSteps = async (): Promise<{ steps: number }> => (await authed("/api/admin/agent/data/runs/delete", { method: "POST" })).json();

/** What each kind is called, and what is in it. */
export const KEPT_WORDS: Record<KeptKind, { label: string; help: string }> = {
  conversations: { label: "Conversations", help: "Your questions and its answers" },
  runs: { label: "Steps of each answer", help: "What it read, tried and got back" },
  memories: { label: "Notes", help: "What you asked it to remember" },
  files: { label: "Files you attached", help: "In the conversations they were sent in" },
  proposals: { label: "Suggestions", help: "Waiting, accepted and rejected" },
  journal: { label: "Changes it made", help: "What Undo needs to take one back" },
  answers: { label: "Answers for readers", help: "Kept a while, so the same question isn’t paid for twice" },
  tests: { label: "Answers saved as tests", help: "Until you delete them" },
};

/** What each receiver is sent, and the part of the site that sends it. */
export const GETS_WORDS: Record<Gets, { what: string; when: string }> = {
  questions: { what: "Your question and the passages it is about", when: "answers" },
  speech: { what: "What you say into the microphone", when: "microphone" },
  passages: { what: "Your posts and notes, to find them by meaning", when: "search" },
  searches: { what: "The words it searches for", when: "web" },
  pictures: { what: "What a picture should show", when: "pictures" },
  tool_calls: { what: "What your assistant asks its tools", when: "connected server" },
  reads: { what: "What this program asks to read, with the token you gave it", when: "your program" },
};

export type Choice = { value: string; label: string };
const ALWAYS = "always";

/** The keep times offered; one stored by other means stays among them, so the control never shows nothing. */
function offered(usual: number[], current: number | null, unit: string): Choice[] {
  const numbers = current === null || usual.includes(current) ? usual : [...usual, current].sort((a, b) => b - a);
  return numbers.map((n) => ({ value: String(n), label: plural(n, unit) }));
}

export const monthChoices = (current: number | null): Choice[] => [{ value: ALWAYS, label: "Always" }, ...offered([12, 6], current, "month")];
export const dayChoices = (current: number): Choice[] => offered([7, 30, 90], current, "day").sort((a, b) => Number(a.value) - Number(b.value));

export const monthsOf = (choice: string): number | null => (choice === ALWAYS ? null : Number(choice));
export const choiceOf = (months: number | null): string => (months === null ? ALWAYS : String(months));
