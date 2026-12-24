//! Reading the owner's extra contracts folder again while the app runs (docs/AGENT-PLAN.md §66, hot reload).
//!
//! Built-in contracts ship in the binary and never change. A reload re-reads the folder and, for each extra contract, decides
//! with the rules of `agent_domain::reload`: a changed contract must carry a higher version than the one running. A runs
//! already going keeps the roster it started with; only runs that start afterwards see the change.

use std::collections::{BTreeMap, BTreeSet};

use agent_domain::{Domain, DomainDiff, Loaded};
use serde::Serialize;
use sqlx::PgPool;

use super::{
    AgentDomains, Audience, Contracts, Live, Shared, Whose, build, clash, declared_tools,
    host_bindings, read_folder,
};
use crate::infra::agent::helpers::Rosters;
use agent_runtime::open_tools::ToolIndex;
use agent_runtime::shelf::SkillShelf;

/// What a reload did to one extra contract.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum PackStatus {
    /// New: it runs from now on.
    Added,
    /// A higher version replaced the one running.
    Changed,
    /// Read again and the same as the one running.
    Unchanged,
    /// Its folder is gone, so new runs no longer have it.
    Removed,
    /// Not taken. If an earlier version was running it keeps running.
    Refused,
}

/// One extra contract's part of a reload.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct PackOutcome {
    /// The contract's domain name, or its folder when it could not be read far enough to have one.
    pub pack: String,
    pub status: PackStatus,
    /// The version running before, if there was one.
    pub from_version: Option<u32>,
    /// The version read from the folder, if it could be read.
    pub to_version: Option<u32>,
    /// What differs from the running one, a line each.
    pub changes: Vec<String>,
    /// Why it was refused.
    pub why: Option<String>,
    /// Set when its connectors are not the ones running, so they are registered again.
    #[serde(skip)]
    connectors_changed: bool,
}

/// What a reload did.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ReloadReport {
    /// The folder that was read; none when no extra folder is set.
    pub folder: Option<String>,
    pub packs: Vec<PackOutcome>,
}

impl AgentDomains {
    /// Reads the extra contracts folder again and swaps in what is accepted. Nothing is changed when the whole cannot be built.
    /// Blocking: it reads files and prepares sandboxed modules, so call it from a blocking task. A connector that is
    /// registered again has forgotten the owner's approvals: call [`AgentDomains::restore_connector_approvals`] after.
    pub fn reload(&self, pool: &PgPool) -> Result<ReloadReport, String> {
        let _one_at_a_time = self
            .reloading
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        let Some(dir) = self.extra_dir.as_deref() else {
            return Ok(ReloadReport {
                folder: None,
                packs: Vec::new(),
            });
        };
        let before = self.live();
        let mut unreadable = Vec::new();
        let found = read_folder(dir, &mut unreadable);
        let mut contracts: Vec<Loaded> = before.contracts.own[..self.built_in].to_vec();
        let mut folders = BTreeMap::new();
        let mut refused = Vec::new();
        let mut packs = Vec::new();
        // Domains whose fate is decided; a running contract not among them lost its folder.
        let mut decided: BTreeSet<String> = BTreeSet::new();

        for (folder, loaded) in found {
            let domain = loaded.contract.domain.clone();
            let running = running_extra(&before, self.built_in, &domain);
            decided.insert(domain.clone());
            let mut outcome = PackOutcome {
                pack: domain.clone(),
                status: PackStatus::Refused,
                from_version: running.map(|live| live.contract.version),
                to_version: Some(loaded.contract.version),
                changes: Vec::new(),
                why: None,
                connectors_changed: false,
            };
            match self.judge(pool, &contracts, &loaded, running) {
                Ok((status, diff)) => {
                    outcome.status = status;
                    outcome.connectors_changed = match &diff {
                        Some(diff) => !diff.connectors.is_empty(),
                        None => status == PackStatus::Added,
                    };
                    outcome.changes = diff.as_ref().map(describe).unwrap_or_default();
                    folders.insert(domain, folder);
                    contracts.push(loaded);
                }
                Err(why) => {
                    outcome.why = Some(why.clone());
                    refused.push((folder.clone(), why));
                    if let Some(kept) = running {
                        folders.insert(domain, folder);
                        contracts.push(kept.clone());
                    }
                }
            }
            packs.push(outcome);
        }

        // A folder that no longer reads must not take a running contract with it: a half-saved edit is the usual cause.
        for (folder, why) in unreadable {
            let kept = before
                .folders
                .iter()
                .find(|(_, running_folder)| **running_folder == folder)
                .and_then(|(domain, _)| running_extra(&before, self.built_in, domain));
            let mut outcome = PackOutcome {
                pack: folder.clone(),
                status: PackStatus::Refused,
                from_version: kept.map(|running| running.contract.version),
                to_version: None,
                changes: Vec::new(),
                why: Some(why.clone()),
                connectors_changed: false,
            };
            if let Some(kept) = kept {
                outcome.pack = kept.contract.domain.clone();
                decided.insert(kept.contract.domain.clone());
                folders.insert(kept.contract.domain.clone(), folder.clone());
                contracts.push(kept.clone());
            }
            refused.push((folder, why));
            packs.push(outcome);
        }
        packs.extend(
            before.contracts.own[self.built_in..]
                .iter()
                .filter(|running| !decided.contains(&running.contract.domain))
                .map(|gone| PackOutcome {
                    pack: gone.contract.domain.clone(),
                    status: PackStatus::Removed,
                    from_version: Some(gone.contract.version),
                    to_version: None,
                    changes: Vec::new(),
                    why: None,
                    connectors_changed: true,
                }),
        );

        let own = Contracts::own(contracts);
        let contracts = Contracts::new(own.own.clone(), before.contracts.servers.clone());
        let built = |audience, contracts: &Contracts| {
            build(
                contracts,
                pool,
                self.guest_port.clone(),
                &self.shared,
                Whose::new(audience),
            )
            .map_err(|why| format!("nothing was changed: {why}"))
        };
        // The owner's roster is built per run; this only tries that it can be.
        built(Audience::Admin, &contracts)?;
        let guest = built(Audience::Guest, &own)?;
        let web = built(Audience::Researcher, &own)?;
        for (name, why) in &refused {
            tracing::error!(domain = %name, %why, "an agent contract was not accepted and is left out");
        }
        if let Some(helpers) = self.shared.helpers.get() {
            helpers.replace(Rosters {
                site: guest.clone(),
                web,
            });
        }
        for pack in packs.iter().filter(|pack| pack.connectors_changed) {
            match contracts
                .own
                .iter()
                .find(|loaded| loaded.contract.domain == pack.pack)
            {
                Some(loaded) => self
                    .shared
                    .outside
                    .mount(&pack.pack, &loaded.contract.connectors),
                None => self.shared.outside.unmount(&pack.pack),
            }
        }
        let next = Live {
            contracts,
            guest,
            refused,
            folders,
        };
        *self
            .live
            .write()
            .unwrap_or_else(|poisoned| poisoned.into_inner()) = std::sync::Arc::new(next);
        packs.sort_by(|a, b| a.pack.cmp(&b.pack));
        Ok(ReloadReport {
            folder: Some(dir.display().to_string()),
            packs,
        })
    }

    /// Whether `loaded` may join `contracts`, and what it would change against the running version of itself.
    fn judge(
        &self,
        pool: &PgPool,
        contracts: &[Loaded],
        loaded: &Loaded,
        running: Option<&Loaded>,
    ) -> Result<(PackStatus, Option<DomainDiff>), String> {
        if let Some(clash) = clash(contracts, loaded) {
            return Err(clash);
        }
        let mut with = contracts.to_vec();
        with.push(loaded.clone());
        let with = Contracts::own(with);
        // Every audience is tried: a contract that only fails for one would otherwise break that audience's runs.
        for audience in Audience::ALL {
            build(
                &with,
                pool,
                self.guest_port.clone(),
                &self.shared,
                Whose::new(audience),
            )?;
        }
        let Some(running) = running else {
            return Ok((PackStatus::Added, None));
        };
        let next = assembled(&with, loaded, pool, &self.guest_port, &self.shared)?;
        let live = assembled(&with, running, pool, &self.guest_port, &self.shared)?;
        let diff = next.diff(&live);
        if diff.is_empty() && next.version == live.version {
            return Ok((PackStatus::Unchanged, None));
        }
        next.check_replaces(&live)
            .map_err(|error| error.problems.join("; "))?;
        Ok((PackStatus::Changed, Some(diff)))
    }
}

/// The extra contract running under `domain`, if any.
fn running_extra<'a>(live: &'a Live, built_in: usize, domain: &str) -> Option<&'a Loaded> {
    live.contracts.own[built_in..]
        .iter()
        .find(|loaded| loaded.contract.domain == domain)
}

/// `loaded` assembled the way the host would, for comparing two versions of one contract.
fn assembled(
    contracts: &[Loaded],
    loaded: &Loaded,
    pool: &PgPool,
    port: &std::sync::Arc<super::RouterPort>,
    shared: &Shared,
) -> Result<Domain, String> {
    let mut host = host_bindings(
        pool,
        port.clone(),
        shared,
        false,
        &SkillShelf::default(),
        &ToolIndex::default(),
    )
    .map_err(|error| error.to_string())?;
    host.other_tools = declared_tools(contracts);
    loaded.assemble(&host).map_err(|error| error.to_string())
}

/// A diff as the lines the owner reads.
fn describe(diff: &DomainDiff) -> Vec<String> {
    let mut lines = Vec::new();
    for (kind, changes) in [
        ("tool", &diff.tools),
        ("agent", &diff.agents),
        ("skill", &diff.skills),
        ("prompt", &diff.prompts),
        ("connector", &diff.connectors),
    ] {
        for (verb, names) in [
            ("added", &changes.added),
            ("changed", &changes.changed),
            ("removed", &changes.removed),
        ] {
            lines.extend(names.iter().map(|name| format!("{kind} `{name}` {verb}")));
        }
    }
    if diff.settings_changed {
        lines.push("policy or run settings changed".to_owned());
    }
    lines
}
