//! `models.panel`: the assistant asks several different models the same question and has a judge compare what they say
//! (docs/AGENT-PLAN.md §69).
//!
//! The owner sets how many models may sit on a panel, from 1 (no panel: the assistant works as it always has, and this tool
//! is not offered) to 6. Members are the main model and the extra models of Settings > AI, each under its own provider and
//! key. What the calls cost counts against the run that asked and against the monthly cap.

use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};

use agent_core::{
    EffectClass, IdError, Idempotency, Site, ToolDescriptor, ToolErrorClass, ToolName, Usage,
};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use agent_runtime::panel::{self, CannotStart};
use serde::Deserialize;
use serde_json::{Value, json};
use sqlx::PgPool;

use super::assistant::Audience;
use crate::app::ports::AiUsage;
use crate::domain::{ExtraModel, RESERVED_ROUTES};
use crate::infra::ai::{self, load_extra_models};
use crate::infra::ai_usage::{self, CallKind};

/// The most models a panel may have, whatever the owner sets.
pub const MAX_SWARM_SIZE: usize = 6;
/// What the owner gets until they raise it: no panel.
pub const DEFAULT_SWARM_SIZE: usize = 1;
/// The `site_settings` key the size is kept under.
pub const SWARM_KEY: &str = "ai_swarm_size";

/// The longest question handed to a panel, in characters.
const MAX_QUESTION_CHARS: usize = 12_000;
/// What one member's call may use, for the budget check before the panel starts: a long question in and a full answer out.
const TOKENS_PER_CALL_ESTIMATE: u64 = 6_000;
/// Longer than the members' own timeout and the judge's together, so they end the panel and not this tool's timeout.
const TOOL_TIMEOUT_MS: u32 = 150_000;
const OUTPUT_CAP_BYTES: u32 = 24 * 1024;

/// The size as stored, clamped to what is allowed.
pub fn clamp_size(size: usize) -> usize {
    size.clamp(DEFAULT_SWARM_SIZE, MAX_SWARM_SIZE)
}

/// Reads the saved size.
pub async fn load_size(pool: &PgPool) -> usize {
    let saved: Option<Value> = sqlx::query_scalar("select value from site_settings where key = $1")
        .bind(SWARM_KEY)
        .fetch_optional(pool)
        .await
        .unwrap_or_else(|error| {
            tracing::warn!(%error, "the saved swarm size could not be read");
            None
        });
    saved
        .and_then(|value| value.as_u64())
        .map_or(DEFAULT_SWARM_SIZE, |size| clamp_size(size as usize))
}

/// Keeps the size.
pub async fn save_size(pool: &PgPool, size: usize) -> Result<(), sqlx::Error> {
    sqlx::query(
        "insert into site_settings (key, value) values ($1, $2) \
         on conflict (key) do update set value = excluded.value, updated_at = now()",
    )
    .bind(SWARM_KEY)
    .bind(json!(size))
    .execute(pool)
    .await?;
    Ok(())
}

fn failed(error: impl std::fmt::Display) -> ToolError {
    ToolError {
        class: ToolErrorClass::Failed,
        message: error.to_string(),
    }
}

fn invalid(error: impl std::fmt::Display) -> ToolError {
    ToolError {
        class: ToolErrorClass::InvalidInput,
        message: error.to_string(),
    }
}

/// The routes a panel can draw members from: the main model, then each extra model by its own name, because a tier route
/// may be the main model again and would count twice.
fn candidates(extras: &[ExtraModel]) -> Vec<String> {
    std::iter::once("balanced".to_owned())
        .chain(
            extras
                .iter()
                .filter(|extra| !RESERVED_ROUTES.contains(&extra.route.as_str()))
                .map(|extra| extra.route.clone()),
        )
        .collect()
}

/// The judge when none is named: the deep route (the main model when no deep model is set).
const DEFAULT_JUDGE: &str = "deep";

struct Panel {
    pool: PgPool,
    size: Arc<AtomicUsize>,
}

#[derive(Deserialize)]
struct Args {
    question: String,
    #[serde(default)]
    routes: Option<Vec<String>>,
    #[serde(default)]
    judge: Option<String>,
}

impl Panel {
    async fn call(&self, context: &ToolContext, args: Args) -> Result<ToolOutput, ToolError> {
        let question = args.question.trim();
        if question.is_empty() {
            return Err(invalid("question must not be empty"));
        }
        if question.chars().count() > MAX_QUESTION_CHARS {
            return Err(invalid(format!(
                "question is too long: at most {MAX_QUESTION_CHARS} characters"
            )));
        }
        let size = clamp_size(self.size.load(Ordering::Relaxed));
        if size < 2 {
            return Err(failed(
                "The owner has not enabled a panel (swarm size is 1). Answer from what you have.",
            ));
        }
        let extras = load_extra_models(&self.pool).await.map_err(failed)?;
        let members = match args.routes {
            Some(routes) => routes,
            None => candidates(&extras).into_iter().take(size).collect(),
        };
        if members.len() > size {
            return Err(invalid(format!(
                "the owner allows {size} models on a panel, and {} were asked for",
                members.len()
            )));
        }
        if members.len() < 2 {
            return Err(failed(
                "Only one model is set up. The owner can add more in Settings > AI.",
            ));
        }
        let wanted = (members.len() as u64 + 1) * TOKENS_PER_CALL_ESTIMATE;
        if context.budget.tokens < wanted {
            return Err(failed(
                "This run has too little budget left for a panel. Answer from what you have.",
            ));
        }
        ai_usage::admit(&self.pool, Audience::Admin.feature())
            .await
            .map_err(failed)?;

        let settings = ai::load_settings(&self.pool).await.map_err(failed)?;
        let models = super::models_from_settings(
            &settings,
            &extras,
            Arc::new(super::files::PgFiles(self.pool.clone())),
        )
        .await
        .map_err(failed)?;
        let judge = args.judge.as_deref().unwrap_or(DEFAULT_JUDGE);
        let outcome = tokio::select! {
            outcome = panel::run(&models, &members, judge, question) => outcome,
            () = context.cancel.cancelled() => return Err(failed("stopped with the run that asked")),
        }
        .map_err(|error| match error {
            CannotStart::UnknownRoute(_) | CannotStart::TooFew => invalid(error),
        })?;

        for (route, usage) in &outcome.calls {
            ai_usage::record(
                &self.pool,
                CallKind::Feature(Audience::Admin.feature()),
                &format!("panel {route}"),
                &AiUsage {
                    input_tokens: usage.input_tokens,
                    output_tokens: usage.output_tokens,
                    cost_usd: Some(usage.cost_micros as f64 / 1_000_000.0),
                    cache_read_tokens: usage.cache_read_tokens,
                    cache_write_tokens: usage.cache_write_tokens,
                },
            )
            .await;
        }
        let spent: Usage = outcome.usage();
        let answers: Vec<Value> = outcome
            .members
            .iter()
            .map(|member| match &member.answer {
                Ok(text) => json!({ "label": member.label.to_string(), "route": member.route, "answer": text }),
                Err(why) => json!({ "label": member.label.to_string(), "route": member.route, "failed": why }),
            })
            .collect();
        Ok(ToolOutput::content(json!({
            "members": answers,
            "judge": judge,
            "verdict": outcome.verdict,
            "judge_failure": outcome.judge_failure,
        }))
        .spending(spent))
    }
}

struct PanelTool {
    descriptor: ToolDescriptor,
    panel: Panel,
}

impl Tool for PanelTool {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let args: Args = serde_json::from_value(args).map_err(invalid)?;
            self.panel.call(&context, args).await
        })
    }
}

/// The pack's tools, ready to register.
pub fn tools(pool: PgPool, size: Arc<AtomicUsize>) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    Ok(vec![Arc::new(PanelTool {
        descriptor: ToolDescriptor {
            name: ToolName::new("models.panel")?,
            description: "Asks the same question of several different models at once and has a judge compare their answers: \
                          where they agree, where they differ, and which holds up best. Use it only when the owner asks for a \
                          second opinion, or when a claim matters enough to be checked by more than one model (a fact the post \
                          rests on, a risky rewrite). The question must carry everything needed, because the models see \
                          nothing else. It costs several model calls, taken from this run's budget and the monthly cap. The \
                          owner decides how many models may sit on a panel; with one, this tool is not offered."
                .to_owned(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "question": {
                        "type": "string",
                        "description": "The question, with the passage or claim it is about quoted in full."
                    },
                    "routes": {
                        "type": "array",
                        "items": { "type": "string" },
                        "description": "Which models to ask, by name. Leave out to use the owner's models."
                    },
                    "judge": {
                        "type": "string",
                        "description": "Which model compares the answers. Leave out to use the owner's strongest."
                    }
                },
                "required": ["question"]
            }),
            effect: EffectClass::Read,
            site: Site::Server,
            timeout_ms: TOOL_TIMEOUT_MS,
            output_cap_bytes: OUTPUT_CAP_BYTES,
            idempotency: Idempotency::Natural,
            requires_owner: false,
            owner_when_tainted: false,
        },
        panel: Panel { pool, size },
    })])
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::{AiProviderKind, ModelTier};

    fn extra(route: &str) -> ExtraModel {
        ExtraModel {
            route: route.to_owned(),
            provider: AiProviderKind::Anthropic,
            model: None,
            tier: ModelTier::Deep,
            api_key: Some("sk-x".to_owned()),
            base_url: None,
        }
    }

    #[test]
    fn the_size_is_held_between_one_and_the_most_a_panel_may_have() {
        assert_eq!(clamp_size(0), 1);
        assert_eq!(clamp_size(3), 3);
        assert_eq!(clamp_size(99), MAX_SWARM_SIZE);
    }

    #[test]
    fn members_come_from_the_main_model_then_each_extra_by_name() {
        assert_eq!(candidates(&[]), ["balanced"]);
        assert_eq!(
            candidates(&[extra("opus"), extra("gpt")]),
            ["balanced", "opus", "gpt"]
        );
    }
}
