import { describe, expect, it } from "vitest";
import { boxMentions, boxNames, matchSteps, sentences, telling } from "./drawingWords";

const BOXES = [
  { id: "node-api", label: "API" },
  { id: "node-queue", label: "Job queue, max 100" },
  { id: "node-worker", label: "Worker" },
  { id: "node-dead", label: "Dead letters" },
];
const names = boxNames(BOXES);
const named = (text: string) => boxMentions(text, names).map((mention) => [mention.box, text.slice(mention.start, mention.end)]);

describe("boxMentions", () => {
  it("finds a box by its label, by the name in it, and in the plural", () => {
    expect(named("The API fills the queue; workers empty the job queue. A dead letter stays.")).toEqual([
      ["node-api", "API"],
      ["node-queue", "queue"],
      ["node-worker", "workers"],
      ["node-queue", "job queue"],
      ["node-dead", "dead letter"],
    ]);
  });
  it("does not find a name inside another word", () => {
    expect(named("The apiary has a queue-like shape and one worker_id.")).toEqual([]);
  });
  it("leaves out a name two boxes share, and labels that are everyday words", () => {
    const shared = boxNames([{ id: "a", label: "Read queue" }, { id: "b", label: "Write queue" }, { id: "c", label: "Yes" }, { id: "d", label: "42" }]);
    expect([...shared.keys()]).toEqual(["read queue", "write queue"]);
  });
  it("takes the last word of a label only where it stands for the box, and nothing from a question", () => {
    const drawn = boxNames([{ id: "fifo", label: "FIFO queue" }, { id: "few", label: "Few timers, or most fire?" }, { id: "heap", label: "Binary heap" }]);
    const text = "Timers wait in the queue, not in a priority queue. (Heap or not, a heap sorts.)";
    expect(boxMentions(text, drawn).map((mention) => text.slice(mention.start, mention.end))).toEqual(["queue", "Heap", "heap"]);
  });
  it("takes a label with characters a pattern would read", () => {
    expect(boxMentions("Uses C++ (fast).", boxNames([{ id: "x", label: "C++" }]))).toEqual([{ box: "x", start: 5, end: 8 }]);
  });
});

describe("matchSteps", () => {
  const text = "The API puts a job on the queue and answers at once. A worker takes the next job from the queue. After five failed tries the worker moves it to the dead letters.";
  const told = sentences(text).map(({ start, end }) => telling(text.slice(start, end), names));
  it("gives each step the sentence that tells it", () => {
    const steps = [
      telling("The API pushes a job and answers.", names, ["node-api", "node-queue"]),
      telling("A worker takes a job.", names, ["node-queue", "node-worker"]),
      telling("After five tries it is a dead letter.", names, ["node-worker", "node-dead"]),
    ];
    expect(matchSteps(steps, told)).toEqual([0, 1, 2]);
  });
  it("matches nothing when the text is about something else", () => {
    expect(matchSteps([telling("The cache is warmed.", names, ["node-cache"])], told)).toEqual([null]);
  });
});
