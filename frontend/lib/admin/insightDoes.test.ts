import { describe, expect, it } from "vitest";
import { insightDoes } from "./insightDoes";

const card = (detector: string, href: string) => ({ detector, action: { label: "Hold it", href } }) as Parameters<typeof insightDoes>[0];

describe("what a card's button does", () => {
  it("acts in place only for a card that points at the jobs' switches", () => {
    expect(insightDoes(card("ai_day_runs_out", "/admin/analytics/ai#jobs"))).not.toBeNull();
    expect(insightDoes(card("ai_day_runs_out", "/admin/analytics/ai"))).toBeNull();
    expect(insightDoes(card("dead_link", "/admin/analytics/ai#jobs"))).toBeNull();
    expect(insightDoes({ detector: "ai_idle_job", action: null } as Parameters<typeof insightDoes>[0])).toBeNull();
  });
});
