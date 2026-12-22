import { describe, expect, it } from "vitest";
import { codeParts } from "./inlineCode";

describe("codeParts", () => {
  it("turns what stands between backticks into code and keeps the rest in order", () => {
    expect(codeParts("Why `Pin<&mut T>` exists, not `Box`")).toEqual([
      { text: "Why ", code: false },
      { text: "Pin<&mut T>", code: true },
      { text: " exists, not ", code: false },
      { text: "Box", code: true },
    ]);
  });

  it("keeps a backtick without a partner as it was typed", () => {
    expect(codeParts("the ` key")).toEqual([{ text: "the ` key", code: false }]);
  });
});
