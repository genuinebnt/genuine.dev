import { describe, expect, it } from "vitest";
import { acceptableTogether, describeCall, filterMemories, memoryCounts, scopeChoices, scopeWords, usage, type MemoryItem } from "./memory";

describe("describeCall", () => {
  it("shows a draft change as the words that go and the words that come", () => {
    const described = describeCall({
      id: "c4",
      tool: "docs.replace_text",
      args: { slug: "wal", quote: "is quite a bit faster", replacement: "is far faster" },
    });
    expect(described.title).toBe("Change “wal”");
    expect(described.diff?.filter((part) => part.op === "del").map((part) => part.text.trim())).toEqual(["quite a bit"]);
    expect(described.diff?.filter((part) => part.op === "ins").map((part) => part.text.trim())).toEqual(["far"]);
    expect(described.allow).toBe("Change the draft");
  });

  it("shows what would leave the site when a call waits because the run read someone else's words", () => {
    const search = describeCall({ id: "c7", tool: "web.research", args: { question: "Is MySecretDraft out yet?" } });
    expect(search).toMatchObject({ title: "Search the web for this", allow: "Search" });
    expect(search.detail).toContain("Is MySecretDraft out yet?");
    expect(search.detail).toContain("text you did not write");
  });

  it("never asks for a yes to a name alone: a call it has no words for shows its arguments", () => {
    expect(describeCall({ id: "c8", tool: "notes.archive", args: { id: 7, reason: "old" } }).detail).toBe("notes.archive\nid: 7\nreason: old");
  });

  it("shows the whole text an append would write, so nothing is allowed unseen", () => {
    const described = describeCall({ id: "c6", tool: "docs.append_text", args: { slug: "wal", markdown: "## The log\n\nIt is written first.\n" } });
    expect(described).toMatchObject({ title: "Write into “wal”", detail: "## The log\n\nIt is written first.", allow: "Add the text", refuse: "Leave it" });
  });

  it("says what a diagram would hold by the names on its boxes", () => {
    const described = describeCall({
      id: "c5",
      tool: "docs.insert_diagram",
      args: { slug: "wal", after: "Writes go to the log", nodes: [{ id: "api", label: "API" }, { id: "log", label: "Log" }], edges: [{ from: "api", to: "log", label: "append" }] },
    });
    expect(described.title).toBe("Add a diagram to “wal”");
    expect(described.detail).toBe("After “Writes go to the log”\nBoxes: API, Log\nAPI → Log (append)");
  });

  it("says what would change in a drawing, a box that is new by its name", () => {
    const edits = [{ do: "add", id: "dead", label: "Dead letters" }, { do: "connect", from: "worker", to: "dead", label: "after 5 tries", dashed: true }];
    const described = describeCall({ id: "c6", tool: "docs.change_diagram", args: { slug: "wal", quote: "api -> log", edits } });
    expect(described).toMatchObject({ title: "Change a drawing in “wal”", detail: "Add a box, “Dead letters”\nAdd a dashed arrow from worker to Dead letters, “after 5 tries”" });
  });

  it("shows the code a demo would add and what it prints", () => {
    const described = describeCall({ id: "c23", tool: "docs.insert_demo", args: { slug: "wal", after: "Writes go to the log", language: "python", code: "print(1)\n", output: "1" } });
    expect(described).toMatchObject({ title: "Add a demo to “wal”", allow: "Add the demo", refuse: "Leave it", detail: "After “Writes go to the log”\npython, with Run\nprint(1)\nPrints:\n1" });
  });

  it("shows the note a memory proposal would keep, with buttons that say what they do", () => {
    const described = describeCall({ id: "c1", tool: "memory.remember", args: { text: "  Prefers short posts " } });
    expect(described).toMatchObject({ title: "Remember this", detail: "Prefers short posts", allow: "Remember", refuse: "Not now" });
  });

  it("says when a note applies to every request", () => {
    expect(describeCall({ id: "c1", tool: "memory.remember", args: { text: "x", always: true } }).title).toBe("Remember this for every request");
  });

  it("names the one post or series a note would be about", () => {
    expect(describeCall({ id: "c1", tool: "memory.remember", args: { text: "x", post: "wal" } }).title).toBe("Remember this about the post “wal”");
    expect(describeCall({ id: "c1", tool: "memory.remember", args: { text: "x", series: "storage" } }).title).toBe("Remember this about the series “storage”");
  });

  it("words an idea being added, with its fields on separate lines", () => {
    const described = describeCall({ id: "c4", tool: "ideas.add", args: { title: " Lock-free queues ", topic: "databases", note: "ABA first" } });
    expect(described).toMatchObject({ title: "Add an idea", allow: "Add the idea", refuse: "Leave it" });
    expect(described.detail).toBe("Title: Lock-free queues\nTopic: databases\nNote: ABA first");
  });

  it("words a glossary term and a redirect for the Allow card", () => {
    expect(describeCall({ id: "c5", tool: "glossary.add", args: { term: "WAL", definition: "Write-ahead log" } })).toMatchObject({
      title: "Define a term",
      allow: "Add the term",
      detail: "Term: WAL\nDefinition: Write-ahead log",
    });
    expect(describeCall({ id: "c6", tool: "redirects.set", args: { from: "/a", to: "/b" } })).toMatchObject({ allow: "Set the redirect", detail: "From: /a\nTo: /b" });
  });

  it("words a tag merge and a tag removal for the Allow card", () => {
    expect(describeCall({ id: "c7", tool: "tags.merge", args: { from: ["rustlang", "rust-lang"], into: "rust" } })).toMatchObject({
      title: "Rename or merge tags",
      allow: "Change the tags",
      detail: "Tags: rustlang, rust-lang\nBecome: rust",
    });
    expect(describeCall({ id: "c8", tool: "tags.remove", args: { tags: ["old"] } })).toMatchObject({ allow: "Remove the tags", detail: "Tags: old" });
  });

  it("words the series tools for the Allow card", () => {
    expect(describeCall({ id: "c9", tool: "series.create", args: { name: "Inside Postgres", status: "in_progress" } })).toMatchObject({ title: "Start a series", allow: "Start the series", detail: "Name: Inside Postgres\nStatus: in_progress" });
    expect(describeCall({ id: "c10", tool: "series.set_parts", args: { series: "alpha", parts: ["a2", "a1"] } })).toMatchObject({ allow: "Set the parts", detail: "Series: alpha\nParts, in order: a2, a1" });
  });

  it("words a change note, a social card and a review link for the Allow card", () => {
    expect(describeCall({ id: "c11", tool: "docs.add_change_note", args: { slug: "wal", note: "Added checkpoints" } })).toMatchObject({ allow: "Add the note", detail: "Post: wal\nReaders will see: Added checkpoints" });
    expect(describeCall({ id: "c12", tool: "docs.set_social", args: { slug: "wal", layout: "quote", quote: "Log first" } })).toMatchObject({ allow: "Set the card", detail: "Post: wal\nLayout: quote\nQuote: Log first" });
    expect(describeCall({ id: "c14", tool: "docs.set_metadata", args: { slug: "wal", title: "Write-ahead logging", tags: ["db", "logs"], alt_text: [{ src: "/u/a.png", alt: "A queue" }] } })).toMatchObject({ allow: "Save the change", detail: "Draft: wal\nTitle: Write-ahead logging\nTags: db, logs\nAlt text for 1 image" });
    expect(describeCall({ id: "c13", tool: "reviews.create_link", args: { slug: "wal", access: "read", expires: "1d" } })).toMatchObject({ allow: "Open the link", detail: "Draft: wal\nReviewers can: read\nOpen for: 1d" });
  });

  it("words a settings change for the Allow card, one line per field", () => {
    expect(describeCall({ id: "c20", tool: "settings.set_theme", args: { theme: "nord", accent_words: false } })).toMatchObject({ title: "Change the site theme", allow: "Save the change", detail: "theme: nord\naccent words: false" });
  });

  it("words the dictionary and checker tools for the Allow card", () => {
    expect(describeCall({ id: "c21", tool: "grammar.add_word", args: { word: "Kubernetes" } })).toMatchObject({ allow: "Add the word", detail: "Word: Kubernetes" });
    expect(describeCall({ id: "c22", tool: "grammar.set_rule", args: { rule: "SpellCheck", enabled: false } })).toMatchObject({ title: "Turn a checker rule off", allow: "Turn it off", detail: "Rule: SpellCheck" });
  });

  it("words the draft-making tools for the Allow card", () => {
    expect(describeCall({ id: "c13b", tool: "docs.start_draft", args: { title: "How vacuum works", kind: "wiki", tags: ["postgres"], body: "Dead rows stay." } })).toMatchObject({
      title: "Start a wiki page as a draft",
      detail: "Title: How vacuum works\nTags: postgres\n\nDead rows stay.",
    });
    expect(describeCall({ id: "c14", tool: "docs.duplicate", args: { slug: "wal" } })).toMatchObject({ allow: "Make the copy", detail: "Copy: wal" });
    expect(describeCall({ id: "c15", tool: "series.from_template", args: { template: "deep-dive", name: "Inside" } })).toMatchObject({ allow: "Start the series", detail: "Name: Inside\nTemplate: deep-dive" });
  });

  it("falls back to the tool's name for any other call", () => {
    expect(describeCall({ id: "c2", tool: "newsletter.send", args: {} })).toMatchObject({ detail: "newsletter.send", allow: "Allow", refuse: "Refuse" });
  });

  it("survives arguments of the wrong shape", () => {
    expect(describeCall({ id: "c3", tool: "memory.remember", args: null }).detail).toBeUndefined();
  });
});

describe("usage", () => {
  const now = new Date("2026-12-19T12:00:00Z");
  it("says so when a memory was never recalled", () => {
    expect(usage({ uses: 0, last_used_at: null }, now)).toBe("not used yet");
  });
  it("counts days since the last use", () => {
    expect(usage({ uses: 3, last_used_at: "2026-12-17T10:00:00Z" }, now)).toBe("3 uses · last 2 days ago");
    expect(usage({ uses: 1, last_used_at: "2026-12-19T01:00:00Z" }, now)).toBe("1 use · last today");
  });
});

describe("describeCall for the actions that cannot be taken lightly", () => {
  const call = (tool: string, args: Record<string, unknown>) => describeCall({ id: "c1", tool, args } as Parameters<typeof describeCall>[0]);

  it("says plainly what publishing does, including the email", () => {
    const published = call("docs.set_status", { slug: "wal", status: "published" });
    expect(published).toMatchObject({ title: "Publish “wal” now", allow: "Publish now" });
    expect(published.detail).toContain("email");
  });

  it("shows the time of a schedule and the way back to a draft", () => {
    expect(call("docs.set_status", { slug: "wal", status: "scheduled", scheduled_at: "2099-01-01T09:00:00Z" })).toMatchObject({ allow: "Schedule it", detail: "It goes live at 2099-01-01T09:00:00Z." });
    expect(call("docs.set_status", { slug: "wal", status: "draft" })).toMatchObject({ allow: "Move to draft" });
  });

  it("names the thing a deletion removes and what Undo does", () => {
    const deleted = call("docs.delete", { slug: "wal" });
    expect(deleted).toMatchObject({ title: "Delete a document", allow: "Delete the document", refuse: "Keep it" });
    expect(deleted.detail).toContain("Document: wal");
    expect(deleted.detail).toContain("Undo makes it again as a draft");
    expect(call("redirects.delete", { from: "/old" })).toMatchObject({ allow: "Remove the redirect" });
    expect(call("series.delete", { slug: "inside-postgres" }).detail).toContain("Series: inside-postgres");
  });
});

describe("describeCall for moderation", () => {
  const call = (tool: string, args: Record<string, unknown>) => describeCall({ id: "c1", tool, args } as Parameters<typeof describeCall>[0]);

  it("says what approving and closing do and how to take them back", () => {
    expect(call("guestbook.approve", { id: "n1" })).toMatchObject({ allow: "Approve the note" });
    expect(call("guestbook.approve", { id: "n1" }).detail).toContain("Undo hides it again");
    expect(call("reviews.revoke_link", { slug: "wal" })).toMatchObject({ title: "Close a review link early", allow: "Close the link" });
  });

  it("says that an operation cannot be taken back", () => {
    expect(call("newsletter.send_test", { template: "digest" })).toMatchObject({ allow: "Send the test" });
    expect(call("newsletter.send_test", {}).detail).toContain("new-post");
    expect(call("backup.run", {}).detail).toContain("cannot be taken back");
    expect(call("github.sync", {})).toMatchObject({ allow: "Send to GitHub" });
  });

  it("names the thing a moderation deletion removes", () => {
    expect(call("docs.remove_change_note", { slug: "wal", id: "x1" })).toMatchObject({ allow: "Remove the note" });
  });
});

describe("describeCall for media", () => {
  it("names the file a removal takes out of the library", () => {
    const removal = describeCall({ id: "c1", tool: "media.delete", args: { url: "/uploads/a-1000x500.png" } } as Parameters<typeof describeCall>[0]);
    expect(removal).toMatchObject({ title: "Delete a file from the library", allow: "Remove the file" });
    expect(removal.detail).toContain("File: /uploads/a-1000x500.png");
  });

  it("says that an attached picture stops being private", () => {
    const adding = describeCall({ id: "c1", tool: "media.add_attached", args: { file: "f1", name: "Whiteboard.jpg" } } as Parameters<typeof describeCall>[0]);
    expect(adding).toMatchObject({ allow: "Add the picture", refuse: "Keep it private" });
    expect(adding.detail).toContain("Picture: Whiteboard.jpg\nIt can then stand in a post, and anyone with its address can open it.");
  });
});

describe("describeCall for a saved view", () => {
  it("lists the filter the owner is asked to keep", () => {
    const card = describeCall({ id: "c1", tool: "library.save_view", args: { name: "Stale drafts", status: "draft", sort: "updated" } } as Parameters<typeof describeCall>[0]);
    expect(card).toMatchObject({ title: "Save a Library view", allow: "Save the view" });
    expect(card.detail).toBe("Name: Stale drafts\nStatus: draft\nSort: updated");
  });
});

describe("describeCall for review comments and sample content", () => {
  const call = (tool: string, args: Record<string, unknown>) => describeCall({ id: "c1", tool, args } as Parameters<typeof describeCall>[0]);

  it("says whether a comment is resolved or opened again", () => {
    expect(call("reviews.resolve_comment", { slug: "wal", id: "c" })).toMatchObject({ title: "Resolve a review comment", allow: "Resolve it" });
    expect(call("reviews.resolve_comment", { slug: "wal", id: "c", resolved: false })).toMatchObject({ allow: "Reopen it" });
  });

  it("says what hiding the samples leaves", () => {
    const hide = call("sample.set_shown", { shown: false });
    expect(hide.allow).toBe("Hide the samples");
    expect(hide.detail).toContain("your own documents stay");
    expect(call("sample.set_shown", { shown: true }).allow).toBe("Show the samples");
  });
});

describe("describeCall for replies, notifications and the Calendar", () => {
  const call = (tool: string, args: Record<string, unknown>) => describeCall({ id: "c1", tool, args } as Parameters<typeof describeCall>[0]);

  it("shows the owner the reply the reviewer will read", () => {
    const card = call("reviews.reply", { slug: "wal", id: "c", body: "Fixed in the next draft." });
    expect(card).toMatchObject({ title: "Reply to a reviewer", allow: "Post the reply" });
    expect(card.detail).toBe("Draft: wal\nReply: Fixed in the next draft.");
  });

  it("counts the notifications, or says every unread one", () => {
    expect(call("notifications.mark_read", { ids: ["a", "b"] }).detail).toBe("2 notifications");
    expect(call("notifications.mark_read", {}).detail).toBe("Every unread one among the newest 50");
  });

  it("names the post and its new time", () => {
    const card = call("calendar.move_post", { slug: "wal", scheduled_at: "2026-12-24T09:00:00Z" });
    expect(card).toMatchObject({ title: "Move a scheduled post", allow: "Move it" });
    expect(card.detail).toBe("Post: wal\nNew time: 2026-12-24T09:00:00Z");
  });
});

describe("describeCall for a due date", () => {
  it("says whether the date is set or cleared", () => {
    const call = (args: Record<string, unknown>) => describeCall({ id: "c1", tool: "calendar.set_due", args } as Parameters<typeof describeCall>[0]);
    expect(call({ slug: "wal", due: "2027-01-02" })).toMatchObject({ title: "Set a due date", allow: "Set the date", detail: "Draft: wal\nDue: 2027-01-02" });
    expect(call({ slug: "wal", due: null })).toMatchObject({ title: "Clear a due date", allow: "Clear the date" });
  });
});

describe("memory segments", () => {
  const note = (over: Partial<MemoryItem>): MemoryItem => ({
    id: "x",
    body: "x",
    scope: "global",
    scope_ref: null,
    state: "approved",
    always: false,
    uses: 0,
    last_used_at: null,
    trashed_at: null,
    created_at: "2026-12-01T00:00:00Z",
    origin: null,
    ...over,
  });
  const items = [
    note({ id: "a", always: true }),
    note({ id: "b", state: "proposed" }),
    note({ id: "c", scope: "document", scope_ref: "wal" }),
  ];

  it("counts each segment over the whole list", () => {
    expect(memoryCounts(items)).toEqual({ all: 3, proposed: 1, always: 1 });
  });

  it("combines a segment with a scope", () => {
    expect(filterMemories(items, "proposed", "any").map((n) => n.id)).toEqual(["b"]);
    expect(filterMemories(items, "all", "document").map((n) => n.id)).toEqual(["c"]);
    expect(filterMemories(items, "always", "document")).toEqual([]);
  });

  it("names where a note applies", () => {
    expect(scopeWords(items[0])).toBe("everywhere");
    expect(scopeWords(items[2])).toBe("post “wal”");
  });
});

describe("what one press may accept together", () => {
  const call = (tool: string, args: Record<string, unknown> = {}) => ({ id: tool, tool, args });

  it("takes changes Undo can take back", () => {
    const calls = [call("docs.replace_text"), call("docs.set_metadata"), call("glossary.add"), call("tags.merge")];
    expect(acceptableTogether(calls)).toEqual(calls);
  });

  it("leaves out what goes live, leaves the site, deletes something or is not known", () => {
    const calls = [call("docs.set_status", { status: "published" }), call("docs.set_status", { status: "scheduled" }), call("newsletter.send_test"), call("docs.delete"), call("tags.remove"), call("reviews.create_link"), call("web.research"), call("asm.view"), call("drafting.suggest"), call("made.up_later")];
    expect(acceptableTogether(calls)).toEqual([]);
  });
});

describe("where a note can count", () => {
  const series = { slug: "inside-postgres", name: "Inside Postgres" };

  it("offers the last post and its series by name, and only everywhere when there is no post", () => {
    expect(scopeChoices({ slug: "wal", title: "Write-ahead logs", series }).map(({ scope, reference, detail }) => [scope, reference, detail])).toEqual([
      ["global", undefined, "Every conversation"],
      ["document", "wal", "Write-ahead logs"],
      ["series", "inside-postgres", "Inside Postgres"],
    ]);
    expect(scopeChoices(null).map((choice) => choice.scope)).toEqual(["global"]);
  });
});
