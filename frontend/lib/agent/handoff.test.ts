import { describe, expect, it } from "vitest";
import { handoffLink, threadFromSearch, withoutHandoff } from "./handoff";

describe("hand-off links", () => {
  it("carries the conversation and reads it back", () => {
    const link = handoffLink("https://blog.example.dev", "0f8fad5b-d9cb-469f-a165-70867728950e");
    expect(link).toBe("https://blog.example.dev/admin?agent=0f8fad5b-d9cb-469f-a165-70867728950e");
    expect(threadFromSearch(new URL(link).search)).toBe("0f8fad5b-d9cb-469f-a165-70867728950e");
  });

  it("ignores anything that is not a conversation id", () => {
    expect(threadFromSearch("")).toBeNull();
    expect(threadFromSearch("?agent=")).toBeNull();
    expect(threadFromSearch("?agent=<script>")).toBeNull();
  });

  it("drops only its own parameter", () => {
    expect(withoutHandoff("?agent=abc12345&tab=2")).toBe("?tab=2");
    expect(withoutHandoff("?agent=abc12345")).toBe("");
  });
});
