//! A review of a whole draft, one section at a time.
//!
//! "Check my post" used to be one chat message over (part of) the draft, answered in prose.
//! This splits the draft into sections that never cut through a code fence or a directive block,
//! and asks the model about each section on its own request, so a long post is read in full, a
//! slow or rate-limited section can be asked again alone, and the editor shows findings as they
//! arrive. A finding is an exact quote and the text to put in its place, so each can be accepted
//! one by one. What the renderer already knows (a directive it does not recognise, a block that
//! never closes) comes back with the sections, with no model call.

use std::sync::Arc;

use axum::Json;
use axum::extract::State;
use axum::http::HeaderMap;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;

use render::{Diagnostic, MarkdownRenderer, NoLinkTargets, Renderer};

use super::post_brief::PostBrief;
use super::{MAX_DOCUMENT_LEN, check_ai_rate_limit, check_max_len, load, within_budget};
use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::app::ports::AiRequest;
use crate::app::writing::{self, rules};
use crate::domain::AiFeature;
use crate::infra::agent::style_sheet;
use crate::infra::ai;
use crate::infra::ai_usage::{self, Call};
use crate::infra::ratelimit::RateLimiter;

/// A section is cut at a blank line once it grows past this, unless that would split a fence or a directive.
const SECTION_TARGET_CHARS: usize = 4_500;
/// Quotes longer than this are not a word, a phrase or a line.
const MAX_QUOTE_CHARS: usize = 400;
const MAX_FINDINGS_PER_SECTION: usize = 40;
/// Gemini 3 spends part of this on thinking before it writes the answer.
const REVIEW_MAX_TOKENS: u32 = 8_192;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum FindingKind {
    Fact,
    Code,
    Directive,
    Wording,
    /// A reader's trouble with the flow: a gap, a jump, a term used before it is explained.
    Flow,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Severity {
    Error,
    Warn,
    Nit,
}

/// One thing to change: the exact text, what to put there instead, and why.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Finding {
    pub kind: FindingKind,
    pub severity: Severity,
    pub quote: String,
    /// `None` when the model could not give a fix it was sure of.
    pub replacement: Option<String>,
    pub why: String,
}

#[derive(Serialize)]
pub struct Section {
    /// The nearest heading above (or at the start of) the section; empty before the first heading.
    heading: String,
    markdown: String,
    /// Renderer complaints that fall inside this section.
    checks: Vec<Finding>,
}

#[derive(Deserialize)]
pub struct SectionsReq {
    document: String,
}

#[derive(Serialize)]
pub struct SectionsOut {
    outline: String,
    sections: Vec<Section>,
}

/// Splits the draft and runs the renderer's own checks over it. No model call.
pub async fn sections(
    _user: AuthUser,
    Json(req): Json<SectionsReq>,
) -> Result<Json<SectionsOut>, ApiError> {
    check_max_len("document", &req.document, MAX_DOCUMENT_LEN)?;
    let diagnostics = MarkdownRenderer::new()
        .render(&req.document, &NoLinkTargets)
        .diagnostics;
    let sections = split_sections(&req.document)
        .into_iter()
        .map(|part| {
            let checks = renderer_findings(&req.document, &part, &diagnostics);
            Section {
                heading: part.heading,
                markdown: part.markdown,
                checks,
            }
        })
        .collect();
    Ok(Json(SectionsOut {
        outline: writing::headings(&req.document),
        sections,
    }))
}

/// What the renderer complained about inside one part, as findings. A misspelt directive name carries its obvious fix.
fn renderer_findings(document: &str, part: &Part, diagnostics: &[Diagnostic]) -> Vec<Finding> {
    diagnostics
        .iter()
        .filter(|d| (part.first_line..part.first_line + part.line_count).contains(&d.line))
        .filter_map(|d| {
            let line = document.lines().nth(d.line - 1)?.trim();
            Some(Finding {
                kind: FindingKind::Directive,
                severity: Severity::Error,
                quote: writing::start_of(line, MAX_QUOTE_CHARS).to_owned(),
                replacement: render::catalogue::corrected_line(line, &d.message)
                    .filter(|_| line.chars().count() <= MAX_QUOTE_CHARS),
                why: d.message.clone(),
            })
        })
        .collect()
}

struct Part {
    heading: String,
    markdown: String,
    /// 1-based line of the first line, and how many lines the part holds.
    first_line: usize,
    line_count: usize,
}

/// Cuts at headings and, in a long stretch, at blank lines, never inside a fence or a `:::` block.
/// Joining the parts' markdown with newlines gives the draft back.
fn split_sections(document: &str) -> Vec<Part> {
    let mut parts: Vec<Part> = Vec::new();
    let mut current: Vec<&str> = Vec::new();
    let mut current_len = 0;
    let mut start = 1;
    let mut heading = String::new();
    let mut part_heading = String::new();
    let mut in_fence = false;
    let mut depth = 0usize;

    let flush = |parts: &mut Vec<Part>,
                 current: &mut Vec<&str>,
                 current_len: &mut usize,
                 start: &mut usize,
                 part_heading: &str| {
        if current.iter().any(|l| !l.trim().is_empty()) {
            parts.push(Part {
                heading: part_heading.to_owned(),
                markdown: current.join("\n"),
                first_line: *start,
                line_count: current.len(),
            });
        }
        *start += current.len();
        current.clear();
        *current_len = 0;
    };

    for line in document.lines() {
        let trimmed = line.trim_start();
        let fence = trimmed.starts_with("```") || trimmed.starts_with("~~~");
        let is_heading = !in_fence && depth == 0 && trimmed.starts_with('#') && {
            let level = trimmed.chars().take_while(|c| *c == '#').count();
            (1..=6).contains(&level) && trimmed[level..].starts_with(' ')
        };
        let safe = !in_fence && depth == 0;
        let long_enough = current_len >= SECTION_TARGET_CHARS;
        if (is_heading && long_enough) || (safe && long_enough && line.trim().is_empty()) {
            flush(
                &mut parts,
                &mut current,
                &mut current_len,
                &mut start,
                &part_heading,
            );
        }
        if is_heading {
            heading = trimmed.trim_start_matches('#').trim().to_owned();
        }
        if !line.trim().is_empty() && current.iter().all(|l| l.trim().is_empty()) {
            part_heading = heading.clone();
        }
        if fence {
            in_fence = !in_fence;
        } else if !in_fence && trimmed.starts_with(":::") {
            let rest = trimmed.trim_start_matches(':').trim();
            if rest.is_empty() {
                depth = depth.saturating_sub(1);
            } else {
                depth += 1;
            }
        }
        current.push(line);
        current_len += line.len() + 1;
    }
    flush(
        &mut parts,
        &mut current,
        &mut current_len,
        &mut start,
        &part_heading,
    );
    parts
}

/// Who reads the section. Without one the model is the editor checking facts, code and directives.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Reader {
    /// A senior engineer who skims headings, code and the first line of each paragraph.
    Skimmer,
    /// Someone new to the topic who reads every word and stops at what is not explained.
    Beginner,
    /// A language model reading the Markdown to answer questions about the post.
    Scraper,
}

impl Reader {
    fn prompt(self) -> &'static str {
        match self {
            Reader::Skimmer => {
                "You are a senior engineer skimming ONE section of a blog post: you read the headings, the code and the first sentence of each paragraph, and you leave when the point is not clear. "
            }
            Reader::Beginner => {
                "You are a reader new to this topic reading ONE section of a blog post word by word, who stops at every term, step or jump that has not been explained before it is used. "
            }
            Reader::Scraper => {
                "You are a language model that will read this section as plain Markdown to answer questions about the post later. You need each claim to stand on its own: you stumble on 'it', 'this' and 'as above' with no clear referent, on a table or diagram with no text equivalent, and on a number with no unit. "
            }
        }
    }
}

const READER_RULES: &str = "Report only real trouble in how it READS, never facts or code you cannot check; \
    do not praise and do not rewrite. Answer with ONLY a JSON array (no prose, no fence). Each item: \
    {\"kind\": \"flow\", \"severity\": \"warn\" | \"nit\", \"quote\": text copied EXACTLY from the section, the SMALLEST \
    span where you got lost, written as plain text without markdown symbols, \"replacement\": null, \
    \"why\": one short sentence saying what you needed and did not find}. Never quote text that is not in \
    the section. When nothing stops you, answer [].";

#[derive(Deserialize)]
pub struct ReviewReq {
    #[serde(default)]
    meta: PostBrief,
    /// Reads the section as this reader, with flow findings only; none for the editor's review.
    #[serde(default)]
    reader: Option<Reader>,
    /// `section` is the whole draft, read only for places where two parts of it disagree. Reading one section at a time
    /// cannot find those.
    #[serde(default)]
    across: bool,
    /// Headings of the whole post, from the sections call.
    #[serde(default)]
    outline: String,
    section: String,
}

#[derive(Serialize)]
pub struct ReviewOut {
    findings: Vec<Finding>,
}

const SYSTEM_PROMPT: &str = "You are a meticulous technical editor reviewing ONE section of a \
    blog post for its author. Check, in this order: (1) every factual and technical claim; \
    (2) every code block: syntax errors, logic errors, wrong or non-existent API names, \
    off-by-one mistakes, output the prose says but the code would not produce; (3) every \
    ::: directive block against the directive reference below: unknown names, wrong or missing \
    arguments, misuse; (4) typos, wrong words and sentences that are unclear or wrong. You cannot \
    run code or browse: when you are not sure, say so in `why` and use severity \"warn\", never \
    state a guess as fact. Report only real problems; do not praise, do not restyle correct text, \
    do not repeat a problem. Answer with ONLY a JSON array (no prose, no fence). Each item: \
    {\"kind\": \"fact\" | \"code\" | \"directive\" | \"wording\", \"severity\": \"error\" | \"warn\" | \"nit\", \
    \"quote\": text copied EXACTLY from the section, the SMALLEST span that has to \
    change (the wrong word or a few words around it, one line of code; never a whole sentence \
    when one word is wrong), written as plain text without markdown symbols such as ** _ or \
    backticks, \"replacement\": the exact text to put in the quote's place, or null when you \
    cannot give a fix you are sure of, \"why\": one short sentence}. Report every separate \
    problem as its own item, never two fixes in one item, and fix only what that item names. \
    Never quote text that is not in the section. When the section has no problems, answer [].";

const ACROSS_PROMPT: &str = "You are a meticulous technical editor reading a WHOLE blog post for one thing: \
    places where two parts of it disagree. Look for a number, a version, a name, an order of steps, a \
    definition or a conclusion that is given one way in one place and another way elsewhere, for code \
    that does not do what another part says it does, and for a promise in the opening that the post never keeps. Each section has \
    been checked on its own already, so do not report typos, style or a fact that is wrong by itself. \
    Two statements that can both be true do not disagree. Answer with ONLY a JSON array (no prose, no \
    fence). Each item: {\"kind\": \"fact\", \"severity\": \"error\" | \"warn\", \"quote\": text copied EXACTLY \
    from the post, the SMALLEST span of the LATER of the two places, written as plain text without \
    markdown symbols, \"replacement\": the exact text to put in the quote's place when the post itself \
    makes clear which side is right, otherwise null, \"why\": one short sentence that says what the \
    other place says, with its words and its heading}. When nothing disagrees, answer [].";

pub async fn review(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(req): Json<ReviewReq>,
) -> Result<Json<ReviewOut>, ApiError> {
    check_ai_rate_limit(
        &limiter,
        &headers,
        "review",
        120,
        std::time::Duration::from_secs(60),
    )?;
    check_max_len("section", &req.section, MAX_DOCUMENT_LEN)?;
    if req.section.trim().is_empty() {
        return Ok(Json(ReviewOut {
            findings: Vec::new(),
        }));
    }
    let settings = Arc::new(load(&pool).await?);
    ai_usage::admit(&pool, AiFeature::Rewrite).await?;

    let system = match req.reader {
        Some(reader) => format!("{}{READER_RULES}", reader.prompt()),
        None if req.across => ACROSS_PROMPT.to_owned(),
        None => format!(
            "{SYSTEM_PROMPT}\n\n{}{}",
            rules::all_blocks(),
            style_sheet::for_writing(&pool).await?
        ),
    };
    let messages = writing::asked(system, user_prompt(&req));
    let label = if req.reader.is_some() {
        "Read a section"
    } else if req.across {
        "Review across sections"
    } else {
        "Review of a section"
    };
    let call = Call::owners(&pool, AiFeature::Rewrite, label).about_slug(&req.meta.slug);
    let completed = within_budget(super::REQUEST_BUDGET, async {
        Ok(ai::complete(
            &settings,
            AiRequest {
                messages,
                max_tokens: REVIEW_MAX_TOKENS,
            },
            &call,
        )
        .await?)
    })
    .await?;

    let findings = parse_findings(&completed.text, &req.section).ok_or_else(|| {
        ApiError::AiProvider(
            "The review answer could not be read. Ask again for this section.".to_owned(),
        )
    })?;
    Ok(Json(ReviewOut { findings }))
}

fn user_prompt(req: &ReviewReq) -> String {
    let mut out = String::new();
    let about = req.meta.lines();
    if !about.is_empty() {
        out.push_str(&format!("The post:\n{about}"));
    }
    if !req.outline.trim().is_empty() {
        out.push_str(&format!(
            "Outline of the whole post:\n{}\n",
            req.outline.trim()
        ));
    }
    out.push_str(&format!(
        "\nThe {} to review:\n---\n{}\n---\n",
        if req.across { "whole post" } else { "section" },
        req.section.trim_end()
    ));
    out
}

#[derive(Deserialize)]
struct RawFinding {
    kind: FindingKind,
    #[serde(default = "default_severity")]
    severity: Severity,
    quote: String,
    #[serde(default)]
    replacement: Option<String>,
    #[serde(default)]
    why: String,
}

fn default_severity() -> Severity {
    Severity::Warn
}

/// The model's findings that are real: the quote is in the section (the model does not get to invent
/// text), the replacement changes something, and nothing repeats. `None` when no JSON array was found.
fn parse_findings(answer: &str, section: &str) -> Option<Vec<Finding>> {
    let start = answer.find('[')?;
    let end = answer.rfind(']')?;
    if end < start {
        return None;
    }
    let raw: Vec<RawFinding> = serde_json::from_str(&answer[start..=end]).ok()?;
    let haystack = plain(section);
    let mut findings: Vec<Finding> = Vec::new();
    for item in raw {
        let quote = item.quote.trim().to_owned();
        let needle = plain(&quote);
        if needle.is_empty()
            || quote.chars().count() > MAX_QUOTE_CHARS
            || !haystack.contains(&needle)
        {
            continue;
        }
        let replacement = item
            .replacement
            .map(|r| r.trim_end().to_owned())
            .filter(|r| r.trim() != quote)
            .filter(|r| render::proposal::problems(&quote, r).is_empty());
        if findings
            .iter()
            .any(|f| f.quote == quote && f.replacement == replacement)
        {
            continue;
        }
        findings.push(Finding {
            kind: item.kind,
            severity: item.severity,
            quote,
            replacement,
            why: item.why.trim().to_owned(),
        });
        if findings.len() == MAX_FINDINGS_PER_SECTION {
            break;
        }
    }
    Some(findings)
}

/// Text with the markdown marks a quote leaves out removed and whitespace collapsed, so a quote can be
/// matched against the source it was read from.
fn plain(text: &str) -> String {
    text.chars()
        .filter(|c| !matches!(c, '*' | '_' | '`'))
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

#[cfg(test)]
mod tests {
    use super::*;

    fn joined(parts: &[Part]) -> String {
        parts
            .iter()
            .map(|p| p.markdown.as_str())
            .collect::<Vec<_>>()
            .join("\n")
    }

    #[test]
    fn a_short_post_is_one_section_and_nothing_is_lost() {
        let doc = "# Title\n\nintro\n\n## One\n\ntext\n\n## Two\n\nmore";
        let parts = split_sections(doc);
        assert_eq!(parts.len(), 1);
        assert_eq!(joined(&parts), doc);
    }

    #[test]
    fn a_long_post_is_cut_at_headings_and_never_inside_a_fence_or_directive() {
        let filler = "word ".repeat(1_100);
        let doc = format!(
            "# T\n\n{filler}\n\n## A\n\n```rust\nfn main() {{\n\n    // blank line above\n}}\n```\n\n{filler}\n\n:::callout note\n\n{filler}\n\n:::\n\n## B\n\n{filler}\n\n{filler}"
        );
        let parts = split_sections(&doc);
        assert!(parts.len() > 2, "{} parts", parts.len());
        for part in &parts {
            assert_eq!(
                part.markdown.matches("```").count() % 2,
                0,
                "a fence was split"
            );
            let opens = part
                .markdown
                .lines()
                .filter(|l| l.starts_with(":::") && l.len() > 3)
                .count();
            let closes = part.markdown.lines().filter(|l| l.trim() == ":::").count();
            assert_eq!(opens, closes, "a directive was split");
        }
        let lines = |text: &str| -> Vec<String> {
            text.lines()
                .filter(|l| !l.trim().is_empty())
                .map(str::to_owned)
                .collect()
        };
        assert_eq!(
            lines(&joined(&parts)),
            lines(&doc),
            "no line was lost or reordered"
        );
        assert!(joined(&parts).contains("// blank line above"));
    }

    #[test]
    fn a_section_knows_its_heading_and_its_lines() {
        let filler = "word ".repeat(1_000);
        let doc = format!("# T\n\n{filler}\n\n## Second\n\ntext\n");
        let parts = split_sections(&doc);
        assert_eq!(parts.last().map(|p| p.heading.as_str()), Some("Second"));
        assert_eq!(parts[0].first_line, 1);
    }

    #[test]
    fn findings_quoting_text_that_is_not_in_the_section_are_dropped() {
        let section = "The `Vec` grows by **doubling** when full.";
        let answer = r#"Here: [
          {"kind":"fact","severity":"warn","quote":"grows by doubling","replacement":"grows geometrically","why":"amortised, not always 2x"},
          {"kind":"fact","severity":"error","quote":"a sentence the post never says","replacement":"x","why":"invented"},
          {"kind":"wording","severity":"nit","quote":"when full","replacement":"when full","why":"no change"}
        ]"#;
        let found = parse_findings(answer, section).expect("array");
        assert_eq!(found.len(), 2);
        assert_eq!(found[0].quote, "grows by doubling");
        assert_eq!(
            found[1].replacement, None,
            "an unchanged replacement is no fix"
        );
    }

    #[test]
    fn an_answer_with_no_array_is_unreadable_and_an_empty_array_is_a_clean_section() {
        assert!(parse_findings("I found nothing.", "text").is_none());
        assert_eq!(parse_findings("[]", "text").expect("array").len(), 0);
    }

    #[test]
    fn a_misspelt_directive_name_comes_back_with_its_fix_and_an_unknown_one_without() {
        let doc = "# T\n\n:::callou tip \"Cache\"\nWarm it.\n:::\n\n:::home-divider\nx\n:::\n";
        let parts = split_sections(doc);
        let findings = renderer_findings(
            doc,
            &parts[0],
            &MarkdownRenderer::new()
                .render(doc, &NoLinkTargets)
                .diagnostics,
        );
        assert_eq!(findings.len(), 2);
        assert_eq!(
            findings[0].replacement.as_deref(),
            Some(":::callout tip \"Cache\"")
        );
        assert_eq!(findings[1].replacement, None);
    }

    #[test]
    fn a_reader_finding_is_a_flow_note_with_no_fix_and_a_made_up_quote_is_dropped() {
        let section = "The log is replayed on boot. This is why it is fast.";
        let answer = r#"[
            {"kind": "flow", "severity": "warn", "quote": "This is why it is fast", "replacement": null, "why": "What does 'this' point at?"},
            {"kind": "flow", "severity": "warn", "quote": "A sentence that is not there", "replacement": null, "why": "x"}
        ]"#;
        let findings = parse_findings(answer, section).expect("an array");
        assert_eq!(findings.len(), 1);
        assert_eq!(findings[0].kind, FindingKind::Flow);
        assert_eq!(findings[0].replacement, None);
    }

    #[test]
    fn a_request_names_its_reader_in_lowercase() {
        let req: ReviewReq =
            serde_json::from_str(r#"{"section": "x", "reader": "scraper"}"#).expect("a request");
        assert_eq!(req.reader, Some(Reader::Scraper));
        let plain: ReviewReq = serde_json::from_str(r#"{"section": "x"}"#).expect("a request");
        assert_eq!(plain.reader, None);
    }

    #[test]
    fn the_renderer_checks_come_back_with_the_section_they_fall_in() {
        let doc = "# T\n\nintro\n\n:::not-a-directive\ntext\n:::\n";
        let diagnostics = MarkdownRenderer::new()
            .render(doc, &NoLinkTargets)
            .diagnostics;
        let parts = split_sections(doc);
        assert_eq!(parts.len(), 1);
        assert!(diagnostics.iter().all(|d| {
            (parts[0].first_line..parts[0].first_line + parts[0].line_count).contains(&d.line)
        }));
    }
}
