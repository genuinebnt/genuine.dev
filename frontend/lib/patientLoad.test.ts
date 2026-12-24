import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { patientLoad } from "./patientLoad";

const missing = () => Object.assign(new Error("Failed to load chunk /_next/static/chunks/a.js"), { name: "ChunkLoadError" });

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it("asks again for a file that did not arrive", async () => {
  const load = vi.fn().mockRejectedValueOnce(missing()).mockResolvedValue("here");

  const loading = patientLoad(load);
  await vi.runAllTimersAsync();

  expect(await loading).toBe("here");
});

it("gives up after three times", async () => {
  const load = vi.fn().mockRejectedValue(missing());

  const loading = patientLoad(load).catch((error: Error) => error.name);
  await vi.runAllTimersAsync();

  expect(await loading).toBe("ChunkLoadError");
  expect(load).toHaveBeenCalledTimes(3);
});

it("does not repeat what failed for another reason", async () => {
  const load = vi.fn().mockRejectedValue(new Error("Parse error on line 2"));

  await expect(patientLoad(load)).rejects.toThrow("Parse error");
  expect(load).toHaveBeenCalledOnce();
});

it("counts a file that never answers as missing", async () => {
  const loading = patientLoad(() => new Promise(() => undefined)).catch((error: Error) => error.name);
  await vi.advanceTimersByTimeAsync(30_000);

  expect(await loading).toBe("ChunkLoadError");
});
