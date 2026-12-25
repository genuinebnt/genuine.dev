//! The editor's block composer: describe a block (or ask for a change to the selection) and get
//! back Markdown that has already been through the renderer.
//!
//! The editor's older single-shot `suggest` endpoint is gone; this does it with the draft in view and a check: the
//! prompt carries the document's metadata, its outline, the blocks around the caret and excerpts
//! from the rest of the site, plus the directive reference generated from the render crate's
//! catalogue. What a rule can mend (a misspelt name, a fence left open, an argument with a default)
//! is mended at once; the answer is then rendered, and when the renderer reports a problem (an unknown
//! directive, a missing child) the model is shown the diagnostics and
//! asked to fix them ([`writing::rounds`]). The editor shows what is left as a warning,
//! so a broken block is never inserted silently.

use std::future::Future;
use std::sync::Arc;
use std::time::Duration;

use axum::Json;
use axum::extract::State;
use axum::http::HeaderMap;
use base64::Engine;
use base64::prelude::BASE64_STANDARD;
use render::Diagnostic;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;

use super::hands::{By, Hands};
use super::post_brief::PostBrief;
use super::{
    MAX_DOCUMENT_LEN, MAX_INSTRUCTION_LEN, check_ai_rate_limit, check_max_len, load,
    retrieve_context,
};
use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::app::ports::{AiFile, AiMessage, Role};
use crate::app::writing::{self, Judged, Refused, SHOWN, rules};
use crate::cpu;
use crate::domain::attached_file::FileKind;
use crate::domain::{AiFeature, AiSettings, SmallJob};
use crate::infra::agent::style_sheet;
use crate::infra::ai;
use crate::infra::ai_usage::{self, Call};
use crate::infra::ratelimit::RateLimiter;

const SYSTEM_PROMPT: &str = "You are a writing assistant inside a technical blog's editor. The author describes a block \
    to write at the caret, or asks for a change to the text they selected. Answer with the Markdown to insert, and nothing \
    else: no preamble, no explanation, no code fence around the whole answer, no surrounding quotes. Your entire answer \
    goes into the draft, so anything extra is published.\n\n\
    Write in the voice and at the depth of the existing draft. Do not repeat what the surrounding text already says. When the \
    description calls for a directive block, use the one that fits best; when plain Markdown serves better, use that. When the \
    author changes selected text (shorten, friendlier, fix, explain), keep the same kind of block and do not wrap it in a \
    directive unless they ask for one.";

#[derive(Deserialize, Default)]
pub struct ComposeReq {
    instruction: String,
    /// The selected text. Empty means "write something new at the caret".
    #[serde(default)]
    selection: String,
    /// The text of the blocks just above the caret.
    #[serde(default)]
    before: String,
    /// The text of the blocks just below it.
    #[serde(default)]
    after: String,
    /// `before` and `after` are the section `selection` stands in, for a block that cannot be judged without it.
    #[serde(default)]
    with_section: bool,
    /// The whole draft as Markdown.
    #[serde(default)]
    document: String,
    #[serde(default)]
    meta: PostBrief,
    /// A task on plain text (a summary, alt text, tags, titles, a first draft from notes): one
    /// unchecked answer, no directive reference and no repair rounds, because nothing here is
    /// a block the renderer would check. `selection` is the material the instruction works on.
    #[serde(default)]
    text_only: bool,
    /// An earlier answer the editor's own checks turned back, to be corrected: they run where this route cannot (the
    /// Mermaid parser is the reader's, and a demo is run in the sandbox after the answer is made).
    #[serde(default)]
    previous: Option<Previous>,
    /// Pictures the instruction is about, base64: a photo to redraw, or how the answer so far looks. They go to the model
    /// and nowhere else. Ask `GET /admin/ai/availability` first whether the model reads pictures.
    #[serde(default)]
    pictures: Vec<String>,
    /// Asks for one sentence to the author on what was done, returned as `said` and never as part of the Markdown.
    #[serde(default)]
    say: bool,
    /// The kind of block that was asked about, or that it is to become, when the author asked about one item of the draft; `text` for
    /// words. The light model may start on that, and the author's keeping or discarding it is what its work is judged by.
    #[serde(default)]
    item: Option<String>,
}

/// The most pictures one request carries.
pub(super) const MAX_PICTURES: usize = 2;
const MAX_PICTURE_BYTES: usize = 4 * 1024 * 1024;
/// Room for the draft and two pictures in base64.
pub(in crate::api) const BODY_LIMIT: usize = 14 * 1024 * 1024;

/// The pictures of a request, each checked by its bytes, for a model that reads them.
async fn checked_pictures(
    encoded: &[String],
    settings: &AiSettings,
) -> Result<Vec<AiFile>, ApiError> {
    if encoded.is_empty() {
        return Ok(Vec::new());
    }
    if encoded.len() > MAX_PICTURES {
        return Err(ApiError::BadRequest(format!(
            "send at most {MAX_PICTURES} pictures"
        )));
    }
    if !ai::senses::of(settings).await.reads.images {
        return Err(ApiError::BadRequest(format!(
            "{} does not read pictures. Choose another model in Settings → AI",
            settings.model
        )));
    }
    encoded
        .iter()
        .map(|text| {
            let content = BASE64_STANDARD
                .decode(text)
                .map_err(|_| ApiError::BadRequest("a picture is not valid base64".to_owned()))?;
            if content.len() > MAX_PICTURE_BYTES {
                return Err(ApiError::BadRequest(
                    "a picture is larger than 4 MB".to_owned(),
                ));
            }
            FileKind::sniff(&content)
                .filter(|kind| kind.is_picture())
                .map(|kind| AiFile {
                    media_type: kind.media_type(),
                    content,
                })
                .ok_or_else(|| {
                    ApiError::BadRequest("a picture is PNG, JPEG, WebP or GIF".to_owned())
                })
        })
        .collect()
}

#[derive(Deserialize)]
pub struct Previous {
    markdown: String,
    /// What the check said, in words.
    problem: String,
}

#[derive(Serialize)]
pub struct ComposeOut {
    markdown: String,
    /// What the renderer still objects to after the last attempt; empty when the block is clean.
    diagnostics: Vec<Diagnostic>,
    attempts: usize,
    /// The catalogue directives the answer uses, so the card can name them.
    directives: Vec<String>,
    /// What the model says it did, when `say` asked for that and it answered.
    said: Option<String>,
    /// Which model it is by, while the owner has the site choose.
    #[serde(skip_serializing_if = "Option::is_none")]
    by: Option<By>,
}

/// What kind of small work a request is; none when the model of the owner's own work is to do it from the start, as for everything that
/// was not asked about one item. An answer the editor's checks turned back was already tried.
fn small_job_of(req: &ComposeReq) -> Option<SmallJob> {
    if req.previous.is_some() {
        return None;
    }
    writing::small_job(&req.selection, req.item.as_deref()?)
}

pub async fn compose(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(req): Json<ComposeReq>,
) -> Result<Json<ComposeOut>, ApiError> {
    let req = with_near_neighbours(req);
    check_ai_rate_limit(&limiter, &headers, "compose", 30, Duration::from_secs(60))?;
    check_max_len("instruction", &req.instruction, MAX_INSTRUCTION_LEN)?;
    check_max_len("selection", &req.selection, MAX_DOCUMENT_LEN)?;
    check_max_len("document", &req.document, MAX_DOCUMENT_LEN)?;
    if let Some(previous) = &req.previous {
        check_max_len("previous", &previous.markdown, MAX_DOCUMENT_LEN)?;
        check_max_len("problem", &previous.problem, MAX_INSTRUCTION_LEN)?;
    }
    if req.instruction.trim().is_empty() {
        return Err(ApiError::BadRequest("describe what to write".to_owned()));
    }
    let settings = load(&pool).await?;
    let pictures = checked_pictures(&req.pictures, &settings).await?;
    let feature = if req.selection.trim().is_empty() {
        AiFeature::Continue
    } else {
        AiFeature::Rewrite
    };
    let features = ai_usage::admit(&pool, feature).await?;

    // "Send only the selected block" is the owner's privacy setting: a change to a selection then
    // goes out without the draft around it and without site excerpts, as it does for `suggest`. A figure keeps its section
    // when the owner allowed that.
    let selection_only = features.selection_only && !req.selection.trim().is_empty();
    let req = if selection_only {
        without_the_draft(req, features.section_with_block)
    } else {
        req
    };
    let site_excerpts = if selection_only || req.text_only {
        String::new()
    } else {
        retrieve_context(&pool, &req.instruction).await.0
    };
    let style = style_sheet::for_writing(&pool).await?;
    let mut first = opening_messages(&req, &style, &site_excerpts);
    if let Some(previous) = &req.previous {
        first.extend(correction_of(previous));
    }

    let hands = Hands::for_job(&pool, settings, small_job_of(&req), !pictures.is_empty()).await;
    if req.text_only {
        return text_task(&pool, &hands, feature, &style, req, pictures).await;
    }
    let call = call_for(&pool, feature, &req.meta);
    let outcome = super::within_budget(super::REQUEST_BUDGET, async {
        compose_rounds(&req.selection, first, |messages| {
            hands.answer(messages, &pictures, &call)
        })
        .await
    })
    .await?;

    refuse_if(&outcome.judged.faults.refused)?;
    let Judged { markdown, faults } = outcome.judged;
    Ok(Json(ComposeOut {
        directives: writing::blocks_in(&markdown),
        markdown,
        diagnostics: faults
            .broken
            .into_iter()
            .map(|fault| Diagnostic {
                line: fault.line,
                message: fault.message,
            })
            .collect(),
        attempts: outcome.attempts,
        said: outcome.said,
        by: hands.by(),
    }))
}

/// What the usage log says of a request: which of the two kinds of help it was and for which post, never the instruction.
fn call_for(pool: &PgPool, feature: AiFeature, meta: &PostBrief) -> Call {
    let label = match feature {
        AiFeature::Continue => "Continue",
        _ => "Rewrite",
    };
    Call::owners(pool, feature, label).about_slug(&meta.slug)
}

const TEXT_TASK_PROMPT: &str = "You are a writing assistant inside a technical blog's editor. The author gives an \
    instruction and, usually, some material to work on. Do exactly what the instruction says and answer with the result \
    only: no preamble, no explanation, no quotes around it. Keep any Markdown in the material. When the instruction says \
    how to format the answer (one per line, comma separated, at most 160 characters), follow it.";

/// One answer to a plain-text instruction. Shares compose's admission and usage log; skips retrieval and the renderer check, which only blocks need.
async fn text_task(
    pool: &PgPool,
    hands: &Hands,
    feature: AiFeature,
    style: &str,
    req: ComposeReq,
    pictures: Vec<AiFile>,
) -> Result<Json<ComposeOut>, ApiError> {
    let user = text_task_prompt(&req);
    let call = call_for(pool, feature, &req.meta);
    let messages = writing::asked(format!("{TEXT_TASK_PROMPT}{style}"), user);
    let answered = super::within_budget(
        super::REQUEST_BUDGET,
        hands.answer(messages, &pictures, &call),
    )
    .await?;
    let (said, answer) = split_said(&answered);
    Ok(Json(ComposeOut {
        markdown: answer.trim().to_owned(),
        diagnostics: Vec::new(),
        attempts: 1,
        directives: Vec::new(),
        said,
        by: hands.by(),
    }))
}

/// What a plain-text task sends: what the post is, the draft for context (when `req` still has it), the
/// blocks just around the material when the caller sends those instead of the draft, the
/// instruction, and the material itself.
fn text_task_prompt(req: &ComposeReq) -> String {
    let mut user = String::new();
    let about = req.meta.lines();
    if !about.is_empty() {
        user.push_str(&format!(
            "The post this is for (context only, do not repeat it back):\n{about}\n"
        ));
    }
    if !req.document.trim().is_empty() {
        user.push_str("The document being edited (context only, do not repeat it back):\n---\n");
        user.push_str(writing::fit_draft(&req.document, SHOWN).trim());
        user.push_str("\n---\n\n");
    }
    let place = if req.selection.trim().is_empty() {
        "the cursor"
    } else {
        "the material"
    };
    for (label, text) in [("before", &req.before), ("after", &req.after)] {
        if !text.trim().is_empty() {
            user.push_str(&format!(
                "The text just {label} {place} (context only, do not repeat it):\n---\n{}\n---\n\n",
                text.trim()
            ));
        }
    }
    user.push_str(&format!("Instruction: {}\n", req.instruction.trim()));
    if !req.selection.trim().is_empty() {
        user.push_str(&format!("\nMaterial:\n{}\n", req.selection.trim()));
    }
    if req.say {
        user.push_str(SAY_FIRST);
    }
    user
}

const SAID: &str = "SAID:";
const SAY_FIRST: &str = "\nBefore the answer itself write one line that starts with `SAID:` and tells the author in one plain sentence \
    of at most 25 words what you did, and what you left alone when they asked for that. It is not part of the answer. Then an empty \
    line, then the answer.\n";

/// The sentence to the author that an answer opens with, when it has one, and the answer without it.
fn split_said(answer: &str) -> (Option<String>, &str) {
    let opening = answer.trim_start();
    let (first, rest) = opening.split_once('\n').unwrap_or((opening, ""));
    let bare = first.trim_start_matches(['*', '`', '_']);
    match bare.strip_prefix(SAID) {
        Some(said) => {
            let said = said.trim_start_matches(['*', '`', '_']).trim();
            ((!said.is_empty()).then(|| said.to_owned()), rest)
        }
        None => (None, answer),
    }
}

/// The system and user messages a request for a block opens with.
fn opening_messages(req: &ComposeReq, style: &str, site_excerpts: &str) -> Vec<AiMessage> {
    writing::asked(system_prompt(style, site_excerpts), user_prompt(req))
}

/// The turns that hand a turned-back answer to the model with what is wrong with it.
fn correction_of(previous: &Previous) -> [AiMessage; 2] {
    [
        AiMessage {
            role: Role::Assistant,
            content: previous.markdown.clone(),
        },
        AiMessage {
            role: Role::User,
            content: format!(
                "That answer did not pass a check:\n{}\n\nCorrect it and answer again with the whole Markdown to insert, and nothing else.",
                previous.problem.trim()
            ),
        },
    ]
}

/// What the composer sends for `instruction` typed into an empty draft: what the directive evals replay.
pub(super) fn opening_for(instruction: &str, style: &str) -> Vec<AiMessage> {
    opening_messages(
        &ComposeReq {
            instruction: instruction.to_owned(),
            ..ComposeReq::default()
        },
        style,
        "",
    )
}

/// The request with only the nearest part of a long neighbour: a code project beside the caret is longer than the limit, and is no
/// reason to refuse what was asked about another block.
fn with_near_neighbours(req: ComposeReq) -> ComposeReq {
    ComposeReq {
        before: writing::end_of(&req.before, SHOWN).to_owned(),
        after: writing::start_of(&req.after, SHOWN).to_owned(),
        ..req
    }
}

/// The request with everything but the selection, the instruction and the document's metadata removed; a block that needs
/// its section to be judged keeps that when `may_send_section`.
fn without_the_draft(req: ComposeReq, may_send_section: bool) -> ComposeReq {
    let (before, after) = if req.with_section && may_send_section {
        (req.before, req.after)
    } else {
        (String::new(), String::new())
    };
    ComposeReq {
        before,
        after,
        document: String::new(),
        ..req
    }
}

fn system_prompt(style: &str, site_excerpts: &str) -> String {
    format!(
        "{SYSTEM_PROMPT}\n\n{honest}\n\nWhich block shows what:\n\n{figures}\n{blocks} {drawings}\n\n{all}{style}\n\nRelevant excerpts from the rest of the site (for consistency and cross-reference only; may be empty):\n{site_excerpts}",
        honest = rules::HONEST,
        figures = rules::FIGURES,
        blocks = rules::BLOCKS,
        drawings = rules::DRAWINGS,
        all = rules::all_blocks(),
    )
}

/// The draft as the model sees it: metadata, the directives already in use, the draft, the text
/// around the caret and then the request.
fn user_prompt(req: &ComposeReq) -> String {
    let mut out = String::new();
    out.push_str("The document being edited:\n");
    out.push_str(&req.meta.lines());
    let used = writing::blocks_in(&req.document);
    if !used.is_empty() {
        out.push_str(&format!(
            "\nDirectives already used in this draft: {}\n",
            used.join(", ")
        ));
    }
    if !req.document.trim().is_empty() {
        out.push_str(&format!(
            "\nThe draft (context only, do not repeat it):\n---\n{}\n---\n",
            writing::fit_draft(req.document.trim(), SHOWN)
        ));
    }
    if !req.before.trim().is_empty() {
        out.push_str(&format!(
            "\nThe blocks just above the caret:\n---\n{}\n---\n",
            req.before.trim()
        ));
    }
    if !req.after.trim().is_empty() {
        out.push_str(&format!(
            "\nThe blocks just below the caret:\n---\n{}\n---\n",
            req.after.trim()
        ));
    }
    if req.selection.trim().is_empty() {
        out.push_str(&format!(
            "\nWrite this at the caret: {}\n",
            req.instruction.trim()
        ));
    } else {
        out.push_str(&format!(
            "\nThe author selected this text:\n---\n{}\n---\nApply this to it and answer with the replacement. Keep it the same kind of block (a plain paragraph stays a plain paragraph) unless this asks for something else: {}\n",
            req.selection.trim(),
            req.instruction.trim()
        ));
    }
    if req.say {
        out.push_str(SAY_FIRST);
    }
    out
}

/// An answer that would add something a proposal may not is an error, not text to preview: the preview would run it.
fn refuse_if(refused: &[String]) -> Result<(), ApiError> {
    if refused.is_empty() {
        return Ok(());
    }
    Err(ApiError::AiProvider(format!(
        "the answer was not used: it would have added {}",
        refused.join("; ")
    )))
}

pub(super) struct Outcome {
    /// The last answer; one that holds something refused is never handed to the editor.
    pub(super) judged: Judged,
    pub(super) attempts: usize,
    /// The sentence to the author: a correction is asked for without one, so it is the last that was given.
    said: Option<String>,
}

const CORRECTED: &str = "Fix that using the directive syntax above and answer again with only the corrected Markdown. Change nothing else.";

/// Asks for a block that takes the place of `replaced` until it can be drawn. The last answer comes back with what is still wrong
/// with it. Separate from the handler so it can be tested with scripted answers.
pub(super) async fn compose_rounds<Answer>(
    replaced: &str,
    messages: Vec<AiMessage>,
    ask: impl FnMut(Vec<AiMessage>) -> Answer,
) -> Result<Outcome, ApiError>
where
    Answer: Future<Output = Result<String, ApiError>>,
{
    let mut attempts = 0;
    let mut said = None;
    let judged = writing::rounds(messages, CORRECTED, ask, |answer| {
        attempts += 1;
        let (now_said, body) = split_said(answer);
        said = now_said.or(said.take());
        let judged = cpu::in_place(|| writing::judge(replaced, body));
        if judged.faults.none() {
            return Ok(judged);
        }
        Err(Refused {
            why: judged.faults.told(),
            otherwise: Some(judged),
        })
    })
    .await?
    .map_err(ApiError::AiProvider)?;
    Ok(Outcome {
        judged,
        attempts,
        said,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::api::ai::scripted::scripted;
    use crate::app::writing::TRIES;

    #[test]
    fn only_a_first_ask_about_one_item_is_small() {
        let about = |item: Option<&str>| ComposeReq {
            selection: "A sentence.".to_owned(),
            item: item.map(str::to_owned),
            ..ComposeReq::default()
        };
        assert_eq!(small_job_of(&about(Some("text"))), Some(SmallJob::Words));
        assert_eq!(small_job_of(&about(None)), None);
        let again = ComposeReq {
            previous: Some(Previous {
                markdown: String::new(),
                problem: String::new(),
            }),
            ..about(Some("text"))
        };
        assert_eq!(small_job_of(&again), None);
    }

    #[tokio::test]
    async fn a_picture_is_sent_only_when_it_is_one_and_the_model_reads_it() {
        let model = |name: &str| AiSettings::of(crate::domain::AiProviderKind::OpenAi, name);
        let png = BASE64_STANDARD.encode(b"\x89PNG\r\n\x1a\nrest");
        let sees = model("a-model-of-tomorrow");
        let sent = checked_pictures(std::slice::from_ref(&png), &sees)
            .await
            .expect("a picture");
        assert_eq!(sent[0].media_type, "image/png");

        let words = BASE64_STANDARD.encode("just words");
        assert!(checked_pictures(&[words], &sees).await.is_err());
        assert!(
            checked_pictures(&vec![png.clone(); MAX_PICTURES + 1], &sees)
                .await
                .is_err()
        );
        assert!(
            checked_pictures(&[png], &model("gpt-5.3-codex-spark"))
                .await
                .is_err()
        );
    }

    fn opening() -> Vec<AiMessage> {
        vec![AiMessage {
            role: Role::User,
            content: "write".to_owned(),
        }]
    }

    #[tokio::test]
    async fn a_clean_first_answer_is_returned_after_one_attempt() {
        let (seen, ask) = scripted(vec![":::callout tip \"Cache\"\nWarm it first.\n:::"]);
        let outcome = compose_rounds("", opening(), ask).await.unwrap();
        assert_eq!(outcome.attempts, 1);
        assert!(outcome.judged.faults.none());
        assert_eq!(seen.lock().unwrap().len(), 1);
    }

    #[tokio::test]
    async fn a_misspelt_directive_name_is_mended_without_asking_the_model_again() {
        let (seen, ask) = scripted(vec![":::callou tip \"Cache\"\nWarm it first.\n:::"]);
        let outcome = compose_rounds("", opening(), ask).await.unwrap();
        assert_eq!(outcome.attempts, 1);
        assert!(outcome.judged.faults.none());
        assert!(outcome.judged.markdown.starts_with(":::callout tip"));
        assert_eq!(seen.lock().unwrap().len(), 1);
    }

    #[tokio::test]
    async fn a_fence_left_open_is_closed_without_asking_the_model_again() {
        let (seen, ask) = scripted(vec![":::callout tip \"Cache\"\nWarm it first."]);
        let outcome = compose_rounds("", opening(), ask).await.unwrap();
        assert!(outcome.judged.faults.none(), "{:?}", outcome.judged.faults);
        assert!(outcome.judged.markdown.trim_end().ends_with(":::"));
        assert_eq!(seen.lock().unwrap().len(), 1);
    }

    #[tokio::test]
    async fn an_unknown_directive_is_sent_back_with_the_diagnostic_and_fixed() {
        let (seen, ask) = scripted(vec![
            ":::tip-box tip \"Cache\"\nWarm it first.\n:::",
            ":::callout tip \"Cache\"\nWarm it first.\n:::",
        ]);
        let outcome = compose_rounds("", opening(), ask).await.unwrap();
        assert_eq!(outcome.attempts, 2);
        assert!(outcome.judged.faults.none());
        assert!(outcome.judged.markdown.starts_with(":::callout"));
        let second = seen.lock().unwrap()[1].clone();
        let feedback = &second.last().unwrap().content;
        assert!(
            feedback.contains("Unknown directive `:::tip-box`"),
            "{feedback}"
        );
        assert_eq!(second[second.len() - 2].role, Role::Assistant);
    }

    #[tokio::test]
    async fn the_last_attempt_is_returned_with_its_problems_instead_of_looping_on() {
        let (_, ask) = scripted(vec![
            ":::nope\nx\n:::",
            ":::nope\nx\n:::",
            ":::nope\nx\n:::",
            ":::callout\nnever asked\n:::",
        ]);
        let outcome = compose_rounds("", opening(), ask).await.unwrap();
        assert_eq!(outcome.attempts, 3);
        assert!(!outcome.judged.faults.none());
    }

    #[tokio::test]
    async fn an_answer_that_would_run_script_is_sent_back_and_never_offered() {
        let script = "<img src=/a.png onerror=alert(1)>";
        let (seen, ask) = scripted(vec![script, script, script]);
        let outcome = compose_rounds("", opening(), ask).await.unwrap();
        assert_eq!(outcome.attempts, TRIES);
        assert!(refuse_if(&outcome.judged.faults.refused).is_err());
        let feedback = seen.lock().unwrap()[1].last().unwrap().content.clone();
        assert!(feedback.contains("`onerror`"), "{feedback}");
    }

    #[tokio::test]
    async fn an_empty_answer_is_a_problem_to_repair() {
        let (_, ask) = scripted(vec!["   ", "Plain text is fine."]);
        let outcome = compose_rounds("", opening(), ask).await.unwrap();
        assert_eq!(outcome.attempts, 2);
        assert_eq!(outcome.judged.markdown, "Plain text is fine.");
    }

    #[tokio::test]
    async fn the_sentence_to_the_author_is_kept_out_of_the_markdown_and_outlives_a_correction() {
        let (_, ask) = scripted(vec![
            "SAID: It is a warning now.\n\n```markdown\n:::tip-box tip \"Cache\"\nWarm it first.\n:::\n```",
            ":::callout tip \"Cache\"\nWarm it first.\n:::",
        ]);
        let outcome = compose_rounds("", opening(), ask).await.unwrap();
        assert_eq!(outcome.said.as_deref(), Some("It is a warning now."));
        assert!(outcome.judged.markdown.starts_with(":::callout"));
        assert_eq!(
            split_said("SAID: Done.\n\nOne.\n\nTwo.").1.trim(),
            "One.\n\nTwo."
        );
        assert_eq!(split_said("He SAID: no.").1, "He SAID: no.");
    }

    #[test]
    fn the_prompt_carries_the_draft_the_caret_context_and_the_request() {
        let req = ComposeReq {
            item: None,
            instruction: "compare the two approaches".to_owned(),
            selection: String::new(),
            before: "The first approach is a mutex.".to_owned(),
            after: String::new(),
            document: "# Locks\n\n## Mutex\n\n:::callout warn \"x\"\ny\n:::\n".to_owned(),
            meta: PostBrief {
                title: "Locks".to_owned(),
                tags: vec!["rust".to_owned()],
                ..PostBrief::default()
            },
            text_only: false,
            with_section: false,
            previous: None,
            pictures: Vec::new(),
            say: false,
        };
        let prompt = user_prompt(&req);
        for expected in [
            "Title: Locks",
            "Tags: rust",
            "## Mutex",
            "Directives already used in this draft: callout",
            "The first approach is a mutex.",
            "Write this at the caret: compare the two approaches",
        ] {
            assert!(
                prompt.contains(expected),
                "missing `{expected}` in:\n{prompt}"
            );
        }
    }

    #[test]
    fn a_long_draft_keeps_its_headings_and_the_blocks_around_the_caret() {
        let req = ComposeReq {
            instruction: "x".to_owned(),
            before: "near the caret".to_owned(),
            document: format!(
                "# Big\n\n{}\n\n## Hidden\n\n{}",
                "word ".repeat(SHOWN),
                "more ".repeat(SHOWN)
            ),
            ..ComposeReq::default()
        };
        let prompt = user_prompt(&req);
        assert!(prompt.contains("## Hidden") && prompt.contains("near the caret"));
        assert!(prompt.chars().count() < SHOWN + 1_000);
    }

    #[test]
    fn a_neighbour_longer_than_the_limit_is_cut_to_the_part_nearest_the_caret() {
        let req = with_near_neighbours(ComposeReq {
            item: None,
            instruction: "x".to_owned(),
            selection: String::new(),
            before: format!("far{}near", "a".repeat(SHOWN)),
            after: format!("near{}far", "b".repeat(SHOWN)),
            document: String::new(),
            meta: PostBrief::default(),
            text_only: false,
            with_section: false,
            previous: None,
            pictures: Vec::new(),
            say: false,
        });
        assert!(req.before.ends_with("near") && !req.before.contains("far"));
        assert!(req.after.starts_with("near") && !req.after.contains("far"));
    }

    #[test]
    fn selection_only_keeps_the_draft_out_of_the_prompt() {
        let req = ComposeReq {
            item: None,
            instruction: "tighten".to_owned(),
            selection: "Keep this.".to_owned(),
            before: "secret above".to_owned(),
            after: "secret below".to_owned(),
            document: "# Private\n\nsecret body".to_owned(),
            meta: PostBrief {
                title: "Locks".to_owned(),
                ..PostBrief::default()
            },
            text_only: false,
            with_section: false,
            previous: None,
            pictures: Vec::new(),
            say: false,
        };
        let prompt = user_prompt(&without_the_draft(req, true));
        assert!(prompt.contains("Keep this.") && prompt.contains("Title: Locks"));
        assert!(!prompt.contains("secret") && !prompt.contains("Private"));
    }

    #[test]
    fn a_text_task_sends_the_instruction_and_material_and_no_directive_rules() {
        let req = ComposeReq {
            item: None,
            instruction: "Write alt text. Answer with the alt text only.".to_owned(),
            selection: "Image file: /u/cache.png".to_owned(),
            before: String::new(),
            after: String::new(),
            document: "# Caches\n\nbody".to_owned(),
            meta: PostBrief::default(),
            text_only: true,
            with_section: false,
            previous: None,
            pictures: Vec::new(),
            say: false,
        };
        let open = text_task_prompt(&req);
        assert!(open.contains("# Caches") && open.contains("Material:\nImage file: /u/cache.png"));
        let private = text_task_prompt(&without_the_draft(req, false));
        assert!(!private.contains("Caches") && private.contains("Write alt text."));
        assert!(!TEXT_TASK_PROMPT.contains(":::"));
    }

    #[test]
    fn a_block_goes_out_with_its_section_only_when_the_owner_lets_it() {
        let ask = |with_section| ComposeReq {
            instruction: "Make it clearer.".to_owned(),
            selection: "The figure.".to_owned(),
            before: "The words above.".to_owned(),
            after: "The words below.".to_owned(),
            document: "# The whole draft".to_owned(),
            with_section,
            text_only: true,
            ..ComposeReq::default()
        };
        let sent = |with_section, may_send_section| {
            text_task_prompt(&without_the_draft(ask(with_section), may_send_section))
        };

        let allowed = sent(true, true);
        assert!(allowed.contains("The words above.") && allowed.contains("The words below."));
        assert!(!allowed.contains("whole draft"));
        for private in [sent(true, false), sent(false, true)] {
            assert!(!private.contains("The words") && private.contains("The figure."));
        }
    }

    #[test]
    fn a_selection_is_sent_as_the_thing_to_change() {
        let req = ComposeReq {
            item: None,
            instruction: "turn into numbered steps".to_owned(),
            selection: "Install it. Then run it.".to_owned(),
            before: String::new(),
            after: String::new(),
            document: String::new(),
            meta: PostBrief::default(),
            text_only: false,
            with_section: false,
            previous: None,
            pictures: Vec::new(),
            say: false,
        };
        let prompt = user_prompt(&req);
        assert!(
            prompt.contains("Install it. Then run it.")
                && prompt.contains("answer with the replacement.")
                && prompt.contains("stays a plain paragraph")
                && prompt
                    .ends_with("unless this asks for something else: turn into numbered steps\n")
        );
    }
}
