import { describe, expect, it } from "vitest";
import { createTitleKeeper } from "./tabTitle";

function fakeDocument(title: string) {
  const doc = { title };
  const keeper = createTitleKeeper(() => doc.title, (next) => (doc.title = next));
  return { doc, keeper };
}

describe("createTitleKeeper", () => {
  it("prefixes the page title and restores it exactly when the state ends", () => {
    const { doc, keeper } = fakeDocument("Genuine's blog");
    keeper.setPrefix("Writing 1 of 2", "assistant");
    expect(doc.title).toBe("Writing 1 of 2 — Genuine's blog");
    keeper.setPrefix("Writing 2 of 2", "assistant");
    expect(doc.title).toBe("Writing 2 of 2 — Genuine's blog");
    keeper.setPrefix(null, "assistant");
    expect(doc.title).toBe("Genuine's blog");
  });

  it("keeps the prefix when a route change sets a new page title", () => {
    const { doc, keeper } = fakeDocument("Home");
    keeper.setPrefix("Recording", "assistant");
    doc.title = "Graph · Genuine's blog";
    keeper.pageTitleMayHaveChanged();
    expect(doc.title).toBe("Recording — Graph · Genuine's blog");
    keeper.setPrefix(null, "assistant");
    expect(doc.title).toBe("Graph · Genuine's blog");
  });

  it("restores the title a page set between two updates even if the prefix never changed it back", () => {
    const { doc, keeper } = fakeDocument("A");
    keeper.setPrefix("Working", "assistant");
    doc.title = "B";
    keeper.setPrefix(null, "assistant");
    expect(doc.title).toBe("B");
  });

  it("lets two owners show state at once and clears each without touching the other", () => {
    const { doc, keeper } = fakeDocument("Home");
    keeper.setPrefix("Recording", "recorder");
    keeper.setPrefix("Working", "assistant");
    expect(doc.title).toBe("Recording — Working — Home");
    keeper.setPrefix(null, "recorder");
    expect(doc.title).toBe("Working — Home");
    keeper.setPrefix(null, "assistant");
    expect(doc.title).toBe("Home");
  });
});
