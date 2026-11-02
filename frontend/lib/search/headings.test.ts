import { describe, expect, it, vi } from "vitest";
import { headingCommands } from "./headings";

describe("headingCommands", () => {
  it("makes one command per heading that jumps to that heading's anchor", () => {
    const jump = vi.fn();
    const commands = headingCommands(
      [
        { id: "intro", text: "Intro", level: 2 },
        { id: "why", text: "Why", level: 3 },
      ],
      jump,
    );
    commands[1].run();
    expect(commands.map((c) => c.sub)).toEqual(["section", "subsection"]);
    expect(jump).toHaveBeenCalledWith("why");
  });
});
