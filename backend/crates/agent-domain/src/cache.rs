//! Reusing the result of a read: a tool's contract may say its answers can be kept for a while, and each audience gets a
//! cache of its own.
//!
//! The cache lives inside the tool instance built for one audience (see `Domain::tools_for`), so a result an owner's run
//! caused is never served to a guest's: there is no key to get wrong, because there is no shared table to look in. A
//! reload builds new instances, so it starts with empty caches.

use std::collections::{HashMap, VecDeque};
use std::sync::Arc;
use std::sync::Mutex;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::Instant;

use agent_core::ToolDescriptor;
use agent_core::hash::canonical_json;
use agent_ports::{BoxFuture, Clock, Tool, ToolContext, ToolError, ToolOutput};
use serde_json::Value;

use crate::{CachePolicy, CacheScope};

/// Entries kept when the contract does not say.
pub(crate) const DEFAULT_MAX_ENTRIES: u32 = 128;

/// Time that never goes backwards, counted from when the host was set up.
pub struct MonotonicClock(Instant);

impl MonotonicClock {
    /// Starts counting now.
    pub fn new() -> Self {
        Self(Instant::now())
    }
}

impl Default for MonotonicClock {
    fn default() -> Self {
        Self::new()
    }
}

impl Clock for MonotonicClock {
    fn now_ms(&self) -> u64 {
        u64::try_from(self.0.elapsed().as_millis()).unwrap_or(u64::MAX)
    }
}

struct Entry {
    stored_ms: u64,
    output: ToolOutput,
}

#[derive(Default)]
struct Entries {
    map: HashMap<String, Entry>,
    /// Keys in the order they were stored, oldest first, so the oldest goes when the cache is full.
    order: VecDeque<String>,
}

/// What a cache has done so far.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct CacheStats {
    /// Calls answered from the cache.
    pub hits: u64,
    /// Calls that ran the tool.
    pub misses: u64,
    /// Results held now (some may have expired and not been dropped yet).
    pub entries: usize,
}

/// One tool's cache for one audience.
pub(crate) struct ToolCache {
    ttl_ms: u64,
    scope: CacheScope,
    max_entries: usize,
    clock: Arc<dyn Clock>,
    entries: Mutex<Entries>,
    hits: AtomicU64,
    misses: AtomicU64,
}

impl ToolCache {
    pub(crate) fn new(policy: &CachePolicy, clock: Arc<dyn Clock>) -> Self {
        Self {
            ttl_ms: u64::from(policy.ttl_seconds) * 1_000,
            scope: policy.scope,
            max_entries: policy.max_entries.unwrap_or(DEFAULT_MAX_ENTRIES) as usize,
            clock,
            entries: Mutex::new(Entries::default()),
            hits: AtomicU64::new(0),
            misses: AtomicU64::new(0),
        }
    }

    fn key(&self, context: &ToolContext, args: &Value) -> String {
        match self.scope {
            CacheScope::Audience => canonical_json(args),
            CacheScope::Run => format!("{}|{}", context.run.0, canonical_json(args)),
        }
    }

    fn lookup(&self, key: &str) -> Option<ToolOutput> {
        let now = self.clock.now_ms();
        let mut entries = self.entries.lock().ok()?;
        match entries.map.get(key) {
            Some(entry) if now.saturating_sub(entry.stored_ms) < self.ttl_ms => {
                self.hits.fetch_add(1, Ordering::Relaxed);
                Some(entry.output.clone())
            }
            Some(_) => {
                entries.map.remove(key);
                entries.order.retain(|stored| stored != key);
                self.misses.fetch_add(1, Ordering::Relaxed);
                None
            }
            None => {
                self.misses.fetch_add(1, Ordering::Relaxed);
                None
            }
        }
    }

    fn store(&self, key: String, output: ToolOutput) {
        let now = self.clock.now_ms();
        let Ok(mut entries) = self.entries.lock() else {
            return;
        };
        if !entries.map.contains_key(&key) {
            while entries.map.len() >= self.max_entries {
                let Some(oldest) = entries.order.pop_front() else {
                    break;
                };
                entries.map.remove(&oldest);
            }
            entries.order.push_back(key.clone());
        }
        entries.map.insert(
            key,
            Entry {
                stored_ms: now,
                output,
            },
        );
    }

    pub(crate) fn stats(&self) -> CacheStats {
        CacheStats {
            hits: self.hits.load(Ordering::Relaxed),
            misses: self.misses.load(Ordering::Relaxed),
            entries: self.entries.lock().map_or(0, |entries| entries.map.len()),
        }
    }
}

/// A tool that answers from its cache when it can and runs the tool underneath when it cannot. A failed call is never kept.
pub(crate) struct CachedTool {
    pub(crate) inner: Arc<dyn Tool>,
    pub(crate) cache: Arc<ToolCache>,
}

impl Tool for CachedTool {
    fn descriptor(&self) -> &ToolDescriptor {
        self.inner.descriptor()
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let key = self.cache.key(&context, &args);
            if let Some(output) = self.cache.lookup(&key) {
                return Ok(output);
            }
            let output = self.inner.call(context, args).await?;
            self.cache.store(key, output.clone());
            Ok(output)
        })
    }
}
