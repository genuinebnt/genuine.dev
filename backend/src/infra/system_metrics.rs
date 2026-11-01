//! Host metrics for the Analytics board's Server view: CPU, load, memory, swap, the
//! root disk and the API's own process, read with `sysinfo`.
//!
//! Self-contained rather than node_exporter/Prometheus (that stack is opt-in, see
//! ADR-023). The live reading refreshes every few seconds; once a minute it is also
//! kept in an in-memory day of history. Nothing is persisted, so history starts
//! again on restart.

use std::collections::VecDeque;
use std::sync::Arc;
use std::time::Duration;

use sysinfo::{Disks, Pid, ProcessesToUpdate, System};
use time::OffsetDateTime;
use tokio::sync::RwLock;

/// Often enough that the tiles feel live; CPU usage needs two refreshes to measure.
const REFRESH_INTERVAL: Duration = Duration::from_secs(3);
/// One history sample per minute: every `SAMPLE_EVERY` refreshes.
const SAMPLE_EVERY: u32 = 20;
/// A day of minutes, the longest range the Server view offers.
const HISTORY_LEN: usize = 24 * 60;

/// What the host is: read once at startup.
#[derive(Clone)]
pub struct HostInfo {
    pub host_name: Option<String>,
    pub os: Option<String>,
    pub kernel: Option<String>,
    pub cpus: usize,
}

/// One reading of the host.
#[derive(Clone, Copy)]
pub struct HostSample {
    pub at: OffsetDateTime,
    pub cpu_pct: f32,
    pub mem_used_bytes: u64,
    pub mem_total_bytes: u64,
    pub swap_used_bytes: u64,
    pub swap_total_bytes: u64,
    /// The 1, 5 and 15 minute load averages; `None` where the host has none.
    pub load: Option<[f64; 3]>,
    pub disk_used_bytes: u64,
    pub disk_total_bytes: u64,
    /// `None` when the process can't be read (the platform hides it).
    pub process: Option<ProcessSample>,
}

/// The API's own process: what can be reported about the app without reaching
/// outside its container.
#[derive(Clone, Copy)]
pub struct ProcessSample {
    /// Share of one core, so a busy multi-threaded process can pass 100.
    pub cpu_pct: f32,
    pub mem_bytes: u64,
    /// Linux only.
    pub threads: Option<usize>,
    /// Linux only.
    pub open_files: Option<usize>,
}

struct Collector {
    sys: System,
    disks: Disks,
    pid: Option<Pid>,
}

impl Collector {
    fn new() -> Result<Self, sysinfo::Error> {
        let mut sys = System::new_all()?;
        sys.refresh_all();
        Ok(Self {
            sys,
            disks: Disks::new_with_refreshed_list()?,
            pid: sysinfo::get_current_pid().ok(),
        })
    }

    fn host_info(&self) -> HostInfo {
        HostInfo {
            host_name: System::host_name().ok(),
            os: System::long_os_version().ok(),
            kernel: System::kernel_version().ok(),
            cpus: self.sys.cpus().len(),
        }
    }

    fn sample(&mut self) -> HostSample {
        self.sys.refresh_cpu_usage();
        self.sys.refresh_memory();
        self.disks.refresh(true);
        // The root filesystem is the disk the site lives on; in a container it is
        // the host's disk seen through the overlay.
        let root = self
            .disks
            .iter()
            .find(|disk| disk.mount_point() == std::path::Path::new("/"));
        HostSample {
            at: OffsetDateTime::now_utc(),
            cpu_pct: self.sys.global_cpu_usage(),
            mem_used_bytes: self.sys.used_memory(),
            mem_total_bytes: self.sys.total_memory(),
            swap_used_bytes: self.sys.used_swap(),
            swap_total_bytes: self.sys.total_swap(),
            load: System::load_average()
                .ok()
                .map(|load| [load.one, load.five, load.fifteen]),
            disk_used_bytes: root
                .map_or(0, |d| d.total_space().saturating_sub(d.available_space())),
            disk_total_bytes: root.map_or(0, |d| d.total_space()),
            process: self.process(),
        }
    }

    fn process(&mut self) -> Option<ProcessSample> {
        let pid = self.pid?;
        self.sys
            .refresh_processes(ProcessesToUpdate::Some(&[pid]), true);
        let process = self.sys.process(pid)?;
        Some(ProcessSample {
            cpu_pct: process.cpu_usage(),
            mem_bytes: process.memory(),
            threads: process.tasks().map(|tasks| tasks.len()),
            open_files: process.open_files(),
        })
    }
}

#[derive(Default)]
struct State {
    host: Option<HostInfo>,
    current: Option<HostSample>,
    history: VecDeque<HostSample>,
}

/// A handle to the background collector.
#[derive(Clone)]
pub struct SystemMetrics {
    state: Arc<RwLock<State>>,
    started_at: OffsetDateTime,
}

impl SystemMetrics {
    /// Spawns the collector. If the host can't be read, every read returns `None`
    /// and the rest of the server is unaffected.
    pub fn spawn() -> Self {
        let state = Arc::new(RwLock::new(State::default()));
        let task_state = state.clone();
        tokio::spawn(async move {
            let mut collector = match Collector::new() {
                Ok(collector) => collector,
                Err(err) => {
                    tracing::warn!("system metrics unavailable: {err}");
                    return;
                }
            };
            task_state.write().await.host = Some(collector.host_info());
            let mut refreshes = 0u32;
            loop {
                tokio::time::sleep(REFRESH_INTERVAL).await;
                let sample = collector.sample();
                let mut state = task_state.write().await;
                state.current = Some(sample);
                if refreshes.is_multiple_of(SAMPLE_EVERY) {
                    if state.history.len() >= HISTORY_LEN {
                        state.history.pop_front();
                    }
                    state.history.push_back(sample);
                }
                refreshes = refreshes.wrapping_add(1);
            }
        });
        Self {
            state,
            started_at: OffsetDateTime::now_utc(),
        }
    }

    /// When this process started: the running build's uptime.
    pub fn started_at(&self) -> OffsetDateTime {
        self.started_at
    }

    pub async fn host(&self) -> Option<HostInfo> {
        self.state.read().await.host.clone()
    }

    pub async fn current(&self) -> Option<HostSample> {
        self.state.read().await.current
    }

    /// Minute samples taken at or after `since`, oldest first.
    pub async fn history_since(&self, since: OffsetDateTime) -> Vec<HostSample> {
        let state = self.state.read().await;
        state
            .history
            .iter()
            .filter(|sample| sample.at >= since)
            .copied()
            .collect()
    }
}
