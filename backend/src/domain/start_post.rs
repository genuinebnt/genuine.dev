//! The deterministic half of "Start a post" (docs/AGENT-PLAN.md §68.1): what runs before and after the model so that a draft
//! sentence always traces to something the owner said or pasted. The model proposes; these rules decide what is kept.
//!
//! - [`scrub_secrets`] masks key-shaped tokens in pasted material before anything leaves the server.
//! - [`classify`] sorts material into the kinds the facts step reads differently.
//! - [`locate`] finds a quoted span in its source (a fact whose quote is not there is dropped).
//! - [`source_lines`] does the same for a source file, and answers with the file's own lines.
//! - [`unsupported_literals`] is the verbatim rule: a number, command or code span in a sentence must appear in its sources.
//! - [`assemble_section`] is the trace rule: a drafted sentence is kept only when what it cites really carries it.
//! - [`shared_terms`] is the local pre-filter of the promise check.

use std::collections::{BTreeMap, BTreeSet};

use serde::{Deserialize, Serialize};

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

/// The longest passage of a source file one fact may hold: enough for a function, not a whole file.
pub const MAX_QUOTED_LINES: usize = 40;

/// The lines of a source file that a quote covers, taken from the file and never from the quote.
#[derive(Debug, PartialEq, Eq)]
pub struct SourceLines {
    /// Counted from 1.
    pub first: usize,
    pub last: usize,
    pub text: String,
}

/// Finds `quote` in the source file `source` line by line and returns the file's own lines, indentation and all, so that code
/// shown in a draft appears verbatim in the material (docs/AGENT-PLAN.md §34 W13). Indentation is not compared, and the first
/// and last lines may be quoted in part; `None` when the lines are not there in that order or there are too many of them.
pub fn source_lines(source: &str, quote: &str) -> Option<SourceLines> {
    let wanted: Vec<&str> = quote.trim().lines().map(str::trim).collect();
    let have: Vec<&str> = source.lines().collect();
    if wanted.iter().all(|line| line.is_empty()) || wanted.len() > MAX_QUOTED_LINES {
        return None;
    }
    let last_at = wanted.len() - 1;
    let start = have.windows(wanted.len()).position(|window| {
        window
            .iter()
            .zip(&wanted)
            .enumerate()
            .all(|(at, (line, wanted))| {
                let line = line.trim();
                match (at == 0, at == last_at) {
                    (true, true) => line.contains(wanted),
                    (true, false) => line.ends_with(wanted),
                    (false, true) => line.starts_with(wanted),
                    (false, false) => line == *wanted,
                }
            })
    })?;
    Some(SourceLines {
        first: start + 1,
        last: start + wanted.len(),
        text: have[start..start + wanted.len()].join("\n"),
    })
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
            // A host or variable name that opens a sentence is written with a capital the material does not have.
            let opening = text
                .trim_start()
                .starts_with(literal.as_str())
                .then(|| decapitalised(&needle));
            !haystack.iter().any(|source| {
                source.contains(&needle)
                    || opening.as_ref().is_some_and(|word| source.contains(word))
            })
        })
        .collect()
}

fn decapitalised(word: &str) -> String {
    let mut chars = word.chars();
    chars
        .next()
        .map(|first| first.to_lowercase().chain(chars).collect())
        .unwrap_or_default()
}

/// Something a drafted sentence may cite: a fact's quote from the material, or one of the author's answers.
#[derive(Debug, Clone, Copy)]
pub struct SourceFact<'a> {
    pub id: &'a str,
    pub quote: &'a str,
    /// Set when the quote is lines of a source file.
    pub file: Option<SourceFile<'a>>,
}

/// The file a quote was taken from, and how its lines are fenced in a draft.
#[derive(Debug, Clone, Copy)]
pub struct SourceFile<'a> {
    pub path: &'a str,
    pub fence: &'a str,
}

/// A code block of `quote`, fenced with more backticks than any run inside it so that the quote cannot close it early.
fn code_block(fact: &SourceFact) -> String {
    let mut run = 0;
    let longest = fact.quote.chars().fold(0, |longest, c| {
        run = if c == '`' { run + 1 } else { 0 };
        longest.max(run)
    });
    let fence = "`".repeat((longest + 1).max(3));
    let info = fact.file.map_or("text", |file| file.fence);
    format!("{fence}{info}\n{}\n{fence}", fact.quote.trim_end())
}

/// One block of a section as the model drafted it: a sentence with the ids it cites, a quote to show as code, or a note
/// for the author.
#[derive(Debug, Default, Deserialize)]
pub struct DraftBlock {
    #[serde(default)]
    pub sentence: Option<String>,
    #[serde(default)]
    pub sources: Vec<String>,
    #[serde(default)]
    pub code: Option<String>,
    #[serde(default)]
    pub todo: Option<String>,
}

impl DraftBlock {
    /// A gap the model wrote as a sentence (`TODO: you …`) is the note it meant, not a claim to be traced.
    fn tidied(mut self) -> Self {
        let gap = self
            .sentence
            .as_deref()
            .and_then(|sentence| sentence.trim().strip_prefix("TODO"));
        if let Some(rest) = gap {
            let said = rest.trim_start_matches([':', ' ']);
            let said = said.strip_prefix("you").unwrap_or(said).trim();
            if self.todo.is_none() && !said.is_empty() {
                self.todo = Some(said.to_owned());
            }
            self.sentence = None;
        }
        self
    }
}

/// `sentence` without the `[a2]` or `(f1, f3)` a model writes beside the words although the ids belong in `sources`:
/// left in, the digit reads as a figure nobody said and the whole sentence is refused. Only a bracket holding nothing but
/// known ids goes, and never one inside a code span.
fn without_citation_marks(sentence: &str, known: &BTreeMap<&str, &str>) -> String {
    let is_mark = |inside: &str| {
        inside
            .split([',', ' '])
            .filter(|id| !id.is_empty())
            .all(|id| known.contains_key(id))
            && !inside.trim().is_empty()
    };
    let mut parts: Vec<String> = sentence.split('`').map(str::to_owned).collect();
    for prose in parts.iter_mut().step_by(2) {
        for (open, close) in [('[', ']'), ('(', ')')] {
            let mut from = 0;
            while let Some(start) = prose[from..].find(open).map(|at| from + at) {
                let Some(end) = prose[start..].find(close).map(|at| start + at) else {
                    break;
                };
                if is_mark(&prose[start + 1..end]) {
                    let kept = prose[..start].trim_end().len();
                    prose.replace_range(kept..=end, "");
                    from = kept;
                } else {
                    from = start + 1;
                }
            }
        }
    }
    parts.join("`").trim().to_owned()
}

/// Whether `quote` is prose that the sentences `written` already hold, so a code block of it would only say it twice. A
/// command or a log line does not end like a sentence and is still shown, even where a sentence mentions it.
fn says(written: &str, quote: &str) -> bool {
    let quote = collapse(quote);
    quote.ends_with(['.', '!', '?']) && written.contains(&quote)
}

/// A section as it may reach a draft: only what traced to a source, and a `TODO: you` line for each gap.
#[derive(Debug, Serialize, PartialEq, Eq)]
pub struct DraftedSection {
    pub markdown: String,
    /// The ids the written sentences and code come from, in order of first use.
    pub sources: Vec<String>,
    /// What was left for the author: a `TODO: you` line each.
    pub todos: Vec<String>,
    /// Sentences that were refused, and why, so the card can say a check ran.
    pub refused: Vec<Refused>,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
pub struct Refused {
    pub text: String,
    pub why: String,
}

/// Why a sentence cannot be kept.
#[derive(Debug, PartialEq, Eq)]
pub enum Untraced {
    /// It cites nothing, or something it was not given.
    NoSource,
    /// A number, command or code span that is in none of what it cites.
    Literals(Vec<String>),
    /// A name (a person, a product, a day) that is in none of what it cites.
    Names(Vec<String>),
    /// What it cites says nothing about what the sentence says.
    Unrelated,
    /// It opens a code block or a directive, which only the author's material may do.
    Markup,
}

impl Untraced {
    /// For the card that says a check ran.
    fn why(&self) -> String {
        match self {
            Self::NoSource => "no source in your material".to_owned(),
            Self::Literals(missing) | Self::Names(missing) => {
                format!("{} is not in your material", missing.join(", "))
            }
            Self::Unrelated => "what it cites does not say it".to_owned(),
            Self::Markup => "it is markup, not a sentence".to_owned(),
        }
    }

    /// For the note left in the draft, which must not repeat the number or claim that failed.
    fn reason(&self) -> &'static str {
        match self {
            Self::NoSource => "the assistant had no source for it",
            Self::Literals(_) => "it used a number or command that is not in your material",
            Self::Names(_) => "it used a name that is not in your material",
            Self::Unrelated => "the source it named does not say it",
            Self::Markup => "it tried to write a block of its own",
        }
    }
}

const MAX_TODO_CHARS: usize = 160;
const OWN_WORDS: &str = "say, in your own words, what belongs here";

/// Words that carry no claim: sharing one of these with a source is not being supported by it.
const FUNCTION_WORDS: [&str; 40] = [
    "the", "and", "was", "for", "are", "but", "not", "you", "all", "can", "had", "her", "his",
    "its", "our", "out", "has", "did", "who", "how", "why", "were", "been", "being", "would",
    "could", "should", "because", "while", "where", "these", "those", "over", "under", "again",
    "still", "even", "like", "much", "many",
];

fn support_terms(text: &str) -> BTreeSet<String> {
    text.split(|c: char| !c.is_alphanumeric())
        .map(str::to_lowercase)
        .filter(|word| {
            word.chars().count() >= 3
                && !STOP_TERMS.contains(&word.as_str())
                && !FUNCTION_WORDS.contains(&word.as_str())
        })
        .collect()
}

/// "blamed" meets "blame" and "allocation" meets "allocator": long words are the same term when they start alike.
fn same_term(a: &str, b: &str) -> bool {
    let start = |word: &str| word.chars().take(5).collect::<String>();
    a == b || (a.chars().count() >= 5 && b.chars().count() >= 5 && start(a) == start(b))
}

/// The capitalised words of `text` that do not merely start a sentence: the names it brings in.
fn names(text: &str) -> Vec<String> {
    let outside_code: String = text.split('`').step_by(2).collect::<Vec<_>>().join(" ");
    let mut found = Vec::new();
    let mut starts_sentence = true;
    for word in outside_code.split_whitespace() {
        let core = word.trim_matches(|c: char| !c.is_alphanumeric());
        let pronoun_i = core == "I" || core.starts_with("I'") || core.starts_with("I’");
        if !starts_sentence && !pronoun_i && core.starts_with(char::is_uppercase) {
            let name = core.split(['\'', '’']).next().unwrap_or(core).to_owned();
            found.push(name);
        }
        starts_sentence = word.ends_with(['.', '!', '?', ':']);
    }
    found
}

/// Whether what a sentence cites carries it. A rule, not a reading: it catches an invented number, command or name, and a
/// sentence that has nothing to do with its source. It cannot judge that a source's words were bent to mean something else,
/// which is why the author accepts every section.
pub fn untraced(sentence: &str, quotes: &[&str]) -> Option<Untraced> {
    if quotes.is_empty() {
        return Some(Untraced::NoSource);
    }
    let literals_missing = unsupported_literals(sentence, quotes);
    if !literals_missing.is_empty() {
        return Some(Untraced::Literals(literals_missing));
    }
    let cited = quotes.join("\n").to_lowercase();
    let names_missing: Vec<String> = names(sentence)
        .into_iter()
        .filter(|name| {
            let lower = name.to_lowercase();
            !cited.contains(lower.strip_suffix('s').unwrap_or(&lower))
        })
        .collect();
    if !names_missing.is_empty() {
        return Some(Untraced::Names(names_missing));
    }
    let said = support_terms(sentence);
    let sourced = support_terms(&cited);
    let related = !literals(sentence).is_empty()
        || said.is_empty()
        || said
            .iter()
            .any(|term| sourced.iter().any(|other| same_term(term, other)));
    (!related).then_some(Untraced::Unrelated)
}

/// Builds a section from drafted blocks, refusing what the rules refuse. Prose that fails a rule is not repaired silently:
/// it becomes a `TODO: you` line that says why, so the gap is the author's to fill. Code is copied from what was cited,
/// never written by the model.
pub fn assemble_section(
    title: &str,
    blocks: Vec<DraftBlock>,
    facts: &[SourceFact],
) -> DraftedSection {
    let by_id: BTreeMap<&str, &str> = facts.iter().map(|fact| (fact.id, fact.quote)).collect();
    let paths: BTreeMap<&str, &str> = facts
        .iter()
        .filter_map(|fact| fact.file.map(|file| (fact.id, file.path)))
        .collect();
    let mut paragraph: Vec<String> = Vec::new();
    let mut parts: Vec<String> = Vec::new();
    let mut sources: Vec<String> = Vec::new();
    let mut todos: Vec<String> = Vec::new();
    let mut refused: Vec<Refused> = Vec::new();
    let note_source = |id: &str, sources: &mut Vec<String>| {
        if !sources.iter().any(|seen| seen == id) {
            sources.push(id.to_owned());
        }
    };
    let flush = |paragraph: &mut Vec<String>, parts: &mut Vec<String>| {
        if !paragraph.is_empty() {
            parts.push(paragraph.join(" "));
            paragraph.clear();
        }
    };
    let blocks: Vec<DraftBlock> = blocks.into_iter().map(DraftBlock::tidied).collect();
    let written = blocks
        .iter()
        .filter_map(|block| block.sentence.as_deref())
        .map(collapse)
        .collect::<Vec<_>>()
        .join(" ");
    for block in blocks {
        if let Some(sentence) = block.sentence {
            let text = without_citation_marks(&collapse(&sentence), &by_id);
            if text.is_empty() {
                continue;
            }
            let mut cited: Vec<&str> = block
                .sources
                .iter()
                .filter_map(|id| by_id.get(id.as_str()).copied())
                .collect();
            let all_known = cited.len() == block.sources.len();
            // The name of a file the author gave is as much theirs as the lines in it.
            cited.extend(
                block
                    .sources
                    .iter()
                    .filter_map(|id| paths.get(id.as_str()).copied()),
            );
            let failed = if ["```", "~~~", ":::"]
                .iter()
                .any(|mark| text.starts_with(mark))
            {
                Some(Untraced::Markup)
            } else if all_known {
                untraced(&text, &cited)
            } else {
                Some(Untraced::NoSource)
            };
            match failed {
                None => {
                    for id in &block.sources {
                        note_source(id, &mut sources);
                    }
                    paragraph.push(text);
                }
                Some(failed) => {
                    todos.push(format!("{OWN_WORDS} ({})", failed.reason()));
                    refused.push(Refused {
                        why: failed.why(),
                        text,
                    });
                }
            }
        } else if let Some(id) = block.code {
            if let Some(fact) = facts
                .iter()
                .find(|fact| fact.id == id)
                .filter(|fact| fact.file.is_some() || !says(&written, fact.quote))
            {
                flush(&mut paragraph, &mut parts);
                parts.push(code_block(fact));
                note_source(&id, &mut sources);
            }
        } else if let Some(todo) = block.todo {
            let note = collapse(&todo);
            if !note.is_empty() && note.chars().count() <= MAX_TODO_CHARS {
                todos.push(note);
            }
        }
    }
    flush(&mut paragraph, &mut parts);
    for note in &todos {
        parts.push(format!("TODO: you {note}"));
    }
    DraftedSection {
        markdown: format!("## {}\n\n{}", collapse(title), parts.join("\n\n")),
        sources,
        todos,
        refused,
    }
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
    fn a_name_capitalised_to_open_a_sentence_is_the_same_name() {
        // Seen live: "Worker-3 reached 1.4GB …" was refused because the log writes "worker-3".
        let log = "worker-3 rss=1.4GB (limit 1.5GB)";
        assert!(unsupported_literals("Worker-3 reached 1.4GB.", &[log]).is_empty());
        assert_eq!(
            unsupported_literals("Then Worker-3 reached 1.4GB.", &[log]),
            vec!["Worker-3"]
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

    fn answers() -> Vec<SourceFact<'static>> {
        vec![
            SourceFact {
                id: "a1",
                quote: "The retire list grew without bound on the reclaimer",
                file: None,
            },
            SourceFact {
                id: "a2",
                quote: "I blamed the allocator for a day. It was one thread parked in a syscall holding an old epoch.",
                file: None,
            },
            SourceFact {
                id: "a3",
                quote: "retire_list.len() = 41207 (expected < 512)",
                file: None,
            },
        ]
    }

    fn sentence(text: &str, sources: &[&str]) -> DraftBlock {
        DraftBlock {
            sentence: Some(text.to_owned()),
            sources: sources.iter().map(|id| (*id).to_owned()).collect(),
            ..DraftBlock::default()
        }
    }

    #[test]
    fn source_numbers_written_beside_the_words_do_not_refuse_a_good_sentence() {
        // Seen from a live Gemini model, which put the ids in the text as well as in `sources`.
        let section = assemble_section(
            "Cause",
            vec![
                sentence("The retire list grew without bound [a1].", &["a1"]),
                sentence("I blamed the allocator for a day (a2, a1).", &["a2"]),
                sentence("One thread held an old epoch `map[a1]` [a2]", &["a2"]),
            ],
            &answers(),
        );
        assert!(
            section
                .markdown
                .contains("The retire list grew without bound. I blamed the allocator for a day."),
            "{}",
            section.markdown
        );
        // Code is copied as written, so its figure is still checked.
        assert_eq!(section.refused.len(), 1, "{:?}", section.refused);
        assert!(section.refused[0].text.ends_with("`map[a1]`"));
    }

    #[test]
    fn a_gap_written_as_a_sentence_is_kept_as_the_note_it_is() {
        // Seen live: {"sentence": "TODO: you", "todo": "Add some background."} lost the note and was counted as refused.
        let blocks = vec![
            DraftBlock {
                sentence: Some("TODO: you".to_owned()),
                todo: Some("say how a heap profile is read".to_owned()),
                ..DraftBlock::default()
            },
            sentence("TODO: you say what you would tell a reader", &[]),
        ];
        let section = assemble_section("Cause", blocks, &answers());
        assert!(section.refused.is_empty(), "{:?}", section.refused);
        assert_eq!(
            section.todos,
            vec![
                "say how a heap profile is read",
                "say what you would tell a reader"
            ]
        );
    }

    #[test]
    fn a_code_block_that_only_repeats_the_prose_is_left_out_and_a_command_is_kept() {
        // Seen live: an answer in words came back as a sentence and again as a ```text block under it.
        let facts = [
            SourceFact {
                id: "f1",
                quote: "I replaced the map with a bounded cache.",
                file: None,
            },
            SourceFact {
                id: "f2",
                quote: "jeprof --top ./resize heap.0.out",
                file: None,
            },
        ];
        let code = |id: &str| DraftBlock {
            code: Some(id.to_owned()),
            ..DraftBlock::default()
        };
        let section = assemble_section(
            "The fix",
            vec![
                sentence("I replaced the map with a bounded cache.", &["f1"]),
                code("f1"),
                sentence("I ran jeprof --top ./resize heap.0.out first.", &["f2"]),
                code("f2"),
            ],
            &facts,
        );
        assert_eq!(
            section.markdown.matches("```text").count(),
            1,
            "{}",
            section.markdown
        );
        assert!(section.markdown.contains("```text\njeprof"));
    }

    /// The interview eval (plan §68 N1): a drafted sentence with no source in the answers is a failure. Each case is a
    /// sentence a model might write for the answers above; none of the unsourced ones may reach the draft.
    #[test]
    fn eval_no_sentence_without_a_source_in_the_answers_reaches_the_draft() {
        let unsourced: [(&str, &[&str]); 9] = [
            ("Memory reclamation is a hard problem.", &[]),
            ("The team rolled the service back that evening.", &["a9"]),
            ("Customers complained about slow responses.", &["a2"]),
            ("The retire list reached 50,000 entries.", &["a3"]),
            (
                "The retire list reached 41,207 entries in 3 minutes.",
                &["a3"],
            ),
            ("I blamed Postgres for a day.", &["a2"]),
            ("One thread was parked on Tuesday.", &["a2"]),
            ("I fixed it with `drop(guard)`.", &["a2"]),
            ("Throughput dropped by half.", &["a1"]),
        ];
        let sourced: [(&str, &[&str]); 5] = [
            ("The retire list grew without bound.", &["a1"]),
            ("I spent a day blaming the allocator.", &["a2"]),
            (
                "One thread was parked in a syscall, still holding an old epoch.",
                &["a2"],
            ),
            (
                "The list held 41,207 entries where I expected fewer than 512.",
                &["a3"],
            ),
            ("The reclaimer's list kept growing.", &["a1", "a2"]),
        ];
        let blocks: Vec<DraftBlock> = unsourced
            .iter()
            .chain(&sourced)
            .map(|(text, ids)| sentence(text, ids))
            .collect();
        let section = assemble_section("Cause", blocks, &answers());
        for (text, _) in unsourced {
            assert!(
                !section.markdown.contains(text),
                "no source, yet kept: {text}"
            );
        }
        for (text, _) in sourced {
            assert!(
                section.markdown.contains(text),
                "has a source, yet refused: {text} ({:?})",
                section.refused
            );
        }
        assert_eq!(section.refused.len(), unsourced.len());
        assert_eq!(section.todos.len(), unsourced.len());
    }

    const QUEUE: &str = "pub struct Queue {\n    items: VecDeque<u32>,\n}\n\nimpl Queue {\n    pub fn push(&mut self, item: u32) {\n        self.items.push_back(item);\n    }\n}";

    #[test]
    fn a_quote_from_a_source_file_is_answered_with_the_files_own_lines() {
        // The model lost the indentation and cut the first line short; the file's lines come back whole.
        let found = source_lines(
            QUEUE,
            "fn push(&mut self, item: u32) {\nself.items.push_back(item);",
        )
        .unwrap();
        assert_eq!((found.first, found.last), (6, 7));
        assert_eq!(
            found.text,
            "    pub fn push(&mut self, item: u32) {\n        self.items.push_back(item);"
        );
        assert_eq!(
            source_lines(QUEUE, "push_back(item)").unwrap().text,
            "        self.items.push_back(item);"
        );
    }

    #[test]
    fn a_quote_that_is_not_those_lines_in_that_order_is_not_found() {
        for quote in [
            "self.items.push_front(item);",
            "impl Queue {\npub struct Queue {",
            "pub struct Queue {\nimpl Queue {",
            "   ",
        ] {
            assert_eq!(source_lines(QUEUE, quote), None, "{quote:?}");
        }
        let long = "x\n".repeat(MAX_QUOTED_LINES + 1);
        assert_eq!(source_lines(&long, &long), None);
    }

    fn from_file<'a>(quote: &'a str) -> Vec<SourceFact<'a>> {
        vec![SourceFact {
            id: "f1",
            quote,
            file: Some(SourceFile {
                path: "src/queue.rs",
                fence: "rust filename=\"src/queue.rs\"",
            }),
        }]
    }

    #[test]
    fn code_from_a_file_is_fenced_with_its_path_and_a_sentence_may_name_the_file() {
        let quote = "        self.items.push_back(item);";
        let blocks = vec![
            sentence(
                "In `src/queue.rs` an item goes to the back of the items.",
                &["f1"],
            ),
            DraftBlock {
                code: Some("f1".to_owned()),
                ..DraftBlock::default()
            },
        ];
        let section = assemble_section("Push", blocks, &from_file(quote));
        assert_eq!(section.refused, vec![]);
        assert!(
            section.markdown.ends_with(
                "```rust filename=\"src/queue.rs\"\n        self.items.push_back(item);\n```"
            ),
            "{}",
            section.markdown
        );
    }

    #[test]
    fn a_quote_holding_a_fence_cannot_close_the_block_it_is_shown_in() {
        let quote = "/// ```\n/// queue.push(1);\n/// ```";
        let blocks = vec![DraftBlock {
            code: Some("f1".to_owned()),
            ..DraftBlock::default()
        }];
        let section = assemble_section("Docs", blocks, &from_file(quote));
        assert!(
            section
                .markdown
                .contains("````rust filename=\"src/queue.rs\"\n/// ```"),
            "{}",
            section.markdown
        );
        assert!(
            section.markdown.ends_with("/// ```\n````"),
            "{}",
            section.markdown
        );
    }

    #[test]
    fn a_sentence_that_opens_a_block_of_its_own_is_refused() {
        let blocks = vec![sentence("~~~rust fn push() {}", &["f1"])];
        let section = assemble_section("Push", blocks, &from_file("fn push() {}"));
        assert!(!section.markdown.contains("~~~"), "{}", section.markdown);
        assert_eq!(section.refused[0].why, "it is markup, not a sentence");
    }
}
