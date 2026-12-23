import { expect, it } from "vitest";
import { basedOnLine, readWords, sourceWords, type Source } from "./basedOn";

const page: Source = { kind: "page", title: "Asynchronous Commit", url: "https://www.postgresql.org/docs/wal" };
const comment: Source = { kind: "comment", by: "Ana", words: "Isn’t this only true at commit?" };

it("counts what was read by kind, pages first", () => {
  expect(basedOnLine([comment, page])).toBe("Based partly on words you didn’t write: 1 page, 1 comment");
  expect(basedOnLine([page, { ...page, url: "https://example.org/" }, { kind: "earlier_answer" }])).toBe("Based partly on words you didn’t write: 2 pages, an earlier answer");
});

it("says nothing about a suggestion made from the owner's own words", () => {
  expect(basedOnLine([])).toBe("");
  expect(readWords([])).toBe("");
});

it("names a single page by its site in the inbox and counts several", () => {
  expect(readWords([page, comment])).toBe("read postgresql.org and 1 comment");
  expect(readWords([page, { ...page, url: "https://example.org/" }, comment, { kind: "file", name: "a.md" }])).toBe("read 2 pages, 1 comment and 1 file");
});

it("says a look-up that names nothing by what it did", () => {
  expect(sourceWords({ kind: "lookup", tool: "web.research", args: { question: "when does it flush" } }).title).toBe("Searched the web for “when does it flush”");
});
