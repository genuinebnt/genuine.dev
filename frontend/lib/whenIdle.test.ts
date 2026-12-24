// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { whenIdle } from "./whenIdle";

let answer: () => void = () => undefined;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("requestIdleCallback", (run: () => void) => ((answer = run), 1));
  vi.stubGlobal("cancelIdleCallback", () => (answer = () => undefined));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("runs at the limit when the browser never says it is idle", () => {
  const run = vi.fn();
  whenIdle(run, 1000);
  vi.advanceTimersByTime(1000);
  expect(run).toHaveBeenCalledOnce();
});

it("runs once when the browser is idle before the limit", () => {
  const run = vi.fn();
  whenIdle(run, 1000);
  answer();
  vi.advanceTimersByTime(5000);
  expect(run).toHaveBeenCalledOnce();
});

it("does not run once called off", () => {
  const run = vi.fn();
  whenIdle(run, 1000)();
  answer();
  vi.advanceTimersByTime(5000);
  expect(run).not.toHaveBeenCalled();
});
