//! The sign-in throttle's state: one [`LoginAttempts`] per client, kept in memory.
//!
//! The policy is the domain's (`domain::login_policy`); this only remembers it per client.
//! In memory is right for a single-instance deploy: a restart forgets failures, which
//! errs toward the owner, never toward an attacker who could restart the server.

use std::collections::HashMap;
use std::sync::Mutex;
use std::time::Instant;

use crate::domain::{LoginAttempts, LoginGate};

/// Above this many tracked clients, records that no longer matter are dropped.
const PRUNE_ABOVE: usize = 1024;

#[derive(Default)]
pub struct LoginGuard {
    clients: Mutex<HashMap<String, LoginAttempts>>,
}

impl LoginGuard {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn gate(&self, client: &str) -> LoginGate {
        let now = Instant::now();
        self.with_clients(|clients| {
            clients
                .get(client)
                .map_or_else(|| LoginAttempts::default().gate(now), |a| a.gate(now))
        })
    }

    pub fn fail(&self, client: &str) -> LoginGate {
        let now = Instant::now();
        self.with_clients(|clients| {
            if clients.len() > PRUNE_ABOVE {
                clients.retain(|_, attempts| !attempts.is_stale(now));
            }
            clients.entry(client.to_owned()).or_default().fail(now)
        })
    }

    pub fn succeed(&self, client: &str) {
        self.with_clients(|clients| clients.remove(client));
    }

    fn with_clients<T>(&self, f: impl FnOnce(&mut HashMap<String, LoginAttempts>) -> T) -> T {
        // A poisoned lock only means another request panicked mid-update; the map is
        // still a valid map, and refusing every sign-in afterwards would be worse.
        let mut clients = self
            .clients
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        f(&mut clients)
    }
}
