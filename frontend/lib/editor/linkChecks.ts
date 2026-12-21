/**
 * Link problems that can be found without the network: a link that never became a link because its syntax is broken,
 * an address with no scheme (the site reads it as a path on itself), and a link to one of the author's own pages that
 * does not exist or is not published yet. Whether another site still answers is the server's link check.
 */

export type OwnPage = { path: string; published: boolean };

export type LinkProblem = { id: "syntax" | "scheme" | "own-missing" | "own-draft"; title: string; detail: string };

/**
 * Text that looks like a link that did not parse: `[label](address` with no closing bracket, `[label] (address)` with a
 * space, or an address with a space in it. The editor shows such text as plain text, so it reads as a bug to the reader.
 */
export function brokenSyntaxIn(text: string): LinkProblem | null {
  const spaced = /\[[^\]\n]{1,80}\]\s+\((?:https?:\/\/|\/|#)[^)\s]*\)/.exec(text);
  if (spaced) return { id: "syntax", title: "Space between the link text and its address", detail: `“${spaced[0]}” shows as plain text; remove the space between ] and (` };
  const addressWithSpace = /\[[^\]\n]{1,80}\]\((?:https?:\/\/)[^)\s]*\s[^)]*\)/.exec(text);
  if (addressWithSpace) return { id: "syntax", title: "Link address has a space in it", detail: `“${addressWithSpace[0].slice(0, 80)}” shows as plain text; encode the space as %20` };
  const unclosed = /\[[^\]\n]{1,80}\]\((?:https?:\/\/|\/)[^)\s]*$/.exec(text);
  if (unclosed) return { id: "syntax", title: "Link is not closed", detail: `“${unclosed[0].slice(0, 80)}” is missing its closing )` };
  return null;
}

/** An address the browser would read as a path on this site by accident: `www.example.com`, `example.com/page`, `htp://…`. */
export function schemeProblem(href: string): LinkProblem | null {
  const address = href.trim();
  if (!address || /^(?:[a-z][a-z0-9+.-]*:|\/|#|\?)/i.test(address)) {
    if (/^(?:htp|htps|ttps|http\/|https\/|http:\/(?!\/)|https:\/(?!\/))/i.test(address)) {
      return { id: "scheme", title: "Link address looks mistyped", detail: `${address} is not a web address; check the start of it` };
    }
    return null;
  }
  if (/^(?:www\.|[a-z0-9-]+\.[a-z]{2,}(?:\/|$))/i.test(address)) {
    return { id: "scheme", title: "Link address has no https://", detail: `${address} is read as a page on this site; add https://` };
  }
  return null;
}

/** The path of a link to this site, or null when it points elsewhere. `origin` is where the editor runs. */
export function ownPath(href: string, origin: string): string | null {
  let address = href.trim();
  if (origin && address.startsWith(origin)) address = address.slice(origin.length) || "/";
  if (!address.startsWith("/") || address.startsWith("//")) return null;
  const path = address.split(/[?#]/)[0].replace(/\/+$/, "");
  return path || "/";
}

const ROUTED = /^\/(?:writing|til|wiki)\//;

/** A link to one of this site's own posts that does not resolve to a published page. */
export function ownSiteProblem(href: string, origin: string, pages: OwnPage[]): LinkProblem | null {
  const path = ownPath(href, origin);
  if (path === null || !ROUTED.test(path)) return null;
  const page = pages.find((candidate) => candidate.path === path);
  if (!page) return { id: "own-missing", title: "Link to a page that does not exist", detail: `${path} is not a page on this site` };
  if (!page.published) return { id: "own-draft", title: "Link to a page that is not published", detail: `${path} is still a draft, so readers get a not-found page` };
  return null;
}
