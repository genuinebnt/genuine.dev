//! Server-side error type. Maps to HTTP only at the web edge (see `api::error`).

use thiserror::Error;

#[derive(Debug, Error)]
pub enum AppError {
    #[error("configuration error: {0}")]
    Config(String),

    #[error("database error: {0}")]
    Db(#[from] sqlx::Error),

    #[error("migration error: {0}")]
    Migrate(#[from] sqlx::migrate::MigrateError),

    #[error("io error: {0}")]
    Io(#[from] std::io::Error),

    #[error("mail error: {0}")]
    Mail(String),

    /// Caller-supplied input the domain rejects. Maps to 4xx at the web edge, never 500.
    #[error("invalid input: {0}")]
    Validation(String),
}
