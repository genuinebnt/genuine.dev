// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { steppedEdits } from "./askStepped";
import type { SteppedSpec } from "./renderWasm";

const POLLED: SteppedSpec = {
  nodes: [{ id: "exec", label: "Executor", tone: "acc" }, { id: "task", label: "Task", tone: "fnc" }, { id: "waker", label: "Waker", tone: "vio" }],
  steps: [
    { caption: "It polls", arrows: [{ from: "exec", to: "task", label: "poll", dashed: false }], boxes: [] },
    { caption: "It registers", arrows: [{ from: "task", to: "waker", label: null, dashed: false }], boxes: [] },
    { caption: "It wakes", arrows: [{ from: "waker", to: "exec", label: "wake", dashed: false }], boxes: [] },
  ],
};

/** Draws the list as itself, so a test reads what was handed to the site to draw. */
const renderer = { compileStepped: (spec: unknown) => ({ ok: { block: JSON.stringify(spec), problems: [] } }) };
const how = steppedEdits(renderer, POLLED);
/** The list after the edits a model wrote, or why they cannot be made. */
function after(...written: unknown[]): SteppedSpec | string {
  const edits = written.map(how.read);
  if (edits.some((edit) => edit === null)) return "unreadable";
  const made = how.apply([{ words: "", edits: edits as never[] }]);
  return "ok" in made ? (JSON.parse(made.ok.block) as SteppedSpec) : made.error;
}
const captions = (spec: SteppedSpec | string) => (typeof spec === "string" ? spec : spec.steps.map(({ caption }) => caption));

describe("changing a drawing told in steps by its list", () => {
  it("names steps by their numbers in the text, whatever else changes", () => {
    expect(captions(after({ do: "drop", step: 1 }, { do: "add", after: 2, caption: "It sleeps", boxes: ["exec"] }, { do: "add", after: 2, caption: "An event comes", boxes: ["waker"] }, { do: "change", step: 3, caption: "It is woken" }))).toEqual(["It registers", "It sleeps", "An event comes", "It is woken"]);
    expect(captions(after({ do: "add", after: 0, caption: "It starts", boxes: ["exec"] }))).toEqual(["It starts", "It polls", "It registers", "It wakes"]);
  });

  it("leaves what a change does not name", () => {
    expect(after({ do: "change", step: 1, caption: "It asks" })).toEqual({ ...POLLED, steps: [{ ...POLLED.steps[0], caption: "It asks" }, ...POLLED.steps.slice(1)] });
    expect(after({ do: "box", id: "task", label: "Future" })).toMatchObject({ nodes: [{ id: "exec" }, { id: "task", label: "Future", tone: "fnc" }, { id: "waker" }] });
  });

  it("takes a box out with its arrows", () => {
    expect(after({ do: "unbox", id: "waker" }, { do: "drop", step: 3 }, { do: "change", step: 2, boxes: ["task"] })).toMatchObject({ nodes: [{ id: "exec" }, { id: "task" }], steps: [{ caption: "It polls" }, { arrows: [], boxes: ["task"] }] });
  });

  it("says which step or box there is not", () => {
    expect(after({ do: "drop", step: 4 })).toContain("no step 4");
    expect(after({ do: "change", step: 0, caption: "x" })).toContain("no step 0");
    expect(after({ do: "drop", step: 1 }, { do: "change", step: 1, caption: "x" })).toBe("step 1 was taken out");
    expect(after({ do: "box", id: "socket" })).toContain("no box `socket`");
    expect(after({ do: "add", after: 1, caption: "x", arrows: [{ from: "exec" }] })).toBe("unreadable");
  });
});
