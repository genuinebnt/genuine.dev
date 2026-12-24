import { wordsAt, type PageProblem } from "./readerPass";

/** The parts of the post page that come from the draft; what is around them is the site's own. */
const WRITTEN = ".px, .post-refs, .post-cover";
/** Long enough for the page's own drawings and entrances to come to rest, since a colour read half faded in is not its colour. */
const SETTLE_MS = 700;

/** The rules a post breaks most, said the way the other checks speak; axe's own words serve for the rest. */
const PLAIN: Record<string, string> = {
  "button-name": "A button has no name",
  "color-contrast": "Text is too faint to read",
  "frame-title": "An embedded page has no title",
  "image-alt": "An image has no alt text",
  "link-in-text-block": "A link looks like the text around it",
  "link-name": "A link has no words",
  "svg-img-alt": "A drawing has no name",
};

const settled = () => new Promise<void>((done) => setTimeout(() => requestAnimationFrame(() => done()), SETTLE_MS));

/** What axe finds in the post this page shows, by WCAG 2.2 A and AA. Runs inside the preview frame. */
export async function readPage(): Promise<PageProblem[]> {
  const { default: axe } = await import("axe-core");
  await document.fonts.ready;
  await settled();
  const written = [...document.querySelectorAll(WRITTEN)];
  if (written.length === 0) throw new Error("the page shows no post");
  const { violations } = await axe.run(
    { include: written },
    { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] }, resultTypes: ["violations"], elementRef: true, preload: false },
  );
  return violations.flatMap((violation) =>
    violation.nodes.map((node) => ({ rule: violation.id, title: PLAIN[violation.id] ?? violation.help, words: node.element ? wordsAt(node.element, document.body) : "" })),
  );
}
