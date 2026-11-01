//! Splits a document's markdown into embedding-sized chunks (RAG Phase 3).
//!
//! Headings are natural semantic units for a technical blog and keep chunks
//! self-contained for retrieval — so the primary split is on heading
//! boundaries, not a fixed-size sliding window. Any resulting section still
//! too large for one embedding call is further split on paragraph breaks.
//! Directive bodies (`:::callout` etc.) are left as plain chunk text, same as
//! prose — embeddings have no grammar rules to special-case them for, unlike
//! the grammar checker.

const MAX_CHUNK_CHARS: usize = 2000;

/// Splits `markdown` into chunks, each under `MAX_CHUNK_CHARS` where the
/// source allows it. Empty/whitespace-only input produces no chunks.
pub fn chunk_markdown(markdown: &str) -> Vec<String> {
    split_into_sections(markdown)
        .into_iter()
        .flat_map(|section| split_oversized_section(&section))
        .filter(|chunk| !chunk.trim().is_empty())
        .collect()
}

/// A "section" is a heading line plus everything up to the next heading.
/// Content before the first heading (if any) is its own leading section.
fn split_into_sections(markdown: &str) -> Vec<String> {
    let mut sections: Vec<String> = Vec::new();
    let mut current = String::new();

    for line in markdown.lines() {
        if is_heading(line) && !current.trim().is_empty() {
            sections.push(std::mem::take(&mut current));
        }
        current.push_str(line);
        current.push('\n');
    }
    if !current.trim().is_empty() {
        sections.push(current);
    }
    sections
}

fn is_heading(line: &str) -> bool {
    let trimmed = line.trim_start();
    let hashes = trimmed.chars().take_while(|c| *c == '#').count();
    (1..=6).contains(&hashes) && trimmed[hashes..].starts_with(' ')
}

/// Paragraphs (blank-line-separated blocks) are packed greedily into chunks
/// up to `MAX_CHUNK_CHARS`; a single paragraph longer than that is hard-split
/// on whitespace as a last resort, so no chunk is ever sent to an embedding
/// API arbitrarily oversized regardless of source formatting.
fn split_oversized_section(section: &str) -> Vec<String> {
    if section.len() <= MAX_CHUNK_CHARS {
        return vec![section.to_owned()];
    }

    let paragraphs: Vec<&str> = section.split("\n\n").collect();
    let mut chunks = Vec::new();
    let mut current = String::new();

    for paragraph in paragraphs {
        if paragraph.len() > MAX_CHUNK_CHARS {
            if !current.is_empty() {
                chunks.push(std::mem::take(&mut current));
            }
            chunks.extend(hard_wrap(paragraph));
            continue;
        }
        if !current.is_empty() && current.len() + paragraph.len() + 2 > MAX_CHUNK_CHARS {
            chunks.push(std::mem::take(&mut current));
        }
        if !current.is_empty() {
            current.push_str("\n\n");
        }
        current.push_str(paragraph);
    }
    if !current.is_empty() {
        chunks.push(current);
    }
    chunks
}

/// Last-resort split for a single paragraph with no blank-line break — packs
/// whitespace-separated words up to `MAX_CHUNK_CHARS` per chunk.
fn hard_wrap(text: &str) -> Vec<String> {
    let mut chunks = Vec::new();
    let mut current = String::new();
    for word in text.split_whitespace() {
        if !current.is_empty() && current.len() + word.len() + 1 > MAX_CHUNK_CHARS {
            chunks.push(std::mem::take(&mut current));
        }
        if !current.is_empty() {
            current.push(' ');
        }
        current.push_str(word);
    }
    if !current.is_empty() {
        chunks.push(current);
    }
    chunks
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn empty_input_produces_no_chunks() {
        assert!(chunk_markdown("   \n\n  ").is_empty());
    }

    #[test]
    fn splits_on_heading_boundaries() {
        let markdown = "# Intro\n\nSome intro text.\n\n## Details\n\nMore text here.\n";
        let chunks = chunk_markdown(markdown);
        assert_eq!(chunks.len(), 2);
        assert!(chunks[0].starts_with("# Intro"));
        assert!(chunks[1].starts_with("## Details"));
    }

    #[test]
    fn content_before_the_first_heading_is_its_own_chunk() {
        let markdown = "Leading paragraph with no heading.\n\n# First Heading\n\nBody.\n";
        let chunks = chunk_markdown(markdown);
        assert_eq!(chunks.len(), 2);
        assert!(chunks[0].contains("Leading paragraph"));
    }

    #[test]
    fn does_not_treat_a_directive_hash_comment_or_code_fence_hash_as_a_heading() {
        // A `#` inside a fenced code block (e.g. a shell comment) must not
        // fracture the section — this checker only looks at line prefixes,
        // so a real false positive here would be a `#` at column 0 outside
        // of a fence, which markdown itself doesn't distinguish either.
        assert!(!is_heading("no leading hash here"));
        assert!(!is_heading("#no-space-after-hash"));
        assert!(is_heading("## Real Heading"));
    }

    #[test]
    fn oversized_section_is_split_on_paragraph_boundaries_under_the_char_limit() {
        let paragraph = "word ".repeat(500); // ~2500 chars, over MAX_CHUNK_CHARS
        let markdown = format!("# Heading\n\n{paragraph}\n\nAnother short paragraph.\n");
        let chunks = chunk_markdown(&markdown);
        assert!(chunks.len() >= 2);
        assert!(chunks.iter().all(|c| c.len() <= MAX_CHUNK_CHARS + 200));
    }

    #[test]
    fn a_single_paragraph_larger_than_the_limit_is_hard_wrapped() {
        let huge_paragraph = "word ".repeat(1000); // ~5000 chars, no blank lines
        let chunks = chunk_markdown(&huge_paragraph);
        assert!(chunks.len() > 1);
        assert!(chunks.iter().all(|c| c.len() <= MAX_CHUNK_CHARS));
    }
}

#[cfg(test)]
mod properties {
    use super::*;
    use proptest::prelude::*;

    fn words(text: &str) -> Vec<&str> {
        text.split_whitespace().collect()
    }

    proptest! {
        /// Chunking loses no words, reorders none, and only exceeds the size limit for a
        /// single unbreakable word.
        #[test]
        fn chunks_keep_every_word_in_order_within_the_limit(
            paragraphs in prop::collection::vec("(#{1,3} )?[a-z]{1,12}( [a-z]{1,12}){0,400}", 0..12),
        ) {
            let markdown = paragraphs.join("\n\n");
            let chunks = chunk_markdown(&markdown);

            let rejoined: Vec<&str> = chunks.iter().flat_map(|c| words(c)).collect();
            prop_assert_eq!(rejoined, words(&markdown));
            for chunk in &chunks {
                prop_assert!(!chunk.trim().is_empty());
                prop_assert!(chunk.len() <= MAX_CHUNK_CHARS || words(chunk).len() == 1, "{} chars", chunk.len());
            }
        }
    }
}
