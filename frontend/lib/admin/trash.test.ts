import { expect, it } from "vitest";
import { comesBackWith, daysLeft, isAlmostGone, trashCounts, trashInWords, trashPlace, trashTitle, type TrashedItem } from "./trash";

const item = (what: string, extra: Partial<TrashedItem> = {}): TrashedItem => ({
  id: what,
  what,
  title: "A title",
  place: "/writing/a-title",
  bytes: null,
  comes_back_with: "",
  deleted_at: "2026-12-20T10:00:00Z",
  days_left: 28,
  ...extra,
});

it("counts every kind of page as a document", () => {
  const items = [item("post"), item("wiki"), item("comment"), item("image")];
  expect(trashCounts(items)).toEqual({ all: 4, documents: 2, comments: 1, images: 1 });
  expect(trashInWords(items)).toBe("2 documents, 1 comment, 1 image.");
  expect(trashInWords([])).toBe("What you delete waits here for 30 days.");
});

it("says what each kind is and what comes back with it", () => {
  const comment = item("comment", { title: "The arrows are reversed", place: "Bo on Raft", comes_back_with: "1 reply" });
  expect(trashTitle(comment)).toBe("“The arrows are reversed”");
  expect(comesBackWith(comment)).toBe("1 reply");
  expect(comesBackWith(item("page"))).toBe("Nothing else");
  const image = item("image", { place: "/uploads/a.png", bytes: 184 * 1024 });
  expect(trashPlace(image)).toBe("184 KB");
  expect(comesBackWith(image)).toBe("Its smaller copies");
});

it("warns in the last week and names the last day", () => {
  expect(isAlmostGone(item("post", { days_left: 7 }))).toBe(false);
  expect(isAlmostGone(item("post", { days_left: 6 }))).toBe(true);
  expect(daysLeft(1)).toBe("1 day left");
  expect(daysLeft(0)).toBe("erased today");
});
