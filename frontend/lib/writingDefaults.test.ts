import { describe, expect, it } from "vitest";
import { autosaveMs } from "./writingDefaults";

describe("autosaveMs", () => {
  it("turns the saved seconds into the timer's milliseconds", () => {
    expect(autosaveMs("2.5")).toBe(2500);
    expect(autosaveMs("10")).toBe(10000);
  });
});
