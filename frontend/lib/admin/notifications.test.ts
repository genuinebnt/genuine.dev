import { describe, expect, it } from "vitest";
import { groupNotifications, groupTitle, notificationLook, rowActions, shortAge, splitNotifications, timeAgo, needsReading, rowSummary } from "./notifications";
import type { AdminNotification } from "./types";

function note(id: string, kind: string, extra: Partial<AdminNotification> = {}): AdminNotification {
  return {
    id,
    kind,
    title: id,
    body: "",
    href: null,
    document_slug: null,
    subject_id: null,
    quote: null,
    read_at: null,
    resolved_at: null,
    created_at: "2026-11-01T09:00:00Z",
    ...extra,
  };
}

const read = { read_at: "2026-11-01T10:00:00Z" };

describe("groupNotifications", () => {
  it("collapses repeats about the same page and keeps the newest", () => {
    const groups = groupNotifications([
      note("b", "reembed_failed", { document_slug: "raft" }),
      note("a", "reembed_failed", { document_slug: "raft" }),
      note("c", "reembed_failed", { document_slug: "queue" }),
    ]);
    expect(groups.map((g) => [g.latest.id, g.ids])).toEqual([
      ["b", ["b", "a"]],
      ["c", ["c"]],
    ]);
  });

  it("folds repeats that are about no page, such as new subscribers", () => {
    const groups = groupNotifications([note("b", "new_subscriber"), note("a", "new_subscriber")]);
    expect(groups.map((g) => g.ids)).toEqual([["b", "a"]]);
    expect(groupTitle(groups[0])).toBe("New subscribers");
  });

  it("keeps every comment, guestbook note and reader's topic request on its own row", () => {
    const groups = groupNotifications([
      note("a", "comment", { document_slug: "x" }),
      note("b", "comment", { document_slug: "x" }),
      note("c", "guestbook_note"),
      note("d", "guestbook_note"),
      note("e", "topic_suggestion"),
      note("f", "topic_suggestion"),
    ]);
    expect(groups).toHaveLength(6);
  });
});

describe("splitNotifications", () => {
  it("puts what waits on the owner apart from updates, and read ones under Earlier", () => {
    const { needsYou, updates, earlier } = splitNotifications([
      note("comment", "comment"),
      note("deploy", "deploy_failed"),
      note("subscriber", "new_subscriber"),
      note("published", "scheduled_published"),
      note("old", "comment", read),
    ]);
    expect(needsYou.map((g) => g.latest.id)).toEqual(["comment", "deploy"]);
    expect(updates.map((g) => g.latest.id)).toEqual(["subscriber", "published"]);
    expect(earlier.map((g) => g.latest.id)).toEqual(["old"]);
  });
});

describe("notificationLook", () => {
  it("marks failures as warnings and finished work as done", () => {
    expect(notificationLook(note("a", "reindex_failed"))).toMatchObject({ tone: "warn", outcome: "er" });
    expect(notificationLook(note("b", "scheduled_published")).outcome).toBe("ok");
  });

  it("shows a warning that was dealt with elsewhere as done", () => {
    expect(notificationLook(note("a", "deploy_failed", { ...read, resolved_at: "2026-11-01T11:00:00Z" })).outcome).toBe("ok");
  });

  it("shows a run that waits for the owner as something to act on", () => {
    expect(notificationLook(note("a", "agent_waiting"))).toMatchObject({ tone: "due", outcome: "" });
  });
});

describe("rowActions", () => {
  const labels = (item: AdminNotification) => rowActions(item).map((action) => action.label);

  it("approves a guestbook note from the row", () => {
    expect(labels(note("a", "guestbook_note", { subject_id: "n1", href: "/admin/guestbook" }))).toEqual(["Approve", "Open guestbook"]);
  });

  it("links a comment notification to the post it is on", () => {
    expect(labels(note("a", "comment", { href: "/writing/queues#comments" }))).toEqual(["Open comments"]);
  });

  it("offers a retry beside the settings for a failed reindex", () => {
    expect(labels(note("a", "reindex_failed", { href: "/admin/settings/ai" }))).toEqual(["Retry", "AI settings"]);
  });

  it("retries a content backup but not another kind that shares its name", () => {
    expect(labels(note("a", "backup", { title: "Content backup failed", href: "/admin/settings/backup" }))).toEqual(["Back up now", "Backup settings"]);
    expect(labels(note("b", "backup", { title: "Backup took 4 min" }))).toEqual([]);
  });
});

describe("shortAge", () => {
  it("uses the largest whole unit", () => {
    const now = new Date("2026-11-01T12:00:00Z");
    expect(shortAge("2026-11-01T11:59:40Z", now)).toBe("now");
    expect(shortAge("2026-11-01T11:52:00Z", now)).toBe("8m");
    expect(shortAge("2026-11-01T10:00:00Z", now)).toBe("2h");
    expect(shortAge("2026-10-29T12:00:00Z", now)).toBe("3d");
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

describe("rowSummary", () => {
  const plan = "Here are **three** series.\n\n---\n\n### Series 1\n\n```rust\nfn main() {}\n```\n\n1. `wal-from-scratch`";

  it("gives an assistant's answer as plain words, without its marks or code", () => {
    expect(rowSummary(note("1", "workflow_notice", { body: plan }))).toBe("Here are three series. Series 1 · wal-from-scratch");
    expect(needsReading(plan)).toBe(true);
  });

  it("leaves an error's words as they are", () => {
    expect(rowSummary(note("2", "error_new", { body: "/api/x: a `*` here" }))).toBe("/api/x: a `*` here");
    expect(needsReading("Release abc1234 failed and was rolled back.")).toBe(false);
  });
});
