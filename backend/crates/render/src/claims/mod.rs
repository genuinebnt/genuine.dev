//! Claims in a draft: sentences that state a figure, a date, a version, a quotation or an appeal to "studies", found by
//! cheap rules, and later checked against the page they cite (docs/AGENT-PLAN.md §34 W3).
//!
//! The extractor is deterministic and runs in the editor on every change (the WASM build) and on the server when a post
//! is published (the claim index), so both read the same claims. Whether a claim is *true* is never decided here:
//! [`evidence`] only compares it with text it is given and shows the matching excerpt.

pub mod compare;
mod detect;
pub mod evidence;
mod prose;

use serde::{Deserialize, Serialize};

/// What a claim states, which decides how it is checked.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ClaimKind {
    /// A measured figure: a percentage, a multiplier, a duration, a size, an amount of money.
    Number,
    /// A year after "in" or "since", a month with a year or day, an ISO date.
    Date,
    /// A product with a version, or a version after "since" or "in".
    Version,
    /// "Studies show", "according to a survey", "Zhang et al.": appeals to evidence the reader cannot see.
    Study,
    /// Someone's words, in quotation marks or in a quote block.
    Quote,
    /// "Always", "never", "the fastest": a claim with no figure.
    Absolute,
}

impl ClaimKind {
    /// The name stored in the claim index and sent over the API.
    pub fn as_str(self) -> &'static str {
        match self {
            ClaimKind::Number => "number",
            ClaimKind::Date => "date",
            ClaimKind::Version => "version",
            ClaimKind::Study => "study",
            ClaimKind::Quote => "quote",
            ClaimKind::Absolute => "absolute",
        }
    }

    /// The inverse of [`ClaimKind::as_str`]; `None` for a name this build does not know.
    pub fn from_name(name: &str) -> Option<Self> {
        [
            ClaimKind::Number,
            ClaimKind::Date,
            ClaimKind::Version,
            ClaimKind::Study,
            ClaimKind::Quote,
            ClaimKind::Absolute,
        ]
        .into_iter()
        .find(|kind| kind.as_str() == name)
    }
}

/// One sentence that makes a claim.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Claim {
    /// A short stable name for the claim, see [`Claim::name`].
    pub id: String,
    pub kind: ClaimKind,
    /// The sentence as the reader sees it (links and emphasis removed).
    pub text: String,
    /// The parts that make it checkable: `40%`, `Linux 6.1`, `studies show`, the quoted words.
    pub figures: Vec<String>,
    /// Addresses the sentence cites: its own links, else the paragraph's only link. A wikilink reads `[[slug]]`.
    pub cited: Vec<String>,
    /// Which prose paragraph it is in, counting from 0.
    pub paragraph: usize,
    /// 1-based line of the Markdown where that paragraph starts.
    pub line: usize,
}

impl Claim {
    /// A short stable name: the same sentence of the same kind has the same id after the post is edited elsewhere.
    pub fn name(kind: ClaimKind, text: &str) -> String {
        let mut hash: u64 = 0xcbf2_9ce4_8422_2325;
        let normalised = format!("{kind:?}|{}", normalise(text));
        for byte in normalised.bytes() {
            hash ^= u64::from(byte);
            hash = hash.wrapping_mul(0x0100_0000_01b3);
        }
        format!("{hash:016x}")
    }

    /// The addresses a verifier may fetch: web pages only, in the order cited.
    pub fn pages_cited(&self) -> impl Iterator<Item = &str> {
        self.cited
            .iter()
            .map(String::as_str)
            .filter(|address| address.starts_with("http://") || address.starts_with("https://"))
    }
}

/// Lowercase words only, so a changed space or capital does not change a claim's identity.
pub(crate) fn normalise(text: &str) -> String {
    text.chars()
        .map(|c| {
            if c.is_alphanumeric() || c == '%' {
                c.to_ascii_lowercase()
            } else {
                ' '
            }
        })
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

/// The prose of `markdown` as plain text, paragraph by paragraph: what a reader would read, with code, headings and
/// tables left out. Used to read one of the author's own posts as a source.
pub fn plain_text(markdown: &str) -> String {
    prose::paragraphs(markdown)
        .into_iter()
        .map(|paragraph| paragraph.text)
        .collect::<Vec<_>>()
        .join("\n\n")
}

/// The prose of `part`, a stretch of `markdown` that starts and ends between two paragraphs. A part cannot be read by itself:
/// it may start inside a listing or a drawing that was opened above it. `None` when `markdown` does not hold it.
pub fn plain_text_of_part(markdown: &str, part: &str) -> Option<String> {
    let start = markdown.find(part.trim())?;
    let before = plain_text(&markdown[..start]);
    let with_part = plain_text(&markdown[..start + part.trim().len()]);
    Some(with_part.strip_prefix(&before)?.trim().to_owned())
}

/// Every claim in `markdown`, in reading order.
pub fn extract(markdown: &str) -> Vec<Claim> {
    let mut claims = Vec::new();
    for (index, paragraph) in prose::paragraphs(markdown).into_iter().enumerate() {
        let distinct_links: Vec<&str> = {
            let mut seen: Vec<&str> = Vec::new();
            for (_, address) in &paragraph.links {
                if !seen.contains(&address.as_str()) {
                    seen.push(address);
                }
            }
            seen
        };
        for (byte_start, sentence) in detect::sentences(&paragraph.text) {
            let Some(detected) = detect::detect(sentence, paragraph.quoted) else {
                continue;
            };
            let start = paragraph.text[..byte_start].chars().count();
            let end = start + sentence.chars().count();
            let mut cited: Vec<String> = paragraph
                .links
                .iter()
                .filter(|(offset, _)| (start..=end).contains(offset))
                .map(|(_, address)| address.clone())
                .collect();
            if cited.is_empty() && distinct_links.len() == 1 {
                cited.push(distinct_links[0].to_owned());
            }
            cited.dedup();
            claims.push(Claim {
                id: Claim::name(detected.kind, sentence),
                kind: detected.kind,
                text: sentence.to_owned(),
                figures: detected.figures,
                cited,
                paragraph: index,
                line: paragraph.line,
            });
        }
    }
    claims
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_kind_round_trips_through_its_stored_name() {
        for name in ["number", "date", "version", "study", "quote", "absolute"] {
            assert_eq!(
                ClaimKind::from_name(name).map(ClaimKind::as_str),
                Some(name)
            );
        }
        assert_eq!(ClaimKind::from_name("rumour"), None);
    }

    #[test]
    fn finds_claims_with_their_citations_and_skips_code() {
        let markdown = "# Queues\n\nThe queue handled 40% more writes [in the benchmark](https://example.com/bench). It is bounded.\n\n```rust\nlet speed = 90%;\n```\n\nLinux 6.1 added Rust support, and nobody noticed.";
        let claims = extract(markdown);
        assert_eq!(claims.len(), 2);
        assert_eq!(claims[0].kind, ClaimKind::Number);
        assert_eq!(claims[0].cited, ["https://example.com/bench"]);
        assert_eq!(claims[0].paragraph, 0);
        assert_eq!(claims[0].line, 3);
        assert_eq!(claims[1].kind, ClaimKind::Version);
        assert!(claims[1].cited.is_empty());
        assert_eq!(claims[1].paragraph, 1);
    }

    #[test]
    fn a_part_that_starts_inside_a_listing_gives_only_its_prose() {
        let markdown =
            "First.\n\n```py\ndef a():\n\n    return 1\n```\n\n## Then\n\nSecond *here*.";
        let part = "    return 1\n```\n\n## Then\n\nSecond *here*.";
        assert_eq!(
            plain_text_of_part(markdown, part).as_deref(),
            Some("Second here.")
        );
        assert_eq!(plain_text_of_part(markdown, "not in it"), None);
    }

    #[test]
    fn a_paragraph_with_one_link_cites_it_for_every_claim_in_it() {
        let claims = extract(
            "Latency fell 30% after the change. Throughput rose 2x as well. [Source](https://example.com/s)",
        );
        assert_eq!(claims.len(), 2);
        assert!(
            claims
                .iter()
                .all(|claim| claim.cited == ["https://example.com/s"])
        );
    }

    #[test]
    fn two_links_in_a_paragraph_cite_only_their_own_sentences() {
        let claims = extract(
            "It fell 30% in [one test](https://a.example/t). It rose 2x in [another](https://b.example/t).",
        );
        assert_eq!(claims[0].cited, ["https://a.example/t"]);
        assert_eq!(claims[1].cited, ["https://b.example/t"]);
    }

    #[test]
    fn rows_of_cards_are_read_one_by_one_and_never_as_one_sentence() {
        let post = ":::icon-cards\nlayers | The page | One insert touches 8 KB of the page.\n\
                    book | The log | Replayed after a crash.\n:::\n\nRun `cat log | wc -l` and it takes 40 ms.";
        let texts: Vec<String> = extract(post).into_iter().map(|claim| claim.text).collect();
        assert_eq!(
            texts,
            [
                "One insert touches 8 KB of the page.",
                "Run cat log | wc -l and it takes 40 ms."
            ]
        );
    }

    #[test]
    fn a_claim_keeps_its_id_when_the_text_around_it_changes() {
        let before = extract("Intro one.\n\nIt is 40% faster than before.");
        let after =
            extract("A different intro.\n\nAnother paragraph.\n\nIt is 40%  Faster than before.");
        assert_eq!(before[0].id, after[0].id);
        assert_eq!(after[0].paragraph, 2);
    }

    #[test]
    fn half_typed_markdown_never_loops_or_panics() {
        let typed = "The queue handled 40% more writes. See [the paper] (https://example.com/p) and [gone](/writing/x and ![a](b [^1 [[x|y https://a.b/c) *x **y ``` ~~~ :::svg > > - 1. 2)";
        for end in (0..typed.len()).filter(|&at| typed.is_char_boundary(at)) {
            let _ = extract(&typed[..end]);
        }
    }

    #[test]
    fn pages_cited_leaves_out_wikilinks() {
        let claims =
            extract("It fell 30% as [[cache-post]] showed with [data](https://example.com/d).");
        assert_eq!(
            claims[0].pages_cited().collect::<Vec<_>>(),
            ["https://example.com/d"]
        );
    }
}
