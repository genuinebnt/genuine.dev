import { describe, expect, it } from "vitest";
import { applyPanelChoices, panelKind } from "./panels";

function applied(kind: string, stored: unknown, postRails?: string) {
  const dataset: Record<string, string | undefined> = postRails ? { postRails } : {};
  applyPanelChoices({ dataset } as unknown as HTMLElement, kind, typeof stored === "string" ? stored : JSON.stringify(stored));
  return { left: dataset.panelLeft, right: dataset.panelRight };
}

describe("panelKind", () => {
  it("gives every article one choice, apart from the article list", () => {
    expect(panelKind("/writing/lock-free-queues")).toBe("article");
    expect(panelKind("/writing")).toBe("writing");
  });

  it("keeps the admin's frames apart and groups the Library's screens", () => {
    expect(panelKind("/admin/settings/theme")).toBe("admin/settings");
    expect(panelKind("/admin/analytics/server")).toBe("admin/analytics");
    expect(panelKind("/admin/calendar")).toBe("admin/calendar");
    expect(["/admin", "/admin/series", "/admin/trash"].map(panelKind)).toEqual(["admin/library", "admin/library", "admin/library"]);
  });
});

describe("applyPanelChoices", () => {
  it("sets only what was chosen for this kind of page", () => {
    expect(applied("series", { series: { left: "off" }, graph: { right: "off" } })).toEqual({ left: "off", right: undefined });
  });

  it("follows the owner's article rails until the reader chooses", () => {
    expect(applied("article", {}, "contents-only")).toEqual({ left: undefined, right: "off" });
    expect(applied("article", { article: { right: "on" } }, "contents-only")).toEqual({ left: undefined, right: "on" });
    expect(applied("writing", {}, "none")).toEqual({ left: undefined, right: undefined });
  });

  it("reads a broken or foreign value as no choice", () => {
    expect(applied("series", "{not json")).toEqual({ left: undefined, right: undefined });
    expect(applied("series", { series: { left: "maybe" } })).toEqual({ left: undefined, right: undefined });
  });

  it("runs from its source alone, as the boot script carries it", () => {
    const root = { dataset: {} as Record<string, string> };
    new Function("root", "stored", `(${applyPanelChoices.toString()})(root,(${panelKind.toString()})("/graph"),stored);`)(root, '{"graph":{"left":"off"}}');
    expect(root.dataset).toEqual({ panelLeft: "off" });
  });
});
