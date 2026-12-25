//! Pure domain types — entities, value objects, invariants. No I/O.

mod ai_features;
mod ai_groups;
mod ai_key_limits;
mod ai_models;
mod ai_settings;
mod analytics;
pub mod analytics_rules;
pub mod attached_file;
pub mod block_ops;
pub mod bulk_change;
pub mod calendar_feed;
mod change_note;
pub mod closest_page;
mod color;
mod connect;
mod content_planning;
mod digest;
mod discussion;
mod document;
pub mod drafting;
mod drawn_cover;
mod due_date;
mod embedding_settings;
mod error;
mod featured;
pub mod feed_settings;
pub mod festivals;
pub mod field_edit;
pub mod find_in_writing;
pub mod finished_draft;
mod fonts;
mod glossary;
mod goals;
mod graph;
mod guestbook;
mod health;
mod history;
pub mod home_layout;
pub mod image_generation;
pub mod image_use;
mod import;
pub mod link_suggestion;
mod login_policy;
pub mod maintenance;
pub mod media_settings;
pub mod metadata_registry;
mod navigation;
pub mod owner_alerts;
pub mod page_speed;
pub mod parts;
mod pinned;
pub mod post_recipes;
mod profile;
mod projection;
mod public_address;
mod publishing;
mod reading;
mod redirects;
mod reference_search;
mod reference_suggestion;
mod references;
mod related;
mod retirement;
mod review;
mod revision;
pub mod search;
pub mod search_settings;
mod series;
pub mod series_split;
mod series_template;
pub mod site_features;
pub mod site_health;
pub mod site_layout;
pub mod site_notice;
mod site_path;
pub mod site_reading;
mod slug;
mod small_job;
mod social;
pub mod start_post;
pub mod subscription;
mod tag_cleanup;
pub mod term_harvest;
mod text_diff;
mod theme;
pub mod time_settings;
mod topic;
pub mod trash;
pub mod voice_clip;
mod wiki;
pub mod writing_defaults;

pub use ai_features::{
    AiAvailability, AiFeature, AiFeatures, AiRefusal, DEFAULT_GUEST_MONTHLY_PERCENT,
    DEFAULT_GUEST_PER_HOUR, DEFAULT_JOURNAL_KEEP_DAYS, DEFAULT_REFERENCE_SEARCHES_PER_DAY,
    DEFAULT_SETTING_CHANGES_PER_DAY, DEFAULT_WEB_SEARCHES_PER_DAY, MAX_GUEST_PER_HOUR,
    MAX_JOURNAL_KEEP_DAYS, MAX_MONTHLY_CAP_CENTS, MAX_REFERENCE_SEARCHES_PER_DAY,
    MAX_SETTING_CHANGES_PER_DAY, MAX_WEB_SEARCHES_PER_DAY, MonthSpend, SpendMark,
};
pub use ai_groups::{AI_GROUPS, AiGroup};
pub use ai_key_limits::{AiKeyLimits, KeyLimits};
pub use ai_models::{
    ExtraModel, ExtraModelView, MAX_EXTRA_MODELS, ModelTier, RESERVED_ROUTES, default_model,
    validate_extra_models,
};
pub(crate) use ai_settings::validate_base_url;
pub use ai_settings::{
    AiProviderKind, AiSettings, AiSettingsView, ModelSharing, OwnWork, ProviderKeys, SmallJobs,
    Thinking,
};
pub use analytics::{
    Bucket, DepthCounts, MIN_REFERRER_VISITS, MIN_REREAD_VIEWS, ReadDepth, ReaderRange, Reread,
    ServerRange, average_by_step, best_reading_slot, post_topic, visible_referrers,
};
pub use change_note::ChangeNote;
pub use connect::{
    AUTHORED_COST, Connection, Hop, TAG_COST, WeightedEdge, semantic_cost, shortest_connection,
};
pub use content_planning::{
    Cadence, IdeaDraft, IdeaSuggestion, ReaderQuestion, cadence, idea_suggestions,
};
pub use digest::{DigestCadence, DigestNote, DigestPost, DigestPreferences, DigestSettings};
pub use discussion::{
    CommentBody, MAX_COMMENT_BYTES, Person, Reaction, ReactionKind, RepoName, ReturnPath, Thread,
    ThreadComment,
};
pub use document::{
    Document, DocumentVersion, Kind, Lifecycle, Status, WRITING_PATH, emails_subscribers,
    metadata_tags, metadata_topic, plain_summary, post_path, public_path, public_path_in_book,
    topic_path,
};
pub use drawn_cover::DrawnCover;
pub use due_date::DueDate;
pub use embedding_settings::{EmbeddingProviderKind, EmbeddingSettings, EmbeddingSettingsView};
pub use error::DomainError;
pub use featured::{FeaturedPosts, MAX_FEATURED};
pub use fonts::{CODE_FONT_KEYS, FontSettings, UI_FONT_KEYS};
pub use glossary::{Excerpt, GlossaryEntry, excerpt, find_standalone, fold_case};
pub use goals::{
    WEEKS_SHOWN, WeekMark, WritingGoal, next_on, published_this_month, streak_months, weekly_marks,
};
pub use graph::{
    CorpusGraph, EdgeKind, GraphEdge, GraphNode, GraphNodeSource, GraphStats, MissingTarget,
    build_graph,
};
pub use guestbook::{GuestbookNote, parse_reply as parse_guestbook_reply};
pub use health::{LinkHealth, PinnedCrate, is_outdated, mentioned_crates, pinned_crates};
pub use history::{Change, HistoryEntry, Version, page_history};
pub use import::{
    GistFile, ImportCounts, ImportedDraft, NotebookFigure, RepoAddress, count_blocks, from_gist,
    from_markdown, from_notebook, gist_id, repo_address,
};
pub use login_policy::{LOCK_DURATION, LoginAttempts, LoginGate, MAX_FAILURES};
pub use navigation::{
    Area, AreaSetting, BookSlugs, HeaderWidgets, NavSummary, NavigationSettings, SeriesSlugs,
    published_within,
};
pub use pinned::{IDLE_DRAFT_DAYS, PinKind, Refresh};
pub use profile::SiteProfile;
pub use projection::project_to_plane;
pub use public_address::is_public_address;
pub use publishing::{BestSlot, HourlyViews, MIN_VIEWS_FOR_SLOTS, best_slots};
pub use reading::{OrderedBy, ReadingPath, ReadingStep, reading_path};
pub use redirects::{RedirectKind, RedirectRule, find_loop};
pub use reference_search::{ReferenceSearchSettings, ReferenceSearchView, SearchProviderKind};
pub use reference_suggestion::{Suggested, Verification};
pub(crate) use references::youtube_video_id;
pub use references::{
    CiteState, MAX_REFERENCES, Reference, ReferenceKind, TextQuote, canonical_address,
    markdown_item as reference_markdown_item, normalize_metadata as normalize_references,
    references_from_metadata,
};
pub use related::{Related, RelatedReason, merge_related};
pub use retirement::{Retirement, RetirementLink};
pub use review::{ReviewAccess, ReviewComment, ReviewExpiry, ReviewLinkState};
pub use revision::{RevisionAuthor, RevisionName, RevisionSource};
pub use series::{
    Arrow, BoxTone, DiagramToken, Placement, Series, SeriesOutcome, SeriesPlacement, SeriesStatus,
};
pub use series_template::{SERIES_TEMPLATES, SeriesTemplate, TemplatePart, template_by_key};
pub use site_layout::{PostRails, SiteLayout};
pub use site_path::is_site_path;
pub use site_reading::SiteReading;
pub use slug::Slug;
pub use small_job::{COUNTED, Score, SmallJob};
pub use social::{SocialCard, SocialLayout};
pub use tag_cleanup::{
    AliasState, DocumentTags, MAX_TAG_DESCRIPTION, TagNote, TagRewrite, TagState, TagUse,
    near_duplicate_groups, parse_tag, parse_tag_description, rewrite_tags,
};
pub use text_diff::{TextDiffResult, diff_paragraphs};
pub use theme::{ACCENT_KEYS, DefaultMode, FAMILY_KEYS, SiteTheme};
pub use topic::{Topic, TopicCover, TopicTone, validate_topics};
pub use wiki::{Book, shelve};
