//! The deterministic half of "Start a post" (docs/AGENT-PLAN.md §68.1): what runs before and after the model so that a draft
//! sentence always traces to something the owner said or pasted. The model proposes; these rules decide what is kept.
//!
//! - [`scrub_secrets`] masks key-shaped tokens in pasted material before anything leaves the server.
//! - [`classify`] sorts material into the kinds the facts step reads differently.
//! - [`locate`] finds a quoted span in its source (a fact whose quote is not there is dropped).
//! - [`unsupported_literals`] is the verbatim rule: a number, command or code span in a sentence must appear in its sources.
//! - [`shared_terms`] is the local pre-filter of the promise check.

use std::collections::BTreeSet;

/// What the scrubber took out, for the card that says "1 token removed".
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Removed {
    pub kind: &'static str,
    /// The first characters and bullets, never the secret: `ghp_••••`.
    pub preview: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Scrubbed {
    pub text: String,
    pub removed: Vec<Removed>,
}

const MASK_AFTER: usize = 4;
const GITHUB_PREFIXES: [&str; 6] = ["ghp_", "gho_", "ghu_", "ghs_", "ghr_", "github_pat_"];
const SECRET_NAMES: [&str; 6] = ["password", "passwd", "secret", "token", "api_key", "apikey"];

/// Masks the shapes of secret that turn up in a terminal scrollback: GitHub and provider keys, AWS and Slack keys, JWTs,
/// bearer tokens, `password=...` style assignments and PEM private-key blocks. It is a net for the common cases, not a
/// guarantee: the owner sees what was removed before anything is sent on.
pub fn scrub_secrets(text: &str) -> Scrubbed {
    let mut removed = Vec::new();
    let without_blocks = mask_private_keys(text, &mut removed);
    let mut out = String::with_capacity(without_blocks.len());
    for (index, line) in without_blocks.split('\n').enumerate() {
        if index > 0 {
            out.push('\n');
        }
        out.push_str(&scrub_line(line, &mut removed));
    }
    Scrubbed { text: out, removed }
}

fn mask_private_keys(text: &str, removed: &mut Vec<Removed>) -> String {
    let mut out = String::with_capacity(text.len());
    let mut rest = text;
    while let Some(start) = rest.find("-----BEGIN ") {
        let Some(header_len) = rest[start + 11..].find("-----") else {
            break;
        };
        let header_end = start + 11 + header_len + 5;
        if !rest[start..header_end].contains("PRIVATE KEY") {
            out.push_str(&rest[..header_end]);
            rest = &rest[header_end..];
            continue;
        }
        out.push_str(&rest[..start]);
        out.push_str("[removed: private key]");
        removed.push(Removed {
            kind: "private key",
            preview: "-----BEGIN ••••".to_owned(),
        });
        // A block with no END line is taken to the end of the paste: better to over-remove than to leave half a key.
        let end = rest[header_end..]
            .find("-----END ")
            .and_then(|at| {
                let from = header_end + at + 9;
                rest[from..].find("-----").map(|close| from + close + 5)
            })
            .unwrap_or(rest.len());
        rest = &rest[end..];
    }
    out.push_str(rest);
    out
}

fn scrub_line(line: &str, removed: &mut Vec<Removed>) -> String {
    let mut out = String::with_capacity(line.len());
    let mut previous_word = String::new();
    let mut word = String::new();
    let mut flush = |word: &mut String, out: &mut String, previous: &mut String| {
        if word.is_empty() {
            return;
        }
        out.push_str(&scrub_word(word, previous, removed));
        *previous = word.clone();
        word.clear();
    };
    for c in line.chars() {
        if c.is_whitespace() {
            flush(&mut word, &mut out, &mut previous_word);
            out.push(c);
        } else {
            word.push(c);
        }
    }
    flush(&mut word, &mut out, &mut previous_word);
    out
}

fn scrub_word(word: &str, previous_word: &str, removed: &mut Vec<Removed>) -> String {
    let core_start = word
        .find(|c: char| c.is_alphanumeric() || c == '-' || c == '_')
        .unwrap_or(0);
    let core_end = word
        .rfind(|c: char| c.is_alphanumeric() || c == '-' || c == '_')
        .map_or(word.len(), |at| at + 1);
    if core_start >= core_end {
        return word.to_owned();
    }
    let (lead, core, tail) = (
        &word[..core_start],
        &word[core_start..core_end],
        &word[core_end..],
    );
    if let Some((name, value)) = core.split_once('=')
        && is_secret_name(name)
        && value.len() >= 6
    {
        removed.push(Removed {
            kind: "secret value",
            preview: preview_of(value),
        });
        return format!("{lead}{name}=[removed]{tail}");
    }
    let kind = if previous_word.eq_ignore_ascii_case("bearer") && core.len() >= 16 {
        Some("bearer token")
    } else {
        key_shape(core)
    };
    match kind {
        Some(kind) => {
            removed.push(Removed {
                kind,
                preview: preview_of(core),
            });
            format!("{lead}[removed: {kind}]{tail}")
        }
        None => word.to_owned(),
    }
}

fn is_secret_name(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    SECRET_NAMES.iter().any(|secret| lower.contains(secret))
}

fn key_shape(core: &str) -> Option<&'static str> {
    if GITHUB_PREFIXES
        .iter()
        .any(|prefix| core.starts_with(prefix))
        && core.len() >= 24
    {
        return Some("github token");
    }
    if (core.starts_with("sk-") || core.starts_with("sk_live_") || core.starts_with("sk_test_"))
        && core.len() >= 20
    {
        return Some("api key");
    }
    if core.len() == 20
        && core.starts_with("AKIA")
        && core
            .chars()
            .all(|c| c.is_ascii_uppercase() || c.is_ascii_digit())
    {
        return Some("aws key");
    }
    if core.starts_with("xox") && core.contains('-') && core.len() >= 20 {
        return Some("slack token");
    }
    let parts: Vec<&str> = core.split('.').collect();
    if parts.len() == 3 && parts[0].starts_with("eyJ") && parts.iter().all(|part| part.len() >= 8) {
        return Some("jwt");
    }
    None
}

fn preview_of(secret: &str) -> String {
    let head: String = secret.chars().take(MASK_AFTER).collect();
    format!("{head}••••")
}

/// What a piece of pasted material looks like; a paste can be several at once.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum MaterialKind {
    Log,
    Numbers,
    List,
    Conversation,
}

impl MaterialKind {
    pub fn label(self) -> &'static str {
        match self {
            MaterialKind::Log => "log",
            MaterialKind::Numbers => "numbers",
            MaterialKind::List => "list",
            MaterialKind::Conversation => "conversation",
        }
    }
}

/// The kinds `text` shows signs of, by rule, so the facts step knows how to read it (a log is read for what happened in what
/// order, numbers for what was measured). Empty when there are no signs at all.
pub fn classify(text: &str) -> Vec<MaterialKind> {
    let lines: Vec<&str> = text
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty())
        .collect();
    let share = |matches: usize| matches * 100 >= lines.len().max(1) * 30;
    let mut kinds = BTreeSet::new();
    if share(
        lines
            .iter()
            .filter(|line| looks_like_log_line(line))
            .count(),
    ) {
        kinds.insert(MaterialKind::Log);
    }
    if share(
        lines
            .iter()
            .filter(|line| {
                line.chars().filter(char::is_ascii_digit).count() >= 2 && has_unit_or_colon(line)
            })
            .count(),
    ) {
        kinds.insert(MaterialKind::Numbers);
    }
    if share(lines.iter().filter(|line| is_list_item(line)).count()) {
        kinds.insert(MaterialKind::List);
    }
    if share(lines.iter().filter(|line| is_speaker_line(line)).count()) {
        kinds.insert(MaterialKind::Conversation);
    }
    kinds.into_iter().collect()
}

fn looks_like_log_line(line: &str) -> bool {
    let lower = line.to_ascii_lowercase();
    [
        "panicked",
        "error",
        "warn",
        "fatal",
        "exception",
        "traceback",
        "stack backtrace",
        "thread '",
        "exit code",
        "segfault",
    ]
    .iter()
    .any(|sign| lower.contains(sign))
        || line.starts_with("at ")
        || starts_with_timestamp(line)
        || line.starts_with('$')
}

fn starts_with_timestamp(line: &str) -> bool {
    let head: Vec<char> = line.chars().take(8).collect();
    head.len() == 8 && head[2] == ':' && head[5] == ':'
        || line.len() > 10
            && line.as_bytes()[4] == b'-'
            && line.as_bytes()[7] == b'-'
            && line.as_bytes()[0].is_ascii_digit()
}

fn has_unit_or_colon(line: &str) -> bool {
    ["ms", "µs", "ns", "mb", "gb", "kb", "ops", "/s", "%", "x "]
        .iter()
        .any(|unit| line.to_ascii_lowercase().contains(unit))
        || line.contains(':')
        || line.contains('=')
}

fn is_list_item(line: &str) -> bool {
    line.starts_with("- ")
        || line.starts_with("* ")
        || line.starts_with("• ")
        || line.split_once(['.', ')']).is_some_and(|(number, rest)| {
            !number.is_empty()
                && number.len() <= 2
                && number.chars().all(|c| c.is_ascii_digit())
                && rest.starts_with(' ')
        })
}

fn is_speaker_line(line: &str) -> bool {
    line.split_once(": ").is_some_and(|(speaker, said)| {
        !said.is_empty()
            && !speaker.is_empty()
            && speaker.len() <= 24
            && speaker.split_whitespace().count() <= 2
            && speaker.chars().next().is_some_and(char::is_alphabetic)
            && !speaker.contains(['/', '.', '=', '('])
    }) || line.starts_with("> ")
}

fn collapse(text: &str) -> String {
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// The line (1-based) of `source` that holds `quote`, ignoring runs of whitespace; `None` when the quote is not there. A
/// quote that spans lines is located by its first line.
pub fn locate(source: &str, quote: &str) -> Option<usize> {
    let wanted = collapse(quote);
    if wanted.is_empty() {
        return None;
    }
    if let Some(index) = source
        .lines()
        .position(|line| collapse(line).contains(&wanted))
    {
        return Some(index + 1);
    }
    if !collapse(source).contains(&wanted) {
        return None;
    }
    let first_word = wanted.split(' ').next().unwrap_or_default();
    source
        .lines()
        .position(|line| line.contains(first_word))
        .map(|index| index + 1)
}

/// The numbers, commands and code spans of `text`: the things that must appear verbatim in the material (the W13 rule).
pub fn literals(text: &str) -> Vec<String> {
    let mut found: Vec<String> = Vec::new();
    let mut outside = String::new();
    let mut inside = String::new();
    let mut in_span = false;
    for c in text.chars() {
        if c == '`' {
            if in_span && !inside.trim().is_empty() {
                found.push(inside.trim().to_owned());
            }
            inside.clear();
            in_span = !in_span;
            outside.push(' ');
        } else if in_span {
            inside.push(c);
        } else {
            outside.push(c);
        }
    }
    for word in outside.split_whitespace() {
        let trimmed = word.trim_matches(|c: char| {
            matches!(
                c,
                '.' | ',' | ';' | ':' | '!' | '?' | '(' | ')' | '"' | '\'' | '“' | '”' | '’'
            )
        });
        if trimmed.chars().any(|c| c.is_ascii_digit()) {
            found.push(trimmed.to_owned());
        }
    }
    found
}

fn without_thousands_commas(text: &str) -> String {
    let chars: Vec<char> = text.chars().collect();
    chars
        .iter()
        .enumerate()
        .filter(|(at, c)| {
            !(**c == ','
                && *at > 0
                && chars[*at - 1].is_ascii_digit()
                && chars.get(at + 1).is_some_and(char::is_ascii_digit))
        })
        .map(|(_, c)| *c)
        .collect()
}

/// The literals of `text` that appear in none of `sources`. A thousands comma does not count as a difference, because
/// "41,207" and "41207" are the same number; nothing else is forgiven.
pub fn unsupported_literals(text: &str, sources: &[&str]) -> Vec<String> {
    let haystack: Vec<String> = sources
        .iter()
        .map(|source| without_thousands_commas(source))
        .collect();
    literals(text)
        .into_iter()
        .filter(|literal| {
            let needle = without_thousands_commas(literal);
            !haystack.iter().any(|source| source.contains(&needle))
        })
        .collect()
}

const STOP_TERMS: [&str; 34] = [
    "this", "that", "with", "from", "have", "will", "your", "their", "reader", "after", "post",
    "when", "what", "which", "about", "into", "than", "then", "them", "they", "there", "here",
    "also", "each", "does", "done", "make", "more", "most", "very", "just", "only", "such", "some",
];

/// The words that carry a sentence's subject: lowercase letters, four or more of them, minus common words, with a plural
/// `s` dropped so "pointer" and "pointers" meet.
pub fn significant_terms(text: &str) -> BTreeSet<String> {
    text.split(|c: char| !c.is_alphanumeric() && c != '_')
        .map(str::to_ascii_lowercase)
        .filter(|word| {
            word.chars().count() >= 4
                && word.chars().all(|c| c.is_alphanumeric() || c == '_')
                && !STOP_TERMS.contains(&word.as_str())
        })
        .map(|word| {
            word.strip_suffix('s')
                .filter(|stem| stem.len() >= 4)
                .map_or(word.clone(), str::to_owned)
        })
        .collect()
}

/// How many significant terms two texts share; the promise check reads zero as "probably drifting" and two or more as
/// "probably serving" before it spends a model call on the rest.
pub fn shared_terms(a: &str, b: &str) -> usize {
    significant_terms(a)
        .intersection(&significant_terms(b))
        .count()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_github_token_in_a_log_is_masked_and_reported_without_its_value() {
        let log = "git push failed\nremote: token ghp_abcdefghijklmnopqrstuvwxyz0123456789 rejected\nexit code 1";
        let scrubbed = scrub_secrets(log);
        assert!(
            !scrubbed.text.contains("abcdefghijklmnop"),
            "{}",
            scrubbed.text
        );
        assert!(scrubbed.text.contains("[removed: github token]"));
        assert_eq!(
            scrubbed.removed,
            vec![Removed {
                kind: "github token",
                preview: "ghp_••••".to_owned()
            }]
        );
        assert!(scrubbed.text.contains("git push failed") && scrubbed.text.contains("exit code 1"));
    }

    #[test]
    fn assignments_bearer_tokens_jwts_and_private_keys_are_masked() {
        let text = "DB_PASSWORD=hunter2hunter2\nAuthorization: Bearer abcdefghijklmnopqrstu\nid eyJhbGciOiJIUzI1.eyJzdWIiOiIxMjM0.SflKxwRJSMeKKF2Q\n-----BEGIN RSA PRIVATE KEY-----\nMIIBOgIBAAJBAK\n-----END RSA PRIVATE KEY-----\nafter";
        let scrubbed = scrub_secrets(text);
        for leaked in ["hunter2", "abcdefghijklmnopqrstu", "SflKxwRJ", "MIIBOg"] {
            assert!(
                !scrubbed.text.contains(leaked),
                "{leaked} leaked: {}",
                scrubbed.text
            );
        }
        assert!(scrubbed.text.ends_with("after"), "{}", scrubbed.text);
        assert_eq!(scrubbed.removed.len(), 4);
    }

    #[test]
    fn ordinary_text_and_hashes_of_other_lengths_are_left_alone() {
        let text = "commit 9fceb02d0ae598e95dc970b74767f19372d61af8 touched src/reclaim.rs:88 and the token bucket";
        let scrubbed = scrub_secrets(text);
        assert_eq!(scrubbed.text, text);
        assert!(scrubbed.removed.is_empty());
    }

    #[test]
    fn a_panic_log_is_a_log_and_a_benchmark_table_is_numbers() {
        let log = "thread 'main' panicked at src/reclaim.rs:88\n  retire_list.len() = 41207 (expected < 512)\nepoch 912, oldest pinned 14";
        assert!(classify(log).contains(&MaterialKind::Log));
        let bench = "push 12.3 ms\npop 11.8 ms\nbatch 4.1 ms\nthroughput 81% of baseline";
        assert_eq!(classify(bench), vec![MaterialKind::Numbers]);
    }

    #[test]
    fn bullets_and_chat_threads_are_told_apart() {
        assert_eq!(
            classify("- blamed the allocator\n- it was a parked thread\n- fixed by unpinning"),
            vec![MaterialKind::List]
        );
        assert_eq!(
            classify("sam: did the alert fire at nine?\nme: yes, nine twelve\nsam: and then?"),
            vec![MaterialKind::Conversation]
        );
        assert!(classify("just a paragraph about what happened on Tuesday").is_empty());
    }

    #[test]
    fn a_quote_is_found_across_whitespace_changes_and_a_missing_one_is_not() {
        let source = "line one\nretire_list.len() =   41207  (expected < 512)\nline three";
        assert_eq!(
            locate(source, "retire_list.len() = 41207 (expected < 512)"),
            Some(2)
        );
        assert_eq!(locate(source, "retire_list.len() = 99999"), None);
        assert_eq!(locate(source, "   "), None);
        assert_eq!(locate("a b\nc d", "b c"), Some(1));
    }

    #[test]
    fn a_number_or_command_that_is_not_in_the_material_is_unsupported() {
        let material = "retire_list.len() = 41207\nran `cargo test --release` and it passed";
        assert!(unsupported_literals("The list reached 41,207 entries.", &[material]).is_empty());
        assert_eq!(
            unsupported_literals("It reached 40,000 entries.", &[material]),
            vec!["40,000"]
        );
        assert_eq!(
            unsupported_literals("I ran `cargo bench` first.", &[material]),
            vec!["cargo bench"]
        );
        assert!(
            unsupported_literals("I ran `cargo test --release` first.", &[material]).is_empty()
        );
    }

    #[test]
    fn sentences_without_numbers_or_code_need_nothing_verbatim() {
        assert!(literals("One thread never unpinned its epoch.").is_empty());
        assert_eq!(literals("At 09:12 the alert fired."), vec!["09:12"]);
    }

    #[test]
    fn shared_terms_meet_across_plural_and_ignore_common_words() {
        assert_eq!(
            shared_terms(
                "tell a stale hazard pointer from a live one",
                "Hazard pointers keep a stale pointer alive"
            ),
            3
        );
        assert_eq!(
            shared_terms("fix the leak in their own reclaimer", "Lunch was good"),
            0
        );
    }
}
