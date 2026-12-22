import { describe, expect, it } from "vitest";
import { undoTarget, type FieldEdit } from "./fieldUndo";
import { BLANK_DOC, fieldsFromDoc } from "./formState";

const fields = { ...fieldsFromDoc(BLANK_DOC), title: "New title", summary: "New summary" };
const title: FieldEdit = { before: { title: "Old title" }, after: { title: "New title" }, depth: 2 };
const summary: FieldEdit = { before: { summary: "" }, after: { summary: "New summary" }, depth: 2 };

describe("undoTarget", () => {
  it("takes back the newest accepted suggestion first", () => {
    expect(undoTarget([title, summary], fields, 2, null)).toBe(summary);
  });

  it("lets the body's own undo go first when the body was edited after it", () => {
    expect(undoTarget([title], fields, 3, null)).toBeNull();
  });

  it("passes over a field the author has rewritten since", () => {
    expect(undoTarget([title, summary], { ...fields, summary: "My own words" }, 2, null)).toBe(title);
  });

  it("leaves the undo of an unrelated text field alone, but answers in the field it wrote", () => {
    expect(undoTarget([title], fields, 2, "a search")).toBeNull();
    expect(undoTarget([title], fields, 2, "New title")).toBe(title);
  });
});
