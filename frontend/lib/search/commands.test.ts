import { describe, expect, it } from "vitest";
import { paletteCommands } from "./commands";

const ids = (over: { signedIn?: boolean; pathname?: string }) =>
  paletteCommands({ signedIn: false, pathname: "/", topics: ["rust"], run: () => {}, navigate: () => {}, ...over }).map((c) => c.id);

describe("paletteCommands", () => {
  it("offers reader commands only on a page that is read", () => {
    expect(ids({ pathname: "/writing/queue" })).toContain("contents");
    expect(ids({ pathname: "/graph" })).not.toContain("contents");
  });

  it("keeps author commands from signed-out readers", () => {
    const readers = ids({ pathname: "/writing/queue" });
    expect(readers).not.toContain("new-post");
    expect(readers).not.toContain("edit");
    expect(readers).toContain("sign-in");
  });

  it("offers publishing only while an editor is open", () => {
    expect(ids({ signedIn: true, pathname: "/writing/queue" })).not.toContain("editor-publish");
    expect(ids({ signedIn: true, pathname: "/admin/edit/queue" })).toContain("editor-publish");
  });

  it("offers editing the page being read to the signed-in author", () => {
    expect(ids({ signedIn: true, pathname: "/writing/queue" })).toContain("edit");
  });

  it("offers every settings section, the header's six before anything is typed", () => {
    const settings = paletteCommands({ signedIn: true, pathname: "/", topics: [], run: () => {}, navigate: () => {} }).filter((c) => c.section === "settings");
    expect(settings.map((c) => c.id)).toContain("settings-security");
    expect(settings.filter((c) => !c.typedOnly).map((c) => c.id)).toEqual(["settings-site", "settings-appearance", "settings-navigation", "settings-topics", "settings-ai", "settings-newsletter"]);
  });

  it("keeps the assistant's pages and tray from an owner who has not switched it on", () => {
    expect(ids({ signedIn: true })).not.toContain("assistant-jobs");
    const agent = { actions: [], open: () => {} };
    const on = paletteCommands({ signedIn: true, pathname: "/", topics: [], run: () => {}, navigate: () => {}, agent }).map((c) => c.id);
    expect(on).toEqual(expect.arrayContaining(["assistant-open", "assistant-jobs", "go-/admin/assistant/inbox"]));
  });

  it("offers the Library tabs to the owner only", () => {
    expect(ids({ signedIn: true })).toContain("library-posts");
    expect(ids({})).not.toContain("library-posts");
  });
});
