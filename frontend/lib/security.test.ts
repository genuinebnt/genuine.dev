import { describe, expect, it } from "vitest";
import { cspByDirective, describeEvent, waitLabel, type AuditEvent } from "./security";

const base: AuditEvent = { id: "1", at: "2026-11-02T10:00:00Z", actor: "0190-user", action: "", target: "", detail: { status: 200 } };

describe("describeEvent", () => {
    it("reads an admin change as its method and resource", () => {
        const row = describeEvent({ ...base, action: "DELETE /admin/docs/{slug}", target: "/api/admin/docs/old-draft" });
        expect(row).toEqual({ verb: "DELETE", path: "/docs/old-draft", who: "owner" });
    });

    it("keeps the labels of the host scripts and failed sign-ins", () => {
        expect(describeEvent({ ...base, actor: "ops", action: "POST /ops/backups", target: "/api/ops/backups" }).who).toBe("ops");
        expect(describeEvent({ ...base, actor: "unknown", action: "login_failed", target: "/api/auth/login" }).path).toBe("/auth/login");
    });
});

describe("waitLabel", () => {
    it("switches from seconds to minutes", () => {
        expect(waitLabel(42)).toBe("42 s");
        expect(waitLabel(660)).toBe("11 min");
    });
});

describe("cspByDirective", () => {
  it("puts the busiest rule first, and its most repeated address first", () => {
    const report = (directive: string, blocked_uri: string, count: number) => ({ directive, blocked_uri, document_path: "/", count, last_seen: "" });
    const groups = cspByDirective([report("img-src", "a", 1), report("script-src", "b", 2), report("script-src", "c", 9)]);
    expect(groups.map((group) => [group.directive, group.count, group.rows.map((row) => row.blocked_uri)])).toEqual([
      ["script-src", 11, ["c", "b"]],
      ["img-src", 1, ["a"]],
    ]);
  });
});
