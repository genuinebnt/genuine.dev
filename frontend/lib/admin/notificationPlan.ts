// What the owner can do with a series plan in the bell. The plan is an assistant's Markdown, so a series is told by its heading.

/** A stretch of the plan, and the name of the series when it lays one out. */
export interface PlanSection {
  text: string;
  series: string | null;
}

const FENCE = /^\s*(`{3,}|~{3,})/;
const HEADING = /^(#{1,4})\s+(.+?)\s*#*$/;
/** "Series 1: Storage from the ground up", "Series: Networking": a number or a colon, so "Series worth keeping" is not one. */
const SERIES_NAME = /^\W*series(?:\s*\d+\s*[:.)–—-]?|\s*:)\s*(.+)$/i;
const TRAILING_RULE = /\n\s*(?:-{3,}|\*{3,}|_{3,})\s*$/;

/** Cuts a plan after each series it lays out, so each can have its own button. Anything else stays one section. */
export function planSections(markdown: string): PlanSection[] {
  const sections: { lines: string[]; series: string | null; level: number }[] = [{ lines: [], series: null, level: 0 }];
  let fence: string | null = null;
  for (const line of markdown.split("\n")) {
    const mark = FENCE.exec(line)?.[1];
    if (mark && !fence) fence = mark;
    else if (mark && fence && mark[0] === fence[0] && mark.length >= fence.length) fence = null;
    const heading = fence || mark ? null : HEADING.exec(line);
    if (heading) {
      const level = heading[1].length;
      const series = SERIES_NAME.exec(heading[2])?.[1].replace(/[*_`]/g, "").trim() || null;
      const current = sections[sections.length - 1];
      if (series || (current.series && level <= current.level)) sections.push({ lines: [], series, level });
    }
    sections[sections.length - 1].lines.push(line);
  }
  return sections
    .map(({ lines, series }) => ({ text: lines.join("\n").trim(), series }))
    // The rule between two series would sit between a series and its button.
    .map((section) => (section.series ? { ...section, text: section.text.replace(TRAILING_RULE, "").trim() } : section))
    .filter((section) => section.text);
}

/** The API takes 20,000 characters a message; a series' part of a plan is far shorter. */
const QUOTED_CHARS = 12_000;

/**
 * Asks the assistant to set the series up. Every change it proposes waits for the owner's yes. The plan is quoted unless the message
 * goes to the conversation that wrote it.
 */
export function makeSeriesPrompt(section: PlanSection, inItsConversation: boolean): string {
  const ask = [
    `Make the series "${section.series}" from ${inItsConversation ? "your plan above" : "the plan below"}.`,
    "First check that there is no such series yet. Create it, start a short draft (a title and a summary) for each part that has no post, then set the parts in the plan's order, using the existing posts it names.",
    "Propose each change for me to approve, and publish nothing.",
  ].join(" ");
  return inItsConversation ? ask : `${ask}\n\nThe plan:\n\n${section.text.slice(0, QUOTED_CHARS)}`;
}
