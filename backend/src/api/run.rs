//! `POST /api/run`: runs a code block of a published page in the sandbox and streams the output.

use std::sync::Arc;
use std::time::Duration;

use axum::Json;
use axum::body::Body;
use axum::extract::State;
use axum::http::{HeaderMap, header};
use axum::response::Response;
use render::runnable_code_blocks;
use runner::{Language, RunRequest};
use serde::Deserialize;

use crate::api::ApiError;
use crate::api::content::readable_doc;
use crate::infra::cache::SharedContentRepo;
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
    State(runner): State<Option<RunnerClient>>,
    State(content_repo): State<SharedContentRepo>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(body): Json<RunIn>,
) -> Result<Response, ApiError> {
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

/// The code to run for the `block`-th runnable block of `markdown`.
fn request_for_block(markdown: &str, block: usize) -> Result<RunRequest, ApiError> {
    let blocks = runnable_code_blocks(markdown);
    let block = blocks.into_iter().nth(block).ok_or(ApiError::NotFound)?;
    let language = Language::from_fence_token(&block.language)
        .ok_or_else(|| ApiError::BadRequest(format!("{} blocks can't be run", block.language)))?;
    Ok(RunRequest {
        language,
        code: block.code,
    })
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
