//! Where one page names another without linking it (AGENT-PLAN §34 W5): the words a page is known by, a whole-word
//! search for them, and a stretch of the text around a hit that occurs once, so an edit can be aimed at exactly it.
//!
//! The editor's own check (`lib/editor/linkSuggestions.ts`) follows the same rules.

use std::ops::Range;

/// Titles shorter than this are common words as often as they are names.
const MIN_NAME_CHARS: usize = 6;
/// A lead term of one word (`Traits, generics and trait objects`) is too common to link on sight, and one longer than
/// four is a sentence, not a name.
const LEAD_WORDS: std::ops::RangeInclusive<usize> = 2..=4;

/// The words a page is known by: its title, and the term it leads with (`Hazard pointers, drawn` is about hazard
/// pointers).
pub fn page_names(title: &str) -> Vec<&str> {
    let full = title.trim();
    let lead = full
        .split([',', ':', '–', '—'])
        .next()
        .and_then(|head| head.split(" - ").next())
        .unwrap_or_default()
        .trim();
    let mut names = Vec::new();
    if full.chars().count() >= MIN_NAME_CHARS {
        names.push(full);
    }
    if lead != full
        && lead.chars().count() >= MIN_NAME_CHARS
        && LEAD_WORDS.contains(&lead.split_whitespace().count())
    {
        names.push(lead);
    }
    names
}

/// The first place `name` stands in `text` as whole words, any case.
pub fn find_name(text: &str, name: &str) -> Option<Range<usize>> {
    let wanted: Vec<char> = name.chars().flat_map(char::to_lowercase).collect();
    if wanted.is_empty() {
        return None;
    }
    let mut before: Option<char> = None;
    for (start, first) in text.char_indices() {
        if !before.is_some_and(char::is_alphanumeric) {
            let mut matched = 0;
            let mut end = start;
            for (offset, ch) in text[start..].char_indices() {
                if matched == wanted.len() {
                    break;
                }
                let lower: Vec<char> = ch.to_lowercase().collect();
                if !wanted[matched..].starts_with(&lower) {
                    break;
                }
                matched += lower.len();
                end = start + offset + ch.len_utf8();
            }
            if matched == wanted.len()
                && !text[end..]
                    .chars()
                    .next()
                    .is_some_and(char::is_alphanumeric)
            {
                return Some(start..end);
            }
        }
        before = Some(first);
    }
    None
}

/// The shortest stretch of `run` holding `hit`, grown a word at a time on each side, that `is_unique` accepts; `None`
/// when even the whole run is found elsewhere too.
pub fn unique_quote(
    run: &str,
    hit: Range<usize>,
    is_unique: impl Fn(&str) -> bool,
) -> Option<&str> {
    let (mut start, mut end) = (hit.start, hit.end);
    loop {
        let quote = &run[start..end];
        if is_unique(quote) {
            return Some(quote);
        }
        if start == 0 && end == run.len() {
            return None;
        }
        // Back over the spaces before the quote, then over the word before them.
        let head = run[..start].trim_end();
        start = head.rfind(char::is_whitespace).map_or(0, |at| {
            at + head[at..].chars().next().map_or(1, char::len_utf8)
        });
        let tail = &run[end..];
        let skipped = tail.len() - tail.trim_start().len();
        let word = &tail[skipped..];
        end += skipped + word.find(char::is_whitespace).unwrap_or(word.len());
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_page_is_known_by_its_title_and_the_term_it_leads_with() {
        assert_eq!(
            page_names("Hazard pointers, drawn"),
            ["Hazard pointers, drawn", "Hazard pointers"]
        );
        assert_eq!(page_names("Memory ordering"), ["Memory ordering"]);
        assert_eq!(
            page_names("Traits, generics and trait objects"),
            ["Traits, generics and trait objects"]
        );
        assert!(page_names("Rust").is_empty());
    }

    #[test]
    fn a_name_is_found_as_whole_words_in_any_case() {
        let text = "Readers keep Hazard Pointers, not hazard pointersish ones.";
        let hit = find_name(text, "hazard pointers").expect("found");
        assert_eq!(&text[hit], "Hazard Pointers");
        assert!(find_name("unhazard pointers", "hazard pointers").is_none());
        assert!(find_name("Éclair memory", "éclair memory").is_some());
    }

    #[test]
    fn a_quote_grows_until_it_occurs_once() {
        let body = "Keep epochs here. Later, the epochs wait.";
        let run = "Later, the epochs wait.";
        let hit = find_name(run, "epochs").expect("found");

        let quote = unique_quote(run, hit.clone(), |quote| body.matches(quote).count() == 1);
        assert_eq!(quote, Some("the epochs wait."));
        assert_eq!(unique_quote(run, hit, |_| false), None);
    }
}
