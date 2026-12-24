import { ownerFetch } from "../auth/session";
import { DAY_MS } from "../dates";
import { AgentRefused } from "./client";
import { describeEdit } from "../editor/flowEdits";
import type { FlowEdit, FlowSpec } from "../editor/renderWasm";
import { diffWords, type DiffOp } from "../editor/wordDiff";
import { plural } from "../plural";
import type { ToolCall } from "./wire";

/** One thing the assistant has been asked to keep in mind. */
export type MemoryItem = {
  id: string;
  body: string;
  scope: "global" | "series" | "document";
  scope_ref: string | null;
  state: "proposed" | "approved" | "rejected";
  always: boolean;
  uses: number;
  last_used_at: string | null;
  trashed_at: string | null;
  created_at: string;
  /** Where a proposed note came from, in words: a quote of your message or post. */
  origin: string | null;
};

/** The longest a memory may be; the server holds the same limit. */
export const MAX_MEMORY_CHARS = 500;

const headers = { "content-type": "application/json" };

async function check(res: Response): Promise<Response> {
  if (res.ok) return res;
  const body = (await res.json().catch(() => null)) as { error?: string; message?: string } | null;
  throw new AgentRefused(res.status, body?.error ?? body?.message ?? "The memory couldn't be saved. Try again in a moment.");
}

export async function listMemories(query: string, trashed: boolean, signal?: AbortSignal): Promise<MemoryItem[]> {
  const params = new URLSearchParams();
  if (query.trim()) params.set("q", query.trim());
  if (trashed) params.set("trashed", "true");
  const res = await check(await ownerFetch(`/api/admin/agent/memories?${params}`, { headers, cache: "no-store", signal }));
  return (await res.json()) as MemoryItem[];
}

/** Where a note counts: every conversation, or only those about one post or one series. */
export type NoteScope = { scope: MemoryItem["scope"]; reference?: string };

/** Keeps a note. `already` is true when the same words were remembered there before, so nothing was added. */
export async function addMemory(body: string, always: boolean, about: NoteScope = { scope: "global" }): Promise<{ id: string; already: boolean }> {
  const res = await check(await ownerFetch("/api/admin/agent/memories", { method: "POST", headers, body: JSON.stringify({ body, always, ...about }) }));
  return (await res.json()) as { id: string; already: boolean };
}

/** A choice of where the note being written counts, with the name of the thing under it. */
export type ScopeChoice = NoteScope & { label: string; detail: string; /** "Remembered for …" */ kept: string };

const EVERYWHERE: ScopeChoice = { scope: "global", label: "Everywhere", detail: "Every conversation", kept: "every conversation" };

/** Where a note can count, given the post the owner was last in: everywhere, that post, and the series it is a part of. */
export function scopeChoices(post: { slug: string; title: string; series: { slug: string; name: string } | null } | null): ScopeChoice[] {
  if (!post) return [EVERYWHERE];
  const { slug, title, series } = post;
  return [
    EVERYWHERE,
    { scope: "document", reference: slug, label: "This post", detail: title.trim() || "Untitled", kept: "this post" },
    ...(series ? [{ scope: "series" as const, reference: series.slug, label: "This series", detail: series.name, kept: "this series" }] : []),
  ];
}

export async function patchMemory(
  id: string,
  patch: { body?: string; always?: boolean; trashed?: boolean; decision?: "approved" | "rejected" },
): Promise<void> {
  await check(await ownerFetch(`/api/admin/agent/memories/${id}`, { method: "PATCH", headers, body: JSON.stringify(patch) }));
}

/** The segments above the Memory list (board Agent.dc.html, "Settings · AI · Memory"). */
export type MemoryFilter = "all" | "proposed" | "always";
export type ScopeFilter = "any" | MemoryItem["scope"];

/** How many notes each segment holds, counted over the whole list. */
export function memoryCounts(items: MemoryItem[]): Record<MemoryFilter, number> {
  return {
    all: items.length,
    proposed: items.filter((item) => item.state === "proposed").length,
    always: items.filter((item) => item.always).length,
  };
}

/** The notes of one segment and, when set, one scope. */
export function filterMemories(items: MemoryItem[], filter: MemoryFilter, scope: ScopeFilter): MemoryItem[] {
  return items.filter(
    (item) =>
      (filter === "all" || (filter === "proposed" ? item.state === "proposed" : item.always)) && (scope === "any" || item.scope === scope),
  );
}

/** Where a note applies, in the words of the board's meta line. */
export function scopeWords(item: Pick<MemoryItem, "scope" | "scope_ref">): string {
  if (item.scope === "global") return "everywhere";
  return `${item.scope === "series" ? "series" : "post"} “${item.scope_ref ?? ""}”`;
}

/** What the owner is being asked to allow, in words, for the tools that have a sentence of their own. */
export type CallDescription = {
  title: string;
  detail?: string;
  /** The change itself, as the words that go and the words that replace them. */
  diff?: DiffOp[];
  allow: string;
  refuse: string;
  /** The panel's button, when "Accept" says too little. */
  accept?: string;
  /** Offers "Ask for a change": how the owner's next message starts. */
  change?: string;
  /** Goes live, leaves the site, deletes something or lets someone in: always answered by its own button, never by "Accept all". */
  alone?: true;
};

const SETTING_TITLES: Record<string, string> = {
  "settings.set_theme": "the site theme",
  "settings.set_fonts": "the site fonts",
  "settings.set_layout": "the page widths",
  "settings.set_navigation": "the header",
  "settings.set_profile": "the site profile",
  "settings.set_featured": "the featured articles",
  "settings.set_topic": "a topic",
  "settings.set_writing_goal": "the writing goal",
  "settings.set_digest": "the newsletter digest",
  "settings.set_notice": "the notice above every page",
  "settings.set_search": "the readers' search rules",
};

/** What the server is about to write from the model's data, said as data: the owner sees the drawing itself after allowing it. */
function describeAddition(call: ToolCall): CallDescription {
  const args = (call.args ?? {}) as Record<string, unknown>;
  const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
  const list = (value: unknown) => (Array.isArray(value) ? (value as Record<string, unknown>[]) : []);
  const slug = text(args.slug);
  const where = slug ? ` “${slug}”` : " a draft";
  const after = text(args.after) && `After “${text(args.after)}”`;
  const refuse = "Leave it";
  if (call.tool === "docs.insert_block") {
    if (args.directive === "toy") {
      const name = text((args.args as Record<string, unknown> | undefined)?.title) || "A small working toy";
      const about = text(args.body).split(/^\s*(?:`{3,}|~{3,})/m)[0].trim();
      const allow = "Add to the post";
      return { title: name, detail: [about, after].filter(Boolean).join("\n"), allow, accept: allow, change: `Change the toy “${name}”: `, refuse };
    }
    if (args.directive === "code") {
      const lines = [after, text((args.args as Record<string, unknown> | undefined)?.language), text(args.body).replace(/^```[^\n]*\n([\s\S]*?)\n?```$/, "$1")];
      return { title: `Add code to${where}`, detail: lines.filter(Boolean).join("\n"), allow: "Add the code", refuse };
    }
    const given = Object.entries((args.args ?? {}) as Record<string, unknown>).map(([name, value]) => `${name}: ${String(value)}`);
    const lines = [after, `:::${text(args.directive)}${given.length ? ` (${given.join(", ")})` : ""}`, text(args.body)];
    return { title: `Add a block to${where}`, detail: lines.filter(Boolean).join("\n"), allow: "Add the block", refuse };
  }
  if (call.tool === "docs.insert_demo") {
    const output = text(args.output);
    const lines = [after, `${text(args.language)}, with Run`, text(args.code), output && `Prints:\n${output}`];
    return { title: `Add a demo to${where}`, detail: lines.filter(Boolean).join("\n"), allow: "Add the demo", refuse };
  }
  if (call.tool === "docs.insert_diagram") {
    const labels = new Map(list(args.nodes).map((node) => [text(node.id), text(node.label)]));
    const name = (id: unknown) => labels.get(text(id)) || text(id);
    const lines = [
      after,
      text(args.caption) && `Caption: ${text(args.caption)}`,
      `Boxes: ${[...labels.values()].join(", ")}`,
      ...list(args.edges).map((edge) => `${name(edge.from)} → ${name(edge.to)}${text(edge.label) ? ` (${text(edge.label)})` : ""}`),
    ];
    return { title: `Add a diagram to${where}`, detail: lines.filter(Boolean).join("\n"), allow: "Add the diagram", refuse };
  }
  if (call.tool === "docs.change_diagram") {
    const edits = list(args.edits).map((edit) => ({ ...edit, label: text(edit.label), steps: list(edit.steps) }) as unknown as FlowEdit);
    // The drawing itself is not here, so a box it already has goes by its id.
    const known: FlowSpec = { title: null, desc: null, direction: "right", nodes: edits.flatMap((edit) => (edit.do === "add" ? [{ id: edit.id, label: edit.label, tone: "dim" as const }] : [])), edges: [], groups: [], steps: [], follow: false };
    const lines = edits.map((edit) => describeEdit(edit, known, known));
    return { title: `Change a drawing in${where}`, detail: lines.join("\n") || undefined, allow: "Change the drawing", refuse };
  }
  const steps = list(args.steps).map((step, at) => `${at + 1}. ${text(step.caption) || `${text(step.do)} ${list(step.targets).join(", ")}`}`);
  return { title: `Animate a diagram in${where}`, detail: steps.join("\n") || undefined, allow: "Animate it", refuse };
}

export function describeCall(call: ToolCall): CallDescription {
  if (call.tool === "memory.remember") {
    const args = (call.args ?? {}) as { text?: unknown; always?: unknown; post?: unknown; series?: unknown };
    const slug = (value: unknown) => (typeof value === "string" ? value.trim() : "");
    const text = typeof args.text === "string" ? args.text.trim() : "";
    const about = slug(args.post) ? ` about the post “${slug(args.post)}”` : slug(args.series) ? ` about the series “${slug(args.series)}”` : "";
    return {
      title: about ? `Remember this${about}` : args.always === true ? "Remember this for every request" : "Remember this",
      detail: text || undefined,
      allow: "Remember",
      refuse: "Not now",
    };
  }
  if (call.tool === "docs.append_text") {
    const args = (call.args ?? {}) as { slug?: unknown; markdown?: unknown };
    const slug = typeof args.slug === "string" ? args.slug : "";
    return {
      title: slug ? `Write into “${slug}”` : "Write into a draft",
      detail: typeof args.markdown === "string" ? args.markdown.trim() : undefined,
      allow: "Add the text",
      refuse: "Leave it",
    };
  }
  if (call.tool === "docs.replace_text") {
    const args = (call.args ?? {}) as { slug?: unknown; quote?: unknown; replacement?: unknown };
    const quote = typeof args.quote === "string" ? args.quote : "";
    const replacement = typeof args.replacement === "string" ? args.replacement : "";
    const slug = typeof args.slug === "string" ? args.slug : "";
    return {
      title: slug ? `Change “${slug}”` : "Change a draft",
      diff: quote || replacement ? diffWords(quote, replacement) : undefined,
      allow: "Change the draft",
      refuse: "Leave it",
    };
  }
  if (["docs.insert_block", "docs.insert_demo", "docs.insert_diagram", "docs.change_diagram", "docs.animate_diagram"].includes(call.tool)) return describeAddition(call);
  if (call.tool === "ideas.add" || call.tool === "ideas.update") {
    const args = (call.args ?? {}) as Record<string, unknown>;
    const text = (key: string) => (typeof args[key] === "string" ? (args[key] as string).trim() : "");
    const parts = [
      text("title") && `Title: ${text("title")}`,
      text("topic") && `Topic: ${text("topic")}`,
      text("target_date") && `Aim for: ${text("target_date")}`,
      text("note") && `Note: ${text("note")}`,
    ].filter(Boolean);
    const adding = call.tool === "ideas.add";
    return {
      title: adding ? "Add an idea" : "Change an idea",
      detail: parts.join("\n") || undefined,
      allow: adding ? "Add the idea" : "Change the idea",
      refuse: "Leave it",
    };
  }
  if (call.tool === "grammar.add_word" || call.tool === "grammar.remove_word") {
    const word = typeof (call.args as { word?: unknown } | undefined)?.word === "string" ? ((call.args as { word: string }).word).trim() : "";
    const adding = call.tool === "grammar.add_word";
    return { title: adding ? "Add a word to the dictionary" : "Remove a word from the dictionary", detail: word && `Word: ${word}`, allow: adding ? "Add the word" : "Remove the word", refuse: "Leave it" };
  }
  if (call.tool === "grammar.set_rule") {
    const args = (call.args ?? {}) as { rule?: unknown; enabled?: unknown };
    const rule = typeof args.rule === "string" ? args.rule : "";
    const on = args.enabled === true;
    return { title: `Turn a checker rule ${on ? "on" : "off"}`, detail: rule && `Rule: ${rule}`, allow: on ? "Turn it on" : "Turn it off", refuse: "Leave it" };
  }
  if (call.tool.startsWith("settings.")) {
    const args = (call.args ?? {}) as Record<string, unknown>;
    const what = SETTING_TITLES[call.tool] ?? "a setting";
    const shown = (value: unknown) => (typeof value === "string" ? value : JSON.stringify(value));
    const lines = Object.entries(args).map(([field, value]) => `${field.replace(/_/g, " ")}: ${shown(value)}`);
    return { title: `Change ${what}`, detail: lines.join("\n") || undefined, allow: "Save the change", refuse: "Leave it" };
  }
  if (call.tool === "glossary.add" || call.tool === "glossary.update") {
    const args = (call.args ?? {}) as Record<string, unknown>;
    const text = (key: string) => (typeof args[key] === "string" ? (args[key] as string).trim() : "");
    const adding = call.tool === "glossary.add";
    const parts = [text("term") && `Term: ${text("term")}`, text("new_term") && `New name: ${text("new_term")}`, text("definition") && `Definition: ${text("definition")}`].filter(Boolean);
    return {
      title: adding ? "Define a term" : "Change a term",
      detail: parts.join("\n") || undefined,
      allow: adding ? "Add the term" : "Change the term",
      refuse: "Leave it",
    };
  }
  if (call.tool === "reviews.resolve_comment") {
    const args = (call.args ?? {}) as Record<string, unknown>;
    const resolving = args.resolved !== false;
    const slug = typeof args.slug === "string" ? args.slug : "";
    return { title: resolving ? "Resolve a review comment" : "Reopen a review comment", detail: slug ? `Draft: ${slug}` : undefined, allow: resolving ? "Resolve it" : "Reopen it", refuse: "Leave it" };
  }
  if (call.tool === "reviews.reply") {
    const args = (call.args ?? {}) as Record<string, unknown>;
    const body = typeof args.body === "string" ? args.body.trim() : "";
    const slug = typeof args.slug === "string" ? args.slug : "";
    return { title: "Reply to a reviewer", detail: [slug && `Draft: ${slug}`, body && `Reply: ${body}`].filter(Boolean).join("\n") || undefined, allow: "Post the reply", refuse: "Leave it", alone: true };
  }
  if (call.tool === "notifications.mark_read") {
    const ids = (call.args as { ids?: unknown } | undefined)?.ids;
    const count = Array.isArray(ids) ? ids.length : 0;
    return { title: "Mark notifications read", detail: count ? plural(count, "notification") : "Every unread one among the newest 50", allow: "Mark them read", refuse: "Leave them" };
  }
  if (call.tool === "calendar.set_due") {
    const args = (call.args ?? {}) as Record<string, unknown>;
    const slug = typeof args.slug === "string" ? args.slug : "";
    const due = typeof args.due === "string" ? args.due : "";
    return { title: due ? "Set a due date" : "Clear a due date", detail: [slug && `Draft: ${slug}`, due && `Due: ${due}`].filter(Boolean).join("\n") || undefined, allow: due ? "Set the date" : "Clear the date", refuse: "Leave it" };
  }
  if (call.tool === "calendar.move_post") {
    const args = (call.args ?? {}) as Record<string, unknown>;
    const slug = typeof args.slug === "string" ? args.slug : "";
    const at = typeof args.scheduled_at === "string" ? args.scheduled_at : "";
    return { title: "Move a scheduled post", detail: [slug && `Post: ${slug}`, at && `New time: ${at}`].filter(Boolean).join("\n") || undefined, allow: "Move it", refuse: "Leave it", alone: true };
  }
  if (call.tool === "sample.set_shown") {
    const hiding = (call.args as { shown?: unknown } | undefined)?.shown === false;
    return hiding
      ? { title: "Hide the sample content", detail: "The demo posts, wiki pages and activity leave the site; your own documents stay. Undo shows them again.", allow: "Hide the samples", refuse: "Keep them" }
      : { title: "Show the sample content", detail: "The demo posts, wiki pages and activity come back on the site. Undo hides them again.", allow: "Show the samples", refuse: "Keep them hidden" };
  }
  if (call.tool === "library.save_view") {
    const args = (call.args ?? {}) as Record<string, unknown>;
    const text = (key: string) => (typeof args[key] === "string" ? (args[key] as string).trim() : "");
    const parts = [text("name") && `Name: ${text("name")}`, text("status") && `Status: ${text("status")}`, text("query") && `Search: ${text("query")}`, text("sort") && `Sort: ${text("sort")}`].filter(Boolean);
    return { title: "Save a Library view", detail: parts.join("\n") || undefined, allow: "Save the view", refuse: "Leave it" };
  }
  if (call.tool === "redirects.set") {
    const args = (call.args ?? {}) as { from?: unknown; to?: unknown };
    const from = typeof args.from === "string" ? args.from.trim() : "";
    const to = typeof args.to === "string" ? args.to.trim() : "";
    return {
      title: "Redirect an old address",
      detail: from || to ? `From: ${from}\nTo: ${to}` : undefined,
      allow: "Set the redirect",
      refuse: "Leave it",
    };
  }
  if (call.tool === "servers.suggest") {
    const args = (call.args ?? {}) as Record<string, unknown>;
    const text = (key: string) => (typeof args[key] === "string" ? (args[key] as string).trim() : "");
    const parts = [text("title") && `Name: ${text("title")}`, text("url") && `Address: ${text("url")}`, text("note") && `For: ${text("note")}`, "Nothing is connected yet. You choose its tools in Settings, Packs and agents."];
    return { title: "Suggest a tool server", detail: parts.filter(Boolean).join("\n"), allow: "Put it on the list", refuse: "Leave it" };
  }
  if (call.tool === "docs.start_draft") {
    const args = (call.args ?? {}) as Record<string, unknown>;
    const text = (key: string) => (typeof args[key] === "string" ? (args[key] as string).trim() : "");
    const tags = Array.isArray(args.tags) ? args.tags.filter((tag): tag is string => typeof tag === "string").join(", ") : "";
    const parts = [text("title") && `Title: ${text("title")}`, text("summary") && `Summary: ${text("summary")}`, text("topic") && `Topic: ${text("topic")}`, tags && `Tags: ${tags}`, text("body") && `\n${text("body")}`];
    return { title: `Start a ${{ wiki: "wiki page", til: "TIL" }[text("kind")] ?? "post"} as a draft`, detail: parts.filter(Boolean).join("\n") || undefined, allow: "Start the draft", refuse: "Leave it" };
  }
  if (call.tool === "docs.duplicate" || call.tool === "ideas.make_draft" || call.tool === "series.from_template") {
    const args = (call.args ?? {}) as Record<string, unknown>;
    const text = (key: string) => (typeof args[key] === "string" ? (args[key] as string).trim() : "");
    if (call.tool === "docs.duplicate") return { title: "Copy a document", detail: text("slug") && `Copy: ${text("slug")}`, allow: "Make the copy", refuse: "Leave it" };
    if (call.tool === "ideas.make_draft") return { title: "Make a draft from an idea", detail: text("id") && `Idea: ${text("id")}`, allow: "Make the draft", refuse: "Leave it" };
    return {
      title: "Start a series from a template",
      detail: [text("name") && `Name: ${text("name")}`, text("template") && `Template: ${text("template")}`, text("description") && `About: ${text("description")}`].filter(Boolean).join("\n") || undefined,
      allow: "Start the series",
      refuse: "Leave it",
    };
  }
  if (call.tool === "docs.set_metadata") {
    const args = (call.args ?? {}) as Record<string, unknown>;
    const text = (key: string) => (typeof args[key] === "string" ? (args[key] as string).trim() : "");
    const tags = Array.isArray(args.tags) ? (args.tags as unknown[]).filter((tag): tag is string => typeof tag === "string").join(", ") : "";
    const alts = Array.isArray(args.alt_text) ? args.alt_text.length : 0;
    const parts = [text("slug") && `Draft: ${text("slug")}`, text("title") && `Title: ${text("title")}`, text("summary") && `Summary: ${text("summary")}`, tags && `Tags: ${tags}`, alts > 0 && `Alt text for ${plural(alts, "image")}`];
    return { title: "Change the title, summary, tags or alt text", detail: parts.filter(Boolean).join("\n") || undefined, allow: "Save the change", refuse: "Leave it" };
  }
  if (call.tool === "docs.add_change_note" || call.tool === "docs.set_social" || call.tool === "reviews.create_link") {
    const args = (call.args ?? {}) as Record<string, unknown>;
    const text = (key: string) => (typeof args[key] === "string" ? (args[key] as string).trim() : "");
    if (call.tool === "docs.add_change_note") {
      return { title: "Add a change note", detail: [text("slug") && `Post: ${text("slug")}`, text("note") && `Readers will see: ${text("note")}`].filter(Boolean).join("\n") || undefined, allow: "Add the note", refuse: "Leave it", alone: true };
    }
    if (call.tool === "docs.set_social") {
      const parts = [text("slug") && `Post: ${text("slug")}`, text("layout") && `Layout: ${text("layout")}`, text("title") && `Card title: ${text("title")}`, text("quote") && `Quote: ${text("quote")}`];
      return { title: "Set the social card", detail: parts.filter(Boolean).join("\n") || undefined, allow: "Set the card", refuse: "Leave it" };
    }
    return {
      title: "Open a review link",
      detail: [text("slug") && `Draft: ${text("slug")}`, `Reviewers can: ${text("access") === "read" ? "read" : "read and comment"}`, `Open for: ${text("expires") || "7d"}`].filter(Boolean).join("\n"),
      allow: "Open the link",
      refuse: "Leave it",
      alone: true,
    };
  }
  if (call.tool === "series.create" || call.tool === "series.update" || call.tool === "series.set_parts") {
    const args = (call.args ?? {}) as Record<string, unknown>;
    const text = (key: string) => (typeof args[key] === "string" ? (args[key] as string).trim() : "");
    const list = (key: string) => (Array.isArray(args[key]) ? (args[key] as unknown[]).filter((item): item is string => typeof item === "string").join(", ") : "");
    if (call.tool === "series.set_parts") {
      return { title: "Set the parts of a series", detail: [text("series") && `Series: ${text("series")}`, `Parts, in order: ${list("parts") || "none"}`].filter(Boolean).join("\n"), allow: "Set the parts", refuse: "Leave it" };
    }
    const parts = [
      text("series") && `Series: ${text("series")}`,
      text("name") && `Name: ${text("name")}`,
      text("description") && `About: ${text("description")}`,
      text("status") && `Status: ${text("status")}`,
      list("planned_parts") && `Planned parts: ${list("planned_parts")}`,
      text("completion") && `Completion note: ${text("completion")}`,
      Array.isArray(args.outcomes) && `Outcome cards: ${(args.outcomes as unknown[]).length}`,
    ].filter(Boolean);
    const starting = call.tool === "series.create";
    return { title: starting ? "Start a series" : "Change a series", detail: parts.join("\n") || undefined, allow: starting ? "Start the series" : "Change the series", refuse: "Leave it" };
  }
  if (call.tool === "tags.merge" || call.tool === "tags.remove") {
    const args = (call.args ?? {}) as { from?: unknown; into?: unknown; tags?: unknown };
    const names = (value: unknown) => (Array.isArray(value) ? value.filter((tag): tag is string => typeof tag === "string").join(", ") : "");
    const merging = call.tool === "tags.merge";
    const into = typeof args.into === "string" ? args.into.trim() : "";
    const detail = merging ? `Tags: ${names(args.from)}\nBecome: ${into}` : `Tags: ${names(args.tags)}`;
    return {
      title: merging ? "Rename or merge tags" : "Remove tags",
      detail: detail.replace(/(Tags|Become): $/gm, "").trim() || undefined,
      allow: merging ? "Change the tags" : "Remove the tags",
      refuse: "Leave it",
      alone: merging ? undefined : true,
    };
  }
  if (call.tool === "docs.set_status") {
    const args = (call.args ?? {}) as Record<string, unknown>;
    const slug = typeof args.slug === "string" ? args.slug.trim() : "";
    const at = typeof args.scheduled_at === "string" ? args.scheduled_at.trim() : "";
    if (args.status === "published") {
      return { title: `Publish “${slug}” now`, detail: "It goes live on the site and the feed at once, and a post can email the subscribers who follow its topics.", allow: "Publish now", refuse: "Leave it", alone: true };
    }
    if (args.status === "scheduled") {
      return { title: `Schedule “${slug}”`, detail: at ? `It goes live at ${at}.` : undefined, allow: "Schedule it", refuse: "Leave it", alone: true };
    }
    return { title: `Move “${slug}” back to a draft`, detail: "It disappears from the site until it is published again.", allow: "Move to draft", refuse: "Leave it", alone: true };
  }
  if (call.tool === "guestbook.approve") {
    const id = typeof (call.args as { id?: unknown } | undefined)?.id === "string" ? ((call.args as { id: string }).id) : "";
    return { title: "Approve a guestbook note", detail: `${id && `Note: ${id}\n`}It shows on the public guestbook at once. Undo hides it again.`, allow: "Approve the note", refuse: "Leave it", alone: true };
  }
  if (call.tool === "reviews.revoke_link") {
    const args = (call.args ?? {}) as Record<string, unknown>;
    const slug = typeof args.slug === "string" ? args.slug : "";
    return { title: "Close a review link early", detail: `${slug && `Draft: ${slug}\n`}Reviewers lose access now. Undo opens the same link again.`, allow: "Close the link", refuse: "Keep it open", alone: true };
  }
  if (call.tool === "newsletter.send_test") {
    const template = typeof (call.args as { template?: unknown } | undefined)?.template === "string" ? (call.args as { template: string }).template : "new-post";
    return { title: "Send yourself a test mail", detail: `Mail: ${template}\nIt goes to your own address only. A mail that is sent cannot be taken back.`, allow: "Send the test", refuse: "Don’t send", alone: true };
  }
  if (call.tool === "backup.run") {
    return { title: "Run the content backup now", detail: "Every post and setting is written to the backup repository. It cannot be taken back; older backups stay.", allow: "Run the backup", refuse: "Not now", alone: true };
  }
  if (call.tool === "github.sync") {
    return { title: "Send the published posts to GitHub", detail: "A commit is made on the mirror only if something changed. Revert it on GitHub if it is wrong.", allow: "Send to GitHub", refuse: "Not now", alone: true };
  }
  if (call.tool === "media.add_attached") {
    const name = (call.args as { name?: unknown } | undefined)?.name;
    return { title: "Add an attached picture to the media library", detail: `${typeof name === "string" ? `Picture: ${name}\n` : ""}It can then stand in a post, and anyone with its address can open it. Undo takes it out while no page shows it.`, allow: "Add the picture", refuse: "Keep it private" };
  }
  const removal = REMOVALS[call.tool];
  if (removal) {
    const args = (call.args ?? {}) as Record<string, unknown>;
    const named = typeof args[removal.field] === "string" ? (args[removal.field] as string).trim() : "";
    return { title: `Delete ${removal.what}`, detail: named ? `${removal.label}: ${named}\n${removal.note}` : removal.note, allow: removal.allow, refuse: "Keep it", alone: true };
  }
  const sent = SENT[call.tool];
  if (sent) {
    const words = (call.args as Record<string, unknown> | undefined)?.[sent.field];
    return { title: sent.title, detail: `${typeof words === "string" ? `${words.trim()}\n` : ""}${sent.note}`, allow: sent.allow, refuse: "Don’t send", alone: true };
  }
  return { title: "needs your yes", detail: [call.tool, ...argumentLines(call.args)].join("\n"), allow: "Allow", refuse: "Refuse", alone: true };
}

/** The calls one press may accept together: those Undo can take back and nobody outside sees go. */
export const acceptableTogether = <T extends ToolCall>(calls: T[]): T[] => calls.filter((call) => !describeCall(call).alone);

/** What a call this app has no words for would do it with, so a yes is never given to a name alone. */
const argumentLines = (args: unknown): string[] =>
  args && typeof args === "object" ? Object.entries(args).map(([name, value]) => `${name}: ${typeof value === "string" ? value : JSON.stringify(value)}`) : [];

/**
 * Calls that wait only after the assistant read words the owner did not write: what leaves with them could have been chosen by
 * those words, so the card shows it whole.
 */
const SENT: Record<string, { field: string; title: string; allow: string; note: string }> = {
  "web.research": { field: "question", title: "Search the web for this", allow: "Search", note: "It asks because it has read text you did not write. The question goes to a search service." },
  "asm.view": { field: "code", title: "Send this code to godbolt.org", allow: "Send the code", note: "It asks because it has read text you did not write. The code leaves your site." },
  "drafting.suggest": { field: "text", title: "Pass this to the piece being written", allow: "Pass it on", note: "It asks because it has read text you did not write. The sections not written yet will follow it." },
};

/** The deletions: which argument names the thing, what to call it, and what the owner should know before pressing Allow. */
const REMOVALS: Record<string, { field: string; label: string; what: string; allow: string; note: string }> = {
  "docs.delete": { field: "slug", label: "Document", what: "a document", allow: "Delete the document", note: "Undo makes it again as a draft; its revision history is not kept." },
  "ideas.delete": { field: "id", label: "Idea", what: "an idea", allow: "Delete the idea", note: "Undo puts it back on the lane." },
  "glossary.delete": { field: "term", label: "Term", what: "a glossary term", allow: "Delete the term", note: "Undo defines it again." },
  "redirects.delete": { field: "from", label: "From", what: "a redirect", allow: "Remove the redirect", note: "The old address stops working. Undo sets it again." },
  "guestbook.delete": { field: "id", label: "Note", what: "a guestbook note", allow: "Delete the note", note: "Undo puts it back as it was." },
  "docs.remove_change_note": { field: "id", label: "Change note", what: "a change note", allow: "Remove the note", note: "Readers stop seeing it. Undo puts it back, without its “Show changes” link." },
  "media.delete": { field: "url", label: "File", what: "a file from the library", allow: "Remove the file", note: "Only a file no post shows can go. Undo puts it back while the journal still holds it." },
  "series.delete": { field: "slug", label: "Series", what: "a series", allow: "Delete the series", note: "Only a series with no parts can go. Undo starts it again." },
};

/** "3 uses · last used 2 days ago" for the memory list. */
export function usage(item: Pick<MemoryItem, "uses" | "last_used_at">, now: Date): string {
  if (item.uses === 0 || !item.last_used_at) return "not used yet";
  const days = Math.floor((now.getTime() - new Date(item.last_used_at).getTime()) / DAY_MS);
  const when = days <= 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
  return `${plural(item.uses, "use")} · last ${when}`;
}

/** A question a note was shown for. `question` is empty when that conversation was cleared. */
export type RecalledFor = { run_id: string; question: string | null; recalled_at: string };

/** The latest questions a note was shown for (`GET /api/admin/agent/memories/{id}/recalls`). */
export async function recalledFor(id: string, signal?: AbortSignal): Promise<RecalledFor[]> {
  const res = await check(await ownerFetch(`/api/admin/agent/memories/${id}/recalls`, { headers, cache: "no-store", signal }));
  return (await res.json()) as RecalledFor[];
}
