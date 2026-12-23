import { describe, expect, it } from "vitest";
import { allDone, setupSteps, type Setup } from "./setup";

const fresh: Setup = { availability: "no-key", cap_cents: 1000, spent_cents: 0, posts: 0, style_sheet_bytes: 0, proposed: 0, approved: 0, sample_draft: false, settings_without_card: false, routines_on: 0 };

describe("the first steps", () => {
  it("start with the key when there is none, and wait on posts for the voice", () => {
    const steps = setupSteps(fresh);
    expect(steps.map((step) => step.state)).toEqual(["todo", "blocked", "blocked", "blocked", "done"]);
    expect(steps[0].action?.href).toBe("/admin/settings/ai#set-ai-key");
    expect(steps[1].line).toContain("you have 0");
  });

  it("offer the voice reading once there are enough posts, and mark it done once a sheet exists", () => {
    expect(setupSteps({ ...fresh, availability: "ready", posts: 12 })[1].action?.label).toBe("Read my posts");
    expect(setupSteps({ ...fresh, availability: "ready", posts: 12, style_sheet_bytes: 80 })[1].state).toBe("done");
  });

  it("count proposed notes as work to do and approved ones as done", () => {
    expect(setupSteps({ ...fresh, posts: 5, proposed: 7 })[2].action?.label).toBe("Review 7");
    expect(setupSteps({ ...fresh, posts: 5, approved: 3 })[2].state).toBe("done");
  });

  it("offers the sample draft when it exists and says where to get it when it does not", () => {
    expect(setupSteps({ ...fresh, sample_draft: true })[3].action?.href).toBe("/admin/edit/try-the-assistant-here");
    expect(setupSteps(fresh)[3].state).toBe("blocked");
  });

  it("says what the defaults are, and what the owner moved", () => {
    expect(setupSteps(fresh)[4].line).toContain("Every change asks");
    const moved = setupSteps({ ...fresh, settings_without_card: true, routines_on: 2 })[4];
    expect(moved.line).toContain("without an Allow card");
    expect(moved.line).toContain("2 routines run");
    expect(moved.action?.href).toBe("/admin/settings/ai?tab=permissions");
  });

  it("marks the sample done once it was opened", () => {
    expect(setupSteps({ ...fresh, sample_draft: true }, true)[3].state).toBe("done");
  });

  it("are all done when nothing is left to do, and a blocked step does not hold the card open", () => {
    const ready: Setup = { ...fresh, availability: "ready", cap_cents: 1050, spent_cents: 25, posts: 9, style_sheet_bytes: 90, approved: 2 };
    expect(allDone(setupSteps(ready))).toBe(true);
    expect(setupSteps(ready)[0].line).toBe("On · cap $10.50, $0.25 spent this month.");
    expect(allDone(setupSteps({ ...ready, proposed: 1 }))).toBe(false);
    expect(allDone(setupSteps({ ...ready, sample_draft: true }))).toBe(false);
    expect(allDone(setupSteps({ ...ready, sample_draft: true }, true))).toBe(true);
  });
});
