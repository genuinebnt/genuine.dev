//! Outbound adapters (implement the application's ports against real systems).

pub mod ai;
pub mod ai_chat;
pub mod analytics;
pub mod auth;
pub mod cache;
pub mod connect;
pub mod db;
pub mod directive;
pub mod discover;
pub mod embeddings_repo;
pub mod grammar;
pub mod graph;
pub mod links;
pub mod login_guard;
pub mod mailer;
pub mod notifications;
pub mod outbox;
pub mod ratelimit;
pub mod render;
pub mod repo;
pub mod scheduler;
pub mod search_snippet;
pub mod seed;
#[cfg(debug_assertions)]
pub mod seed_analytics;
pub mod site_status;
pub mod storage;
pub mod subscribers;
pub mod system_metrics;
