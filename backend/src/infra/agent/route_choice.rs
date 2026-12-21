//! Which model each of the owner's agents uses, when the owner chose one (docs/AGENT-PLAN.md §69).
//!
//! An agent's contract names its own route. The owner may pick another for it in Settings > AI: the pick becomes the first
//! choice and the contract's own route stays behind it, so an agent that was working keeps working if the picked model is
//! down. Visitors' agents are never changed by this.

use std::collections::BTreeMap;

use sqlx::PgPool;

/// Where the choices are kept in `site_settings`: a map from agent name to route name.
pub const KEY: &str = "ai_agent_routes";

/// The saved choices; none when nothing was chosen or the stored value cannot be read.
pub async fn load(pool: &PgPool) -> BTreeMap<String, String> {
    let saved: Option<serde_json::Value> =
        sqlx::query_scalar("select value from site_settings where key = $1")
            .bind(KEY)
            .fetch_optional(pool)
            .await
            .unwrap_or_else(|error| {
                tracing::warn!(%error, "the saved agent routes could not be read");
                None
            });
    saved
        .and_then(|value| serde_json::from_value(value).ok())
        .unwrap_or_default()
}

/// Keeps the choices.
pub async fn save(pool: &PgPool, choices: &BTreeMap<String, String>) -> Result<(), sqlx::Error> {
    sqlx::query(
        "insert into site_settings (key, value) values ($1, $2) \
         on conflict (key) do update set value = excluded.value, updated_at = now()",
    )
    .bind(KEY)
    .bind(serde_json::json!(choices))
    .execute(pool)
    .await?;
    Ok(())
}

/// The route an agent runs with: the first choice and then what to fall back on.
///
/// With a choice that this host still offers, the chosen route goes first and the agent's own route, primary then fallbacks,
/// follows it. A choice for a route that no longer exists (its model was removed) is ignored.
pub fn effective(
    agent: &str,
    own_primary: &str,
    own_fallback: &[String],
    choices: &BTreeMap<String, String>,
    offered: &[&str],
) -> (String, Vec<String>) {
    let Some(chosen) = choices
        .get(agent)
        .filter(|route| offered.contains(&route.as_str()) && route.as_str() != own_primary)
    else {
        return (own_primary.to_owned(), own_fallback.to_vec());
    };
    let fallback = std::iter::once(own_primary.to_owned())
        .chain(
            own_fallback
                .iter()
                .filter(|route| *route != chosen)
                .cloned(),
        )
        .collect();
    (chosen.clone(), fallback)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn choices(agent: &str, route: &str) -> BTreeMap<String, String> {
        BTreeMap::from([(agent.to_owned(), route.to_owned())])
    }

    #[test]
    fn a_chosen_route_goes_first_and_the_agents_own_stays_behind_it() {
        let (primary, fallback) = effective(
            "assistant",
            "balanced",
            &["fast".to_owned()],
            &choices("assistant", "opus"),
            &["balanced", "fast", "deep", "opus"],
        );
        assert_eq!(primary, "opus");
        assert_eq!(fallback, ["balanced", "fast"]);
    }

    #[test]
    fn a_route_that_is_gone_or_no_choice_leaves_the_agent_as_its_contract_says() {
        let own = ["fast".to_owned()];
        let gone = effective(
            "assistant",
            "balanced",
            &own,
            &choices("assistant", "opus"),
            &["balanced", "fast", "deep"],
        );
        assert_eq!(gone, ("balanced".to_owned(), own.to_vec()));
        let none = effective(
            "other",
            "balanced",
            &own,
            &choices("assistant", "deep"),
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
            &choices("assistant", "balanced"),
            &["balanced"],
        );
        assert_eq!((primary.as_str(), fallback.len()), ("balanced", 0));
    }
}
