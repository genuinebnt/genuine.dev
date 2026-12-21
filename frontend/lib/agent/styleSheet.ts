import { API } from "../api";
import { getToken } from "../auth/session";
import { AgentRefused } from "./client";

/** The longest the sheet may be, in bytes; the server holds the same number. */
export const MAX_SHEET_BYTES = 2048;

const headers = () => ({ "content-type": "application/json", authorization: `Bearer ${getToken() ?? ""}` });

async function check(res: Response, failure: string): Promise<Response> {
  if (res.ok) return res;
  const body = (await res.json().catch(() => null)) as { error?: string } | null;
  throw new AgentRefused(res.status, body?.error ?? failure);
}

export async function loadStyleSheet(signal?: AbortSignal): Promise<string> {
  const res = await check(await fetch(`${API}/api/admin/agent/style-sheet`, { headers: headers(), cache: "no-store", signal }), "The style sheet couldn’t be loaded. Try again in a moment.");
  return ((await res.json()) as { text: string }).text;
}

export async function saveStyleSheet(text: string): Promise<string> {
  const res = await check(await fetch(`${API}/api/admin/agent/style-sheet`, { method: "PUT", headers: headers(), body: JSON.stringify({ text }) }), "The style sheet didn’t save. Try again in a moment.");
  return ((await res.json()) as { text: string }).text;
}

/** One proposed line of the sheet and how many posts it rests on. */
export type VoiceLine = { text: string; evidence: string };

/** What reading the posts found (`POST /api/admin/agent/voice/read`). */
export type Voice = {
  posts: number;
  words: number;
  too_few: boolean;
  sentence: { low: number; middle: number; high: number } | null;
  first_person_percent: number;
  hedge_percent: number;
  spelled_one_way: { word: string; posts: number }[];
  never_written: string[];
  code_early_posts: number;
  lines: VoiceLine[];
};

export async function readVoice(): Promise<{ voice: Voice; sheet: string }> {
  const res = await check(await fetch(`${API}/api/admin/agent/voice/read`, { method: "POST", headers: headers() }), "Your posts couldn’t be read. Try again in a moment.");
  return (await res.json()) as { voice: Voice; sheet: string };
}

/** Bytes the sheet takes on the server (UTF-8). */
export function sheetBytes(text: string): number {
  return new TextEncoder().encode(text).length;
}

/** "0.3 KB of 2 KB", as the board's meter says it. */
export function sheetSize(text: string): string {
  const kb = sheetBytes(text) / 1024;
  return `${kb < 0.1 && kb > 0 ? "0.1" : kb.toFixed(1)} KB of 2 KB`;
}

/** The meter's fill, 0 to 100. */
export function sheetFill(text: string): number {
  return Math.min(100, Math.round((sheetBytes(text) / MAX_SHEET_BYTES) * 100));
}

/** Adds `line` to the end of the sheet unless it is already there. */
export function addLine(sheet: string, line: string): string {
  const lines = sheet.split("\n").map((l) => l.trim());
  if (lines.includes(line)) return sheet;
  return sheet.trim() ? `${sheet.trimEnd()}\n${line}` : line;
}

/** What to say about what was measured, one sentence. */
export function voiceSummary(voice: Voice): string {
  if (voice.too_few) return `You have ${voice.posts} published ${voice.posts === 1 ? "post" : "posts"}. Your voice needs at least 3 to measure; write the sheet by hand, or come back after the next post.`;
  const s = voice.sentence;
  const range = s ? `Sentences run about ${s.middle} words (usually ${s.low} to ${s.high}). ` : "";
  return `${range}Read ${voice.posts} posts, ${voice.words.toLocaleString("en")} words. Only these numbers are kept, never the text.`;
}
