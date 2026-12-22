//! How long to wait before trying again (plan §56).

use std::time::{Duration, SystemTime, UNIX_EPOCH};

/// `base` and up to a quarter more, so runs that failed together do not all come back in the same instant. Never
/// shorter than `base`, which may be what a provider asked for.
pub(crate) fn jittered(base: Duration) -> Duration {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |since| since.subsec_nanos());
    base + base / 1024 * (nanos % 256)
}

const TRIED: &str = " (tried ";

/// A failure's words with how often the call was made, for the model and the trace.
pub(crate) fn after_tries(message: &str, tries: u32) -> String {
    format!("{message}{TRIED}{tries} times)")
}

/// What went wrong, without the count of tries: the same failure is the same however hard it was tried.
pub(crate) fn what_failed(message: &str) -> &str {
    message.split_once(TRIED).map_or(message, |(what, _)| what)
}
