//! "Make it visual" (docs/AGENT-PLAN.md §65.4, C2 and C3): the assistant proposes other layouts for a section, and for a
//! whole post says where a richer block would help.
//!
//! The model answers with structured candidates (a JSON array), never prose to paste. Each candidate is judged here before
//! the editor sees it: it must render with no diagnostics, use only directives the catalogue lists for posts, and use only
//! the colours and tones the catalogue lists, so a layout can never invent a block or a colour. A candidate that fails is
//! reported with its reason instead of shown, and the model is asked again when too few survive.

use std::future::Future;
use std::sync::Arc;

use axum::Json;
use axum::extract::State;
use axum::http::HeaderMap;
use render::catalogue;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;

use super::{
    MAX_DOCUMENT_LEN, answer_with, check_ai_rate_limit, check_max_len, load, within_budget,
};
use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::app::ports::AiMessage;
use crate::app::writing::{self, Refused, rules};
use crate::domain::AiFeature;
use crate::infra::agent::style_sheet;
use crate::infra::ai_usage::{self, Call};
use crate::infra::ratelimit::RateLimiter;

/// Layouts shown side by side.
const MAX_LAYOUTS: usize = 3;
/// Places a visual pass may point at, however many candidates it is shown (the plan's rule of three, W10).
const MAX_PLACES: usize = 3;
/// Blocks a visual pass sends to the model.
const MAX_CANDIDATES: usize = 8;

const LAYOUT_RULES: &str = "You are an editor for a technical blog who makes a section more visual without changing what it says. \
    You are given ONE section of a post as Markdown. Propose two or three different layouts for it, each using only the `:::` \
    directive blocks listed below or plain Markdown (a list, a table). Keep every sentence and every fact of the section, add \
    none, and keep its code blocks and links; give figures a caption. The \
    layouts must differ in kind (for example cards, tabs, a matrix), not only in wording. Answer with ONLY a JSON array (no \
    prose, no fence) of two or three items: {\"name\": the layout's name in one or two words, \"note\": a few words on when it \
    reads best, \"markdown\": the complete replacement for the section}.";

const PASS_RULES: &str = "You are an editor for a technical blog who looks for places where a richer block would help a reader. \
    You are given numbered blocks of a post, each a candidate, as Markdown. For each one where a block from the list below would \
    clearly read better than what is there, answer with a replacement that keeps every sentence and fact and adds none; \
    skip the rest. Answer with ONLY a JSON array (no prose, no fence): {\"id\": the candidate's number, \"kind\": the \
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
    /// The post's address, for the usage log.
    #[serde(default)]
    slug: String,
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
    let settings = load(&pool).await?;
    ai_usage::admit(&pool, AiFeature::Rewrite).await?;
    let first = writing::asked(
        told(LAYOUT_RULES, &style_sheet::for_writing(&pool).await?),
        layouts_prompt(&req),
    );
    let call = Call::owners(&pool, AiFeature::Rewrite, "Make it visual").about_slug(&req.slug);
    let outcome = within_budget(super::REQUEST_BUDGET, async {
        layout_rounds(first, &req.section, |messages| {
            answer_with(&settings, messages, &[], &call)
        })
        .await
    })
    .await?;
    Ok(Json(LayoutsOut {
        layouts: outcome.layouts,
        rejected: outcome.rejected,
    }))
}

/// What the model is told for either question: its own rules, then the ones for every text of the blog.
fn told(own: &str, style: &str) -> String {
    format!(
        "{own}\n\nWhich block shows what:\n\n{}\n{} {}\n\n{}{style}",
        rules::FIGURES,
        rules::BLOCKS,
        rules::DRAWINGS,
        rules::all_blocks()
    )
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
    let faults = writing::faults(original, markdown);
    if !faults.none() {
        return Some(faults.told());
    }
    catalogue::choice_problems(markdown)
        .first()
        .map(|problem| format!("line {}: {}", problem.line, problem.message))
}

struct LayoutOutcome {
    layouts: Vec<Layout>,
    rejected: Vec<Rejected>,
}

const ONLY_JSON: &str = "Answer again with only the whole JSON array, with that put right.";

/// Asks, judges each candidate, and asks again while fewer than two layouts passed. One is enough after a second answer. Separate
/// from the handler so the loop is tested with scripted answers.
async fn layout_rounds<Answer>(
    messages: Vec<AiMessage>,
    original: &str,
    ask: impl FnMut(Vec<AiMessage>) -> Answer,
) -> Result<LayoutOutcome, ApiError>
where
    Answer: Future<Output = Result<String, ApiError>>,
{
    let mut layouts: Vec<Layout> = Vec::new();
    let mut rejected: Vec<Rejected> = Vec::new();
    let mut answers = 0;
    let ended = writing::rounds(messages, ONLY_JSON, ask, |answer| {
        answers += 1;
        let raw = writing::array_in::<RawLayout>(answer).map_err(Refused::whole)?;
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
                    directives: writing::blocks_in(&markdown),
                    name,
                    note: candidate.note.trim().to_owned(),
                    markdown,
                }),
                None => {}
            }
        }
        if layouts.len() >= 2 || (answers > 1 && !layouts.is_empty()) {
            return Ok(());
        }
        Err(Refused {
            why: format!(
                "Only {} layout(s) could be used, and two or three are wanted. Problems: {}",
                layouts.len(),
                reasons.join("; ")
            ),
            // The reasons are shown to the author in place of the layouts.
            otherwise: Some(()),
        })
    })
    .await?;
    ended.map_err(|_| {
        ApiError::AiProvider("The layouts could not be read. Ask again.".to_owned())
    })?;
    Ok(LayoutOutcome { layouts, rejected })
}

// ── The visual pass ─────────────────────────────────────────────────────────────────────────────────────────────────

#[derive(Deserialize)]
pub struct PassReq {
    #[serde(default)]
    title: String,
    #[serde(default)]
    outline: String,
    /// The post's address, for the usage log.
    #[serde(default)]
    slug: String,
    /// The blocks the editor's own rules flagged, each as Markdown, numbered by the caller.
    candidates: Vec<PassCandidate>,
}

#[derive(Deserialize)]
pub struct PassCandidate {
    id: u32,
    markdown: String,
}

#[derive(Debug, Serialize)]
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
    let messages = writing::asked(
        told(PASS_RULES, &style_sheet::for_writing(&pool).await?),
        pass_prompt(&req, &candidates),
    );
    let call = Call::owners(&pool, AiFeature::Rewrite, "Visual pass").about_slug(&req.slug);
    let places = within_budget(super::REQUEST_BUDGET, async {
        writing::rounds(
            messages,
            ONLY_JSON,
            |messages| answer_with(&settings, messages, &[], &call),
            |answer| judge_places(answer, &candidates),
        )
        .await?
        .map_err(|_| {
            ApiError::AiProvider("The visual pass could not be read. Ask again.".to_owned())
        })
    })
    .await?;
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
/// accepts. At most three, in the order the candidates came. Asked again when a replacement was refused; the places that were good
/// stand if no better answer comes.
fn judge_places(
    answer: &str,
    candidates: &[&PassCandidate],
) -> Result<Vec<Place>, Refused<Vec<Place>>> {
    let raw: Vec<RawPlace> = writing::array_in(answer).map_err(Refused::whole)?;
    let mut places: Vec<Place> = Vec::new();
    let mut objections: Vec<String> = Vec::new();
    for item in raw {
        let Some(candidate) = candidates.iter().find(|c| c.id == item.id) else {
            continue;
        };
        let markdown = item.markdown.trim().to_owned();
        if places.iter().any(|seen| seen.id == item.id) {
            continue;
        }
        if let Some(why) = objection(&markdown, &candidate.markdown) {
            objections.push(format!("candidate {}: {why}", item.id));
            continue;
        }
        places.push(Place {
            id: item.id,
            kind: item.kind.trim().to_owned(),
            why: item.why.trim().to_owned(),
            directives: writing::blocks_in(&markdown),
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
    if objections.is_empty() {
        return Ok(places);
    }
    Err(Refused {
        why: objections.join("\n"),
        otherwise: Some(places),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::api::ai::scripted::scripted;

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
        assert!(why.contains("Unknown directive `:::tip-box`"), "{why}");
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
        let outcome = layout_rounds(vec![], SECTION, ask).await.unwrap();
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
        let outcome = layout_rounds(vec![], SECTION, ask).await.unwrap();
        let names: Vec<_> = outcome.layouts.iter().map(|l| l.name.as_str()).collect();
        assert_eq!(names, vec!["Cards", "Matrix"]);
        assert_eq!(outcome.rejected.len(), 1);
        let second_prompt = seen.lock().unwrap()[1].clone();
        assert!(second_prompt.last().unwrap().content.contains("\"Fancy\""));
    }

    #[tokio::test]
    async fn an_answer_that_is_not_json_is_an_error_after_the_last_attempt() {
        let (_, ask) = scripted(vec!["Here are some ideas", "still prose"]);
        let error = layout_rounds(vec![], SECTION, ask).await.err();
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
        let outcome = layout_rounds(vec![], SECTION, ask).await.unwrap();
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
        let Ok(places) = judge_places(&text, &candidates) else {
            panic!("a good place")
        };
        assert_eq!(places.len(), 1);
        assert_eq!(places[0].why, "a table");
        let unread = judge_places("nothing to say", &candidates).unwrap_err();
        assert!(unread.otherwise.is_none());
        let broken = r#"[{"id":2,"markdown":":::nonsuch\nx\n:::"}]"#;
        let refused = judge_places(broken, &candidates).unwrap_err();
        assert!(refused.why.contains("candidate 2"), "{}", refused.why);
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
