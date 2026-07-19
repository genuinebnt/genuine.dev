//! Pure domain types — entities, value objects, invariants. No I/O.

mod ai_settings;
mod color;
mod document;
mod embedding_settings;
mod error;
mod slug;
mod theme;
mod topic;
mod wiki;

pub use ai_settings::{AiProviderKind, AiSettings, AiSettingsView};
pub use document::{Document, Kind, Status};
pub use embedding_settings::{EmbeddingProviderKind, EmbeddingSettings, EmbeddingSettingsView};
pub use error::DomainError;
pub use slug::Slug;
pub use theme::{CustomTheme, PageOverride, SiteTheme, validate_custom_themes};
pub use topic::{TopicColor, validate_topic_colors};
pub use wiki::{WikiNode, WikiRow, build_tree, dfs_flatten};
