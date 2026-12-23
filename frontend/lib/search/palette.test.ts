import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { IndexDocument, SearchResponse } from "../api";
import { buildGroups, CLOSED, fuse, onlyTopic, paletteReducer, scopeCounts, tallyText, topicHits, type Command, type GroupInput } from "./palette";

const doc = (slug: string, kind: string, tags: string[] = []): IndexDocument => ({
  slug,
  kind,
  href: `/${kind}/${slug}`,
  title: slug,
  summary: null,
  reading_min: 3,
  date: null,
  topic: null,
  tags,
});

const documents = [doc("queue", "post"), doc("skip-locked", "post"), doc("atomics", "wiki")];
const theme: Command = { id: "theme", section: "site", label: "Toggle theme", run: () => {} };

const input = (over: Partial<GroupInput>): GroupInput => ({
  query: "que",
  scope: "all",
  documents,
  typeahead: [],
  tags: [],
  server: null,
  commands: [theme],
  ...over,
});

const server = (over: Partial<SearchResponse>): SearchResponse => ({ text: [], code: [], meaning: null, ...over });

describe("stepping through the palette", () => {
  const after = (...events: Parameters<typeof paletteReducer>[1][]) => events.reduce(paletteReducer, CLOSED);

  it("lists the row's actions on a second ⌘K and puts them away on a third", () => {
    const listed = after({ type: "toggle" }, { type: "type", query: "raft" }, { type: "toggle" });
    expect(listed).toMatchObject({ open: true, query: "raft", actions: { query: "", selected: 0 } });
    expect(paletteReducer(listed, { type: "toggle" })).toMatchObject({ open: true, query: "raft", actions: null });
  });

  it("types and moves in the actions while they are listed, leaving the results as they were", () => {
    const listed = after({ type: "toggle" }, { type: "type", query: "raft" }, { type: "move", by: 2, count: 5 }, { type: "toggle" });
    const used = [{ type: "type", query: "co" } as const, { type: "move", by: 1, count: 2 } as const].reduce(paletteReducer, listed);
    expect(used).toMatchObject({ query: "raft", selected: 2, actions: { query: "co", selected: 1 } });
  });

  it("goes back one step at a time: actions, the assistant, the words, then out", () => {
    const steps = [after({ type: "toggle" }, { type: "type", query: "raft" }, { type: "toggleAssistant" }, { type: "toggle" })];
    for (let i = 0; i < 4; i++) steps.push(paletteReducer(steps[i], { type: "back" }));
    expect(steps.map(({ open, scope, query, actions }) => [open, scope, query, actions !== null])).toEqual([
      [true, "ask", "", true],
      [true, "ask", "", false],
      [true, "all", "raft", false],
      [true, "all", "", false],
      [false, "all", "", false],
    ]);
  });
});

describe("fuse", () => {
  it("ranks a document found by several tiers above one found by one", () => {
    const fused = fuse([
      [{ slug: "a", match: "title" }, { slug: "b", match: "title" }],
      [{ slug: "b", match: "text" }],
    ]);
    expect(fused.map((m) => m.slug)).toEqual(["b", "a"]);
  });

  it("keeps the strongest reason a document was found for", () => {
    const fused = fuse([[{ slug: "a", match: "meaning" }], [{ slug: "a", match: "text" }], [{ slug: "a", match: "title" }]]);
    expect(fused).toEqual([{ slug: "a", match: "title" }]);
  });

  it("lists each document once, whatever the input", () => {
    const match = fc.constantFrom("title", "tag", "text", "meaning") as fc.Arbitrary<"title" | "tag" | "text" | "meaning">;
    const list = fc.array(fc.record({ slug: fc.constantFrom("a", "b", "c", "d"), match }), { maxLength: 8 });
    fc.assert(
      fc.property(fc.array(list, { maxLength: 3 }), (lists) => {
        const slugs = fuse(lists).map((m) => m.slug);
        expect(new Set(slugs).size).toBe(slugs.length);
        expect(new Set(slugs)).toEqual(new Set(lists.flat().map((m) => m.slug)));
      }),
    );
  });
});

describe("buildGroups", () => {
  it("shows the latest documents and the commands before anything is typed", () => {
    const groups = buildGroups(input({ query: "" }));
    expect(groups.map((g) => g.label)).toEqual(["Posts", "Wiki", "Site"]);
  });

  it("labels a server title match and quotes a body match", () => {
    const groups = buildGroups(
      input({
        server: server({
          text: [
            { slug: "skip-locked", title_match: false, snippet: "a \u0002queue\u0003", kind: "post" } as never,
          ],
        }),
        typeahead: [{ id: "queue", field: "title", score: 1 }],
      }),
    );
    const documents = groups.flatMap((group) => group.items).filter((item) => item.type === "doc");
    expect(documents.map((item) => item.type === "doc" && [item.doc.slug, item.match, item.snippet])).toEqual([
      ["queue", "title", null],
      ["skip-locked", "text", "a \u0002queue\u0003"],
    ]);
  });

  it("keeps a scope to its own kind, with no commands or tags", () => {
    const groups = buildGroups(
      input({
        scope: "wiki",
        typeahead: [
          { id: "queue", field: "title", score: 1 },
          { id: "atomics", field: "tag", score: 0.9 },
        ],
        tags: [{ tag: "queues", count: 2 }],
      }),
    );
    expect(groups.map((g) => g.key)).toEqual(["wiki"]);
  });

  it("drops hits the index doesn't know, such as a page published a moment ago", () => {
    const groups = buildGroups(input({ commands: [], typeahead: [{ id: "unknown", field: "title", score: 1 }] }));
    expect(groups).toEqual([]);
  });
});

describe("when the server answers after the browser", () => {
  const library = [...Array.from({ length: 8 }, (_, i) => doc(`post-${i}`, "post")), ...Array.from({ length: 8 }, (_, i) => doc(`wiki-${i}`, "wiki")), ...Array.from({ length: 3 }, (_, i) => doc(`page-${i}`, "page"))];
  const slugs = library.map(({ slug }) => slug);
  const text = (slug: string, title_match = false) => ({ slug, title_match, snippet: null, kind: "post" }) as never;
  const ahead = (slug: string) => ({ id: slug, field: "title" as const, score: 1 });
  const names = (over: Partial<GroupInput>) =>
    buildGroups(input({ documents: library, ...over })).flatMap((group) => group.items.map((item) => (item.type === "doc" ? item.doc.slug : item.type === "command" ? item.command.id : item.type)));

  it("leaves every row already shown where it was, whatever was found and on every tab", () => {
    const some = fc.uniqueArray(fc.constantFrom(...slugs), { maxLength: 12 });
    fc.assert(
      fc.property(some, some, some, fc.constantFrom("all" as const, "post" as const, "wiki" as const, "cmd" as const), (instant, found, near, scope) => {
        const typed = { scope, typeahead: instant.map(ahead), tags: [{ tag: "queues", count: 2 }] };
        const before = names(typed);
        const after = names({ ...typed, server: server({ text: found.map((slug) => text(slug, true)), meaning: near.map((slug) => ({ slug, passage: "near" })) as never }) });
        expect(after.slice(0, before.length)).toEqual(before);
        expect(new Set(after).size).toBe(after.length);
      }),
    );
  });

  it("keeps a command first when only the server finds posts", () => {
    expect(names({ server: server({ text: [text("post-3")] }) })).toEqual(["theme", "post-3"]);
  });

  it("adds titles that arrive after the first rows below them, like the server's", () => {
    expect(names({ lateTypeahead: [ahead("post-3")] })).toEqual(["theme", "post-3"]);
  });

  it("lists more of a kind under a heading of its own below the commands, and says how many there are", () => {
    const groups = buildGroups(input({ documents: library, typeahead: [ahead("post-0"), ahead("post-1")], server: server({ text: ["post-1", "post-2", "post-3", "post-4", "post-5", "wiki-0"].map((slug) => text(slug)) }) }));
    expect(groups.map(({ label, items, found }) => [label, items.length, found])).toEqual([
      ["Posts", 2, undefined],
      ["Site", 1, undefined],
      ["More posts", 3, 4],
      ["Wiki", 1, undefined],
    ]);
  });

  it("carries on the last group instead of starting another", () => {
    const found = { documents: library, typeahead: [ahead("post-0")], server: server({ text: [text("post-1")] }) };
    expect(buildGroups(input({ ...found, scope: "post" })).map(({ label, items }) => [label, items.length])).toEqual([["Posts", 2]]);
    expect(scopeCounts(input(found))).toMatchObject({ all: { count: 3 }, post: { count: 2 } });
  });
});

describe("scopeCounts", () => {
  const typeahead = Array.from({ length: 9 }, (_, i) => ({ id: `post-${i}`, field: "title" as const, score: 1 }));
  const many = [...Array.from({ length: 9 }, (_, i) => doc(`post-${i}`, "post")), ...documents];

  it("counts what each tab would list, and counts everything under All although All shows a few of each kind", () => {
    const found = input({ documents: many, typeahead: [...typeahead, { id: "atomics", field: "title", score: 1 }], tags: [{ tag: "queues", count: 2 }] });
    expect(scopeCounts(found)).toMatchObject({ all: { count: 12, more: false }, post: { count: 9 }, wiki: { count: 1 }, code: { count: 0 }, cmd: { count: 1 } });
    const shown = buildGroups(found).find((g) => g.key === "post")!;
    expect(shown.items.length).toBeLessThan(9);
    expect(shown.found).toBe(9);
  });

  it("says that a tab stops at its cap while more were found", () => {
    const hits = Array.from({ length: 14 }, (_, i) => doc(`hit-${i}`, "post"));
    const counts = scopeCounts(input({ documents: hits, typeahead: hits.map(({ slug }) => ({ id: slug, field: "title", score: 1 })) }));
    expect(tallyText(counts.post)).toBe("12+");
    expect(counts.all.more).toBe(true);
    expect(tallyText({ count: 12, more: false })).toBe("12");
  });

  it("gives the same numbers whichever tab is open, and leaves out what the assistant offers", () => {
    const summarise: Command = { ...theme, id: "agent-summarise", section: "agent" };
    const found = input({ documents: many, typeahead, commands: [summarise, theme] });
    expect(scopeCounts({ ...found, scope: "post" })).toEqual(scopeCounts(found));
    expect(scopeCounts(found).cmd.count).toBe(1);
  });
});

describe("paletteReducer", () => {
  it("opens fresh, whatever was typed before", () => {
    const typed = paletteReducer({ ...CLOSED, open: true }, { type: "type", query: "raft" });
    expect(paletteReducer(paletteReducer(typed, { type: "close" }), { type: "open" })).toEqual({
      ...CLOSED,
      open: true,
    });
  });

  it("cycles the scopes both ways, wrapping round", () => {
    const scopes = ["all", "post", "cmd"] as const;
    const state = { ...CLOSED, open: true, scope: "cmd" as const, selected: 4 };
    expect(paletteReducer(state, { type: "cycle", scopes: [...scopes], by: 1 })).toMatchObject({ scope: "all", selected: 0 });
    expect(paletteReducer({ ...state, scope: "all" }, { type: "cycle", scopes: [...scopes], by: -1 }).scope).toBe("cmd");
  });

  it("goes to the assistant with an empty box and comes back to the same tab and search", () => {
    const searched = { ...CLOSED, open: true, scope: "wiki" as const, query: "raft", selected: 2 };
    const asking = paletteReducer(searched, { type: "toggleAssistant" });
    expect(asking).toMatchObject({ scope: "ask", query: "" });
    const typed = paletteReducer(asking, { type: "type", query: "a follow-up" });
    expect(paletteReducer(typed, { type: "toggleAssistant" })).toMatchObject({ scope: "wiki", query: "raft", selected: 0 });
    expect(paletteReducer(typed, { type: "scope", scope: "code" })).toMatchObject({ scope: "code", query: "raft" });
  });

  it("never moves the selection outside the results", () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: -5, max: 5 })), fc.integer({ min: 1, max: 20 }), (moves, count) => {
        let state = { ...CLOSED, open: true };
        for (const by of moves) state = paletteReducer(state, { type: "move", by, count });
        expect(state.selected).toBeGreaterThanOrEqual(0);
        expect(state.selected).toBeLessThan(count);
      }),
    );
  });
});

describe("buildGroups with a recognised phrase", () => {
  const dated = [
    { ...doc("old", "post"), date: "2026-01-05" },
    { ...doc("fresh", "post", ["rust"]), date: "2026-10-30" },
    { ...doc("book", "wiki"), date: "2026-10-31" },
  ];

  it("lists only documents inside the window and of the kind", () => {
    const groups = buildGroups(input({ query: "", documents: dated, filter: { kind: "post", tag: null, since: "2026-10-01" } }));
    expect(groups.map((g) => g.label)).toEqual(["Posts"]);
    expect(groups[0].items).toHaveLength(1);
  });

  it("lists the documents carrying a tag, and no commands", () => {
    const groups = buildGroups(input({ query: "", documents: dated, filter: { kind: null, tag: "rust", since: null } }));
    expect(groups.flatMap((g) => g.items.map((i) => i.type))).toEqual(["doc"]);
  });

  it("opens with what the reader used before, ahead of the latest documents", () => {
    const groups = buildGroups(input({ query: "", recentDocs: ["atomics"], recentCommands: ["theme"] }));
    expect(groups[0].label).toBe("Recent");
    expect(groups[0].items.map((i) => i.type)).toEqual(["doc", "command"]);
  });
});

describe("buildGroups with utility answers", () => {
  const answer = { id: "calc:result", kind: "calc" as const, title: "42", sub: "6 * 7", copy: "42" };
  const keysOf = (tools: GroupInput["tools"]) => buildGroups(input({ query: "6 * 7", tools })).map((g) => g.key);

  it("puts a calculation above the documents", () => {
    expect(keysOf({ results: [answer], forced: false, commandLike: false })[0]).toBe("tool");
  });

  it("keeps documents first when the text only starts like a command", () => {
    const keys = buildGroups(input({ query: "que", typeahead: [{ id: "queue", field: "title", score: 1 }], tools: { results: [answer], forced: false, commandLike: true } })).map((g) => g.key);
    expect(keys.indexOf("post")).toBeLessThan(keys.indexOf("tool"));
  });

  it("shows only the answers after a leading =", () => {
    expect(keysOf({ results: [answer], forced: true, commandLike: false })).toEqual(["tool"]);
  });
});

describe("the assistant's rows", () => {
  const summarise: Command = { id: "agent-summarise", section: "agent", sectionLabel: "On this post", label: "Summarise this post", run: () => {} };
  const insight: Command = { id: "insight-stale", section: "next", label: "Three posts are out of date", run: () => {} };
  const commands = [insight, summarise, theme];
  const ids = (over: Partial<GroupInput>) =>
    buildGroups(input({ commands, ...over })).flatMap((group) => group.items.map((item) => (item.type === "command" ? item.command.id : item.type)));

  it("never mixes them with results, typed or not, even once used", () => {
    for (const query of ["", "que"]) {
      for (const scope of ["all", "cmd"] as const) {
        const listed = ids({ query, scope, recentCommands: ["agent-summarise", "theme"] });
        expect(listed).toContain("theme");
        expect(listed).not.toContain("agent-summarise");
        expect(listed).not.toContain("insight-stale");
      }
    }
  });

  it("lists only them in the assistant, the page's own actions first under the name the page gives them", () => {
    const groups = buildGroups(input({ query: "", scope: "ask", commands }));
    expect(groups.map((group) => group.label)).toEqual(["On this post", "What should I do next?"]);
  });

  it("still lists one the owner pinned, because pinning is asking for it", () => {
    expect(ids({ query: "", pinned: ["cmd:agent-summarise"] })[0]).toBe("agent-summarise");
  });
});

describe("topic row", () => {
  const withTopic = (slug: string, topic: string | null): IndexDocument => ({ ...doc(slug, "post"), topic });
  const groups = [
    {
      key: "post",
      label: "Posts",
      items: [
        { type: "doc" as const, doc: withTopic("a", "rust"), match: "title" as const, snippet: null },
        { type: "doc" as const, doc: withTopic("b", "rust"), match: "title" as const, snippet: null },
        { type: "doc" as const, doc: withTopic("c", "security"), match: "text" as const, snippet: null },
        { type: "doc" as const, doc: withTopic("d", null), match: "text" as const, snippet: null },
      ],
    },
    { key: "cmd", label: "Commands", items: [{ type: "command" as const, command: theme }] },
  ];
  const topicOf = (d: IndexDocument) => d.topic ?? "";

  it("lists only topics that have hits, most hits first", () => {
    expect(topicHits(groups, topicOf)).toEqual([
      { topic: "rust", count: 2 },
      { topic: "security", count: 1 },
    ]);
  });

  it("narrows to one topic's documents and drops groups left empty", () => {
    const narrowed = onlyTopic(groups, "security", topicOf);
    expect(narrowed).toHaveLength(1);
    expect(narrowed[0].items.map((item) => (item.type === "doc" ? item.doc.slug : ""))).toEqual(["c"]);
  });
});
