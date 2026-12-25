//! The directive eval suite run through the composer (docs/AGENT-PLAN.md §34.0.1): each case from the registry is asked
//! the way the editor asks, repair rounds included, and the answer is judged by the registry's checks. The tests replay
//! recorded answers; `run_directive_evals` asks the configured model and spends from the same budget as the composer.

use std::future::Future;

use render::catalogue::{self, DirectiveCase};
use sqlx::PgPool;

use super::compose::{compose_rounds, opening_for};
use super::{answer_with, load};
use crate::api::ApiError;
use crate::app::ports::AiMessage;
use crate::domain::AiFeature;
use crate::infra::agent::style_sheet;
use crate::infra::ai_usage::{self, Call};

/// How one case went.
#[derive(Debug)]
pub struct CaseResult {
    pub directive: &'static str,
    /// Empty when the answer passed.
    pub problems: Vec<String>,
    pub attempts: usize,
}

async fn run_case<Answer>(
    case: &DirectiveCase,
    style: &str,
    ask: impl FnMut(Vec<AiMessage>) -> Answer,
) -> Result<CaseResult, ApiError>
where
    Answer: Future<Output = Result<String, ApiError>>,
{
    let outcome = compose_rounds("", opening_for(&case.instruction, style), ask).await?;
    Ok(CaseResult {
        directive: case.directive,
        problems: catalogue::judge(case.directive, &outcome.judged.markdown),
        attempts: outcome.attempts,
    })
}

/// Every case against the model set up in Settings → AI, one at a time. Each asks the budget first and records its usage,
/// so a run cannot spend past the monthly cap.
pub async fn run_directive_evals(pool: &PgPool) -> Result<Vec<CaseResult>, ApiError> {
    let settings = load(pool).await?;
    let style = style_sheet::for_writing(pool).await?;
    let mut results = Vec::new();
    for case in catalogue::eval_cases() {
        ai_usage::admit(pool, AiFeature::Continue).await?;
        let label = format!("{} · directive eval", case.directive);
        let call = Call::owners(pool, AiFeature::Continue, &label);
        let result = run_case(&case, &style, |messages| {
            answer_with(&settings, messages, &[], &call)
        })
        .await?;
        results.push(result);
    }
    Ok(results)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::api::ai::scripted::scripted;
    use crate::app::writing::TRIES;

    #[tokio::test]
    async fn every_case_passes_through_the_composer_with_its_recorded_answer_in_one_attempt() {
        for case in catalogue::eval_cases() {
            let result = run_case(&case, "", scripted(vec![case.recorded]).1)
                .await
                .unwrap();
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
        let result = run_case(&case, "", scripted(vec!["Just prose."; TRIES]).1)
            .await
            .unwrap();
        assert_eq!(result.problems, ["the answer has no `:::timeline` block"]);
    }
}
