//! Which model each of the owner's agents uses, and what it falls back on, when the owner chose them (docs/AGENT-PLAN.md §10, §69).
//!
//! An agent's contract names its own route. The owner may pick another for it in Settings > AI: the pick becomes the first
//! choice and the contract's own route stays behind it, so an agent that was working keeps working if the picked model is
//! down. The owner may also name the model to try first when that one fails. Visitors' agents are never changed by this.

use std::collections::{BTreeMap, BTreeSet};

use sqlx::PgPool;

use crate::domain::{AiSettings, ExtraModel, ModelTier};

/// Where the model choices are kept in `site_settings`: a map from agent name to route name.
pub const KEY: &str = "ai_agent_routes";

/// Where the fallback choices are kept, in the same shape. A separate key so a build that predates fallbacks still reads
/// `KEY` unchanged.
pub const FALLBACK_KEY: &str = "ai_agent_fallbacks";

/// Where the agents that move up a size when their tools keep failing are kept: a list of agent names.
pub const ESCALATE_KEY: &str = "ai_agent_escalation";

/// What the owner chose: per agent name, a route to run with and a route to try first if that one fails, and the agents that
/// may ask a bigger model for a step when their tools have failed twice in a row.
#[derive(Debug, Default, Clone, PartialEq, Eq)]
pub struct Choices {
    pub models: BTreeMap<String, String>,
    pub fallbacks: BTreeMap<String, String>,
    pub escalate: BTreeSet<String>,
}

/// The saved choices; empty when nothing was chosen or a stored value cannot be read.
pub async fn load(pool: &PgPool) -> Choices {
    Choices {
        models: load_map(pool, KEY).await,
        fallbacks: load_map(pool, FALLBACK_KEY).await,
        escalate: load_escalate(pool).await,
    }
}

async fn load_escalate(pool: &PgPool) -> BTreeSet<String> {
    let saved: Option<serde_json::Value> =
        sqlx::query_scalar("select value from site_settings where key = $1")
            .bind(ESCALATE_KEY)
            .fetch_optional(pool)
            .await
            .unwrap_or_else(|error| {
                tracing::warn!(%error, "the saved escalation choices could not be read");
                None
            });
    saved
        .and_then(|value| serde_json::from_value(value).ok())
        .unwrap_or_default()
}

async fn load_map(pool: &PgPool, key: &str) -> BTreeMap<String, String> {
    let saved: Option<serde_json::Value> =
        sqlx::query_scalar("select value from site_settings where key = $1")
            .bind(key)
            .fetch_optional(pool)
            .await
            .unwrap_or_else(|error| {
                tracing::warn!(%error, key, "the saved agent routes could not be read");
                None
            });
    saved
        .and_then(|value| serde_json::from_value(value).ok())
        .unwrap_or_default()
}

/// Keeps the choices.
pub async fn save(pool: &PgPool, choices: &Choices) -> Result<(), sqlx::Error> {
    save_map(pool, KEY, &choices.models).await?;
    save_map(pool, FALLBACK_KEY, &choices.fallbacks).await?;
    sqlx::query(
        "insert into site_settings (key, value) values ($1, $2) \
         on conflict (key) do update set value = excluded.value, updated_at = now()",
    )
    .bind(ESCALATE_KEY)
    .bind(serde_json::json!(choices.escalate))
    .execute(pool)
    .await?;
    Ok(())
}

async fn save_map(
    pool: &PgPool,
    key: &str,
    map: &BTreeMap<String, String>,
) -> Result<(), sqlx::Error> {
    sqlx::query(
        "insert into site_settings (key, value) values ($1, $2) \
         on conflict (key) do update set value = excluded.value, updated_at = now()",
    )
    .bind(key)
    .bind(serde_json::json!(map))
    .execute(pool)
    .await?;
    Ok(())
}

/// The route an agent runs with: the first choice and then what to fall back on, in order.
///
/// A chosen model that this host still offers goes first. The chosen fallback, if offered, comes next, then the agent's own
/// route (primary, then its fallbacks). A choice for a route that no longer exists (its model was removed) is ignored, and
/// no route appears twice.
pub fn effective(
    agent: &str,
    own_primary: &str,
    own_fallback: &[String],
    choices: &Choices,
    offered: &[&str],
) -> (String, Vec<String>) {
    let pick = |map: &BTreeMap<String, String>| {
        map.get(agent)
            .filter(|route| offered.contains(&route.as_str()))
            .cloned()
    };
    let primary = pick(&choices.models).unwrap_or_else(|| own_primary.to_owned());
    let mut fallback: Vec<String> = Vec::new();
    let candidates = pick(&choices.fallbacks)
        .into_iter()
        .chain(std::iter::once(own_primary.to_owned()))
        .chain(own_fallback.iter().cloned());
    for route in candidates {
        if route != primary && !fallback.contains(&route) {
            fallback.push(route);
        }
    }
    (primary, fallback)
}

/// The model `agent` runs on as the owner has it set up: the extra model they chose for it, else the main one.
pub fn model_of(
    agent: &str,
    choices: &Choices,
    main: &AiSettings,
    extras: &[ExtraModel],
) -> AiSettings {
    match choices.models.get(agent).map(String::as_str) {
        Some("fast") => main.clone().fast_route(),
        Some(route) => extras
            .iter()
            .find(|extra| extra.route == route)
            .map_or_else(|| main.clone(), crate::infra::ai::extra_as_settings),
        None => main.clone(),
    }
}

/// The route one size up from `route`: `fast` then `balanced` then `deep`, an extra model counting as its own size. None when
/// `route` is the biggest or is not one this host knows.
pub fn one_size_up(route: &str, extra_sizes: &BTreeMap<String, ModelTier>) -> Option<&'static str> {
    let size = match route {
        "fast" => ModelTier::Fast,
        "balanced" => ModelTier::Balanced,
        "deep" => ModelTier::Deep,
        other => *extra_sizes.get(other)?,
    };
    match size {
        ModelTier::Fast => Some(ModelTier::Balanced.route()),
        ModelTier::Balanced => Some(ModelTier::Deep.route()),
        ModelTier::Deep => None,
    }
}

/// `primary` and `fallback` without the models the owner switched off: the first one left runs, the rest follow. Nothing
/// left means every model this agent may use is off, and the run cannot start.
pub fn without_switched_off(
    primary: String,
    fallback: Vec<String>,
    off: &std::collections::BTreeSet<String>,
) -> Option<(String, Vec<String>)> {
    let mut left = std::iter::once(primary)
        .chain(fallback)
        .filter(|route| !off.contains(route));
    let first = left.next()?;
    Some((first, left.collect()))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn chose(model: Option<&str>, fallback: Option<&str>) -> Choices {
        let one = |route: Option<&str>| {
            route
                .map(|route| BTreeMap::from([("assistant".to_owned(), route.to_owned())]))
                .unwrap_or_default()
        };
        Choices {
            models: one(model),
            fallbacks: one(fallback),
            ..Choices::default()
        }
    }

    #[test]
    fn a_chosen_route_goes_first_and_the_agents_own_stays_behind_it() {
        let (primary, fallback) = effective(
            "assistant",
            "balanced",
            &["fast".to_owned()],
            &chose(Some("opus"), None),
            &["balanced", "fast", "deep", "opus"],
        );
        assert_eq!(primary, "opus");
        assert_eq!(fallback, ["balanced", "fast"]);
    }

    #[test]
    fn a_chosen_fallback_is_tried_before_the_agents_own_routes() {
        let (primary, fallback) = effective(
            "assistant",
            "balanced",
            &["fast".to_owned()],
            &chose(Some("opus"), Some("deep")),
            &["balanced", "fast", "deep", "opus"],
        );
        assert_eq!(primary, "opus");
        assert_eq!(fallback, ["deep", "balanced", "fast"]);
    }

    #[test]
    fn a_fallback_alone_keeps_the_agents_own_primary_and_never_repeats_a_route() {
        let (primary, fallback) = effective(
            "assistant",
            "balanced",
            &["fast".to_owned(), "deep".to_owned()],
            &chose(None, Some("deep")),
            &["balanced", "fast", "deep"],
        );
        assert_eq!(primary, "balanced");
        assert_eq!(fallback, ["deep", "fast"]);
    }

    #[test]
    fn a_route_that_is_gone_or_no_choice_leaves_the_agent_as_its_contract_says() {
        let own = ["fast".to_owned()];
        let gone = effective(
            "assistant",
            "balanced",
            &own,
            &chose(Some("opus"), Some("ghost")),
            &["balanced", "fast", "deep"],
        );
        assert_eq!(gone, ("balanced".to_owned(), own.to_vec()));
        let none = effective(
            "other",
            "balanced",
            &own,
            &chose(Some("deep"), Some("deep")),
            &["deep"],
        );
        assert_eq!(none, ("balanced".to_owned(), own.to_vec()));
    }

    #[test]
    fn choosing_the_agents_own_route_again_changes_nothing() {
        let (primary, fallback) = effective(
            "assistant",
            "balanced",
            &[],
            &chose(Some("balanced"), None),
            &["balanced"],
        );
        assert_eq!((primary.as_str(), fallback.len()), ("balanced", 0));
    }

    #[test]
    fn a_switched_off_model_is_skipped_and_the_next_one_behind_it_runs() {
        let off = std::collections::BTreeSet::from(["opus".to_owned()]);
        let kept = without_switched_off(
            "opus".to_owned(),
            vec!["balanced".to_owned(), "fast".to_owned()],
            &off,
        );
        assert_eq!(kept, Some(("balanced".to_owned(), vec!["fast".to_owned()])));
        let untouched = without_switched_off("balanced".to_owned(), vec!["opus".to_owned()], &off);
        assert_eq!(untouched, Some(("balanced".to_owned(), Vec::new())));
    }

    #[test]
    fn with_every_model_of_an_agent_switched_off_there_is_no_route() {
        let off = std::collections::BTreeSet::from(["fast".to_owned(), "balanced".to_owned()]);
        assert_eq!(
            without_switched_off("fast".to_owned(), vec!["balanced".to_owned()], &off),
            None
        );
    }

    #[test]
    fn one_size_up_climbs_fast_to_balanced_to_deep_and_stops_at_the_top() {
        let extras = BTreeMap::from([("haiku".to_owned(), ModelTier::Fast)]);
        assert_eq!(one_size_up("fast", &extras), Some("balanced"));
        assert_eq!(one_size_up("balanced", &extras), Some("deep"));
        assert_eq!(one_size_up("deep", &extras), None);
        assert_eq!(one_size_up("haiku", &extras), Some("balanced"));
        assert_eq!(one_size_up("gone", &extras), None);
    }
}
