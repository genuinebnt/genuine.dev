//! Where AI shows up and the monthly cap: the Settings → AI switches and Budget
//! panel, plus the model's connection test.

use std::sync::Arc;
use std::time::{Duration, Instant};

use axum::Json;
use axum::extract::{Path, State};
use axum::http::{HeaderMap, StatusCode};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;

use super::{check_ai_rate_limit, load};
use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::app::ports::{AiMessage, AiRequest, Role, SiteSettingsRepository};
use crate::domain::{
    AiAvailability, AiFeature, AiFeatures, AiSettings, DEFAULT_GUEST_MONTHLY_PERCENT,
    DEFAULT_GUEST_PER_HOUR, DEFAULT_JOURNAL_KEEP_DAYS, DEFAULT_REFERENCE_SEARCHES_PER_DAY,
    DEFAULT_SETTING_CHANGES_PER_DAY, DEFAULT_WEB_SEARCHES_PER_DAY,
};

fn default_guest_per_hour() -> u32 {
    DEFAULT_GUEST_PER_HOUR
}

fn default_guest_monthly_percent() -> u32 {
    DEFAULT_GUEST_MONTHLY_PERCENT
}

fn default_journal_keep_days() -> u32 {
    DEFAULT_JOURNAL_KEEP_DAYS
}

fn default_setting_changes_per_day() -> u32 {
    DEFAULT_SETTING_CHANGES_PER_DAY
}

fn default_reference_searches_per_day() -> u32 {
    DEFAULT_REFERENCE_SEARCHES_PER_DAY
}

fn default_web_searches_per_day() -> u32 {
    DEFAULT_WEB_SEARCHES_PER_DAY
}
use crate::infra::agent::assistant::Audience;
use crate::infra::agent::readers_can_be_answered;
use crate::infra::agent::route_choice;
use crate::infra::ai;
use crate::infra::ai::reindex::{ReindexScope, Reindexer};
use crate::infra::ai_usage::{self, Call, CallKind};
use crate::infra::notifications::NotificationHub;
use crate::infra::ratelimit::RateLimiter;
use crate::infra::repo::PgSiteSettingsRepository;

/// One switch, as the page lists it.
#[derive(Serialize, Deserialize)]
pub struct FeatureSwitch {
    feature: AiFeature,
    on: bool,
}

/// The switches in a fixed order, the cap and the drafts option.
#[derive(Serialize, Deserialize)]
pub struct AiFeaturesView {
    features: Vec<FeatureSwitch>,
    monthly_cap_cents: u32,
    selection_only: bool,
    #[serde(default)]
    section_with_block: bool,
    /// Older clients that do not send it keep the default.
    #[serde(default = "default_guest_per_hour")]
    guest_per_ip_per_hour: u32,
    #[serde(default = "default_guest_monthly_percent")]
    guest_monthly_percent: u32,
    #[serde(default = "default_journal_keep_days")]
    journal_keep_days: u32,
    #[serde(default = "default_setting_changes_per_day")]
    setting_changes_per_day: u32,
    #[serde(default)]
    settings_without_card: bool,
    #[serde(default = "default_reference_searches_per_day")]
    reference_searches_per_day: u32,
    #[serde(default = "default_web_searches_per_day")]
    web_searches_per_day: u32,
    #[serde(default)]
    glossary_weekly: bool,
}

impl From<&AiFeatures> for AiFeaturesView {
    fn from(settings: &AiFeatures) -> Self {
        Self {
            features: AiFeature::ALL
                .into_iter()
                .map(|feature| FeatureSwitch {
                    feature,
                    on: settings.is_on(feature),
                })
                .collect(),
            monthly_cap_cents: settings.monthly_cap_cents,
            selection_only: settings.selection_only,
            section_with_block: settings.section_with_block,
            guest_per_ip_per_hour: settings.guest_per_ip_per_hour,
            guest_monthly_percent: settings.guest_monthly_percent,
            journal_keep_days: settings.journal_keep_days,
            setting_changes_per_day: settings.setting_changes_per_day,
            settings_without_card: settings.settings_without_card,
            reference_searches_per_day: settings.reference_searches_per_day,
            web_searches_per_day: settings.web_searches_per_day,
            glossary_weekly: settings.glossary_weekly,
        }
    }
}

impl From<AiFeaturesView> for AiFeatures {
    fn from(view: AiFeaturesView) -> Self {
        let (switches_on, switches_off): (Vec<_>, Vec<_>) =
            view.features.into_iter().partition(|switch| switch.on);
        Self {
            disabled: switches_off
                .into_iter()
                .map(|switch| switch.feature)
                .filter(|feature| !feature.opt_in())
                .collect(),
            enabled_opt_in: switches_on
                .into_iter()
                .map(|switch| switch.feature)
                .filter(|feature| feature.opt_in())
                .collect(),
            monthly_cap_cents: view.monthly_cap_cents,
            selection_only: view.selection_only,
            section_with_block: view.section_with_block,
            guest_per_ip_per_hour: view.guest_per_ip_per_hour,
            guest_monthly_percent: view.guest_monthly_percent,
            journal_keep_days: view.journal_keep_days,
            setting_changes_per_day: view.setting_changes_per_day,
            settings_without_card: view.settings_without_card,
            reference_searches_per_day: view.reference_searches_per_day,
            web_searches_per_day: view.web_searches_per_day,
            glossary_weekly: view.glossary_weekly,
        }
    }
}

pub async fn get_features(_user: AuthUser, State(pool): State<PgPool>) -> Json<AiFeaturesView> {
    Json((&ai_usage::load_features(&pool).await).into())
}

pub async fn put_features(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(hub): State<NotificationHub>,
    State(reindexer): State<Reindexer>,
    Json(view): Json<AiFeaturesView>,
) -> Result<StatusCode, ApiError> {
    let features = AiFeatures::from(view);
    features.validate()?;
    let searched_before = ai_usage::load_features(&pool)
        .await
        .is_on(AiFeature::Passages);
    let value = serde_json::to_value(&features)
        .map_err(|_| ApiError::BadRequest("could not encode AI features".to_owned()))?;
    PgSiteSettingsRepository::new(pool.clone())
        .put(ai_usage::SETTINGS_KEY, &value)
        .await?;
    // Pages saved while the index was switched off are not in it.
    let has_key = ai::embeddings::resolve_api_key(&ai::embeddings::load_settings(&pool).await);
    if !searched_before && features.is_on(AiFeature::Passages) && has_key.is_some() {
        let started = reindexer.start(pool, hub, ReindexScope::ChangedOnly).await;
        if let Err(error) = started {
            tracing::warn!(%error, "the pages saved meanwhile could not be indexed");
        }
    }
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Serialize)]
pub struct ConnectionTest {
    latency_ms: u128,
}

/// Sends the owner's model and the readers' the smallest possible request, so the Model panel
/// can say "connected" with a real round-trip time (the slower of the two), or show the provider's error.
pub async fn test_connection(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
) -> Result<Json<ConnectionTest>, ApiError> {
    check_ai_rate_limit(&limiter, &headers, "test", 10, Duration::from_secs(60))?;
    ai_usage::admit_upkeep(&pool).await?;
    let settings = load(&pool).await?;
    let readers = settings.clone().fast_route();
    if readers.same_model(&settings) {
        return Ok(Json(ask_for_one_word(&pool, &settings).await?));
    }
    let (main, readers) = tokio::try_join!(
        ask_for_one_word(&pool, &settings),
        ask_for_one_word(&pool, &readers)
    )?;
    Ok(Json(ConnectionTest {
        latency_ms: main.latency_ms.max(readers.latency_ms),
    }))
}

/// The same test for one of the extra models, named by its route.
pub async fn test_extra_model(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Path(route): Path<String>,
) -> Result<Json<ConnectionTest>, ApiError> {
    check_ai_rate_limit(&limiter, &headers, "test", 10, Duration::from_secs(60))?;
    let models = ai::load_extra_models(&pool).await?;
    let model = models
        .iter()
        .find(|model| model.route == route)
        .ok_or(ApiError::NotFound)?;
    ai_usage::admit_upkeep(&pool).await?;
    let settings = ai::extra_as_settings(model);
    Ok(Json(ask_for_one_word(&pool, &settings).await?))
}

async fn ask_for_one_word(
    pool: &PgPool,
    settings: &AiSettings,
) -> Result<ConnectionTest, ApiError> {
    let started = Instant::now();
    ai::complete(
        settings,
        AiRequest {
            messages: vec![AiMessage {
                role: Role::User,
                content: "Reply with the single word: ok".to_owned(),
            }],
            max_tokens: 64,
        },
        &Call::by_owner(pool, CallKind::ConnectionTest, "Tested the connection"),
    )
    .await?;
    Ok(ConnectionTest {
        latency_ms: started.elapsed().as_millis(),
    })
}

#[derive(Serialize)]
pub struct FeatureAvailability {
    feature: AiFeature,
    state: AiAvailability,
}

/// The kinds of file a model is shown; any other is only named to it.
#[derive(Serialize)]
pub struct ReadsView {
    pictures: bool,
    pdf: bool,
}

impl ReadsView {
    async fn of(settings: &AiSettings) -> Self {
        let reads = ai::senses::of(settings).await.reads;
        Self {
            pictures: reads.images,
            pdf: reads.pdf,
        }
    }
}

/// What every "Ask AI" control reads: whether each feature can run right now, with the
/// model and the month's cap and spend for the cost hint.
#[derive(Serialize)]
pub struct AiAvailabilityView {
    model: String,
    monthly_cap_cents: u32,
    spent_cents: u32,
    /// The owner's privacy setting, so a control can say it writes without the draft.
    selection_only: bool,
    /// Whether a block is sent with its section all the same.
    section_with_block: bool,
    features: Vec<FeatureAvailability>,
    /// What the model reads besides text.
    reads: ReadsView,
    /// The same for the model the assistant's chat runs on, which the owner may have chosen apart from it.
    assistant_reads: ReadsView,
    /// Who writes down the owner's speech; none when no model that is set up hears.
    listener: Option<String>,
}

pub async fn availability(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<AiAvailabilityView>, ApiError> {
    let settings = load(&pool).await?;
    let features = ai_usage::load_features(&pool).await;
    let spent = ai_usage::month_by_audience(&pool).await?;
    let main_has_key = ai::resolve_api_key(&settings).is_some();
    let small_has_key = ai::resolve_api_key(&settings.clone().for_small_jobs()).is_some();
    let readers_have_key = readers_can_be_answered(&settings);
    let extras = ai::load_extra_models(&pool).await?;
    let choices = route_choice::load(&pool).await;
    let chat = route_choice::model_of(Audience::Admin.agent_name(), &choices, &settings, &extras);
    Ok(Json(AiAvailabilityView {
        reads: ReadsView::of(&settings).await,
        assistant_reads: ReadsView::of(&chat).await,
        listener: ai::hearing::listener(&settings, &extras)
            .await
            .map(|listener| ai::hearing::model_name(&listener).to_owned()),
        model: settings.model,
        monthly_cap_cents: features.monthly_cap_cents,
        spent_cents: (spent.total_usd * 100.0).round() as u32,
        selection_only: features.selection_only,
        section_with_block: features.section_with_block,
        features: AiFeature::ALL
            .into_iter()
            .map(|feature| FeatureAvailability {
                feature,
                state: features.availability(
                    feature,
                    match feature {
                        AiFeature::Companion => readers_have_key,
                        AiFeature::Glossary => small_has_key,
                        _ => main_has_key,
                    },
                    spent,
                ),
            })
            .collect(),
    }))
}
