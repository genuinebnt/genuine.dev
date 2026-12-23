import { describe, expect, it } from "vitest";
import { ApiRequestError } from "../admin/client";
import { aiErrorMessage } from "./aiErrorMessage";

describe("aiErrorMessage", () => {
  it("says when the provider takes requests again, which the server knows, rather than to wait a moment", () => {
    const reason = "Gemini's quota for this model is used up. It resets in about 56 minutes; choose another model in Settings → AI to go on now.";
    expect(aiErrorMessage(new ApiRequestError("/api/admin/ai/compose → 429", 429, reason))).toBe(reason);
    expect(aiErrorMessage(new ApiRequestError("/api/admin/ai/compose → 429", 429))).toMatch(/no more requests/i);
  });

  it("shows the server's reason for a switched-off feature instead of blaming the API key", () => {
    const reason = "this AI feature is switched off in Settings → AI";
    const err = new ApiRequestError("/api/admin/ai/suggest → 403", 403, reason);
    expect(aiErrorMessage(err)).toBe(reason);
  });

  it("shows the provider's error for a 502", () => {
    const err = new ApiRequestError("/api/admin/ai/suggest → 502", 502, "anthropic returned an error: overloaded");
    expect(aiErrorMessage(err)).toMatch(/overloaded/);
  });

  it("explains a gateway timeout that carries no message", () => {
    expect(aiErrorMessage(new ApiRequestError("/api/admin/ai/suggest → 504", 504))).toMatch(/too long/i);
  });

  it("reports an unreachable server for a network failure", () => {
    expect(aiErrorMessage(new TypeError("Failed to fetch"))).toMatch(/could not be reached/i);
  });
});
