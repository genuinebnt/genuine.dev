import { expect, it } from "vitest";
import { redrawn } from "./drawings";
import type { Place } from "./read";

const FLOW = ":::flow\nAPI -> Queue\nQueue -> Worker\n:::";

/** `body` with the only `now` in it standing where `was` stood, in the block `block`. */
function place(body: string, was: string, now: string, block: string): Place {
  const from = body.indexOf(now);
  const start = body.indexOf(block);
  return { change: "c", part: "body", was, now, spelling: false, from, to: from + now.length, block: [start, start + block.length] };
}

it("shows a drawing whole before and after when one of its lines changes", () => {
  const now = FLOW.replace("Worker", "Two workers");
  const body = `Before it.\n\n${now}\n\nAfter it.`;
  expect(redrawn({ body, places: [place(body, "Worker", "Two workers", now)] })).toEqual([{ was: FLOW, now }]);
});

it("puts every changed line of one drawing back for the drawing before", () => {
  const now = ":::flow\nWeb -> Queue\nQueue -> Pool\n:::";
  const places = [place(now, "Worker", "Pool", now), place(now, "API", "Web", now)];
  expect(redrawn({ body: now, places })).toEqual([{ was: FLOW, now }]);
});

it("has nothing before a drawing that is new, even where it follows a sentence that stays", () => {
  const body = `How a job runs.\n\n${FLOW}`;
  expect(redrawn({ body, places: [place(body, "", `\n\n${FLOW}`, body)] })).toEqual([{ was: "", now: body }]);
});

it("leaves a change of words to the words", () => {
  const body = `A worker takes it.\n\n${FLOW}`;
  expect(redrawn({ body, places: [place(body, "The", "A", "A worker takes it.")] })).toEqual([]);
});
