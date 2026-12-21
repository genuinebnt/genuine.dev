import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../admin/packs", () => ({
  adminPacks: vi.fn(async () => ({
    packs: [{ name: "ui", tools: [{ name: "ui.open_page", client_action: "ui.open_page" }, { name: "site.search", client_action: null }] }],
  })),
}));

import { ACTIONS, HIGHEST_TIER, answerCall, forgetClientTools, isAdminPath, runClientAction, type ActionContext } from "./clientActions";

function context(over: Partial<ReturnType<ActionContext["read"]>> = {}) {
  const navigate = vi.fn();
  const ctx: ActionContext = { navigate, read: () => ({ pathname: "/admin/edit/queues", title: "Queues", selection: "", content: "", ...over }) };
  return { ctx, navigate };
}

beforeEach(() => forgetClientTools());

describe("the addresses the assistant may open", () => {
  it("allows admin pages and refuses anything that leaves the admin", () => {
    expect(isAdminPath("/admin")).toBe(true);
    expect(isAdminPath("/admin/settings/workflows")).toBe(true);
    expect(isAdminPath("/admin/library?tab=drafts")).toBe(true);
    for (const bad of ["/", "/blog", "https://evil.example/admin", "//evil.example", "/admin/../login", "/administrator", "/admin\\x", 7, null]) {
      expect(isAdminPath(bad)).toBe(false);
    }
  });
});

describe("running an action", () => {
  it("opens a page through the context and says where", () => {
    const { ctx, navigate } = context();
    expect(runClientAction("ui.open_page", { path: "/admin/library" }, ctx)).toEqual({ ok: true, content: { opened: "/admin/library" } });
    expect(navigate).toHaveBeenCalledWith("/admin/library");
  });

  it("refuses a page outside the admin without moving", () => {
    const { ctx, navigate } = context();
    const result = runClientAction("ui.open_page", { path: "https://evil.example" }, ctx);
    expect(result.ok).toBe(false);
    expect(navigate).not.toHaveBeenCalled();
  });

  it("describes the open page and cuts a long selection", () => {
    const { ctx } = context({ selection: `  ${"a".repeat(2500)}  ` });
    const result = runClientAction("ui.snapshot", {}, ctx);
    expect(result.ok && (result.content as { kind: string; selection: string; selection_cut: boolean })).toMatchObject({ kind: "editor", selection_cut: true });
    expect(result.ok && (result.content as { selection: string }).selection).toHaveLength(2000);
  });

  it("hands over the page's own text, cut when it is long", () => {
    const short = runClientAction("ui.snapshot", {}, context({ content: "A draft about queues." }).ctx);
    expect(short.ok && short.content).toMatchObject({ content: "A draft about queues.", content_cut: false });
    const long = runClientAction("ui.snapshot", {}, context({ content: "w".repeat(25000) }).ctx);
    expect(long.ok && (long.content as { content: string; content_cut: boolean })).toMatchObject({ content_cut: true });
    expect(long.ok && (long.content as { content: string }).content).toHaveLength(20000);
  });

  it("says so when the action is not one it has", () => {
    expect(runClientAction("ui.nothing", {}, context().ctx)).toEqual({ ok: false, message: "This browser has no action called ui.nothing." });
  });
});

describe("what the registry may hold", () => {
  it("has nothing above the highest tier and every action has an id of its own", () => {
    const rank = (tier: string) => Number(tier.slice(1));
    expect(ACTIONS.filter((action) => rank(action.tier) > rank(HIGHEST_TIER))).toEqual([]);
    expect(new Set(ACTIONS.map((action) => action.id)).size).toBe(ACTIONS.length);
  });
});

describe("answering a call from the assistant", () => {
  const call = (tool: string, args: unknown) => ({ id: "c1", tool, args });

  it("finds the action a tool names in the packs and runs it", async () => {
    const { ctx, navigate } = context();
    expect(await answerCall(call("ui.open_page", { path: "/admin/analytics" }), ctx)).toEqual({ ok: true, content: { opened: "/admin/analytics" } });
    expect(navigate).toHaveBeenCalledWith("/admin/analytics");
  });

  it("refuses a tool the packs do not map to a client action", async () => {
    expect(await answerCall(call("site.search", {}), context().ctx)).toEqual({ ok: false, message: "This browser has no such tool." });
  });
});
