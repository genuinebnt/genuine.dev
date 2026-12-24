//! Closing the site for maintenance (Settings → Site notice). The gateway does the closing, by a note this server leaves for it, so the
//! page stays up while everything else is stopped.

use std::time::Duration;

use axum::Json;
use axum::extract::State;
use axum::http::StatusCode;
use time::OffsetDateTime;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::api::site_blob;
use crate::api::state::AppState;
use crate::app::ports::SiteSettingsRepository;
use crate::domain::festivals::FestivalSettings;
use crate::domain::maintenance::Maintenance;

/// How often the notes are looked over: for the time the site opens at, and for settings that were put back or undone elsewhere.
const LOOK_EVERY: Duration = Duration::from_secs(5);

pub async fn put(
    _user: AuthUser,
    State(state): State<AppState>,
    Json(maintenance): Json<Maintenance>,
) -> Result<StatusCode, ApiError> {
    maintenance.validate()?;
    let now = OffsetDateTime::now_utc();
    if maintenance.closed && maintenance.sign_at(now).is_none() {
        return Err(ApiError::BadRequest(
            "Pick a time to open again that is still ahead.".to_owned(),
        ));
    }
    if maintenance.closed && !state.gateway_notes.has_gateway() {
        return Err(ApiError::BadRequest(
            "This server has no gateway in front of it, so the site can't be closed here."
                .to_owned(),
        ));
    }
    let value = serde_json::to_value(&maintenance).map_err(|_| ApiError::Internal)?;
    state
        .site_settings
        .put(Maintenance::SETTINGS_KEY, &value)
        .await?;
    leave_notes(&state).await?;
    Ok(StatusCode::NO_CONTENT)
}

async fn leave_notes(state: &AppState) -> Result<(), ApiError> {
    let maintenance = site_blob::load::<Maintenance>(&state.site_settings).await?;
    let festivals = site_blob::load::<FestivalSettings>(&state.site_settings).await?;
    let sign = maintenance.sign_at(OffsetDateTime::now_utc());
    if state.gateway_notes.leave(sign.as_ref(), &festivals).await? {
        tracing::info!(closed = sign.is_some(), "the site was closed or opened");
        // Copies near the readers would go on being given while the site is closed.
        state.edge_copies.out_of_date();
    }
    Ok(())
}

/// Keeps what the gateway knows in step with the settings from now on.
pub fn keep_notes(state: AppState) {
    if !state.gateway_notes.has_gateway() {
        return;
    }
    tokio::spawn(async move {
        let mut looks = tokio::time::interval(LOOK_EVERY);
        looks.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);
        loop {
            looks.tick().await;
            if let Err(error) = leave_notes(&state).await {
                tracing::error!(?error, "the gateway could not be told how the site is");
            }
        }
    });
}
