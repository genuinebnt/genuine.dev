//! Which unknown words are not mistakes: the shapes and forms of technical English that a general dictionary lacks.
//!
//! Harper marks every word it cannot look up. On a post about systems that is mostly names, units, British spelling and
//! terms of the trade, so an unknown word is held against what such words look like before it is called a typo. Each rule
//! here accepts a form, never a guess about closeness: a common misspelling (`occured`, `runing`, `everytime`) must stay
//! marked, and `tests/grammar_corpus/mistakes.txt` holds it to that.

use std::collections::HashSet;
use std::sync::LazyLock;

use harper_core::DictWordMetadata;
use harper_core::spell::Dictionary;

/// Terms of the trade, one per line, in the form they are written. Their plurals and possessives follow by rule.
static SOFTWARE_WORDS: LazyLock<Vec<&'static str>> = LazyLock::new(|| {
    include_str!("software_words.txt")
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty() && !line.starts_with('#'))
        .collect()
});

static SOFTWARE_WORDS_LOWERCASE: LazyLock<HashSet<String>> = LazyLock::new(|| {
    SOFTWARE_WORDS
        .iter()
        .map(|word| word.to_lowercase())
        .collect()
});

pub fn software_words() -> &'static [&'static str] {
    &SOFTWARE_WORDS
}

/// The shortest part a word may be taken apart into; shorter ones turn typos into words (`un` + `till`).
const SHORTEST_STEM: usize = 4;
const SHORTEST_PREFIXED_STEM: usize = 5;

const PREFIXES: [&str; 14] = [
    "re", "un", "non", "sub", "multi", "micro", "pre", "auto", "inter", "over", "de", "mis", "co",
    "meta",
];

/// The dictionary's view of a word, with the forms it does not list.
pub struct Vocabulary<'a, D: Dictionary> {
    dictionary: &'a D,
    /// Words the text capitalizes in the middle of a sentence, so that a sentence may open with one of them too.
    names: HashSet<String>,
}

impl<'a, D: Dictionary> Vocabulary<'a, D> {
    /// `mid_sentence` holds the unlisted words of the text that stand where only a name is capitalized.
    pub fn new(dictionary: &'a D, mid_sentence: impl Iterator<Item = String>) -> Self {
        Self {
            dictionary,
            names: mid_sentence
                .map(|word| bare(&word).to_owned())
                .filter(|word| word.starts_with(char::is_uppercase))
                .collect(),
        }
    }

    /// Whether `word`, which the dictionary does not list as typed, is still a word.
    pub fn accepts(&self, word: &str) -> bool {
        let word = bare(word);
        looks_like_identifier(word)
            || self.names.contains(word)
            || word
                .split('-')
                .all(|part| self.is_formed(&part.to_lowercase()))
    }

    fn is_formed(&self, word: &str) -> bool {
        self.is_known(word)
            || self.is_inflected(word)
            || self.is_prefixed(word)
            || self.is_compound(word)
    }

    /// Listed in any English dialect, or a term of the trade, or the British form of a listed word.
    fn is_known(&self, word: &str) -> bool {
        self.dictionary.contains_word_str(word)
            || SOFTWARE_WORDS_LOWERCASE.contains(word)
            || american_form(word).is_some_and(|form| self.dictionary.contains_word_str(&form))
    }

    /// A plural of a known word, someone or something that does it (`waker`, `dominator`), what can be done (`tunable`)
    /// a quality (`disjointness`) or a lack (`lockless`).
    fn is_inflected(&self, word: &str) -> bool {
        let singular = word
            .strip_suffix("ies")
            .map(|stem| format!("{stem}y"))
            .or_else(|| word.strip_suffix('s').map(str::to_owned))
            .filter(|singular| !singular.ends_with('s'));
        if let Some(singular) = singular
            && singular.len() >= SHORTEST_STEM
            && (self.is_known(&singular) || self.is_agent(&singular) || self.is_prefixed(&singular))
        {
            return true;
        }
        self.is_agent(word)
            || ["ness", "less"]
                .iter()
                .filter_map(|suffix| word.strip_suffix(suffix))
                .any(|stem| {
                    stem.len() >= SHORTEST_STEM && !stem.ends_with('y') && self.is_known(stem)
                })
    }

    fn is_agent(&self, word: &str) -> bool {
        ["er", "or", "able", "ability"]
            .iter()
            .filter_map(|suffix| word.strip_suffix(suffix))
            .any(|stem| {
                stem.len() >= SHORTEST_STEM - 1
                    && !self.wants_a_double_letter(stem)
                    && [stem.to_owned(), format!("{stem}e")]
                        .iter()
                        .any(|verb| self.is_known(verb) && self.is(verb, DictWordMetadata::is_verb))
            })
    }

    /// `run` + `er` is `runner`: one that lacks its second letter is a typo, not a new word.
    fn wants_a_double_letter(&self, stem: &str) -> bool {
        stem.chars().last().is_some_and(|last| {
            ["ed", "ing", "er"].iter().any(|suffix| {
                self.dictionary
                    .contains_word_str(&format!("{stem}{last}{suffix}"))
            })
        })
    }

    fn is_prefixed(&self, word: &str) -> bool {
        PREFIXES
            .iter()
            .filter_map(|prefix| word.strip_prefix(prefix))
            .any(|stem| {
                stem.len() >= SHORTEST_PREFIXED_STEM && (self.is_known(stem) || self.is_agent(stem))
            })
    }

    /// Two nouns written as one (`keyspace`, `middlebox`). Not any two words: `eachother` is a typo.
    fn is_compound(&self, word: &str) -> bool {
        (SHORTEST_STEM..(word.len() + 1).saturating_sub(SHORTEST_STEM))
            .filter(|at| word.is_char_boundary(*at))
            .any(|at| {
                let (first, second) = word.split_at(at);
                [first, second].iter().all(|part| {
                    self.is(part, |meta| {
                        meta.is_noun()
                            && !meta.is_pronoun()
                            && !meta.is_determiner()
                            && !meta.is_adverb()
                            && !meta.is_conjunction()
                    })
                })
            })
    }

    fn is(&self, word: &str, holds: impl Fn(&DictWordMetadata) -> bool) -> bool {
        self.dictionary
            .get_word_metadata_str(word)
            .is_some_and(|meta| holds(&meta))
    }
}

/// A word without its possessive ending, or the full stop of an initial.
fn bare(word: &str) -> &str {
    let word = word.trim_end_matches('.');
    ["'s", "’s", "'", "’"]
        .iter()
        .find_map(|suffix| word.strip_suffix(suffix))
        .unwrap_or(word)
}

/// An identifier or a term of the trade, as it is written.
pub fn is_term(word: &str) -> bool {
    looks_like_identifier(word) || SOFTWARE_WORDS.contains(&word)
}

/// The shape of an acronym or a code identifier: a digit, a capital after the first letter (`InnoDB`, `eBPF`, `TTLs`), or a
/// single letter.
fn looks_like_identifier(word: &str) -> bool {
    let letters = word.chars().filter(|c| c.is_alphabetic()).count();
    letters < 2
        || word.chars().any(|c| c.is_ascii_digit() || c == '_')
        || word.chars().skip(1).any(char::is_uppercase)
}

/// The American spelling of a British form Harper may lack: `rematerialises`, `colourable`, `modelled`.
fn american_form(word: &str) -> Option<String> {
    const ENDINGS: [(&str, &str); 9] = [
        ("ise", "ize"),
        ("ises", "izes"),
        ("ised", "ized"),
        ("ising", "izing"),
        ("iser", "izer"),
        ("isation", "ization"),
        ("isations", "izations"),
        ("yse", "yze"),
        ("ysed", "yzed"),
    ];
    ENDINGS
        .iter()
        .find_map(|(british, american)| {
            word.strip_suffix(british)
                .map(|stem| format!("{stem}{american}"))
        })
        .or_else(|| word.contains("our").then(|| word.replacen("our", "or", 1)))
}
