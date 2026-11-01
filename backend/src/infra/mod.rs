//! Outbound adapters (implement the application's ports against real systems).

pub mod ai;
pub mod ai_chat;
pub mod ai_usage;
pub mod analytics;
pub mod auth;
pub mod cache;
pub mod connect;
pub mod db;
pub mod directive;
pub mod discover;
pub mod document_index;
pub mod email_templates;
pub mod embeddings_repo;
pub mod grammar;
pub mod graph;
pub mod links;
pub mod login_guard;
pub mod mailer;
pub mod newsletter;
pub mod notifications;
pub mod outbox;
pub mod ratelimit;
pub mod render;
pub mod repo;
pub mod rerender;
pub mod scheduler;
#[cfg(debug_assertions)]
pub mod search;
pub mod search_text;
pub mod seed;
pub mod seed_analytics;
pub mod site_status;
pub mod storage;
pub mod subscribers;
pub mod system_metrics;
