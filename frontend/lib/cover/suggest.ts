/**
 * Picks cover motifs from what an article is about.
 *
 * The article's own words decide: title, headings, tags, summary, code languages and body are
 * matched against each motif's vocabulary. The topic is a weak hint only, because posts in one
 * topic explain different ideas. Options without a content match are ordered by a hash of the
 * slug, so the list is stable for a post and differs between posts.
 *
 * These feed the editor's selector, and `withDefaultCovers` for posts whose author chose none.
 */
import { COVER_LIBRARY, type CoverMotif } from "./library";
import { hashText, type CoverSpec } from "./spec";

export type CoverContext = {
  slug: string;
  title: string;
  summary: string;
  headings: string[];
  tags: string[];
  codeLanguages: string[];
  /** Plain text of the body; empty where only list-page metadata is known. */
  body: string;
  topic: string;
  /** The topic record's cover family (`rust`, `dist`, …): a hint, never a decision. */
  topicCover?: string;
};

/** `matched` are the post's own words the motif stands for, at most three; none when it is only a fresh look. */
export type CoverSuggestion = { spec: CoverSpec; matched: string[]; reason: string };

export const LANGUAGE_HINTS: Record<string, CoverMotif> = {
  sql: "db-planner", asm: "sys-pipeline", c: "sys-malloc", bash: "sys-pipeline", sh: "sys-pipeline", shell: "sys-pipeline", http: "web-http-versions", diff: "tip-git-branch",
};

/** Weight of a match by where it was found: the title says more than a body mention. */
const FIELD_WEIGHT = { title: 4, heading: 2.5, tag: 2.5, summary: 1.5, language: 2, body: 0.4 };
const BODY_MENTION_CAP = 3;
const TOPIC_HINT = 0.6;
/** A longer matched term is a more specific claim, so it breaks ties against a generic one ("hash" vs "hash table"). */
const SPECIFICITY_CAP = 20;

const isWordCharacter = (code: number) => (code >= 97 && code <= 122) || (code >= 48 && code <= 57);

/**
 * Where every word of a lowercase text starts, by its first two characters. The catalogue holds thousands of terms, so
 * looking each one up here is far cheaper than searching the whole text for it.
 *
 * A term matches from a word start; short terms (up to four characters) must also end a word, so
 * "des" does not match "decides" and "ssr" does not match "ssrf". Longer terms act as stems.
 */
class WordStarts {
  private readonly text: string;
  private readonly starts = new Map<string, number[]>();

  constructor(text: string) {
    this.text = text.toLowerCase();
    for (let at = 0; at < this.text.length; at += 1) {
      if (at > 0 && isWordCharacter(this.text.charCodeAt(at - 1))) continue;
      const key = this.text.slice(at, at + 2);
      const known = this.starts.get(key);
      if (known) known.push(at);
      else this.starts.set(key, [at]);
    }
  }

  /** How often `term` (two characters or more) is mentioned, counted no further than `cap`. */
  mentions(term: string, cap: number): number {
    let count = 0;
    for (const at of this.starts.get(term.slice(0, 2)) ?? []) {
      if (!this.text.startsWith(term, at)) continue;
      if (term.length <= 4 && isWordCharacter(this.text.charCodeAt(at + term.length))) continue;
      count += 1;
      if (count === cap) break;
    }
    return count;
  }
}

type Scored = { motif: CoverMotif; score: number; matched: string[] };

export function scoreMotifs(context: CoverContext): Scored[] {
  const fields: Array<[WordStarts, number]> = [
    [new WordStarts(context.title), FIELD_WEIGHT.title],
    [new WordStarts(context.headings.join("\n")), FIELD_WEIGHT.heading],
    [new WordStarts(context.tags.join("\n")), FIELD_WEIGHT.tag],
    [new WordStarts(context.summary), FIELD_WEIGHT.summary],
  ];
  const body = new WordStarts(context.body);

  return COVER_LIBRARY.map(({ id: motif, family, terms }) => {
    let score = family === context.topicCover ? TOPIC_HINT : 0;
    const matched: string[] = [];
    for (const term of terms) {
      let termScore = 0;
      for (const [text, weight] of fields) if (text.mentions(term, 1) > 0) termScore += weight;
      termScore += body.mentions(term, BODY_MENTION_CAP) * FIELD_WEIGHT.body;
      if (termScore > 0) matched.push(term);
      score += termScore * (1 + Math.min(term.length, SPECIFICITY_CAP) / 100);
    }
    for (const language of context.codeLanguages) {
      if (LANGUAGE_HINTS[language.toLowerCase()] === motif) {
        score += FIELD_WEIGHT.language;
        matched.push(`${language} code`);
      }
    }
    return { motif, score, matched };
  });
}

const seedFor = (context: CoverContext, motif: CoverMotif, round: number) => hashText(`${context.slug}|${motif}|${round}`);

const reasonFor = (matched: string[]) => (matched.length ? `Mentions ${matched.map((term) => `“${term}”`).join(", ")}` : "A fresh look");

/**
 * Up to `count` distinct options, best match first. Round 0 is the default list; each later
 * round (the Shuffle button) re-rolls every seed and rotates which weaker matches are offered.
 */
export function suggestCovers(context: CoverContext, count = 4, round = 0): CoverSuggestion[] {
  const ranked = scoreMotifs(context).sort((a, b) => b.score - a.score);
  const matches = ranked.filter((entry) => entry.matched.length > 0);
  const rest = ranked.filter((entry) => !matches.includes(entry));
  // Without a content match the topic's own family comes first, then a stable per-post shuffle.
  const shuffled = rest
    .map((entry) => ({ entry, order: hashText(`${context.slug}|${entry.motif}|${round}`) }))
    .sort((a, b) => b.entry.score - a.entry.score || a.order - b.order)
    .map(({ entry }) => entry);
  return [...matches, ...shuffled].slice(0, count).map(({ motif, matched }) => {
    const said = matched.slice(0, 3);
    return { spec: { motif, seed: seedFor(context, motif, round) }, matched: said, reason: reasonFor(said) };
  });
}

const stripMarkdown = (text: string) =>
  text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`]*`/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_|]/g, " ");

/** Headings, code languages and plain text of a Markdown body. */
export function readMarkdown(markdown: string): Pick<CoverContext, "headings" | "codeLanguages" | "body"> {
  const headings = [...markdown.matchAll(/^#{1,4}\s+(.+)$/gm)].map((match) => match[1].trim());
  const codeLanguages = [...new Set([...markdown.matchAll(/^```([a-z0-9+#-]+)/gim)].map((match) => match[1].toLowerCase()))];
  return { headings, codeLanguages, body: stripMarkdown(markdown) };
}

/** The context for a post known only by its list-page fields (no body). */
export function contextFromPost(post: { slug: string; title: string; summary?: string | null; metadata?: Record<string, unknown> }, topic: { key: string; cover?: string }): CoverContext {
  const tags = Array.isArray(post.metadata?.tags) ? (post.metadata.tags as unknown[]).filter((tag): tag is string => typeof tag === "string") : [];
  const glyph = typeof post.metadata?.glyph === "string" ? post.metadata.glyph : "";
  return {
    slug: post.slug,
    title: post.title,
    summary: post.summary ?? "",
    headings: [],
    tags,
    codeLanguages: [],
    body: glyph,
    topic: topic.key,
    topicCover: topic.cover,
  };
}
