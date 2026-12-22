import { beforeEach, describe, expect, it, vi } from "vitest";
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

describe("telling Back from a new visit", () => {
  let site: typeof import("./visitTrail");
  beforeEach(async () => {
    vi.resetModules();
    site = await import("./visitTrail");
    site.recordVisit("/writing/a");
  });

  const follow = (url: string) => {
    site.noteTransition(url, "push");
    return site.recordVisit(url);
  };
  const goBackTo = (url: string) => {
    site.noteTransition(`https://site.dev${url}`, "traverse");
    return site.recordVisit(url);
  };

  it("does not count the browser's Back as a visit, so nothing is behind the page the tab was loaded on", () => {
    expect(follow("/wiki")).toBe(false);
    expect(site.hasPageBehind()).toBe(true);
    expect(goBackTo("/writing/a")).toBe(true);
    expect(site.hasPageBehind()).toBe(false);
  });

  it("forgets a Back that a followed link overtook", () => {
    site.noteTransition("https://site.dev/wiki", "traverse");
    expect(follow("/wiki")).toBe(false);
  });

  it("answers for one route change only", () => {
    follow("/wiki");
    goBackTo("/writing/a");
    expect(site.recordVisit("/writing/a")).toBe(false);
  });

  it("knows the page by its query too, and not by its section", () => {
    follow("/writing?page=2");
    follow("/wiki");
    expect(goBackTo("/writing?page=2#list")).toBe(true);
    follow("/wiki");
    site.noteTransition("https://site.dev/writing?page=2", "traverse");
    expect(site.recordVisit("/writing")).toBe(false);
  });
});
