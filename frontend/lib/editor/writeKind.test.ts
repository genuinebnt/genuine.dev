import { describe, expect, it, vi } from "vitest";
import { changeOfMeaning, mermaidWords, pickKind, writeKind, type KindRenderer, type PageChecks } from "./writeKind";

const CALLS = ":::mermaid\nsequenceDiagram\n  participant A as API\n  participant W as Worker\n  A->>W: push job\n  W-->>A: job done\n:::";

/** Stands in for the renderer: every block it is given can be drawn. */
const renderer = (over: Partial<KindRenderer> = {}): KindRenderer => ({
  blockMarkdown: ({ directive, body }) => ({ ok: `:::${directive}\n${body}\n:::` }),
  render: (block) => ({ diagnostics: [], html: block.includes("mermaid") ? `<pre class="mermaid">${block.split("\n").slice(1, -1).join("\n")}</pre>` : "" }) as unknown as ReturnType<KindRenderer["render"]>,
  proposalProblems: () => [],
  editFlow: () => ({ error: ["not read here"] }),
  compileStepped: () => ({ ok: { block: ':::step-by-step\n:::step "a"\n<svg><text>API</text><text>Worker</text><text>push job</text><text>job done</text></svg>\n:::\n:::', problems: [] } }),
  compileChoreography: () => ({ error: ["not asked for here"] }),
  ...over,
});
const page: PageChecks = { lint: () => Promise.resolve({ ok: true }), tryToy: () => Promise.resolve({ looks: [], problem: null }) };
const open = () => false;
const wanted = (to: string, source = CALLS, question = `Turn it into ${to}`) => ({ source, to, question });

describe("writing a block as another kind", () => {
  it("gives boxes and arrows for a sequence diagram, in the words it had", async () => {
    const ask = vi.fn().mockResolvedValue(JSON.stringify({ args: {}, body: "api: API\nworker: Worker\napi -> worker: push job\nworker -> api: job done" }));
    const got = await writeKind(ask, renderer(), wanted("flow", CALLS, "convert to a flow diagram :::flow"), open, page);
    expect(got).toMatchObject({ ok: true, missing: [], tries: 1 });
    expect(got.ok && got.block.startsWith(":::flow\n")).toBe(true);
    expect(ask.mock.calls[0][0]).toContain("Boxes and arrows");
    expect(ask.mock.calls[0][0]).toContain("Nothing in it plays");
  });

  it("asks for a step-by-step drawing as boxes and steps, and never as SVG", async () => {
    const compileStepped = vi.fn(renderer().compileStepped);
    const ask = vi.fn().mockResolvedValue('{"nodes": [], "steps": []}');
    const got = await writeKind(ask, renderer({ compileStepped }), wanted("diagram-sequence"), open, page);
    expect(got).toMatchObject({ ok: true, missing: [] });
    expect(compileStepped).toHaveBeenCalledWith({ nodes: [], steps: [] });
    expect(ask.mock.calls[0][0]).toContain('"caption"');
  });

  it("refuses Mermaid of another sort than the one that was asked for", async () => {
    const ask = vi.fn().mockResolvedValue(JSON.stringify({ args: {}, body: "flowchart LR\n  a --> b" }));
    const got = await writeKind(ask, renderer(), wanted("sequence", ":::flow\na -> b\n:::"), open, page);
    expect(got).toEqual({ ok: false, problems: ["the answer is a Mermaid diagram, and not a sequence diagram"] });
    expect(ask).toHaveBeenCalledTimes(3);
  });

  it("sends a diagram Mermaid cannot read back with what it said", async () => {
    const lint = vi.fn().mockResolvedValueOnce({ ok: false, message: "Parse error on line 2" }).mockResolvedValue({ ok: true });
    const ask = vi.fn().mockResolvedValue(JSON.stringify({ args: {}, body: "sequenceDiagram\n  a->>b: hi" }));
    expect(await writeKind(ask, renderer(), wanted("sequence", "A says hi to B."), open, { ...page, lint })).toMatchObject({ ok: true, tries: 2 });
    expect(ask.mock.calls[1][0]).toContain("Parse error on line 2");
  });

  it("asks again for what was left out, and says what still is", async () => {
    const ask = vi.fn().mockResolvedValue("| From | To |\n|---|---|\n| API | Worker |");
    const got = await writeKind(ask, renderer(), wanted("table"), open, page);
    expect(ask.mock.calls[1][0]).toContain("“push job” is in the old block but not in your answer");
    expect(got).toMatchObject({ ok: true, missing: ["push job", "job done"] });
  });

  it("does an exact conversion without the model, unless more was asked", async () => {
    const ask = vi.fn().mockResolvedValue("1. a\n2. b");
    const list = "- a\n- b";
    expect(await writeKind(ask, renderer(), { ...wanted("numbers", list), bare: true }, open, page)).toMatchObject({ block: "1. a\n2. b", tries: 0 });
    expect(ask).not.toHaveBeenCalled();
    await writeKind(ask, renderer(), wanted("numbers", list, "a numbered list, shortest first"), open, page);
    expect(ask).toHaveBeenCalledOnce();
  });

  it("takes the fence off Markdown a model wrapped, and refuses text for a list", async () => {
    expect(await writeKind(vi.fn().mockResolvedValue("```markdown\n- a\n- b\n```"), renderer(), wanted("bullets", "a and b"), open, page)).toMatchObject({ block: "- a\n- b" });
    expect(await writeKind(vi.fn().mockResolvedValue("a and b"), renderer(), wanted("bullets", "a and b"), open, page)).toEqual({ ok: false, problems: ["the answer is running text, and not a bulleted list"] });
  });
});

describe("pickKind", () => {
  it("takes an id from the list, an older one too, and nothing else", async () => {
    const pick = (answer: string) => pickKind(vi.fn().mockResolvedValue(answer), CALLS, "let readers click through it");
    expect(await pick('{"to": "step-by-step"}')).toBe("step-by-step");
    expect(await pick('{"to": "diagram-sequence"}')).toBe("step-by-step");
    for (const none of ['{"to": null}', '{"to": "sequence"}', '{"to": "slideshow"}', "a table"]) expect(await pick(none), none).toBeNull();
  });
});

describe("mermaidWords", () => {
  it("lists parts and what is said, by the names a reader sees", () => {
    expect(mermaidWords("sequence", CALLS)).toEqual(["API", "Worker", "push job", "job done"]);
    expect(mermaidWords("sequence", "sequenceDiagram\n  Client->>+Server: GET /\n  Server-->>-Client: 200")).toEqual(["Client", "Server", "GET /", "200"]);
    expect(mermaidWords("states", 'stateDiagram-v2\n  state "In line" as Q\n  [*] --> Q\n  Q --> Done : picked')).toEqual(["In line", "[*]", "Done", "picked"]);
  });
});

describe("what an answer gives up", () => {
  const SAYS = ":::mermaid\nsequenceDiagram\n  API->>Worker: push job\n:::";
  it("is told by the names of a drawing, not by the lines it is written in", () => {
    expect(changeOfMeaning(renderer(), SAYS, `:::step-by-step\n:::step "The API pushes"\n<svg><text>API</text><text>Worker</text></svg>\n:::\n:::`)).toEqual({ added: [], dropped: ["push job"] });
  });
  it("is not told of a paragraph that becomes a drawing", () => {
    expect(changeOfMeaning(renderer(), "The API pushes a job.", ":::flow\na: API\n:::")).toBeNull();
  });
  it("is told by sentences between two kinds of text", () => {
    expect(changeOfMeaning(renderer(), "One. Two.", "- One.")?.dropped).toEqual(["Two."]);
  });
});
