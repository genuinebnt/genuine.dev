import { ownerFetch } from "../auth/session";
import { AgentRefused } from "./client";
import { formatDateTime } from "../dates";
import { failureWords } from "../failureWords";
import { plural } from "../plural";

/** What one side of a change holds: the words of a passage, or an idea's fields (`null` when the idea did not exist). */
export type JournalSide = {
  text?: string;
  idea?: IdeaFields | null;
  term?: { term: string; definition: string } | null;
  redirect?: { from: string; to: string } | null;
  server?: { title: string; url: string } | null;
  series?: SeriesFields | null;
  /** Drafts a tool made: what each held when made, and what redo needs to make them again. */
  drafts?: { made: { slug: string; title: string }[]; again: Record<string, unknown> };
  change_note?: { slug: string; note: string; date: string } | null;
  social?: { layout: string; title?: string; quote?: string } | null;
  link?: { slug: string; access: string; expires: string } | null;
  /** The fields `docs.set_metadata` changed (only those); `tag_list` is the whole list, `alts` the images' alt texts by address. */
  title?: string;
  summary?: string;
  tag_list?: string[];
  alts?: { src: string; alt: string }[];
  /** A change of series parts: where each post it touched sat (`series` is `null` for a post in none). */
  placements?: { document: string; series: string | null; part: number | null; label: string | null }[];
  /** A tag cleanup: the tag lists of the posts it changed, and the alias rows it wrote. */
  tags?: { documents: { id: string; tags: string[] }[]; aliases: { alias: string; tag: string | null }[] };
  /** A word of the owner's dictionary, or one of the checker's rules, and whether it is in or on. */
  grammar?: { word?: string; rule?: string; on: boolean };
  /** A site setting: its whole value (an object, or the list of topics). */
  setting?: unknown;
  /** A document's status, and for a scheduled one the time it goes live. */
  lifecycle?: { status: string; scheduled_at: string | null };
  /** A deleted document as it was (`null` once it is gone). */
  document?: { slug: string; title: string; status: string } | null;
  /** A guestbook note, a reader's comment, a change note and a review link, as moderation left them (`null` once gone). */
  note?: { name: string; body: string; approved: boolean } | null;
  comment?: { name: string; body: string; post_slug: string } | null;
  review_link?: { slug: string; access: string; state: string } | null;
  /** A saved Library view (`null` before it was saved). */
  view?: { name: string; status: string; query: string; sort: string } | null;
  /** A reviewer's comment and whether it is resolved. */
  review_comment?: { slug: string; resolved: boolean } | null;
  /** A draft's due date on the Calendar (`null` when it has none). */
  due?: string | null;
  /** A note the assistant was allowed to remember (`null` before it was kept). */
  memory?: { body: string; always: boolean } | null;
  /** The owner's reply under a reviewer's comment (`null` before it was posted or once withdrawn). */
  reply?: { slug: string; parent: string; anchor: string; body: string } | null;
  /** Notifications the owner's inbox changed: which ones, and whether they are read now. */
  notifications?: { ids: string[]; read: boolean };
  /** Whether the built-in sample content is shown. */
  sample?: { shown: boolean } | null;
  /** An upload removed from the media library, as it was (`null` once it is gone). */
  media?: { url: string; original_name: string; mime: string; byte_size: number } | null;
  /** An operation that left the app (a test mail, a backup, a GitHub sync): the sentence that says what happened. */
  operation?: { said: string };
};
export type SeriesFields = { name: string; description: string; status: string; planned_parts: string[]; outcomes: unknown[]; completion: string };
export type IdeaFields = { title: string; topic: string | null; target_date: string | null; note: string | null };

/** One row of the action journal (docs/AGENT-PLAN.md §56): a change the assistant made, or the undo or redo that followed. */
export type JournalEntry = {
  id: string;
  run_id: string | null;
  /** The call that made it, as the list of waiting changes names it; absent where the owner was not asked. */
  call_id?: string | null;
  actor: string;
  tool: string;
  target_kind: string;
  target_id: string;
  before: JournalSide;
  after: JournalSide;
  state: "applied" | "undone";
  parent_id: string | null;
  created_at: string;
};

/** One change as the "What changed" list shows it. */
export type Change = {
  /** The row an Undo or a Redo is sent for: the newest in the chain. */
  head: string;
  /** Whether the words are in the draft now (Undo is offered) or were taken back (Redo is offered). */
  inEffect: boolean;
  /** A deletion has nowhere to put the words back, so no button is offered. */
  canUndo: boolean;
  label: string;
  slug: string;
  at: string;
  /** The call it was made for, when one waited for the owner. */
  call?: string;
  /** What the first row changed, to tell whether a later change was made on top of it. */
  wrote: Pick<JournalEntry, "target_kind" | "before" | "after">;
};

/** Whether `later` was made on what `change` left behind, so `change` cannot go back while `later` stands. */
export function builtOn(later: Change, change: Change): boolean {
  if (later.slug !== change.slug || later.wrote.target_kind !== change.wrote.target_kind) return false;
  const left = change.wrote.after;
  const found = later.wrote.before;
  if (typeof left.text === "string" || typeof found.text === "string") return Boolean(left.text && found.text && (found.text.includes(left.text) || left.text.includes(found.text)));
  return Object.keys(left).some((field) => field in found);
}

const SHOWN_CHARS = 48;

/** `text` on one line, cut where a label ends. */
export function shorten(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > SHOWN_CHARS ? `${flat.slice(0, SHOWN_CHARS - 1)}…` : flat;
}

const IDEA_PARTS: [keyof IdeaFields, string][] = [
  ["title", "title"],
  ["topic", "topic"],
  ["target_date", "date"],
  ["note", "note"],
];

function ideaLabel(root: JournalEntry): string {
  const now = root.after.idea;
  const was = root.before.idea;
  if (!was && now) return `Added idea “${shorten(now.title)}”`;
  if (was && !now) return `Removed idea “${shorten(was.title)}”`;
  if (was && now) {
    const changed = IDEA_PARTS.filter(([key]) => was[key] !== now[key]).map(([, name]) => name);
    return `Changed the ${changed.join(", ") || "idea"} of “${shorten(now.title)}”`;
  }
  return "Changed an idea";
}

function termLabel(root: JournalEntry): string {
  const now = root.after.term;
  const was = root.before.term;
  if (!was && now) return `Defined “${shorten(now.term)}”`;
  if (was && now && was.term !== now.term) return `Renamed “${shorten(was.term)}” to “${shorten(now.term)}”`;
  if (was && now) return `Changed the definition of “${shorten(now.term)}”`;
  if (was) return `Deleted the term “${shorten(was.term)}”`;
  return "Changed a glossary term";
}

function viewLabel(root: JournalEntry): string {
  const now = root.after.view;
  return `${root.before.view ? "Changed" : "Saved"} the view “${shorten(now?.name ?? root.target_id)}”`;
}

function redirectLabel(root: JournalEntry): string {
  const now = root.after.redirect;
  if (!now && root.before.redirect) return `Removed the redirect from ${shorten(root.before.redirect.from)}`;
  if (!now) return "Changed a redirect";
  return root.before.redirect ? `Changed the redirect from ${shorten(now.from)} to lead to ${shorten(now.to)}` : `Redirected ${shorten(now.from)} to ${shorten(now.to)}`;
}

function tagLabel(root: JournalEntry): string {
  const posts = root.after.tags?.documents.length ?? 0;
  const on = plural(posts, "post");
  if (root.tool === "tags.remove") return `Removed ${root.target_id.split(",").map((tag) => `“${shorten(tag)}”`).join(", ")} from ${on}`;
  return `Merged tags into “${shorten(root.target_id)}” on ${on}`;
}

const SERIES_PARTS: [keyof SeriesFields, string][] = [
  ["description", "description"],
  ["status", "status"],
  ["planned_parts", "planned parts"],
  ["outcomes", "outcomes"],
  ["completion", "completion note"],
];

function seriesLabel(root: JournalEntry): string {
  if (root.tool === "series.set_parts") {
    const moved = root.after.placements?.length ?? 0;
    return `Changed the parts of the series ${shorten(root.target_id)} (${plural(moved, "post")} moved)`;
  }
  const now = root.after.series;
  const was = root.before.series;
  if (!was && now) return `Started the series “${shorten(now.name)}”`;
  if (was && now && was.name !== now.name) return `Renamed the series “${shorten(was.name)}” to “${shorten(now.name)}”`;
  if (was && !now) return `Deleted the series “${shorten(was.name)}”`;
  if (was && now) {
    const changed = SERIES_PARTS.filter(([key]) => JSON.stringify(was[key]) !== JSON.stringify(now[key])).map(([, name]) => name);
    return `Changed the ${changed.join(", ") || "series"} of “${shorten(now.name)}”`;
  }
  return "Changed a series";
}

function postLabel(root: JournalEntry): string {
  if (root.tool === "docs.add_change_note") return `Added the change note “${shorten(root.after.change_note?.note ?? "")}” to ${root.after.change_note?.slug ?? "a post"}`;
  if (root.tool === "docs.set_metadata") {
    const fields = Object.keys(root.after).map((key) => (key === "alts" ? "alt text" : key === "tag_list" ? "tags" : key));
    return `Changed the ${fields.join(", ").replace(/, ([^,]*)$/, " and $1")} of ${root.target_id}`;
  }
  if (root.tool === "docs.set_social") {
    const now = root.after.social;
    return `Set the social card of ${root.target_id}${now ? ` to the ${now.layout} layout` : ""}`;
  }
  const link = root.after.link;
  return `Opened a ${link?.access ?? "review"} link to ${link?.slug ?? "a draft"} for ${link?.expires ?? "a while"}`;
}

function draftsLabel(root: JournalEntry): string {
  const made = root.after.drafts?.made ?? [];
  const first = made[0]?.slug ?? root.target_id;
  if (root.tool === "docs.start_draft") return `Started the draft ${first}`;
  if (root.tool === "docs.duplicate") return `Copied ${String(root.after.drafts?.again.from ?? "a document")} into the draft ${first}`;
  if (root.tool === "ideas.make_draft") return `Made the draft ${first} from an idea`;
  return `Started the series ${root.target_id} from a template (${plural(made.length, "draft")})`;
}

const SETTING_WORDS: Record<string, string> = {
  theme: "the theme",
  fonts: "the fonts",
  layout: "the page widths",
  navigation: "the header",
  profile: "the site profile",
  featured: "the featured articles",
  topics: "a topic",
  writing_goal: "the writing goal",
  digest: "the newsletter digest",
  notice: "the notice above every page",
  search: "the readers' search rules",
};

/** The fields a settings change touched, or the topic it added or changed. */
function settingLabel(root: JournalEntry): string {
  const words = SETTING_WORDS[root.target_id] ?? "a setting";
  const was = root.before.setting;
  const now = root.after.setting;
  if (Array.isArray(now) && Array.isArray(was)) {
    const key = (topic: unknown) => (topic as { key?: string }).key;
    const touched = (now as unknown[]).find((topic) => JSON.stringify(topic) !== JSON.stringify((was as unknown[]).find((old) => key(old) === key(topic))));
    const label = (touched as { label?: string } | undefined)?.label ?? key(touched);
    const added = touched !== undefined && !(was as unknown[]).some((old) => key(old) === key(touched));
    return `${added ? "Added" : "Changed"} the topic “${shorten(label ?? "")}”`;
  }
  const before = (was ?? {}) as Record<string, unknown>;
  const after = (now ?? {}) as Record<string, unknown>;
  const fields = Object.keys(after).filter((field) => JSON.stringify(before[field]) !== JSON.stringify(after[field]));
  return `Changed ${words}${fields.length ? ` (${fields.join(", ").replace(/_/g, " ")})` : ""}`;
}

function grammarLabel(root: JournalEntry): string {
  const now = root.after.grammar;
  if (now?.rule !== undefined) return `Turned the checker rule ${now.rule} ${now.on ? "on" : "off"}`;
  return `${now?.on ? "Added" : "Removed"} “${root.target_id}” ${now?.on ? "to" : "from"} the dictionary`;
}

const when = (iso: string) => formatDateTime(iso, { local: true, year: "always" });

function lifecycleLabel(root: JournalEntry): string {
  if (root.tool === "calendar.move_post" && root.after.lifecycle?.scheduled_at) return `Moved ${root.target_id} to ${when(root.after.lifecycle.scheduled_at)}`;
  if (root.tool === "docs.delete") return `Deleted the document “${shorten(root.before.document?.title ?? root.target_id)}”`;
  const now = root.after.lifecycle;
  if (now?.status === "published") return `Published ${root.target_id}`;
  if (now?.status === "scheduled" && now.scheduled_at) return `Scheduled ${root.target_id} for ${when(now.scheduled_at)}`;
  return `Moved ${root.target_id} back to a draft`;
}

function moderationLabel(root: JournalEntry): string {
  switch (root.tool) {
    case "guestbook.approve":
      return `Approved the note from ${shorten(root.after.note?.name ?? "a visitor")}`;
    case "guestbook.delete":
      return `Deleted the note from ${shorten(root.before.note?.name ?? "a visitor")}: “${shorten(root.before.note?.body ?? "")}”`;
    // The assistant can no longer delete comments, but the journal keeps the ones it did.
    case "comments.delete":
      return `Deleted ${shorten(root.before.comment?.name ?? "a reader")}’s comment on ${root.before.comment?.post_slug ?? "a post"}: “${shorten(root.before.comment?.body ?? "")}”`;
    case "docs.remove_change_note":
      return `Removed the change note “${shorten(root.before.change_note?.note ?? "")}” from ${root.before.change_note?.slug ?? "a post"}`;
    default:
      return `Closed the ${root.before.review_link?.access ?? "review"} link to ${root.before.review_link?.slug ?? "a draft"}`;
  }
}

const OPERATIONS = ["newsletter.send_test", "backup.run", "github.sync"];

/** An old change is shrunk to which tool changed which item: what it held before and after is gone, so it can only be named. */
const isShrunk = (entry: JournalEntry): boolean => Object.keys(entry.before).length === 0 && Object.keys(entry.after).length === 0;

/** What a piece of Markdown is called in a label: a block by its name and title, code by its first line, text by its words. */
function named(markdown: string): string {
  const block = /^:{3,}\s*([a-z][\w-]*)(?:[^\n"]*"([^"\n]+)")?/.exec(markdown);
  if (block) return `${/^[aeiou]/.test(block[1]) ? "an" : "a"} ${block[1]} block${block[2] ? ` “${shorten(block[2])}”` : ""}`;
  const code = /^(?:`{3,}|~{3,})[^\n]*\n([^\n]*)/.exec(markdown);
  return code ? `the code “${shorten(code[1])}”` : `“${shorten(markdown)}”`;
}

/** Words the same in both before the change are left out when they would fill the label by themselves. */
const SAME_START_CHARS = 24;

/** A changed passage in words. A new block is kept with the paragraph it stands after, so only what differs is worth naming. */
function passageLabel(was: string, now: string): string {
  if (!now.trim()) return `Removed ${named(was.trim())}`;
  if (was.trim() && now.length > was.length && now.includes(was)) return `Added ${named(now.replace(was, () => "").trim())}`;
  if (was.length > now.length && was.includes(now)) return `Removed ${named(was.replace(now, () => "").trim())}`;
  let same = 0;
  while (same < was.length && was[same] === now[same]) same += 1;
  const start = was.lastIndexOf(" ", same - 1) + 1;
  const from = start > SAME_START_CHARS ? start : 0;
  const lead = from > 0 ? "…" : "";
  return `Changed “${lead}${shorten(was.slice(from))}” to “${lead}${shorten(now.slice(from))}”`;
}

function labelFor(root: JournalEntry): string {
  if (isShrunk(root)) return `Changed ${root.target_id}`;
  if (root.tool === "reviews.resolve_comment") return `${root.after.review_comment?.resolved ? "Resolved" : "Reopened"} a review comment on ${root.after.review_comment?.slug ?? "a draft"}`;
  if (root.tool === "calendar.set_due") return root.after.due ? `Set the due date of ${root.target_id} to ${root.after.due}` : `Cleared the due date of ${root.target_id}`;
  if (root.tool === "memory.remember") return `Remembered “${shorten(root.after.memory?.body ?? root.before.memory?.body ?? "")}”`;
  if (root.tool === "reviews.reply") return `Replied to a reviewer on ${root.after.reply?.slug ?? "a draft"}: “${shorten(root.after.reply?.body ?? "")}”`;
  if (root.tool === "notifications.mark_read") {
    const count = root.after.notifications?.ids.length ?? 0;
    return `Marked ${plural(count, "notification")} read`;
  }
  if (root.tool === "sample.set_shown") return root.after.sample?.shown ? "Showed the sample content" : "Hid the sample content";
  if (root.tool === "library.save_view") return viewLabel(root);
  if (root.tool === "media.add_attached") return `Added the picture “${shorten(root.after.media?.original_name ?? root.target_id)}” to the media library`;
  if (root.tool === "media.delete") return `Removed the file “${shorten(root.before.media?.original_name ?? root.target_id)}”`;
  if (OPERATIONS.includes(root.tool)) return root.after.operation?.said ?? "Ran an operation";
  if (["guestbook.approve", "guestbook.delete", "comments.delete", "docs.remove_change_note", "reviews.revoke_link"].includes(root.tool)) return moderationLabel(root);
  if (root.tool === "docs.set_status" || root.tool === "docs.delete" || root.tool === "calendar.move_post") return lifecycleLabel(root);
  if (root.tool.startsWith("grammar.")) return grammarLabel(root);
  if (root.tool.startsWith("settings.")) return settingLabel(root);
  if (root.tool === "docs.start_draft" || root.tool === "docs.duplicate" || root.tool === "ideas.make_draft" || root.tool === "series.from_template") return draftsLabel(root);
  if (root.tool === "docs.add_change_note" || root.tool === "docs.set_social" || root.tool === "docs.set_metadata" || root.tool === "reviews.create_link") return postLabel(root);
  if (root.tool.startsWith("series.")) return seriesLabel(root);
  if (root.tool.startsWith("tags.")) return tagLabel(root);
  if (root.tool.startsWith("ideas.")) return ideaLabel(root);
  if (root.tool.startsWith("glossary.")) return termLabel(root);
  if (root.tool.startsWith("redirects.")) return redirectLabel(root);
  if (root.tool === "servers.suggest") return `Suggested the tool server ${shorten(root.after.server?.title ?? "")}`.trimEnd();
  const was = root.before.text ?? "";
  const now = root.after.text ?? "";
  if (root.tool === "docs.append_text") return `Wrote “${shorten(now.trim())}” in “${root.target_id}”`;
  return passageLabel(was, now);
}

/** The tools whose new draft is the post the author asked for, rather than a copy or a part of something else. */
const WRITES_A_POST = new Set(["docs.start_draft", "ideas.make_draft"]);

/**
 * The draft that an unsaved new post should give way to: the one the assistant has just made for it. A post the author has
 * saved, written in, or titled as something else stays where it is.
 */
export function draftForNewPost(entries: JournalEntry[], post: { saved: boolean; title: string; body: string }): string | null {
  if (post.saved || post.body.trim()) return null;
  const made = entries.filter((entry) => WRITES_A_POST.has(entry.tool)).flatMap((entry) => entry.after.drafts?.made ?? []);
  if (made.length !== 1) return null;
  const title = post.title.trim().toLowerCase();
  return !title || title === made[0].title.trim().toLowerCase() ? made[0].slug : null;
}

/**
 * Folds a run's journal rows into one line per change. An undo is a row of its own whose parent is the row it took back, so
 * the rows of one change form a chain: the first row is the change, the second its undo, the third the redo, and so on.
 * The change is in effect while the chain has an odd number of rows. Oldest change first.
 */
export function changesOf(entries: JournalEntry[]): Change[] {
  const next = new Map<string, JournalEntry>();
  for (const entry of entries) if (entry.parent_id) next.set(entry.parent_id, entry);
  const changes: Change[] = [];
  for (const root of entries.filter((entry) => !entry.parent_id)) {
    let head = root;
    let length = 1;
    for (let child = next.get(head.id); child; child = next.get(head.id)) {
      head = child;
      length += 1;
    }
    changes.push({
      head: head.id,
      inEffect: length % 2 === 1,
      canUndo: !isShrunk(root) && !OPERATIONS.includes(root.tool) && (root.tool !== "docs.replace_text" || Boolean((root.after.text ?? "").trim())),
      label: labelFor(root),
      slug: root.target_id,
      at: root.created_at,
      wrote: { target_kind: root.target_kind, before: root.before, after: root.after },
      ...(root.call_id ? { call: root.call_id } : {}),
    });
  }
  return changes;
}

/** The words for one change, as the "What changed" list says it. */
export const labelOf = (entry: JournalEntry): string => labelFor(entry);

const headers = { "content-type": "application/json" };

async function check(res: Response, fallback: string): Promise<Response> {
  if (res.ok) return res;
  const body = (await res.json().catch(() => null)) as { error?: string } | null;
  throw new AgentRefused(res.status, res.status === 401 ? "Sign in again to use the assistant." : (body?.error ?? fallback));
}

export async function listJournal(run: string, signal?: AbortSignal): Promise<JournalEntry[]> {
  const res = await check(
    await ownerFetch(`/api/admin/agent/journal?run=${encodeURIComponent(run)}`, { headers, cache: "no-store", signal }),
    "What changed couldn't be loaded. Try again in a moment.",
  );
  return (await res.json()) as JournalEntry[];
}

/** How many preference changes the assistant made lately: what "Turn on and tell me" would have applied without asking. */
export async function preferenceChanges(): Promise<{ days: number; changes: number }> {
  const res = await ownerFetch("/api/admin/agent/journal/preferences", { cache: "no-store" });
  if (!res.ok) throw new AgentRefused(res.status, "The changes couldn’t be counted. Try again in a moment.");
  return (await res.json()) as { days: number; changes: number };
}

/** A run that changed something, as the history of changes lists it. */
export type ChangedRun = {
  run: string;
  /** The conversation it belongs to, unless it had none or that one was deleted. */
  thread: string | null;
  question: string | null;
  /** The saved routine it ran for. */
  routine: string | null;
  changes: number;
  last_at: string;
};

/** How many runs the server sends at once; a full page means there may be more. */
export const CHANGED_RUNS_PAGE = 20;

/** The runs that changed something, the latest change first; `after` continues below the last line already shown. */
export async function listChangedRuns(after?: ChangedRun, signal?: AbortSignal): Promise<ChangedRun[]> {
  const query = after ? `?${new URLSearchParams({ before: after.last_at, run: after.run })}` : "";
  const res = await check(
    await ownerFetch(`/api/admin/agent/journal/runs${query}`, { headers, cache: "no-store", signal }),
    "The changes couldn't be loaded. Try again in a moment.",
  );
  return (await res.json()) as ChangedRun[];
}

/**
 * Takes the change back, or puts it in again when it was already taken back. The server refuses a passage edited since.
 * Answers with the row it wrote, which is the one a Redo is sent for.
 */
export async function undoChange(id: string): Promise<JournalEntry> {
  // One key per press: if the answer is lost and the press is sent again, the server hands back the first press's result instead of
  // taking the change back a second time.
  const sent = () =>
    ownerFetch(`/api/admin/agent/journal/${id}/undo`, { method: "POST", headers: { ...headers, "idempotency-key": key } });
  const key = crypto.randomUUID();
  const res = await sent().catch(() => sent());
  return (await (await check(res, "That couldn't be undone. Try again in a moment.")).json()) as JournalEntry;
}

/** A change that was left alone, and why. */
export type Skipped = { change: Change; reason: string };

/**
 * Takes several changes back, from the end of the list to its start, so each one finds the text it was made on. A change that
 * cannot be taken back (the owner edited it since) is left alone and the rest still go: it undoes what still applies and says
 * what it skipped. `changes` is oldest first, as `changesOf` returns them; what is `done` comes in the order it was done and with
 * the row to send next, so handing it over again puts everything back.
 */
export async function undoMany(changes: Change[], undo: (head: string) => Promise<Pick<JournalEntry, "id">> = undoChange): Promise<{ done: Change[]; skipped: Skipped[] }> {
  const done: Change[] = [];
  const skipped: Skipped[] = [];
  for (const change of [...changes].reverse()) {
    try {
      const row = await undo(change.head);
      done.push({ ...change, head: row.id, inEffect: !change.inEffect });
    } catch (error) {
      skipped.push({ change, reason: failureWords(error, "That couldn't be undone.") });
    }
  }
  return { done, skipped };
}

/** What the list says after a grouped undo: what went back, and what was left alone and why. */
export function undoSummary(done: Change[], skipped: Skipped[]): string {
  const count = (n: number) => plural(n, "change");
  if (skipped.length === 0) return `Undid ${count(done.length)}.`;
  const left = skipped.map(({ change, reason }) => `“${shorten(change.label)}” was left alone: ${reason}`).join(" ");
  return `Undid ${done.length} of ${count(done.length + skipped.length)}. ${left}`;
}
