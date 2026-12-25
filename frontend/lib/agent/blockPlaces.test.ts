import { describe, expect, it } from "vitest";
import { alike, blockAdded, blocksWritten, madeFor, placesOf } from "./blockPlaces";
import { emptyView } from "./reducer";

const insert = (id: string, directive: string, body = "a | 1") => ({ id, tool: "docs.insert_block", args: { slug: "p", after: "The write path", directive, body } });

describe("blocksWritten", () => {
  it("names each finished block of a text in order", () => {
    const text = "Here.\n\n:::chart\n| a | b |\n|---|---|\n| 1 | 2 |\n:::\n\n| x | y |\n|---|---|\n| 1 | 2 |\n\n:::mermaid\nsequenceDiagram\n  A->>B: hi\n:::";
    expect(blocksWritten(text)).toEqual(["chart", "table", "sequence"]);
  });

  it("leaves out a block that is still being written", () => {
    expect(blocksWritten(":::chart\n| a | b |\n|---|---|\n| 1 | 2 |")).toEqual([]);
  });

  it("counts a block inside another as part of it", () => {
    expect(blocksWritten("::::callout note\n:::chart\na\n:::\n::::")).toEqual(["callout"]);
  });

  it("takes a block quoted in a fence for code, and a mermaid fence for its drawing", () => {
    expect(blocksWritten("```md\n:::chart\na\n:::\n```\n```mermaid\nstateDiagram-v2\n  a --> b\n```")).toEqual(["states"]);
  });

  it("keeps boxes and arrows with steps apart from a drawing told in steps", () => {
    expect(blocksWritten(":::flow\na -> b\n@step a\n:::\n\n:::step-by-step\n:::step \"a\"\n<svg/>\n:::\n:::")).toEqual(["flow", "step-by-step"]);
  });
});

describe("blockAdded", () => {
  it("says which block goes in and after what", () => {
    expect(blockAdded(insert("1", "chart"))).toEqual({ name: "chart", after: "The write path", inPlace: false });
    expect(blockAdded({ tool: "docs.insert_diagram", args: { nodes: [], steps: [{}] } })).toEqual({ name: "flow", after: "", inPlace: false });
    expect(blockAdded({ tool: "docs.insert_diagram", args: { kind: "step-by-step", nodes: [], steps: [{}] } })?.name).toBe("step-by-step");
  });

  it("is nothing for a change of words or plain code", () => {
    expect(blockAdded(insert("1", "code"))).toBeNull();
    expect(blockAdded({ tool: "docs.replace_text", args: { replacement: ":::chart\na\n:::" } })).toBeNull();
  });
});

describe("madeFor", () => {
  it("gives a block to the one asked for by that name before any other", () => {
    expect(madeFor(["chart", "sequence"], ["sequence"])).toEqual([1]);
    expect(madeFor(["chart", "chart"], ["chart", "chart"])).toEqual([0, 1]);
  });

  it("lets another kind answer what is left, and has no place for more than was asked", () => {
    expect(madeFor(["step-by-step"], ["flow", "table"])).toEqual([0, -1]);
  });
});

describe("placesOf", () => {
  const owner = (call: ReturnType<typeof insert>) => ({ kind: "owner" as const, call });

  it("keeps a place for what is not made yet", () => {
    const { coming, calls } = placesOf(["chart", "sequence"], { ...emptyView, pending: [owner(insert("1", "chart"))] });
    expect(coming).toEqual([1]);
    expect(calls.get("1")).toBe(0);
  });

  it("does not wait again for a change that was refused or accepted", () => {
    const view = { ...emptyView, denied: [{ call: insert("1", "chart"), reason: "owner_denied" }], steps: [{ call: insert("2", "table"), state: "ok" as const }] };
    expect(placesOf(["chart", "table"], view).coming).toEqual([]);
  });

  it("waits again for one that failed", () => {
    expect(placesOf(["chart"], { ...emptyView, steps: [{ call: insert("1", "chart"), state: "failed" }] }).coming).toEqual([0]);
  });

  it("counts a change that is asked about and then runs once", () => {
    const call = insert("1", "chart");
    expect(placesOf(["chart", "chart"], { ...emptyView, steps: [{ call, state: "running" }], pending: [owner(call)] }).coming).toEqual([1]);
  });
});

it("never offers a block as its own kind", () => {
  for (const name of ["chart", "table", "sequence", "flow", "callout", "timeline"]) expect(alike(name)).not.toContain(name);
});
