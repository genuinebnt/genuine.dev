//! "Make it visual" (docs/AGENT-PLAN.md §65.4, C2 and C3): the assistant proposes other layouts for a section, and for a
//! whole post says where a richer block would help.
//!
//! The model answers with structured candidates (a JSON array), never prose to paste. Each candidate is judged here before
//! the editor sees it: it must render with no diagnostics, use only directives the catalogue lists for posts, and use only
//! the colours and tones the catalogue lists, so a layout can never invent a block or a colour. A candidate that fails is
//! reported with its reason instead of shown, and the model is asked once more when too few survive.

use std::sync::Arc;

use axum::Json;
use axum::extract::State;
use axum::http::HeaderMap;
use render::catalogue;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;

use super::compose::problems;
use super::{
    MAX_DOCUMENT_LEN, check_ai_rate_limit, check_max_len, directive_reference, load, within_budget,
};
use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::app::ports::{AiMessage, AiRequest, AiUsage, Role};
use crate::domain::AiFeature;
use crate::infra::ai::{self, Completed};
use crate::infra::ai_usage::{self, CallKind};
use crate::infra::ratelimit::RateLimiter;

/// Layouts shown side by side.
const MAX_LAYOUTS: usize = 3;
/// A first answer and one more when too few layouts survive.
const MAX_ATTEMPTS: usize = 2;
const MAX_TOKENS: u32 = 8_192;
/// Places a visual pass may point at, however many candidates it is shown (the plan's rule of three, W10).
const MAX_PLACES: usize = 3;
/// Blocks a visual pass sends to the model.
const MAX_CANDIDATES: usize = 8;

const LAYOUT_RULES: &str = "You are an editor for a technical blog who makes a section more visual without changing what it says. \
    You are given ONE section of a post as Markdown. Propose two or three different layouts for it, each using only the `:::` \
    directive blocks listed below (copy their syntax exactly) or plain Markdown (a list, a table). Rules: keep every sentence \
    and every fact of the section, add none, and keep its code blocks and links; choose a colour or tone only from the \
    values the directive's syntax lists, never invent a directive, a colour or a hex value; give figures a caption. The \
    layouts must differ in kind (for example cards, tabs, a matrix), not only in wording. Answer with ONLY a JSON array (no \
    prose, no fence) of two or three items: {\"name\": the layout's name in one or two words, \"note\": a few words on when it \
    reads best, \"markdown\": the complete replacement for the section}.";

const PASS_RULES: &str = "You are an editor for a technical blog who looks for places where a richer block would help a reader. \
    You are given numbered blocks of a post, each a candidate, as Markdown. For each one where a block from the list below would \
    clearly read better than what is there, answer with a replacement that keeps every sentence and fact and adds none; \
    skip the rest. Never invent a directive, a colour or a hex value; choose colours and tones only from the values the \
    syntax lists. Answer with ONLY a JSON array (no prose, no fence): {\"id\": the candidate's number, \"kind\": the \
    directive or shape you used, \"why\": one short sentence for the author, \"markdown\": the complete replacement for \
    that block}. When nothing needs a richer block, answer []. After the array, nothing else.";

#[derive(Deserialize)]
pub struct LayoutsReq {
    /// The Markdown of the section, or of the whole post.
    section: String,
    #[serde(default)]
    title: String,
    /// Headings of the whole post, so the section is read in its place.
    #[serde(default)]
    outline: String,
}

#[derive(Serialize)]
pub struct Layout {
    name: String,
    note: String,
    markdown: String,
    /// The catalogue directives the layout uses, for the card's line under it.
    directives: Vec<String>,
}

#[derive(Serialize)]
pub struct Rejected {
    name: String,
    why: String,
}

#[derive(Serialize)]
pub struct LayoutsOut {
    layouts: Vec<Layout>,
    /// Candidates the model gave that were not shown, and why, so a missing layout is explained.
    rejected: Vec<Rejected>,
}

#[derive(Deserialize)]
struct RawLayout {
    #[serde(default)]
    name: String,
    #[serde(default)]
    note: String,
    markdown: String,
}

/// Proposes up to three layouts for a section.
pub async fn layouts(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(req): Json<LayoutsReq>,
) -> Result<Json<LayoutsOut>, ApiError> {
    check_ai_rate_limit(
        &limiter,
        &headers,
        "visual",
        20,
        std::time::Duration::from_secs(60),
    )?;
    check_max_len("section", &req.section, MAX_DOCUMENT_LEN)?;
    if req.section.trim().is_empty() {
        return Err(ApiError::BadRequest(
            "there is nothing to lay out".to_owned(),
        ));
    }
    let settings = Arc::new(load(&pool).await?);
    ai_usage::admit(&pool, AiFeature::Rewrite).await?;
    let first = vec![
        AiMessage {
            role: Role::System,
            content: format!("{LAYOUT_RULES}{}", directive_reference()),
        },
        AiMessage {
            role: Role::User,
            content: layouts_prompt(&req),
        },
    ];
    let outcome = within_budget(super::REQUEST_BUDGET, async {
        layout_rounds(first, &req.section, MAX_ATTEMPTS, |messages| {
            let settings = Arc::clone(&settings);
            Box::pin(async move {
                Ok(ai::complete(
                    &settings,
                    AiRequest {
                        messages,
                        max_tokens: MAX_TOKENS,
                    },
                )
                .await?)
            })
        })
        .await
    })
    .await?;
    for usage in &outcome.usage {
        ai_usage::record(
            &pool,
            CallKind::Feature(AiFeature::Rewrite),
            "make it visual",
            usage,
        )
        .await;
    }
    Ok(Json(LayoutsOut {
        layouts: outcome.layouts,
        rejected: outcome.rejected,
    }))
}

fn layouts_prompt(req: &LayoutsReq) -> String {
    let mut out = String::new();
    if !req.title.trim().is_empty() {
        out.push_str(&format!("Post title: {}\n", req.title.trim()));
    }
    if !req.outline.trim().is_empty() {
        out.push_str(&format!("Outline of the post:\n{}\n", req.outline.trim()));
    }
    out.push_str(&format!(
        "\nThe section to lay out:\n---\n{}\n---\n",
        req.section.trim_end()
    ));
    out
}

/// Why a candidate replacement may not be shown, or `None` when it passes every check the catalogue can make.
fn objection(markdown: &str, original: &str) -> Option<String> {
    if markdown.trim().is_empty() {
        return Some("it was empty".to_owned());
    }
    if markdown.trim() == original.trim() {
        return Some("it is the section as it is".to_owned());
    }
    if let Some(name) = catalogue::page_only_directives(markdown).first() {
        return Some(format!(
            ":::{name} is built for one page of the site, not a post"
        ));
    }
    if let Some(problem) = problems(markdown).first() {
        return Some(format!("line {}: {}", problem.line, problem.message));
    }
    if let Some(what) = render::proposal::problems(original, markdown).first() {
        return Some(format!("it may not add {what}"));
    }
    catalogue::choice_problems(markdown)
        .first()
        .map(|problem| format!("line {}: {}", problem.line, problem.message))
}

/// The catalogue directives that open a block in `markdown`, first use first.
fn directives_in(markdown: &str) -> Vec<String> {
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

/// The JSON array in a model's answer, however it was wrapped.
pub(super) fn json_array<T: for<'de> Deserialize<'de>>(answer: &str) -> Option<Vec<T>> {
    let start = answer.find('[')?;
    let end = answer.rfind(']')?;
    if end < start {
        return None;
    }
    serde_json::from_str(&answer[start..=end]).ok()
}

struct LayoutOutcome {
    layouts: Vec<Layout>,
    rejected: Vec<Rejected>,
    usage: Vec<AiUsage>,
}

pub(super) type Asked =
    std::pin::Pin<Box<dyn std::future::Future<Output = Result<Completed, ApiError>> + Send>>;

/// Asks, judges each candidate, and asks once more when fewer than two layouts passed. Separate from the handler so the
/// loop is tested with scripted answers.
async fn layout_rounds(
    mut messages: Vec<AiMessage>,
    original: &str,
    max_attempts: usize,
    mut ask: impl FnMut(Vec<AiMessage>) -> Asked,
) -> Result<LayoutOutcome, ApiError> {
    let mut layouts: Vec<Layout> = Vec::new();
    let mut rejected: Vec<Rejected> = Vec::new();
    let mut usage = Vec::new();
    for attempt in 1..=max_attempts {
        let completed = ask(messages.clone()).await?;
        usage.push(completed.usage);
        let Some(raw) = json_array::<RawLayout>(&completed.text) else {
            if attempt == max_attempts {
                return Err(ApiError::AiProvider(
                    "The layouts could not be read. Ask again.".to_owned(),
                ));
            }
            messages.push(AiMessage {
                role: Role::Assistant,
                content: completed.text,
            });
            messages.push(AiMessage {
                role: Role::User,
                content:
                    "That was not a JSON array of layouts. Answer again with only the JSON array."
                        .to_owned(),
            });
            continue;
        };
        let mut reasons: Vec<String> = Vec::new();
        for candidate in raw {
            let markdown = candidate.markdown.trim().to_owned();
            let name = if candidate.name.trim().is_empty() {
                format!("Layout {}", layouts.len() + rejected.len() + 1)
            } else {
                candidate.name.trim().to_owned()
            };
            match objection(&markdown, original) {
                Some(why) => {
                    reasons.push(format!("\"{name}\": {why}"));
                    rejected.push(Rejected { name, why });
                }
                None if layouts.iter().any(|seen| seen.markdown == markdown) => {}
                None if layouts.len() < MAX_LAYOUTS => layouts.push(Layout {
                    directives: directives_in(&markdown),
                    name,
                    note: candidate.note.trim().to_owned(),
                    markdown,
                }),
                None => {}
            }
        }
        if layouts.len() >= 2 || attempt == max_attempts {
            break;
        }
        messages.push(AiMessage {
            role: Role::Assistant,
            content: completed.text,
        });
        messages.push(AiMessage {
            role: Role::User,
            content: format!(
                "Only {} layout(s) could be used. Problems: {}\n\nAnswer again with two or three layouts as the same JSON array, fixing those problems.",
                layouts.len(),
                reasons.join("; ")
            ),
        });
    }
    Ok(LayoutOutcome {
        layouts,
        rejected,
        usage,
    })
}

// ── The visual pass ─────────────────────────────────────────────────────────────────────────────────────────────────

#[derive(Deserialize)]
pub struct PassReq {
    #[serde(default)]
    title: String,
    #[serde(default)]
    outline: String,
    /// The blocks the editor's own rules flagged, each as Markdown, numbered by the caller.
    candidates: Vec<PassCandidate>,
}

#[derive(Deserialize)]
pub struct PassCandidate {
    id: u32,
    markdown: String,
}

#[derive(Serialize)]
pub struct Place {
    id: u32,
    kind: String,
    why: String,
    markdown: String,
    directives: Vec<String>,
}

#[derive(Serialize)]
pub struct PassOut {
    places: Vec<Place>,
}

#[derive(Deserialize)]
struct RawPlace {
    id: u32,
    #[serde(default)]
    kind: String,
    #[serde(default)]
    why: String,
    markdown: String,
}

/// Confirms, for the blocks the editor's rules flagged, where a richer block would help and writes it.
pub async fn pass(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(req): Json<PassReq>,
) -> Result<Json<PassOut>, ApiError> {
    check_ai_rate_limit(
        &limiter,
        &headers,
        "visual-pass",
        10,
        std::time::Duration::from_secs(60),
    )?;
    let total: usize = req.candidates.iter().map(|c| c.markdown.len()).sum();
    if total > MAX_DOCUMENT_LEN {
        return Err(ApiError::BadRequest("those blocks are too long".to_owned()));
    }
    if req.candidates.is_empty() {
        return Ok(Json(PassOut { places: Vec::new() }));
    }
    let settings = load(&pool).await?;
    ai_usage::admit(&pool, AiFeature::Rewrite).await?;
    let candidates: Vec<&PassCandidate> = req.candidates.iter().take(MAX_CANDIDATES).collect();
    let messages = vec![
        AiMessage {
            role: Role::System,
            content: format!("{PASS_RULES}{}", directive_reference()),
        },
        AiMessage {
            role: Role::User,
            content: pass_prompt(&req, &candidates),
        },
    ];
    let completed = within_budget(super::REQUEST_BUDGET, async {
        Ok(ai::complete(
            &settings,
            AiRequest {
                messages,
                max_tokens: MAX_TOKENS,
            },
        )
        .await?)
    })
    .await?;
    ai_usage::record(
        &pool,
        CallKind::Feature(AiFeature::Rewrite),
        "visual pass",
        &completed.usage,
    )
    .await;
    let places = judge_places(&completed.text, &candidates).ok_or_else(|| {
        ApiError::AiProvider("The visual pass could not be read. Ask again.".to_owned())
    })?;
    Ok(Json(PassOut { places }))
}

fn pass_prompt(req: &PassReq, candidates: &[&PassCandidate]) -> String {
    let mut out = String::new();
    if !req.title.trim().is_empty() {
        out.push_str(&format!("Post title: {}\n", req.title.trim()));
    }
    if !req.outline.trim().is_empty() {
        out.push_str(&format!("Outline of the post:\n{}\n", req.outline.trim()));
    }
    for candidate in candidates {
        out.push_str(&format!(
            "\nCandidate {}:\n---\n{}\n---\n",
            candidate.id,
            candidate.markdown.trim_end()
        ));
    }
    out
}

/// The model's places that are real: it names a candidate it was shown, at most once, with a replacement the catalogue
/// accepts. At most three, in the order the candidates came. `None` when no JSON array was found.
fn judge_places(answer: &str, candidates: &[&PassCandidate]) -> Option<Vec<Place>> {
    let raw: Vec<RawPlace> = json_array(answer)?;
    let mut places: Vec<Place> = Vec::new();
    for item in raw {
        let Some(candidate) = candidates.iter().find(|c| c.id == item.id) else {
            continue;
        };
        let markdown = item.markdown.trim().to_owned();
        if places.iter().any(|seen| seen.id == item.id)
            || objection(&markdown, &candidate.markdown).is_some()
        {
            continue;
        }
        places.push(Place {
            id: item.id,
            kind: item.kind.trim().to_owned(),
            why: item.why.trim().to_owned(),
            directives: directives_in(&markdown),
            markdown,
        });
    }
    places.sort_by_key(|place| {
        candidates
            .iter()
            .position(|c| c.id == place.id)
            .unwrap_or(usize::MAX)
    });
    places.truncate(MAX_PLACES);
    Some(places)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Mutex;

    type Seen = Arc<Mutex<Vec<Vec<AiMessage>>>>;

    fn scripted(answers: Vec<&'static str>) -> (Seen, impl FnMut(Vec<AiMessage>) -> Asked) {
        let seen: Seen = Arc::new(Mutex::new(Vec::new()));
        let log = Arc::clone(&seen);
        let mut answers = answers.into_iter();
        let ask = move |messages: Vec<AiMessage>| -> Asked {
            log.lock().unwrap().push(messages);
            let text = answers.next().unwrap_or("[]").to_owned();
            Box::pin(async move {
                Ok(Completed {
                    text,
                    usage: AiUsage::default(),
                })
            })
        };
        (seen, ask)
    }

    const SECTION: &str = "Mutex guards one value. RwLock allows many readers.";
    const CARDS: &str = ":::cards\\n:::card blue \\\"Mutex\\\" \\\"owns: one value\\\"\\nGuards one value.\\n:::\\n:::";
    const MATRIX: &str = "| Lock | Use |\\n|---|---|\\n| Mutex | one value |";

    fn answer(layouts: &[(&str, &str)]) -> String {
        let items: Vec<String> = layouts
            .iter()
            .map(|(name, markdown)| {
                format!("{{\"name\":\"{name}\",\"note\":\"n\",\"markdown\":\"{markdown}\"}}")
            })
            .collect();
        format!("[{}]", items.join(","))
    }

    #[test]
    fn a_layout_with_an_unknown_directive_is_refused_with_the_reason() {
        let why = objection(":::tip-box tip \"x\"\ny\n:::", SECTION).unwrap();
        assert!(why.contains("unknown directive"), "{why}");
    }

    #[test]
    fn a_layout_with_an_invented_colour_is_refused() {
        let why = objection(
            ":::cards\n:::card chartreuse \"A\" \"b\"\nc\n:::\n:::",
            SECTION,
        )
        .unwrap();
        assert!(why.contains("`chartreuse` is not a colour"), "{why}");
    }

    #[test]
    fn a_page_only_directive_is_refused_in_a_post() {
        assert!(
            objection(":::now-chips\nrust\n:::", SECTION)
                .unwrap()
                .contains("one page")
        );
    }

    #[test]
    fn a_layout_that_would_run_script_is_refused() {
        let why = objection("<img src=/a.png onerror=alert(1)>", SECTION).unwrap();
        assert!(why.contains("`onerror`"), "{why}");
    }

    #[test]
    fn the_section_itself_and_an_empty_answer_are_not_layouts() {
        assert!(objection(SECTION, SECTION).is_some());
        assert!(objection("  ", SECTION).is_some());
        assert!(objection(&format!("{SECTION}\n"), SECTION).is_some());
    }

    #[tokio::test]
    async fn valid_layouts_are_returned_with_the_directives_they_use() {
        let text = answer(&[("Cards", CARDS), ("Matrix", MATRIX)]);
        let text: &'static str = Box::leak(text.into_boxed_str());
        let (seen, ask) = scripted(vec![text]);
        let outcome = layout_rounds(vec![], SECTION, 2, ask).await.unwrap();
        assert_eq!(outcome.layouts.len(), 2);
        assert_eq!(outcome.layouts[0].directives, vec!["cards"]);
        assert!(outcome.rejected.is_empty());
        assert_eq!(seen.lock().unwrap().len(), 1);
    }

    #[tokio::test]
    async fn too_few_survivors_ask_once_more_with_the_reasons_and_keep_the_first_good_one() {
        let first: &'static str = Box::leak(
            answer(&[("Cards", CARDS), ("Fancy", ":::tip-box x\\ny\\n:::")]).into_boxed_str(),
        );
        let second: &'static str = Box::leak(answer(&[("Matrix", MATRIX)]).into_boxed_str());
        let (seen, ask) = scripted(vec![first, second]);
        let outcome = layout_rounds(vec![], SECTION, 2, ask).await.unwrap();
        let names: Vec<_> = outcome.layouts.iter().map(|l| l.name.as_str()).collect();
        assert_eq!(names, vec!["Cards", "Matrix"]);
        assert_eq!(outcome.rejected.len(), 1);
        let second_prompt = seen.lock().unwrap()[1].clone();
        assert!(second_prompt.last().unwrap().content.contains("\"Fancy\""));
    }

    #[tokio::test]
    async fn an_answer_that_is_not_json_is_an_error_after_the_last_attempt() {
        let (_, ask) = scripted(vec!["Here are some ideas", "still prose"]);
        let error = layout_rounds(vec![], SECTION, 2, ask).await.err();
        assert!(matches!(error, Some(ApiError::AiProvider(_))));
    }

    #[tokio::test]
    async fn only_three_layouts_are_kept_and_a_repeat_is_dropped() {
        let text: &'static str = Box::leak(
            answer(&[
                ("A", CARDS),
                ("A again", CARDS),
                ("B", MATRIX),
                (
                    "C",
                    "1. Mutex guards one value.\\n2. RwLock allows many readers.",
                ),
                (
                    "D",
                    "- Mutex guards one value.\\n- RwLock allows many readers.",
                ),
            ])
            .into_boxed_str(),
        );
        let (_, ask) = scripted(vec![text]);
        let outcome = layout_rounds(vec![], SECTION, 2, ask).await.unwrap();
        assert_eq!(outcome.layouts.len(), 3);
        assert!(outcome.layouts.iter().all(|l| l.name != "A again"));
    }

    #[test]
    fn a_place_must_name_a_candidate_that_was_sent_and_pass_the_same_checks() {
        let sent = PassCandidate {
            id: 2,
            markdown: "- Mutex: one\n- RwLock: many".to_owned(),
        };
        let candidates = vec![&sent];
        let text = format!(
            "[{{\"id\":9,\"kind\":\"matrix\",\"why\":\"x\",\"markdown\":\"{MATRIX}\"}},{{\"id\":2,\"kind\":\"matrix\",\"why\":\"a table\",\"markdown\":\"{MATRIX}\"}},{{\"id\":2,\"kind\":\"again\",\"why\":\"twice\",\"markdown\":\"{MATRIX}\"}}]"
        );
        let places = judge_places(&text, &candidates).unwrap();
        assert_eq!(places.len(), 1);
        assert_eq!(places[0].why, "a table");
        assert!(judge_places("nothing to say", &candidates).is_none());
    }

    #[test]
    fn a_visual_pass_points_at_three_places_at_most() {
        let sent: Vec<PassCandidate> = (1..=5)
            .map(|id| PassCandidate {
                id,
                markdown: format!("- item {id}: a\n- item {id}: b"),
            })
            .collect();
        let candidates: Vec<&PassCandidate> = sent.iter().collect();
        let items: Vec<String> = (1..=5)
            .map(|id| format!("{{\"id\":{id},\"kind\":\"matrix\",\"why\":\"w\",\"markdown\":\"| A | B |\\n|---|---|\\n| item {id} | a |\"}}"))
            .collect();
        let places = judge_places(&format!("[{}]", items.join(",")), &candidates).unwrap();
        assert_eq!(
            places.iter().map(|p| p.id).collect::<Vec<_>>(),
            vec![1, 2, 3]
        );
    }
}
