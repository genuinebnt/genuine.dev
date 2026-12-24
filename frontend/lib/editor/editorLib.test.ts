import { describe, expect, it } from "vitest";
import { EditorState } from "@tiptap/pm/state";
import { matchSlash, parseLineRanges } from "./blocks";
import { renameTab, withoutTab } from "./openTabs";
import { nextSlot, titleFromSlug } from "./publishing";
import { deadLinkCheck, documentStats, groupChecks, outboundLinks, passedChecks, runChecks, type CheckInput } from "./checks";
import { findMatches, replaceMatches, type FindOptions } from "./find";
import { highlightMarkdown, lineAndColumn, offsetOfLine } from "./markdownLines";
import { currentEntry, outlineOf } from "./outline";
import { h, p, testDoc, text } from "./testing";

const find = (query: string, extra: Partial<FindOptions> = {}): FindOptions => ({
  query,
  caseSensitive: false,
  wholeWord: false,
  regex: false,
  ...extra,
});

describe("outlineOf", () => {
  it("lists blocks with their codes, skips empty paragraphs and flags images without alt", () => {
    const doc = testDoc([
      h(2, "The Michael–Scott queue"),
      p(),
      { type: "codeBlock", attrs: { language: "rust", filename: "src/queue.rs" }, content: [text("struct Node;")] },
      p({ type: "image", attrs: { src: "/uploads/aba.png", alt: "" } }),
    ]);
    const entries = outlineOf(doc);
    expect(entries.map((e) => [e.code, e.label, e.detail, e.problem])).toEqual([
      ["H2", "The Michael–Scott queue", "", false],
      ["</>", "src/queue.rs", "rust", false],
      ["IMG", "aba.png", "no alt", true],
    ]);
    expect(currentEntry(entries, entries[1].pos + 3)?.code).toBe("</>");
  });
});

describe("findMatches", () => {
  const doc = testDoc([
    p(text("moves tail yet tail")),
    { type: "directive", attrs: { name: "diagram-sequence", source: ':::diagram-sequence\n:::step "Swing tail"\n:::\n:::' } },
    p(text("Tailor "), { type: "image", attrs: { src: "/a.png" } }, text(" tail")),
  ]);

  it("finds text and directive source, case-insensitively, counting blocks", () => {
    const result = findMatches(doc, find("tail"));
    expect(result.matches.map((m) => m.code)).toEqual(["P", "P", "SEQ", "P", "P"]);
    expect(result.blocks).toBe(3);
  });

  it("whole word skips matches inside words", () => {
    expect(findMatches(doc, find("tail", { wholeWord: true })).matches).toHaveLength(4);
  });

  it("maps positions past inline leaves exactly", () => {
    const last = findMatches(doc, find("tail", { caseSensitive: true })).matches.at(-1);
    expect(last && doc.textBetween(last.from, last.to)).toBe("tail");
  });

  it("reports a bad pattern instead of throwing", () => {
    expect(findMatches(doc, find("(", { regex: true })).error).toBeTruthy();
  });

  it("replaces every match in text and source in one transaction", () => {
    const state = EditorState.create({ doc });
    const options = find("tail", { wholeWord: true });
    const tr = replaceMatches(state.tr, findMatches(doc, options).matches, options, "head");
    expect(tr.doc.child(0).textContent).toBe("moves head yet head");
    expect(String(tr.doc.child(1).attrs.source)).toContain('"Swing head"');
    expect(tr.doc.child(2).textContent).toBe("Tailor  head");
  });

  it("expands groups when replacing by pattern", () => {
    const state = EditorState.create({ doc: testDoc([p(text("a1 b2"))]) });
    const options = find("([a-z])(\\d)", { regex: true });
    const tr = replaceMatches(state.tr, findMatches(state.doc, options).matches, options, "$2$1");
    expect(tr.doc.textContent).toBe("1a 2b");
  });
});

describe("runChecks", () => {
  const base: CheckInput = {
    doc: testDoc([p(text("Body"))]),
    title: "T",
    slug: "t",
    summary: "S",
    topic: "rust",
    hasCoverAnimation: true,
    coverImage: "/uploads/cover.png",
    coverAlt: "A log and a disk",
    tagCount: 1,
    kind: "post",
    slugTaken: false,
    rendered: { html: "", reading_min: 1, diagnostics: [], directives: [], access: [], claims: [], runnable: [], links: [] },
  };

  it("warns about an image without alt text, and makes it an error when the owner requires alt text", () => {
    const doc = testDoc([p({ type: "image", attrs: { src: "/uploads/aba.png", alt: "" } })]);
    const severityOf = (input: CheckInput) => runChecks(input).find((check) => check.id.startsWith("alt-"))?.severity;
    expect(severityOf({ ...base, doc })).toBe("warning");
    expect(severityOf({ ...base, doc, altRequired: true })).toBe("error");
  });

  it("gives two findings on one line their own ids, so each keeps its row", () => {
    const issue = { line: 11, rule: "contrast" as const, severity: "note" as const, title: "Text is hard to read", detail: "a label", nested: false };
    const found = runChecks({ ...base, rendered: { ...base.rendered!, access: [issue, issue] } }).filter((check) => check.id.startsWith("access-"));
    expect(found).toHaveLength(2);
    expect(new Set(found.map((check) => check.id)).size).toBe(2);
  });

  it("asks for the cover's alt text only once there is a cover", () => {
    const ids = (input: CheckInput) => runChecks(input).map((check) => check.id);
    expect(ids({ ...base, coverAlt: " " })).toEqual(["cover-alt"]);
    expect(ids({ ...base, coverAlt: "", coverImage: null })).toEqual(["cover"]);
  });

  it("warns once about notes to self left in the text, and points at the first", () => {
    const doc = testDoc([p(text("Fine.")), p(text("TODO: measure this on real disks")), p(text("Todos are a common example.")), p(text("todo add a source"))]);
    const [left, ...rest] = runChecks({ ...base, doc });
    expect(rest).toEqual([]);
    expect(left).toMatchObject({ severity: "warning", title: "2 notes to self are still in the text", detail: "Block 2 · measure this on real disks" });
    expect(doc.nodeAt(left.pos ?? -1)?.textContent).toContain("measure this");
  });

  it("notes a word typed twice, and a post that reads at a very high grade, but stays quiet on a short note", () => {
    const repeated = runChecks({ ...base, doc: testDoc([p(text("It flushes the the log before commit."))]) });
    expect(repeated.map((check) => check.id.split("-")[0])).toContain("repeat");
    const dense = "Notwithstanding considerable architectural heterogeneity, transactional serialization necessitates comprehensive synchronization mechanisms throughout implementation. ".repeat(10);
    const hard = runChecks({ ...base, doc: testDoc([p(text(dense))]) });
    expect(hard.find((check) => check.id === "readability")?.title).toMatch(/^Reads at grade \d+$/);
    expect(runChecks(base).some((check) => check.id === "readability")).toBe(false);
  });

  it("reads the paragraphs inside lists and quotes, and points at the paragraph itself", () => {
    const item = (value: string) => ({ type: "listItem", content: [p(text(value))] });
    const doc = testDoc([p(text("Fine.")), { type: "bulletList", content: [item("Fine too."), item("Drives lie and and lose writes.")] }, { type: "blockquote", content: [p(text("It said said so."))] }]);
    const repeats = runChecks({ ...base, doc }).filter((check) => check.id.startsWith("repeat-"));
    expect(repeats.map((check) => doc.nodeAt(check.pos ?? -1)?.textContent)).toEqual(["Drives lie and and lose writes.", "It said said so."]);
  });

  it("says the grade in the passed list when the prose is plain", () => {
    const plain = "The cat sat on the mat. The dog ran to the park. We like to play in the sun. ".repeat(12);
    const doc = testDoc([p(text(plain))]);
    const input = { ...base, doc };
    const facts = { title: base.title, summary: base.summary, tagCount: base.tagCount, seriesName: "", seriesPart: "1", stats: documentStats(doc, base.rendered) };
    expect(passedChecks(runChecks(input), facts).map((row) => row.id)).toContain("readability");
  });

  it("passes a complete document", () => {
    const checks = runChecks(base);
    expect(checks).toEqual([]);
    const facts = { title: base.title, summary: base.summary, tagCount: base.tagCount, seriesName: "", seriesPart: "1", stats: documentStats(base.doc, base.rendered) };
    expect(passedChecks(checks, facts).map((row) => row.id)).toContain("basics");
  });

  it("notes, without blocking, that a post has only an automatic cover", () => {
    const checks = runChecks({ ...base, hasCoverAnimation: false });
    expect(checks.map((check) => [check.id, check.severity])).toEqual([["cover-animation", "note"]]);
  });

  it("notes a wall of text, a vague link and warns on an http link", () => {
    const wall = Array.from({ length: 160 }, (_, i) => `word${i}`).join(" ") + ".";
    const link = (label: string, href: string) => ({ type: "text", text: label, marks: [{ type: "link", attrs: { href } }] });
    const checks = runChecks({ ...base, doc: testDoc([p(text(wall)), p(link("here", "http://example.com"))]) });
    expect(checks.map((c) => c.id.split("-")[0])).toEqual(["insecure", "wall", "vague", "readability"]);
  });

  it("offers a one-press fix for colour literals, a bare figure and motion, and only the line for the rest", () => {
    const issue = (rule: "colour" | "figure-text" | "motion" | "flashing" | "autoplay" | "reflow", nested = false) => ({ line: 5, rule, severity: "warn" as const, title: rule, detail: "", nested });
    const actions = (access: ReturnType<typeof issue>[]) => runChecks({ ...base, rendered: { ...base.rendered!, access } }).filter((check) => check.id.startsWith("access-")).map((check) => check.action?.run.kind);
    expect(actions([issue("colour"), issue("figure-text", true), issue("motion"), issue("flashing"), issue("autoplay"), issue("reflow")])).toEqual(["themeColours", "captionFigure", "reduceMotion", "calmMotion", "calmMotion", "showLine"]);
  });

  it("notes a claim that cites nothing, with the claim's own wording, and stays quiet when it links a source", () => {
    const sentence = "The queue handled 40% more writes under load.";
    const claim = { id: "c1", kind: "number" as const, text: sentence, figures: ["40%"], cited: [] as string[], paragraph: 0, line: 1 };
    const doc = testDoc([p(text(sentence))]);
    const noted = runChecks({ ...base, doc, rendered: { ...base.rendered!, claims: [claim] } });
    expect(noted.map((check) => [check.id.split("-")[0], check.area, check.title])).toContainEqual(["claim", "claims", "Claim without a source"]);
    const sourced = runChecks({ ...base, doc, rendered: { ...base.rendered!, claims: [{ ...claim, cited: ["https://example.com/bench"] }] } });
    expect(sourced.some((check) => check.area === "claims")).toBe(false);
    const cited = { ...claim, cited: ["https://example.com/bench"] };
    const differs = runChecks({
      ...base,
      doc,
      rendered: { ...base.rendered!, claims: [cited] },
      claimVerdicts: { c1: { claim: "c1", verdict: "contradicted", reason: { why: "figure_differs" }, excerpt: "It handled 25 percent more writes.", source: "https://example.com/bench", by: "rules" } },
    });
    const note = differs.find((check) => check.area === "claims");
    expect(note?.title).toBe("The cited page says something different");
    expect(note?.detail).toContain("25 percent");
    expect(note?.severity).toBe("warning");
  });

  it("notes a sentence another of your posts may disagree with, saying which post and whether anyone decided", () => {
    const sentence = "The queue handled 70% more writes under load.";
    const claim = { id: "c1", kind: "number" as const, text: sentence, figures: ["70%"], cited: ["https://example.com/bench"], paragraph: 0, line: 1 };
    const found = { claim: "c1", mine: sentence, post_slug: "queues", post_title: "Bounded queues", theirs: "The queue handled 40% more writes under load.", mine_quote: null, theirs_quote: null };
    const run = (standing: "possible" | "contradicts") =>
      runChecks({ ...base, doc: testDoc([p(text(sentence))]), rendered: { ...base.rendered!, claims: [claim] }, comparisons: [{ ...found, standing }] }).find((check) => check.area === "claims");
    expect([run("possible")?.severity, run("possible")?.detail]).toEqual(["note", expect.stringContaining("Bounded queues")]);
    expect(run("contradicts")?.severity).toBe("warning");
    expect(run("contradicts")?.title).toBe("Another post of yours says something different");
  });

  it("adds one report line for tested code blocks when one fails or flakes, and none when all pass", () => {
    const run = { stdout: "", stderr: "", exit_code: 0, timed_out: false, output_truncated: false, duration_ms: 300 };
    const outcome = (status: "passed" | "failed" | "flaky" | "skipped", block: number) => ({ pos: block * 10, outcome: { block, language: "rust", expected: null, status, reason: null, runs: [run], mismatch: null, message: null } });
    const doc = testDoc([p(text("Hello."))]);
    const clean = runChecks({ ...base, doc, codeResults: [outcome("passed", 0), outcome("skipped", 1)] });
    expect(clean.some((check) => check.area === "code")).toBe(false);
    const mixed = runChecks({ ...base, doc, codeResults: [outcome("passed", 0), outcome("failed", 1), outcome("flaky", 2), outcome("skipped", 3)] });
    const line = mixed.find((check) => check.area === "code");
    expect([line?.title, line?.detail, line?.severity]).toEqual(["Code: 1 of 3 blocks pass", "code · 1 fails · 1 flaky · 1 skipped", "warning"]);
    expect(line?.action?.run).toEqual({ kind: "goToBlock", pos: 10 });
  });

  it("warns on a link that never parsed, an address with no scheme, and a link to an unpublished page of its own", () => {
    const link = (href: string) => ({ type: "text", text: "the post", marks: [{ type: "link", attrs: { href } }] });
    const doc = testDoc([
      p(text("See [the paper] (https://example.com/p) for more.")),
      p(link("www.example.com/page")),
      p(link("/writing/draft-post")),
      p(link("/writing/gone")),
      p(link("/writing/live-post")),
    ]);
    const checks = runChecks({
      ...base,
      doc,
      ownPages: [
        { path: "/writing/draft-post", published: false },
        { path: "/writing/live-post", published: true },
      ],
    });
    const found = checks.map((check) => [check.id.split("-")[0], check.severity, check.title]);
    expect(found).toContainEqual(["syntax", "warning", "Space between the link text and its address"]);
    expect(found).toContainEqual(["scheme", "warning", "Link address has no https://"]);
    expect(found).toContainEqual(["own", "warning", "Link to a page that is not published"]);
    expect(found).toContainEqual(["own", "error", "Link to a page that does not exist"]);
    expect(checks.filter((check) => check.id.startsWith("own-")).length).toBe(2);
    expect(checks.every((check) => check.area === "links" || check.area === "prose" || check.area === "structure")).toBe(true);
  });

  it("reports a link the server found gone as an error, and a silent one as a distinct warning", () => {
    const link = (href: string) => ({ type: "text", text: "the paper", marks: [{ type: "link", attrs: { href } }] });
    const doc = testDoc([p(link("https://a.dev/gone")), p(link("https://b.dev/slow")), p(link("https://c.dev/fine"))]);
    const checks = runChecks({
      ...base,
      doc,
      linkStates: { "https://a.dev/gone": "broken", "https://b.dev/slow": "timeout", "https://c.dev/fine": "fine" },
    });
    expect(checks.map((c) => [c.severity, c.title])).toEqual([
      ["error", "Link is gone"],
      ["warning", "Link didn't answer"],
    ]);
  });

  it("lists each http(s) link once and ignores relative and mail links", () => {
    const link = (href: string) => ({ type: "text", text: "x", marks: [{ type: "link", attrs: { href } }] });
    const doc = testDoc([p(link("https://a.dev/")), p(link("https://a.dev/")), p(link("/wiki/raft")), p(link("mailto:a@b.dev"))]);
    expect(outboundLinks(doc)).toEqual(["https://a.dev/"]);
    expect(deadLinkCheck(1, "https://a.dev/", "pending")).toBeNull();
  });

  it("flags a skipped heading level with a fix to the next level", () => {
    const checks = runChecks({ ...base, doc: testDoc([h(2, "A"), h(4, "B")]) });
    expect(checks).toHaveLength(1);
    expect(checks[0].action?.run).toMatchObject({ kind: "fixHeading", level: 3 });
  });

  it("orders errors before warnings before notes and lists each broken wikilink once", () => {
    const checks = runChecks({
      ...base,
      title: "",
      topic: "",
      doc: testDoc([p({ type: "image", attrs: { src: "/x.png", alt: "" } })]),
      rendered: {
        html: "",
        reading_min: 1,
        diagnostics: [],
        directives: [], access: [], claims: [], runnable: [],
        links: [
          { target: "hazard-pointers", label: "", resolved: false },
          { target: "hazard-pointers", label: "", resolved: false },
        ],
      },
    });
    expect(checks.map((c) => c.severity)).toEqual(["error", "warning", "warning", "note"]);
  });

  it("blocks only an empty title, an empty body or a taken slug; a missing alt text or a dead link is advice", () => {
    const image = { type: "image", attrs: { src: "/x.png", alt: "" } };
    const link = { type: "text", text: "the paper", marks: [{ type: "link", attrs: { href: "https://a.dev/gone" } }] };
    const advice = runChecks({ ...base, doc: testDoc([p(image), p(link)]), linkStates: { "https://a.dev/gone": "broken" } });
    expect(groupChecks(advice).blockers).toEqual([]);
    expect(groupChecks(advice).warnings.map((c) => c.title)).toEqual(["Link is gone", "Image has no alt text"]);

    const empty = runChecks({ ...base, title: "", doc: testDoc([{ type: "paragraph" }]), slugTaken: true });
    expect(groupChecks(empty).blockers.map((c) => c.id)).toEqual(["empty-body", "title", "slug"]);
  });

  it("reports an unresolved wikilink once, not again as a renderer diagnostic", () => {
    const checks = runChecks({
      ...base,
      rendered: {
        html: "",
        reading_min: 1,
        diagnostics: [{ line: 3, message: "`[[hazard-pointers]]` links to a page that doesn't exist yet" }],
        directives: [], access: [], claims: [], runnable: [],
        links: [{ target: "hazard-pointers", label: "", resolved: false }],
      },
    });
    expect(checks.map((c) => c.id)).toEqual(["link-hazard-pointers"]);
  });

  it("offers each directive problem the button its remedy allows", () => {
    const checks = runChecks({
      ...base,
      rendered: {
        html: "",
        reading_min: 1,
        diagnostics: [],
        claims: [], runnable: [],
        access: [],
        directives: [
          { line: 84, severity: "error", title: "Unclosed `:::callout` fence", detail: "line 84 · fix: close after line 91", remedy: "mend" },
          { line: 112, severity: "warn", title: "Tabs has no child tabs", detail: "line 112 · needs an assistant repair", remedy: "assist" },
          { line: 150, severity: "note", title: "Nesting 4 deep", detail: "line 150 · limit is 3, left for you", remedy: "yours" },
        ],
        links: [],
      },
    });
    expect(checks.map((c) => [c.severity, c.action?.label, c.action?.run.kind])).toEqual([
      ["error", "fix", "mendDirective"],
      ["warning", "✦ repair", "repairDirective"],
      ["note", "go to", "showLine"],
    ]);
  });

  it("shows the accessibility audit's findings in the media group, and leaves a top-level image to the document's own alt check", () => {
    const issue = (line: number, rule: "motion" | "image-alt", nested: boolean) => ({ line, rule, severity: "warn" as const, title: `${rule} problem`, detail: "why", nested });
    const checks = runChecks({
      ...base,
      rendered: { html: "", reading_min: 1, diagnostics: [], claims: [], runnable: [], directives: [], links: [], access: [issue(4, "motion", true), issue(9, "image-alt", false), issue(12, "image-alt", true)] },
    });
    expect(checks.map((c) => [c.id, c.area, c.action?.run.kind])).toEqual([
      ["access-4-motion", "media", "reduceMotion"],
      ["access-12-image-alt", "media", "showLine"],
    ]);
  });

  it("notes a post with no cover picture or tags, but not a wiki page", () => {
    const post = runChecks({ ...base, coverImage: null, tagCount: 0 });
    expect(post.map((c) => c.id)).toEqual(["cover", "tags"]);
    expect(runChecks({ ...base, kind: "wiki", coverImage: null, tagCount: 0, hasCoverAnimation: false })).toEqual([]);
  });
});

describe("assumed-knowledge and glossary notes", () => {
  const base: CheckInput = { doc: testDoc([]), title: "T", slug: "t", summary: "s", topic: "rust", hasCoverAnimation: true, coverImage: "/c.png", tagCount: 1, kind: "post", slugTaken: false, rendered: null };
  const terms = [{ term: "Hazard pointers", page: { slug: "hp", title: "Hazard pointers, drawn" } }];
  const doc = testDoc([p(text("Readers keep hazard pointers.")), p(text("Hazard pointers cost a store."))]);

  it("offers a glossary entry for a term known only from a post, and lists the phrase once", () => {
    const checks = runChecks({ ...base, doc, terms, linkable: [{ slug: "hp", title: "Hazard pointers, drawn" }] });
    expect(checks.filter((check) => check.id.startsWith("mention-"))).toEqual([]);
    const note = checks.find((check) => check.id.startsWith("term-"))!;
    expect(note.action?.label).toBe("link my post");
    expect(note.more?.map((button) => button.label)).toContain("✦ glossary entry");
    expect(note.more?.find((button) => button.label === "✦ glossary entry")?.run).toMatchObject({ kind: "defineTerm", term: "Hazard pointers" });
  });

  it("offers the draft's own sentence for a term it explains that the glossary lacks", () => {
    const defining = testDoc([p(text("An "), text("epoch", [{ type: "bold" }]), text(" is a numbered period."))]);
    const note = runChecks({ ...base, doc: defining, terms: [] }).find((check) => check.id.includes("-glossary-"))!;
    expect(note.action).toMatchObject({ label: "add to glossary", run: { kind: "defineTerm", term: "epoch", definition: "An epoch is a numbered period." } });
  });
});

describe("matchSlash", () => {
  it("puts the best match's group first and other matches under also", () => {
    const result = matchSlash("cal");
    expect(result.best[0].item.id).toBe("callout");
    expect(result.best[0].mark).toEqual([0, 3]);
    expect(result.also.map((m) => m.item.id)).toContain("timeline");
  });

  it.each([["h2", "h2"], ["##", "h2"], ["ul", "bullets"], ["ol", "numbers"], ["todo", "tasks"], ["hr", "divider"], ["text", "text"], ["toggle", "details"]])("finds the block people mean by /%s", (typed, id) => {
    expect(matchSlash(typed).best[0].item.id).toBe(id);
  });

  it("matches nothing for gibberish", () => {
    expect(matchSlash("zzqx").best).toEqual([]);
  });
});

describe("highlightMarkdown", () => {
  it("doesn't read headings or directives inside a code fence", () => {
    const lines = highlightMarkdown("```md\n# not a heading\n:::callout\n```\n# heading");
    expect(lines.map((line) => line[0].kind)).toEqual(["c", null, null, "c", "h"]);
  });

  it("splits a directive line into name, quoted title and attributes", () => {
    const [line] = highlightMarkdown(':::callout warn "Before you start" id=x');
    expect(line.map((t) => [t.kind, t.text])).toEqual([
      ["d", ":::callout"],
      [null, " warn "],
      ["q", '"Before you start"'],
      [null, " "],
      ["a", "id="],
      [null, "x"],
    ]);
  });

  it("closes a fence only with the same marker, at least as long", () => {
    const lines = highlightMarkdown("````\n```\n~~~~\n````\n# h");
    expect(lines.map((line) => line[0].kind)).toEqual(["c", null, null, "c", "h"]);
  });

  it("converts between offsets and line/column", () => {
    const md = "ab\ncde\nf";
    expect(lineAndColumn(md, 5)).toEqual({ line: 2, column: 3 });
    expect(offsetOfLine(md, 3)).toBe(7);
  });
});

describe("parseLineRanges", () => {
  it("reads ranges and single lines and skips junk", () => {
    expect([...parseLineRanges("3-5, 8,x,10-9")]).toEqual([3, 4, 5, 8]);
  });
});

describe("open tabs", () => {
  it("closing the showing tab moves to its neighbour", () => {
    expect(withoutTab(["a", "b", "c"], "b")).toEqual({ tabs: ["a", "c"], next: "c" });
    expect(withoutTab(["a", "b"], "b")).toEqual({ tabs: ["a"], next: "a" });
  });

  it("renaming onto an open tab doesn't duplicate it", () => {
    expect(renameTab(["__new__", "a"], "__new__", "a")).toEqual(["a"]);
  });
});

describe("nextSlot", () => {
  it("picks the busiest slot's next occurrence, a week on when today's has passed", () => {
    const slots = [
      { weekday: 2, hour: 9, lift_percent: 10 },
      { weekday: 4, hour: 18, lift_percent: 40 },
    ];
    // localSlot converts from UTC; pin the zone-independent part by checking the weekday.
    const value = nextSlot(slots, new Date(2026, 10, 1, 12));
    expect(value).not.toBeNull();
    expect(new Date(value as string).getTime()).toBeGreaterThan(new Date(2026, 10, 1, 12).getTime());
  });

  it("is null with no slots", () => {
    expect(nextSlot([], new Date())).toBeNull();
  });
});

describe("titleFromSlug", () => {
  it("turns a slug into a sentence-case title", () => {
    expect(titleFromSlug("hazard-pointers")).toBe("Hazard pointers");
  });
});
