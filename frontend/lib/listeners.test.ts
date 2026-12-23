import { describe, expect, it, vi } from "vitest";
import { createListeners } from "./listeners";

describe("createListeners", () => {
  it("starts with the first listener and stops with the last, once each", () => {
    const start = vi.fn();
    const stop = vi.fn();
    const listeners = createListeners({ start, stop });
    const leave = [listeners.subscribe(() => {}), listeners.subscribe(() => {})];
    leave[0]();
    leave[0]();
    expect(stop).not.toHaveBeenCalled();
    leave[1]();
    expect(start).toHaveBeenCalledTimes(1);
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it("tells everyone even when one leaves during the round", () => {
    const told: string[] = [];
    const listeners = createListeners<[string]>();
    const leave = listeners.subscribe((word) => {
      told.push(`first ${word}`);
      leave();
    });
    listeners.subscribe((word) => told.push(`second ${word}`));
    listeners.tell("hello");
    expect(told).toEqual(["first hello", "second hello"]);
  });
});
