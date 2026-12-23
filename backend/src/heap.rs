//! Memory the program freed goes back to the machine (ADR 2026-12-23-memory-goes-back).
//!
//! glibc keeps what is freed for later use, in many separate heaps. In a container of 256 MB that ended the server in two of
//! four long sessions with the assistant, with 32 MB really in use. The figures are in docs/perf/agent-capacity.md.

use std::time::Duration;

const EVERY: Duration = Duration::from_secs(60);

/// Makes the allocator give back what it can as it goes. Called before any thread starts, since a thread keeps the heap it
/// was given.
pub fn configure() {
    glibc::configure();
}

/// Gives back what is free. It walks every heap, so not on a thread that answers pages.
pub fn trim() {
    glibc::trim();
}

/// Trims in the background for as long as the server runs.
pub fn spawn_trimmer() {
    tokio::spawn(async {
        loop {
            tokio::time::sleep(EVERY).await;
            let _ = tokio::task::spawn_blocking(trim).await;
        }
    });
}

#[cfg(all(target_os = "linux", target_env = "gnu"))]
mod glibc {
    /// A buffer of this size or more is taken from the machine by itself and given back when it is freed. Left alone, glibc
    /// raises the size to that of the largest buffer it has seen, and a rendered article then stays on a heap.
    const OWN_PAGES: libc::c_int = 128 * 1024;
    /// Two would hold less, and two threads that wait for one heap made the slowest page twice as slow.
    const HEAPS: libc::c_int = 8;

    pub fn configure() {
        for (setting, value) in [
            (libc::M_MMAP_THRESHOLD, OWN_PAGES),
            (libc::M_TRIM_THRESHOLD, OWN_PAGES),
            (libc::M_ARENA_MAX, HEAPS),
        ] {
            // SAFETY: `mallopt` only sets a number inside the allocator, and nothing else runs yet.
            unsafe { libc::mallopt(setting, value) };
        }
    }

    pub fn trim() {
        // SAFETY: `malloc_trim` takes the allocator's own locks and gives back only pages that hold nothing.
        unsafe { libc::malloc_trim(0) };
    }
}

/// Other systems (a Mac in development) have their own allocator.
#[cfg(not(all(target_os = "linux", target_env = "gnu")))]
mod glibc {
    pub fn configure() {}
    pub fn trim() {}
}
