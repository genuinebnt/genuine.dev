//! Parsers for the host's `/proc` files.
//!
//! `sysinfo` clamps memory to the container's cgroup limit, so the API's 256 MB cap
//! would be reported as the machine's RAM. `/proc/meminfo` and `/proc/uptime` are not
//! namespaced by Docker and describe the whole VM, so they are read directly.

use std::path::Path;

/// Whole-machine memory in bytes.
#[derive(Debug, PartialEq, Eq)]
pub(crate) struct MemoryReading {
    pub total: u64,
    /// Total minus what the kernel could hand out without swapping (`MemAvailable`),
    /// so page cache counts as free, as in `free -h`.
    pub used: u64,
    pub swap_total: u64,
    pub swap_used: u64,
}

/// Reads `<proc_dir>/meminfo`; `None` when it is missing or lacks the fields.
pub(crate) fn read_memory(proc_dir: &Path) -> Option<MemoryReading> {
    parse_meminfo(&std::fs::read_to_string(proc_dir.join("meminfo")).ok()?)
}

/// Reads `<proc_dir>/uptime`: seconds since the machine booted.
pub(crate) fn read_uptime_secs(proc_dir: &Path) -> Option<u64> {
    parse_uptime(&std::fs::read_to_string(proc_dir.join("uptime")).ok()?)
}

fn parse_meminfo(contents: &str) -> Option<MemoryReading> {
    let kib = |key: &str| -> Option<u64> {
        let line = contents.lines().find(|line| line.starts_with(key))?;
        line.split_whitespace()
            .nth(1)?
            .parse::<u64>()
            .ok()?
            .checked_mul(1024)
    };
    let total = kib("MemTotal:")?;
    let swap_total = kib("SwapTotal:").unwrap_or(0);
    Some(MemoryReading {
        total,
        used: total.saturating_sub(kib("MemAvailable:")?),
        swap_total,
        swap_used: swap_total.saturating_sub(kib("SwapFree:").unwrap_or(swap_total)),
    })
}

fn parse_uptime(contents: &str) -> Option<u64> {
    let seconds: f64 = contents.split_whitespace().next()?.parse().ok()?;
    (seconds >= 0.0).then_some(seconds as u64)
}

#[cfg(test)]
mod tests {
    use super::*;

    const MEMINFO: &str = "MemTotal:        3921132 kB\nMemFree:          210204 kB\n\
        MemAvailable:    2614532 kB\nBuffers:          102400 kB\n\
        SwapTotal:       1048572 kB\nSwapFree:         948572 kB\n";

    #[test]
    fn meminfo_reports_the_whole_machine_with_cache_counted_as_free() {
        let reading = parse_meminfo(MEMINFO).unwrap();
        assert_eq!(reading.total, 3921132 * 1024);
        assert_eq!(reading.used, (3921132 - 2614532) * 1024);
        assert_eq!(reading.swap_total, 1048572 * 1024);
        assert_eq!(reading.swap_used, 100_000 * 1024);
    }

    #[test]
    fn meminfo_without_swap_lines_reports_no_swap() {
        let reading = parse_meminfo("MemTotal: 1000 kB\nMemAvailable: 400 kB\n").unwrap();
        assert_eq!((reading.swap_total, reading.swap_used), (0, 0));
    }

    #[test]
    fn meminfo_missing_available_memory_is_rejected() {
        assert_eq!(parse_meminfo("MemTotal: 1000 kB\n"), None);
    }

    #[test]
    fn uptime_takes_the_first_field_and_drops_the_fraction() {
        assert_eq!(parse_uptime("352735.47 1404349.57\n"), Some(352_735));
        assert_eq!(parse_uptime("garbage"), None);
    }

    #[test]
    fn missing_proc_directory_reads_as_none() {
        assert_eq!(read_memory(Path::new("/nonexistent/proc")), None);
        assert_eq!(read_uptime_secs(Path::new("/nonexistent/proc")), None);
    }
}
