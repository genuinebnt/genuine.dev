//! The author's measured voice and the style sheet proposed from it (docs/AGENT-PLAN.md §44, §48; board A12). The measuring is
//! plain code over the posts' prose: no model, nothing sent anywhere, and only numbers and short word lists come out, never
//! passages. A claim is made only when enough posts support it, and each line of the proposed sheet says how many.

use std::collections::BTreeMap;

use serde::Serialize;
use sqlx::PgPool;

use crate::cpu;
use crate::error::AppError;

/// Fewer posts than this is an anecdote, not a voice.
pub const MIN_POSTS: usize = 3;
/// The newest posts read in one pass.
const MAX_POSTS: i64 = 60;
/// A spelling or an avoided word is only called a habit when the sample has this much prose.
const MIN_WORDS_FOR_HABITS: usize = 3_000;
/// A hyphenated term needs this many uses before it is called a habit.
const MIN_TERM_USES: usize = 3;
const MAX_TERMS: usize = 5;
const MAX_NEVER: usize = 4;
/// How many posts the opening habit must hold in to be stated.
const OPENING_SHARE: f64 = 0.6;

/// Padding words and phrases an author may simply never use. Matched as whole words in the lower-cased prose.
const AVOIDABLE: [&str; 12] = [
    "leverage",
    "utilize",
    "in order to",
    "delve",
    "just",
    "simply",
    "obviously",
    "basically",
    "actually",
    "really",
    "very",
    "of course",
];

const HEDGES: [&str; 11] = [
    "just",
    "simply",
    "obviously",
    "clearly",
    "basically",
    "actually",
    "really",
    "very",
    "quite",
    "merely",
    "trivially",
];

const FIRST_PERSON: [&str; 12] = [
    "i", "i'm", "i've", "i'll", "i'd", "me", "my", "mine", "we", "we're", "we've", "our",
];

/// A usual range: the middle half of the sentences.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Spread {
    pub low: usize,
    pub middle: usize,
    pub high: usize,
}

/// A term the author always writes one way, with the number of posts that use it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Term {
    pub word: String,
    pub posts: usize,
}

/// One line of the proposed sheet and what it rests on.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Line {
    pub text: String,
    pub evidence: String,
}

/// What reading the posts found.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Voice {
    pub posts: usize,
    pub words: usize,
    /// Fewer than `MIN_POSTS`: nothing below is claimed.
    pub too_few: bool,
    pub sentence: Option<Spread>,
    /// Percent of words that are first-person pronouns.
    pub first_person_percent: f64,
    /// Percent of words that are padding hedges.
    pub hedge_percent: f64,
    pub spelled_one_way: Vec<Term>,
    pub never_written: Vec<String>,
    /// Posts that put code in front of the fourth paragraph.
    pub code_early_posts: usize,
    pub lines: Vec<Line>,
}

/// The prose paragraphs of a Markdown post: no code fences, directive lines, headings, tables or HTML.
fn prose(markdown: &str) -> Vec<String> {
    let mut paragraphs = Vec::new();
    let mut current: Vec<&str> = Vec::new();
    let mut fenced = false;
    let flush = |current: &mut Vec<&str>, paragraphs: &mut Vec<String>| {
        if !current.is_empty() {
            paragraphs.push(current.join(" "));
            current.clear();
        }
    };
    for line in markdown.lines() {
        let trimmed = line.trim();
        if trimmed.starts_with("```") || trimmed.starts_with("~~~") {
            fenced = !fenced;
            flush(&mut current, &mut paragraphs);
            continue;
        }
        if fenced {
            continue;
        }
        let skipped = trimmed.starts_with(':')
            || trimmed.starts_with('#')
            || trimmed.starts_with('|')
            || trimmed.starts_with('<')
            || trimmed.starts_with("---");
        if trimmed.is_empty() || skipped {
            flush(&mut current, &mut paragraphs);
        } else {
            current.push(trimmed);
        }
    }
    flush(&mut current, &mut paragraphs);
    paragraphs
}

/// Words of a paragraph, lower-cased: letters and digits, with `'` and `-` kept inside a word.
fn words(text: &str) -> Vec<String> {
    let mut out = Vec::new();
    let mut current = String::new();
    let chars: Vec<char> = text.chars().collect();
    for (place, &c) in chars.iter().enumerate() {
        let inside = (c == '\'' || c == '’' || c == '-')
            && !current.is_empty()
            && chars.get(place + 1).is_some_and(|n| n.is_alphanumeric());
        if c.is_alphanumeric() || inside {
            current.extend(c.to_lowercase().map(|l| if l == '’' { '\'' } else { l }));
        } else if !current.is_empty() {
            out.push(std::mem::take(&mut current));
        }
    }
    if !current.is_empty() {
        out.push(current);
    }
    out
}

/// Words per sentence in a paragraph. A full stop after a common abbreviation does not end one.
fn sentence_lengths(paragraph: &str) -> Vec<usize> {
    let cleaned = paragraph
        .replace("e.g.", "eg")
        .replace("i.e.", "ie")
        .replace("etc.", "etc")
        .replace("vs.", "vs");
    let mut lengths = Vec::new();
    let mut sentence = String::new();
    let chars: Vec<char> = cleaned.chars().collect();
    for (place, &c) in chars.iter().enumerate() {
        sentence.push(c);
        let ends = matches!(c, '.' | '!' | '?')
            && chars.get(place + 1).is_none_or(|next| next.is_whitespace());
        if ends {
            let n = words(&sentence).len();
            if n > 0 {
                lengths.push(n);
            }
            sentence.clear();
        }
    }
    let n = words(&sentence).len();
    if n > 0 {
        lengths.push(n);
    }
    lengths
}

/// How many times `phrase` occurs as whole words in `text`; both are lower case with single spaces.
fn occurrences(text: &str, phrase: &str) -> usize {
    let padded = format!(" {text} ");
    let needle = format!(" {phrase} ");
    // Overlap cannot happen for a phrase padded with spaces unless it is a repeat, which is counted as one run.
    padded.matches(&needle).count()
}

fn percentile(sorted: &[usize], numerator: usize, denominator: usize) -> usize {
    sorted[(sorted.len() - 1) * numerator / denominator]
}

/// Whether code comes before the fourth paragraph of prose.
fn code_early(markdown: &str) -> bool {
    let mut paragraphs = 0usize;
    let mut in_paragraph = false;
    for line in markdown.lines() {
        let trimmed = line.trim();
        if trimmed.starts_with("```") || trimmed.starts_with("~~~") {
            return paragraphs <= 3;
        }
        let text = !(trimmed.is_empty()
            || trimmed.starts_with('#')
            || trimmed.starts_with(':')
            || trimmed.starts_with('|')
            || trimmed.starts_with('<'));
        if text && !in_paragraph {
            paragraphs += 1;
        }
        in_paragraph = text;
    }
    false
}

/// Reads `posts` (their Markdown) and describes how they are written.
pub fn measure(posts: &[&str]) -> Voice {
    let mut lengths: Vec<usize> = Vec::new();
    let mut total = 0usize;
    let (mut first_person, mut hedges) = (0usize, 0usize);
    let mut all_prose = String::new();
    let mut hyphenated: BTreeMap<String, (usize, usize)> = BTreeMap::new();
    let mut tokens_seen: BTreeMap<String, usize> = BTreeMap::new();
    let mut code_early_posts = 0usize;

    for markdown in posts {
        if code_early(markdown) {
            code_early_posts += 1;
        }
        let mut in_this_post: Vec<String> = Vec::new();
        for paragraph in prose(markdown) {
            lengths.extend(sentence_lengths(&paragraph));
            let tokens = words(&paragraph);
            total += tokens.len();
            first_person += tokens
                .iter()
                .filter(|t| FIRST_PERSON.contains(&t.as_str()))
                .count();
            hedges += tokens
                .iter()
                .filter(|t| HEDGES.contains(&t.as_str()))
                .count();
            for token in &tokens {
                *tokens_seen.entry(token.clone()).or_default() += 1;
                let mut parts = token.split('-');
                if let (Some(a), Some(b), None) = (parts.next(), parts.next(), parts.next())
                    && a.chars().count() >= 2
                    && b.chars().count() >= 2
                    && a.chars().all(char::is_alphabetic)
                    && b.chars().all(char::is_alphabetic)
                {
                    hyphenated.entry(token.clone()).or_default().0 += 1;
                    if !in_this_post.contains(token) {
                        in_this_post.push(token.clone());
                        hyphenated.entry(token.clone()).or_default().1 += 1;
                    }
                }
            }
            all_prose.push_str(&tokens.join(" "));
            all_prose.push(' ');
        }
    }

    let too_few = posts.len() < MIN_POSTS || lengths.is_empty();
    let percent = |n: usize| {
        if total == 0 {
            0.0
        } else {
            ((n as f64 / total as f64) * 1000.0).round() / 10.0
        }
    };
    let mut voice = Voice {
        posts: posts.len(),
        words: total,
        too_few,
        sentence: None,
        first_person_percent: percent(first_person),
        hedge_percent: percent(hedges),
        spelled_one_way: Vec::new(),
        never_written: Vec::new(),
        code_early_posts,
        lines: Vec::new(),
    };
    if too_few {
        return voice;
    }

    lengths.sort_unstable();
    voice.sentence = Some(Spread {
        low: percentile(&lengths, 1, 4),
        middle: percentile(&lengths, 1, 2),
        high: percentile(&lengths, 3, 4),
    });

    if total >= MIN_WORDS_FOR_HABITS {
        let mut terms: Vec<Term> = hyphenated
            .into_iter()
            .filter(|(word, (uses, _))| {
                let closed = word.replace('-', "");
                let spaced = word.replace('-', " ");
                *uses >= MIN_TERM_USES
                    && !tokens_seen.contains_key(&closed)
                    && occurrences(&all_prose, &spaced) == 0
            })
            .map(|(word, (_, in_posts))| Term {
                word,
                posts: in_posts,
            })
            .collect();
        terms.sort_by(|a, b| b.posts.cmp(&a.posts).then_with(|| a.word.cmp(&b.word)));
        terms.truncate(MAX_TERMS);
        voice.spelled_one_way = terms;

        voice.never_written = AVOIDABLE
            .iter()
            .filter(|phrase| occurrences(&all_prose, phrase) == 0)
            .take(MAX_NEVER)
            .map(|phrase| (*phrase).to_owned())
            .collect();
    }
    voice.lines = sheet_lines(&voice);
    voice
}

/// The lines of a sheet the measurements support, each with its evidence.
fn sheet_lines(voice: &Voice) -> Vec<Line> {
    let mut lines = Vec::new();
    let of = |n: usize| format!("{n} of {}", voice.posts);
    if voice.first_person_percent >= 1.0 {
        lines.push(Line {
            text: "Write in the first person.".to_owned(),
            evidence: format!("{}% of words", voice.first_person_percent),
        });
    } else if voice.first_person_percent <= 0.2 {
        lines.push(Line {
            text: "Avoid the first person.".to_owned(),
            evidence: format!("{}% of words", voice.first_person_percent),
        });
    }
    if let Some(spread) = &voice.sentence {
        lines.push(Line {
            text: format!(
                "Sentences run about {} words, mostly {} to {}.",
                spread.middle, spread.low, spread.high
            ),
            evidence: format!("{} posts", voice.posts),
        });
    }
    if voice.hedge_percent <= 0.5 {
        lines.push(Line {
            text: "State things plainly: no padding words such as \"just\" or \"simply\"."
                .to_owned(),
            evidence: format!("{}% of words", voice.hedge_percent),
        });
    }
    if voice.code_early_posts as f64 >= voice.posts as f64 * OPENING_SHARE {
        lines.push(Line {
            text: "Show the code or the result early.".to_owned(),
            evidence: of(voice.code_early_posts),
        });
    }
    for term in &voice.spelled_one_way {
        lines.push(Line {
            text: format!("Spell it \"{}\".", term.word),
            evidence: of(term.posts),
        });
    }
    if !voice.never_written.is_empty() {
        let quoted: Vec<String> = voice
            .never_written
            .iter()
            .map(|word| format!("\"{word}\""))
            .collect();
        lines.push(Line {
            text: format!("Never use {}.", quoted.join(", ")),
            evidence: format!("0 of {}", voice.posts),
        });
    }
    lines
}

/// The proposed sheet as text, one line per claim.
pub fn sheet(voice: &Voice) -> String {
    voice
        .lines
        .iter()
        .map(|line| line.text.as_str())
        .collect::<Vec<_>>()
        .join("\n")
}

/// Reads the owner's newest published posts (sample content is skipped) and measures them.
pub async fn read(pool: &PgPool) -> Result<Voice, AppError> {
    let posts: Vec<String> = sqlx::query_scalar(
        "select body_markdown from documents
         where kind = 'post' and status = 'published' and origin = 'owner'
         order by published_at desc nulls last limit $1",
    )
    .bind(MAX_POSTS)
    .fetch_all(pool)
    .await?;
    let measured = move || {
        let borrowed: Vec<&str> = posts.iter().map(String::as_str).collect();
        measure(&borrowed)
    };
    Ok(cpu::run(measured).await?)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn post(n: usize) -> String {
        let filler = "We measured the lock-free queue under load and we wrote down what happened. \
            The cache line was the limit. I think the result holds. ";
        format!(
            "Intro paragraph one number {n}.\n\nSecond paragraph with a lock-free queue.\n\n```rust\nlet x = 1;\n```\n\n{}\n\n## Heading\n\n| a | b |\n",
            filler.repeat(40)
        )
    }

    #[test]
    fn fewer_than_three_posts_claim_nothing() {
        let one = post(1);

        let voice = measure(&[&one]);

        assert!(voice.too_few);
        assert!(voice.lines.is_empty());
        assert!(voice.sentence.is_none());
    }

    #[test]
    fn code_tables_and_headings_are_not_prose_and_abbreviations_do_not_end_a_sentence() {
        let paragraphs = prose(
            "# Title\n\nText, e.g. this one. Done.\n\n```\nnot prose.\n```\n\n| a |\n\n:::note\nx\n",
        );

        assert_eq!(paragraphs, vec!["Text, e.g. this one. Done.", "x"]);
        assert_eq!(sentence_lengths("Text, e.g. this one. Done."), vec![4, 1]);
    }

    #[test]
    fn a_voice_is_read_with_its_habits_and_each_line_says_how_many_posts_support_it() {
        let posts: Vec<String> = (1..=4).map(post).collect();
        let borrowed: Vec<&str> = posts.iter().map(String::as_str).collect();

        let voice = measure(&borrowed);

        assert!(!voice.too_few);
        assert!(voice.first_person_percent >= 1.0);
        assert_eq!(voice.code_early_posts, 4);
        assert_eq!(voice.spelled_one_way[0].word, "lock-free");
        assert_eq!(voice.spelled_one_way[0].posts, 4);
        assert!(voice.never_written.contains(&"leverage".to_owned()));
        let text = sheet(&voice);
        assert!(text.contains("Write in the first person."));
        assert!(text.contains("Show the code or the result early."));
        assert!(text.contains("Spell it \"lock-free\"."));
        let spelled = voice
            .lines
            .iter()
            .find(|l| l.text.contains("lock-free"))
            .expect("line");
        assert_eq!(spelled.evidence, "4 of 4");
    }

    #[test]
    fn a_term_written_two_ways_is_not_called_a_habit() {
        let mixed = format!("{} We also say lockfree here and lockfree there.", post(1));
        let posts = [mixed, post(2), post(3)];
        let borrowed: Vec<&str> = posts.iter().map(String::as_str).collect();

        let voice = measure(&borrowed);

        assert!(voice.spelled_one_way.is_empty());
    }

    #[test]
    fn a_word_the_author_uses_is_never_listed_as_avoided() {
        let uses = format!("{} We should utilize this, in order to win.", post(1));
        let posts = [uses, post(2), post(3)];
        let borrowed: Vec<&str> = posts.iter().map(String::as_str).collect();

        let voice = measure(&borrowed);

        assert!(!voice.never_written.contains(&"utilize".to_owned()));
        assert!(!voice.never_written.contains(&"in order to".to_owned()));
    }
}
