//! Turns a brief, or a change asked of a plan, into a plan that can be written.

use sqlx::PgPool;

use super::prompts::{self, Topic};
use super::worker::Writer;
use crate::app::ports::{AiMessage, Role};
use crate::domain::Slug;
use crate::domain::drafting::{Brief, Make, Plan};
use crate::error::AppError;

/// Asks for a plan, and once more with the reasons when the answer is not one.
pub async fn plan(
    writer: &dyn Writer,
    brief: &Brief,
    change: Option<(&Plan, &str)>,
    topics: &[Topic],
) -> Result<Plan, AppError> {
    let mut request = prompts::plan(brief, change, topics);
    let mut reason = String::new();
    for _ in 0..2 {
        let answer = writer.write(request.clone(), &|_| {}).await?;
        match read(&answer).and_then(|plan| plan.judged(brief, prompts::is_block)) {
            Ok(plan) => return Ok(plan),
            Err(why) => reason = why,
        }
        request.messages.push(AiMessage {
            role: Role::Assistant,
            content: answer,
        });
        request.messages.push(AiMessage {
            role: Role::User,
            content: format!(
                "That plan cannot be used: {reason} Answer with the whole plan again."
            ),
        });
    }
    Err(AppError::Ai(format!(
        "the model did not come back with a usable plan: {reason}"
    )))
}

/// The JSON object in an answer, whatever the model put around it.
fn read(answer: &str) -> Result<Plan, String> {
    let object = answer
        .find('{')
        .zip(answer.rfind('}'))
        .and_then(|(start, end)| answer.get(start..=end))
        .ok_or_else(|| "there is no JSON object in the answer.".to_owned())?;
    serde_json::from_str(object).map_err(|error| format!("the JSON does not fit: {error}."))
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_plan_is_found_inside_whatever_the_model_wrote_around_it() {
        let answer =
            "Here it is:\n```json\n{\"title\":\"T\",\"make\":\"article\",\"parts\":[]}\n```";
        assert_eq!(read(answer).expect("read").title, "T");
        assert!(read("no plan").is_err());
    }
}
