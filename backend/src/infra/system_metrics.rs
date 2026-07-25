//! Host-level system metrics (CPU/memory/disk/network) for the admin
//! Analytics dashboard's "System" tab — see `docs/mockups/system-tab-mockup.html`.
//!
//! Deliberately self-contained: no `node_exporter`/Prometheus dependency (that
//! stack is opt-in, see ADR-023, and most deployments — including this one —
//! don't run it). A background task refreshes `sysinfo::System` on an
//! interval and keeps a short in-memory ring buffer for the dashboard's
//! sparklines; nothing here is persisted, and history resets on restart,
//! which is fine for a live system dashboard.

use std::collections::VecDeque;
use std::sync::Arc;
use std::time::Duration;

use serde::Serialize;
use sysinfo::{Disks, Networks, System};
use tokio::sync::RwLock;

/// How often the background task refreshes. Cheap enough to poll often; a
/// human staring at a live dashboard notices anything slower than a couple
/// of seconds.
const REFRESH_INTERVAL: Duration = Duration::from_secs(2);

/// How many samples the sparkline history keeps — 60 ticks * 2s = 2 minutes
/// of trailing history, enough to show a trend without unbounded growth.
const HISTORY_LEN: usize = 60;

#[derive(Clone, Serialize)]
pub struct DiskUsage {
    pub mount: String,
    pub used_bytes: u64,
    pub total_bytes: u64,
}

#[derive(Clone, Serialize)]
pub struct SystemSnapshot {
    pub cpu_pct: f32,
    pub mem_used_bytes: u64,
    pub mem_total_bytes: u64,
    pub swap_used_bytes: u64,
    pub swap_total_bytes: u64,
    pub disks: Vec<DiskUsage>,
    /// Bytes/sec since the previous sample — `0` on the very first tick,
    /// since a rate needs two points.
    pub disk_read_bytes_per_sec: u64,
    pub disk_write_bytes_per_sec: u64,
    pub net_rx_bytes_per_sec: u64,
    pub net_tx_bytes_per_sec: u64,
    pub load_avg_1: f64,
    pub load_avg_5: f64,
    pub load_avg_15: f64,
    pub uptime_secs: u64,
}

#[derive(Serialize)]
pub struct SystemMetricsResponse {
    pub current: SystemSnapshot,
    pub history: Vec<SystemSnapshot>,
}

struct Collector {
    sys: System,
    disks: Disks,
    networks: Networks,
    prev_disk_read: u64,
    prev_disk_write: u64,
    prev_net_rx: u64,
    prev_net_tx: u64,
}

impl Collector {
    fn new() -> Self {
        let mut sys = System::new_all();
        sys.refresh_all();
        let disks = Disks::new_with_refreshed_list();
        let networks = Networks::new_with_refreshed_list();
        Self {
            sys,
            disks,
            networks,
            prev_disk_read: 0,
            prev_disk_write: 0,
            prev_net_rx: 0,
            prev_net_tx: 0,
        }
    }

    fn tick(&mut self) -> SystemSnapshot {
        self.sys.refresh_cpu_usage();
        self.sys.refresh_memory();
        self.disks.refresh(true);
        self.networks.refresh(true);

        let cpu_pct = self.sys.global_cpu_usage();

        let disks = self
            .disks
            .iter()
            .map(|d| DiskUsage {
                mount: d.mount_point().to_string_lossy().into_owned(),
                used_bytes: d.total_space().saturating_sub(d.available_space()),
                total_bytes: d.total_space(),
            })
            .collect();

        let (disk_read, disk_write) = self.disks.iter().fold((0u64, 0u64), |(r, w), d| {
            let usage = d.usage();
            (r + usage.read_bytes, w + usage.written_bytes)
        });
        let disk_read_rate =
            disk_read.saturating_sub(self.prev_disk_read) / REFRESH_INTERVAL.as_secs().max(1);
        let disk_write_rate =
            disk_write.saturating_sub(self.prev_disk_write) / REFRESH_INTERVAL.as_secs().max(1);
        self.prev_disk_read = disk_read;
        self.prev_disk_write = disk_write;

        let (net_rx, net_tx) = self
            .networks
            .iter()
            .fold((0u64, 0u64), |(rx, tx), (_, data)| {
                (rx + data.total_received(), tx + data.total_transmitted())
            });
        let net_rx_rate =
            net_rx.saturating_sub(self.prev_net_rx) / REFRESH_INTERVAL.as_secs().max(1);
        let net_tx_rate =
            net_tx.saturating_sub(self.prev_net_tx) / REFRESH_INTERVAL.as_secs().max(1);
        self.prev_net_rx = net_rx;
        self.prev_net_tx = net_tx;

        let load = System::load_average();

        SystemSnapshot {
            cpu_pct,
            mem_used_bytes: self.sys.used_memory(),
            mem_total_bytes: self.sys.total_memory(),
            swap_used_bytes: self.sys.used_swap(),
            swap_total_bytes: self.sys.total_swap(),
            disks,
            disk_read_bytes_per_sec: disk_read_rate,
            disk_write_bytes_per_sec: disk_write_rate,
            net_rx_bytes_per_sec: net_rx_rate,
            net_tx_bytes_per_sec: net_tx_rate,
            load_avg_1: load.one,
            load_avg_5: load.five,
            load_avg_15: load.fifteen,
            uptime_secs: System::uptime(),
        }
    }
}

#[derive(Clone)]
pub struct SystemMetrics {
    state: Arc<RwLock<VecDeque<SystemSnapshot>>>,
}

impl SystemMetrics {
    /// Spawns the background refresh task and returns a handle for the API
    /// layer to read the latest snapshot/history from. One `Collector` (and
    /// the `sysinfo`/`Disks`/`Networks` handles it owns) lives for the life of
    /// the process, refreshed in place — building a fresh one per request
    /// would both be wasteful and lose the previous sample every rate
    /// (disk/network throughput) is computed from.
    pub fn spawn() -> Self {
        let state: Arc<RwLock<VecDeque<SystemSnapshot>>> =
            Arc::new(RwLock::new(VecDeque::with_capacity(HISTORY_LEN)));
        let task_state = state.clone();
        tokio::spawn(async move {
            let mut collector = Collector::new();
            loop {
                let snapshot = collector.tick();
                {
                    let mut history = task_state.write().await;
                    if history.len() >= HISTORY_LEN {
                        history.pop_front();
                    }
                    history.push_back(snapshot);
                }
                tokio::time::sleep(REFRESH_INTERVAL).await;
            }
        });
        Self { state }
    }

    /// The latest snapshot plus trailing history, oldest first — `None` only
    /// in the impossible-in-practice window before the background task's
    /// first tick has landed.
    pub async fn current(&self) -> Option<SystemMetricsResponse> {
        let history = self.state.read().await;
        let current = history.back()?.clone();
        Some(SystemMetricsResponse {
            current,
            history: history.iter().cloned().collect(),
        })
    }
}
