//! `POST /api/run`: runs a code block of a published page in the sandbox and streams the output.

use std::sync::Arc;
use std::time::Duration;

use axum::Json;
use axum::body::Body;
use axum::extract::State;
use axum::http::{HeaderMap, header};
use axum::response::Response;
use render::{RunnableSource, runnable_sources};
use runner::{Language, Project, ProjectFile, RunRequest};
use serde::Deserialize;

use crate::api::ApiError;
use crate::api::content::readable_doc;
use crate::api::site_blob;
use crate::domain::site_features::SiteFeatures;
use crate::infra::cache::{SharedContentRepo, SharedSiteSettingsRepo};
use crate::infra::ratelimit::{RateLimiter, client_ip};
use crate::infra::runner::{RunnerClient, RunnerError};

/// Runs one reader may start per minute, and the whole site may start per minute.
const RUNS_PER_READER_PER_MINUTE: usize = 10;
const RUNS_PER_MINUTE_SITE_WIDE: usize = 60;
/// A reader's allowance over a rolling day, so steady trickling under the per-minute limit still ends.
const RUNS_PER_READER_PER_DAY: usize = 100;

#[derive(Deserialize)]
pub struct RunIn {
    slug: String,
    /// Position among the page's blocks marked `run="true"` (the Run button's `data-run`).
    block: usize,
}

/// The reader names a block; the code that runs is the published source, never anything the
/// client sends. A reader therefore can't use the sandbox for code the author didn't publish.
pub async fn run_block(
    State(settings): State<SharedSiteSettingsRepo>,
    State(runner): State<Option<RunnerClient>>,
    State(content_repo): State<SharedContentRepo>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(body): Json<RunIn>,
) -> Result<Response, ApiError> {
    if !site_blob::load::<SiteFeatures>(&settings)
        .await?
        .code_runner
    {
        return Err(ApiError::Unavailable(
            "Running code is switched off on this site.".to_owned(),
        ));
    }
    let runner = runner.ok_or_else(|| {
        ApiError::Unavailable("Running code isn't set up on this site.".to_owned())
    })?;
    let minute = Duration::from_secs(60);
    let day = Duration::from_secs(24 * 60 * 60);
    let reader = client_ip(&headers);
    for (key, max, window) in [
        (format!("run:{reader}"), RUNS_PER_READER_PER_MINUTE, minute),
        ("run:site".to_owned(), RUNS_PER_MINUTE_SITE_WIDE, minute),
        (format!("run:day:{reader}"), RUNS_PER_READER_PER_DAY, day),
    ] {
        limiter
            .check(&key, max, window)
            .map_err(|retry_after| ApiError::TooManyRequests { retry_after })?;
    }

    let doc = readable_doc(&content_repo, &body.slug).await?;
    let request = request_for_block(&doc.body_markdown, body.block)?;

    let response = runner.start(&request).await.map_err(|error| match error {
        RunnerError::Busy => {
            ApiError::Unavailable("The sandbox is busy. Try again in a moment.".to_owned())
        }
        RunnerError::Unavailable(reason) => {
            tracing::error!(%reason, "runner unavailable");
            ApiError::Unavailable("The sandbox is unavailable right now.".to_owned())
        }
    })?;

    Response::builder()
        .header(header::CONTENT_TYPE, "application/x-ndjson")
        // `no-transform` and the buffering hint keep proxies from holding output back.
        .header(header::CACHE_CONTROL, "no-store, no-transform")
        .header("x-accel-buffering", "no")
        .body(Body::from_stream(response.bytes_stream()))
        .map_err(|_| ApiError::Internal)
}

/// What to run for the `block`-th runnable block or project of `markdown`.
fn request_for_block(markdown: &str, block: usize) -> Result<RunRequest, ApiError> {
    let source = runnable_sources(markdown)
        .into_iter()
        .nth(block)
        .ok_or(ApiError::NotFound)?;
    match source {
        RunnableSource::Block(block) => {
            let language = Language::from_fence_token(&block.language).ok_or_else(|| {
                ApiError::BadRequest(format!("{} blocks can't be run", block.language))
            })?;
            Ok(RunRequest {
                language,
                code: block.code,
                project: None,
            })
        }
        RunnableSource::Project(project) => {
            let language = Language::from_fence_token(&project.language).ok_or_else(|| {
                ApiError::BadRequest(format!("{} projects can't be run", project.language))
            })?;
            let project = Project {
                entry: project.entry,
                files: project
                    .files
                    .into_iter()
                    .map(|(path, content)| ProjectFile { path, content })
                    .collect(),
            };
            if let Some(problem) = project.problem() {
                return Err(ApiError::BadRequest(format!(
                    "This project can't be run: {problem}."
                )));
            }
            Ok(RunRequest {
                language,
                code: String::new(),
                project: Some(project),
            })
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const PAGE: &str = "```rust\nskipped()\n```\n\n```py run=\"true\"\nprint('first')\n```\n\n```sql run=\"true\"\nselect 1\n```";

    #[test]
    fn runs_the_published_source_of_the_numbered_block() {
        let request = request_for_block(PAGE, 0).expect("runnable");
        assert_eq!(request.language, Language::Python);
        assert_eq!(request.code, "print('first')");
    }

    const WITH_PROJECT: &str = concat!(
        "```py run=\"true\"\nprint('first')\n```\n\n",
        ":::codebase \"q\"\n",
        "```py filename=\"app/main.py\" run=\"true\"\nfrom helper import f\n```\n",
        "```py filename=\"app/helper.py\"\ndef f(): pass\n```\n",
        ":::\n",
    );

    #[test]
    fn a_project_counts_once_and_runs_with_all_its_files() {
        let request = request_for_block(WITH_PROJECT, 1).expect("runnable");
        assert_eq!(request.language, Language::Python);
        assert!(request.code.is_empty());
        let project = request.project.expect("a project request");
        assert_eq!(project.entry, "app/main.py");
        assert_eq!(project.files.len(), 2);
        assert!(matches!(
            request_for_block(WITH_PROJECT, 2),
            Err(ApiError::NotFound)
        ));
    }

    #[test]
    fn a_project_in_an_unsupported_language_is_refused() {
        let md = ":::codebase \"q\"\n```sql filename=\"a.sql\" run=\"true\"\nselect 1\n```\n```sql filename=\"b.sql\"\nselect 2\n```\n:::\n";
        assert!(matches!(
            request_for_block(md, 0),
            Err(ApiError::BadRequest(_))
        ));
    }

    #[test]
    fn a_block_number_past_the_end_is_not_found() {
        assert!(matches!(
            request_for_block(PAGE, 5),
            Err(ApiError::NotFound)
        ));
    }

    #[test]
    fn a_runnable_block_in_an_unsupported_language_is_refused() {
        assert!(matches!(
            request_for_block(PAGE, 1),
            Err(ApiError::BadRequest(_))
        ));
    }
}
