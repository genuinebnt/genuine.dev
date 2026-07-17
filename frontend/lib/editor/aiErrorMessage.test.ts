import { describe, expect, it } from "vitest";
import { ApiRequestError } from "../admin/client";
import { aiErrorMessage } from "./aiErrorMessage";

describe("aiErrorMessage", () => {
  it("gives rate-limit-specific advice for a 429", () => {
    const err = new ApiRequestError("/api/admin/ai/suggest → 429: rate limited", 429);
    expect(aiErrorMessage(err)).toMatch(/rate limit/i);
  });

  it("gives generic key-check advice for other API errors", () => {
    const err = new ApiRequestError("/api/admin/ai/suggest → 502: bad gateway", 502);
    expect(aiErrorMessage(err)).toMatch(/API key/i);
  });

  it("gives generic key-check advice for a non-ApiRequestError failure", () => {
    expect(aiErrorMessage(new TypeError("Failed to fetch"))).toMatch(/API key/i);
  });
});
