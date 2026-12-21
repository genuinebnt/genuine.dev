//! The configured model as the `TextModel` port: one completion in a fresh context, its usage recorded against the
//! feature that asked.

use std::sync::Arc;

use sqlx::PgPool;

use crate::app::ports::{AiMessage, AiRequest, Role, TextModel};
use crate::domain::{AiFeature, AiSettings};
use crate::error::AppError;
use crate::infra::ai_usage::{self, CallKind};

/// A model call that is metered and gated like every other: `admit` refuses when the feature is off or the cap is spent.
pub struct ConfiguredModel {
    settings: Arc<AiSettings>,
    pool: PgPool,
    feature: AiFeature,
    label: &'static str,
}

impl ConfiguredModel {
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
            settings,
            pool: pool.clone(),
            feature,
            label,
        })
    }
}

impl TextModel for ConfiguredModel {
    async fn complete(
        &self,
        system: String,
        user: String,
        max_tokens: u32,
    ) -> Result<String, AppError> {
        let completed = super::complete(
            &self.settings,
            AiRequest {
                messages: vec![
                    AiMessage {
                        role: Role::System,
                        content: system,
                    },
                    AiMessage {
                        role: Role::User,
                        content: user,
                    },
                ],
                max_tokens,
            },
        )
        .await?;
        ai_usage::record(
            &self.pool,
            CallKind::Feature(self.feature),
            self.label,
            &completed.usage,
        )
        .await;
        Ok(completed.text)
    }
}
