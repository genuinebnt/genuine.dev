import type { IndexDocument } from "../api";

/** `words` with the title of each page it names by its slug: “raft” reads “Consensus with Raft”. */
export function withTitles(words: string, pages: Pick<IndexDocument, "slug" | "title">[]): string {
  return words.replace(/“([^”]+)”/g, (quoted, slug: string) => {
    const page = pages.find((one) => one.slug === slug);
    return page ? `“${page.title}”` : quoted;
  });
}
