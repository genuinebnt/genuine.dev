//! "Split into a series" (docs/AGENT-PLAN.md §65.4, C5): the part boundaries are the editor's, cut at headings by rule; the
//! model only names each part and writes the one-line recap that opens it. Its answer is judged before the editor sees it,
//! so a proposal can never carry a block, a repeated title or a recap that is not one plain line.

use std::sync::Arc;

use axum::Json;
use axum::extract::State;
use axum::http::HeaderMap;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;

use super::{MAX_DOCUMENT_LEN, answer_with, check_ai_rate_limit, load, within_budget};
use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::app::writing::{self, Refused};
use crate::domain::AiFeature;
use crate::domain::series_split::{MAX_PARTS, MAX_RECAP_CHARS, MAX_TITLE_CHARS, MIN_PARTS};
use crate::infra::ai_usage::{self, Call};
use crate::infra::ratelimit::RateLimiter;

/// How much of one part the model reads: enough to name it, not the whole post again.
const PART_EXCERPT_CHARS: usize = 3_000;

const RULES: &str = "You split a long technical blog post into a series. The editor has already cut the post into parts at its headings; \
you name each part and write the recap that opens it. Answer with only a JSON array with one object per part, in order, each \
{\"title\": ..., \"recap\": ...}. A title is short and specific (under 70 characters), does not start with \"Part\" and no two \
titles are alike. The recap is one plain sentence of at most 220 characters, with no Markdown: for the first part it says what \
the part covers; for each later part it says what the earlier parts established, so a reader who starts there is caught up. \
Use only what the post says.";

#[derive(Deserialize)]
pub struct SplitReq {
    #[serde(default)]
    title: String,
    /// The post's address, for the usage log.
    #[serde(default)]
    slug: String,
    parts: Vec<SplitReqPart>,
}

#[derive(Deserialize)]
struct SplitReqPart {
    #[serde(default)]
    heading: String,
    markdown: String,
}

#[derive(Serialize, Debug, PartialEq, Eq)]
pub struct NamedPart {
    title: String,
    recap: String,
}

#[derive(Serialize)]
pub struct SplitOut {
    parts: Vec<NamedPart>,
}

#[derive(Deserialize)]
struct RawPart {
    #[serde(default)]
    title: String,
    #[serde(default)]
    recap: String,
}

/// Names the parts of a post the editor has cut.
pub async fn names(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(req): Json<SplitReq>,
) -> Result<Json<SplitOut>, ApiError> {
    check_ai_rate_limit(
        &limiter,
        &headers,
        "split",
        20,
        std::time::Duration::from_secs(60),
    )?;
    if !(MIN_PARTS..=MAX_PARTS).contains(&req.parts.len()) {
        return Err(ApiError::BadRequest(format!(
            "a series has {MIN_PARTS} to {MAX_PARTS} parts"
        )));
    }
    let total: usize = req.parts.iter().map(|part| part.markdown.len()).sum();
    if total > MAX_DOCUMENT_LEN {
        return Err(ApiError::BadRequest(
            "the post is too long to split in one go".to_owned(),
        ));
    }
    let settings = load(&pool).await?;
    ai_usage::admit(&pool, AiFeature::Rewrite).await?;
    let first = writing::asked(RULES.to_owned(), prompt(&req));
    let count = req.parts.len();
    let call = Call::owners(&pool, AiFeature::Rewrite, "Split into a series").about_slug(&req.slug);
    let parts = within_budget(super::REQUEST_BUDGET, async {
        writing::rounds(
            first,
            "Answer again with only the JSON array.",
            |messages| answer_with(&settings, messages, &[], &call),
            |answer| named(answer, count).map_err(Refused::whole),
        )
        .await?
        .map_err(|why| {
            ApiError::AiProvider(format!("The parts could not be named: {why} Ask again."))
        })
    })
    .await?;
    Ok(Json(SplitOut { parts }))
}

fn prompt(req: &SplitReq) -> String {
    let mut out = String::new();
    if !req.title.trim().is_empty() {
        out.push_str(&format!("Post title: {}\n\n", req.title.trim()));
    }
    for (index, part) in req.parts.iter().enumerate() {
        let excerpt: String = part
            .markdown
            .trim()
            .chars()
            .take(PART_EXCERPT_CHARS)
            .collect();
        let heading = if part.heading.trim().is_empty() {
            "the opening".to_owned()
        } else {
            format!("“{}”", part.heading.trim())
        };
        out.push_str(&format!(
            "Part {} starts at {heading}:\n---\n{excerpt}\n---\n\n",
            index + 1
        ));
    }
    out.push_str(&format!("Answer with {} objects.", req.parts.len()));
    out
}

/// The parts in the model's answer, or why it cannot be used.
fn named(answer: &str, count: usize) -> Result<Vec<NamedPart>, String> {
    judge(writing::array_in(answer)?, count)
}

fn judge(raw: Vec<RawPart>, count: usize) -> Result<Vec<NamedPart>, String> {
    if raw.len() != count {
        return Err(format!(
            "there are {count} parts and you gave {} objects.",
            raw.len()
        ));
    }
    let mut parts: Vec<NamedPart> = Vec::with_capacity(count);
    for (index, part) in raw.into_iter().enumerate() {
        let number = index + 1;
        let title = part.title.trim().to_owned();
        let recap = part.recap.split_whitespace().collect::<Vec<_>>().join(" ");
        if title.is_empty() || title.chars().count() > MAX_TITLE_CHARS {
            return Err(format!(
                "part {number} needs a title under {MAX_TITLE_CHARS} characters."
            ));
        }
        if parts
            .iter()
            .any(|seen| seen.title.eq_ignore_ascii_case(&title))
        {
            return Err(format!("part {number} repeats the title \"{title}\"."));
        }
        if recap.chars().count() > MAX_RECAP_CHARS || recap.contains(":::") || recap.contains('`') {
            return Err(format!(
                "part {number}'s recap must be one plain sentence with no Markdown."
            ));
        }
        parts.push(NamedPart { title, recap });
    }
    Ok(parts)
}

#[cfg(test)]
mod tests {
    use super::*;

    const GOOD: &str = r#"[{"title":"Why locks exist","recap":"The problem of shared state."},{"title":"Mutex and RwLock","recap":"Part one set up the problem."}]"#;

    #[test]
    fn a_good_answer_names_every_part() {
        assert_eq!(named(GOOD, 2).expect("good")[1].title, "Mutex and RwLock");
    }

    #[test]
    fn an_answer_that_does_not_fit_the_parts_says_why() {
        assert!(named(GOOD, 3).unwrap_err().contains("there are 3 parts"));
        let same = r#"[{"title":"Locks","recap":"a"},{"title":"locks","recap":"b"}]"#;
        assert!(named(same, 2).unwrap_err().contains("repeats the title"));
    }

    #[test]
    fn a_recap_that_is_markdown_is_refused_and_whitespace_is_folded_into_one_line() {
        let block = vec![
            RawPart {
                title: "A".into(),
                recap: ":::callout note\nx\n:::".into(),
            },
            RawPart {
                title: "B".into(),
                recap: "ok".into(),
            },
        ];
        assert!(judge(block, 2).unwrap_err().contains("plain sentence"));
        let folded = judge(
            vec![
                RawPart {
                    title: " A ".into(),
                    recap: "one\n two".into(),
                },
                RawPart {
                    title: "B".into(),
                    recap: String::new(),
                },
            ],
            2,
        )
        .unwrap();
        assert_eq!(
            folded[0],
            NamedPart {
                title: "A".into(),
                recap: "one two".into()
            }
        );
    }
}
