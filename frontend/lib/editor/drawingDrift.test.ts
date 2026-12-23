import { describe, expect, it } from "vitest";
import { drawingDrift, quantities } from "./drawingDrift";
import type { FlowSpec } from "./renderWasm";

const drawing = (labels: { box?: string; arrow?: string; step?: string; about?: string }): FlowSpec => ({
  direction: "right",
  follow: false,
  title: "x",
  desc: labels.about ?? null,
  nodes: [
    { id: "queue", label: labels.box ?? "Queue", tone: "acc" },
    { id: "dead", label: "Dead letters", tone: "bad" },
  ],
  edges: [{ from: "queue", to: "dead", label: labels.arrow ?? null, dashed: true }],
  groups: [],
  steps: labels.step ? [{ parts: ["dead"], text: labels.step }] : [],
});

describe("drawingDrift", () => {
  it("sees that the text counts five tries and the arrow three, however each says it", () => {
    const spec = drawing({ arrow: "after 3 tries", step: "After 3 attempts it gives up.", about: "Jobs that fail 3 times." });
    for (const text of ["After five failed tries it is moved.", "It retries 5 times.", "On the fifth it stops, so 5 attempts in all."]) {
      const drift = drawingDrift(spec, text);
      expect(drift?.edits, text).toEqual([
        { do: "relabel", from: "queue", to: "dead", label: "after 5 tries" },
        { do: "steps", steps: [{ parts: ["dead"], text: "After 5 attempts it gives up." }] },
        { do: "about", text: "Jobs that fail 5 times." },
      ]);
      expect(drift?.drawing).toBe("3");
    }
  });
  it("is quiet when they agree, when the text gives several numbers, and when it counts something else", () => {
    const spec = drawing({ arrow: "after 3 tries" });
    for (const text of ["After three tries it is moved.", "It tries 3 times, or 5 times at night.", "2 tries, then 4 tries.", "Five workers wait 3 seconds.", "This is five times faster.", "Version 5 changed it."]) {
      expect(drawingDrift(spec, text), text).toBeNull();
    }
  });
  it("compares a bare limit only with a sentence that names its box", () => {
    const spec = drawing({ box: "Queue, max 100" });
    expect(drawingDrift(spec, "The queue holds at most 500.")?.edits).toEqual([{ do: "rename", id: "queue", label: "Queue, max 500" }]);
    expect(drawingDrift(spec, "The cache holds at most 500.")).toBeNull();
  });
  it("does not turn 300 seconds into five minutes", () => {
    expect(drawingDrift(drawing({ arrow: "after 300 seconds" }), "It waits five minutes.")).toBeNull();
  });
});

describe("quantities", () => {
  it("reads grouped digits, decimals and percent", () => {
    expect(quantities("1,000 rows, 2.5 ms and 40% of it").map(({ value, unit }) => [value, unit])).toEqual([
      [1000, "row"],
      [2.5, "ms"],
      [40, "%"],
    ]);
  });
});
