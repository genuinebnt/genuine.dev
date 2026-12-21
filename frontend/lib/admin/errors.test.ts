import { describe, expect, it } from "vitest";
import { groupDetail, sourceLabel } from "./errors";
import type { ErrorGroup } from "./client";

const group = (over: Partial<ErrorGroup>): ErrorGroup => ({
  fingerprint: "f",
  source: "browser",
  place: "/writing/raft",
  message: "boom",
  count: 3,
  first_seen: "2026-11-02T06:00:00Z",
  last_seen: "2026-11-02T07:00:00Z",
  sample: { kind: "render" },
  ...over,
});

describe("groupDetail", () => {
  const now = new Date("2026-11-02T09:00:00Z");

  it("names the page, the kind of browser error and that it began today", () => {
    expect(groupDetail(group({}), now)).toBe("/writing/raft · render · first seen today");
  });

  it("leaves out a kind for server errors and dates an older group", () => {
    const detail = groupDetail(group({ source: "server", place: "GET /api/posts/{slug}", first_seen: "2026-10-29T10:00:00Z" }), now);
    expect(detail).toBe("GET /api/posts/{slug} · first seen 29 Oct");
  });
});

describe("sourceLabel", () => {
  it("words the three sources", () => {
    expect(["server", "panic", "browser"].map((s) => sourceLabel(s as ErrorGroup["source"]))).toEqual(["Server", "Panic", "Browser"]);
  });
});
