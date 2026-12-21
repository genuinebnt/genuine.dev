import { Schema } from "@tiptap/pm/model";
import { describe, expect, it } from "vitest";
import { alreadyAnswered, phrasingTrue, questionKind, questionSections, readQuestions } from "./readerQuestions";

const schema = new Schema({
  nodes: { doc: { content: "block+" }, paragraph: { group: "block", content: "text*" }, heading: { group: "block", content: "text*", attrs: { level: { default: 2 } } }, codeBlock: { group: "block", content: "text*" }, text: {} },
});
const words = (n: number, seed = "word") => Array.from({ length: n }, (_, i) => `${seed}${i}`).join(" ");
const p = (text: string) => schema.node("paragraph", null, [schema.text(text)]);
const h = (text: string) => schema.node("heading", { level: 2 }, [schema.text(text)]);
const doc = (...blocks: ReturnType<typeof p>[]) => schema.node("doc", null, blocks);

describe("questionSections", () => {
  it("keeps sections with enough prose and says where each ends", () => {
    const d = doc(h("Short"), p("Too few words."), h("Cause"), p(words(70)), h("Fix"), p(words(65, "fix")));
    const sections = questionSections(d);
    expect(sections.map((section) => section.heading)).toEqual(["Cause", "Fix"]);
    expect(sections[0].end).toBe(d.child(0).nodeSize + d.child(1).nodeSize + d.child(2).nodeSize + d.child(3).nodeSize);
  });
});

describe("readQuestions", () => {
  const sections = [
    { id: "s1", heading: "Cause", text: "A plain count never reaches zero while a thread parks, so reclamation waits on epochs.", end: 10 },
    { id: "s2", heading: "Fix", text: "Pin the pointer before you read it and unpin it afterwards.", end: 20 },
  ];
  const none = { dismissed: new Set<string>(), neverKinds: new Set<string>() };

  it("keeps real questions about sent sections and drops everything else", () => {
    const answer = JSON.stringify([
      { id: "s1", question: "Why not just count live pins and reclaim at zero?" },
      { id: "s9", question: "Why is this about a section nobody sent?" },
      { id: "s2", question: "Tell me more" },
      { id: "s2", question: "Why not just count live pins and reclaim at zero?" },
    ]);
    const { questions } = readQuestions(answer, sections, none);
    expect(questions.map((q) => q.question)).toEqual(["Why not just count live pins and reclaim at zero?"]);
    expect(questions[0]).toMatchObject({ sectionId: "s1", end: 10 });
  });

  it("drops a question the post already answers elsewhere, a dismissed one and a kind never wanted", () => {
    expect(alreadyAnswered("Why pin the pointer before you read it afterwards?", sections, "s1")).toBe(true);
    const asked = JSON.stringify([{ id: "s1", question: "Why does reclamation wait on epochs forever?" }]);
    expect(readQuestions(asked, sections, { ...none, dismissed: new Set(["why does reclamation wait on epochs forever"]) }).questions).toEqual([]);
    expect(readQuestions(asked, sections, { ...none, neverKinds: new Set([questionKind("Why does anything")]) }).questions).toEqual([]);
  });

  it("caps at five and says when the answer is not a list", () => {
    const many = JSON.stringify(Array.from({ length: 8 }, (_, i) => ({ id: "s1", question: `Why would number${i} unusual${i} matter here${i}?` })));
    expect(readQuestions(many, sections, none).questions).toHaveLength(5);
    expect(readQuestions("sure!", sections, none).unreadable).toBe(true);
  });
});

describe("phrasingTrue", () => {
  it("refuses a phrasing with a number the author never said", () => {
    expect(phrasingTrue("it parks for 5 ms", "A thread parks for 5 ms.")).toBe(true);
    expect(phrasingTrue("it parks", "A thread parks for 5 ms.")).toBe(false);
  });
});
