//! `docs.check` and `docs.review` (docs/AGENT-PLAN.md §16 `run_checks`, §34 W7): what is wrong with a saved document, and
//! one report to read before it is published.
//!
//! `docs.check` is the rules only, the same set every proposal is held to before its card is shown (`verify`), so the
//! assistant can look before it proposes. `docs.review` adds what needs more than the text: each cited page is opened, the
//! figures are put next to the author's other posts, and the runnable code is run. Whatever could not be looked at is named
//! in `not_checked`, because a report that is quiet about a gap reads as a pass.

use std::sync::Arc;

use agent_core::{IdError, ToolDescriptor};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use futures_util::StreamExt;
use render::claims::Claim;
use serde::Deserialize;
use serde_json::{Value, json};

use super::admin_pack::AdminDispatch;
use super::code_pack::descriptor;
use super::docs_pack::{failed, invalid, read_body, replace_once};
use super::verify::document_findings;
use crate::cpu;

pub const CHECK: &str = "docs.check";
pub const REVIEW: &str = "docs.review";

const CHECK_TIMEOUT_MS: u32 = 15_000;
/// Pages, pairs of posts and code are looked at side by side, and each has a ceiling of its own.
const REVIEW_TIMEOUT_MS: u32 = 180_000;
/// The most cited claims one review opens the pages of.
const MAX_CLAIMS: usize = 20;
/// Pages opened at once, so one slow site does not hold up the rest and no site gets a burst.
const CLAIMS_AT_ONCE: usize = 3;
/// The most runnable blocks one review runs.
const MAX_BLOCKS: usize = 8;
/// The most rows of one kind in the answer; the count is always whole.
const MAX_ROWS: usize = 12;

struct Check {
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
}

struct Review {
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct CheckArgs {
    slug: String,
    #[serde(default)]
    quote: Option<String>,
    #[serde(default)]
    replacement: Option<String>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct ReviewArgs {
    slug: String,
}

/// Everything the rules find in `body`, one row each, worst first so a cut list loses the least.
fn rows(body: &str) -> Vec<Value> {
    let blocks = render::lint::lint_directives(body).into_iter().map(|issue| {
        let row = json!({ "about": "block", "line": issue.line, "severity": issue.severity, "title": issue.title, "detail": issue.detail });
        (issue.severity as u8, row)
    });
    let reading = render::access::audit(body)
        .into_iter()
        .chain(render::access::skipped_levels(body))
        .map(|issue| {
            let row = json!({ "about": issue.rule, "line": issue.line, "severity": issue.severity, "title": issue.title, "detail": issue.detail });
            (issue.severity as u8, row)
        });
    let mut found: Vec<(u8, Value)> = blocks.chain(reading).collect();
    found.sort_by_key(|(severity, _)| *severity);
    found.into_iter().map(|(_, row)| row).collect()
}

async fn off_the_workers<T: Send + 'static>(
    job: impl FnOnce() -> T + Send + 'static,
) -> Result<T, ToolError> {
    cpu::run(job)
        .await
        .map_err(|error| failed(error.to_string()))
}

/// `rows` cut to what an answer carries, with how many there are.
fn listed(rows: Vec<Value>) -> Value {
    json!({ "count": rows.len(), "first": rows.into_iter().take(MAX_ROWS).collect::<Vec<_>>() })
}

impl Tool for Check {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn call<'a>(
        &'a self,
        _context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let args: CheckArgs =
                serde_json::from_value(args).map_err(|error| invalid(error.to_string()))?;
            let body = read_body(&*self.dispatch, &args.slug).await?;
            let content = match (args.quote, args.replacement) {
                (None, None) => {
                    let found = off_the_workers(move || rows(&body)).await?;
                    let next = if found.is_empty() {
                        "The rules find nothing. They do not read for sense, open sources or run code: docs.review does."
                    } else {
                        "`line` is where the block starts. Propose a fix for what a rule settles; ask before changing colours or motion."
                    };
                    json!({ "slug": args.slug, "problems": listed(found), "next": next })
                }
                (Some(quote), Some(replacement)) => {
                    let after = replace_once(&body, &quote, &replacement)
                        .map_err(|refusal| invalid(refusal.to_string()))?;
                    let (would_add, may_not) = off_the_workers(move || {
                        (
                            document_findings(&body, &after),
                            render::proposal::problems(&body, &after),
                        )
                    })
                    .await?;
                    json!({
                        "slug": args.slug,
                        "would_add": would_add,
                        "may_not": may_not,
                        "next": "Nothing was changed. These are what the change itself would add; correct them before proposing it.",
                    })
                }
                _ => {
                    return Err(invalid(
                        "to check a change give both `quote` and `replacement`; to check the document give neither",
                    ));
                }
            };
            Ok(ToolOutput::content(content))
        })
    }
}

/// What reading the cited pages found, and what was left unread.
struct Sources {
    checked: usize,
    supported: usize,
    problems: Vec<Value>,
    not_checked: Vec<String>,
}

async fn read_sources(
    dispatch: &dyn AdminDispatch,
    body: &str,
    cited: &[Claim],
    run: &str,
) -> Sources {
    let read = |claim: Claim| async move {
        let answer = dispatch
            .post(
                "/api/admin/claims/verify".to_owned(),
                json!({ "document": body, "claim": claim.id }),
                run.to_owned(),
            )
            .await;
        let verdict = match answer {
            Ok((200..=299, verdict)) => Some(verdict),
            _ => None,
        };
        (claim, verdict)
    };
    let verdicts: Vec<(Claim, Option<Value>)> =
        futures_util::stream::iter(cited.iter().take(MAX_CLAIMS).cloned().map(read))
            .buffered(CLAIMS_AT_ONCE)
            .collect()
            .await;
    let mut found = Sources {
        checked: 0,
        supported: 0,
        problems: Vec::new(),
        not_checked: Vec::new(),
    };
    let mut unread = 0;
    for (claim, verdict) in verdicts {
        let Some(verdict) = verdict else {
            unread += 1;
            continue;
        };
        match verdict["verdict"].as_str() {
            Some("supported") => {
                found.checked += 1;
                found.supported += 1;
            }
            Some("unverifiable") | None => unread += 1,
            Some(_) => {
                found.checked += 1;
                found.problems.push(json!({
                    "line": claim.line, "claim": claim.text, "verdict": verdict["verdict"], "why": verdict["reason"],
                    "source": verdict["source"], "the_page_says": verdict["excerpt"],
                }));
            }
        }
    }
    if unread > 0 {
        found.not_checked.push(format!(
            "{unread} cited claim(s): the page could not be read, or it takes a person to judge"
        ));
    }
    let left = cited.len().saturating_sub(MAX_CLAIMS);
    if left > 0 {
        found
            .not_checked
            .push(format!("{left} cited claim(s) past the first {MAX_CLAIMS}"));
    }
    found
}

/// The draft next to the author's other posts, both sentences in each row, and why when it was not done.
async fn compare_posts(
    dispatch: &dyn AdminDispatch,
    slug: &str,
    body: &str,
    run: &str,
) -> (Vec<Value>, Option<String>) {
    let answer = dispatch
        .post(
            "/api/admin/claims/compare".to_owned(),
            json!({ "document": body, "slug": slug }),
            run.to_owned(),
        )
        .await;
    let Ok((200..=299, report)) = answer else {
        return (
            Vec::new(),
            Some("your other posts: the comparison did not answer".to_owned()),
        );
    };
    let rows: Vec<Value> = report["comparisons"]
        .as_array()
        .into_iter()
        .flatten()
        .map(|found| {
            json!({
                "standing": found["standing"], "this_post": found["mine"], "other_post": found["theirs"],
                "other_title": found["post_title"], "other_slug": found["post_slug"],
            })
        })
        .collect();
    let untested = !rows.is_empty() && report["judged"] == false;
    (
        rows,
        untested.then(|| {
            "whether the pairs of sentences from your posts really disagree: no model judged them"
                .to_owned()
        }),
    )
}

/// Runs the document's runnable blocks one after another: the sandbox takes one at a time anyway.
async fn run_code(
    dispatch: &dyn AdminDispatch,
    body: &str,
    runnable: usize,
    run: &str,
) -> (Value, Vec<Value>, Option<String>) {
    let mut passed = 0;
    let mut problems = Vec::new();
    let mut unrun = runnable.saturating_sub(MAX_BLOCKS);
    for block in 0..runnable.min(MAX_BLOCKS) {
        let answer = dispatch
            .post(
                "/api/admin/code/test".to_owned(),
                json!({ "document": body, "block": block }),
                run.to_owned(),
            )
            .await;
        match answer {
            Ok((200..=299, outcome)) => match outcome["status"].as_str() {
                Some("passed") => passed += 1,
                Some("failed" | "flaky") => problems.push(json!({
                    "runnable_block": block, "language": outcome["language"], "status": outcome["status"], "why": outcome["message"],
                })),
                _ => unrun += 1,
            },
            // The sandbox is off or full, and the next block would hear the same.
            _ => {
                unrun = runnable - passed - problems.len();
                break;
            }
        }
    }
    let skipped = (unrun > 0).then(|| format!("{unrun} runnable code block(s): not run"));
    (
        json!({ "runnable": runnable, "passed": passed }),
        problems,
        skipped,
    )
}

impl Tool for Review {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let args: ReviewArgs =
                serde_json::from_value(args).map_err(|error| invalid(error.to_string()))?;
            let dispatch = &*self.dispatch;
            let body = read_body(dispatch, &args.slug).await?;
            let run = context.run.0.to_string();
            let read = body.clone();
            let (claims, runnable, by_rule) = off_the_workers(move || {
                (
                    render::claims::extract(&read),
                    render::runnable_entries(&read).len(),
                    rows(&read),
                )
            })
            .await?;
            let (cited, uncited): (Vec<Claim>, Vec<Claim>) = claims
                .into_iter()
                .partition(|claim| !claim.cited.is_empty());

            let (sources, (posts, posts_gap), (code, code_problems, code_gap)) = tokio::join!(
                read_sources(dispatch, &body, &cited, &run),
                compare_posts(dispatch, &args.slug, &body, &run),
                run_code(dispatch, &body, runnable, &run),
            );

            let mut not_checked = sources.not_checked;
            not_checked.extend(posts_gap);
            not_checked.extend(code_gap);
            not_checked
                .push("sense, flow and tone: read it, or ask for an editor's review".to_owned());
            let uncited: Vec<Value> = uncited
                .iter()
                .map(|claim| json!({ "line": claim.line, "claim": claim.text }))
                .collect();
            // The pages' own sentences are in the answer, so it is outside text.
            Ok(ToolOutput::outside(json!({
                "slug": args.slug,
                "sources": {
                    "cited_claims": cited.len(), "checked": sources.checked, "supported": sources.supported,
                    "problems": listed(sources.problems), "cite_nothing": listed(uncited),
                },
                "other_posts": listed(posts),
                "code": { "ran": code, "problems": listed(code_problems) },
                "rules": listed(by_rule),
                "not_checked": not_checked,
                "next": "Report the worst first: a claim its source contradicts, a post of yours that disagrees (show both \
                         sentences), code that fails, then the rest. Say what is in `not_checked`; never call it passed. \
                         Publishing is the owner's.",
            })))
        })
    }
}

/// The pack's tools, ready to register.
pub fn tools(dispatch: Arc<dyn AdminDispatch>) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    Ok(vec![
        Arc::new(Check {
            descriptor: descriptor(
                CHECK,
                "Checks a saved document by rule, or a change to it before you propose it: broken ::: blocks, images and figures \
                 with no text, headings that skip a level, motion with no still version, colours and labels some readers cannot \
                 see, anything wider than a phone. Give only `slug` for the whole document; add `quote` and `replacement` to \
                 see what that change would add. Instant, and nothing is changed.",
                json!({
                    "type": "object",
                    "properties": {
                        "slug": { "type": "string", "description": "The document's address" },
                        "quote": { "type": "string", "description": "The exact words a change would replace" },
                        "replacement": { "type": "string", "description": "What would go in their place" }
                    },
                    "required": ["slug"]
                }),
                CHECK_TIMEOUT_MS,
            )?,
            dispatch: dispatch.clone(),
        }),
        Arc::new(Review {
            descriptor: descriptor(
                REVIEW,
                "One report on a document before it is published: opens the page behind each cited claim and compares what it \
                 says, puts its figures next to the owner's other posts and shows both sentences where they differ, runs its \
                 runnable code, and applies the rules of docs.check. It lists what it could not check. Takes up to three \
                 minutes; use it when the owner asks whether a post is ready, not for one small question.",
                json!({
                    "type": "object",
                    "properties": { "slug": { "type": "string", "description": "The document's address" } },
                    "required": ["slug"]
                }),
                REVIEW_TIMEOUT_MS,
            )?,
            dispatch,
        }),
    ])
}

#[cfg(test)]
mod tests {
    use std::sync::Mutex;

    use agent_core::{CallId, RunId, ToolErrorClass};

    use super::*;
    use crate::infra::agent::admin_pack::WriteVerb;

    const DRAFT: &str = "## Results\n\nThe queue handled [40% more writes](https://example.com/bench) than the mutex.\n\n\
        The parser is always correct.\n\n#### Detail\n\n```py run=\"true\"\nprint(1)\n```\n";

    /// A site whose routes answer from a table; a path that is not in it is down.
    struct Site {
        answers: Vec<(&'static str, Value)>,
        posted: Mutex<Vec<String>>,
    }

    impl AdminDispatch for Site {
        fn get(&self, _uri: String) -> BoxFuture<'_, Result<(u16, Value), String>> {
            Box::pin(async { Ok((200, json!({ "body_markdown": DRAFT }))) })
        }

        fn write(
            &self,
            _verb: WriteVerb,
            uri: String,
            _body: Option<Value>,
            _run: String,
        ) -> BoxFuture<'_, Result<(u16, Value), String>> {
            if let Ok(mut posted) = self.posted.lock() {
                posted.push(uri.clone());
            }
            let answer = self
                .answers
                .iter()
                .find(|(path, _)| uri.ends_with(path))
                .map_or((503, Value::Null), |(_, answer)| (200, answer.clone()));
            Box::pin(async move { Ok(answer) })
        }
    }

    async fn call(
        name: &str,
        answers: Vec<(&'static str, Value)>,
        args: Value,
    ) -> Result<ToolOutput, ToolError> {
        let site = Arc::new(Site {
            answers,
            posted: Mutex::new(Vec::new()),
        });
        let tool = tools(site)
            .expect("tools")
            .into_iter()
            .find(|tool| tool.descriptor().name.as_str() == name)
            .expect("the tool");
        let context = ToolContext::detached(
            RunId(uuid::Uuid::nil()),
            CallId::new("c1").expect("id"),
            "k".into(),
        );
        tool.call(context, args).await
    }

    #[tokio::test]
    async fn a_document_is_checked_whole_and_a_change_only_for_what_it_adds() {
        let whole = call(CHECK, vec![], json!({ "slug": "queues" }))
            .await
            .expect("report")
            .content;
        let change = call(
            CHECK,
            vec![],
            json!({ "slug": "queues", "quote": "The parser is always correct.", "replacement": ":::callout note \"Mind\"\nCare." }),
        )
        .await
        .expect("report")
        .content;

        assert_eq!(whole["problems"]["first"][0]["about"], "heading-order");
        assert_eq!(
            change["would_add"][0]["rule"], "block problem",
            "the old heading skip is not the change's"
        );
    }

    #[test]
    fn the_worst_problem_leads_so_a_cut_list_keeps_it() {
        let body = "## One\n\n#### A skipped level\n\n:::callout note \"Mind\"\nNever closed.\n";

        let severities: Vec<String> = rows(body)
            .iter()
            .map(|row| row["severity"].as_str().unwrap_or_default().to_owned())
            .collect();

        let rank = |name: &String| {
            ["error", "warn", "note"]
                .iter()
                .position(|known| known == name)
        };
        assert!(severities.len() > 1, "{severities:?}");
        assert!(severities.is_sorted_by_key(rank), "{severities:?}");
    }

    #[tokio::test]
    async fn a_change_with_only_one_half_is_refused() {
        let error = call(
            CHECK,
            vec![],
            json!({ "slug": "queues", "quote": "The parser" }),
        )
        .await
        .expect_err("half a change");

        assert_eq!(error.class, ToolErrorClass::InvalidInput);
    }

    #[tokio::test]
    async fn the_report_has_both_sides_of_every_disagreement() {
        let output = call(
            REVIEW,
            vec![
                (
                    "/claims/verify",
                    json!({
                        "verdict": "contradicted", "reason": { "why": "figure_differs" }, "source": "https://example.com/bench",
                        "excerpt": "It handled 12% more writes."
                    }),
                ),
                (
                    "/claims/compare",
                    json!({
                        "judged": true, "weighed": 1,
                        "comparisons": [{ "standing": "contradicts", "mine": "40% more", "theirs": "70% more", "post_title": "Queues", "post_slug": "q" }]
                    }),
                ),
                (
                    "/code/test",
                    json!({ "status": "failed", "language": "python", "message": "It exits with 1." }),
                ),
            ],
            json!({ "slug": "queues" }),
        )
        .await
        .expect("report");
        let report = output.content;

        assert!(output.outside_text, "it quotes pages other people wrote");
        let claim = &report["sources"]["problems"]["first"][0];
        assert!(
            claim["claim"]
                .as_str()
                .is_some_and(|text| text.contains("40%"))
        );
        assert_eq!(claim["the_page_says"], "It handled 12% more writes.");
        assert_eq!(report["other_posts"]["first"][0]["other_post"], "70% more");
        assert_eq!(report["code"]["problems"]["count"], 1);
        assert_eq!(report["sources"]["cite_nothing"]["count"], 1);
        assert_eq!(report["rules"]["count"], 1);
    }

    #[tokio::test]
    async fn what_could_not_be_looked_at_is_named_and_never_counted_as_passed() {
        let report = call(REVIEW, vec![], json!({ "slug": "queues" }))
            .await
            .expect("report")
            .content;

        assert_eq!(report["sources"]["supported"], 0);
        assert_eq!(report["code"]["ran"]["passed"], 0);
        let gaps = report["not_checked"].to_string();
        for gap in [
            "1 cited claim(s)",
            "your other posts",
            "1 runnable code block(s)",
        ] {
            assert!(gaps.contains(gap), "{gap} is missing from {gaps}");
        }
    }
}
