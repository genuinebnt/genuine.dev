//! Outbound adapters (implement the application's ports against real systems).

pub mod auth;
pub mod db;
pub mod mailer;
pub mod notifications;
pub mod ratelimit;
pub mod render;
pub mod repo;
pub mod scheduler;
pub mod seed;
pub mod storage;
pub mod subscribers;
