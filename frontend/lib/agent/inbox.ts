import { API } from "../api";
import { getToken } from "../auth/session";
import { AgentRefused } from "./client";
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
  /** Why the change can no longer be made (its passage was edited since, its post is gone); only Discard is left. */
  out_of_date?: string;
};

export async function listInbox(signal?: AbortSignal): Promise<Waiting[]> {
  const res = await fetch(`${API}/api/admin/agent/inbox`, {
    headers: { authorization: `Bearer ${getToken() ?? ""}` },
    cache: "no-store",
    signal,
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new AgentRefused(res.status, body?.error ?? "The inbox couldn't be loaded. Try again in a moment.");
  }
  return (await res.json()) as Waiting[];
}

/** The kind column of the board: what sort of change it is, from the tool's own name. */
export function kindOf(tool: string): string {
  const [pack, verb = ""] = tool.split(".");
  if (pack === "docs") return verb === "replace_text" ? "edit" : verb === "duplicate" ? "draft" : "post";
  if (pack === "settings" || pack === "grammar") return "setting";
  if (pack === "ideas" || pack === "series" || pack === "tags" || pack === "glossary" || pack === "redirects") return pack;
  if (pack === "reviews") return "review";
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

export function rowsOf(items: Waiting[]): InboxRow[] {
  return items.map((item) => ({
    ...item,
    kind: kindOf(item.tool),
    subject: subjectOf(item.args),
    words: describeCall({ id: item.call, tool: item.tool, args: item.args }),
  }));
}
