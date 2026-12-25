import { describe, expect, it } from "vitest";
import { filterOffers, filterWords, nothingFound, searchParams, takeTyped, typedForm, withFilter, withoutTyped, wordsToFind, type ChatFilter, type ChatSubject } from "./chatFilters";

const now = new Date(2026, 11, 24, 15, 30);
const subjects: ChatSubject[] = [
  { of: "document", slug: "why-queues-stall", title: "Why queues stall" },
  { of: "document", slug: "caching-in-rust", title: "Caching in Rust" },
  { of: "series", slug: "databases", title: "Databases from the disk up" },
];
const drawing: ChatFilter = { key: "has", what: "drawing" };
const offered = (query: string, chosen: ChatFilter[] = []) => filterOffers(query, chosen, subjects, now).map(({ filter }) => typedForm(filter));

describe("filterOffers", () => {
  it("offers everything with an empty field, without what is chosen", () => {
    expect(offered("", [drawing])).toEqual(["in:why-queues-stall", "in:caching-in-rust", "in:databases", "has:code", "has:file", "has:link", "has:change", "is:liked", "is:wrong", "is:waiting", "after:7d", "after:30d"]);
  });
  it("finds a filter by a word of its name, also after other words", () => {
    expect(offered("dr")).toEqual(["has:drawing"]);
    expect(offered("slow retry wro")).toEqual(["is:wrong"]);
    expect(offered("queues")).toEqual(["in:why-queues-stall"]);
    expect(offered("c")).toEqual([]);
  });
  it("narrows by the key, and a post's title may have spaces", () => {
    expect(offered("queue has:")).toEqual(["has:drawing", "has:code", "has:file", "has:link", "has:change"]);
    expect(offered("in:caching in")).toEqual(["in:caching-in-rust"]);
    expect(offered("in:caching-in")).toEqual(["in:caching-in-rust"]);
    expect(offered("has:nothing")).toEqual([]);
  });
  it("reads a day the way a person writes it, never one ahead", () => {
    expect(offered("on:yesterday")).toEqual(["on:2026-12-23"]);
    expect(offered("before:28 dec")).toEqual(["before:2025-12-28"]);
    expect(offered("after:")).toEqual(["after:7d", "after:30d"]);
    expect(offered("after:12 dec")).toEqual(["after:2026-12-12"]);
    expect(offered("on:")).toEqual([]);
  });
});

it("a filter still being typed is not looked for as words, one nobody knows is", () => {
  const find = (query: string) => wordsToFind(query, filterOffers(query, [], subjects, now));
  expect(find("slow queue has:dr")).toBe("slow queue");
  expect(find("slow in:")).toBe("slow");
  expect(find("slow has:cheese")).toBe("slow has:cheese");
  expect(withoutTyped("slow queue in:caching in")).toBe("slow queue");
  expect(withoutTyped("slow dra")).toBe("slow");
});

it("filters typed out in full are taken out of the text", () => {
  expect(takeTyped("has:drawing is:wrong slow after:14d in:databases ", subjects)).toEqual({
    filters: [drawing, { key: "is", what: "wrong" }, { key: "last", days: 14 }, { key: "in", ...subjects[2] }],
    rest: "slow ",
  });
  expect(takeTyped("has:drawing", subjects)).toEqual({ filters: [], rest: "has:drawing" });
  expect(takeTyped("has:toString is:ok http://a ", subjects)).toEqual({ filters: [], rest: "has:toString is:ok http://a " });
});

it("a time takes the place of the one it cannot hold with", () => {
  const week: ChatFilter = { key: "last", days: 7 };
  const month: ChatFilter = { key: "last", days: 30 };
  const before: ChatFilter = { key: "before", day: "2026-12-20" };
  expect(withFilter([drawing, week], month)).toEqual([drawing, month]);
  expect(withFilter([month], before)).toEqual([month, before]);
  expect(withFilter([month, before], { key: "on", day: "2026-12-01" })).toEqual([{ key: "on", day: "2026-12-01" }]);
  expect(withFilter([drawing], drawing)).toEqual([drawing]);
});

it("the address carries whole local days", () => {
  const at = (day: number) => String(new Date(2026, 11, day).getTime());
  expect(searchParams({ words: " slow ", filters: [drawing, { key: "has", what: "code" }, { key: "in", ...subjects[2] }, { key: "on", day: "2026-12-12" }] }, now)).toEqual({ q: "slow", has: "drawing,code", in: "series:databases", after: at(12), before: at(13) });
  expect(searchParams({ words: "", filters: [{ key: "last", days: 7 }] }, now)).toEqual({ after: at(18) });
  expect(searchParams({ words: "", filters: [{ key: "before", day: "2026-12-12" }] }, now)).toEqual({ before: at(12) });
});

it("says in words what was asked", () => {
  expect(filterWords({ key: "after", day: "2026-12-12" })).toEqual({ ask: "since", name: "12 Dec" });
  expect(nothingFound({ words: "retry", filters: [{ key: "in", ...subjects[0] }, drawing] })).toBe("No chat has all of this: in Why queues stall, has a drawing “retry”.");
});
