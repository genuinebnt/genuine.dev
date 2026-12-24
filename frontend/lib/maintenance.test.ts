import { expect, it } from "vitest";
import { asItIsNow } from "./maintenance";

const closed = { closed: true, message: "Moving servers", opens_at: "2026-12-24T14:30:00Z" };

it("shows a site that opened by itself as open, and keeps its words for the next time", () => {
  const opens = Date.parse(closed.opens_at);
  expect(asItIsNow(closed, opens - 1)).toEqual(closed);
  expect(asItIsNow(closed, opens)).toEqual({ closed: false, message: "Moving servers", opens_at: null });
});

it("leaves a site closed until the owner opens it", () => {
  expect(asItIsNow({ ...closed, opens_at: null }, Date.now() + 1e12).closed).toBe(true);
});
