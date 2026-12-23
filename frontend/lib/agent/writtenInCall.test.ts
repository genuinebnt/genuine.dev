import { describe, expect, it } from "vitest";
import { diagramsWritten, toysWritten } from "./writtenInCall";

const block = (source: string) => `:::mermaid\n${source}\n:::`;

describe("diagramsWritten", () => {
  it("reads the source of an added mermaid block", () => {
    expect(diagramsWritten({ tool: "docs.insert_block", args: { directive: "mermaid", body: "graph TD\n  A-->B\n" } })).toEqual(["graph TD\n  A-->B"]);
  });

  it("finds a diagram written inside another block's body", () => {
    expect(diagramsWritten({ tool: "docs.insert_block", args: { directive: "callout", body: `Look:\n\n${block("graph LR\nA-->B")}` } })).toEqual(["graph LR\nA-->B"]);
  });

  it("finds the diagrams in text written at the end of a draft", () => {
    expect(diagramsWritten({ tool: "docs.append_text", args: { markdown: `## Flow\n\n${block("graph TD\nA-->B")}` } })).toEqual(["graph TD\nA-->B"]);
  });

  it("leaves a diagram the replaced words already drew to the author", () => {
    const args = { quote: block("graph TD\nA-->"), replacement: `${block("graph TD\nA-->")}\n\n${block("graph TD\nB-->C")}` };
    expect(diagramsWritten({ tool: "docs.replace_text", args })).toEqual(["graph TD\nB-->C"]);
  });

  it("does not take a mermaid example inside a code fence for a diagram", () => {
    expect(diagramsWritten({ tool: "docs.replace_text", args: { quote: "x", replacement: `\`\`\`\`md\n${block("not mermaid")}\n\`\`\`\`` } })).toEqual([]);
  });

  it("finds none in a call that writes no text", () => {
    expect(diagramsWritten({ tool: "tags.remove", args: { tags: ["old"] } })).toEqual([]);
  });
});

describe("toysWritten", () => {
  const body = "Feel the wait.\n\n```html\n<button>Go</button>\n\n<script>go()</script>\n```";

  it("reads what the html fence of an added toy holds", () => {
    expect(toysWritten({ tool: "docs.insert_block", args: { directive: "toy", args: { title: "Two workers" }, body } })).toEqual(["<button>Go</button>\n\n<script>go()</script>"]);
  });

  it("finds a toy in text, and leaves one the replaced words already held to the author", () => {
    const toy = `:::toy "Two workers"\n${body}\n:::`;
    expect(toysWritten({ tool: "docs.append_text", args: { markdown: `## Try it\n\n${toy}` } })).toHaveLength(1);
    expect(toysWritten({ tool: "docs.replace_text", args: { quote: toy, replacement: `${toy}\n\n${toy.replace("Go<", "Stop<")}` } })).toEqual(["<button>Stop</button>\n\n<script>go()</script>"]);
  });
});
