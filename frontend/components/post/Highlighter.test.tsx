import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Highlighter } from "./Highlighter";

describe("Highlighter", () => {
  it("renders on the server without a document, since nothing is selected yet", () => {
    const html = renderToString(
      createElement(Highlighter, { rootRef: { current: null }, page: { slug: "a-post", title: "A post", href: "/writing/a-post" } }),
    );
    expect(html).toBe("");
  });
});
