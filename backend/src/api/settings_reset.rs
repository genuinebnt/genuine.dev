//! Settings → "Reset this section": puts one closed-choice section back to its defaults. Only
//! sections stored as a single settings blob can be reset; pages with their own data (topics,
//! redirects, the profile) are not here on purpose.

use axum::Json;
use axum::extract::State;
use axum::http::StatusCode;
use serde::Deserialize;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::api::site_blob;
use crate::domain::SiteReading;
use crate::domain::feed_settings::FeedSettings;
use crate::domain::festivals::FestivalSettings;
use crate::domain::home_layout::HomeLayout;
use crate::domain::maintenance::Maintenance;
use crate::domain::media_settings::MediaSettings;
use crate::domain::owner_alerts::OwnerAlerts;
use crate::domain::search_settings::SearchSettings;
use crate::domain::site_features::{SiteFeatures, SiteWords};
use crate::domain::site_notice::SiteNotice;
use crate::domain::time_settings::TimeSettings;
use crate::domain::writing_defaults::WritingDefaults;
use crate::infra::cache::SharedSiteSettingsRepo;

#[derive(Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum ResettableSection {
    Reading,
    Festivals,
    Home,
    Feeds,
    Notifications,
    Writing,
    Search,
    Media,
    /// The features and the section names share one settings page, so they reset together.
    Features,
    Time,
    Notice,
}

#[derive(Deserialize)]
pub struct ResetRequest {
    section: ResettableSection,
}

pub async fn reset(
    _user: AuthUser,
    State(settings): State<SharedSiteSettingsRepo>,
    Json(request): Json<ResetRequest>,
) -> Result<StatusCode, ApiError> {
    match request.section {
        ResettableSection::Reading => site_blob::reset::<SiteReading>(&settings).await?,
        ResettableSection::Festivals => site_blob::reset::<FestivalSettings>(&settings).await?,
        ResettableSection::Home => site_blob::reset::<HomeLayout>(&settings).await?,
        ResettableSection::Feeds => site_blob::reset::<FeedSettings>(&settings).await?,
        ResettableSection::Notifications => site_blob::reset::<OwnerAlerts>(&settings).await?,
        ResettableSection::Media => site_blob::reset::<MediaSettings>(&settings).await?,
        ResettableSection::Features => {
            site_blob::reset::<SiteFeatures>(&settings).await?;
            site_blob::reset::<SiteWords>(&settings).await?;
        }
        ResettableSection::Time => site_blob::reset::<TimeSettings>(&settings).await?,
        ResettableSection::Notice => {
            site_blob::reset::<SiteNotice>(&settings).await?;
            site_blob::reset::<Maintenance>(&settings).await?;
        }
        ResettableSection::Search => site_blob::reset::<SearchSettings>(&settings).await?,
        ResettableSection::Writing => site_blob::reset::<WritingDefaults>(&settings).await?,
    }
    Ok(StatusCode::NO_CONTENT)
}
