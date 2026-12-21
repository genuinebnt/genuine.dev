//! The shape of a document's Markdown: how long its longest paragraph runs, whether its headings skip a level, and how
//! many of its sections are still thin. Read from the source text, so drafts count too, with no render and no model.

/// A section with fewer words than this is still a stub.
const THIN_SECTION_WORDS: usize = 40;

/// A heading that skipped a level: an `h2` followed by an `h4`.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct HeadingJump {
    pub heading: String,
    pub from_level: u8,
    pub to_level: u8,
}

/// What the detectors ask about a document's text.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Shape {
    pub longest_paragraph_words: usize,
    /// The first words of that paragraph, to find it by.
    pub longest_paragraph_start: String,
    pub heading_jump: Option<HeadingJump>,
    /// Sections that hold text of their own: a heading followed straight by a deeper one is not counted.
    pub sections: usize,
    pub thin_sections: usize,
}

fn heading_of(line: &str) -> Option<(u8, &str)> {
    let hashes = line.bytes().take_while(|byte| *byte == b'#').count();
    let rest = line[hashes..].strip_prefix(' ')?;
    (1..=6)
        .contains(&hashes)
        .then(|| (hashes as u8, rest.trim()))
}

/// Lines that are structure rather than prose: lists, quotes, tables, raw HTML, directive fences, images.
fn is_prose(line: &str) -> bool {
    let first = line.trim_start().chars().next();
    let numbered = line
        .trim_start()
        .split_once(['.', ')'])
        .is_some_and(|(number, rest)| {
            !number.is_empty()
                && number.bytes().all(|b| b.is_ascii_digit())
                && rest.starts_with(' ')
        });
    !numbered
        && !line.trim_start().starts_with(":::")
        && !matches!(first, Some('-' | '*' | '+' | '>' | '|' | '<' | '!' | '#'))
}

/// Reads `markdown` once, line by line, skipping fenced code.
pub fn shape(markdown: &str) -> Shape {
    let mut result = Shape::default();
    let mut fence: Option<&str> = None;
    let mut paragraph: Vec<&str> = Vec::new();
    let mut previous_level = 1u8;
    // The section being read: whether it has a heading, its words, and whether a deeper heading came straight after.
    let mut section_words = 0usize;
    let mut in_section = false;
    let mut section_is_leaf = true;

    let close_paragraph =
        |paragraph: &mut Vec<&str>, section_words: &mut usize, result: &mut Shape| {
            if paragraph.is_empty() {
                return;
            }
            let words: usize = paragraph
                .iter()
                .map(|line| line.split_whitespace().count())
                .sum();
            *section_words += words;
            if words > result.longest_paragraph_words {
                result.longest_paragraph_words = words;
                result.longest_paragraph_start = paragraph
                    .iter()
                    .flat_map(|line| line.split_whitespace())
                    .take(6)
                    .collect::<Vec<_>>()
                    .join(" ");
            }
            paragraph.clear();
        };
    let finish_section = |in_section: bool, leaf: bool, words: usize, result: &mut Shape| {
        if in_section && leaf {
            result.sections += 1;
            if words < THIN_SECTION_WORDS {
                result.thin_sections += 1;
            }
        }
    };

    for line in markdown.lines() {
        let trimmed = line.trim_start();
        if let Some(marker) = fence {
            if trimmed.starts_with(marker) {
                fence = None;
            }
            continue;
        }
        if let Some(marker) = ["```", "~~~"]
            .into_iter()
            .find(|marker| trimmed.starts_with(marker))
        {
            close_paragraph(&mut paragraph, &mut section_words, &mut result);
            fence = Some(marker);
            continue;
        }
        if trimmed.is_empty() {
            close_paragraph(&mut paragraph, &mut section_words, &mut result);
            continue;
        }
        if let Some((level, text)) = heading_of(line) {
            close_paragraph(&mut paragraph, &mut section_words, &mut result);
            if level >= 2 {
                if level > previous_level + 1 && result.heading_jump.is_none() {
                    result.heading_jump = Some(HeadingJump {
                        heading: text.to_owned(),
                        from_level: previous_level,
                        to_level: level,
                    });
                }
                // A heading right after another is a parent: only the one that has text under it is a section.
                if in_section && section_words == 0 {
                    section_is_leaf = false;
                }
                finish_section(in_section, section_is_leaf, section_words, &mut result);
                in_section = true;
                section_is_leaf = true;
                section_words = 0;
                previous_level = level;
            }
            continue;
        }
        if is_prose(line) {
            paragraph.push(line);
        } else {
            close_paragraph(&mut paragraph, &mut section_words, &mut result);
            // A list or table is content, so a section made of one is not a stub.
            if in_section && !trimmed.starts_with(":::") {
                section_words += trimmed.split_whitespace().count();
            }
        }
    }
    close_paragraph(&mut paragraph, &mut section_words, &mut result);
    finish_section(in_section, section_is_leaf, section_words, &mut result);
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_longest_paragraph_is_found_and_code_is_not_prose() {
        let words = vec!["word"; 30].join(" ");
        let text = format!(
            "Short one.\n\n{words}\nmore {words}\n\n```rust\nfn main() {{ {words} }}\n```\n"
        );
        let found = shape(&text);
        assert_eq!(found.longest_paragraph_words, 61);
        assert!(found.longest_paragraph_start.starts_with("word word"));
    }

    #[test]
    fn a_heading_that_skips_a_level_is_named_once() {
        let found = shape("## One\n\ntext\n\n#### Skipped\n\ntext\n\n###### Again\n");
        let jump = found.heading_jump.unwrap();
        assert_eq!((jump.from_level, jump.to_level), (2, 4));
        assert_eq!(jump.heading, "Skipped");
        assert!(
            shape("## One\n\n### Two\n\n## Three\n")
                .heading_jump
                .is_none()
        );
    }

    #[test]
    fn a_stub_section_counts_but_a_parent_with_children_does_not() {
        let body = vec!["word"; 60].join(" ");
        let text = format!(
            "## Parent\n\n### Child one\n\n{body}\n\n### Child two\n\nTODO\n\n## Done\n\n{body}\n\n## Empty\n"
        );
        let found = shape(&text);
        assert_eq!(found.sections, 4);
        assert_eq!(found.thin_sections, 2);
    }

    #[test]
    fn lists_and_tables_are_text_a_section_has_but_not_paragraphs() {
        let items = (0..20)
            .map(|n| format!("- item number {n} with words"))
            .collect::<Vec<_>>()
            .join("\n");
        let found = shape(&format!("## Steps\n\n{items}\n"));
        assert_eq!(found.thin_sections, 0);
        assert_eq!(found.longest_paragraph_words, 0);
    }
}
