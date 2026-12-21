//! Per-tool and per-model kill switches (docs/AGENT-PLAN.md §36): the owner turns off one tool or one model that is
//! misbehaving, without a deploy, and it holds for the owner's runs and for visitors'.
//!
//! A switched-off tool refuses its calls at once, even in a run that is already going (`agent_runtime::switches`). A
//! switched-off model is left out of every agent's route, so the next one behind it is used. Switches only take power away.

use std::collections::BTreeSet;
use std::sync::RwLock;

use agent_runtime::switches::ToolSwitches;
use sqlx::PgPool;

/// Where the switched-off tools are kept in `site_settings`: a list of tool names.
const TOOLS_KEY: &str = "agent_tools_off";
/// Where the switched-off models are kept: a list of route names.
const ROUTES_KEY: &str = "agent_routes_off";

/// What is switched off right now, held in memory and kept in `site_settings`.
#[derive(Default)]
pub struct KillSwitches {
    tools: RwLock<BTreeSet<String>>,
    routes: RwLock<BTreeSet<String>>,
}

fn read(set: &RwLock<BTreeSet<String>>) -> BTreeSet<String> {
    set.read()
        .map(|names| names.clone())
        .unwrap_or_else(|poisoned| poisoned.into_inner().clone())
}

fn replace(set: &RwLock<BTreeSet<String>>, names: BTreeSet<String>) {
    match set.write() {
        Ok(mut live) => *live = names,
        Err(poisoned) => *poisoned.into_inner() = names,
    }
}

impl KillSwitches {
    /// The tools that refuse their calls.
    pub fn tools_off(&self) -> BTreeSet<String> {
        read(&self.tools)
    }

    /// The models no agent is given.
    pub fn routes_off(&self) -> BTreeSet<String> {
        read(&self.routes)
    }

    /// Reads the saved switches, at boot. A value that cannot be read means nothing is switched off.
    pub async fn restore(&self, pool: &PgPool) {
        replace(&self.tools, load(pool, TOOLS_KEY).await);
        replace(&self.routes, load(pool, ROUTES_KEY).await);
    }

    /// Switches a tool off or on and keeps the choice. It takes hold at once, in runs that are going.
    pub async fn set_tool(&self, pool: &PgPool, tool: &str, off: bool) -> Result<(), sqlx::Error> {
        let names = with(self.tools_off(), tool, off);
        save(pool, TOOLS_KEY, &names).await?;
        replace(&self.tools, names);
        Ok(())
    }

    /// Switches a model off or on and keeps the choice. It applies from the next run.
    pub async fn set_route(
        &self,
        pool: &PgPool,
        route: &str,
        off: bool,
    ) -> Result<(), sqlx::Error> {
        let names = with(self.routes_off(), route, off);
        save(pool, ROUTES_KEY, &names).await?;
        replace(&self.routes, names);
        Ok(())
    }
}

impl ToolSwitches for KillSwitches {
    fn is_off(&self, tool: &str) -> bool {
        self.tools
            .read()
            .map(|names| names.contains(tool))
            .unwrap_or_else(|poisoned| poisoned.into_inner().contains(tool))
    }
}

fn with(mut names: BTreeSet<String>, name: &str, off: bool) -> BTreeSet<String> {
    if off {
        names.insert(name.to_owned());
    } else {
        names.remove(name);
    }
    names
}

async fn load(pool: &PgPool, key: &str) -> BTreeSet<String> {
    let saved: Option<serde_json::Value> =
        sqlx::query_scalar("select value from site_settings where key = $1")
            .bind(key)
            .fetch_optional(pool)
            .await
            .unwrap_or_else(|error| {
                tracing::warn!(%error, key, "the saved kill switches could not be read");
                None
            });
    saved
        .and_then(|value| serde_json::from_value(value).ok())
        .unwrap_or_default()
}

async fn save(pool: &PgPool, key: &str, names: &BTreeSet<String>) -> Result<(), sqlx::Error> {
    sqlx::query(
        "insert into site_settings (key, value) values ($1, $2) \
         on conflict (key) do update set value = excluded.value, updated_at = now()",
    )
    .bind(key)
    .bind(serde_json::json!(names))
    .execute(pool)
    .await?;
    Ok(())
}
