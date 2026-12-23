import { describe, expect, it } from "vitest";
import { UNREACHABLE, describeFailure } from "./apiFailure";

describe("describeFailure", () => {
  it("reads the request and status out of an API error", () => {
    expect(describeFailure(new Error("GET /api/posts/raft → 502"))).toEqual({ kind: "status", request: "GET /api/posts/raft", status: 502 });
  });

  it("treats a failed fetch as an unreachable API", () => {
    expect(describeFailure(new TypeError("fetch failed"))).toEqual({ kind: "unreachable" });
  });

  it("knows an unreachable API by its mark when the server kept the words back", () => {
    const error = Object.assign(new Error("An error occurred in the Server Components render."), { digest: UNREACHABLE });
    expect(describeFailure(error)).toEqual({ kind: "unreachable" });
  });

  it("does not guess at anything else", () => {
    expect(describeFailure(new Error("Cannot read properties of undefined"))).toEqual({ kind: "unknown" });
  });
});
