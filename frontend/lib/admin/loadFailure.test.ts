import { describe, expect, it } from "vitest";
import { ApiRequestError } from "./client";
import { loadFailureReason } from "./loadFailure";

describe("loadFailureReason", () => {
  it("asks for a sign-in only when the session ended", () => {
    expect(loadFailureReason(new ApiRequestError("/api/admin/docs → 401", 401))).toBeNull();
    expect(loadFailureReason(new ApiRequestError("/api/admin/docs → 500", 500))).toBe("The server answered with an error (500).");
  });

  it("gives the server's own reason when it sent one", () => {
    expect(loadFailureReason(new ApiRequestError("x", 503, "the database is restarting"))).toBe("the database is restarting");
  });

  it("says when the server was never reached", () => {
    expect(loadFailureReason(new TypeError("Failed to fetch"))).toBe("The server could not be reached.");
  });
});
