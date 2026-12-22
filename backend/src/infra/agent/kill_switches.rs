//! Per-tool and per-model kill switches (docs/AGENT-PLAN.md §36): the owner turns off one tool or one model that is
//! misbehaving, without a deploy, and it holds for the owner's runs and for visitors'.
//!
//! A switched-off tool refuses its calls at once, even in a run that is already going (`agent_runtime::switches`). A
//! switched-off model is left out of every agent's route, so the next one behind it is used. Switches only take power away.
//!
//! A tool or model may also be on for only a share of runs (a gradual rollout, or a canary for a change): the share is
//! decided once per run from the run's identity, so the same run always gets the same answer.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::RwLock;

use agent_core::RunId;
use agent_runtime::switches::{ToolSwitches, in_rollout};
use sqlx::PgPool;

/// Where the switched-off tools are kept in `site_settings`: a list of tool names.
const TOOLS_KEY: &str = "agent_tools_off";
/// Where the switched-off models are kept: a list of route names.
const ROUTES_KEY: &str = "agent_routes_off";
/// Where the shares of runs a tool or model is on for are kept: `{ "tools": { name: percent }, "routes": { name: percent } }`.
/// Only a share below 100 is stored; a thing that is on for everyone has no entry, and one that is off is in the lists above.
const SHARES_KEY: &str = "agent_rollout";

/// How many runs in a hundred a tool or model is on for, by name.
#[derive(Default, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub struct Shares {
    pub tools: BTreeMap<String, u8>,
    pub routes: BTreeMap<String, u8>,
}

/// What is switched off right now, held in memory and kept in `site_settings`.
#[derive(Default)]
pub struct KillSwitches {
    tools: RwLock<BTreeSet<String>>,
    routes: RwLock<BTreeSet<String>>,
    shares: RwLock<Shares>,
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

    /// The share of runs each tool is on for, where it is not all of them.
    pub fn shares(&self) -> Shares {
        self.shares
            .read()
            .map(|shares| shares.clone())
            .unwrap_or_else(|poisoned| poisoned.into_inner().clone())
    }

    /// The models left out of the run identified by `key`: the ones switched off, and the ones whose rollout has not reached it.
    pub fn routes_off_for(&self, key: u128) -> BTreeSet<String> {
        let mut off = self.routes_off();
        off.extend(
            self.shares()
                .routes
                .into_iter()
                .filter(|(route, percent)| !in_rollout(key, route, *percent))
                .map(|(route, _)| route),
        );
        off
    }

    /// Reads the saved switches, at boot. A value that cannot be read means nothing is switched off.
    pub async fn restore(&self, pool: &PgPool) {
        replace(&self.tools, load(pool, TOOLS_KEY).await);
        replace(&self.routes, load(pool, ROUTES_KEY).await);
        let shares = sqlx::query_scalar::<_, serde_json::Value>(
            "select value from site_settings where key = $1",
        )
        .bind(SHARES_KEY)
        .fetch_optional(pool)
        .await
        .unwrap_or_else(|error| {
            tracing::warn!(%error, "the saved rollout shares could not be read");
            None
        })
        .and_then(|value| serde_json::from_value(value).ok())
        .unwrap_or_default();
        self.keep_shares(shares);
    }

    fn keep_shares(&self, shares: Shares) {
        match self.shares.write() {
            Ok(mut live) => *live = shares,
            Err(poisoned) => *poisoned.into_inner() = shares,
        }
    }

    /// Puts a tool or a model on for `percent` of runs and keeps the choice. 100 is all of them. It applies from the next run
    /// for a model, and from the next call for a tool.
    pub async fn set_share(
        &self,
        pool: &PgPool,
        kind: Kind,
        name: &str,
        percent: u8,
    ) -> Result<(), sqlx::Error> {
        let mut shares = self.shares();
        let map = match kind {
            Kind::Tool => &mut shares.tools,
            Kind::Route => &mut shares.routes,
        };
        if percent >= 100 {
            map.remove(name);
        } else {
            map.insert(name.to_owned(), percent);
        }
        sqlx::query(
            "insert into site_settings (key, value) values ($1, $2) \
             on conflict (key) do update set value = excluded.value, updated_at = now()",
        )
        .bind(SHARES_KEY)
        .bind(serde_json::json!(shares))
        .execute(pool)
        .await?;
        self.keep_shares(shares);
        Ok(())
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

/// What a switch or a share is about.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    Tool,
    Route,
}

impl ToolSwitches for KillSwitches {
    fn is_off(&self, tool: &str) -> bool {
        self.tools
            .read()
            .map(|names| names.contains(tool))
            .unwrap_or_else(|poisoned| poisoned.into_inner().contains(tool))
    }

    fn is_off_for(&self, run: RunId, tool: &str) -> bool {
        self.is_off(tool)
            || self
                .shares()
                .tools
                .get(tool)
                .is_some_and(|percent| !in_rollout(run.0.as_u128(), tool, *percent))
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
