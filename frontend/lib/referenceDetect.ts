/**
 * Finds what a draft already cites, so the editor can offer each as a reference entry (AGENT-PLAN
 * §65.1, R1). Extraction is deterministic: links, DOIs, arXiv ids, RFC numbers and the crates and
 * npm packages a code fence imports. A model only comes in afterwards, to fill a title or check a
 * name, which is why each result says what verifying it needs (`verify`).
 */
import { isWebAddress, youtubeVideoId, type ReferenceKind } from "./references";

/** What would confirm a detected entry before it is added: nothing, a fetched page title, or a registry lookup. */
export type Verification = "none" | "fetch-title" | "paper.lookup" | "package.info" | "title.lookup";

export type DetectedOrigin = "link" | "doi" | "arxiv" | "rfc" | "package" | "title" | "mention";

export interface DetectedReference {
  kind: ReferenceKind;
  /** Empty when the draft gives no name for it; the verification fills it. */
  title: string;
  /** `null` for a package, a quoted title and an "according to" mention, whose address comes from a lookup. */
  url: string | null;
  origin: DetectedOrigin;
  verify: Verification;
  /** Which registry a package belongs to. */
  ecosystem?: "crates" | "npm";
  /** The line of the draft it was found on, so the author can see why it was proposed. */
  quote: string;
  /** Where in the draft's Markdown it was found (1-based), so the editor can say which paragraph. */
  line: number;
}

const QUOTE_LIMIT = 160;
const TRAILING = /[.,;:!?'"]+$/;

/** The address with the parts that do not change what it points at removed, so two spellings compare equal. */
export function canonicalAddress(value: string): string {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return value.trim().toLowerCase();
  }
  const video = youtubeVideoId(value);
  if (video) return `youtube.com/watch?v=${video}`;
  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  let path = url.pathname.replace(/\/+$/, "");
  if (host === "arxiv.org") path = path.replace(/^\/pdf\//, "/abs/").replace(/\.pdf$/, "").replace(/v\d+$/, "");
  if (host === "doi.org" || host === "dx.doi.org") {
    // arXiv gives every paper a DOI of its own, which names the same page as its abstract address.
    const arxivDoi = /^\/10\.48550\/arxiv\.(.+)$/i.exec(path);
    return arxivDoi ? `arxiv.org/abs/${arxivDoi[1].replace(/v\d+$/, "")}` : `doi.org${path.toLowerCase()}`;
  }
  const keep = [...url.searchParams].filter(([name]) => !/^(utm_|fbclid|gclid|ref$)/.test(name));
  const search = keep.length ? `?${new URLSearchParams(keep).toString()}` : "";
  return `${host}${path}${search}`;
}

interface Fence {
  language: string;
  body: string;
  /** The line the fence opens on. */
  line: number;
}

/** A drawing, stylesheet, script or comment: nothing inside one is something the post says it draws on. */
const UNREAD_HTML = /<!--[\s\S]*?-->|<(svg|style|script)(?=[\s/>])[\s\S]*?<\/\1\s*>/gi;
/** A raw HTML tag as CommonMark reads one, so an `<https://…>` autolink is not mistaken for it. */
const HTML_TAG = /<\/?[a-z][a-z0-9-]*(?:\s+[^\s"'<>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*\s*\/?>/gi;
const LINK_TARGET = /^<a\s[\s\S]*?\bhref\s*=\s*["']?([^"'\s>]+)/i;

const lineBreaksOf = (text: string) => text.replace(/[^\n]/g, "");

/** Markup taken out of the text, leaving its line breaks and the address an HTML link points at. */
function withoutMarkup(markdown: string): string {
  return markdown.replace(UNREAD_HTML, lineBreaksOf).replace(HTML_TAG, (tag) => {
    const target = LINK_TARGET.exec(tag)?.[1];
    return `${target ? ` ${target} ` : ""}${lineBreaksOf(tag)}`;
  });
}

/**
 * The draft with fenced and inline code, images and markup taken out, and the fences kept apart for the import scan.
 * Each leaves its line breaks behind, so a line number in the prose is the same line in the Markdown.
 */
function splitCode(markdown: string): { prose: string; fences: Fence[] } {
  const fences: Fence[] = [];
  const withoutFences = markdown.replace(/^(```|~~~)([^\n]*)\n([\s\S]*?)^\1[ \t]*$/gm, (all: string, _fence: string, info: string, body: string, offset: number) => {
    fences.push({ language: info.trim().split(/\s+/)[0].toLowerCase(), body, line: markdown.slice(0, offset).split("\n").length });
    return lineBreaksOf(all);
  });
  // An image's address is a file, not a source. Code goes first: a tag quoted in it must not open a drawing.
  const prose = withoutMarkup(withoutFences.replace(/`[^`\n]*`/g, "").replace(/!\[[^\]\n]*\]\([^)\n]*\)/g, ""));
  return { prose, fences };
}

/** The 1-based line `index` falls on. */
function lineNumber(text: string, index: number): number {
  return text.slice(0, index).split("\n").length;
}

function lineOf(text: string, index: number): string {
  const start = text.lastIndexOf("\n", index - 1) + 1;
  const end = text.indexOf("\n", index);
  const line = text.slice(start, end === -1 ? undefined : end).trim();
  return line.length > QUOTE_LIMIT ? `${line.slice(0, QUOTE_LIMIT - 1)}…` : line;
}

/** Strips punctuation that ends a sentence, and a closing bracket that was not opened inside the address. */
function trimAddress(raw: string): string {
  let address = raw.replace(TRAILING, "");
  while (address.endsWith(")") && (address.match(/\(/g)?.length ?? 0) < (address.match(/\)/g)?.length ?? 0)) address = address.slice(0, -1).replace(TRAILING, "");
  return address;
}

const SCHOLARLY_HOSTS = ["arxiv.org", "doi.org", "dx.doi.org", "openreview.net", "usenix.org", "acm.org", "ieee.org", "semanticscholar.org", "aclanthology.org", "nature.com", "sciencedirect.com", "springer.com", "researchgate.net", "biorxiv.org", "eprint.iacr.org", "dl.acm.org"];
const BLOG_HOSTS = ["medium.com", "dev.to", "substack.com", "hashnode.dev", "github.io"];

/** What kind of reference an address most likely is, from where it lives. The author can change it. */
export function guessKind(address: string): ReferenceKind {
  if (youtubeVideoId(address)) return "video";
  const host = new URL(address).hostname.replace(/^www\./, "").toLowerCase();
  const on = (candidates: string[]) => candidates.some((candidate) => host === candidate || host.endsWith(`.${candidate}`));
  if (on(SCHOLARLY_HOSTS)) return "paper";
  if (on(BLOG_HOSTS) || host.startsWith("blog.") || host.includes(".blog.")) return "blog";
  return "article";
}

const RUST_NOT_CRATES = new Set(["std", "core", "alloc", "crate", "self", "super", "proc_macro", "test"]);
const NODE_BUILTINS = new Set(["fs", "path", "os", "http", "https", "url", "util", "crypto", "stream", "events", "child_process", "zlib", "net", "buffer", "assert", "readline", "process"]);

/** The crates a Rust fence names, in order, once each. */
function rustCrates(body: string): string[] {
  const names = [...body.matchAll(/^\s*(?:pub\s+)?(?:use\s+|extern\s+crate\s+)([A-Za-z_][A-Za-z0-9_]*)\b/gm)].map((match) => match[1]);
  return names.filter((name) => !RUST_NOT_CRATES.has(name) && /^[a-z]/.test(name));
}

/** The npm packages a JavaScript or TypeScript fence imports, in order, once each. */
function npmPackages(body: string): string[] {
  const specifiers = [...body.matchAll(/(?:from\s+|import\s+|require\(\s*)["']([^"']+)["']/g)].map((match) => match[1]);
  return specifiers.flatMap((specifier) => {
    if (/^[./]/.test(specifier) || specifier.startsWith("node:")) return [];
    const parts = specifier.split("/");
    const name = specifier.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
    return NODE_BUILTINS.has(name) ? [] : [name];
  });
}

const JS_LANGUAGES = new Set(["js", "jsx", "ts", "tsx", "javascript", "typescript", "mjs", "cjs"]);

/** What an existing reference's address already covers, for skipping a package that is listed. */
function listedPackage(addresses: string[]): (name: string) => boolean {
  const names = new Set(
    addresses.flatMap((address) => {
      const match = /(?:docs\.rs\/(?:crate\/)?|crates\.io\/crates\/)([^/?#]+)|npmjs\.com\/package\/((?:@[^/]+\/)?[^/?#]+)/.exec(address);
      return match ? [(match[1] ?? match[2]).toLowerCase().replace(/-/g, "_")] : [];
    }),
  );
  return (name) => names.has(name.toLowerCase().replace(/-/g, "_"));
}

/** How much text either side of a quoted title is read for the words that say it is a work. */
const CUE_WINDOW = 48;
const QUOTED_TITLE = /“([^”\n]{6,200})”|"([^"\n]{6,200})"/g;
/** "…the paper “T”", "…described in “T”": what comes before a quoted title that names a work. */
const CUE_BEFORE = /\b(?:paper|article|essay|talk|report|thesis|survey|study|titled|entitled|described in|proposed in|introduced in|presented in|published in|cited in|see)\W*$/i;
/** "“T” (Michael, 2004)", "“T” by Michael", "“T”, 2004": what comes after one. */
const CUE_AFTER = /^\s*(?:\((?=[^)]*\b(?:1[89]|20)\d{2}\b)[^)]*\)|,?\s+by\s+\p{Lu}|,?\s+(?:1[89]|20)\d{2}\b)/u;
const MINOR_WORDS = new Set(["a", "an", "the", "of", "in", "on", "for", "and", "or", "to", "with", "from", "by", "at", "as", "vs", "via", "is", "are", "into", "over", "per", "not", "nor", "but", "its", "than"]);

const tidyTitle = (value: string) => value.replace(/\s+/g, " ").trim();

/** A title compared the way a reader would: case, accents and punctuation do not make a different work. */
export function titleKey(title: string): string {
  return `title:${title.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()}`;
}

function lineStart(text: string, index: number): string {
  return text.slice(text.lastIndexOf("\n", index - 1) + 1, index + 3).trimStart();
}

/**
 * Whether a quoted phrase names a paper or article: written like a title (capitalised words, no sentence
 * inside it) and introduced or followed by something that says it is a work. Without that cue a quoted
 * phrase is just a quote, and nothing is proposed.
 */
export function quotedPaperTitle(title: string, before: string, after: string): boolean {
  const words = title.split(" ");
  if (words.length < 2 || words.length > 25 || /[.!]\s+\S/.test(title)) return false;
  const significant = words.filter((word) => !MINOR_WORDS.has(word.toLowerCase().replace(/[^\p{L}]/gu, "")));
  const capitalised = significant.filter((word) => /^\p{Lu}|^\d/u.test(word.replace(/^[("'[]+/, "")));
  if (!/^[\p{Lu}\d]/u.test(words[0]) || capitalised.length < Math.ceil(significant.length * 0.6)) return false;
  return CUE_AFTER.test(after) || (words.length >= 3 && CUE_BEFORE.test(before));
}

const ACCORDING_TO = /\b[Aa]ccording to\s+(?:the\s+)?(\p{Lu}[\p{L}\p{N}'’.&-]*(?:\s+(?:(?:and|&|of|the|de|von|van|for)\s+)?\p{Lu}[\p{L}\p{N}'’.&-]*){0,4})/gu;
const NOT_A_SOURCE = new Set(["i", "we", "me", "us", "you", "him", "her", "them", "it", "this", "that", "these", "those", "some", "many", "most", "our", "my", "his", "their", "who", "which", "what", "how", "everyone", "anyone", "people", "experts"]);

/** The person, project or document an "according to" names, or `null` when it names no one (a pronoun, "some"). */
export function mentionedName(raw: string): string | null {
  const name = raw.replace(/['’]s$/, "").replace(TRAILING, "").trim();
  return name && !NOT_A_SOURCE.has(name.split(/\s+/)[0].toLowerCase()) ? name : null;
}

/**
 * Everything in `markdown` that looks like a source, each once and minus what `listed` (the
 * references already on the post) already covers: the text's own citations in the order they appear,
 * then the packages its code blocks import.
 */
export function detectReferences(markdown: string, listed: { url: string; title?: string }[]): DetectedReference[] {
  const { prose, fences } = splitCode(markdown);
  const found: { at: number; reference: DetectedReference }[] = [];
  const seen = new Set(listed.flatMap((reference) => [canonicalAddress(reference.url), ...(reference.title ? [titleKey(reference.title)] : [])]));

  const add = (at: number, reference: DetectedReference) => {
    const key = reference.url ? canonicalAddress(reference.url) : reference.origin === "package" ? `${reference.ecosystem}:${reference.title}` : titleKey(reference.title);
    if (seen.has(key)) return;
    seen.add(key);
    // A work named by its title is the same work as a link with that text, whichever the draft mentions first.
    if (reference.url && reference.title) seen.add(titleKey(reference.title));
    found.push({ at, reference });
  };

  // Links first: their text is the title, and the bare-address scan below must not add the same address again.
  const spanned: [number, number][] = [];
  for (const match of prose.matchAll(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+(?:\([^\s)]*\)[^\s)]*)*)\)/g)) {
    const address = trimAddress(match[2]);
    spanned.push([match.index, match.index + match[0].length]);
    if (!isWebAddress(address)) continue;
    const text = match[1].trim();
    add(match.index, { kind: guessKind(address), title: text === address ? "" : text, url: address, origin: "link", verify: text === address ? "fetch-title" : "none", quote: lineOf(prose, match.index), line: lineNumber(prose, match.index) });
  }
  const insideLink = (index: number) => spanned.some(([start, end]) => index >= start && index < end);

  for (const match of prose.matchAll(/https?:\/\/(?:[^\s<>()\[\]"']|\([^\s()]*\))+/g)) {
    if (insideLink(match.index)) continue;
    const address = trimAddress(match[0]);
    if (!isWebAddress(address)) continue;
    add(match.index, { kind: guessKind(address), title: "", url: address, origin: "link", verify: "fetch-title", quote: lineOf(prose, match.index), line: lineNumber(prose, match.index) });
  }

  for (const match of prose.matchAll(/\barxiv:\s*(\d{4}\.\d{4,5})(?:v\d+)?/gi)) {
    if (insideLink(match.index)) continue;
    add(match.index, { kind: "paper", title: "", url: `https://arxiv.org/abs/${match[1]}`, origin: "arxiv", verify: "paper.lookup", quote: lineOf(prose, match.index), line: lineNumber(prose, match.index) });
  }

  for (const match of prose.matchAll(/(?<![\w/.])(10\.\d{4,9}\/[^\s"<>]+)/g)) {
    if (insideLink(match.index)) continue;
    const doi = trimAddress(match[1]);
    add(match.index, { kind: "paper", title: "", url: `https://doi.org/${doi}`, origin: "doi", verify: "paper.lookup", quote: lineOf(prose, match.index), line: lineNumber(prose, match.index) });
  }

  for (const match of prose.matchAll(/\bRFC\s?(\d{1,5})\b/g)) {
    if (insideLink(match.index)) continue;
    add(match.index, { kind: "article", title: `RFC ${match[1]}`, url: `https://www.rfc-editor.org/rfc/rfc${match[1]}`, origin: "rfc", verify: "none", quote: lineOf(prose, match.index), line: lineNumber(prose, match.index) });
  }

  for (const match of prose.matchAll(QUOTED_TITLE)) {
    if (insideLink(match.index)) continue;
    const title = tidyTitle(match[1] ?? match[2]);
    if (!quotedPaperTitle(title, prose.slice(Math.max(0, match.index - CUE_WINDOW), match.index), prose.slice(match.index + match[0].length, match.index + match[0].length + CUE_WINDOW))) continue;
    if (lineStart(prose, match.index).startsWith(":::")) continue;
    add(match.index, { kind: "paper", title, url: null, origin: "title", verify: "title.lookup", quote: lineOf(prose, match.index), line: lineNumber(prose, match.index) });
  }

  for (const match of prose.matchAll(ACCORDING_TO)) {
    if (insideLink(match.index)) continue;
    const name = mentionedName(match[1]);
    if (!name) continue;
    add(match.index, { kind: "article", title: name, url: null, origin: "mention", verify: "title.lookup", quote: lineOf(prose, match.index), line: lineNumber(prose, match.index) });
  }

  const alreadyListed = listedPackage(listed.map((reference) => reference.url));
  const fenceStart = prose.length;
  fences.forEach((fence, index) => {
    const ecosystem = fence.language === "rust" || fence.language === "rs" ? "crates" : JS_LANGUAGES.has(fence.language) ? "npm" : null;
    if (!ecosystem) return;
    const names = ecosystem === "crates" ? rustCrates(fence.body) : npmPackages(fence.body);
    for (const name of names) {
      if (alreadyListed(name)) continue;
      add(fenceStart + index, { kind: "article", title: name, url: null, origin: "package", verify: "package.info", ecosystem, quote: `${fence.language} code block uses ${name}`, line: fence.line });
    }
  });

  return found.sort((a, b) => a.at - b.at).map((entry) => entry.reference);
}
