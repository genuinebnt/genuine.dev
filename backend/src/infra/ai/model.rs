//! The configured model as a metered `TextModel`: one completion in a fresh context, its usage recorded against the
//! feature that asked.

use std::sync::Arc;

use sqlx::PgPool;

use super::ConfiguredModel;
use crate::app::ports::{AiRequest, ModelAnswer, TextModel};
use crate::domain::{AiFeature, AiSettings};
use crate::error::AppError;
use crate::infra::ai_usage::{self, CallKind};

/// A model call that is gated like every other: `admitted` refuses when the feature is off or the cap is spent.
pub struct MeteredModel {
    model: ConfiguredModel,
    pool: PgPool,
    feature: AiFeature,
    label: &'static str,
}

impl MeteredModel {
    /// `None` when no provider key is set or the feature is switched off or over its cap, so callers fall back to rules.
    pub async fn admitted(
        pool: &PgPool,
        settings: Arc<AiSettings>,
        feature: AiFeature,
        label: &'static str,
    ) -> Option<Self> {
        super::resolve_api_key(&settings)?;
        ai_usage::admit(pool, feature).await.ok()?;
        Some(Self {
            model: ConfiguredModel((*settings).clone()),
            pool: pool.clone(),
            feature,
            label,
        })
    }
}

impl TextModel for MeteredModel {
    async fn complete(&self, request: AiRequest) -> Result<ModelAnswer, AppError> {
        let answer = self.model.complete(request).await?;
        ai_usage::record(
            &self.pool,
            CallKind::Feature(self.feature),
            self.label,
            &answer.usage,
        )
        .await;
        Ok(answer)
    }
}
