import { describe, expect, it } from "vitest";
import { contentPolicy, makeNonce } from "./contentPolicy";

const live = { dev: false, site: "https://blog.example", api: "" };
const directive = (policy: string, name: string) => policy.split("; ").find((part) => part.startsWith(`${name} `));

describe("contentPolicy", () => {
  it("runs scripts by nonce only, never inline or through eval", () => {
    const scripts = directive(contentPolicy("/", "abc", live), "script-src");
    expect(scripts).toContain("'nonce-abc'");
    expect(scripts).not.toContain("unsafe-inline");
    expect(scripts).not.toContain(" 'unsafe-eval'");
    expect(scripts).not.toContain("strict-dynamic");
  });

  it("lets only the site itself frame the draft preview, and nothing frame another page", () => {
    expect(directive(contentPolicy("/draft-preview", "abc", live), "frame-ancestors")).toBe("frame-ancestors 'self'");
    expect(directive(contentPolicy("/writing/a", "abc", live), "frame-ancestors")).toBe("frame-ancestors 'none'");
  });

  it("lets the site frame a page that is asked for as a theme's frame", () => {
    expect(directive(contentPolicy("/writing/a", "abc", { ...live, framed: true }), "frame-ancestors")).toBe("frame-ancestors 'self'");
  });

  it("frames nothing but the site itself and the video player", () => {
    expect(directive(contentPolicy("/", "abc", live), "frame-src")).toBe("frame-src 'self' https://www.youtube-nocookie.com");
  });

  it("connects to the site alone when live, and to the API's own port in development", () => {
    expect(directive(contentPolicy("/", "abc", live), "connect-src")).toBe("connect-src 'self' wss://blog.example");
    const local = { dev: true, site: "http://localhost:3107", api: "http://localhost:3001" };
    expect(directive(contentPolicy("/", "abc", local), "connect-src")).toBe("connect-src 'self' http://localhost:3001 ws://localhost:3107 ws://localhost:3001");
  });

  it("makes a new nonce every time", () => {
    expect(makeNonce()).not.toBe(makeNonce());
  });
});
