import { expect, it } from "vitest";
import { coveredWithin, readServerTiming, unionLength, wasKept } from "./timing";

it("reads the API's two numbers past what a proxy adds", () => {
  expect(readServerTiming('cfCacheStatus;desc="DYNAMIC", db;dur=4.5, total;dur=12, cfEdge;dur=3')).toEqual({ server: 12, database: 4.5 });
  expect(readServerTiming("cfEdge;dur=3")).toBeNull();
  expect(readServerTiming("total;dur=soon")).toBeNull();
  expect(readServerTiming(null)).toBeNull();
});

it("counts time covered twice once", () => {
  const spans = [{ start: 10, end: 30 }, { start: 0, end: 20 }, { start: 12, end: 18 }, { start: 50, end: 60 }];
  expect(unionLength(spans)).toBe(40);
  expect(coveredWithin({ start: 25, end: 55 }, spans)).toBe(10);
});

it("knows a page kept from someone before by its age, whatever the reader's clock is off by", () => {
  expect(wasKept(1_000_000, 1_000_000 + 3000)).toBe(false);
  expect(wasKept(1_000_000, 1_000_000 - 60_000)).toBe(false);
  expect(wasKept(1_000_000, 1_000_000 + 20 * 60_000)).toBe(true);
});
