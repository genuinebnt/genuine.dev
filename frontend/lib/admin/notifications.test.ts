import { describe, expect, it } from "vitest";
import { groupNotifications, notificationLook, splitNotifications, timeAgo } from "./notifications";
import type { AdminNotification } from "./types";

function note(id: string, kind: string, slug: string | null, read = false): AdminNotification {
  return {
    id,
    kind,
    title: id,
    body: "",
    href: null,
    document_slug: slug,
    read_at: read ? "2026-11-01T10:00:00Z" : null,
    created_at: "2026-11-01T09:00:00Z",
  };
}

describe("groupNotifications", () => {
  it("collapses repeats about the same page and keeps the newest", () => {
    const groups = groupNotifications([
      note("b", "reembed_failed", "raft"),
      note("a", "reembed_failed", "raft"),
      note("c", "reembed_failed", "queue"),
    ]);
    expect(groups.map((g) => [g.latest.id, g.ids])).toEqual([
      ["b", ["b", "a"]],
      ["c", ["c"]],
    ]);
  });

  it("never merges notifications that aren't about a page", () => {
    expect(groupNotifications([note("a", "budget", null), note("b", "budget", null)])).toHaveLength(2);
  });
});

describe("splitNotifications", () => {
  it("puts unread items under Needs you and read ones under Earlier", () => {
    const { needsYou, earlier } = splitNotifications([note("a", "comment", "x"), note("b", "comment", "y", true)]);
    expect(needsYou.map((g) => g.latest.id)).toEqual(["a"]);
    expect(earlier.map((g) => g.latest.id)).toEqual(["b"]);
  });
});

describe("notificationLook", () => {
  it("marks failures as warnings and finished work as done", () => {
    expect(notificationLook("reindex_failed")).toMatchObject({ tone: "warn", outcome: "er" });
    expect(notificationLook("scheduled_published").outcome).toBe("ok");
  });

  it("shows a run that waits for the owner as something to act on and a failed run as a warning", () => {
    expect(notificationLook("agent_waiting")).toMatchObject({ tone: "due", outcome: "" });
    expect(notificationLook("agent_run_failed")).toMatchObject({ tone: "warn", outcome: "er" });
  });

  it("shows a routine's notice plainly and a routine that switched itself off as a warning", () => {
    expect(notificationLook("workflow_notice")).toMatchObject({ tone: "", outcome: "" });
    expect(notificationLook("workflow_disabled")).toMatchObject({ tone: "warn", outcome: "er" });
  });
});

describe("timeAgo", () => {
  it("uses the largest whole unit", () => {
    const now = new Date("2026-11-01T12:00:00Z");
    expect(timeAgo("2026-11-01T11:59:40Z", now)).toBe("just now");
    expect(timeAgo("2026-11-01T10:00:00Z", now)).toBe("2 h ago");
    expect(timeAgo("2026-10-29T12:00:00Z", now)).toBe("3 d ago");
  });
});
