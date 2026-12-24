import { expect, it } from "vitest";
import { firstPair, wordsOnlyIn, type Way } from "./ways";

const marked = (text: string, other: string) => wordsOnlyIn(text, other).map(([from, to]) => text.slice(from, to));

it("marks only the words the other one does not have", () => {
  expect(marked("Start with the plain rule.", "Start with the moment it breaks.")).toEqual(["plain rule."]);
  expect(marked("The same.", "The same.")).toEqual([]);
});

it("joins stretches with only a short word between them", () => {
  expect(marked("a calm b loud c", "a x b y c")).toEqual(["calm b loud"]);
});

it("compares the open way with its neighbour, the older one on the left", () => {
  const ways = ["a", "b", "c"].map((run_id): Way => ({ run_id, turns: [] }));
  expect(firstPair(ways, "c")).toEqual(["b", "c"]);
  expect(firstPair(ways, "b")).toEqual(["a", "b"]);
  expect(firstPair(ways, "a")).toEqual(["a", "b"]);
});
