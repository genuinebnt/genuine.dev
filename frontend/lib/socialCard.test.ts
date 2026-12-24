import { describe, expect, it } from "vitest";
import { cardModel, shareFits, socialImagePath, socialSettings, splitLastWord, truncateQuote } from "./socialCard";

const base = {
  title: "Writing a lock-free queue.",
  topicLabel: "Rust",
  topicColor: { tone: "acc", color: "#e7804f" },
  readingMin: 18,
  siteUrl: "https://blog.genuinebasil.dev",
  coverUrl: null as string | null,
};

describe("socialSettings", () => {
  it("reads the stored card and falls back to the Title layout", () => {
    expect(socialSettings({ social: { layout: "quote", quote: " A line. " } })).toEqual({
      layout: "quote",
      title: undefined,
      quote: "A line.",
    });
    expect(socialSettings({ social: { layout: "poster" } }).layout).toBe("title");
    expect(socialSettings(undefined).layout).toBe("title");
  });
});

describe("cardModel", () => {
  it("draws the title layout with the topic, minutes and host", () => {
    const model = cardModel({ ...base, settings: { layout: "title" } });
    expect(model).toMatchObject({ layout: "title", eyebrow: "Rust · 18 min", domain: "blog.genuinebasil.dev" });
  });

  it("falls back to the title layout when a diagram has no cover or a quote no line", () => {
    expect(cardModel({ ...base, settings: { layout: "diagram" } }).layout).toBe("title");
    expect(cardModel({ ...base, settings: { layout: "quote" } }).layout).toBe("title");
    const withCover = cardModel({ ...base, coverUrl: "/uploads/a.png", settings: { layout: "diagram" } });
    expect(withCover.image).toBe("https://blog.genuinebasil.dev/uploads/a.png");
  });

  it("uses the override title, and draws a theme slot in the genuine palette", () => {
    const model = cardModel({ ...base, topicColor: { tone: "vio", color: null }, settings: { layout: "title", title: "Short" } });
    expect(model.title).toBe("Short");
    expect(model.color).toBe("#9e8fe9");
  });
});

describe("splitLastWord", () => {
  it("separates the word the board colours", () => {
    expect(splitLastWord("Writing a lock-free queue.")).toEqual(["Writing a lock-free ", "queue."]);
    expect(splitLastWord("Raft")).toEqual(["", "Raft"]);
  });
});

describe("cardModel cover crop", () => {
  const diagram = { ...base, settings: { layout: "diagram" as const }, coverUrl: "/uploads/c.png" };

  it("crops the cover around the focal point", () => {
    expect(cardModel({ ...diagram, coverFocus: { x: 62, y: 42 } }).imagePosition).toBe("62% 42%");
  });

  it("crops around the middle when no point is stored or it is malformed", () => {
    expect(cardModel(diagram).imagePosition).toBe("50% 50%");
    expect(cardModel({ ...diagram, coverFocus: "left" }).imagePosition).toBe("50% 50%");
  });
});

describe("shareFits", () => {
  it("checks the title against where X and LinkedIn cut it", () => {
    expect(shareFits("Writing a lock-free queue.")).toEqual({ x: true, linkedin: true });
    expect(shareFits("x".repeat(90))).toEqual({ x: false, linkedin: true });
  });
});

describe("socialImagePath", () => {
  it("changes when anything the card draws changes, and only then", () => {
    const doc = { title: "Raft", reading_min: 9, cover_image: null, metadata: { topic: "dist" } };
    const same = socialImagePath("raft", { ...doc, metadata: { topic: "dist", unrelated: 1 } }, null);
    expect(socialImagePath("raft", doc, null)).toBe(same);
    const relaid = socialImagePath("raft", { ...doc, metadata: { topic: "dist", social: { layout: "quote" } } }, null);
    expect(relaid).not.toBe(same);
    const refocused = socialImagePath("raft", { ...doc, metadata: { topic: "dist", coverFocus: { x: 10, y: 80 } } }, null);
    expect(refocused).not.toBe(same);
    expect(socialImagePath("raft", doc, "quest")).not.toBe(same);
  });
});

describe("truncateQuote", () => {
  it("keeps a short quote whole and collapses its whitespace", () => {
    expect(truncateQuote("  one\n two  ")).toBe("one two");
  });

  it("cuts a long quote at a word boundary with an ellipsis", () => {
    const long = "alpha beta gamma delta ".repeat(30);
    const cut = truncateQuote(long, 50);
    expect(cut.endsWith("…")).toBe(true);
    expect(cut.length).toBeLessThanOrEqual(50);
    expect(cut.slice(0, -1).split(" ").every((word) => ["alpha", "beta", "gamma", "delta"].includes(word))).toBe(true);
  });
});
