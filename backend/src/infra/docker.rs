//! The containers on the host, read from the Docker Engine API over its Unix socket,
//! for the Server view's containers table.
//!
//! Only reads. The socket is not mounted into the backend by default (it grants
//! control of the host), so without it the table says Docker is not reachable.

use std::path::PathBuf;
use std::time::Duration;

use serde::Deserialize;

const DEFAULT_SOCKET: &str = "/var/run/docker.sock";
/// `stats?stream=false` waits for a second sample to measure CPU, so give it room.
const REQUEST_TIMEOUT: Duration = Duration::from_secs(4);

/// One container as the table shows it.
pub struct ContainerStat {
    pub name: String,
    /// Docker's state: `running`, `exited`, `restarting`, …
    pub state: String,
    /// Docker's own status line, such as "Up 2 days".
    pub status: String,
    pub cpu_pct: Option<f64>,
    pub mem_used_bytes: Option<u64>,
    pub mem_limit_bytes: Option<u64>,
    pub net_bytes: Option<u64>,
}

#[derive(Clone)]
pub struct DockerClient {
    http: reqwest::Client,
}

#[derive(Deserialize)]
struct ListedContainer {
    #[serde(rename = "Id")]
    id: String,
    #[serde(rename = "Names", default)]
    names: Vec<String>,
    #[serde(rename = "State", default)]
    state: String,
    #[serde(rename = "Status", default)]
    status: String,
}

#[derive(Deserialize)]
struct Stats {
    cpu_stats: CpuStats,
    precpu_stats: CpuStats,
    #[serde(default)]
    memory_stats: MemoryStats,
    #[serde(default)]
    networks: std::collections::HashMap<String, NetworkStats>,
}

#[derive(Deserialize, Default)]
struct CpuStats {
    #[serde(default)]
    cpu_usage: CpuUsage,
    system_cpu_usage: Option<u64>,
    online_cpus: Option<u64>,
}

#[derive(Deserialize, Default)]
struct CpuUsage {
    #[serde(default)]
    total_usage: u64,
}

#[derive(Deserialize, Default)]
struct MemoryStats {
    usage: Option<u64>,
    limit: Option<u64>,
    #[serde(default)]
    stats: MemoryDetail,
}

#[derive(Deserialize, Default)]
struct MemoryDetail {
    /// cgroup v2 page cache, which `docker stats` leaves out of "used".
    inactive_file: Option<u64>,
}

#[derive(Deserialize)]
struct NetworkStats {
    rx_bytes: u64,
    tx_bytes: u64,
}

impl Stats {
    /// CPU use since the previous sample, as `docker stats` reports it (100% = one CPU).
    fn cpu_pct(&self) -> Option<f64> {
        let used = self
            .cpu_stats
            .cpu_usage
            .total_usage
            .checked_sub(self.precpu_stats.cpu_usage.total_usage)?;
        let system = self
            .cpu_stats
            .system_cpu_usage?
            .checked_sub(self.precpu_stats.system_cpu_usage?)?;
        let cpus = self.cpu_stats.online_cpus.unwrap_or(1);
        (system > 0).then(|| used as f64 / system as f64 * cpus as f64 * 100.0)
    }

    fn mem_used(&self) -> Option<u64> {
        let usage = self.memory_stats.usage?;
        Some(usage.saturating_sub(self.memory_stats.stats.inactive_file.unwrap_or(0)))
    }

    fn net_bytes(&self) -> Option<u64> {
        (!self.networks.is_empty()).then(|| {
            self.networks
                .values()
                .map(|n| n.rx_bytes + n.tx_bytes)
                .sum()
        })
    }
}

impl DockerClient {
    /// A client for `DOCKER_SOCKET` (default `/var/run/docker.sock`), or `None` when
    /// no socket is there.
    pub fn from_env() -> Option<Self> {
        let socket = std::env::var("DOCKER_SOCKET")
            .ok()
            .filter(|path| !path.is_empty())
            .map_or_else(|| PathBuf::from(DEFAULT_SOCKET), PathBuf::from);
        if !socket.exists() {
            return None;
        }
        let http = reqwest::Client::builder()
            .unix_socket(socket)
            .timeout(REQUEST_TIMEOUT)
            .build()
            .ok()?;
        Some(Self { http })
    }

    /// Every container with its usage, or `None` when Docker does not answer.
    pub async fn containers(&self) -> Option<Vec<ContainerStat>> {
        let listed: Vec<ListedContainer> = self
            .http
            .get("http://docker/containers/json?all=true")
            .send()
            .await
            .ok()?
            .json()
            .await
            .ok()?;
        let mut pending = tokio::task::JoinSet::new();
        for (index, container) in listed.iter().enumerate() {
            if container.state != "running" {
                continue;
            }
            let http = self.http.clone();
            let url = format!(
                "http://docker/containers/{}/stats?stream=false",
                container.id
            );
            pending.spawn(async move {
                let stats = async { http.get(url).send().await.ok()?.json::<Stats>().await.ok() };
                (index, stats.await)
            });
        }
        let mut stats: Vec<Option<Stats>> = listed.iter().map(|_| None).collect();
        while let Some(Ok((index, sample))) = pending.join_next().await {
            stats[index] = sample;
        }
        Some(
            listed
                .into_iter()
                .zip(stats)
                .map(|(container, stats)| ContainerStat {
                    name: container
                        .names
                        .first()
                        .map(|name| name.trim_start_matches('/').to_owned())
                        .unwrap_or_else(|| container.id.chars().take(12).collect()),
                    state: container.state,
                    status: container.status,
                    cpu_pct: stats.as_ref().and_then(Stats::cpu_pct),
                    mem_used_bytes: stats.as_ref().and_then(Stats::mem_used),
                    mem_limit_bytes: stats.as_ref().and_then(|s| s.memory_stats.limit),
                    net_bytes: stats.as_ref().and_then(Stats::net_bytes),
                })
                .collect(),
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn stats(json: &str) -> Stats {
        serde_json::from_str(json).expect("valid stats fixture")
    }

    #[test]
    fn cpu_share_is_relative_to_the_previous_sample() {
        let s = stats(
            r#"{"cpu_stats":{"cpu_usage":{"total_usage":300},"system_cpu_usage":2000,"online_cpus":2},
                "precpu_stats":{"cpu_usage":{"total_usage":100},"system_cpu_usage":1000}}"#,
        );
        assert_eq!(s.cpu_pct(), Some(40.0));
    }

    #[test]
    fn cpu_share_is_unknown_without_a_previous_sample() {
        let s = stats(
            r#"{"cpu_stats":{"cpu_usage":{"total_usage":300},"system_cpu_usage":2000},
                "precpu_stats":{}}"#,
        );
        assert_eq!(s.cpu_pct(), None);
    }

    #[test]
    fn memory_leaves_out_the_page_cache() {
        let s = stats(
            r#"{"cpu_stats":{},"precpu_stats":{},
                "memory_stats":{"usage":1000,"limit":4000,"stats":{"inactive_file":250}}}"#,
        );
        assert_eq!(s.mem_used(), Some(750));
    }
}
