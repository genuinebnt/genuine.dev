import { ownerFetch } from "../../auth/session";
import { AgentRefused } from "../client";
import type { ToolCall } from "../wire";

/** The words of a post a suggestion can change. */
export type Words = { title: string; summary: string; tags: string[]; body: string };

/** A suggestion as the server is asked about it: `keep` says whether it is in the text that comes back. */
export type Suggested = { id: string; tool: string; args: unknown; keep: boolean };

/** Where a change stands. `from` and `to` are offsets in the finished body (or 0 and the length for the other parts). */
export type Place = {
  change: string;
  part: "title" | "summary" | "tags" | "body";
  was: string;
  now: string;
  /** The change corrects typing slips and nothing else, by the server's dictionary. */
  spelling: boolean;
  from: number;
  to: number;
  /** The whole blocks around the place. */
  block?: [number, number];
};

/** A change that is not in the text: about the same words as `touches`, or impossible for `reason`. */
export type Apart = { change: string; touches?: string; reason?: string };

export type Finished = Words & { places: Place[]; apart: Apart[] };

/** The post with every kept change in it, worked out by the tools themselves; nothing is saved. */
export async function readFinished(document: Words, changes: Suggested[], signal?: AbortSignal): Promise<Finished> {
  const res = await ownerFetch("/api/admin/agent/finished", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ document, changes }),
    cache: "no-store",
    signal,
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new AgentRefused(res.status, body?.error ?? "The finished text couldn't be worked out. Try again in a moment.");
  }
  return (await res.json()) as Finished;
}

/** The tools that change the words of one post, so their changes can be read together in it. The server's copy is `finished.rs`. */
const TEXT_TOOLS = new Set([
  "docs.replace_text",
  "docs.append_text",
  "docs.insert_block",
  "docs.insert_demo",
  "docs.insert_diagram",
  "docs.change_diagram",
  "docs.animate_diagram",
  "docs.move_block",
  "docs.set_directive_args",
  "docs.wrap_in_directive",
  "docs.split_section",
  "docs.set_metadata",
]);

/** The post whose words `call` would change, or `null` when it is about something else. */
export function postOf(call: Pick<ToolCall, "tool" | "args">): string | null {
  const slug = (call.args as { slug?: unknown } | null)?.slug;
  return TEXT_TOOLS.has(call.tool) && typeof slug === "string" && slug.trim() ? slug.trim() : null;
}

/** Fewer than this in one post and the small card says it all. */
export const READ_TOGETHER_FROM = 2;

/** Splits waiting changes into the posts with enough of them to read together and the calls that keep their own card. */
export function groupByPost<T extends Pick<ToolCall, "tool" | "args">>(calls: T[]): { posts: { slug: string; calls: T[] }[]; rest: T[] } {
  const bySlug = new Map<string, T[]>();
  for (const call of calls) {
    const slug = postOf(call);
    if (slug) bySlug.set(slug, [...(bySlug.get(slug) ?? []), call]);
  }
  const posts = [...bySlug].filter(([, own]) => own.length >= READ_TOGETHER_FROM).map(([slug, own]) => ({ slug, calls: own }));
  const together = new Set(posts.flatMap((post) => post.calls));
  return { posts, rest: calls.filter((call) => !together.has(call)) };
}
