/**
 * Cite this post (M347): the text each "Copy as …" action puts on the clipboard. The site is the author
 * (a group author, as APA allows), so nothing here guesses at a person's name.
 */

export type CitationSource = {
  title: string;
  /** The post's canonical address, never the page the reader happens to be on (no `#section`, no tracking). */
  url: string;
  /** `YYYY-MM-DD`, or null for a post with no date. */
  published: string | null;
  /** The site's name; it stands as the author. */
  site: string;
};

export const CITE_ACTIONS = ["link", "bibtex", "apa", "markdownLink", "postMarkdown"] as const;
export type CiteAction = (typeof CITE_ACTIONS)[number];

export const CITE_LABELS: Record<CiteAction, string> = {
  link: "Copy link",
  bibtex: "Copy as BibTeX",
  apa: "Copy as APA",
  markdownLink: "Copy Markdown link",
  postMarkdown: "Copy post as Markdown",
};

/** The reader's last choice, remembered per browser. */
export const CITE_CHOICE_KEY = "citeChoice";

export function parseCiteChoice(raw: string | null): CiteAction | null {
  return CITE_ACTIONS.find((action) => action === raw) ?? null;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const BIBTEX_MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

function dateParts(iso: string | null): { year: string; month: number; day: number } | null {
  const match = iso?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? { year: match[1], month: Number(match[2]) - 1, day: Number(match[3]) } : null;
}

/** BibTeX reads these characters as syntax; a title with `&` or `_` would otherwise break the entry. */
function escapeBibtex(text: string): string {
  return text.replace(/[{}]/g, "").replace(/([&%$#_])/g, "\\$1");
}

/** `site2026firstword`: lowercase letters and digits only, so the key is safe in `\cite{}`. */
function bibtexKey(source: CitationSource, year: string | null): string {
  const letters = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");
  const firstWord = source.title.split(/\s+/).map(letters).find((word) => word.length > 2) ?? "post";
  return `${letters(source.site) || "site"}${year ?? ""}${firstWord}`;
}

export function bibtex(source: CitationSource, accessed: Date): string {
  const date = dateParts(source.published);
  const fields = [
    `author = {{${escapeBibtex(source.site)}}}`,
    `title = {${escapeBibtex(source.title)}}`,
    ...(date ? [`year = {${date.year}}`, `month = ${BIBTEX_MONTHS[date.month]}`] : []),
    `url = {${source.url}}`,
    `urldate = {${accessed.toISOString().slice(0, 10)}}`,
  ];
  return `@online{${bibtexKey(source, date?.year ?? null)},\n${fields.map((field) => `  ${field}`).join(",\n")}\n}`;
}

/** APA 7 for a web page by a group author: Author. (Year, Month Day). Title. URL */
export function apa(source: CitationSource): string {
  const date = dateParts(source.published);
  const when = date ? `${date.year}, ${MONTHS[date.month]} ${date.day}` : "n.d.";
  return `${source.site}. (${when}). ${source.title}. ${source.url}`;
}

export function markdownLink(source: CitationSource): string {
  const title = source.title.replace(/([[\]\\])/g, "\\$1");
  return `[${title}](${source.url})`;
}

/** The text for an action that formats a citation; the two that copy the page itself are handled by their caller. */
export function citationText(action: Exclude<CiteAction, "postMarkdown">, source: CitationSource, accessed: Date): string {
  switch (action) {
    case "link":
      return source.url;
    case "bibtex":
      return bibtex(source, accessed);
    case "apa":
      return apa(source);
    case "markdownLink":
      return markdownLink(source);
  }
}
