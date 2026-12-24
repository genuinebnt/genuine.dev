import { describe, expect, it, vi } from "vitest";
import { uiContract } from "./contract";
import { allActions, runAgentAction } from "./registry";
import { registerSurface } from "./surfaces";
import { AGENT_TIERS } from "./types";

const ACTIONS = allActions();

const ids = (tier: string) => ACTIONS.filter((entry) => entry.action.tier === tier).map((entry) => entry.action.id);

function page(over: Partial<{ pathname: string; selection: string; text: string; outside: boolean }> = {}) {
  const navigate = vi.fn();
  const release = registerSurface("page", () => ({ navigate, read: () => ({ pathname: "/admin/edit/queues", title: "Queues", selection: "", text: "", outside: false, ...over }) }));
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
      "T0 ui.select_rows",
      "T0 ui.set_filter",
      "T0 ui.set_preview",
      "T0 ui.set_view",
      "T0 ui.snapshot",
      "T2 ui.fill_field",
      "T2 ui.move_view",
      "T2 ui.set_grammar",
      "T2 ui.set_typewriter",
    ]);
  });

  it("publishes, unpublishes, saves and deletes a conversation only by the owner's press", () => {
    expect(ids("T3").sort()).toEqual(["chat.remove", "editor.publish", "editor.save", "editor.unpublish"]);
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
  it("does not move to an admin address no page answers", () => {
    const { navigate, release } = page();
    expect(runAgentAction("ui.open_page", { path: "/admin/ideas" }).ok).toBe(false);
    expect(navigate).not.toHaveBeenCalled();
    release();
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
    const { release } = page({ selection: `  ${"a".repeat(2500)}  `, text: "w".repeat(25000), outside: true });
    const result = runAgentAction("ui.snapshot", {});
    const content = result.ok ? (result.content as { kind: string; selection: string; selection_cut: boolean; content: string; content_cut: boolean }) : null;
    expect(content).toMatchObject({ kind: "editor", selection_cut: true, content_cut: true });
    expect(result.ok && result.outside, "a page with other people's words marks the run").toBe(true);
    expect(content?.selection).toHaveLength(2000);
    expect(content?.content).toHaveLength(20000);
    release();
  });
});
