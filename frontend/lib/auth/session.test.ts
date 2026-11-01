import { afterEach, describe, expect, it, vi } from "vitest";
import { login } from "./session";

function respond(status: number, body: unknown) {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status })));
}

describe("login", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("stores the token when the passphrase is right", async () => {
    const stored = new Map<string, string>();
    vi.stubGlobal("localStorage", { setItem: (k: string, v: string) => stored.set(k, v) });
    respond(200, { token: "jwt" });
    expect(await login("right")).toEqual({ kind: "signed-in" });
    expect([...stored.values()]).toEqual(["jwt"]);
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
