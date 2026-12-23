import { describe, expect, it } from "vitest";
import { measure, tripTime, type Request, type Visit } from "./visit";

const request = (start: number, answered: number, end: number, more: Partial<Request> = {}): Request => ({ kind: "asked", start, sent: start, answered, end, took: null, ...more });
const visit = (end: number, requests: Request[], more: Partial<Visit> = {}): Visit => ({ end, requests, connecting: null, scripts: [], ...more });
const total = (parts: Record<string, number>) => Object.values(parts).reduce((sum, part) => sum + part, 0);

describe("where the time of a visit went", () => {
  it("adds up to the whole wait, with the server and the database apart from the way", () => {
    const { parts } = measure(visit(300, [request(0, 200, 220, { took: { server: 60, database: 20 } })], { scripts: [{ start: 230, end: 260 }] }));
    expect(parts).toEqual({ connecting: 0, network: 160, server: 40, database: 20, code: 30, drawing: 50 });
    expect(total(parts)).toBe(300);
  });

  it("counts requests side by side as one trip and those in a row as several", () => {
    expect(measure(visit(200, [request(0, 150, 160), request(1, 140, 150), request(2, 100, 110)])).trips).toBe(1);
    expect(measure(visit(500, [request(0, 150, 160), request(165, 300, 310), request(320, 450, 460)])).trips).toBe(3);
  });

  it("does not count an answer out of the browser's memory as a trip", () => {
    expect(measure(visit(50, [request(10, 11, 12)]))).toMatchObject({ trips: 0, parts: { network: 0 } });
  });

  it("lets a page still arriving name its files without waiting for its own end", () => {
    const page = request(0, 100, 400, { kind: "page", took: { server: 10, database: 0 } });
    const { parts, trips } = measure(visit(260, [page, request(110, 230, 250, { kind: "files" })]));
    expect(trips).toBe(2);
    expect(total(parts)).toBe(260);
    expect(parts.server).toBe(10);
  });

  it("never lets a server that says it took longer than the wait make a part negative", () => {
    const { parts } = measure(visit(100, [request(0, 40, 80, { took: { server: 500, database: 700 } })]));
    expect(Math.min(...Object.values(parts))).toBeGreaterThanOrEqual(0);
    expect(total(parts)).toBe(100);
  });
});

it("takes the shortest wait without the server's work as one trip", () => {
  const took = { server: 40, database: 0 };
  expect(tripTime([request(0, 190, 200, { took }), request(0, 260, 270, { took }), request(0, 20, 30)])).toBe(150);
  expect(tripTime([request(0, 20, 30)])).toBeNull();
});
