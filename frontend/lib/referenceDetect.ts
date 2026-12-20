/**
 * Finds what a draft already cites, so the editor can offer each as a reference entry (AGENT-PLAN
 * §65.1, R1). Extraction is deterministic: links, DOIs, arXiv ids, RFC numbers and the crates and
 * npm packages a code fence imports. A model only comes in afterwards, to fill a title or check a
 * name, which is why each result says what verifying it needs (`verify`).
 */
import { isWebAddress, youtubeVideoId, type ReferenceKind } from "./references";

/** What would confirm a detected entry before it is added: nothing, a fetched page title, or a registry lookup. */
export type Verification = "none" | "fetch-title" | "paper.lookup" | "package.info";

export type DetectedOrigin = "link" | "doi" | "arxiv" | "rfc" | "package";

export interface DetectedReference {
  kind: ReferenceKind;
  /** Empty when the draft gives no name for it; the verification fills it. */
  title: string;
  /** `null` for a package, whose address comes from the registry lookup. */
  url: string | null;
  origin: DetectedOrigin;
  verify: Verification;
  /** Which registry a package belongs to. */
  ecosystem?: "crates" | "npm";
  /** The line of the draft it was found on, so the author can see why it was proposed. */
  quote: string;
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
}

/** The draft with fenced and inline code and images taken out, and the fences kept apart for the import scan. */
function splitCode(markdown: string): { prose: string; fences: Fence[] } {
  const fences: Fence[] = [];
  const withoutFences = markdown.replace(/^(```|~~~)([^\n]*)\n([\s\S]*?)^\1[ \t]*$/gm, (_all, _fence: string, info: string, body: string) => {
    fences.push({ language: info.trim().split(/\s+/)[0].toLowerCase(), body });
    return "";
  });
  // An image's address is a file, not a source.
  const prose = withoutFences.replace(/`[^`\n]*`/g, "").replace(/!\[[^\]\n]*\]\([^)\n]*\)/g, "");
  return { prose, fences };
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

/**
 * Everything in `markdown` that looks like a source, each once and minus what `listed` (the
 * references already on the post) already covers: the text's own citations in the order they appear,
 * then the packages its code blocks import.
 */
export function detectReferences(markdown: string, listed: { url: string }[]): DetectedReference[] {
  const { prose, fences } = splitCode(markdown);
  const found: { at: number; reference: DetectedReference }[] = [];
  const seen = new Set(listed.map((reference) => canonicalAddress(reference.url)));

  const add = (at: number, reference: DetectedReference) => {
    const key = reference.url ? canonicalAddress(reference.url) : `${reference.ecosystem}:${reference.title}`;
    if (seen.has(key)) return;
    seen.add(key);
    found.push({ at, reference });
  };

  // Links first: their text is the title, and the bare-address scan below must not add the same address again.
  const spanned: [number, number][] = [];
  for (const match of prose.matchAll(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+(?:\([^\s)]*\)[^\s)]*)*)\)/g)) {
    const address = trimAddress(match[2]);
    spanned.push([match.index, match.index + match[0].length]);
    if (!isWebAddress(address)) continue;
    const text = match[1].trim();
    add(match.index, { kind: guessKind(address), title: text === address ? "" : text, url: address, origin: "link", verify: text === address ? "fetch-title" : "none", quote: lineOf(prose, match.index) });
  }
  const insideLink = (index: number) => spanned.some(([start, end]) => index >= start && index < end);

  for (const match of prose.matchAll(/https?:\/\/(?:[^\s<>()\[\]"']|\([^\s()]*\))+/g)) {
    if (insideLink(match.index)) continue;
    const address = trimAddress(match[0]);
    if (!isWebAddress(address)) continue;
    add(match.index, { kind: guessKind(address), title: "", url: address, origin: "link", verify: "fetch-title", quote: lineOf(prose, match.index) });
  }

  for (const match of prose.matchAll(/\barxiv:\s*(\d{4}\.\d{4,5})(?:v\d+)?/gi)) {
    if (insideLink(match.index)) continue;
    add(match.index, { kind: "paper", title: "", url: `https://arxiv.org/abs/${match[1]}`, origin: "arxiv", verify: "paper.lookup", quote: lineOf(prose, match.index) });
  }

  for (const match of prose.matchAll(/(?<![\w/.])(10\.\d{4,9}\/[^\s"<>]+)/g)) {
    if (insideLink(match.index)) continue;
    const doi = trimAddress(match[1]);
    add(match.index, { kind: "paper", title: "", url: `https://doi.org/${doi}`, origin: "doi", verify: "paper.lookup", quote: lineOf(prose, match.index) });
  }

  for (const match of prose.matchAll(/\bRFC\s?(\d{1,5})\b/g)) {
    if (insideLink(match.index)) continue;
    add(match.index, { kind: "article", title: `RFC ${match[1]}`, url: `https://www.rfc-editor.org/rfc/rfc${match[1]}`, origin: "rfc", verify: "none", quote: lineOf(prose, match.index) });
  }

  const alreadyListed = listedPackage(listed.map((reference) => reference.url));
  const fenceStart = prose.length;
  fences.forEach((fence, index) => {
    const ecosystem = fence.language === "rust" || fence.language === "rs" ? "crates" : JS_LANGUAGES.has(fence.language) ? "npm" : null;
    if (!ecosystem) return;
    const names = ecosystem === "crates" ? rustCrates(fence.body) : npmPackages(fence.body);
    for (const name of names) {
      if (alreadyListed(name)) continue;
      add(fenceStart + index, { kind: "article", title: name, url: null, origin: "package", verify: "package.info", ecosystem, quote: `${fence.language} code block uses ${name}` });
    }
  });

  return found.sort((a, b) => a.at - b.at).map((entry) => entry.reference);
}
