// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { AnswerState } from "../../lib/companion/answer";
import AnswerSlot from "./AnswerSlot";

function draw(answer: AnswerState) {
  return renderToStaticMarkup(
    <AnswerSlot id="a" about="Ask this post" question="Why?" answer={answer} links="site" tone="acc" follow={vi.fn()} stop={vi.fn()} clear={vi.fn()} />,
  );
}

const LONG = "First paragraph of the answer.\n\n```rust\nlet x = 1;\n```\n\nSecond paragraph.";

describe("AnswerSlot", () => {
  it("draws nothing before a question is asked", () => {
    expect(draw({ phase: "idle" })).toBe("");
  });

  it("offers Open on a long answer and shows its code as a chip, never as markup", () => {
    const html = draw({ phase: "done", label: "Answer", text: LONG });
    expect(html).toContain("ans-open");
    expect(html).toContain("rust · 1 line");
    expect(html).not.toContain("```");
  });

  it("offers Open from the first token while the answer streams", () => {
    const html = draw({ phase: "streaming", label: "Answer", text: "On x86-64 only the low 48 bits" });
    expect(html).toContain("ans-open");
    expect(html).toContain("stop");
  });

  it("keeps a short answer whole with a follow-up link and no Open", () => {
    const html = draw({ phase: "done", label: "Answer", text: "Yes, the tag makes a reused pointer look different." });
    expect(html).not.toContain("ans-open");
    expect(html).toContain("Ask a follow-up");
  });

  it("says why there is no answer when the companion is paused", () => {
    const html = draw({ phase: "failed", reason: "paused", message: "", partial: "" });
    expect(html).toContain("budget is used up");
    expect(html).not.toContain("ans-open");
  });
});
