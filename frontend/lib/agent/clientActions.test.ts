import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../admin/packs", () => ({
  adminPacks: vi.fn(async () => ({
    packs: [{ name: "ui", tools: [{ name: "ui.open_page", client_action: "ui.open_page" }, { name: "site.search", client_action: null }] }],
  })),
}));

import { registerSurface } from "../actions/surfaces";
import { answerCall, forgetClientTools } from "./clientActions";

const navigate = vi.fn();
registerSurface("page", () => ({ navigate, read: () => ({ pathname: "/admin", title: "", selection: "", text: "", outside: false }) }));

beforeEach(() => {
  forgetClientTools();
  navigate.mockClear();
});

describe("answering a call from the assistant", () => {
  const call = (tool: string, args: unknown) => ({ id: "c1", tool, args });

  it("finds the action a tool names in the packs and runs it", async () => {
    expect(await answerCall(call("ui.open_page", { path: "/admin/analytics" }))).toEqual({ ok: true, content: { opened: "/admin/analytics" }, outside: false });
    expect(navigate).toHaveBeenCalledWith("/admin/analytics");
  });

  it("refuses a tool the packs do not map to a client action", async () => {
    expect(await answerCall(call("site.search", {}))).toEqual({ ok: false, message: "This browser has no such tool." });
  });
});
