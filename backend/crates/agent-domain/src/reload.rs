//! Replacing a live domain with a new version of its contract, without a restart and without disturbing runs in flight.
//!
//! A [`Domain`] is immutable. A host keeps one in a [`DomainHandle`]; a reload builds the next one beside it, checks it may
//! replace the live one, and swaps it in with one atomic store. A run that started before keeps the `Arc<Domain>` it
//! began with (and its compiled spec, which records its own hash), so only runs that start afterwards see the change.

use std::collections::BTreeMap;
use std::sync::Arc;

use agent_core::hash::fnv1a;
use arc_swap::ArcSwap;
use serde::Serialize;

use crate::{Domain, DomainError};

/// What each part of a domain was when it was built, as a hash of everything that decides how it behaves (for a tool: its
/// declaration and the audiences that really got it). Two builds of one part with the same hash behave the same.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub(crate) struct Fingerprints {
    pub(crate) tools: BTreeMap<String, u64>,
    pub(crate) agents: BTreeMap<String, u64>,
    pub(crate) skills: BTreeMap<String, u64>,
    pub(crate) prompts: BTreeMap<String, u64>,
    pub(crate) connectors: BTreeMap<String, u64>,
    /// Policy, memory, run settings and `needs`: the parts that are not a list of named things.
    pub(crate) settings: u64,
}

/// A stable number for `value`: FNV-1a over its compact JSON. Derived serialisers write fields in declaration order and
/// `serde_json` keeps map keys sorted, so equal values always give the same number.
pub(crate) fn fingerprint(value: &impl Serialize) -> u64 {
    fnv1a(&serde_json::to_vec(value).unwrap_or_default())
}

/// What happened to the named parts of one kind.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Changes {
    /// Names only the new domain has.
    pub added: Vec<String>,
    /// Names only the live domain has: a run that starts now cannot use them.
    pub removed: Vec<String>,
    /// Names both have whose behaviour differs (including who may have them).
    pub changed: Vec<String>,
}

impl Changes {
    fn between(live: &BTreeMap<String, u64>, next: &BTreeMap<String, u64>) -> Self {
        let mut changes = Self::default();
        for (name, hash) in next {
            match live.get(name) {
                None => changes.added.push(name.clone()),
                Some(before) if before != hash => changes.changed.push(name.clone()),
                Some(_) => {}
            }
        }
        changes.removed.extend(
            live.keys()
                .filter(|name| !next.contains_key(*name))
                .cloned(),
        );
        changes
    }

    /// Whether nothing changed.
    pub fn is_empty(&self) -> bool {
        self.added.is_empty() && self.removed.is_empty() && self.changed.is_empty()
    }
}

/// What a reload changed, for the owner's screen and the audit log.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DomainDiff {
    /// The live domain's version.
    pub from_version: u32,
    /// The new domain's version.
    pub to_version: u32,
    /// Tools.
    pub tools: Changes,
    /// Agents.
    pub agents: Changes,
    /// Skills.
    pub skills: Changes,
    /// Prompt segments.
    pub prompts: Changes,
    /// Connectors.
    pub connectors: Changes,
    /// Whether the policy, memory scopes, run settings or `needs` differ.
    pub settings_changed: bool,
}

impl DomainDiff {
    /// Whether the two domains behave the same (their versions may still differ).
    pub fn is_empty(&self) -> bool {
        self.tools.is_empty()
            && self.agents.is_empty()
            && self.skills.is_empty()
            && self.prompts.is_empty()
            && self.connectors.is_empty()
            && !self.settings_changed
    }
}

impl Domain {
    /// What replacing `live` with this domain would change. Names are compared within the same kind of part.
    pub fn diff(&self, live: &Domain) -> DomainDiff {
        DomainDiff {
            from_version: live.version,
            to_version: self.version,
            tools: Changes::between(&live.fingerprints.tools, &self.fingerprints.tools),
            agents: Changes::between(&live.fingerprints.agents, &self.fingerprints.agents),
            skills: Changes::between(&live.fingerprints.skills, &self.fingerprints.skills),
            prompts: Changes::between(&live.fingerprints.prompts, &self.fingerprints.prompts),
            connectors: Changes::between(
                &live.fingerprints.connectors,
                &self.fingerprints.connectors,
            ),
            settings_changed: live.fingerprints.settings != self.fingerprints.settings,
        }
    }

    /// Whether this domain may replace `live`: the same domain, at a higher version, so a stale file or a rollback by
    /// accident never replaces a newer contract.
    pub fn check_replaces(&self, live: &Domain) -> Result<(), DomainError> {
        let problem = if self.name != live.name {
            format!(
                "this is the `{}` contract, but the live domain is `{}`",
                self.name, live.name
            )
        } else if self.version <= live.version {
            format!(
                "version {} does not go above the live version {}; bump `version` when the contract changes",
                self.version, live.version
            )
        } else {
            return Ok(());
        };
        Err(DomainError {
            domain: self.name.clone(),
            problems: vec![problem],
        })
    }
}

/// The live domain, replaceable while it is being read. Reading is a lock-free load, so a request never waits for a reload.
pub struct DomainHandle {
    current: ArcSwap<Domain>,
}

impl DomainHandle {
    /// Starts with `domain` live.
    pub fn new(domain: Domain) -> Self {
        Self {
            current: ArcSwap::from_pointee(domain),
        }
    }

    /// The live domain. A run keeps what it gets for its whole life.
    pub fn current(&self) -> Arc<Domain> {
        self.current.load_full()
    }

    /// Replaces the live domain with `next` if it may replace it, and says what changed. Two reloads at once cannot both
    /// win: the check is repeated against whatever became live in between.
    pub fn reload(&self, next: Domain) -> Result<DomainDiff, DomainError> {
        let next = Arc::new(next);
        loop {
            let live = self.current.load_full();
            next.check_replaces(&live)?;
            let diff = next.diff(&live);
            let previous = self.current.compare_and_swap(&live, next.clone());
            if Arc::ptr_eq(&previous, &live) {
                return Ok(diff);
            }
        }
    }
}
