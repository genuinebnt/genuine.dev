import { describe, expect, it } from "vitest";
import { claimIn } from "./claims";

describe("claimIn", () => {
  it("finds a measured figure, a multiplier and an absolute", () => {
    expect(claimIn("The queue handled 40% more writes under load.")).toContain("40%");
    expect(claimIn("This is twice as fast as the mutex version on four cores.")).toContain("twice as fast");
    expect(claimIn("A lock-free queue never blocks a producer.")).toContain("never");
  });

  it("returns the first claiming sentence only, and nothing for plain prose or a question", () => {
    expect(claimIn("We start with a queue. It is bounded. Is it always fast enough for you?")).toBeNull();
    expect(claimIn("Readers wait while the writer pauses.")).toBeNull();
  });
});
