/** The draft cut at its headings, for the done meter and the promise check. Headings inside a code fence do not count. */
export type DraftSection = { heading: string | null; level: number; body: string };

export const wordCount = (text: string): number => text.split(/\s+/).filter(Boolean).length;

/** Sections start at each `##` or `###` heading; text before the first heading is a section with no heading. Empty ones are dropped. */
export function parseSections(markdown: string): DraftSection[] {
  const sections: DraftSection[] = [];
  let current: DraftSection = { heading: null, level: 0, body: "" };
  let fenced = false;
  for (const line of markdown.split("\n")) {
    if (/^\s*```/.test(line)) fenced = !fenced;
    const heading = fenced ? null : /^(#{2,3})\s+(.+?)\s*#*\s*$/.exec(line);
    if (heading) {
      sections.push(current);
      current = { heading: heading[2], level: heading[1].length, body: "" };
    } else {
      current.body += `${line}\n`;
    }
  }
  sections.push(current);
  return sections.filter((section) => section.heading !== null || section.body.trim() !== "");
}
