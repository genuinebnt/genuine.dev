import type { Heading } from "./api";
import { READING_TARGET_ID } from "./scrollProgress";

/**
 * Whole minutes to read each section (M84): the post's reading time shared out by how many words each section has,
 * never less than 1 so a short section does not read as "0 min".
 */
export function sectionMinutes(wordCounts: number[], totalMinutes: number): number[] {
  const words = wordCounts.reduce((sum, count) => sum + count, 0);
  if (words === 0) return wordCounts.map(() => 1);
  return wordCounts.map((count) => Math.max(1, Math.round((count / words) * totalMinutes)));
}

const HEADING = "h2, h3, h4";

/** The words between each heading and the next one (or the end of the article), measured in the rendered page. */
export function measureSectionWords(headings: Heading[]): number[] {
  const article = document.getElementById(READING_TARGET_ID);
  const starts = headings.map((heading) => {
    const anchor = document.getElementById(heading.id);
    return anchor?.closest(HEADING) ?? anchor;
  });
  return starts.map((start, i) => {
    if (!start || !article) return 0;
    const range = document.createRange();
    range.setStartAfter(start);
    const next = starts.slice(i + 1).find((candidate): candidate is Element => candidate instanceof Element);
    if (next) range.setEndBefore(next);
    else range.setEnd(article, article.childNodes.length);
    return range.toString().split(/\s+/).filter(Boolean).length;
  });
}
