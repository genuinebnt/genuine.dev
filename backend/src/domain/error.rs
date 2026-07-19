use thiserror::Error;

/// Domain-layer error — no IO, no `sqlx`, no framework types. `app`/`infra`
/// convert this into the shared `AppError` at their boundary (`From` below);
/// domain code itself never depends on anything outside this crate's pure
/// value objects.
#[derive(Debug, Error, PartialEq, Eq)]
pub enum DomainError {
    /// Caller-supplied input a domain type/invariant rejects.
    #[error("invalid input: {0}")]
    Validation(String),
}
