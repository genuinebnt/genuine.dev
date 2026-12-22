import { describe, expect, it, vi } from "vitest";
import { answerThatPasses, checkProposed, mermaidSources, ProposalRefused, type ProposalChecks } from "./proposalChecks";

/** A stand-in renderer: the text is its own HTML, so a test writes what the renderer would. */
function checks(over: Partial<ProposalChecks> = {}): ProposalChecks {
  return {
    render: (markdown) => markdown,
    lint: async (source) => (source.includes("broken") ? { ok: false, message: "Parse error on line 1" } : { ok: true }),
    run: async () => ({ ran: 1, problem: null }),
    ...over,
  };
}

const diagram = (source: string) => `<pre class="mermaid">${source}</pre>`;
const demo = '<button data-run="0">Run</button>';

describe("mermaidSources", () => {
  it("reads each drawing's source back as it was written", () => {
    expect(mermaidSources(`${diagram("graph TD; A--&gt;B[&quot;x &amp;lt; y&quot;]")}<p>no</p>${diagram("pie")}`)).toEqual(['graph TD; A-->B["x &lt; y"]', "pie"]);
  });
});

describe("checkProposed", () => {
  it("has nothing to check in plain text, and runs nothing", async () => {
    const run = vi.fn();

    await expect(checkProposed("<p>words</p>", "", checks({ run }))).resolves.toEqual({ ok: true, passed: [] });
    expect(run).not.toHaveBeenCalled();
  });

  it("leaves a diagram the replaced text already had to the author", async () => {
    await expect(checkProposed(diagram("broken"), diagram("broken"), checks())).resolves.toEqual({ ok: true, passed: [] });
  });

  it("says what was checked when a diagram and a demo pass", async () => {
    await expect(checkProposed(`${diagram("graph TD")}${demo}`, "", checks())).resolves.toEqual({ ok: true, passed: ["Mermaid checked", "ran in the sandbox, passed"] });
  });
});

describe("answerThatPasses", () => {
  it("hands a diagram Mermaid cannot read back with the parser's words and takes the correction", async () => {
    const correct = vi.fn(async () => ({ markdown: diagram("graph TD") }));

    const passed = await answerThatPasses({ markdown: diagram("broken") }, "", checks(), correct);

    expect(correct).toHaveBeenCalledWith({ markdown: diagram("broken"), problem: "Mermaid cannot read it: Parse error on line 1" });
    expect(passed).toEqual({ answer: { markdown: diagram("graph TD") }, passed: ["Mermaid checked"], corrections: 1 });
  });

  it("gives up after two corrections, so a failing proposal is never shown", async () => {
    const correct = vi.fn(async () => ({ markdown: demo }));
    const failing = checks({ run: async () => ({ ran: 0, problem: { kind: "fails", why: "The block exited with code 101." } }) });

    await expect(answerThatPasses({ markdown: demo }, "", failing, correct)).rejects.toThrow("The demo did not pass its check, so nothing is proposed. The block exited with code 101.");
    expect(correct).toHaveBeenCalledTimes(2);
  });

  it("does not ask again when there is no sandbox to run the demo", async () => {
    const correct = vi.fn();
    const none = checks({ run: async () => ({ ran: 0, problem: { kind: "unchecked", why: "Running code isn't set up." } }) });

    await expect(answerThatPasses({ markdown: demo }, "", none, correct)).rejects.toBeInstanceOf(ProposalRefused);
    expect(correct).not.toHaveBeenCalled();
  });
});
