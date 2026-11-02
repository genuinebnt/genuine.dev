//! The sign-in throttle's state: one [`LoginAttempts`] per client, kept in memory.
//!
//! The policy is the domain's (`domain::login_policy`); this only remembers it per client.
//! In memory is right for a single-instance deploy: a restart forgets failures, which
//! errs toward the owner, never toward an attacker who could restart the server.

use std::collections::HashMap;
use std::sync::Mutex;
use std::time::Instant;

use serde::Serialize;

use crate::domain::{LoginAttempts, LoginGate};
use crate::infra::analytics::visitor_hash;

/// Above this many tracked clients, records that no longer matter are dropped.
const PRUNE_ABOVE: usize = 1024;

/// A client whose sign-in form is locked, as the dashboard lists it.
#[derive(Debug, Serialize)]
pub struct LockedClient {
    /// Pass back to release the client; the address itself is never shown.
    pub id: String,
    pub retry_after_seconds: u64,
}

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

    pub fn locked(&self) -> Vec<LockedClient> {
        let now = Instant::now();
        self.with_clients(|clients| {
            clients
                .iter()
                .filter_map(|(client, attempts)| match attempts.gate(now) {
                    LoginGate::Locked { retry_after } => Some(LockedClient {
                        id: client_id(client),
                        retry_after_seconds: retry_after.as_secs() + 1,
                    }),
                    LoginGate::Open { .. } => None,
                })
                .collect()
        })
    }

    /// Opens a locked form again before its time, for the owner who locked themselves out.
    pub fn release(&self, id: &str) -> bool {
        self.with_clients(|clients| {
            let before = clients.len();
            clients.retain(|client, _| client_id(client) != id);
            clients.len() != before
        })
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

fn client_id(client: &str) -> String {
    format!("login-{}", visitor_hash(client, "login-guard"))
}
