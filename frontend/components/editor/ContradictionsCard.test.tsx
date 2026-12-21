import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Comparison } from "../../lib/editor/contradictions";
import { ContradictionsCard } from "./ContradictionsCard";
import type { EditorSession } from "./useEditorSession";

const found = (over: Partial<Comparison>): Comparison => ({
  standing: "possible",
  claim: "c1",
  mine: "The queue handled 70% more writes.",
  post_slug: "queues",
  post_title: "Bounded queues",
  theirs: "The queue handled 40% more writes.",
  mine_quote: null,
  theirs_quote: null,
  ...over,
});

const render = (comparisons: Comparison[]) =>
  renderToStaticMarkup(<ContradictionsCard session={{ comparisons, setComparisons: () => {}, rendered: null, editor: null } as unknown as EditorSession} onClose={() => {}} />);

describe("the Check against my other posts card", () => {
  it("explains what it does before it has run, and changes nothing", () => {
    expect(render([])).toContain("nothing is changed");
  });

  it("shows both sentences with the other post's title and a link to open it", () => {
    const html = render([found({})]);
    expect(html).toContain("The queue handled 70% more writes.");
    expect(html).toContain("Bounded queues");
    expect(html).toContain("The queue handled 40% more writes.");
    expect(html).toContain('href="/admin/edit/queues"');
  });

  it("lists a quoted disagreement before an untested pair and labels them differently", () => {
    const html = render([found({ post_title: "Untested" }), found({ standing: "contradicts", post_title: "Quoted", mine_quote: "70%", theirs_quote: "40%" })]);
    expect(html.indexOf("Quoted")).toBeLessThan(html.indexOf("Untested"));
    expect(html).toContain("disagrees");
    expect(html).toContain("check it");
  });
});
