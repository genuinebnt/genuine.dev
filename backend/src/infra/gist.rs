//! Reads a public gist from the GitHub API for the AuthorTools import.

use std::time::Duration;

use serde::Deserialize;

use crate::domain::GistFile;
use crate::error::AppError;

#[derive(Deserialize)]
struct GistOut {
    description: Option<String>,
    files: serde_json::Map<String, serde_json::Value>,
}

#[derive(Deserialize)]
struct GistFileOut {
    filename: String,
    language: Option<String>,
    #[serde(default)]
    content: String,
    /// GitHub cuts `content` off at 1 MB and sets this. A file that big is not a draft,
    /// so it is refused rather than fetched again from `raw_url`.
    #[serde(default)]
    truncated: bool,
}

/// A gist's description and files, in the order GitHub lists them.
pub async fn fetch_gist(id: &str) -> Result<(Option<String>, Vec<GistFile>), AppError> {
    let unreachable = |err: reqwest::Error| {
        tracing::warn!("gist {id}: {err}");
        AppError::Validation("GitHub could not be reached; try again".to_owned())
    };
    let response = reqwest::Client::builder()
        .timeout(Duration::from_secs(15))
        .user_agent(format!(
            "genuine.dev import (+{})",
            crate::config::site_url()
        ))
        .build()
        .map_err(|err| AppError::Config(format!("gist http client: {err}")))?
        .get(format!("https://api.github.com/gists/{id}"))
        .header("accept", "application/vnd.github+json")
        .send()
        .await
        .map_err(unreachable)?;
    match response.status() {
        reqwest::StatusCode::NOT_FOUND => {
            return Err(AppError::Validation(
                "no public gist has that address".to_owned(),
            ));
        }
        // Unauthenticated calls get 60 an hour per address; GitHub answers 403 or 429
        // past that.
        reqwest::StatusCode::FORBIDDEN | reqwest::StatusCode::TOO_MANY_REQUESTS => {
            return Err(AppError::Validation(
                "GitHub is limiting requests from this server; try again in an hour".to_owned(),
            ));
        }
        _ => {}
    }
    let gist: GistOut = response
        .error_for_status()
        .map_err(unreachable)?
        .json()
        .await
        .map_err(unreachable)?;
    files_of(gist)
}

fn files_of(gist: GistOut) -> Result<(Option<String>, Vec<GistFile>), AppError> {
    let mut files = Vec::with_capacity(gist.files.len());
    for value in gist.files.into_values() {
        let file: GistFileOut = serde_json::from_value(value)
            .map_err(|err| AppError::Validation(format!("unexpected gist file: {err}")))?;
        if file.truncated {
            return Err(AppError::Validation(format!(
                "{} is over 1 MB, too large to import",
                file.filename
            )));
        }
        files.push(GistFile {
            name: file.filename,
            language: file.language,
            content: file.content,
        });
    }
    Ok((gist.description, files))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn gist(json: serde_json::Value) -> Result<(Option<String>, Vec<GistFile>), AppError> {
        files_of(serde_json::from_value(json).unwrap())
    }

    #[test]
    fn reads_the_files_of_a_gist_as_the_api_returns_them() {
        let (description, files) = gist(serde_json::json!({
            "description": "MS queue",
            "files": {
                "queue.rs": {
                    "filename": "queue.rs", "language": "Rust", "raw_url": "https://…",
                    "size": 12, "truncated": false, "content": "fn push() {}"
                }
            }
        }))
        .unwrap();
        assert_eq!(description.as_deref(), Some("MS queue"));
        assert_eq!(files[0].name, "queue.rs");
        assert_eq!(files[0].language.as_deref(), Some("Rust"));
        assert_eq!(files[0].content, "fn push() {}");
    }

    #[test]
    fn refuses_a_gist_with_a_file_github_cut_short() {
        let result = gist(serde_json::json!({
            "description": null,
            "files": { "big.rs": { "filename": "big.rs", "language": null, "truncated": true, "content": "…" } }
        }));
        assert!(matches!(result, Err(AppError::Validation(_))));
    }
}
