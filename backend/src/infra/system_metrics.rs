//! Host-level system metrics (CPU/memory/disk/network) for the admin
//! Analytics dashboard's "System" tab.
//!
//! Deliberately self-contained rather than node_exporter/Prometheus (that
//! stack is opt-in, see ADR-023). An in-memory ring buffer backs the
//! sparklines; nothing is persisted, and history resets on restart.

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
    /// `None` where the host doesn't report one (sysinfo returns an error rather than zeros).
    pub load_average: Option<LoadAverage>,
    /// `None` where the host doesn't report it.
    pub uptime_secs: Option<u64>,
}

#[derive(Serialize)]
pub struct SystemMetricsResponse {
    pub current: SystemSnapshot,
    pub history: Vec<SystemSnapshot>,
}

/// 1, 5 and 15 minute load averages; reported together or not at all.
#[derive(Debug, Clone, Copy, Serialize)]
pub struct LoadAverage {
    pub one: f64,
    pub five: f64,
    pub fifteen: f64,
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
    fn new() -> Result<Self, sysinfo::Error> {
        let mut sys = System::new_all()?;
        sys.refresh_all();
        let disks = Disks::new_with_refreshed_list()?;
        let networks = Networks::new_with_refreshed_list()?;
        Ok(Self {
            sys,
            disks,
            networks,
            prev_disk_read: 0,
            prev_disk_write: 0,
            prev_net_rx: 0,
            prev_net_tx: 0,
        })
    }

    fn tick(&mut self) -> SystemSnapshot {
        self.sys.refresh_cpu_usage();
        self.sys.refresh_memory();
        self.disks.refresh(true);
        self.networks.refresh(true);

        let cpu_pct = self.sys.global_cpu_usage();

        // Docker bind-mounts individual files (/etc/resolv.conf, /etc/hostname, /etc/hosts)
        // from the host, which sysinfo reports as their own "disks" sharing the root
        // filesystem's stats — excluding non-directory mount points drops those.
        let disks = self
            .disks
            .iter()
            .filter(|d| d.mount_point().is_dir())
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

        let load_average = System::load_average().ok().map(|load| LoadAverage {
            one: load.one,
            five: load.five,
            fifteen: load.fifteen,
        });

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
            load_average,
            uptime_secs: System::uptime().ok(),
        }
    }
}

#[derive(Clone)]
pub struct SystemMetrics {
    state: Arc<RwLock<VecDeque<SystemSnapshot>>>,
}

impl SystemMetrics {
    /// Spawns the background refresh task and returns a handle for the API
    /// layer to read the latest snapshot/history from. One long-lived
    /// `Collector` computes throughput deltas between ticks — a fresh one
    /// per request would lose the previous sample those deltas need.
    pub fn spawn() -> Self {
        let state: Arc<RwLock<VecDeque<SystemSnapshot>>> =
            Arc::new(RwLock::new(VecDeque::with_capacity(HISTORY_LEN)));
        let task_state = state.clone();
        tokio::spawn(async move {
            // Without a collector the System tab simply has no data (`current` stays `None`,
            // which the API already reports as unavailable); the rest of the server is unaffected.
            let mut collector = match Collector::new() {
                Ok(collector) => collector,
                Err(err) => {
                    tracing::warn!("system metrics unavailable: {err}");
                    return;
                }
            };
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

    /// The latest snapshot plus trailing history, oldest first. `None` before the
    /// background task's first tick lands, or when the host couldn't be read at all.
    pub async fn current(&self) -> Option<SystemMetricsResponse> {
        let history = self.state.read().await;
        let current = history.back()?.clone();
        Some(SystemMetricsResponse {
            current,
            history: history.iter().cloned().collect(),
        })
    }
}
