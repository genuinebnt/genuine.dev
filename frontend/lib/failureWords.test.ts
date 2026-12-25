import { describe, expect, it } from "vitest";
import { ApiRequestError } from "./admin/client";
import { AgentRefused } from "./agent/client";
import { failureWords } from "./failureWords";

describe("failureWords", () => {
  it.each([new ApiRequestError("/api/x", 400, "That title is taken."), new AgentRefused(400, "That title is taken."), new Error("That title is taken.")])("keeps a sentence that was written for the reader", (error) => {
    expect(failureWords(error, "It didn’t save.")).toBe("That title is taken.");
  });

  it.each(["Failed to fetch", "Load failed", "NetworkError when attempting to fetch resource."])("says the server could not be reached for a browser's “%s”", (message) => {
    expect(failureWords(new TypeError(message), "It didn’t save.")).toBe("The server could not be reached. Check your connection and try again.");
  });

  it.each([new TypeError("Cannot read properties of null (reading 'id')"), new SyntaxError("Unexpected token '<'"), new DOMException("signal is aborted without reason", "AbortError"), new Error(""), new Error("GET /api/posts → 500"), "text", null])("never shows a message meant for a programmer (%s)", (error) => {
    expect(failureWords(error, "It didn’t save.")).toBe("It didn’t save.");
  });

  it("hands back whatever the screen uses for nothing to say", () => {
    expect(failureWords(null, undefined)).toBeUndefined();
  });
});
