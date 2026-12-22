import { describe, expect, it } from "vitest";
import type { SeriesRecord } from "../series";
import { existingLine, placesOf, readSeriesAnswer, reworded, seriesContext, seriesMaterial } from "./seriesLines";
import type { PartText } from "./seriesContinuity";
import { p, testDoc, text } from "./testing";

const part = (n: number, markdown: string): PartText => ({ slug: `part-${n}`, title: `Part ${n}`, part: n, markdown });
const record = (planned: string[] = [], written = [1, 3]): SeriesRecord => ({
  slug: "lock-free",
  name: "Lock-free",
  description: "",
  status: "in_progress",
  planned_parts: planned,
  outcomes: [],
  completion: "",
  parts: written.map((n) => ({ slug: `part-${n}`, title: `Part ${n}`, summary: "What comes after.", part: n, label: null, reading_min: 3, status: "published", date: null, topic: null, tags: [] })),
});
const own = { slug: "part-2", title: "Reclaiming", part: 2 };
const first = part(1, "We pinned a pointer in the retire list, 8 slots wide.");
const context = seriesContext(record(), own, [first])!;
const draft = testDoc([p(text("Nodes wait on the limbo list.")), p(text("A limbo list is bounded. See "), text("limbo list", [{ type: "code" }]))]);

/** What a scripted model says. */
const answer = (value: object) => `Here: ${JSON.stringify(value)}`;

describe("existingLine", () => {
  it("finds a recap or next line in the words a live model opens them with, so they are replaced and not added twice", () => {
    const doc = testDoc([p(text("The previous part established that bitmaps stayed alive.")), p(text("Body.")), p(text("The next part takes up alerting."))]);
    expect(existingLine(doc, "recap")?.text).toContain("previous part");
    expect(existingLine(doc, "next")?.text).toContain("next part");
  });
});

describe("seriesContext", () => {
  it("names the part before and after, and an announced title when this is the last written part", () => {
    expect(context.previous?.part).toBe(1);
    expect(context.next).toEqual({ part: 3, title: "Part 3", summary: "What comes after." });
    expect(seriesContext(record(["Reclaiming", "Epochs"], [1]), own, [first])?.next).toEqual({ part: null, title: "Epochs", summary: "" });
  });

  it("is nothing for a post alone in its series", () => {
    expect(seriesContext(record([], []), own, [])).toBeNull();
    expect(seriesContext(undefined, own, [first])).toBeNull();
  });

  it("sends the draft, the part before and the part after", () => {
    const sent = JSON.parse(seriesMaterial("The draft.", context));
    expect(sent).toMatchObject({ part: 2, draft: "The draft.", previous: { part: 1 }, next: { part: 3 }, others: [] });
  });
});

describe("readSeriesAnswer", () => {
  const wide = seriesContext(record(), own, [first, part(3, "Epochs.")])!;

  it("offers the recap and next lines, saying what each would replace", () => {
    const withRecap = testDoc([p(text("Last time we pinned things.")), p(text("Body."))]);
    const read = readSeriesAnswer(answer({ recap: "Last time we pinned a pointer in 8 slots.", next: "Next, part 3 frees it.", synonyms: [] }), withRecap, wide);
    expect(read?.recap).toEqual({ kind: "recap", text: "Last time we pinned a pointer in 8 slots.", current: "Last time we pinned things." });
    expect(read?.next).toEqual({ kind: "next", text: "Next, part 3 frees it.", current: null });
  });

  it("leaves out a line with a figure its source does not have, and says so", () => {
    const read = readSeriesAnswer(answer({ recap: "Last time we saved 40 ms.", next: "Next we free 12 nodes." }), draft, wide);
    expect(read?.recap).toBeNull();
    expect(read?.next).toBeNull();
    expect(read?.dropped).toHaveLength(2);
  });

  it("offers no recap without a part before, and no next line without a part after", () => {
    const alone = seriesContext(record([], [1]), { slug: "part-9", title: "Z", part: 1 }, [part(3, "x")])!;
    const read = readSeriesAnswer(answer({ recap: "Last time.", next: "Next." }), draft, { ...alone, previous: null, next: null });
    expect(read).toMatchObject({ recap: null, next: null });
  });

  it("keeps a pair of names only when each is where the model says and neither text uses both", () => {
    const read = readSeriesAnswer(
      answer({
        synonyms: [
          { here: "limbo list", there: "retire list", part: 1 },
          { here: "free list", there: "retire list", part: 1 },
          { here: "limbo list", there: "quarantine", part: 1 },
          { here: "Nodes", there: "pointer", part: 4 },
        ],
      }),
      draft,
      wide,
    );
    expect(read?.synonyms).toEqual([{ here: "limbo list", there: "retire list", part: 1, places: 2 }]);
  });

  it("is nothing when the answer is not the object asked for", () => {
    expect(readSeriesAnswer("I cannot say.", draft, wide)).toBeNull();
  });
});

describe("existingLine", () => {
  it("is the first paragraph that opens like a recap and the last that opens like a next line", () => {
    const doc = testDoc([p(text("In part 1 we pinned.")), p(text("Next time, epochs.")), p(text("Next up: freeing."))]);
    expect(existingLine(doc, "recap")?.text).toBe("In part 1 we pinned.");
    expect(existingLine(doc, "next")?.text).toBe("Next up: freeing.");
    expect(existingLine(testDoc([p(text("Nothing of the kind."))]), "recap")).toBeNull();
  });
});

describe("rewording", () => {
  it("finds every place in prose, never in code, and keeps the plural and the capital", () => {
    const places = placesOf(testDoc([p(text("Limbo lists grow. The limbo list shrinks."))]), "limbo list");
    expect(places.map((place) => reworded(place, "retire list"))).toEqual(["Retire lists", "retire list"]);
    expect(placesOf(draft, "limbo list")).toHaveLength(2);
  });
});
