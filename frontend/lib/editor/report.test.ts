import { describe, expect, it } from "vitest";
import { whereOf, type Check } from "./checks";
import { reportCounts, reportOrder } from "./report";

const check = (id: string, severity: Check["severity"]): Check => ({ id, severity, title: id, detail: "", action: null, ...whereOf(id) });

describe("the review report", () => {
  it("lists errors first and, within a severity, follows the document", () => {
    const ordered = reportOrder([check("wall-300", "note"), check("alt-120", "warning"), check("title", "error"), check("heading-40", "warning")]);
    expect(ordered.map((c) => c.id)).toEqual(["title", "heading-40", "alt-120", "wall-300"]);
  });

  it("counts each severity", () => {
    expect(reportCounts([check("title", "error"), check("tags", "note"), check("topic", "note")])).toEqual({ error: 1, warning: 0, note: 2 });
  });

  it("knows which part of the post a check is about and which block", () => {
    expect(whereOf("alt-120")).toEqual({ area: "media", pos: 120 });
    expect(whereOf("dead-8-https://a.dev/x")).toEqual({ area: "links", pos: 8 });
    expect(whereOf("link-hazard-pointers")).toEqual({ area: "links", pos: null });
    expect(whereOf("directive-84-Unclosed")).toEqual({ area: "directives", pos: null });
    expect(whereOf("summary")).toEqual({ area: "seo", pos: null });
    expect(whereOf("slug")).toEqual({ area: "basics", pos: null });
  });
});
