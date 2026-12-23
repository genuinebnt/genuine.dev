//! Where an issue stands in the text, which decides whether a rule about sentences can be right there.

use harper_core::Span;

/// The place of an issue in its passage: a paragraph, a heading, a table cell or a label, with a blank line on each side.
pub struct Place {
    /// It opens the passage, where a small letter may carry on from a code block or start a list item.
    pub opens_passage: bool,
    pub opens_sentence: bool,
    /// The passage ends as a sentence does. A heading, a cell or a label is a few words with no grammar to check.
    pub in_sentences: bool,
    /// What follows belongs to the same term: `rust-analyzer`, `get_mut`.
    pub runs_on: bool,
    /// It is the last part of such a term: the `py` of `merge.py`.
    pub ends_a_term: bool,
    /// The passage talks about variables (`i = j + 1`, "n, i and k"), where a lone letter is a name and not a word.
    pub names_variables: bool,
    /// It is one of the two quotes of a setting: `title="Read this"`.
    pub quotes_a_setting: bool,
    /// The word right after the issue, with what a hyphen ties to it.
    pub next_word: String,
}

impl Place {
    pub fn of(source: &[char], span: &Span<char>) -> Self {
        let before = &source[..span.start];
        let before = &before[last_break(before)..];
        let after = &source[span.end..];
        let after = &after[..first_break(after)];

        let passage = &source[span.start - before.len()..span.end + after.len()];
        let opens_passage = before.iter().all(|c| is_wrapping(*c));
        Self {
            opens_passage,
            opens_sentence: opens_passage || ends_a_sentence(before),
            in_sentences: source[span.start..span.end + after.len()]
                .iter()
                .rev()
                .find(|c| !is_wrapping(**c))
                .is_some_and(|c| matches!(c, '.' | '?' | '!' | ':' | ';')),
            runs_on: matches!(after, ['-' | '.' | ':' | '_', next, ..] if !next.is_whitespace()),
            ends_a_term: matches!(before, [.., previous, '.' | ':' | '/' | '_'] if !previous.is_whitespace()),
            names_variables: names_variables(passage),
            quotes_a_setting: opens_a_setting(before) && after.iter().any(is_double_quote)
                || before
                    .iter()
                    .rposition(is_double_quote)
                    .is_some_and(|opening| opens_a_setting(&before[..opening])),
            next_word: after
                .iter()
                .skip_while(|c| c.is_whitespace())
                .take_while(|c| c.is_alphanumeric() || **c == '-')
                .collect(),
        }
    }
}

/// Whether an operator stands between words, or a letter that is no English word stands alone.
fn names_variables(passage: &[char]) -> bool {
    passage.split(|c| c.is_whitespace()).any(|word| {
        let word = word.strip_suffix(&[',']).unwrap_or(word);
        let word = word.strip_suffix(&['.']).unwrap_or(word);
        match word {
            ['=' | '+' | '*'] => true,
            [letter] => letter.is_ascii_lowercase() && !matches!(letter, 'a' | 'i'),
            _ => false,
        }
    })
}

/// Whether a quote right after `before` opens the value of a setting.
fn opens_a_setting(before: &[char]) -> bool {
    matches!(before, [.., name, '='] if !name.is_whitespace())
}

fn is_double_quote(c: &char) -> bool {
    matches!(c, '"' | '“' | '”')
}

/// Where the text after the last blank line begins.
fn last_break(text: &[char]) -> usize {
    text.windows(2)
        .rposition(|pair| pair == ['\n', '\n'])
        .map_or(0, |at| at + 2)
}

fn first_break(text: &[char]) -> usize {
    text.windows(2)
        .position(|pair| pair == ['\n', '\n'])
        .unwrap_or(text.len())
}

/// Spaces, quotes and brackets around a sentence, which are not part of it.
fn is_wrapping(c: char) -> bool {
    c.is_whitespace() || matches!(c, '"' | '“' | '”' | '\'' | '‘' | '’' | '(' | ')')
}

fn ends_a_sentence(text: &[char]) -> bool {
    let end = text
        .iter()
        .rposition(|c| !is_wrapping(*c))
        .map_or(0, |at| at + 1);
    match &text[..end] {
        [.., '?' | '!' | ':'] => true,
        // The full stop of an initial ("S. Hack"), or one inside a word ("genuine.dev"), ends nothing.
        [words @ .., '.'] => {
            let is_initial =
                matches!(words, [letter] | [.., ' ' | '.' | '\n', letter] if letter.is_uppercase());
            !is_initial && end < text.len()
        }
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn place(text: &str, word: &str) -> Place {
        let start = text[..text.find(word).unwrap()].chars().count();
        let source: Vec<char> = text.chars().collect();
        Place::of(&source, &Span::new(start, start + word.chars().count()))
    }

    #[test]
    fn a_sentence_opens_after_a_full_stop_but_not_after_an_initial_or_inside_a_name() {
        assert!(place("It waits. mio wakes it.", "mio").opens_sentence);
        assert!(place("It said \"no.\" Then it left.", "Then").opens_sentence);
        assert!(!place("See S. Hack on this.", "Hack").opens_sentence);
        assert!(!place("It runs on genuine.dev today.", "dev").opens_sentence);
        assert!(!place("It waits for mio.", "mio").opens_sentence);
    }

    #[test]
    fn a_passage_ends_at_a_blank_line() {
        let text = "A heading\n\nwhere it waits.\n\nLast";
        assert!(place(text, "where").opens_passage);
        assert!(place(text, "where").in_sentences);
        assert!(!place(text, "heading").in_sentences);
        assert!(!place(text, "Last").in_sentences);
    }

    #[test]
    fn a_lone_letter_or_an_operator_means_that_variables_are_named() {
        assert!(place("It conflicts with n, i and k.", "with").names_variables);
        assert!(place("Then i = j2 is a move.", "Then").names_variables);
        assert!(!place("Then i found a bug.", "Then").names_variables);
        assert!(!place("The value n.\n\nThen i found it.", "Then").names_variables);
    }

    #[test]
    fn a_setting_has_two_quotes_of_its_own() {
        let quotes = |text: &str| -> Vec<bool> {
            let source: Vec<char> = text.chars().collect();
            (0..source.len())
                .filter(|at| source[*at] == '"')
                .map(|at| Place::of(&source, &Span::new(at, at + 1)).quotes_a_setting)
                .collect()
        };
        assert_eq!(quotes("Set title=\"Read this\" on it."), [true, true]);
        assert_eq!(quotes("Set title=\"Read this on it."), [false]);
        assert_eq!(
            quotes("Set title=\"Hi\" and say \"hi."),
            [true, true, false]
        );
        assert_eq!(quotes("They said \"hi to me."), [false]);
    }

    #[test]
    fn the_end_of_a_file_name_belongs_to_it() {
        assert!(place("Full source of merge.py", "py").ends_a_term);
        assert!(!place("It merges. py", "py").ends_a_term);
    }

    #[test]
    fn a_term_runs_on_over_a_hyphen_or_a_dot() {
        assert!(place("It waits. rust-analyzer reads it.", "rust").runs_on);
        assert!(!place("It waits. rust. Then", "rust").runs_on);
    }
}
