import { Schema } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";
import { definedTerms, moveDefinition, ownTerms, termNotes, termOfTitle, termSources } from "./assumedTerms";

const schema = new Schema({
  nodes: {
    doc: { content: "block+" },
    paragraph: { group: "block", content: "text*" },
    heading: { group: "block", content: "text*", attrs: { level: { default: 2 } } },
    codeBlock: { group: "block", content: "text*" },
    text: {},
  },
  marks: { bold: {}, code: {}, link: { attrs: { href: {} } } },
});
const p = (...parts: (string | [string, string])[]) => schema.node("paragraph", null, parts.map((part) => (typeof part === "string" ? schema.text(part) : schema.text(part[0], [schema.marks[part[1]].create(part[1] === "link" ? { href: "/x" } : undefined)]))));
const h = (text: string) => schema.node("heading", { level: 2 }, [schema.text(text)]);
const code = (text: string) => schema.node("codeBlock", null, [schema.text(text)]);
const doc = (...blocks: ReturnType<typeof p>[]) => schema.node("doc", null, blocks);

const epoch = [{ term: "epoch", definition: "A numbered period of the reclaimer." }];

describe("termNotes", () => {
  it("flags a term used before the block that defines it", () => {
    const notes = termNotes(doc(p("Wait one grace period."), p("A grace period is the time every reader needs to move on.")), [{ term: "grace period" }]);
    expect(notes).toMatchObject([{ kind: "before", term: "grace period", definedBlock: 2, block: 1 }]);
  });

  it("flags a term used twice and never explained, carrying the glossary definition", () => {
    const notes = termNotes(doc(p("Each thread reads the epoch."), p("Bump the epoch when idle.")), epoch);
    expect(notes).toMatchObject([{ kind: "never", term: "epoch", uses: 2, definition: "A numbered period of the reclaimer." }]);
  });

  it("leaves a term used once, a defined one, a linked one and one in code alone", () => {
    expect(termNotes(doc(p("It reads the epoch.")), epoch)).toEqual([]);
    expect(termNotes(doc(p("The ", ["epoch", "bold"], " is a number."), p("Read the epoch.")), epoch)).toEqual([]);
    expect(termNotes(doc(p("Read the ", ["epoch", "link"], "."), p("The epoch again.")), epoch)).toEqual([]);
    expect(termNotes(doc(code("epoch epoch epoch"), p("Nothing here.")), epoch)).toEqual([]);
  });

  it("takes a heading that is the term as its explanation, and a plural as a use", () => {
    const notes = termNotes(doc(p("Epochs advance. The epoch moves on."), h("Epoch"), p("It is a counter.")), epoch);
    expect(notes).toMatchObject([{ kind: "before", term: "epoch", uses: 2 }]);
  });
});

describe("ownTerms", () => {
  const notes = (...blocks: ReturnType<typeof p>[]) => termNotes(doc(...blocks), ownTerms(doc(...blocks), epoch));

  it("flags a short form that is never spelled out, and not one that is, whichever comes first", () => {
    expect(notes(p("MVCC keeps versions."), p("With MVCC readers never wait."))).toMatchObject([{ kind: "never", term: "MVCC", uses: 2 }]);
    expect(notes(p("The write-ahead log (WAL) comes first."), p("The WAL is flushed."))).toEqual([]);
    expect(notes(p("A CAS (compare and swap) can fail."), p("Retry the CAS."))).toEqual([]);
    expect(notes(p("The LSM, or log-structured merge tree, buffers."), p("An LSM compacts."))).toEqual([]);
  });

  it("says when a short form is spelled out only later", () => {
    expect(notes(p("Read the WAL."), p("The write-ahead log (WAL) comes first."))).toMatchObject([{ kind: "before", term: "WAL", definedBlock: 2 }]);
  });

  it("leaves everyday short forms, ordinary words in lower case, headings and code alone", () => {
    expect(notes(p("The API returns JSON."), p("The API is JSON over HTTP."))).toEqual([]);
    expect(ownTerms(doc(h("RAII"), code("RAII RAII"), p("In any cas, a cas.")), [])).toEqual([]);
  });

  it("flags a term the draft explains itself, after using it", () => {
    expect(notes(p("Put it on the limbo list."), p("A ", ["limbo list", "bold"], " is a list of nodes nobody may free yet."))).toMatchObject([{ kind: "before", term: "limbo list", block: 1, definedBlock: 2 }]);
  });
});

describe("termSources", () => {
  it("names a post's term from the lead of its title and lets the glossary win", () => {
    expect(termOfTitle("Hazard pointers, drawn")).toBe("Hazard pointers");
    expect(termOfTitle("A very long title about many different things indeed")).toBeNull();
    const sources = termSources([{ term: "Epoch", definition: "d" }], [{ slug: "e", title: "Epoch: a tour" }, { slug: "h", title: "Hazard pointers, drawn" }, { slug: "me", title: "Own thing" }], "me");
    expect(sources.map((source) => source.term)).toEqual(["Epoch", "Hazard pointers"]);
  });
});

describe("definedTerms", () => {
  it("offers a bold term the paragraph explains, with the sentence that explains it", () => {
    const found = definedTerms(doc(p("Readers pin. ", ["An epoch", "code"], " aside."), p("Then ", ["quiescence", "bold"], " is when no reader holds a pointer. Nothing else.")), []);
    expect(found).toMatchObject([{ term: "quiescence", block: 2, definition: "Then quiescence is when no reader holds a pointer." }]);
  });

  it("offers one that is named (called X)", () => {
    expect(definedTerms(doc(p("The wait is called a ", ["grace period", "bold"], ", and it is short.")), [])).toEqual([]);
    expect(definedTerms(doc(p("The wait is called ", ["grace period", "bold"], " here.")), [])).toMatchObject([{ term: "grace period" }]);
  });

  it("leaves bold emphasis, a term the glossary has and a long bold phrase alone", () => {
    expect(definedTerms(doc(p(["Never", "bold"], " free early.")), [])).toEqual([]);
    expect(definedTerms(doc(p(["Epochs", "bold"], " are a counter.")), [{ term: "epoch" }])).toEqual([]);
    expect(definedTerms(doc(p(["one two three four five", "bold"], " is a list.")), [])).toEqual([]);
  });
});

describe("moveDefinition", () => {
  const draft = doc(p("Intro."), p("Wait one grace period."), p("A grace period is the time every reader needs to move on."), p("The end."));
  const [note] = termNotes(draft, [{ term: "grace period" }]);
  const move = { term: "grace period", pos: note.definedPos!, to: note.blockPos };

  it("puts the paragraph that explains the term right before its first use, and settles the note", () => {
    const { tr } = EditorState.create({ doc: draft });
    expect(moveDefinition(tr, move)).toBe(true);
    expect(tr.doc.content.content.map((block) => block.textContent)).toEqual(["Intro.", "A grace period is the time every reader needs to move on.", "Wait one grace period.", "The end."]);
    expect(termNotes(tr.doc, [{ term: "grace period" }])).toEqual([]);
  });

  it("changes nothing when the draft was edited since and another block stands there", () => {
    const { tr } = EditorState.create({ doc: doc(p("Intro."), p("Wait one grace period."), p("Something else that is long enough to stand here."), p("The end.")) });
    expect(moveDefinition(tr, move)).toBe(false);
    expect(tr.docChanged).toBe(false);
  });
});
