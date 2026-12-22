//! Agents the owner wrote as specs and turned on (docs/AGENT-PLAN.md §36, §60 P4).
//!
//! A saved spec is only a draft (`agent_specs`). Turning one on makes it an agent of the owner's assistant under its own name,
//! so a routine or a workflow may ask for it and the routing table lists it. It is compiled by the same rules as an agent a
//! contract declares: its packs must be installed, and the owner's ceiling refuses anything above it.
//!
//! Held in memory for the roster builds, which are not async, and kept in `site_settings` as a map from name to the turned-on
//! version.

use std::collections::BTreeMap;
use std::sync::RwLock;

use agent_spec::AgentSpec;
use sqlx::PgPool;

use crate::error::AppError;

/// Where the turned-on versions are kept in `site_settings`: a map from a spec's name to its version.
const KEY: &str = "agent_specs_on";

/// A spec that is turned on, and which stored version it is.
#[derive(Debug, Clone)]
pub struct TurnedOn {
    pub version: i32,
    pub spec: AgentSpec,
}

/// The specs the owner turned on.
#[derive(Default)]
pub struct SpecAgents {
    on: RwLock<BTreeMap<String, TurnedOn>>,
}

impl SpecAgents {
    /// Every turned-on spec, by name.
    pub fn all(&self) -> BTreeMap<String, TurnedOn> {
        self.on
            .read()
            .map(|on| on.clone())
            .unwrap_or_else(|poisoned| poisoned.into_inner().clone())
    }

    /// The turned-on spec called `name`.
    pub fn get(&self, name: &str) -> Option<TurnedOn> {
        self.all().remove(name)
    }

    fn replace(&self, all: BTreeMap<String, TurnedOn>) {
        match self.on.write() {
            Ok(mut on) => *on = all,
            Err(poisoned) => *poisoned.into_inner() = all,
        }
    }

    /// Puts a spec on without storing it, for tests of what a roster does with one.
    #[cfg(test)]
    pub(crate) fn put_in_memory(&self, version: i32, spec: AgentSpec) {
        let mut on = self.all();
        on.insert(spec.name.clone(), TurnedOn { version, spec });
        self.replace(on);
    }

    /// Reads the saved choices, at boot. A spec whose text is gone or no longer reads is left out and logged: the agent is
    /// simply not there, and the stored text is untouched.
    pub async fn restore(&self, pool: &PgPool) {
        let saved = saved_versions(pool).await;
        let mut on = BTreeMap::new();
        for (name, version) in saved {
            match super::super::agent_specs::get(pool, &name, version).await {
                Ok(Some(row)) => match AgentSpec::from_toml(&row.toml) {
                    Ok(spec) => {
                        on.insert(name, TurnedOn { version, spec });
                    }
                    Err(error) => {
                        tracing::warn!(%error, spec = %name, "a turned-on agent spec no longer reads and was left out");
                    }
                },
                _ => {
                    tracing::warn!(spec = %name, version, "a turned-on agent spec has no stored text and was left out")
                }
            }
        }
        self.replace(on);
    }

    /// Turns `spec` on as stored version `version`, replacing the version that was on under that name.
    pub async fn turn_on(
        &self,
        pool: &PgPool,
        version: i32,
        spec: AgentSpec,
    ) -> Result<(), AppError> {
        let mut on = self.all();
        on.insert(spec.name.clone(), TurnedOn { version, spec });
        save(pool, &on).await?;
        self.replace(on);
        Ok(())
    }

    /// Turns the spec called `name` off; false when it was not on.
    pub async fn turn_off(&self, pool: &PgPool, name: &str) -> Result<bool, AppError> {
        let mut on = self.all();
        let was_on = on.remove(name).is_some();
        if was_on {
            save(pool, &on).await?;
            self.replace(on);
        }
        Ok(was_on)
    }
}

async fn saved_versions(pool: &PgPool) -> BTreeMap<String, i32> {
    let saved: Option<serde_json::Value> =
        sqlx::query_scalar("select value from site_settings where key = $1")
            .bind(KEY)
            .fetch_optional(pool)
            .await
            .unwrap_or_else(|error| {
                tracing::warn!(%error, "the turned-on agent specs could not be read");
                None
            });
    saved
        .and_then(|value| serde_json::from_value(value).ok())
        .unwrap_or_default()
}

async fn save(pool: &PgPool, on: &BTreeMap<String, TurnedOn>) -> Result<(), AppError> {
    let versions: BTreeMap<&str, i32> = on
        .iter()
        .map(|(name, turned_on)| (name.as_str(), turned_on.version))
        .collect();
    sqlx::query(
        "insert into site_settings (key, value) values ($1, $2) \
         on conflict (key) do update set value = excluded.value, updated_at = now()",
    )
    .bind(KEY)
    .bind(serde_json::json!(versions))
    .execute(pool)
    .await?;
    Ok(())
}
