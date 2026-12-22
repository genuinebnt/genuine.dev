import { describe, expect, it } from "vitest";

import { notesByMonth, stillWaiting, type PendingNote } from "./guestbook";

const sent = (name: string, at: string): PendingNote => ({ name, body: "Hello", sent: at });

describe("stillWaiting", () => {
  const now = new Date("2026-12-22T00:00:00Z");

  it("drops a note once it is on the wall", () => {
    const waiting = stillWaiting([sent("Ada", "2026-12-20T00:00:00Z")], [{ name: "Ada", body: " Hello " }], now);

    expect(waiting).toEqual([]);
  });

  it("drops a note that has waited more than thirty days", () => {
    const waiting = stillWaiting([sent("Old", "2026-11-01T00:00:00Z"), sent("New", "2026-12-01T00:00:00Z")], [], now);

    expect(waiting.map((note) => note.name)).toEqual(["New"]);
  });
});

describe("notesByMonth", () => {
  it("groups by month and keeps the order", () => {
    const months = notesByMonth([{ date: "2026-12-10" }, { date: "2026-12-02" }, { date: "2026-10-30" }]);

    expect(months.map((month) => [month.key, month.notes.length])).toEqual([
      ["2026-12", 2],
      ["2026-10", 1],
    ]);
  });

  it("opens the current month for a pending note even when it has no published ones", () => {
    const months = notesByMonth([{ date: "2026-10-30" }], "2026-12-22");

    expect(months.map((month) => [month.key, month.notes.length])).toEqual([
      ["2026-12", 0],
      ["2026-10", 1],
    ]);
  });
});
