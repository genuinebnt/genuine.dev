import { Schema } from "@tiptap/pm/model";
import { describe, expect, it } from "vitest";
import { citationTie, linkedAddressIn, planCite } from "./cite";

const schema = new Schema({
  nodes: { doc: { content: "block+" }, paragraph: { group: "block", content: "inline*" }, text: { group: "inline" } },
  marks: { link: { attrs: { href: {} } } },
});
const docOf = (...paragraphs: (string | [string, string])[]) =>
  schema.node(
    "doc",
    null,
    paragraphs.map((paragraph) =>
      schema.node("paragraph", null, typeof paragraph === "string" ? [schema.text(paragraph)] : [schema.text(paragraph[0], [schema.marks.link.create({ href: paragraph[1] })])]),
    ),
  );

describe("planCite", () => {
  it("reads a web address, a DOI and an arXiv id out of the selection", () => {
    expect(planCite("see https://example.org/post.", null, [])).toMatchObject({ state: "new", reference: { url: "https://example.org/post", origin: "link" } });
    expect(planCite("10.1109/TPDS.2004.8", null, [])).toMatchObject({ state: "new", reference: { url: "https://doi.org/10.1109/TPDS.2004.8", origin: "doi" } });
    expect(planCite("arXiv:1706.03762", null, [])).toMatchObject({ state: "new", reference: { url: "https://arxiv.org/abs/1706.03762" } });
  });

  it("takes a bare arXiv number, which the draft scan alone would not call a source", () => {
    expect(planCite(" 1706.03762v7 ", null, [])).toMatchObject({ state: "new", reference: { url: "https://arxiv.org/abs/1706.03762" } });
  });

  it("falls back to the address of a link the selected words carry", () => {
    expect(planCite("the original paper", "https://example.org/paper", [])).toMatchObject({ state: "new", reference: { url: "https://example.org/paper" } });
  });

  it("says when the post already lists the address under another spelling, and when there is no source at all", () => {
    expect(planCite("https://www.arxiv.org/abs/1706.03762v2", null, [{ url: "https://arxiv.org/abs/1706.03762" }]).state).toBe("listed");
    expect(planCite("just some words", null, []).state).toBe("none");
    expect(planCite("just some words", "javascript:alert(1)", []).state).toBe("none");
  });
});

describe("linkedAddressIn", () => {
  it("finds the web address of a link in the range and ignores unlinked text", () => {
    const doc = docOf("plain", ["the paper", "https://example.org/paper"]);
    expect(linkedAddressIn(doc, 1, 6)).toBeNull();
    expect(linkedAddressIn(doc, 8, 17)).toBe("https://example.org/paper");
  });
});

describe("citationTie", () => {
  const doc = docOf("Queues are hard. See https://example.org/x for why.", "Another block.");

  it("ties to the selected words when there is more than the address", () => {
    const selected = "See https://example.org/x for why.";
    const from = doc.textContent.indexOf("See") + 1;
    expect(citationTie(doc, from, from + selected.length, selected)).toMatchObject({ paragraph: 1, cite: { quote: selected } });
  });

  it("ties to the whole block when the selection is only the address", () => {
    const address = "https://example.org/x";
    const from = doc.textContent.indexOf(address) + 1;
    expect(citationTie(doc, from, from + address.length, address)).toMatchObject({ paragraph: 1, cite: { quote: "Queues are hard. See https://example.org/x for why." } });
  });
});
