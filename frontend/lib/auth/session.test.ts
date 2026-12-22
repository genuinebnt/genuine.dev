// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { login, sessionEnds } from "./session";

function respond(status: number, body: unknown) {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status })));
}

describe("login", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("keeps only when the sign-in ends, and lets the browser keep the cookie", async () => {
    respond(200, { ends_at: 1_800_000_000 });
    expect(await login("right")).toEqual({ kind: "signed-in" });
    expect(sessionEnds()).toBe(1_800_000_000_000);
    expect(vi.mocked(fetch).mock.calls[0]?.[1]).toMatchObject({ credentials: "include" });
  });

  it("does not count an answer without an end as a sign-in", async () => {
    respond(200, { token: "jwt" });
    expect(await login("right")).toEqual({ kind: "unreachable" });
    expect(sessionEnds()).toBeNull();
  });

  it("reports the attempts the server says are left", async () => {
    respond(401, { error: "wrong passphrase", attempts_left: 3 });
    expect(await login("wrong")).toEqual({ kind: "wrong", attemptsLeft: 3 });
  });

  it("reports how long the server keeps the form locked", async () => {
    respond(429, { error: "locked", retry_after_secs: 840 });
    expect(await login("wrong")).toEqual({ kind: "locked", retryAfterSecs: 840 });
  });

  it("calls a failed request unreachable rather than a wrong passphrase", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("offline"))));
    expect(await login("right")).toEqual({ kind: "unreachable" });
  });
});
