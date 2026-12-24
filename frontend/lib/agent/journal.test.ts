import { describe, expect, it, vi } from "vitest";
import { builtOn, draftForNewPost, undoChange, undoMany, undoSummary, changesOf, type JournalEntry } from "./journal";

function row(id: string, parent: string | null, before: string, after: string, state: "applied" | "undone" = "applied"): JournalEntry {
  return {
    id,
    run_id: "r1",
    actor: "assistant",
    tool: "docs.replace_text",
    target_kind: "document",
    target_id: "wal",
    before: { text: before },
    after: { text: after },
    state,
    parent_id: parent,
    created_at: "2026-12-20T00:00:00Z",
  };
}

describe("changesOf", () => {
  it("shows a fresh change as in effect, with Undo sent for its own row", () => {
    const [change] = changesOf([row("a", null, "protects commits", "keeps commits safe")]);
    expect(change).toMatchObject({ head: "a", inEffect: true, canUndo: true, slug: "wal" });
    expect(change.label).toBe("Changed “protects commits” to “keeps commits safe”");
  });

  it("names what was put in or taken out, not the paragraph it stands beside", () => {
    const labelOf = (was: string, now: string) => changesOf([row("a", null, was, now)])[0].label;
    const paragraph = "The first version had a web server, a broker and a worker.";
    expect(labelOf(paragraph, `${paragraph}\n\n:::flow "The old queue"\na -> b\n:::`)).toBe("Added a flow block “The old queue”");
    expect(labelOf(paragraph, `${paragraph}\n\n\`\`\`sql\nselect id from jobs\n\`\`\``)).toBe("Added the code “select id from jobs”");
    expect(labelOf(`${paragraph}\n\nA second one.`, paragraph)).toBe("Removed “A second one.”");
    expect(labelOf(paragraph, "")).toBe(`Removed “${paragraph.slice(0, 47)}…”`);
  });

  it("starts at the words that differ when the passage opens the same", () => {
    const [change] = changesOf([row("a", null, "The first version had a web server and a worker.", "The first version had a web server and a queue.")]);
    expect(change.label).toBe("Changed “…worker.” to “…queue.”");
  });

  it("names a change whose before and after were cleared, without an Undo that could only fail", () => {
    const [change] = changesOf([{ ...row("a", null, "", ""), before: {}, after: {} }]);
    expect(change).toMatchObject({ label: "Changed wal", canUndo: false });
  });

  it("follows the chain: after an undo the head is the inverse row and Redo is offered", () => {
    const rows = [row("a", null, "x", "y", "undone"), row("b", "a", "y", "x")];
    const [change] = changesOf(rows);
    expect(change).toMatchObject({ head: "b", inEffect: false });
  });

  it("puts the change back in effect after a redo, whatever order the rows arrive in", () => {
    const rows = [row("c", "b", "x", "y"), row("a", null, "x", "y", "undone"), row("b", "a", "y", "x", "undone")];
    const [change] = changesOf(rows);
    expect(change).toMatchObject({ head: "c", inEffect: true });
  });

  it("keeps one line per change, oldest first, and does not offer Undo for a deletion", () => {
    const changes = changesOf([row("a", null, "first", "1st"), row("b", null, " gone", "")]);
    expect(changes.map((change) => change.head)).toEqual(["a", "b"]);
    expect(changes[1].canUndo).toBe(false);
    expect(changes[1].label).toBe("Removed “gone”");
  });

  it("names the text an append wrote and keeps Undo and Redo for it", () => {
    const wrote = { ...row("a", null, "", "\n\n## The log", "undone"), tool: "docs.append_text" };
    const undone = { ...row("b", "a", "\n\n## The log", ""), tool: "docs.append_text" };
    const [change] = changesOf([wrote, undone]);
    expect(change).toMatchObject({ head: "b", inEffect: false, canUndo: true, label: "Wrote “## The log” in “wal”" });
  });

  it("cuts a long passage in the label", () => {
    const [change] = changesOf([row("a", null, "w".repeat(200), "short")]);
    expect(change.label.length).toBeLessThan(90);
    expect(change.label).toContain("…");
  });

  it("describes an added idea, an edit with the parts that changed, and keeps Undo for both", () => {
    const idea = (title: string, note: string) => ({ title, topic: "databases", target_date: null, note });
    const add: JournalEntry = { ...row("a", null, "", ""), tool: "ideas.add", target_kind: "idea", before: { idea: null }, after: { idea: idea("Lock-free queues", "") } };
    const edit: JournalEntry = {
      ...row("b", null, "", ""),
      tool: "ideas.update",
      target_kind: "idea",
      before: { idea: idea("Lock-free queues", "") },
      after: { idea: idea("Lock-free queues", "Start with the ABA problem") },
    };
    const [added, edited] = changesOf([add, edit]);
    expect(added).toMatchObject({ label: "Added idea “Lock-free queues”", canUndo: true });
    expect(edited).toMatchObject({ label: "Changed the note of “Lock-free queues”", canUndo: true });
  });

  it("lists an operation with what happened and offers no Undo", () => {
    const sent: JournalEntry = {
      ...row("m", null, "", ""),
      tool: "newsletter.send_test",
      target_kind: "operation",
      target_id: "newsletter.send_test",
      before: {},
      after: { operation: { said: "Sent a test mail to me@example.com" } },
    };
    expect(changesOf([sent])[0]).toMatchObject({ label: "Sent a test mail to me@example.com", canUndo: false });
  });

  it("describes glossary terms and redirects", () => {
    const base = row("a", null, "", "");
    const defined = { ...base, tool: "glossary.add", before: { term: null }, after: { term: { term: "WAL", definition: "Write-ahead log" } } };
    const renamed = { ...base, id: "b", tool: "glossary.update", before: { term: { term: "WAL", definition: "x" } }, after: { term: { term: "Write-ahead log", definition: "x" } } };
    const redirected = { ...base, id: "c", tool: "redirects.set", before: { redirect: null }, after: { redirect: { from: "/old", to: "/new" } } };
    const moved = { ...base, id: "d", tool: "redirects.set", before: { redirect: { from: "/old", to: "/x" } }, after: { redirect: { from: "/old", to: "/new" } } };
    const labels = changesOf([defined, renamed, redirected, moved]).map((change) => change.label);
    expect(labels).toEqual([
      "Defined “WAL”",
      "Renamed “WAL” to “Write-ahead log”",
      "Redirected /old to /new",
      "Changed the redirect from /old to lead to /new",
    ]);
  });

  it("describes a tag cleanup by how many posts it changed", () => {
    const base = row("a", null, "", "");
    const side = (count: number) => ({ tags: { documents: Array.from({ length: count }, (_, index) => ({ id: `d${index}`, tags: [] })), aliases: [] } });
    const merged = { ...base, tool: "tags.merge", target_id: "rust", before: side(2), after: side(2) };
    const removed = { ...base, id: "b", tool: "tags.remove", target_id: "old,stale", before: side(1), after: side(1) };
    expect(changesOf([merged, removed]).map((change) => change.label)).toEqual(["Merged tags into “rust” on 2 posts", "Removed “old”, “stale” from 1 post"]);
  });

  it("describes series changes", () => {
    const base = row("a", null, "", "");
    const fields = (name: string, extra = {}) => ({ name, description: "", status: "in_progress", planned_parts: [], outcomes: [], completion: "", ...extra });
    const started = { ...base, tool: "series.create", before: { series: null }, after: { series: fields("Inside Postgres") } };
    const renamed = { ...base, id: "b", tool: "series.update", before: { series: fields("Inside Postgres") }, after: { series: fields("Postgres Internals") } };
    const edited = { ...base, id: "c", tool: "series.update", before: { series: fields("Postgres Internals") }, after: { series: fields("Postgres Internals", { status: "complete", description: "x" }) } };
    const moved = { ...base, id: "d", tool: "series.set_parts", target_id: "alpha", before: { placements: [] }, after: { placements: [{ document: "a1", series: "alpha", part: 1, label: null }] } };
    expect(changesOf([started, renamed, edited, moved]).map((change) => change.label)).toEqual([
      "Started the series “Inside Postgres”",
      "Renamed the series “Inside Postgres” to “Postgres Internals”",
      "Changed the description, status of “Postgres Internals”",
      "Changed the parts of the series alpha (1 post moved)",
    ]);
  });

  it("describes a change note, a social card and a review link", () => {
    const base = row("a", null, "", "");
    const note = { ...base, tool: "docs.add_change_note", before: { change_note: null }, after: { change_note: { slug: "wal", note: "Added checkpoints", date: "2026-12-20" } } };
    const card = { ...base, id: "b", tool: "docs.set_social", target_id: "wal", before: { social: { layout: "title" } }, after: { social: { layout: "quote", quote: "x" } } };
    const link = { ...base, id: "c", tool: "reviews.create_link", before: { link: null }, after: { link: { slug: "wal", access: "read", expires: "1d" } } };
    const metadata = { ...base, id: "d", tool: "docs.set_metadata", target_id: "wal", before: { title: "WAL", alts: [{ src: "/a.png", alt: "" }] }, after: { title: "Write-ahead logging", alts: [{ src: "/a.png", alt: "A queue" }] } };
    expect(changesOf([metadata])[0].label).toBe("Changed the title and alt text of wal");
    expect(changesOf([note, card, link]).every((change) => change.canUndo)).toBe(true);
    expect(changesOf([note, card, link]).map((change) => change.label)).toEqual([
      "Added the change note “Added checkpoints” to wal",
      "Set the social card of wal to the quote layout",
      "Opened a read link to wal for 1d",
    ]);
  });

  it("describes a setting change by the fields it touched, and a topic by its name", () => {
    const base = row("a", null, "", "");
    const theme = { ...base, tool: "settings.set_theme", target_id: "theme", before: { setting: { theme: "genuine", accent_words: true } }, after: { setting: { theme: "nord", accent_words: false } } };
    const goal = { ...base, id: "b", tool: "settings.set_writing_goal", target_id: "writing_goal", before: { setting: { posts_per_month: 4 } }, after: { setting: { posts_per_month: 6 } } };
    const topic = { ...base, id: "c", tool: "settings.set_topic", target_id: "topics", before: { setting: [{ key: "rust", label: "Rust" }] }, after: { setting: [{ key: "rust", label: "Rust" }, { key: "db", label: "Databases" }] } };
    const digest = { ...base, id: "d", tool: "settings.set_digest", target_id: "digest", before: { setting: { enabled: false, cadence: "weekly" } }, after: { setting: { enabled: true, cadence: "weekly" } } };
    expect(changesOf([theme, goal, topic, digest]).map((change) => change.label)).toEqual([
      "Changed the theme (theme, accent words)",
      "Changed the writing goal (posts per month)",
      "Added the topic “Databases”",
      "Changed the newsletter digest (enabled)",
    ]);
  });

  it("describes a dictionary word and a checker rule", () => {
    const base = row("a", null, "", "");
    const word = { ...base, tool: "grammar.add_word", target_id: "Kubernetes", before: { grammar: { word: "Kubernetes", on: false } }, after: { grammar: { word: "Kubernetes", on: true } } };
    const rule = { ...base, id: "b", tool: "grammar.set_rule", target_id: "SpellCheck", before: { grammar: { rule: "SpellCheck", on: true } }, after: { grammar: { rule: "SpellCheck", on: false } } };
    expect(changesOf([word, rule]).map((change) => change.label)).toEqual(["Added “Kubernetes” to the dictionary", "Turned the checker rule SpellCheck off"]);
  });

  it("describes the drafts a tool made", () => {
    const base = row("a", null, "", "");
    const made = (count: number, again = {}) => ({ drafts: { made: Array.from({ length: count }, (_, index) => ({ slug: `d${index}`, title: "t" })), again } });
    const copy = { ...base, tool: "docs.duplicate", before: made(0), after: made(1, { from: "wal" }) };
    const idea = { ...base, id: "b", tool: "ideas.make_draft", before: made(0), after: made(1) };
    const template = { ...base, id: "c", tool: "series.from_template", target_id: "inside", before: made(0), after: made(3) };
    expect(changesOf([copy, idea, template]).map((change) => change.label)).toEqual([
      "Copied wal into the draft d0",
      "Made the draft d0 from an idea",
      "Started the series inside from a template (3 drafts)",
    ]);
  });

  it("undoes a run newest first, leaves alone what was edited since and says so", async () => {
    const changes = changesOf([row("a", null, "one", "uno"), row("b", null, "two", "dos"), row("c", null, "three", "tres")]);
    const order: string[] = [];
    const { done, skipped } = await undoMany(changes, async (head) => {
      order.push(head);
      if (head === "b") throw new Error("You edited this passage since.");
      return { id: `${head}'` };
    });
    expect(order).toEqual(["c", "b", "a"]);
    expect(done.map((change) => change.head)).toEqual(["c'", "a'"]);
    expect(skipped.map((entry) => entry.change.head)).toEqual(["b"]);
    expect(undoSummary(done, skipped)).toBe("Undid 2 of 3 changes. “Changed “two” to “dos”” was left alone: You edited this passage since.");
    expect(undoSummary(done, [])).toBe("Undid 2 changes.");

    order.length = 0;
    await undoMany(done, async (head) => ({ id: `${order.push(head)}` }));
    expect(order, "what was done, handed over again, is put back oldest first").toEqual(["a'", "c'"]);
  });

  it("knows which later change was made on top of an earlier one", () => {
    const [first, onTop, elsewhere] = changesOf([row("a", null, "one two", "uno dos"), row("b", null, "dos", "zwei"), row("c", null, "three", "tres")]);
    expect(builtOn(onTop, first)).toBe(true);
    expect(builtOn(elsewhere, first)).toBe(false);
    const fields = (id: string, before: JournalEntry["before"], after: JournalEntry["after"]) => changesOf([{ ...row(id, null, "", ""), tool: "docs.set_metadata", before, after }])[0];
    expect(builtOn(fields("t2", { title: "B" }, { title: "C" }), fields("t1", { title: "A" }, { title: "B" }))).toBe(true);
    expect(builtOn(fields("s", { summary: "x" }, { summary: "y" }), fields("t1", { title: "A" }, { title: "B" }))).toBe(false);
  });
});

describe("the labels of publishing and deleting", () => {
  const entry = (tool: string, target: string, before: JournalEntry["before"], after: JournalEntry["after"]): JournalEntry => ({
    id: "x",
    run_id: "r1",
    actor: "assistant",
    tool,
    target_kind: "lifecycle",
    target_id: target,
    before,
    after,
    state: "applied",
    parent_id: null,
    created_at: "2026-12-20T00:00:00Z",
  });

  it("says what a status change did, with the time of a schedule in the owner's zone", () => {
    const published = changesOf([entry("docs.set_status", "wal", { lifecycle: { status: "draft", scheduled_at: null } }, { lifecycle: { status: "published", scheduled_at: null } })]);
    expect(published[0].label).toBe("Published wal");
    const scheduled = changesOf([entry("docs.set_status", "wal", { lifecycle: { status: "draft", scheduled_at: null } }, { lifecycle: { status: "scheduled", scheduled_at: "2099-01-01T09:00:00Z" } })]);
    expect(scheduled[0].label).toBe("Scheduled wal for 1 Jan 2099 · 09:00");
    const back = changesOf([entry("docs.set_status", "wal", { lifecycle: { status: "published", scheduled_at: null } }, { lifecycle: { status: "draft", scheduled_at: null } })]);
    expect(back[0].label).toBe("Moved wal back to a draft");
  });

  it("names what a deletion removed", () => {
    const gone = (tool: string, before: JournalEntry["before"]) => changesOf([entry(tool, "k", before, {})])[0].label;
    expect(gone("docs.delete", { document: { slug: "wal", title: "On the log", status: "published" } })).toBe("Deleted the document “On the log”");
    expect(gone("glossary.delete", { term: { term: "Checkpoint", definition: "d" } })).toBe("Deleted the term “Checkpoint”");
    expect(gone("redirects.delete", { redirect: { from: "/old", to: "/new" } })).toBe("Removed the redirect from /old");
    expect(gone("ideas.delete", { idea: { title: "Vacuum", topic: null, target_date: null, note: null } })).toBe("Removed idea “Vacuum”");
    expect(gone("series.delete", { series: { name: "Inside Postgres", description: "", status: "ongoing", planned_parts: [], outcomes: [], completion: "" } })).toBe("Deleted the series “Inside Postgres”");
  });
});

describe("the labels of moderation", () => {
  const entry = (tool: string, before: JournalEntry["before"], after: JournalEntry["after"]): JournalEntry => ({
    id: "m",
    run_id: "r1",
    actor: "assistant",
    tool,
    target_kind: "note",
    target_id: "k",
    before,
    after,
    state: "applied",
    parent_id: null,
    created_at: "2026-12-20T00:00:00Z",
  });
  const label = (tool: string, before: JournalEntry["before"], after: JournalEntry["after"]) => changesOf([entry(tool, before, after)])[0].label;

  it("names who and what, and never shows a review link's address", () => {
    expect(label("guestbook.approve", { note: { name: "Ada", body: "Hi", approved: false } }, { note: { name: "Ada", body: "Hi", approved: true } })).toBe("Approved the note from Ada");
    expect(label("guestbook.delete", { note: { name: "Ada", body: "Lovely posts", approved: true } }, { note: null })).toBe("Deleted the note from Ada: “Lovely posts”");
    expect(label("comments.delete", { comment: { name: "Bo", body: "Nice", post_slug: "wal" } }, { comment: null })).toBe("Deleted Bo’s comment on wal: “Nice”");
    expect(label("docs.remove_change_note", { change_note: { slug: "wal", note: "Fixed a typo", date: "2026-12-03" } }, { change_note: null })).toBe("Removed the change note “Fixed a typo” from wal");
    expect(label("reviews.revoke_link", { review_link: { slug: "wal", access: "comment", state: "open" } }, { review_link: { slug: "wal", access: "comment", state: "revoked" } })).toBe("Closed the comment link to wal");
  });
});

describe("saved views", () => {
  it("says whether a view was made or changed", () => {
    const base = row("a", null, "", "");
    const view = (name: string, query: string) => ({ name, status: "draft", query, sort: "updated" });
    const made = { ...base, tool: "library.save_view", target_id: "stale", before: { view: null }, after: { view: view("Stale", "") } };
    const changed = { ...base, id: "b", tool: "library.save_view", target_id: "stale", before: { view: view("Stale", "") }, after: { view: view("Stale", "wal") } };
    expect(changesOf([made, changed]).map((change) => change.label)).toEqual(["Saved the view “Stale”", "Changed the view “Stale”"]);
  });
});

describe("review comments and sample content", () => {
  it("names what changed without the comment's words", () => {
    const base = row("a", null, "", "");
    const resolved = { ...base, tool: "reviews.resolve_comment", target_id: "c", before: { review_comment: { slug: "wal", resolved: false } }, after: { review_comment: { slug: "wal", resolved: true } } };
    const hidden = { ...base, id: "b", tool: "sample.set_shown", target_id: "content", before: { sample: { shown: true } }, after: { sample: { shown: false } } };
    expect(changesOf([resolved, hidden]).map((change) => change.label)).toEqual(["Resolved a review comment on wal", "Hid the sample content"]);
  });
});

describe("media", () => {
  const entry = (tool: string, before: JournalEntry["before"], after: JournalEntry["after"]): JournalEntry => ({
    id: "o",
    run_id: "r1",
    actor: "assistant",
    tool,
    target_kind: "operation",
    target_id: tool,
    before,
    after,
    state: "applied",
    parent_id: null,
    created_at: "2026-12-20T00:00:00Z",
  });

  it("names the file a removal took and keeps Undo", () => {
    const [removed] = changesOf([entry("media.delete", { media: { url: "/uploads/a.png", original_name: "diagram.png", mime: "image/png", byte_size: 10 } }, { media: null })]);
    expect(removed).toMatchObject({ canUndo: true, label: "Removed the file “diagram.png”" });
  });
});

describe("replies, notifications and the Calendar", () => {
  it("names each change without a reviewer's words", () => {
    const base = row("a", null, "", "");
    const reply = { ...base, tool: "reviews.reply", target_id: "r", before: { reply: null }, after: { reply: { slug: "wal", parent: "c", anchor: "", body: "Fixed." } } };
    const read = { ...base, id: "b", tool: "notifications.mark_read", target_id: "inbox", before: { notifications: { ids: ["x"], read: false } }, after: { notifications: { ids: ["x"], read: true } } };
    const moved = { ...base, id: "c", tool: "calendar.move_post", target_id: "wal", before: { lifecycle: { status: "scheduled", scheduled_at: "2026-12-24T09:00:00Z" } }, after: { lifecycle: { status: "scheduled", scheduled_at: "2026-12-25T09:00:00Z" } } };
    expect(changesOf([reply, read, moved]).map((change) => change.label)).toEqual([
      "Replied to a reviewer on wal: “Fixed.”",
      "Marked 1 notification read",
      "Moved wal to 25 Dec 2026 · 09:00",
    ]);
  });
});

describe("undoChange", () => {
  it("sends the same idempotency key again when the first press got no answer", async () => {
    const keys: (string | null)[] = [];
    const fetchStub = vi.fn(async (_url: string, init: RequestInit) => {
      keys.push(new Headers(init.headers).get("idempotency-key"));
      if (keys.length === 1) throw new TypeError("network lost");
      return new Response("{}", { status: 200 });
    });
    vi.stubGlobal("fetch", fetchStub);
    await undoChange("row-1");
    vi.unstubAllGlobals();
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBeTruthy();
    expect(keys[1]).toBe(keys[0]);
  });

  it("uses a new key for each press", async () => {
    const keys: (string | null)[] = [];
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      keys.push(new Headers(init.headers).get("idempotency-key"));
      return new Response("{}", { status: 200 });
    });
    await undoChange("row-1");
    await undoChange("row-1");
    vi.unstubAllGlobals();
    expect(keys[0]).not.toBe(keys[1]);
  });
});

describe("memory", () => {
  it("names the note that was kept", () => {
    const base = row("a", null, "", "");
    const kept = { ...base, tool: "memory.remember", target_kind: "memory", target_id: "m", before: { memory: null }, after: { memory: { body: "Prefers short posts", always: false } } };
    expect(changesOf([kept]).map((change) => change.label)).toEqual(["Remembered “Prefers short posts”"]);
  });
});

describe("due dates", () => {
  it("names the draft and the date", () => {
    const base = row("a", null, "", "");
    const set = { ...base, tool: "calendar.set_due", target_kind: "due", target_id: "wal", before: { due: null }, after: { due: "2027-01-02" } };
    const cleared = { ...base, id: "b", tool: "calendar.set_due", target_kind: "due", target_id: "wal", before: { due: "2027-01-02" }, after: { due: null } };
    expect(changesOf([set, cleared]).map((change) => change.label)).toEqual(["Set the due date of wal to 2027-01-02", "Cleared the due date of wal"]);
  });
});

describe("draftForNewPost", () => {
  const made = (tool: string, ...drafts: { slug: string; title: string }[]): JournalEntry => ({ ...row("a", null, "", ""), tool, after: { drafts: { made: drafts, again: {} } } });
  const started = made("docs.start_draft", { slug: "wal", title: "Write-ahead logs" });
  const untouched = { saved: false, title: "", body: "\n" };

  it("is the draft just started, for a new post nothing is written in", () => {
    expect(draftForNewPost([started], untouched)).toBe("wal");
    expect(draftForNewPost([started], { ...untouched, title: " write-ahead logs " })).toBe("wal");
    expect(draftForNewPost([made("ideas.make_draft", { slug: "wal", title: "Write-ahead logs" })], untouched)).toBe("wal");
  });

  it("is nothing once the post is saved, has words, or is about something else", () => {
    expect(draftForNewPost([started], { ...untouched, saved: true })).toBeNull();
    expect(draftForNewPost([started], { ...untouched, body: "My own words." })).toBeNull();
    expect(draftForNewPost([started], { ...untouched, title: "Raft" })).toBeNull();
  });

  it("is nothing for a copy of another post or for several drafts at once", () => {
    expect(draftForNewPost([made("docs.duplicate", { slug: "wal-copy", title: "Write-ahead logs" })], untouched)).toBeNull();
    expect(draftForNewPost([started, made("docs.start_draft", { slug: "raft", title: "Raft" })], untouched)).toBeNull();
  });
});
