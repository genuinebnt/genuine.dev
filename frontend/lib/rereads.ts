/**
 * Which paragraph a reader went back to most during one view. Reported when the view closes, so the
 * editor can say where readers re-read (Refresh21, phone Details: "Most re-read").
 */
export class RereadTracker {
  private furthest = 0;
  private readonly rereads = new Map<number, number>();

  /** The reader's attention reached paragraph `paragraph` (1-based). Reaching one they had already
   *  passed counts as a re-read; first reaching one, or scrolling on past it, does not. */
  reach(paragraph: number): void {
    if (paragraph < this.furthest) this.rereads.set(paragraph, (this.rereads.get(paragraph) ?? 0) + 1);
    this.furthest = Math.max(this.furthest, paragraph);
  }

  /** The paragraph returned to most, the earlier one when two tie; null when the reader never went back. */
  mostReread(): number | null {
    let best: number | null = null;
    let bestCount = 0;
    for (const [paragraph, count] of this.rereads) {
      if (count > bestCount || (count === bestCount && best !== null && paragraph < best)) {
        best = paragraph;
        bestCount = count;
      }
    }
    return best;
  }
}

/** The article's paragraphs, in order, as the reader counts them: the lede and the body's own paragraphs. */
export const ARTICLE_PARAGRAPHS = ".px-lede, .px-body > p, .prose > p";
const ARTICLE_HEADINGS = ".px-body > h2, .px-body > h3, .prose > h2, .prose > h3";

export type ArticleMap = { paragraphs: Element[]; sectionOf: (paragraph: number) => string | null };

/** The paragraphs of the article in `root` and, for each, the heading text it sits under. */
export function mapArticle(root: ParentNode): ArticleMap {
  const paragraphs: Element[] = [];
  const sections: (string | null)[] = [];
  let section: string | null = null;
  for (const element of root.querySelectorAll(`${ARTICLE_PARAGRAPHS}, ${ARTICLE_HEADINGS}`)) {
    if (element.matches(ARTICLE_HEADINGS)) {
      section = element.textContent?.replace(/\s+/g, " ").trim() || null;
    } else {
      paragraphs.push(element);
      sections.push(section);
    }
  }
  return { paragraphs, sectionOf: (paragraph) => sections[paragraph - 1] ?? null };
}
