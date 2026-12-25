//! Which model writes one request of the editor. While the owner has picked Auto the light one starts on a small job, and the
//! model of their own work takes over when that comes to nothing (ADR 2026-12-25-light-model-for-small-work).

use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::time::Duration;

use serde::Serialize;
use sqlx::PgPool;
use tokio::time::Instant;

use super::answer_with;
use crate::api::ApiError;
use crate::app::ports::{AiFile, AiMessage};
use crate::domain::{AiSettings, OwnWork, SmallJob};
use crate::infra::ai_usage::Call;
use crate::infra::{ai, ai_job_votes};

/// The answers the light model gives before the other one is asked to put the last of them right.
const LIGHT_TRIES: usize = 2;
/// How long the light model has in one request, over all its answers: what is left is enough for the other one to start afresh.
const LIGHT_BUDGET: Duration = Duration::from_secs(30);

/// Which model an answer is by, told while the owner has the site choose.
#[derive(Debug, PartialEq, Eq, Serialize)]
pub struct By {
    model: String,
    /// The kind of job it was, when the light model did all of it: what the owner makes of the answer counts for or against it.
    job: Option<SmallJob>,
    /// The light model, when it began and the other one took over.
    started: Option<String>,
}

/// The models of one request, and how far the light one got.
pub(super) struct Hands {
    own: AiSettings,
    light: Option<(AiSettings, SmallJob)>,
    tries: AtomicUsize,
    /// When the light model's time is up.
    until: Instant,
    took_over: AtomicBool,
}

impl Hands {
    /// The models for a request that is `job`, or none of the small ones. Pictures go to a model that reads them.
    pub(super) async fn for_job(
        pool: &PgPool,
        own: AiSettings,
        job: Option<SmallJob>,
        has_pictures: bool,
    ) -> Self {
        let light = match own.light_model().zip(job) {
            Some((light, job))
                if (!has_pictures || ai::senses::of(&light).await.reads.images)
                    && !ai_job_votes::lost(pool, &own).await.contains(&job) =>
            {
                Some((light, job))
            }
            _ => None,
        };
        Self::of(own, light)
    }

    fn of(own: AiSettings, light: Option<(AiSettings, SmallJob)>) -> Self {
        Self {
            own,
            light,
            tries: AtomicUsize::new(0),
            until: Instant::now() + LIGHT_BUDGET,
            took_over: AtomicBool::new(false),
        }
    }

    /// The light model, while the next answer is its to give.
    fn light_one(&self) -> Option<&AiSettings> {
        let (light, _) = self.light.as_ref()?;
        let is_its_turn = self.tries.load(Ordering::Relaxed) < LIGHT_TRIES
            && !self.took_over.load(Ordering::Relaxed);
        is_its_turn.then_some(light)
    }

    /// One answer. A light model that fails, or takes too long, is not asked again in this request.
    pub(super) async fn answer(
        &self,
        messages: Vec<AiMessage>,
        files: &[AiFile],
        call: &Call,
    ) -> Result<String, ApiError> {
        if let Some(light) = self.light_one() {
            self.tries.fetch_add(1, Ordering::Relaxed);
            let asked = answer_with(light, messages.clone(), files, call);
            match tokio::time::timeout_at(self.until, asked).await {
                Ok(Ok(answer)) => return Ok(answer),
                Ok(Err(error)) => {
                    tracing::info!(
                        ?error,
                        "the light model did not answer; the other one goes on"
                    );
                }
                Err(_) => tracing::info!("the light model took too long; the other one goes on"),
            }
        }
        if self.light.is_some() {
            self.took_over.store(true, Ordering::Relaxed);
        }
        answer_with(&self.own, messages, files, call).await
    }

    /// Whose the last answer was; nothing to tell while one model does it all.
    pub(super) fn by(&self) -> Option<By> {
        if self.own.sharing.own_work != OwnWork::Auto {
            return None;
        }
        let took_over = self.took_over.load(Ordering::Relaxed);
        Some(match &self.light {
            Some((light, job)) if !took_over => By {
                model: light.model.clone(),
                job: Some(*job),
                started: None,
            },
            light => By {
                model: self.own.model.clone(),
                job: None,
                started: light.as_ref().map(|(light, _)| light.model.clone()),
            },
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::AiProviderKind;

    fn hands(own_work: OwnWork, job: Option<SmallJob>) -> Hands {
        let mut own = AiSettings::of(AiProviderKind::OpenAi, "strong");
        own.sharing.own_work = own_work;
        let light = AiSettings::of(AiProviderKind::OpenAi, "light");
        Hands::of(own, job.map(|job| (light, job)))
    }

    #[test]
    fn the_light_model_gives_two_answers_and_then_the_other_one_puts_it_right() {
        let hands = hands(OwnWork::Auto, Some(SmallJob::Chart));
        assert!(hands.light_one().is_some());
        hands.tries.store(LIGHT_TRIES, Ordering::Relaxed);
        assert!(hands.light_one().is_none());
    }

    #[test]
    fn an_answer_says_whose_it_is_and_counts_only_when_it_is_all_the_light_models() {
        let small = hands(OwnWork::Auto, Some(SmallJob::Chart));
        let by = small.by().expect("told");
        assert_eq!(
            (by.model.as_str(), by.job),
            ("light", Some(SmallJob::Chart))
        );

        small.took_over.store(true, Ordering::Relaxed);
        let by = small.by().expect("told");
        assert_eq!((by.model.as_str(), by.job), ("strong", None));
        assert_eq!(by.started.as_deref(), Some("light"));

        let large = hands(OwnWork::Auto, None).by().expect("told");
        assert_eq!((large.model.as_str(), large.started), ("strong", None));
        assert!(hands(OwnWork::Main, None).by().is_none());
    }
}
