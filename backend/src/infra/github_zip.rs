//! Downloads a public repository's archive from GitHub for the code-project import.

use std::time::Duration;

use reqwest::StatusCode;
use reqwest::redirect::Policy;

use crate::domain::RepoAddress;
use crate::error::AppError;

/// Larger than any example that fits a post (24 files, 64 KB kept); big enough for a real repository
/// whose history and assets are not in the archive. The browser filters what it reads.
pub const MAX_ARCHIVE_BYTES: usize = 25 * 1024 * 1024;

/// The archive's download address. Owner, repository and reference were validated by `repo_address`, so none of
/// them can add a path segment, a query or another host.
fn archive_url(address: &RepoAddress) -> String {
    let base = format!(
        "https://api.github.com/repos/{}/{}/zipball",
        address.owner, address.repo
    );
    match &address.reference {
        Some(reference) => format!("{base}/{reference}"),
        None => base,
    }
}

/// The zip of a public repository (no token is ever sent), at most [`MAX_ARCHIVE_BYTES`].
pub async fn fetch_repo_zip(address: &RepoAddress) -> Result<Vec<u8>, AppError> {
    let unreachable = |err: reqwest::Error| {
        tracing::warn!("repo zip {}/{}: {err}", address.owner, address.repo);
        AppError::Validation("GitHub could not be reached; try again".to_owned())
    };
    // GitHub answers with a redirect to its own archive host; any other host is refused.
    let only_github = Policy::custom(|attempt| {
        let host = attempt.url().host_str().unwrap_or_default();
        if attempt.previous().len() < 3
            && (host == "codeload.github.com" || host == "api.github.com")
        {
            attempt.follow()
        } else {
            attempt.stop()
        }
    });
    let mut response = reqwest::Client::builder()
        .timeout(Duration::from_secs(60))
        .redirect(only_github)
        .user_agent(format!(
            "genuine.dev import (+{})",
            crate::config::site_url()
        ))
        .build()
        .map_err(|err| AppError::Config(format!("repo zip http client: {err}")))?
        .get(archive_url(address))
        .header("accept", "application/vnd.github+json")
        .send()
        .await
        .map_err(unreachable)?;
    match response.status() {
        StatusCode::NOT_FOUND => {
            return Err(AppError::Validation(
                "no public repository, branch or tag has that address".to_owned(),
            ));
        }
        StatusCode::FORBIDDEN | StatusCode::TOO_MANY_REQUESTS => {
            return Err(AppError::Validation(
                "GitHub is limiting requests from this server; try again in an hour".to_owned(),
            ));
        }
        status if !status.is_success() => {
            tracing::warn!(
                "repo zip {}/{}: GitHub answered {status}",
                address.owner,
                address.repo
            );
            return Err(AppError::Validation(
                "GitHub could not give that repository".to_owned(),
            ));
        }
        _ => {}
    }
    let too_big = || {
        AppError::Validation(format!(
            "that repository is over {} MB; download its zip and import the folder you need from it",
            MAX_ARCHIVE_BYTES / (1024 * 1024)
        ))
    };
    if response
        .content_length()
        .is_some_and(|length| length > MAX_ARCHIVE_BYTES as u64)
    {
        return Err(too_big());
    }
    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(unreachable)? {
        if bytes.len() + chunk.len() > MAX_ARCHIVE_BYTES {
            return Err(too_big());
        }
        bytes.extend_from_slice(&chunk);
    }
    Ok(bytes)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::repo_address;

    #[test]
    fn the_archive_address_names_the_repository_and_the_reference_only() {
        let default_branch = repo_address("github.com/rust-lang/rustlings").unwrap();
        assert_eq!(
            archive_url(&default_branch),
            "https://api.github.com/repos/rust-lang/rustlings/zipball"
        );
        let tagged = repo_address("github.com/rust-lang/rustlings/tree/v6.0.0/exercises").unwrap();
        assert_eq!(
            archive_url(&tagged),
            "https://api.github.com/repos/rust-lang/rustlings/zipball/v6.0.0"
        );
    }
}
