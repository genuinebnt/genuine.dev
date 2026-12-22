import { describe, expect, it } from "vitest";
import { madeUp, quoted } from "./madeUp";

const TEXT = "The API pushes a job onto a queue and answers at once. Two workers take jobs from it, and after three failed attempts a job moves to the dead-letter list. The queue holds at most 100,000 jobs, and p99 stays under 40 ms.";
const labels = (all: string[]) => madeUp(all, [], TEXT).map(({ label }) => label);

describe("madeUp", () => {
  it("passes names the text has, in another form or shortened", () => {
    expect(labels(["API", "Job queue", "Worker", "Dead letters", "pushed", "failing jobs"])).toEqual([]);
  });

  it("marks a box the text never mentions", () => {
    expect(madeUp(["Redis", "Queue"], [], TEXT)).toEqual([{ label: "Redis", what: "words" }]);
  });

  it("marks a number the text does not give, however familiar the words around it are", () => {
    expect(madeUp(["Queue, max 500"], ["after 5 attempts"], TEXT).map(({ what }) => what)).toEqual(["number", "number"]);
  });

  it("lets an arrow use its own verb", () => {
    expect(madeUp(["API"], ["enqueue", "acknowledge"], TEXT)).toEqual([]);
  });

  it("knows a number written another way", () => {
    expect(labels(["after 3 attempts", "holds 100k jobs", "p99 40ms", "2 workers"])).toEqual([]);
  });

  it("takes numbered boxes of one name for names, not for counts", () => {
    expect(labels(["Worker 1", "Worker 2", "Worker 3", "Worker 4"])).toEqual([]);
    expect(labels(["Worker 7"])).toEqual(["Worker 7"]);
  });

  it("does not judge a label made of everyday words", () => {
    expect(labels(["yes", "no", "then", "→"])).toEqual([]);
  });
});

describe("quoted", () => {
  it("names a few and counts the rest", () => {
    expect(quoted(["a"])).toBe("“a”");
    expect(quoted(["a", "b"])).toBe("“a” and “b”");
    expect(quoted(["a", "b", "c"], 2)).toBe("“a”, “b” and 1 more");
  });
});
