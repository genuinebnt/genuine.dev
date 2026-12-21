import { describe, expect, it } from "vitest";
import { affordable, altFromPrompt, buildPrompt, centsWords, gate, pictureSubject, STYLE_RULES, type ImageSettings } from "./images";

const ready: ImageSettings = { on: true, daily_cap: 10, base_url: null, model: "gpt-image-1", cost_cents_each: 4, key_hint: "…abcd", used_today: 3 };

describe("gate", () => {
  it("is ready only when switched on, keyed and under the cap", () => {
    expect(gate(ready)).toEqual({ state: "ready" });
    expect(gate({ ...ready, on: false })).toEqual({ state: "off" });
    expect(gate({ ...ready, key_hint: null })).toEqual({ state: "no-key" });
    expect(gate({ ...ready, used_today: 10 })).toEqual({ state: "limit", used: 10, cap: 10 });
  });

  it("names the switch before the key, so an off generator never nags for a key", () => {
    expect(gate({ ...ready, on: false, key_hint: null }).state).toBe("off");
  });
});

describe("affordable", () => {
  it("never offers more pictures than today's cap has left", () => {
    expect(affordable(ready, 3)).toBe(3);
    expect(affordable({ ...ready, used_today: 9 }, 3)).toBe(1);
    expect(affordable({ ...ready, used_today: 12 }, 3)).toBe(0);
  });
});

describe("pictureSubject", () => {
  it("prefers the selection, then the paragraph, then the title and summary", () => {
    const all = { selection: "a queue", paragraph: "a paragraph", title: "Title", summary: "Summary" };
    expect(pictureSubject(all)).toBe("a queue");
    expect(pictureSubject({ ...all, selection: " " })).toBe("a paragraph");
    expect(pictureSubject({ ...all, selection: "", paragraph: "" })).toBe("Title. Summary");
  });

  it("keeps the first sixty words only", () => {
    const long = Array.from({ length: 90 }, (_, index) => `w${index}`).join(" ");
    expect(pictureSubject({ selection: long, paragraph: "", title: "", summary: "" }).split(" ")).toHaveLength(60);
  });
});

describe("buildPrompt", () => {
  it("adds one sentence per rule that is on", () => {
    const prompt = buildPrompt("a queue of boxes", STYLE_RULES.filter((rule) => rule.id === "no-text"));
    expect(prompt).toBe("An illustration for a technical article. It shows: a queue of boxes Do not put any text, letters or numbers in the picture.");
  });

  it("has no framing when there is nothing to show", () => {
    expect(buildPrompt("  ", [])).toBe("");
  });
});

describe("altFromPrompt", () => {
  it("takes the subject's first sentence and drops the framing and rules", () => {
    const prompt = buildPrompt("A long queue of boxes. One is held open.", STYLE_RULES);
    expect(altFromPrompt(prompt)).toBe("A long queue of boxes");
  });
});

describe("centsWords", () => {
  it("writes whole cents plainly and part cents with one decimal", () => {
    expect([centsWords(4), centsWords(0.5)]).toEqual(["4 ¢", "0.5 ¢"]);
  });
});
