//! Generate images (docs/redesign board A5, AGENT-PLAN §68 N15): settings, generation behind a switch and a daily cap, and
//! accepting a picture into the media library. Nothing is published; the owner presses Accept.

use axum::Json;
use axum::extract::State;
use axum::http::StatusCode;
use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;

use crate::api::admin::save_image;
use crate::api::auth::AuthUser;
use crate::api::{ApiError, site_blob};
use crate::app::ports::{AiUsage, MediaRepository, SiteSettingsRepository};
use crate::domain::image_generation::{
    ImageKind, ImageRefusal, ImageSettings, ImageSettingsView, SETTINGS_KEY,
};
use crate::error::AppError;
use crate::infra::ai_usage::{self, Call, CallKind, Outcome};
use crate::infra::cache::SharedSiteSettingsRepo;
use crate::infra::image_gen::{ImageProvider, OpenAiImages, outgoing_prompt};
use crate::infra::repo::PgMediaRepository;
use crate::infra::secret_box;

/// The longest prompt sent to a provider.
const PROMPT_LIMIT: usize = 800;

impl site_blob::SiteBlob for ImageSettings {
    const KEY: &'static str = SETTINGS_KEY;

    fn validate(&self) -> Result<(), crate::domain::DomainError> {
        ImageSettings::validate(self)
    }
}

/// `GET /admin/ai/images/settings`: everything but the key.
pub async fn get_settings(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(settings): State<SharedSiteSettingsRepo>,
) -> Result<Json<SettingsOut>, ApiError> {
    let stored = site_blob::load::<ImageSettings>(&settings).await?;
    Ok(Json(SettingsOut {
        view: (&stored).into(),
        used_today: ai_usage::images_today(&pool).await?,
    }))
}

/// The settings plus how many pictures today's cap has already covered, so the editor can say "3 of 10" before the first request.
#[derive(Serialize)]
pub struct SettingsOut {
    #[serde(flatten)]
    view: ImageSettingsView,
    used_today: u32,
}

#[derive(Deserialize)]
pub struct SettingsUpdate {
    on: bool,
    daily_cap: u32,
    base_url: Option<String>,
    model: String,
    cost_cents_each: f64,
    /// Omitted keeps the stored key, an empty string clears it, anything else replaces it.
    #[serde(default)]
    api_key: Option<String>,
}

/// `PUT /admin/ai/images/settings`.
pub async fn put_settings(
    _user: AuthUser,
    State(settings): State<SharedSiteSettingsRepo>,
    Json(update): Json<SettingsUpdate>,
) -> Result<StatusCode, ApiError> {
    let stored = site_blob::load::<ImageSettings>(&settings).await?;
    let (sealed_key, key_hint) = match update.api_key.as_deref().map(str::trim) {
        None => (stored.sealed_key, stored.key_hint),
        Some("") => (None, None),
        Some(key) => {
            let tail: String = key
                .chars()
                .rev()
                .take(4)
                .collect::<Vec<_>>()
                .into_iter()
                .rev()
                .collect();
            (Some(secret_box::seal(key)?), Some(format!("…{tail}")))
        }
    };
    let next = ImageSettings {
        on: update.on,
        daily_cap: update.daily_cap,
        base_url: update.base_url.filter(|url| !url.trim().is_empty()),
        model: update.model.trim().to_owned(),
        cost_cents_each: update.cost_cents_each,
        sealed_key,
        key_hint,
    };
    next.validate()?;
    let value = serde_json::to_value(&next).map_err(|_| ApiError::Internal)?;
    settings.put(SETTINGS_KEY, &value).await?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
pub struct GenerateRequest {
    prompt: String,
    kind: ImageKind,
    count: u32,
}

/// One picture offered to the owner.
#[derive(Serialize)]
pub struct Picture {
    mime: &'static str,
    base64: String,
}

#[derive(Serialize)]
pub struct Generated {
    options: Vec<Picture>,
    /// The prompt as sent, after the secret scrubber.
    prompt: String,
    used: u32,
    limit: u32,
    cost_cents_each: f64,
}

fn refusal_words(refusal: &ImageRefusal) -> String {
    match refusal {
        ImageRefusal::Off => {
            "image generation is switched off in Settings → AI → Models".to_owned()
        }
        ImageRefusal::NoKey => "add the image provider's key in Settings → AI → Models".to_owned(),
        ImageRefusal::BadCount => "ask for one to three pictures".to_owned(),
        ImageRefusal::CapReached { used, cap } => format!(
            "today's limit is used ({used} of {cap} pictures); it opens again at midnight UTC, or raise it in Settings → AI → Models"
        ),
    }
}

/// Admits the request, scrubs the prompt and asks `provider`. Returns the pictures and the prompt that was sent.
pub(crate) async fn make_pictures<P: ImageProvider>(
    provider: &P,
    settings: &ImageSettings,
    used_today: u32,
    request: &GenerateRequest,
) -> Result<(Vec<Vec<u8>>, String), AppError> {
    settings
        .admit(used_today, request.count)
        .map_err(|refusal| AppError::AiPaused(refusal_words(&refusal)))?;
    let prompt = outgoing_prompt(&request.prompt, PROMPT_LIMIT);
    if prompt.is_empty() {
        return Err(AppError::Validation(
            "write what the picture should show".to_owned(),
        ));
    }
    let pictures = provider
        .generate(&prompt, request.kind, request.count)
        .await?;
    Ok((pictures, prompt))
}

fn mime_of(bytes: &[u8]) -> &'static str {
    if bytes.starts_with(&[0x89, b'P', b'N', b'G']) {
        "image/png"
    } else if bytes.starts_with(&[0xff, 0xd8]) {
        "image/jpeg"
    } else {
        "image/webp"
    }
}

/// `POST /admin/ai/images/generate`: one to three pictures for a prompt, counted against the daily cap and the month's.
pub async fn generate(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(settings): State<SharedSiteSettingsRepo>,
    Json(request): Json<GenerateRequest>,
) -> Result<Json<Generated>, ApiError> {
    let stored = site_blob::load::<ImageSettings>(&settings).await?;
    ai_usage::admit_upkeep(&pool).await?;
    let used = ai_usage::images_today(&pool).await?;
    let sealed = stored.sealed_key.as_deref().unwrap_or_default();
    let key = if sealed.is_empty() {
        String::new()
    } else {
        secret_box::open(sealed)?
    };
    let provider = OpenAiImages::new(stored.base_url.as_deref(), &stored.model, &key)?;
    let call = Call::by_owner(&pool, CallKind::Image, "Picture");
    let mut sent = call.sent("openai", &stored.model);
    let (pictures, prompt) = match make_pictures(&provider, &stored, used, &request).await {
        Ok(made) => made,
        Err(error) => {
            match &error {
                AppError::Ai(_) | AppError::AiRateLimited(_) => {
                    sent.refused(ai_usage::outcome_of_error(&error), "").await;
                }
                _ => sent.never_left(),
            }
            return Err(error.into());
        }
    };
    // One row a picture, because the day's limit counts pictures.
    for _ in &pictures {
        let usage = AiUsage {
            cost_usd: Some(stored.cost_cents_each / 100.0),
            ..AiUsage::default()
        };
        let next = call.sent("openai", &stored.model);
        std::mem::replace(&mut sent, next)
            .ended(Outcome::Ok, &usage, &[])
            .await;
    }
    sent.never_left();
    let made = u32::try_from(pictures.len()).unwrap_or(u32::MAX);
    Ok(Json(Generated {
        options: pictures
            .iter()
            .map(|bytes| Picture {
                mime: mime_of(bytes),
                base64: STANDARD.encode(bytes),
            })
            .collect(),
        prompt,
        used: used.saturating_add(made),
        limit: stored.daily_cap,
        cost_cents_each: stored.cost_cents_each,
    }))
}

#[derive(Deserialize)]
pub struct AcceptRequest {
    base64: String,
    prompt: String,
}

#[derive(Serialize)]
pub struct Accepted {
    url: String,
}

/// `POST /admin/ai/images/accept`: files a chosen picture in the media library, labelled as generated with its prompt.
pub async fn accept(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(site_settings): State<SharedSiteSettingsRepo>,
    Json(request): Json<AcceptRequest>,
) -> Result<Json<Accepted>, ApiError> {
    let bytes = STANDARD
        .decode(request.base64.trim())
        .map_err(|_| ApiError::BadRequest("the picture could not be read".to_owned()))?;
    let prompt = outgoing_prompt(&request.prompt, PROMPT_LIMIT);
    let url = save_image(&pool, &site_settings, &bytes, "generated image", None).await?;
    PgMediaRepository::new(pool)
        .mark_generated(&url, &prompt)
        .await?;
    Ok(Json(Accepted { url }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::infra::image_gen::FixedImages;

    fn ready() -> ImageSettings {
        ImageSettings {
            on: true,
            sealed_key: Some("sealed".into()),
            ..ImageSettings::default()
        }
    }

    fn request(prompt: &str, count: u32) -> GenerateRequest {
        GenerateRequest {
            prompt: prompt.into(),
            kind: ImageKind::Header,
            count,
        }
    }

    #[tokio::test]
    async fn a_switched_off_generator_never_calls_the_provider() {
        let provider = FixedImages {
            picture: vec![1],
            ..FixedImages::default()
        };
        let result = make_pictures(
            &provider,
            &ImageSettings::default(),
            0,
            &request("a gate", 1),
        )
        .await;
        assert!(matches!(result, Err(AppError::AiPaused(_))));
        assert!(provider.asked.lock().unwrap().is_empty());
    }

    #[tokio::test]
    async fn the_cap_stops_a_request_before_the_provider() {
        let provider = FixedImages {
            picture: vec![1],
            ..FixedImages::default()
        };
        let result = make_pictures(&provider, &ready(), 9, &request("a gate", 2)).await;
        assert!(matches!(result, Err(AppError::AiPaused(message)) if message.contains("9 of 10")));
        assert!(provider.asked.lock().unwrap().is_empty());
    }

    #[tokio::test]
    async fn a_picture_request_sends_the_scrubbed_prompt_and_returns_one_per_count() {
        let provider = FixedImages {
            picture: vec![7, 7],
            ..FixedImages::default()
        };
        let (pictures, prompt) = make_pictures(
            &provider,
            &ready(),
            0,
            &request(
                "a gate\nwith token=ghp_abcdefghijklmnopqrstuvwxyz0123456789",
                3,
            ),
        )
        .await
        .unwrap();
        assert_eq!(pictures.len(), 3);
        assert!(!prompt.contains("ghp_abcdefghijklmnopqrstuvwxyz"));
        assert_eq!(provider.asked.lock().unwrap().as_slice(), [prompt]);
    }

    #[tokio::test]
    async fn an_empty_prompt_is_refused_without_a_call() {
        let provider = FixedImages::default();
        let result = make_pictures(&provider, &ready(), 0, &request("   ", 1)).await;
        assert!(matches!(result, Err(AppError::Validation(_))));
        assert!(provider.asked.lock().unwrap().is_empty());
    }

    #[test]
    fn the_kind_of_picture_is_recognised_from_its_bytes() {
        assert_eq!(mime_of(&[0x89, b'P', b'N', b'G', 1]), "image/png");
        assert_eq!(mime_of(&[0xff, 0xd8, 0]), "image/jpeg");
        assert_eq!(mime_of(b"RIFF"), "image/webp");
    }
}
