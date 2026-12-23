//! The configured model as a metered `TextModel`: each completion runs in a fresh context and is written down for the call it
//! was made for.

use std::sync::Arc;

use sqlx::PgPool;

use crate::app::ports::{AiRequest, ModelAnswer, TextModel};
use crate::domain::{AiFeature, AiSettings};
use crate::error::AppError;
use crate::infra::ai_usage::{self, Call};

/// The model configured in Settings → AI, behind the [`TextModel`] port.
pub struct MeteredModel {
    settings: Arc<AiSettings>,
    call: Call,
}

impl MeteredModel {
    /// The model with no gate in front of it, for a caller that asked already.
    pub fn new(settings: AiSettings, call: Call) -> Self {
        Self {
            settings: Arc::new(settings),
            call,
        }
    }

    /// The model gated like every other AI feature, for something the owner asked for. `None` when no provider key is set or
    /// the feature is switched off or over its cap, so callers fall back to rules.
    pub async fn admitted(
        pool: &PgPool,
        settings: Arc<AiSettings>,
        feature: AiFeature,
        label: &'static str,
    ) -> Option<Self> {
        super::resolve_api_key(&settings)?;
        ai_usage::admit(pool, feature).await.ok()?;
        Some(Self {
            settings,
            call: Call::owners(pool, feature, label),
        })
    }
}

impl TextModel for MeteredModel {
    async fn complete(&self, request: AiRequest) -> Result<ModelAnswer, AppError> {
        let completed = super::complete(&self.settings, request, &self.call).await?;
        Ok(ModelAnswer {
            text: completed.text,
            usage: completed.usage,
        })
    }
}
