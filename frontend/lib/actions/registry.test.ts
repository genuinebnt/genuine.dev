import { describe, expect, it, vi } from "vitest";
import { uiContract } from "./contract";
import { isAdminPath } from "./app";
import { ACTIONS, runAgentAction } from "./registry";
import { registerSurface } from "./surfaces";
import { AGENT_TIERS } from "./types";

const ids = (tier: string) => ACTIONS.filter((entry) => entry.action.tier === tier).map((entry) => entry.action.id);

function page(over: Partial<{ pathname: string; selection: string; content: string }> = {}) {
  const navigate = vi.fn();
  const release = registerSurface("page", () => ({ navigate, read: () => ({ pathname: "/admin/edit/queues", title: "Queues", selection: "", content: "", ...over }) }));
  return { navigate, release };
}

describe("what every action has", () => {
  it("has a tier, an input schema, an enabled rule and an id of its own", () => {
    for (const { action } of ACTIONS) {
      expect(["T0", "T1", "T2", "T3"], action.id).toContain(action.tier);
      expect(action.input, action.id).toMatchObject({ type: "object", additionalProperties: false });
      expect(typeof action.enabled, action.id).toBe("function");
    }
    expect(new Set(ACTIONS.map((entry) => entry.action.id)).size).toBe(ACTIONS.length);
  });
});

describe("what the assistant may run", () => {
  it("has a tool for looking and for this browser's preferences only", () => {
    for (const { action } of ACTIONS) if (action.agent) expect(AGENT_TIERS, action.id).toContain(action.tier);
  });

  it("offers these tools and no other", () => {
    expect(uiContract().tools.map((tool) => `${tool.tier} ${tool.name}`).sort()).toEqual([
      "T0 ui.close_panels",
      "T0 ui.find",
      "T0 ui.go_to_heading",
      "T0 ui.open_page",
      "T0 ui.open_panel",
      "T0 ui.set_preview",
      "T0 ui.set_view",
      "T0 ui.snapshot",
      "T2 ui.move_view",
      "T2 ui.set_grammar",
      "T2 ui.set_typewriter",
    ]);
  });

  it("publishes, unpublishes and saves only by the owner's press", () => {
    expect(ids("T3").sort()).toEqual(["editor.publish", "editor.save", "editor.unpublish"]);
  });

  it("refuses every publish-class and draft-edit action, whatever is asked", () => {
    for (const id of [...ids("T3"), ...ids("T1")]) expect(runAgentAction(id, {}), id).toEqual({ ok: false, message: "That action is not one the assistant may run." });
  });

  it("refuses arguments the tool does not take", () => {
    expect(runAgentAction("editor.setView", { view: "diff" })).toEqual({ ok: false, message: "`view` is not one of visual, markdown." });
    expect(runAgentAction("editor.setTypewriter", {})).toEqual({ ok: false, message: "`on` is required." });
    expect(runAgentAction("ui.open_page", { path: 7 })).toEqual({ ok: false, message: "`path` is not a string." });
  });

  it("says when no document is open in the editor", () => {
    expect(runAgentAction("editor.openPanel", { panel: "outline" })).toEqual({ ok: false, message: "Open a document in the editor first." });
  });

  it("says so when the action is not one it has", () => {
    expect(runAgentAction("ui.nothing", {})).toEqual({ ok: false, message: "This browser has no action called ui.nothing." });
  });
});

describe("the addresses the assistant may open", () => {
  it("allows admin pages and refuses anything that leaves the admin", () => {
    expect(isAdminPath("/admin")).toBe(true);
    expect(isAdminPath("/admin/settings/workflows")).toBe(true);
    expect(isAdminPath("/admin/library?tab=drafts")).toBe(true);
    for (const bad of ["/", "/blog", "https://evil.example/admin", "//evil.example", "/admin/../login", "/administrator", "/admin\\x", 7, null]) {
      expect(isAdminPath(bad)).toBe(false);
    }
  });

  it("does not move for a page outside the admin", () => {
    const { navigate, release } = page();
    expect(runAgentAction("ui.open_page", { path: "https://evil.example" }).ok).toBe(false);
    expect(navigate).not.toHaveBeenCalled();
    release();
  });
});

describe("looking at the open page", () => {
  it("describes it and cuts a long selection and a long page", () => {
    const { release } = page({ selection: `  ${"a".repeat(2500)}  `, content: "w".repeat(25000) });
    const result = runAgentAction("ui.snapshot", {});
    const content = result.ok ? (result.content as { kind: string; selection: string; selection_cut: boolean; content: string; content_cut: boolean }) : null;
    expect(content).toMatchObject({ kind: "editor", selection_cut: true, content_cut: true });
    expect(content?.selection).toHaveLength(2000);
    expect(content?.content).toHaveLength(20000);
    release();
  });
});
