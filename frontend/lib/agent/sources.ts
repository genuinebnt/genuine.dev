/** A page of this site an answer drew on, shown as a chip under it. */
export type Source = { title: string; href: string };

const MOST = 4;
/** A title shorter than this is a common word, not a page the answer named. */
const SHORTEST_TITLE = 8;

/** The path of a link that points at this site ("https://…/writing/x#y" and "/writing/x/" both give "/writing/x"). */
function pathOf(link: string): string | null {
  let path = link.trim();
  if (/^https?:\/\//i.test(path)) {
    try {
      const url = new URL(path);
      // An address with a host is this site's only when the page is on that host.
      if (typeof window === "undefined" || url.origin !== window.location.origin) return null;
      path = url.pathname;
    } catch {
      return null;
    }
  }
  if (!path.startsWith("/")) return null;
  path = path.split(/[?#]/)[0] ?? path;
  return path.length > 1 ? path.replace(/\/+$/, "") : path;
}

/**
 * The pages of the site an answer used: the ones it links to, then the ones whose full title it quotes. Read from the
 * words of the answer against the site's own search index, so a name the model made up is never shown as a source.
 */
export function sourcesOf(answer: string, pages: readonly Source[]): Source[] {
  const found: Source[] = [];
  const add = (page: Source) => {
    if (found.length < MOST && !found.some((source) => source.href === page.href)) found.push(page);
  };
  const byPath = new Map<string, Source>();
  for (const page of pages) {
    const path = pathOf(page.href);
    if (path) byPath.set(path, page);
  }
  for (const match of answer.matchAll(/\]\(([^)\s]+)\)|href="([^"]+)"/g)) {
    const path = pathOf(match[1] ?? match[2] ?? "");
    const page = path ? byPath.get(path) : undefined;
    if (page) add(page);
  }
  const lower = answer.toLowerCase();
  for (const page of pages) {
    if (page.title.length >= SHORTEST_TITLE && lower.includes(page.title.toLowerCase())) add(page);
  }
  return found;
}
