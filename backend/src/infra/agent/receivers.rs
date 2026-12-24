//! Who outside this server is sent something by the assistant, from the settings as they are now: the "Who else sees it" list
//! of Settings, AI, Data.

use serde::Serialize;
use sqlx::PgPool;
use url::Url;

use super::domains::SWITCHES_KEY as SWITCHED_OFF_KEY;
use super::servers;
use crate::app::ports::SiteSettingsRepository;
use crate::domain::image_generation::{self, ImageSettings};
use crate::domain::{AiProviderKind, AiSettings, ReferenceSearchSettings, SearchProviderKind};
use crate::error::AppError;
use crate::infra::ai::{self, embeddings, hearing, openrouter};
use crate::infra::repo::PgSiteSettingsRepository;

/// What a receiver is sent.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Gets {
    /// Questions, and the passages they are about.
    Questions,
    /// What the owner says into the microphone.
    Speech,
    /// Posts and notes, to find them by meaning.
    Passages,
    /// The words of a web search.
    Searches,
    /// What a picture should show.
    Pictures,
    /// Whatever a program with a token asks to read.
    Reads,
    /// What the assistant asks a connected tool server.
    ToolCalls,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Receiver {
    pub name: String,
    pub gets: Gets,
}

/// Everyone who may be sent something with the settings as they are: a service without a key, or switched off, is left out
/// because nothing can reach it.
pub async fn now(pool: &PgPool) -> Result<Vec<Receiver>, AppError> {
    let main = ai::load_settings(pool).await?;
    let extras = ai::load_extra_models(pool).await?;
    let models = [main.clone(), main.clone().fast_route()]
        .into_iter()
        .chain(extras.iter().map(ai::extra_as_settings))
        .filter(|settings| ai::resolve_api_key(settings).is_some())
        .map(|settings| Receiver {
            name: model_or_host(&settings, &settings.model),
            gets: Gets::Questions,
        });
    let mut receivers: Vec<Receiver> = Vec::new();
    for receiver in models {
        if !receivers.contains(&receiver) {
            receivers.push(receiver);
        }
    }
    receivers.extend(
        hearing::listener(&main, &extras)
            .await
            .map(|settings| Receiver {
                name: model_or_host(&settings, hearing::model_name(&settings)),
                gets: Gets::Speech,
            }),
    );

    let embedding = embeddings::load_settings(pool).await;
    if embeddings::resolve_api_key(&embedding).is_some() {
        receivers.push(Receiver {
            name: embedding.model,
            gets: Gets::Passages,
        });
    }

    let stored = PgSiteSettingsRepository::new(pool.clone());
    let search = stored
        .get(ReferenceSearchSettings::SETTINGS_KEY)
        .await?
        .and_then(|value| serde_json::from_value::<ReferenceSearchSettings>(value).ok())
        .unwrap_or_default();
    let search_company = match search.provider {
        SearchProviderKind::Off => None,
        SearchProviderKind::Brave => Some("Brave"),
        SearchProviderKind::Tavily => Some("Tavily"),
    };
    receivers.extend(
        search_company
            .filter(|_| search.api_key.is_some())
            .map(|name| Receiver {
                name: name.to_owned(),
                gets: Gets::Searches,
            }),
    );

    let images = stored
        .get(image_generation::SETTINGS_KEY)
        .await?
        .and_then(|value| serde_json::from_value::<ImageSettings>(value).ok())
        .unwrap_or_default();
    if images.on && images.sealed_key.is_some() {
        receivers.push(Receiver {
            name: host_or(images.base_url.as_deref(), &images.model),
            gets: Gets::Pictures,
        });
    }

    let programs: Vec<String> = sqlx::query_scalar(
        "select label from mcp_tokens
         where revoked_at is null and (expires_at is null or expires_at > now()) order by created_at",
    )
    .fetch_all(pool)
    .await?;
    receivers.extend(programs.into_iter().map(|name| Receiver {
        name,
        gets: Gets::Reads,
    }));
    let off: Vec<String> = stored
        .get(SWITCHED_OFF_KEY)
        .await?
        .and_then(|value| serde_json::from_value(value).ok())
        .unwrap_or_default();
    receivers.extend(
        servers::all(pool)
            .await?
            .into_iter()
            .filter(|server| !server.is_suggestion() && !off.contains(&server.name))
            .map(|server| Receiver {
                name: server.title,
                gets: Gets::ToolCalls,
            }),
    );
    Ok(receivers)
}

/// `model`, or the host it is asked at when that is not its maker.
fn model_or_host(settings: &AiSettings, model: &str) -> String {
    match settings.provider {
        AiProviderKind::OpenAiCompatible => host_or(settings.base_url.as_deref(), model),
        AiProviderKind::OpenRouter => host_or(Some(openrouter::ADDRESS), model),
        _ => model.to_owned(),
    }
}

/// The host an address names: with an address of the owner's choosing, that is who is sent something.
fn host_or(address: Option<&str>, otherwise: &str) -> String {
    address
        .and_then(|address| Url::parse(address).ok())
        .and_then(|url| url.host_str().map(str::to_owned))
        .unwrap_or_else(|| otherwise.to_owned())
}
