import { describe, expect, it } from "vitest";
import { exportFileName, plainLine, separatorLabel, splitHit, startsNewStretch, transcriptMarkdown } from "./chatText";

const at = (iso: string) => new Date(iso).getTime();

describe("startsNewStretch", () => {
  it("opens a stretch for the first turn", () => {
    expect(startsNewStretch(undefined, at("2026-12-21T10:00:00"))).toBe(true);
  });

  it("keeps quick follow-ups in the same stretch", () => {
    expect(startsNewStretch(at("2026-12-21T10:00:00"), at("2026-12-21T10:20:00"))).toBe(false);
  });

  it("opens a new stretch after two quiet hours or when the day changes", () => {
    expect(startsNewStretch(at("2026-12-21T10:00:00"), at("2026-12-21T12:30:00"))).toBe(true);
    expect(startsNewStretch(at("2026-12-21T23:50:00"), at("2026-12-22T00:10:00"))).toBe(true);
  });
});

describe("separatorLabel", () => {
  const now = new Date("2026-12-21T15:00:00");

  it("says Today and Yesterday instead of a date", () => {
    expect(separatorLabel(at("2026-12-21T10:41:00"), now)).toMatch(/^Today · /);
    expect(separatorLabel(at("2026-12-20T18:02:00"), now)).toMatch(/^Yesterday · /);
  });
});

describe("transcriptMarkdown", () => {
  it("quotes the questions, keeps the answers as written and skips empty answers", () => {
    const markdown = transcriptMarkdown("Plan the series", [
      { role: "me", text: "Plan three parts\nkeep my voice" },
      { role: "bot", text: "Here is a plan." },
      { role: "bot", text: "   " },
    ]);
    expect(markdown).toBe("# Plan the series\n\n> Plan three parts\n> keep my voice\n\nHere is a plan.\n");
  });

  it("puts what a question replied to inside its quote", () => {
    expect(transcriptMarkdown("Plan", [{ role: "me", text: "With an example?", quote: "A queue\nis a line." }])).toBe("# Plan\n\n> > A queue\n> > is a line.\n>\n> With an example?\n");
  });
});

describe("exportFileName", () => {
  it("turns a title into a plain file name and never returns an empty one", () => {
    expect(exportFileName("Plan the queue series!")).toBe("plan-the-queue-series.md");
    expect(exportFileName("???")).toBe("conversation.md");
  });
});

describe("plainLine", () => {
  it("reads an answer's Markdown as one plain line", () => {
    const answer = "## Plan\n\n- **Monday** send the [digest](https://x.dev/d)\n- `cron` runs\n\n```ts\nconst a = 1;\n```";
    expect(plainLine(answer)).toBe("Plan Monday send the digest cron runs code");
  });

  it("cuts a long answer at the limit and says so", () => {
    const line = plainLine("word ".repeat(100), 20);
    expect(line.length).toBeLessThanOrEqual(20);
    expect(line.endsWith("…")).toBe(true);
  });
});

describe("splitHit", () => {
  it("marks every match whatever its case and keeps the text between", () => {
    expect(splitHit("Monday or monday", "MONDAY")).toEqual([
      { text: "Monday", hit: true },
      { text: " or ", hit: false },
      { text: "monday", hit: true },
    ]);
  });

  it("returns the text whole when nothing was searched", () => {
    expect(splitHit("Monday", " ")).toEqual([{ text: "Monday", hit: false }]);
  });
});
