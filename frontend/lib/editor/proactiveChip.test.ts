import { beforeEach, describe, expect, it } from "vitest";
import { likeliestAction, neverSuggest, neverSuggested, offerFor, proactiveEnabled, resetNeverSuggested, setProactiveEnabled, type OfferInput } from "./proactiveChip";

const LONG = `${"This sentence keeps going and going without a stop ".repeat(4)}until it ends.`;
const THIN = "A short plain line here.";
const MIDDLE = "The cache is small. It holds the last hundred entries. Older ones are dropped when it fills up.";

describe("likeliestAction", () => {
  it.each([
    ["one long sentence suggests Shorten", LONG, "Shorten"],
    ["a thin line suggests Expand", THIN, "Expand"],
    ["ordinary prose suggests nothing", MIDDLE, null],
    ["fewer than four words suggests nothing", "Just three words", null],
    ["a whole section suggests nothing", "word ".repeat(200), null],
  ])("%s", (_name, text, expected) => {
    expect(likeliestAction(text)).toBe(expected);
  });
});

describe("offerFor", () => {
  const base: OfferInput = { enabled: true, kind: "text", text: LONG, never: new Set(), alreadyOffered: false };

  it("offers the likeliest action when everything allows it", () => {
    expect(offerFor(base)).toBe("Shorten");
  });

  it.each([
    ["the setting is off (the default)", { enabled: false }],
    ["the selection is code", { kind: "code" }],
    ["a chip was already shown for this selection", { alreadyOffered: true }],
    ["the action is on the never list", { never: new Set(["Shorten"]) }],
  ] as const)("offers nothing when %s", (_name, change) => {
    expect(offerFor({ ...base, ...change })).toBeNull();
  });

  it("still offers other actions when one is on the never list", () => {
    expect(offerFor({ ...base, text: THIN, never: new Set(["Shorten"]) })).toBe("Expand");
  });
});

describe("the stored choices", () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) },
    });
  });

  it("starts off", () => {
    expect(proactiveEnabled()).toBe(false);
  });

  it("remembers the setting", () => {
    setProactiveEnabled(true);
    expect(proactiveEnabled()).toBe(true);
    setProactiveEnabled(false);
    expect(proactiveEnabled()).toBe(false);
  });

  it("remembers each never-suggest and forgets them on reset", () => {
    neverSuggest("Shorten");
    neverSuggest("Expand");
    expect([...neverSuggested()].sort()).toEqual(["Expand", "Shorten"]);
    resetNeverSuggested();
    expect(neverSuggested().size).toBe(0);
  });
});
