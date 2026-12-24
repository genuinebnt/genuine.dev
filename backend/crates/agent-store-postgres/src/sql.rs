//! What the stores of this crate share when they talk to Postgres.

use agent_core::RunId;
use agent_ports::stores::StoreFailed;
use uuid::Uuid;

pub(crate) fn failed(error: impl std::fmt::Display) -> StoreFailed {
    StoreFailed(error.to_string())
}

pub(crate) fn ids(runs: &[RunId]) -> Vec<Uuid> {
    runs.iter().map(|run| run.0).collect()
}

pub(crate) fn count(number: usize) -> i64 {
    i64::try_from(number).unwrap_or(i64::MAX)
}

pub(crate) fn read<R, T: TryFrom<R, Error = StoreFailed>>(
    rows: Vec<R>,
) -> Result<Vec<T>, StoreFailed> {
    rows.into_iter().map(T::try_from).collect()
}

/// `text` as a pattern that finds it anywhere, its own `%`, `_` and `\` taken as they are.
pub(crate) fn anywhere(text: &str) -> String {
    let mut pattern = String::from("%");
    for c in text.chars() {
        if matches!(c, '%' | '_' | '\\') {
            pattern.push('\\');
        }
        pattern.push(c);
    }
    pattern.push('%');
    pattern
}
