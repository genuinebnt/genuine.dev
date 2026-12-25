//! How much of a draft a model is shown, and in what form.

use std::borrow::Cow;

use render::catalogue;

use crate::domain::block_ops;

/// How much of a draft goes along with a request for help with it, in characters. The assistant sends it again at every step and
/// can read on (`docs.read_section`); a small task in the editor needs the draft only as background.
pub const SHOWN: usize = 20_000;
/// How much the writer of a new section is shown of what stands before it: all of a deep article. It is asked once, cannot read
/// on, and what it has not seen it says again or contradicts.
pub const SHOWN_FOR_A_SECTION: usize = 40_000;

/// A draft in at most `room` characters: the start (title, opening, voice), every heading of what is left out, and the end. A post
/// of a 24-minute read is over 30,000 characters. No model chooses what is kept, so a free key is not spent on it.
pub fn fit_draft(draft: &str, room: usize) -> Cow<'_, str> {
    if draft.chars().count() <= room {
        return draft.into();
    }
    // Shares of twenty: nine for the start, seven for the end, three for the headings and one for the words between them.
    let share = room / 20;
    let head = start_of(draft, share * 9);
    let tail = end_of(draft, share * 7);
    let line_at = |byte: usize| draft[..byte].matches('\n').count() + 1;
    let (cut_from, cut_to) = (line_at(head.len()), line_at(draft.len() - tail.len()));
    let (_, mut left_out) = block_ops::outline(draft);
    left_out.retain(|section| section.line > cut_from && section.line <= cut_to);
    let headings: String = left_out
        .iter()
        .map(|section| {
            format!(
                "{} {}\n",
                "#".repeat(usize::from(section.level)),
                section.title
            )
        })
        .collect();
    let headings = start_of(&headings, share * 3);
    // The end begins inside a section whose heading was left out: unnamed, its words are taken for another section's.
    let inside = left_out
        .last()
        .map(|section| format!(", inside “{}”", section.title))
        .unwrap_or_default();
    format!(
        "{head}\n\n[… the middle of the draft is left out. Its headings:]\n{headings}\n[… the draft continues{inside}:]\n\n{tail}"
    )
    .into()
}

/// The end of `text`, at most `max` characters, cut on a character boundary.
pub fn end_of(text: &str, max: usize) -> &str {
    let total = text.chars().count();
    if total <= max {
        return text;
    }
    let start = text
        .char_indices()
        .nth(total - max)
        .map_or(0, |(index, _)| index);
    &text[start..]
}

/// The start of `text`, at most `max` characters, cut on a character boundary.
pub fn start_of(text: &str, max: usize) -> &str {
    text.char_indices()
        .nth(max)
        .map_or(text, |(end, _)| &text[..end])
}

/// The headings of a draft as a list, indented by level.
pub fn headings(draft: &str) -> String {
    let (_, sections) = block_ops::outline(draft);
    sections
        .iter()
        .map(|section| {
            let indent = usize::from(section.level).saturating_sub(1);
            format!("{}- {}", "  ".repeat(indent), section.title)
        })
        .collect::<Vec<_>>()
        .join("\n")
}

/// Names of the site's blocks that open in `markdown`, in the order they are first used.
pub fn blocks_in(markdown: &str) -> Vec<String> {
    let mut found: Vec<String> = Vec::new();
    for line in markdown.lines() {
        let Some(rest) = line.trim_start().strip_prefix(":::") else {
            continue;
        };
        let name: String = rest
            .chars()
            .take_while(|c| c.is_ascii_lowercase() || *c == '-')
            .collect();
        if let Some(spec) = catalogue::find(&name)
            && !found.iter().any(|seen| seen == spec.name)
        {
            found.push(spec.name.to_owned());
        }
    }
    found
}

/// `markdown` with every drawn figure as what it says it shows: the source of one is thousands of characters that tell the
/// writer of the next section nothing more.
pub fn told_in_words(markdown: &str) -> String {
    let mut told = String::with_capacity(markdown.len());
    let mut rest = markdown;
    while let Some((before, drawing, after)) = rest.split_once("<svg").and_then(|(before, from)| {
        let (drawing, after) = from.split_once("</svg>")?;
        Some((before, drawing, after))
    }) {
        let says: String = ["title", "desc"]
            .iter()
            .filter_map(|tag| {
                let (_, from) = drawing.split_once(&format!("<{tag}>"))?;
                Some(format!(
                    ": {}",
                    from.split_once(&format!("</{tag}>"))?.0.trim()
                ))
            })
            .collect();
        told.push_str(before);
        told.push_str(&format!("(a drawing{says})"));
        rest = after;
    }
    told.push_str(rest);
    told
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_long_draft_keeps_its_start_its_headings_and_its_end() {
        let long = format!(
            "# Title\n\nintro\n\n{}\n\n## Hidden heading\n\n{}\n\n## Conclusion\n\nthe ending",
            "word ".repeat(4_000),
            "more ".repeat(6_000),
        );
        let fitted = fit_draft(&long, SHOWN);
        assert!(fitted.chars().count() <= SHOWN);
        assert!(fitted.starts_with("# Title"));
        assert!(fitted.contains("## Hidden heading"));
        assert!(fitted.contains("the draft continues, inside “Hidden heading”:"));
        assert!(fitted.ends_with("the ending"));
        assert_eq!(fit_draft("short", SHOWN), "short");
    }

    #[test]
    fn text_is_cut_between_characters() {
        assert_eq!(end_of("héllo wörld", 5), "wörld");
        assert_eq!(end_of("short", 80), "short");
        assert_eq!(start_of("héllo wörld", 5), "héllo");
        assert_eq!(start_of("", 3), "");
    }

    #[test]
    fn headings_are_listed_by_level_without_those_inside_code() {
        let draft = "# Title\n\n```md\n# not one\n```\n\n## Setup\n\n### Detail\n";

        assert_eq!(headings(draft), "- Title\n  - Setup\n    - Detail");
    }

    #[test]
    fn blocks_are_named_once_in_the_order_they_are_used() {
        let markdown =
            ":::callout tip\nA\n:::\n\n:::tabs\n:::\n\n:::callout info\nB\n:::\n\n:::nonsuch\n:::";

        assert_eq!(blocks_in(markdown), ["callout", "tabs"]);
    }

    #[test]
    fn a_drawing_is_told_by_what_it_says_it_shows() {
        let text = "Before.\n<svg viewBox=\"0 0 9 9\"><title>A wheel</title><desc>Eight slots.</desc><g/></svg>\nAfter <svg><g/></svg>";

        assert_eq!(
            told_in_words(text),
            "Before.\n(a drawing: A wheel: Eight slots.)\nAfter (a drawing)"
        );
        assert_eq!(told_in_words("<svg never closed"), "<svg never closed");
    }
}
