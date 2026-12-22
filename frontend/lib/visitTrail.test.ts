import { describe, expect, it } from "vitest";
import { EMPTY_TRAIL, visited, type VisitTrail } from "./visitTrail";

const walk = (...steps: [path: string, traversed?: boolean][]): VisitTrail => steps.reduce((trail, [path, traversed]) => visited(trail, path, traversed ?? false), EMPTY_TRAIL);

describe("visit trail", () => {
  it("has nothing behind the page the tab was loaded on, and something behind the next one", () => {
    expect(walk(["/writing/a"]).at).toBe(0);
    expect(walk(["/"], ["/writing/a"]).at).toBe(1);
  });

  it("goes back down on Back, so the first page is not left for the site before it", () => {
    expect(walk(["/"], ["/writing/a"], ["/", true]).at).toBe(0);
  });

  it("goes back up on Forward", () => {
    expect(walk(["/"], ["/writing/a"], ["/", true], ["/writing/a", true]).at).toBe(1);
  });

  it("drops what was ahead when the reader opens something else after Back", () => {
    expect(walk(["/"], ["/writing/a"], ["/", true], ["/writing/b"]).pages).toEqual(["/", "/writing/b"]);
  });

  it("counts a page opened again from a link as a new step, not as Back", () => {
    expect(walk(["/"], ["/writing/a"], ["/"]).at).toBe(2);
  });

  it("ignores the same page reported twice", () => {
    expect(walk(["/"], ["/"]).at).toBe(0);
  });

  it("knows nothing is behind a page reached by going back past where the tab was loaded", () => {
    expect(walk(["/writing/a"], ["/writing/b"], ["/elsewhere", true]).at).toBe(0);
  });
});
