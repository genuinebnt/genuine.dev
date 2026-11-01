import { describe, expect, it } from "vitest";
import { topicColor, topicsCss, type Topic } from "./topic";

const rust: Topic = { key: "rust", label: "Rust", color: "#f0703c", description: "", cover: "rust", start_here: [] };

describe("topicsCss", () => {
  it("defines a variable and an accent scope per topic", () => {
    const css = topicsCss([rust]);
    expect(css).toContain(":root{--t-rust:#f0703c}");
    expect(css).toContain('[data-topic="rust"]{--acc:var(--t-rust);');
  });

  it("drops a topic whose key or colour could break out of the stylesheet", () => {
    const hostile: Topic = { ...rust, key: 'x"]{}body{', color: "#000000" };
    const badColour: Topic = { ...rust, key: "web", color: "red;}" };
    expect(topicsCss([hostile, badColour])).toBe(":root{}");
  });
});

describe("topicColor", () => {
  it("reads the topic's variable, falling back to a stable derived hue", () => {
    expect(topicColor("Rust")).toMatch(/^var\(--t-rust, hsl\(\d+ 68% 62%\)\)$/);
    expect(topicColor("rust")).toBe(topicColor("RUST"));
  });

  it("uses the derived hue alone for a key that isn't a valid variable name", () => {
    expect(topicColor("web security")).toMatch(/^hsl\(/);
    expect(topicColor("")).toBe("var(--acc)");
  });
});
