import { describe, expect, it } from "vitest";
import { needsOwner } from "./notifications";
import { recapOf, tomorrowMorning } from "./notificationRecap";
import type { AdminNotification } from "./types";

const NOW = new Date(2026, 11, 22, 10);

function note(kind: string, at: Date, resolved = false): AdminNotification {
  const created_at = at.toISOString();
  return { id: `${kind}${created_at}`, kind, title: kind, body: "", href: null, document_slug: null, subject_id: null, quote: null, read_at: null, resolved_at: resolved ? created_at : null, created_at };
}

const today = new Date(2026, 11, 22, 8);
const yesterday = new Date(2026, 11, 21, 1);

describe("recapOf", () => {
  it("counts by kind, with what needs the owner first", () => {
    const items = [note("new_subscriber", today), note("new_subscriber", yesterday), note("backup_failed", today), note("reindex_complete", today)];
    expect(recapOf(items, needsOwner, NOW)).toEqual({ since: "Since yesterday", text: "one failed backup, 2 new subscribers and one other update." });
  });

  it("leaves out older news and what fixed itself, and stays silent when little is left", () => {
    const old = new Date(2026, 11, 20, 23);
    expect(recapOf([note("comment", today), note("comment", today), note("comment", old), note("deploy_failed", today, true)], needsOwner, NOW)).toBeNull();
  });
});

describe("tomorrowMorning", () => {
  it("rolls over the end of a month", () => {
    expect(tomorrowMorning(new Date(2026, 11, 31, 22))).toEqual(new Date(2027, 0, 1, 9));
  });
});
