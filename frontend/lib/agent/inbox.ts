import { ownerFetch } from "../auth/session";
import type { Source } from "./basedOn";
import { AgentRefused, decideCall } from "./client";
import { describeCall, type CallDescription } from "./memory";

/** One change the assistant asked the owner to allow that nobody has answered yet (docs/AGENT-PLAN.md §21, board "Inbox"). */
export type Waiting = {
  run: string;
  call: string;
  tool: string;
  args: Record<string, unknown>;
  asked_at: string;
  /** The saved routine whose run asked, when it was not a conversation. */
  routine?: string;
  /** An edit to a post that is live or scheduled: accepting it stages the edit in the editor and saves nothing. */
  stages?: boolean;
  /** Set when the change was left in the inbox rather than asked by a run's card (a routine, Claude Desktop): it is answered through the proposals routes. */
  proposal?: { id: string; source: string };
  /** Why the change can no longer be made (its passage was edited since, its post is gone); only Discard is left. */
  out_of_date?: string;
  /** What it was based on that the owner did not write; the inbox page's list alone carries it. */
  based_on?: Source[];
};

export async function listInbox(signal?: AbortSignal): Promise<Waiting[]> {
  const res = await ownerFetch("/api/admin/agent/inbox", {
    cache: "no-store",
    signal,
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new AgentRefused(res.status, body?.error ?? "The inbox couldn't be loaded. Try again in a moment.");
  }
  return (await res.json()) as Waiting[];
}

/** Where a stored proposal was left from, in the words the row shows. */
export function sourceWords(source: string, tool = ""): string {
  if (tool.startsWith("glossary.") && source === "publishing") return "found in a published page";
  if (source === "background") return "left by a background run";
  if (source === "mcp") return "left by an outside client";
  if (source === "publishing") return "found when a post was published";
  return "";
}

/** The owner's answer to a stored proposal: accepting makes the change (or stages it for a live post), rejecting drops it. */
export async function answerProposal(id: string, approve: boolean): Promise<void> {
  const res = await ownerFetch(`/api/admin/agent/proposals/${encodeURIComponent(id)}/${approve ? "accept" : "reject"}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    cache: "no-store",
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string; message?: string } | null;
    throw new AgentRefused(res.status, body?.error ?? body?.message ?? "That change couldn't be saved. Try again in a moment.");
  }
}

/**
 * Sends the owner's answer to where the change is waiting: a run's card is answered to its run, a stored proposal to the proposals
 * routes. `words` replace the assistant's in a run's change; a stored proposal takes none.
 */
export const sendAnswer = ({ run, call, proposal }: Pick<Waiting, "run" | "call" | "proposal">, approve: boolean, words?: string): Promise<void> =>
  proposal ? answerProposal(proposal.id, approve) : decideCall(run, call, approve, words);

/** The kind column of the board: what sort of change it is, from the tool's own name. */
export function kindOf(tool: string): string {
  const [pack, verb = ""] = tool.split(".");
  if (pack === "docs") return verb === "replace_text" || verb === "append_text" ? "edit" : verb === "duplicate" ? "draft" : "post";
  if (pack === "settings" || pack === "grammar") return "setting";
  if (pack === "ideas" || pack === "series" || pack === "tags" || pack === "glossary" || pack === "redirects") return pack;
  if (pack === "reviews") return "review";
  if (pack === "servers") return "server";
  return pack;
}

/** The post a change is about, when its arguments name one. */
export function subjectOf(args: Record<string, unknown>): string {
  for (const key of ["slug", "series", "name", "term", "from", "word", "rule"]) {
    const value = args[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

export type InboxRow = Waiting & { kind: string; subject: string; words: CallDescription };

/** A link suggestion left on publish, said as what it does: which words would link where. */
function linkWords(args: Record<string, unknown>, words: CallDescription): CallDescription {
  const replacement = typeof args.replacement === "string" ? args.replacement : "";
  const link = /\[\[([^\]|]+)\|([^\]]+)\]\]/.exec(replacement);
  if (!link) return words;
  const quote = typeof args.quote === "string" ? args.quote : "";
  return { ...words, title: `Link “${link[2]}” to ${link[1]}`, detail: `${quote}\n→ ${replacement}` };
}

export function rowsOf(items: Waiting[]): InboxRow[] {
  return items.map((item) => {
    const words = describeCall({ id: item.call, tool: item.tool, args: item.args });
    const links = item.proposal?.source === "publishing" && item.tool === "docs.replace_text";
    return {
      ...item,
      kind: links ? "links" : kindOf(item.tool),
      subject: subjectOf(item.args),
      words: links ? linkWords(item.args, words) : words,
    };
  });
}
