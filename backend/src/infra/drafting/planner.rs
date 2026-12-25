//! Turns a brief, or a change asked of a plan, into a plan that can be written.

use sqlx::PgPool;

use super::prompts::{self, Topic};
use super::worker::Writer;
use crate::app::writing::{self, Refused, rules};
use crate::domain::Slug;
use crate::domain::drafting::{Brief, Make, Plan};
use crate::error::AppError;

/// Asks for a plan until the answer is one.
pub async fn plan(
    writer: &dyn Writer,
    brief: &Brief,
    change: Option<(&Plan, &str)>,
    topics: &[Topic],
    style: &str,
) -> Result<Plan, AppError> {
    let plan = writing::rounds(
        prompts::plan(brief, change, topics, style),
        "Answer with the whole plan again.",
        |messages| writer.write(messages, &|_| {}),
        |answer| {
            writing::object_in::<Plan>(answer)
                .and_then(|plan| plan.judged(brief, rules::is_block))
                .map(Box::new)
                .map_err(Refused::whole)
        },
    )
    .await?
    .map_err(|why| {
        AppError::Ai(format!(
            "the model did not come back with a usable plan: {why}"
        ))
    })?;
    Ok(*plan)
}

pub async fn topics(pool: &PgPool) -> Result<Vec<Topic>, AppError> {
    Ok(
        sqlx::query_as("select key, label from topics order by label")
            .fetch_all(pool)
            .await?,
    )
}

/// The key of the site's topic the plan named, or none: a topic the model made up would colour nothing.
pub fn on_a_real_topic(mut plan: Plan, topics: &[Topic]) -> Plan {
    plan.topic = topics
        .iter()
        .find(|topic| {
            topic.label.eq_ignore_ascii_case(&plan.topic)
                || topic.key.eq_ignore_ascii_case(&plan.topic)
        })
        .map(|topic| topic.key.clone())
        .unwrap_or_default();
    plan
}

/// A series is found by its name, so a new one takes a name no other series has; otherwise its parts would join that one.
pub async fn name_of_its_own(pool: &PgPool, mut plan: Plan) -> Result<Plan, AppError> {
    if plan.make != Make::Series {
        return Ok(plan);
    }
    let asked = plan.title.clone();
    for number in 2.. {
        let Ok(slug) = Slug::from_title(&plan.title) else {
            break;
        };
        let taken: bool =
            sqlx::query_scalar("select exists (select 1 from series where slug = $1)")
                .bind(slug.as_str())
                .fetch_one(pool)
                .await?;
        if !taken {
            break;
        }
        plan.title = format!("{asked} {number}");
    }
    Ok(plan)
}
