import { describe, expect, it, vi } from "vitest";
import { blockProposalInstruction, proposableEntry, proposeBlock } from "./blockProposal";

describe("proposableEntry", () => {
  it("knows the content blocks and not the children or an unknown name", () => {
    expect(proposableEntry("callout")?.args.map((arg) => arg.name)).toEqual(["tone", "title"]);
    expect(proposableEntry("step")).toBeUndefined();
    expect(proposableEntry("nonsense")).toBeUndefined();
  });
});

describe("blockProposalInstruction", () => {
  it("lists the arguments with their choices and the registry's own example", () => {
    const text = blockProposalInstruction(proposableEntry("callout")!, "Turn the text into a callout.");
    expect(text).toContain('"tone" (optional, one of note, info, tip, warn, danger, success)');
    expect(text).toContain(':::callout warn "Heads up"');
    expect(text).toContain("Turn the text into a callout.");
  });
});

describe("proposeBlock", () => {
  const blockMarkdown = vi.fn();
  it("sends the registry's refusal back and returns the Markdown the renderer wrote", async () => {
    blockMarkdown.mockReset().mockReturnValueOnce({ error: "`\"loud\"` is not a valid value for `tone` on `:::callout`" }).mockReturnValueOnce({ ok: ':::callout warn "Careful"\nMind the gap.\n:::' });
    const ask = vi.fn().mockResolvedValueOnce('{"args":{"tone":"loud"},"body":"Mind the gap."}').mockResolvedValueOnce('```json\n{"args":{"tone":"warn","title":"Careful"},"body":"Mind the gap."}\n```');
    const proposed = await proposeBlock(ask, { blockMarkdown }, "callout", "Make a callout.", "Mind the gap.");
    expect(proposed).toEqual({ ok: true, markdown: ':::callout warn "Careful"\nMind the gap.\n:::', tries: 2 });
    expect(ask.mock.calls[1][0]).toContain("is not a valid value for `tone`");
    expect(ask.mock.calls[0][1]).toBe("Mind the gap.");
  });

  it("refuses a body that is not text without asking the renderer", async () => {
    blockMarkdown.mockReset();
    const ask = vi.fn().mockResolvedValue('{"args":{},"body":["a","b"]}');
    const proposed = await proposeBlock(ask, { blockMarkdown }, "callout", "task", "text");
    expect(proposed).toMatchObject({ ok: false, problems: ['"body" must be text'] });
    expect(blockMarkdown).not.toHaveBeenCalled();
  });

  it("says so for a block that has to be written as Markdown", async () => {
    expect(await proposeBlock(vi.fn(), { blockMarkdown }, "step", "task", "text")).toEqual({ ok: false, problems: ["`:::step` is not a block the model can propose"], tries: 0 });
  });
});
