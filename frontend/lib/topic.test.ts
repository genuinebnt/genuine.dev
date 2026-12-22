import { describe, expect, it } from "vitest";
import { topicColor, topicsCss, type Topic } from "./topic";

const rust: Topic = { key: "rust", label: "Rust", tone: "acc", color: null, description: "", cover: "rust", start_here: [] };

describe("topicsCss", () => {
  it("points an accent-toned topic at the base accent so its page accent does not refer to itself", () => {
    expect(topicsCss([{ ...rust, tone: "acc" }])).toContain("--t-rust:var(--acc-base)");
  });

  it("defines a variable and an accent scope per topic, in its theme slot", () => {
    const css = topicsCss([{ ...rust, tone: "vio" }]);
    expect(css).toContain(":root,.pvw{--t-rust:var(--vio)}");
    expect(css).toContain('[data-topic="rust"]{--acc:var(--t-rust)}');
  });

  it("draws the theme's own accent from --acc-base, so a topic scope never points --acc at itself", () => {
    expect(topicsCss([rust])).toContain(":root,.pvw{--t-rust:var(--acc-base)}");
  });

  it("uses a custom colour instead of the slot when the topic has one", () => {
    expect(topicsCss([{ ...rust, color: "#6f6a12" }])).toContain(":root,.pvw{--t-rust:#6f6a12}");
  });

  it("drops a topic whose key or colour could break out of the stylesheet", () => {
    const hostile: Topic = { ...rust, key: 'x"]{}body{', color: "#000000" };
    const badColour: Topic = { ...rust, key: "web", color: "red;}" };
    expect(topicsCss([hostile, badColour])).toBe(":root,.pvw{}");
  });
});

describe("topicColor", () => {
  it("reads the topic's variable, falling back to the neutral colour", () => {
    expect(topicColor("Rust")).toBe("var(--t-rust, var(--dim))");
    expect(topicColor("rust")).toBe(topicColor("RUST"));
  });

  it("uses the neutral colour alone for a key that isn't a valid variable name", () => {
    expect(topicColor("web security")).toBe("var(--dim)");
    expect(topicColor("")).toBe("var(--acc)");
  });
});
