//! The directive eval suite run through the composer (docs/AGENT-PLAN.md §34.0.1): each case from the registry is asked
//! the way the editor asks, repair rounds included, and the answer is judged by the registry's checks. The tests replay
//! recorded answers; `run_directive_evals` asks the configured model and spends from the same budget as the composer.

use std::sync::Arc;

use render::catalogue::{self, DirectiveCase};
use sqlx::PgPool;

use super::compose::{Asked, MAX_ATTEMPTS, MAX_TOKENS, compose_rounds, opening_for};
use super::load;
use super::post_brief::house_style;
use crate::api::ApiError;
use crate::app::ports::AiRequest;
use crate::domain::AiFeature;
use crate::infra::ai;
use crate::infra::ai_usage::{self, CallKind};

/// How one case went.
#[derive(Debug)]
pub struct CaseResult {
    pub directive: &'static str,
    /// Empty when the answer passed.
    pub problems: Vec<String>,
    pub attempts: usize,
    usage: Vec<crate::app::ports::AiUsage>,
}

async fn run_case(
    case: &DirectiveCase,
    style: &str,
    ask: impl FnMut(Vec<crate::app::ports::AiMessage>) -> Asked,
) -> Result<CaseResult, ApiError> {
    let outcome =
        compose_rounds("", opening_for(&case.instruction, style), MAX_ATTEMPTS, ask).await?;
    Ok(CaseResult {
        directive: case.directive,
        problems: catalogue::judge(case.directive, &outcome.markdown),
        attempts: outcome.attempts,
        usage: outcome.usage,
    })
}

/// Every case against the model set up in Settings → AI, one at a time. Each asks the budget first and records its usage,
/// so a run cannot spend past the monthly cap.
pub async fn run_directive_evals(pool: &PgPool) -> Result<Vec<CaseResult>, ApiError> {
    let settings = Arc::new(load(pool).await?);
    let style = house_style(pool).await?;
    let mut results = Vec::new();
    for case in catalogue::eval_cases() {
        ai_usage::admit(pool, AiFeature::Continue).await?;
        let result = run_case(&case, &style, |messages| {
            let settings = Arc::clone(&settings);
            Box::pin(async move {
                let request = AiRequest {
                    messages,
                    max_tokens: MAX_TOKENS,
                };
                Ok(ai::complete(&settings, request).await?)
            })
        })
        .await?;
        let label = format!("{} · directive eval", case.directive);
        for usage in &result.usage {
            ai_usage::record(pool, CallKind::Feature(AiFeature::Continue), &label, usage).await;
        }
        results.push(result);
    }
    Ok(results)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::app::ports::AiUsage;
    use crate::infra::ai::Completed;

    fn recorded(answer: &'static str) -> impl FnMut(Vec<crate::app::ports::AiMessage>) -> Asked {
        move |_| {
            Box::pin(async move {
                Ok(Completed {
                    text: answer.to_owned(),
                    usage: AiUsage::default(),
                })
            })
        }
    }

    #[tokio::test]
    async fn every_case_passes_through_the_composer_with_its_recorded_answer_in_one_attempt() {
        for case in catalogue::eval_cases() {
            let result = run_case(&case, "", recorded(case.recorded)).await.unwrap();
            assert_eq!(
                (result.directive, result.problems, result.attempts),
                (case.directive, Vec::new(), 1)
            );
        }
    }

    #[tokio::test]
    async fn a_model_that_answers_with_the_wrong_block_fails_the_case() {
        let case = catalogue::eval_cases()
            .into_iter()
            .find(|case| case.directive == "timeline")
            .unwrap();
        let result = run_case(&case, "", recorded("Just prose.")).await.unwrap();
        assert_eq!(result.problems, ["the answer has no `:::timeline` block"]);
    }
}
