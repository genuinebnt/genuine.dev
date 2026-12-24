import { describe, expect, it } from "vitest";
import { NO_FACTS } from "../admin/settingsFacts";
import { defaultNavigation } from "../navigation";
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
    const agent = { actions: [], ask: () => {}, open: () => {} };
    const on = paletteCommands({ signedIn: true, pathname: "/", topics: [], run: () => {}, navigate: () => {}, agent }).map((c) => c.id);
    expect(on).toEqual(expect.arrayContaining(["assistant-open", "assistant-jobs", "go-/admin/assistant/inbox"]));
  });

  it("sends the owner's own words to the page that has them", () => {
    const commands = paletteCommands({ signedIn: true, pathname: "/", topics: [], run: () => {}, navigate: () => {} });
    const pagesFor = (word: string) => commands.filter((c) => c.keywords?.includes(word)).map((c) => c.id);
    expect(pagesFor("errors")).toEqual(["go-/admin/analytics/server"]);
    expect(pagesFor("export")).toEqual(["settings-backup"]);
    expect(pagesFor("broken links")).toEqual(["go-/admin/health"]);
  });

  it("offers the Library tabs to the owner only", () => {
    expect(ids({ signedIn: true })).toContain("library-posts");
    expect(ids({})).not.toContain("library-posts");
  });

  it("follows the owner's navigation: renamed areas keep their name, switched-off areas are left out", () => {
    const navigation = { ...defaultNavigation(), areas: defaultNavigation().areas.map((a) => (a.area === "wiki" ? { ...a, enabled: false } : a.area === "series" ? { ...a, label: "Courses" } : a)) };
    const commands = paletteCommands({ signedIn: false, pathname: "/", topics: [], run: () => {}, navigate: () => {}, navigation });
    expect(commands.map((c) => c.id)).not.toContain("go-wiki");
    expect(commands.find((c) => c.id === "go-series")?.label).toBe("Go to Courses");
  });

  it("offers the focus timer only while the header shows it", () => {
    const withTimer = ids({});
    expect(withTimer).toContain("timer-toggle");
    const navigation = { ...defaultNavigation(), widgets: { ...defaultNavigation().widgets, pomodoro: false } };
    const without = paletteCommands({ signedIn: false, pathname: "/", topics: [], run: () => {}, navigate: () => {}, navigation }).map((c) => c.id);
    expect(without).not.toContain("timer-toggle");
  });

  it("offers the neighbours a post has in its series, and Save or Remove by whether it is saved", () => {
    const summary = { writing: [], series: [{ slug: "s", name: "Series", slugs: ["a", "b", "c"] }], wiki: [], published: [], new_this_week: 0, topics: 0 };
    const at = (slug: string, saved: string[]) => paletteCommands({ signedIn: false, pathname: `/writing/${slug}`, topics: [], run: () => {}, navigate: () => {}, summary, saved: new Set(saved) });
    expect(at("b", []).map((c) => c.id)).toEqual(expect.arrayContaining(["series-next", "series-previous"]));
    expect(at("a", []).map((c) => c.id)).not.toContain("series-previous");
    expect(at("b", ["b"]).find((c) => c.id === "toggle-saved")?.label).toBe("Remove from saved");
  });

  it("lists a section's current value under it and finds it by that value", () => {
    const settingsFacts = { ...NO_FACTS, meta: { comments: "off" } };
    const commands = paletteCommands({ signedIn: true, pathname: "/", topics: [], run: () => {}, navigate: () => {}, settingsFacts });
    const comments = commands.find((c) => c.id === "settings-comments");
    expect(comments?.sub).toBe("off");
    expect(comments?.keywords).toContain("off");
  });

  it("offers each series by name, waiting for a search", () => {
    const summary = { writing: [], series: [{ slug: "lock-free", name: "Lock-free", slugs: ["a"] }], wiki: [], published: [], new_this_week: 0, topics: 0 };
    const row = paletteCommands({ signedIn: false, pathname: "/", topics: [], run: () => {}, navigate: () => {}, summary }).find((c) => c.id === "series-lock-free");
    expect(row).toMatchObject({ label: "Go to series Lock-free", typedOnly: true });
  });
});
