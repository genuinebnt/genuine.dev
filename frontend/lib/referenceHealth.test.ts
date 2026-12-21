import { describe, expect, it } from "vitest";
import { addressesToCheck, healthItems, mergeRows, shortAddress, type HealthAnswer } from "./referenceHealth";
import type { ReferenceDraft } from "./references";

const row = (key: string, patch: Partial<ReferenceDraft>): ReferenceDraft => ({ key, kind: "article", title: "", url: "", author: "", note: "", cite: null, ...patch });
const answer = (url: string, patch: Partial<HealthAnswer> = {}): HealthAnswer => ({ url, state: "fine", status: 200, archive: null, ...patch });
const noParagraph = () => null;

describe("healthItems", () => {
  it("offers the Wayback copy of a dead address, with the year it was taken", () => {
    const rows = [row("a", { url: "https://aturon.github.io/blog/posts/crossbeam", title: "Crossbeam" })];
    const archive = { url: "https://web.archive.org/web/20230514093011/https://aturon.github.io/blog/posts/crossbeam", taken: "2023-05-14T09:30:11Z" };
    const [item] = healthItems(rows, [answer(rows[0].url, { state: "broken", status: 404, archive })], noParagraph);
    expect(item).toMatchObject({ kind: "dead", rowKey: "a", status: 404, archive: { year: 2023 } });
  });

  it("says there is no copy when the Wayback Machine has none, and names the paragraph a tied reference supports", () => {
    const rows = [row("a", { url: "https://example.com/old-post" })];
    const [item] = healthItems(rows, [answer(rows[0].url, { state: "broken", status: 410 })], () => 3);
    expect(item).toMatchObject({ kind: "dead", archive: null, paragraph: 3 });
  });

  it("does not call a slow or unreachable site dead", () => {
    const rows = [row("a", { url: "https://slow.example/x" })];
    expect(healthItems(rows, [answer(rows[0].url, { state: "timeout", status: null })], noParagraph)).toEqual([]);
  });

  it("finds one source listed under two spellings of its address and numbers the rows", () => {
    const rows = [
      row("a", { kind: "paper", url: "https://arxiv.org/abs/1706.03762v5", title: "Attention" }),
      row("b", { kind: "article", url: "https://www.arxiv.org/pdf/1706.03762" }),
      row("c", { kind: "paper", url: "https://arxiv.org/abs/2001.00001" }),
    ];
    const items = healthItems(rows, [], noParagraph).filter((item) => item.kind === "duplicate");
    expect(items).toEqual([{ kind: "duplicate", id: expect.any(String), rowKeys: ["a", "b"], numbers: [1, 2], title: "Attention" }]);
  });

  it("corrects a kind only when the address itself settles it", () => {
    const rows = [
      row("paper", { kind: "blog", url: "https://arxiv.org/abs/1706.03762" }),
      row("video", { kind: "article", url: "https://youtu.be/dQw4w9WgXcQ" }),
      row("plain", { kind: "paper", url: "https://aturon.github.io/blog/post" }),
      row("page", { kind: "blog", url: "https://doc.rust-lang.org/nomicon/" }),
    ];
    const kinds = healthItems(rows, [], noParagraph).flatMap((item) => (item.kind === "kind" ? [`${item.rowKey}:${item.looksLike}`] : []));
    expect(kinds).toEqual(["paper:paper", "video:video"]);
  });

  it("ignores rows without a web address", () => {
    expect(healthItems([row("a", { url: "not an address" }), row("b", { url: "" })], [], noParagraph)).toEqual([]);
  });
});

describe("mergeRows", () => {
  it("keeps the first row, fills what it lacks from the others and keeps a tie", () => {
    const cite = { quote: "a recycled address no longer looks identical" };
    const rows = [
      row("a", { url: "https://arxiv.org/abs/1", title: "Hazard pointers" }),
      row("b", { url: "https://arxiv.org/pdf/1", author: "Michael", note: "the standard reclamation scheme", cite }),
      row("c", { url: "https://example.com/other" }),
    ];
    const merged = mergeRows(rows, ["a", "b"]);
    expect(merged.map((candidate) => candidate.key)).toEqual(["a", "c"]);
    expect(merged[0]).toMatchObject({ title: "Hazard pointers", author: "Michael", note: "the standard reclamation scheme", cite });
  });

  it("changes nothing when the keys match no row", () => {
    const rows = [row("a", {})];
    expect(mergeRows(rows, ["zzz"])).toBe(rows);
  });
});

describe("addressesToCheck and shortAddress", () => {
  it("lists each web address once, trimmed, and skips anything else", () => {
    const rows = [row("a", { url: " https://a.dev/x " }), row("b", { url: "https://a.dev/x" }), row("c", { url: "mailto:me@a.dev" }), row("d", { url: "" })];
    expect(addressesToCheck(rows)).toEqual(["https://a.dev/x"]);
  });

  it("names an address by its host and the start of its path", () => {
    expect(shortAddress("https://www.example.com/")).toBe("example.com");
    expect(shortAddress("https://aturon.github.io/blog/posts/crossbeam")).toBe("aturon.github.io/blog/posts/…");
  });
});
