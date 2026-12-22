import { describe, expect, it } from "vitest";
import { imageCopyOutcome, type BackupRun } from "./contentSafety";

const run = (images: Partial<BackupRun>): BackupRun => ({
  id: "r", trigger: "schedule", started_at: "2026-12-22T03:00:00Z", finished_at: null, ok: true, files: 1, files_changed: 0, commit_sha: null, commit_url: null, error: null,
  images_total: 1300, images_new: 0, images_there: 1300, images_done_at: "2026-12-22T03:01:00Z", images_error: null, ...images,
});

describe("imageCopyOutcome", () => {
  it("says nothing about a run that did not copy images", () => {
    expect(imageCopyOutcome(run({ images_total: null }), false)).toBeNull();
  });

  it("says the rest comes later when a run stops at its limit", () => {
    expect(imageCopyOutcome(run({ images_new: 400, images_there: 400 }), false)).toEqual({ text: "400 new images, 400 of 1,300 there. The next backup sends more", ok: true });
    expect(imageCopyOutcome(run({ images_new: 1 }), false)?.text).toBe("1 new image, all 1,300 there");
  });

  it("tells a copy that is going on from one a restart cut short", () => {
    const unfinished = run({ images_there: 40, images_done_at: null });
    expect(imageCopyOutcome(unfinished, true)?.ok).toBeNull();
    expect(imageCopyOutcome(unfinished, false)?.ok).toBe(false);
  });
});
