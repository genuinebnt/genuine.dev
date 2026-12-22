import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TOAST_LIMIT, TOAST_MS, TOAST_WITH_ACTION_MS, dismissToast, getToasts, holdToast, releaseToast, showToast, showUndoToast } from "./toast";

describe("toasts", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    getToasts().forEach((toast) => dismissToast(toast.id));
    vi.useRealTimers();
  });

  it("leaves on its own, later when it carries an action", () => {
    showToast({ text: "Saved" });
    const withUndo = showToast({ text: "Moved to trash", action: { label: "Undo", run: () => {} } });
    vi.advanceTimersByTime(TOAST_MS);
    expect(getToasts().map((toast) => toast.id)).toEqual([withUndo]);
    vi.advanceTimersByTime(TOAST_WITH_ACTION_MS - TOAST_MS);
    expect(getToasts()).toHaveLength(0);
  });

  it("keeps a sticky one until it is dismissed, held or not", () => {
    const id = showToast({ text: "Change undone", action: { label: "Redo", run: () => {} }, sticky: true });
    holdToast(id);
    releaseToast(id);
    vi.advanceTimersByTime(TOAST_WITH_ACTION_MS * 10);
    expect(getToasts()).toHaveLength(1);
    dismissToast(id);
    expect(getToasts()).toHaveLength(0);
  });

  it("waits while held and then runs only the time that was left", () => {
    const id = showToast({ text: "Saved" });
    vi.advanceTimersByTime(TOAST_MS - 1000);
    holdToast(id);
    vi.advanceTimersByTime(TOAST_MS * 3);
    expect(getToasts()).toHaveLength(1);
    releaseToast(id);
    vi.advanceTimersByTime(999);
    expect(getToasts()).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(getToasts()).toHaveLength(0);
  });

  it("drops the oldest when the stack is full", () => {
    const ids = Array.from({ length: TOAST_LIMIT + 1 }, (_, i) => showToast({ text: `n${i}` }));
    expect(getToasts().map((toast) => toast.id)).toEqual(ids.slice(1));
  });

  it("tells the visitor when an undo fails instead of staying silent", async () => {
    const id = showUndoToast("Moved to trash", () => Promise.reject(new Error("offline")));
    getToasts().find((toast) => toast.id === id)?.action?.run();
    await vi.advanceTimersByTimeAsync(0);
    expect(getToasts().some((toast) => toast.tone === "error" && toast.text === "Couldn't undo that")).toBe(true);
  });
});
