import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG, freshTimer } from "./focusTimer";
import { createTitleKeeper, timerTitlePrefix } from "./tabTitle";

function fakeDocument(title: string) {
  const doc = { title };
  const keeper = createTitleKeeper(() => doc.title, (next) => (doc.title = next));
  return { doc, keeper };
}

describe("timerTitlePrefix", () => {
  it("shows the remaining time and phase only while running", () => {
    const running = { ...freshTimer(DEFAULT_CONFIG), running: true, secs: 18 * 60 + 42 };
    expect(timerTitlePrefix(DEFAULT_CONFIG, running)).toBe("18:42 · Focus");
    expect(timerTitlePrefix(DEFAULT_CONFIG, { ...running, running: false })).toBeNull();
  });
});

describe("createTitleKeeper", () => {
  it("prefixes the page title and restores it exactly when the timer stops", () => {
    const { doc, keeper } = fakeDocument("Genuine's blog");
    keeper.setPrefix("18:42 · Focus");
    expect(doc.title).toBe("18:42 · Focus — Genuine's blog");
    keeper.setPrefix("18:41 · Focus");
    expect(doc.title).toBe("18:41 · Focus — Genuine's blog");
    keeper.setPrefix(null);
    expect(doc.title).toBe("Genuine's blog");
  });

  it("keeps the prefix when a route change sets a new page title", () => {
    const { doc, keeper } = fakeDocument("Home");
    keeper.setPrefix("10:00 · Focus");
    doc.title = "Graph · Genuine's blog";
    keeper.pageTitleMayHaveChanged();
    expect(doc.title).toBe("10:00 · Focus — Graph · Genuine's blog");
    keeper.setPrefix(null);
    expect(doc.title).toBe("Graph · Genuine's blog");
  });

  it("restores the title a page set between two ticks even if the prefix never changed it back", () => {
    const { doc, keeper } = fakeDocument("A");
    keeper.setPrefix("05:00 · Break");
    doc.title = "B";
    keeper.setPrefix(null);
    expect(doc.title).toBe("B");
  });

  it("lets two owners show state at once and clears each without touching the other", () => {
    const { doc, keeper } = fakeDocument("Home");
    keeper.setPrefix("10:00 · Focus", "timer");
    keeper.setPrefix("Working", "assistant");
    expect(doc.title).toBe("10:00 · Focus — Working — Home");
    keeper.setPrefix(null, "timer");
    expect(doc.title).toBe("Working — Home");
    keeper.setPrefix(null, "assistant");
    expect(doc.title).toBe("Home");
  });
});
