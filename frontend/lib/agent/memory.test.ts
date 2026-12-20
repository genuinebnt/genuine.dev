import { describe, expect, it } from "vitest";
import { describeCall, usage } from "./memory";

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

  it("shows the note a memory proposal would keep, with buttons that say what they do", () => {
    const described = describeCall({ id: "c1", tool: "memory.remember", args: { text: "  Prefers short posts " } });
    expect(described).toMatchObject({ title: "Remember this", detail: "Prefers short posts", allow: "Remember", refuse: "Not now" });
  });

  it("says when a note applies to every request", () => {
    expect(describeCall({ id: "c1", tool: "memory.remember", args: { text: "x", always: true } }).title).toBe("Remember this for every request");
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
    expect(describeCall({ id: "c14", tool: "docs.duplicate", args: { slug: "wal" } })).toMatchObject({ allow: "Make the copy", detail: "Copy: wal" });
    expect(describeCall({ id: "c15", tool: "series.from_template", args: { template: "deep-dive", name: "Inside" } })).toMatchObject({ allow: "Start the series", detail: "Name: Inside\nTemplate: deep-dive" });
  });

  it("falls back to the tool's name for any other call", () => {
    expect(describeCall({ id: "c2", tool: "docs.delete", args: {} })).toMatchObject({ detail: "docs.delete", allow: "Allow", refuse: "Refuse" });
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
