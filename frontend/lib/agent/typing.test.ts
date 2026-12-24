import { describe, expect, it } from "vitest";
import { TYPING_REPORT_EVERY_MS, createTypingReporter } from "./typing";

function rig(active = true) {
  const state = { sent: 0, at: 0, active };
  const report = createTypingReporter({ send: () => void (state.sent += 1), active: () => state.active, now: () => state.at, every: TYPING_REPORT_EVERY_MS });
  return { state, report };
}

describe("the typing reporter", () => {
  it("sends the first keystroke at once and then at most once per interval", () => {
    const { state, report } = rig();
    report();
    state.at = 500;
    report();
    state.at = TYPING_REPORT_EVERY_MS - 1;
    report();
    expect(state.sent).toBe(1);
    state.at = TYPING_REPORT_EVERY_MS;
    report();
    expect(state.sent).toBe(2);
  });

  it("stays silent while the assistant has nothing running", () => {
    const { state, report } = rig(false);
    report();
    expect(state.sent).toBe(0);
    state.active = true;
    report();
    expect(state.sent).toBe(1);
  });
});
