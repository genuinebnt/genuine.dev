//! The image provider behind "Generate images" (AGENT-PLAN §68 N15).
//!
//! One seam, [`ImageProvider`], with the OpenAI-compatible images API as the real adapter and [`FixedImages`] as the
//! in-memory stand-in the tests use, so nothing here needs a key or a network.

use std::time::Duration;

use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use serde::Deserialize;
use serde_json::json;

use crate::domain::image_generation::ImageKind;
use crate::error::AppError;

const DEFAULT_BASE_URL: &str = "https://api.openai.com";
const REQUEST_TIMEOUT: Duration = Duration::from_secs(120);

/// Makes pictures from a prompt.
#[allow(async_fn_in_trait)]
pub trait ImageProvider {
    /// `count` pictures for `prompt`, each as encoded image bytes (PNG, JPEG or WebP).
    async fn generate(
        &self,
        prompt: &str,
        kind: ImageKind,
        count: u32,
    ) -> Result<Vec<Vec<u8>>, AppError>;
}

/// An OpenAI-compatible `POST {base}/v1/images/generations`.
pub struct OpenAiImages {
    client: reqwest::Client,
    base_url: String,
    model: String,
    key: String,
}

impl OpenAiImages {
    /// A client for `model` at `base_url` (OpenAI's own when `None`).
    pub fn new(base_url: Option<&str>, model: &str, key: &str) -> Result<Self, AppError> {
        let client = reqwest::Client::builder()
            .timeout(REQUEST_TIMEOUT)
            .build()
            .map_err(|_| AppError::Config("could not build the image client".to_owned()))?;
        Ok(Self {
            client,
            base_url: base_url
                .unwrap_or(DEFAULT_BASE_URL)
                .trim_end_matches('/')
                .to_owned(),
            model: model.to_owned(),
            key: key.to_owned(),
        })
    }
}

#[derive(Deserialize)]
struct Reply {
    data: Vec<Datum>,
}

#[derive(Deserialize)]
struct Datum {
    b64_json: Option<String>,
}

/// The pictures in a provider's reply; a reply with none, or one that is not base64, is an error.
pub fn parse_reply(body: &str) -> Result<Vec<Vec<u8>>, AppError> {
    let reply: Reply = serde_json::from_str(body).map_err(|_| {
        AppError::Validation("the image provider's answer was not understood".to_owned())
    })?;
    let pictures = reply
        .data
        .into_iter()
        .filter_map(|datum| datum.b64_json)
        .map(|encoded| {
            STANDARD.decode(encoded.trim()).map_err(|_| {
                AppError::Validation(
                    "the image provider sent a picture that could not be read".to_owned(),
                )
            })
        })
        .collect::<Result<Vec<_>, _>>()?;
    if pictures.is_empty() {
        return Err(AppError::Validation(
            "the image provider sent no picture".to_owned(),
        ));
    }
    Ok(pictures)
}

impl ImageProvider for OpenAiImages {
    async fn generate(
        &self,
        prompt: &str,
        kind: ImageKind,
        count: u32,
    ) -> Result<Vec<Vec<u8>>, AppError> {
        let response = self
            .client
            .post(format!("{}/v1/images/generations", self.base_url))
            .bearer_auth(&self.key)
            .json(&json!({
                "model": self.model,
                "prompt": prompt,
                "n": count,
                "size": kind.size(),
            }))
            .send()
            .await
            .map_err(|_| {
                AppError::Validation("the image provider could not be reached".to_owned())
            })?;
        let status = response.status();
        let body = response.text().await.map_err(|_| {
            AppError::Validation("the image provider's answer could not be read".to_owned())
        })?;
        if !status.is_success() {
            tracing::warn!(%status, "image provider refused a request");
            return Err(AppError::Validation(format!(
                "the image provider answered {status}; check the key and model in Settings → AI → Models"
            )));
        }
        parse_reply(&body)
    }
}

/// A provider that returns the same picture every time and remembers what it was asked, for tests.
#[derive(Default)]
pub struct FixedImages {
    /// The bytes every request gets back.
    pub picture: Vec<u8>,
    /// Prompts received, in order.
    pub asked: std::sync::Mutex<Vec<String>>,
}

impl ImageProvider for FixedImages {
    async fn generate(
        &self,
        prompt: &str,
        _kind: ImageKind,
        count: u32,
    ) -> Result<Vec<Vec<u8>>, AppError> {
        if let Ok(mut asked) = self.asked.lock() {
            asked.push(prompt.to_owned());
        }
        Ok((0..count).map(|_| self.picture.clone()).collect())
    }
}

/// What `prompt` is allowed to carry to the provider: secrets masked by the same net as Start a post, then one line of
/// at most `limit` characters.
pub fn outgoing_prompt(prompt: &str, limit: usize) -> String {
    let scrubbed = crate::domain::start_post::scrub_secrets(prompt).text;
    let flat = scrubbed.split_whitespace().collect::<Vec<_>>().join(" ");
    flat.chars().take(limit).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_reply_with_pictures_is_decoded() {
        let body = r#"{"data":[{"b64_json":"aGVsbG8="},{"b64_json":"d29ybGQ="}]}"#;
        assert_eq!(
            parse_reply(body).unwrap(),
            vec![b"hello".to_vec(), b"world".to_vec()]
        );
    }

    #[test]
    fn a_reply_without_pictures_or_with_bad_base64_is_refused() {
        assert!(parse_reply(r#"{"data":[]}"#).is_err());
        assert!(parse_reply(r#"{"data":[{"b64_json":"%%%"}]}"#).is_err());
        assert!(parse_reply("not json").is_err());
    }

    #[test]
    fn a_secret_in_the_prompt_never_reaches_the_provider() {
        let prompt = outgoing_prompt(
            "a gate, token=ghp_abcdefghijklmnopqrstuvwxyz0123456789",
            400,
        );
        assert!(!prompt.contains("ghp_abcdefghijklmnopqrstuvwxyz"));
        assert!(prompt.starts_with("a gate"));
    }

    #[test]
    fn the_prompt_is_one_line_and_cut() {
        assert_eq!(outgoing_prompt("a\n\nb   c", 400), "a b c");
        assert_eq!(outgoing_prompt(&"x".repeat(900), 400).chars().count(), 400);
    }

    #[tokio::test]
    async fn the_fixed_provider_returns_one_picture_per_count_and_remembers_the_prompt() {
        let provider = FixedImages {
            picture: vec![1, 2, 3],
            ..FixedImages::default()
        };
        let pictures = provider
            .generate("a gate", ImageKind::Header, 2)
            .await
            .unwrap();
        assert_eq!(pictures, vec![vec![1, 2, 3], vec![1, 2, 3]]);
        assert_eq!(provider.asked.lock().unwrap().as_slice(), ["a gate"]);
    }
}
