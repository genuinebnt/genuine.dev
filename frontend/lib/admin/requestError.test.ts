import { describe, expect, it } from "vitest";
import { ApiRequestError } from "./client";

describe("a failed request's message", () => {
  it("is the server's own sentence, never the address or the JSON around it", () => {
    expect(new ApiRequestError("/api/admin/ai/compose", 403, "This feature is switched off.").message).toBe("This feature is switched off.");
  });

  it("is a plain sentence when the server sent none", () => {
    const failure = new ApiRequestError("/api/admin/ai/compose", 502);
    expect(failure.message).toBe("The server didn't answer in time. Try again in a moment.");
    expect(failure.request).toBe("/api/admin/ai/compose");
  });
});
