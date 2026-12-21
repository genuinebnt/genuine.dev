import { describe, expect, it } from "vitest";
import { boardRows, itemNote, loudRows, moveFinding, quietRows, suggestPrompt, withIgnore, type Finding, type HealthSettings } from "./siteHealth";

const settings: HealthSettings = { untouched_months: 12, ignored: [] };
const finding = (check: Finding["check"], items: Finding["items"], severity: Finding["severity"] = "warning", ignored: Finding["items"] = []): Finding => ({
  check,
  severity,
  items,
  ignored,
});
const post = (slug: string, extra: object = {}) => ({ slug, title: slug.toUpperCase(), ...extra });

describe("boardRows", () => {
  it("leaves out checks that found nothing and reads like the board", () => {
    const rows = boardRows(
      [
        finding("broken_links", [post("a", { count: 3 }), post("b", { count: 2 })], "error"),
        finding("missing_alt", [post("a", { count: 4 })]),
        finding("series_gap", [post("raft", { missing_parts: [3] })]),
        finding("untouched", []),
      ],
      settings,
    );
    expect(rows.map((row) => [row.title, row.meta, row.action])).toEqual([
      ["Broken links", "5 in 2 posts", "Fix"],
      ["Missing alt text", "4 images", "Suggest"],
      ["Series gap", "Part 3 missing", "Open"],
    ]);
  });

  it("names the threshold the owner chose", () => {
    const rows = boardRows([finding("untouched", [post("old", { months_untouched: 20 })])], { ...settings, untouched_months: 18 });
    expect(rows[0].title).toBe("Untouched for 18 months");
  });
});

describe("ignoring", () => {
  it("adds and removes one finding without touching the others and never twice", () => {
    const once = withIgnore(settings, "missing_alt", "a", true);
    const twice = withIgnore(once, "missing_alt", "a", true);
    const other = withIgnore(twice, "no_cover", "a", true);
    expect(twice.ignored).toEqual([{ check: "missing_alt", slug: "a" }]);
    expect(withIgnore(other, "missing_alt", "a", false).ignored).toEqual([{ check: "no_cover", slug: "a" }]);
  });

  it("moves a page between the list and the ignored list as the server would", () => {
    const board = [finding("no_cover", [post("a"), post("b")])];
    const ignored = moveFinding(board, "no_cover", "a", true);
    expect(ignored[0].items.map((item) => item.slug)).toEqual(["b"]);
    expect(ignored[0].ignored.map((item) => item.slug)).toEqual(["a"]);
    expect(moveFinding(ignored, "no_cover", "a", false)[0].items.map((item) => item.slug).sort()).toEqual(["a", "b"]);
  });
});

describe("severity", () => {
  it("keeps the info rows apart until asked for", () => {
    const rows = boardRows([finding("broken_links", [post("a", { count: 1 })], "error"), finding("no_backlinks", [post("a")], "info")], settings);
    expect(loudRows(rows).map((row) => row.check)).toEqual(["broken_links"]);
    expect(quietRows(rows).map((row) => row.check)).toEqual(["no_backlinks"]);
  });
});

describe("suggestPrompt", () => {
  it("names each page by slug under its check", () => {
    const rows = boardRows([finding("missing_alt", [post("a", { count: 2 }), post("b", { count: 1 })])], settings);
    expect(suggestPrompt(rows)).toContain("- Missing alt text: a (2 images), b (1 image)");
  });
});

describe("itemNote", () => {
  it("says how old a post is in months", () => {
    expect(itemNote("untouched", post("a", { months_untouched: 14 }))).toBe("14 months ago");
  });
});
