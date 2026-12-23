import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PULL_MAX, PULL_READY, mayStartPull, phaseOfPull, pullDistance, scrolledBelowTop } from "./pullToRefresh";

describe("pullDistance", () => {
  it("follows the finger at half speed and stops at the longest pull", () => {
    expect(pullDistance(60)).toBe(30);
    expect(pullDistance(500)).toBe(PULL_MAX);
  });

  it("never goes up past the top", () => {
    expect(pullDistance(-40)).toBe(0);
  });
});

describe("phaseOfPull", () => {
  it("is ready only once the mark has been pulled far enough", () => {
    expect(phaseOfPull(PULL_READY - 1)).toBe("pulling");
    expect(phaseOfPull(PULL_READY)).toBe("ready");
  });
});

describe("mayStartPull", () => {
  const base = { touch: true, atTop: true, enabled: true, phase: "idle" as const };

  it("starts from a touch at the top of an idle list", () => {
    expect(mayStartPull(base)).toBe(true);
  });

  it("does not start with a mouse, below the top, while off, or while a refresh is running", () => {
    expect(mayStartPull({ ...base, touch: false })).toBe(false);
    expect(mayStartPull({ ...base, atTop: false })).toBe(false);
    expect(mayStartPull({ ...base, enabled: false })).toBe(false);
    expect(mayStartPull({ ...base, phase: "refreshing" })).toBe(false);
  });
});

describe("scrolledBelowTop", () => {
  const tree = (innerTop: number) => {
    const root = { parentElement: null, id: "root" } as unknown as Element;
    const inner = { parentElement: root, id: "inner", scrollTop: innerTop } as unknown as Element;
    const leaf = { parentElement: inner, id: "leaf" } as unknown as Element;
    return { root, inner, leaf };
  };
  const scrollsOnlyInner = (element: Element) => (element as unknown as { id: string }).id === "inner";

  it("is true when a scrolling list under the finger is scrolled down, so the finger scrolls it", () => {
    const { root, leaf } = tree(120);
    expect(scrolledBelowTop(leaf, root, (element) => (element as unknown as { scrollTop: number }).scrollTop, scrollsOnlyInner)).toBe(true);
  });

  it("is false when that list is at its top", () => {
    const { root, leaf } = tree(0);
    expect(scrolledBelowTop(leaf, root, (element) => (element as unknown as { scrollTop: number }).scrollTop, scrollsOnlyInner)).toBe(false);
  });
});

describe("where pull to refresh lives", () => {
  it("is on the Analytics pages, the Library list and the Inbox, and nowhere else (never the reader or Home)", () => {
    const users: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) walk(path);
        else if (/\.tsx$/.test(entry.name) && /<PullToRefresh\b/.test(readFileSync(path, "utf8"))) users.push(path);
      }
    };
    walk("app");
    walk("components");
    expect(users.sort()).toEqual(["components/admin/analytics/AnalyticsReaders.tsx", "components/admin/analytics/ai/AiUsage.tsx", "components/admin/analytics/speed/SpeedPage.tsx", "components/admin/assistant/Inbox.tsx", "components/admin/library/LibraryBoard.tsx"]);
  });
});
