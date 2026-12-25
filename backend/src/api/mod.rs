//! HTTP/JSON API (inbound adapter) — maps requests to the application layer.

mod admin;
mod agent;
mod agent_eval_cases;
mod agent_proposals;
mod agent_snapshots;
mod agent_workflows;
pub mod journal_note;
mod mcp;
pub mod revision_origin;
pub use agent::resume_unfinished;
pub use agent_waiting::start_waiting;
pub use jobs::start as start_jobs;
mod agent_briefs;
mod agent_capacity;
mod agent_connectors;
mod agent_data;
mod agent_dials;
mod agent_files;
mod agent_fork;
mod agent_guest;
mod agent_pinned;
mod agent_servers;
mod agent_specs;
mod agent_waiting;
mod ai;
mod analytics;
mod analytics_live;
pub mod auth;
mod books;
mod calendar_feed;
mod changes;
mod claims;
mod code;
mod content;
mod content_backup;
pub(crate) mod cookies;
mod cuttings;
mod deploy;
pub mod discussions;
pub mod drafting;
mod edge_copies;
mod edit_many;
mod error;
pub(crate) mod errors;
mod explore;
mod extras;
pub(crate) mod featured;
mod feeds;
mod glossary;
mod grammar;
mod guestbook;
mod health;
mod ideas;
mod import;
mod insights;
mod item_talks;
mod jobs;
mod library;
pub(crate) mod maintenance;
mod missing_pages;
mod navigation;
mod newsletter;
mod notifications;
mod ops;
pub(crate) mod owner_cookie;
mod page_speed;
mod passkeys;
mod pins;
mod popular;
mod profile;
mod publish;
mod redirects;
mod references;
mod restore_drill;
mod revalidate;
mod reviews;
mod run;
mod sample_content;
mod saved_views;
mod screens;
mod search;
mod security;
pub mod series;
pub mod sessions;
mod settings_history;
mod settings_reset;
mod site_blob;
mod site_health;
pub(crate) mod site_notice;
mod state;
mod status;
mod subscribers;
mod suggestions;
mod theme;
mod topics;
mod trash;
mod working_copies;
mod writing;

pub use ai::{CaseResult, run_directive_evals};
pub(crate) use edge_copies::mark as mark_copies;
pub use error::{ApiError, parse_slug_or_404};
pub use state::AppState;

use axum::Router;
use axum::extract::DefaultBodyLimit;
use axum::routing::{delete, get, patch, post, put};

use crate::domain::SiteReading;
use crate::domain::analytics_rules::AnalyticsRules;
use crate::domain::feed_settings::FeedSettings;
use crate::domain::festivals::FestivalSettings;
use crate::domain::home_layout::HomeLayout;
use crate::domain::maintenance::Maintenance;
use crate::domain::media_settings::MediaSettings;
use crate::domain::owner_alerts::OwnerAlerts;
use crate::domain::post_recipes::PostRecipes;
use crate::domain::search_settings::SearchSettings;
use crate::domain::site_features::{SiteFeatures, SiteWords};
use crate::domain::site_health::SiteHealthSettings;
use crate::domain::site_notice::SiteNotice;
use crate::domain::time_settings::TimeSettings;
use crate::domain::writing_defaults::WritingDefaults;

/// All routes. `/api/*` is JSON; the top-level routes serve machine/email targets.
pub fn router() -> Router<AppState> {
    Router::new()
        .route("/healthz", get(feeds::healthz))
        .merge(feed_routes())
        .nest("/api", api_routes())
        .route_layer(axum::middleware::from_fn(auth::owner_only))
}

/// Feeds and the sitemap: polled by readers and crawlers, so they answer `If-None-Match` and may be reused for minutes.
fn feed_routes() -> Router<AppState> {
    Router::new()
        .route("/feed.xml", get(feeds::feed))
        .route("/feed.atom", get(feeds::feed_atom))
        .route("/feed.json", get(feeds::feed_json))
        .route("/changelog.xml", get(feeds::changelog_feed))
        .route("/sitemap.xml", get(feeds::sitemap))
        .route("/til.xml", get(feeds::til_feed))
        .route("/til.atom", get(feeds::til_feed_atom))
        .route("/til.json", get(feeds::til_feed_json))
        .route("/topics/{file}", get(feeds::topic_feed))
        .route("/series/{file}", get(feeds::series_feed))
        .route_layer(axum::middleware::from_fn(revalidate::feeds))
}

fn api_routes() -> Router<AppState> {
    Router::new()
        .route("/theme", get(theme::get))
        .route("/topics", get(topics::list))
        .route("/tags/aliases", get(topics::tag_aliases))
        .route("/tags/descriptions", get(topics::tag_descriptions))
        .route("/redirects", get(redirects::list_public))
        .route("/fonts", get(theme::get_fonts))
        .route("/layout", get(theme::get_layout))
        .route("/profile", get(profile::get))
        .route("/reading-defaults", get(site_blob::get::<SiteReading>))
        .route("/festivals", get(site_blob::get::<FestivalSettings>))
        .route("/home-layout", get(site_blob::get::<HomeLayout>))
        .route("/analytics-rules", get(site_blob::get::<AnalyticsRules>))
        .route("/site-notice", get(site_notice::current))
        .route("/feed-settings", get(site_blob::get::<FeedSettings>))
        .route("/time-settings", get(site_blob::get::<TimeSettings>))
        .route("/site-features", get(site_blob::get::<SiteFeatures>))
        .route("/site-words", get(site_blob::get::<SiteWords>))
        .route("/featured", get(featured::get))
        .route("/status", get(status::get))
        .route("/status/history", get(status::history))
        .route("/ops/probes", post(status::record_probes))
        .route("/ops/deploys", post(status::record_deploy))
        .route("/ops/backups", post(ops::record_backup))
        .route(
            "/ops/backups/{id}/restore-check",
            post(ops::record_restore_check),
        )
        .route("/ops/restore-drills/claim", post(restore_drill::claim))
        .route(
            "/ops/restore-drills/{id}/result",
            post(restore_drill::record_result),
        )
        .route(
            "/admin/restore-drills",
            get(restore_drill::overview).post(restore_drill::start),
        )
        .route("/admin/jobs", get(jobs::list))
        .route("/admin/jobs/{key}/run", post(jobs::run_now))
        .route("/admin/backups", get(ops::list_backups))
        .route("/admin/deploy", get(deploy::overview))
        .route("/admin/deploy/auto", put(deploy::set_auto))
        .route(
            "/admin/deploy/token",
            put(deploy::save_token).delete(deploy::remove_token),
        )
        .route("/admin/deploys/{id}/log", get(deploy::log))
        .route("/admin/deploys/{target}", post(deploy::start))
        .route("/admin/errors", get(errors::list))
        .route(
            "/errors",
            post(errors::browser_beacon).layer(DefaultBodyLimit::max(errors::BEACON_BODY_LIMIT)),
        )
        .route("/changes", get(changes::changelog))
        .route("/changes/{id}/diff", get(changes::diff))
        .route("/posts", get(content::list_posts))
        .route("/posts/{slug}", get(content::get_doc))
        .route("/posts/{slug}/epub", get(books::article))
        .route("/posts/{slug}/github", get(publish::post_links))
        .route("/posts/{slug}/markdown", get(content::get_post_markdown))
        .route("/til", get(content::list_til))
        .route("/til/{slug}", get(content::get_doc))
        .route(
            "/posts/{slug}/reactions",
            get(content::list_reactions).post(content::create_reaction),
        )
        .route("/pages/{slug}", get(content::get_doc))
        .route("/popular", get(popular::get))
        .route("/series", get(series::list))
        .route("/series/{slug}", get(series::get))
        .route("/series/{slug}/epub", get(books::series))
        .route("/wiki", get(content::list_wiki))
        .route("/retired", get(content::list_retired))
        .route("/nav", get(content::nav_summary))
        .route("/footer", get(content::footer_summary))
        .route("/navigation", get(navigation::get))
        .route("/wiki/{slug}", get(content::get_doc))
        .route("/wiki/{slug}/history", get(content::wiki_history))
        .route("/run", post(run::run_block))
        .route("/search", get(search::search))
        .route(
            "/search/index",
            get(search::index).route_layer(axum::middleware::from_fn(revalidate::always)),
        )
        .route("/suggest", get(search::suggest))
        .route("/search/suggestions", post(search::suggest_topic))
        .route("/graph", get(explore::get_graph))
        .route("/paths/{slug}", get(explore::get_reading_path))
        .route("/connect", get(explore::get_connection))
        .route("/discover", get(explore::get_discover))
        .route("/discover/map", get(explore::get_discover_map))
        .route("/discover/questions", post(explore::post_discover_question))
        .route("/discover/surprise", get(explore::get_discover_surprise))
        .route("/analytics/collect", post(analytics::collect))
        .route(
            "/csp-report",
            post(security::csp_report)
                .layer(DefaultBodyLimit::max(security::CSP_REPORT_BODY_MAX_BYTES)),
        )
        .route("/admin/security/audit", get(security::audit_log))
        .route("/admin/security/rate-limits", get(security::rate_limits))
        .route("/admin/security/release", post(security::release))
        .route("/admin/security/csp", get(security::csp_violations))
        .route("/auth/login", post(auth::login))
        .route("/auth/me", get(auth::me))
        .route("/auth/renew", post(auth::renew))
        .route("/auth/passkey/options", post(passkeys::sign_in_options))
        .route("/auth/passkey", post(passkeys::sign_in))
        .route(
            "/admin/passkeys",
            get(passkeys::list).post(passkeys::register),
        )
        .route(
            "/admin/passkeys/options",
            post(passkeys::registration_options),
        )
        .route("/admin/passkeys/{id}", delete(passkeys::remove))
        .route("/admin/sessions", get(sessions::list))
        .route("/admin/sessions/{id}", delete(sessions::end))
        .route("/admin/auth/password", put(auth::change_password))
        .route(
            "/admin/auth/sign-out-everywhere",
            post(auth::sign_out_everywhere),
        )
        .route("/admin/docs", get(admin::list).post(admin::save))
        .route(
            "/admin/publish/settings",
            get(publish::get_settings).put(publish::put_settings),
        )
        .route("/admin/publish/test", post(publish::test_connection))
        .route("/admin/publish/sync", post(publish::sync_now))
        .route("/admin/publish/preview", get(publish::preview))
        .route("/admin/publish/history", get(publish::history))
        .route("/admin/preview", post(admin::preview))
        .route("/admin/grammar-check", post(grammar::check))
        .route("/admin/grammar/settings", get(grammar::settings))
        .route("/admin/grammar/words", post(grammar::add_word))
        .route("/admin/grammar/words/{word}", delete(grammar::remove_word))
        .route("/admin/grammar/rules/{rule}", put(grammar::set_rule))
        .route(
            "/admin/ai/settings",
            get(ai::get_settings).put(ai::put_settings),
        )
        .route("/admin/ai/settings/models", get(ai::offered_models))
        .route(
            "/admin/ai/models",
            get(ai::get_extra_models).put(ai::put_extra_models),
        )
        .route(
            "/admin/ai/embedding-settings",
            get(ai::get_embedding_settings).put(ai::put_embedding_settings),
        )
        .route(
            "/admin/ai/compose",
            post(ai::compose).layer(DefaultBodyLimit::max(ai::COMPOSE_BODY_LIMIT)),
        )
        .route("/admin/ai/edit-fields", post(ai::edit_fields))
        .route("/admin/ai/review/sections", post(ai::review_sections))
        .route("/admin/ai/review", post(ai::review))
        .route("/admin/ai/split", post(ai::split_names))
        .route("/admin/ai/start/facts", post(ai::start_facts))
        .route("/admin/ai/start/question", post(ai::start_question))
        .route("/admin/ai/start/outlines", post(ai::start_outlines))
        .route("/admin/ai/start/section", post(ai::start_section))
        .route("/admin/ai/start/promise", post(ai::start_promise_check))
        .route("/admin/ai/start/source", post(ai::start_source))
        .route("/admin/ai/visual", post(ai::visual_layouts))
        .route("/admin/ai/visual/pass", post(ai::visual_pass))
        .route("/admin/ai/reindex", get(ai::index_status).post(ai::reindex))
        .route("/admin/ai/reindex/pause", post(ai::pause_reindex))
        .route(
            "/admin/ai/features",
            get(ai::get_features).put(ai::put_features),
        )
        .route("/admin/ai/usage", get(ai::usage_month))
        .route("/admin/ai/report", get(ai::usage_report))
        .route("/admin/ai/log", get(ai::usage_log))
        .route("/admin/ai/limits", get(ai::get_limits).put(ai::put_limits))
        .route("/admin/ai/prices", get(ai::get_prices).put(ai::put_price))
        .route("/admin/ai/background", put(ai::put_background))
        .route(
            "/admin/ai/images/settings",
            get(ai::get_image_settings).put(ai::put_image_settings),
        )
        .route("/admin/ai/images/generate", post(ai::generate_images))
        .route("/admin/ai/images/accept", post(ai::accept_image))
        .route(
            "/admin/ai/outcomes",
            get(ai::outcomes).post(ai::record_outcome),
        )
        .route("/admin/ai/jobs", get(ai::jobs))
        .route("/admin/ai/jobs/{job}/give-back", post(ai::give_back))
        .route("/admin/ai/availability", get(ai::availability))
        .route("/admin/ai/reply-draft", post(ai::draft_reply))
        .route("/admin/ai/test", post(ai::test_connection))
        .route("/admin/ai/models/{route}/test", post(ai::test_extra_model))
        .route("/admin/ai/reembed/{slug}", post(ai::reembed_document))
        .route("/discussions/posts/{slug}", get(discussions::view))
        .route(
            "/discussions/posts/{slug}/comments",
            post(discussions::comment),
        )
        .route(
            "/discussions/comments/{id}",
            patch(discussions::edit).delete(discussions::delete),
        )
        .route("/discussions/reactions", put(discussions::react))
        .route("/discussions/preview", post(discussions::preview))
        .route("/discussions/sign-in", get(discussions::sign_in))
        .route("/discussions/callback", get(discussions::callback))
        .route("/discussions/sign-out", post(discussions::sign_out))
        .route(
            "/admin/discussions/app",
            get(discussions::app).put(discussions::put_app),
        )
        .route("/admin/discussions/check", post(discussions::check))
        .route("/admin/library/discussions", get(library::discussions))
        .route("/admin/docs/views", get(library::views))
        .route("/admin/edit-many", post(edit_many::edit))
        .route("/admin/edit-many/undo", post(edit_many::undo))
        .route("/admin/find-in-writing", post(edit_many::find))
        .route("/admin/replace-in-writing", post(edit_many::replace))
        .route(
            "/admin/docs/{slug}/lifecycle",
            put(library::change_lifecycle),
        )
        .route("/admin/calendar/slots", get(library::best_publishing_slots))
        .route("/admin/calendar/feed", get(calendar_feed::current_link))
        .route("/admin/calendar/feed/token", post(calendar_feed::new_link))
        .route("/calendar/{file}", get(calendar_feed::feed))
        .route("/admin/docs/{slug}", get(admin::get).delete(admin::delete))
        .route("/admin/docs/{slug}/open", get(admin::open))
        .route("/admin/docs/{slug}/parts", get(admin::parts))
        .route("/admin/docs/{slug}/version", get(admin::version))
        .route("/admin/docs/{slug}/rendered", get(content::get_doc_admin))
        .route(
            "/admin/docs/{slug}/related",
            get(content::get_related_admin),
        )
        .route("/admin/docs/{slug}/duplicate", post(admin::duplicate))
        .route(
            "/admin/series",
            get(series::admin_list).post(series::create),
        )
        .route(
            "/admin/series/{slug}",
            put(series::update).delete(series::delete),
        )
        .route("/admin/series/{slug}/parts", put(series::set_parts))
        .route(
            "/admin/series/placements/restore",
            post(series::restore_placements),
        )
        .route("/admin/wiki/reorder", post(admin::reorder_book))
        .route("/admin/docs/{slug}/revisions", get(admin::list_revisions))
        .route(
            "/admin/docs/{slug}/revisions/{id}",
            get(admin::get_revision),
        )
        .route(
            "/admin/docs/{slug}/revisions/{id}/name",
            put(admin::name_revision),
        )
        .route(
            "/admin/upload",
            // Body limit slightly above the handler's 5MB cap to leave room for
            // multipart framing; the handler enforces the real per-file limit.
            post(admin::upload).layer(DefaultBodyLimit::max(6 * 1024 * 1024)),
        )
        .route(
            "/admin/media",
            get(admin::media_list).delete(admin::media_delete),
        )
        .route("/admin/media/uses", get(admin::media_uses))
        .route("/admin/media/unshelve", post(admin::media_unshelve))
        .route("/admin/trash", get(trash::list).delete(trash::empty))
        .route("/admin/trash/{id}", delete(trash::erase))
        .route("/admin/trash/{id}/restore", post(trash::restore))
        .route("/admin/theme", put(theme::put))
        .route("/admin/topics", put(topics::replace_all))
        .route("/admin/tags", get(topics::overview))
        .route("/admin/tags/description", put(topics::put_tag_description))
        .route("/admin/tags/preview", post(topics::preview))
        .route("/admin/tags/apply", post(topics::apply))
        .route("/admin/tags/restore", post(topics::restore))
        .route(
            "/admin/redirects",
            get(redirects::list)
                .put(redirects::put)
                .delete(redirects::delete),
        )
        .route("/admin/missing-pages", get(missing_pages::list))
        .route("/admin/missing-pages/ignored", put(missing_pages::ignore))
        .route(
            "/admin/library/views",
            get(saved_views::list).post(saved_views::save),
        )
        .route("/admin/library/views/remove", post(saved_views::remove))
        .route("/admin/insights", get(insights::list))
        .route("/admin/insights/refresh", post(insights::refresh))
        .route("/admin/insights/prefs", get(insights::prefs))
        .route("/admin/insights/prefs/{detector}", put(insights::set_pref))
        .route("/admin/insights/{key}/state", post(insights::change_state))
        .route("/admin/suggestions", get(suggestions::list))
        .route("/admin/pins", get(pins::list).post(pins::create))
        .route("/admin/pins/{id}", delete(pins::remove))
        .route("/admin/pins/{id}/run", post(pins::run))
        .route("/admin/ideas", get(ideas::list).post(ideas::create))
        .route(
            "/admin/ideas/{id}",
            put(ideas::update).delete(ideas::delete),
        )
        .route("/admin/ideas/{id}/draft", post(ideas::make_draft))
        .route("/admin/ideas/{id}/unpromote", post(ideas::unpromote))
        .route("/admin/series/templates", get(series::templates))
        .route(
            "/admin/series/from-template",
            post(series::create_from_template),
        )
        .route("/admin/series/split", post(series::split_post))
        .route("/admin/fonts", put(theme::put_fonts))
        .route("/admin/layout", put(theme::put_layout))
        .route(
            "/admin/reading-defaults",
            put(site_blob::put::<SiteReading>),
        )
        .route("/admin/festivals", put(site_blob::put::<FestivalSettings>))
        .route("/admin/home-layout", put(site_blob::put::<HomeLayout>))
        .route(
            "/admin/analytics-rules",
            put(site_blob::put::<AnalyticsRules>),
        )
        .route("/admin/feed-settings", put(site_blob::put::<FeedSettings>))
        .route("/admin/time-settings", put(site_blob::put::<TimeSettings>))
        .route(
            "/admin/post-recipes",
            get(site_blob::get_for_owner::<PostRecipes>).put(site_blob::put::<PostRecipes>),
        )
        .route(
            "/admin/writing-defaults",
            get(site_blob::get_for_owner::<WritingDefaults>).put(site_blob::put::<WritingDefaults>),
        )
        .route(
            "/admin/media-settings",
            get(site_blob::get_for_owner::<MediaSettings>).put(site_blob::put::<MediaSettings>),
        )
        .route("/admin/site-features", put(site_blob::put::<SiteFeatures>))
        .route("/admin/site-words", put(site_blob::put::<SiteWords>))
        .route(
            "/admin/search-settings",
            get(site_blob::get_for_owner::<SearchSettings>).put(site_blob::put::<SearchSettings>),
        )
        .route(
            "/admin/site-notice",
            get(site_blob::get_for_owner::<SiteNotice>).put(site_blob::put::<SiteNotice>),
        )
        .route(
            "/admin/maintenance",
            get(site_blob::get_for_owner::<Maintenance>).put(maintenance::put),
        )
        .route("/admin/settings/reset", post(settings_reset::reset))
        .route("/admin/settings/history", get(settings_history::list))
        .route(
            "/admin/settings/history/{id}/undo",
            post(settings_history::undo),
        )
        .route(
            "/admin/owner-alerts",
            get(site_blob::get_for_owner::<OwnerAlerts>).put(site_blob::put::<OwnerAlerts>),
        )
        .route("/admin/newsletter/stats", get(newsletter::stats))
        .route("/admin/newsletter/preview", get(newsletter::preview))
        .route("/admin/newsletter/test", post(newsletter::send_test))
        .route("/admin/newsletter/audience", post(newsletter::audience))
        .route("/admin/newsletter/subscribers", get(subscribers::list))
        .route(
            "/admin/newsletter/subscribers/export",
            get(subscribers::export),
        )
        .route(
            "/admin/newsletter/subscribers/{id}",
            delete(subscribers::remove),
        )
        .route("/admin/newsletter/sent", get(subscribers::sent))
        .route("/admin/newsletter/failed", get(newsletter::failed_emails))
        .route(
            "/admin/newsletter/failed/retry",
            post(newsletter::retry_failed_emails),
        )
        .route(
            "/admin/newsletter/digest",
            get(newsletter::get_digest).put(newsletter::put_digest),
        )
        .route(
            "/admin/newsletter/digest/note",
            get(newsletter::get_digest_note).put(newsletter::put_digest_note),
        )
        .route("/admin/navigation", put(navigation::put))
        .route("/admin/profile", put(profile::put))
        .route(
            "/admin/sample-content",
            get(sample_content::get).put(sample_content::put),
        )
        .route(
            "/admin/sample-content/preview",
            get(sample_content::preview_hide),
        )
        .route(
            "/admin/backup",
            get(content_backup::get).put(content_backup::put),
        )
        .route("/admin/backup/test", get(content_backup::test))
        .route("/admin/backup/download", get(content_backup::download))
        .route("/admin/backup/run", post(content_backup::run_now))
        .route(
            "/admin/backup/import",
            get(content_backup::import_preview).post(content_backup::import_apply),
        )
        .route("/admin/featured", put(featured::put))
        .route("/admin/featured/{slug}", put(featured::put_one))
        .route(
            "/admin/docs/{slug}/review-links",
            get(reviews::list_links).post(reviews::create_link),
        )
        .route("/admin/review-requests", get(reviews::requests))
        .route("/admin/review-links/{token}", delete(reviews::revoke_link))
        .route(
            "/admin/review-links/{token}/extend",
            post(reviews::extend_link),
        )
        .route(
            "/admin/review-links/{token}/reopen",
            post(reviews::reopen_link),
        )
        .route(
            "/admin/docs/{slug}/changes",
            get(changes::list).post(changes::add),
        )
        .route("/admin/docs/{slug}/changes/{id}", delete(changes::remove))
        .route("/admin/docs/{slug}/changes/restore", post(changes::restore))
        .route("/admin/guestbook", get(guestbook::list_for_owner))
        .route("/admin/guestbook/{id}/approve", post(guestbook::approve))
        .route("/admin/guestbook/{id}/reply", put(guestbook::reply))
        .route(
            "/admin/guestbook/{id}/unapprove",
            post(guestbook::unapprove),
        )
        .route("/admin/guestbook/restore", post(guestbook::restore))
        .route("/admin/guestbook/{id}", delete(guestbook::remove))
        .route("/admin/glossary", post(glossary::add))
        .route(
            "/admin/glossary/{id}",
            put(glossary::update).delete(glossary::remove),
        )
        .route(
            "/admin/review-links/{token}/comments",
            get(reviews::link_comments).post(reviews::reply),
        )
        .route(
            "/admin/review-comments/{id}",
            delete(reviews::withdraw_reply),
        )
        .route(
            "/admin/review-comments/{id}/resolved",
            put(reviews::set_resolved),
        )
        .route(
            "/admin/writing/goal",
            get(writing::get_goal).put(writing::put_goal),
        )
        .route("/admin/writing/stats", get(writing::stats))
        .route("/admin/site-health", get(site_health::board))
        .route(
            "/admin/site-health/settings",
            put(site_blob::put::<SiteHealthSettings>),
        )
        .route("/admin/links/check", post(health::check_links))
        .route("/admin/references/lookup", post(references::lookup))
        .route("/admin/references/suggest", post(references::suggest))
        .route(
            "/admin/references/search-provider",
            get(references::get_search_provider).put(references::put_search_provider),
        )
        .route("/admin/references/health", post(references::health))
        .route("/admin/claims/verify", post(claims::verify))
        .route("/admin/claims/compare", post(claims::compare))
        .route("/admin/code/status", get(code::status))
        .route("/admin/code/test", post(code::test))
        .route("/admin/code/run", post(code::run))
        .route("/admin/code/proposal", post(code::proposal))
        .route("/admin/code/fix", post(code::fix))
        .route("/admin/code/cases", post(code::cases))
        .route("/admin/code/cases/try", post(code::try_one_case))
        .route("/admin/code/cases/fix", post(code::fix_cases))
        .route("/admin/code/check", post(code::check_snippet))
        .route("/admin/code/bench", post(code::bench_snippet))
        // A notebook carries its figures inline as base64, so it can outgrow the
        // default 2 MB body; the use case still caps each figure at 5 MB.
        .route(
            "/admin/import",
            post(import::import).layer(DefaultBodyLimit::max(16 * 1024 * 1024)),
        )
        .route("/admin/import/github-zip", post(import::repo_zip))
        .route("/admin/docs/{slug}/social", put(library::set_social_card))
        .route("/admin/docs/{slug}/due", put(library::set_due_date))
        .route("/admin/docs/{slug}/cover", put(library::set_cover))
        .route("/admin/docs/{slug}/cuttings", get(cuttings::list))
        .route(
            "/admin/docs/{slug}/cuttings/{id}",
            put(cuttings::keep).delete(cuttings::remove),
        )
        .route("/admin/docs/{slug}/item-talks", get(item_talks::list))
        .route(
            "/admin/docs/{slug}/item-talks/{id}",
            put(item_talks::keep).delete(item_talks::remove),
        )
        .route(
            "/admin/docs/{slug}/working-copy",
            get(working_copies::get)
                .put(working_copies::put)
                .delete(working_copies::discard),
        )
        .merge(
            Router::new()
                .route("/review/{token}", get(reviews::open_review))
                .route("/review/{token}/comments", post(reviews::leave_comment))
                .layer(axum::middleware::map_response(reviews::mark_private)),
        )
        .route("/admin/analytics/readers", get(analytics::readers))
        .route(
            "/admin/analytics/posts/{slug}",
            get(analytics::post_performance),
        )
        .route("/admin/analytics/server", get(analytics::server))
        .route("/admin/analytics/speed", get(page_speed::speed))
        .route("/admin/analytics/speed/log", get(page_speed::speed_log))
        .route("/admin/analytics/live", get(analytics_live::live))
        .route("/admin/analytics/ask", post(ai::ask_analytics))
        .route("/admin/notifications", get(notifications::list))
        .route("/admin/notifications/history", get(notifications::history))
        .route(
            "/admin/notifications/read",
            post(notifications::mark_read_handler),
        )
        .route(
            "/admin/notifications/read-all",
            post(notifications::mark_all_read_handler),
        )
        .route(
            "/admin/notifications/unread",
            post(notifications::mark_unread_handler),
        )
        .route(
            "/admin/notifications/snooze",
            post(notifications::snooze_handler),
        )
        .route("/admin/notifications/ws", get(notifications::ws))
        .route("/glossary", get(glossary::list))
        .route("/glossary/appearances", get(glossary::appearances))
        .route("/extras", get(extras::counts))
        .route("/guestbook", get(guestbook::list).post(guestbook::leave))
        .route("/newsletter/issues", get(newsletter::issues))
        .route("/newsletter/options", get(newsletter::options))
        .route("/newsletter/subscribe", post(newsletter::subscribe))
        .route(
            "/newsletter/digest/{token}/{mode}",
            post(newsletter::set_digest),
        )
        .route("/newsletter/follow", post(newsletter::follow))
        .route("/newsletter/confirm/{token}", post(newsletter::confirm))
        .route(
            "/newsletter/unsubscribe/{token}",
            post(newsletter::unsubscribe),
        )
        .route(
            "/newsletter/topics/{token}/{topic}",
            post(newsletter::set_topics),
        )
        .merge(agent::routes())
        .merge(agent_proposals::routes())
        .merge(mcp::routes())
        .merge(agent_eval_cases::routes())
        .merge(agent_files::routes())
        .merge(agent_snapshots::routes())
        .merge(agent_workflows::routes())
        .merge(drafting::routes())
        .merge(agent_briefs::routes())
        .merge(agent_connectors::routes())
        .merge(agent_servers::routes())
        .merge(agent_specs::routes())
        .merge(screens::routes())
        .merge(agent_capacity::routes())
        .merge(agent_guest::routes())
        .merge(agent_data::routes())
        .merge(agent_dials::routes())
        .merge(agent_fork::routes())
        .merge(agent_pinned::routes())
        .merge(agent_waiting::routes())
}

#[cfg(test)]
mod tests {
    use axum::body::Body;
    use axum::http::{Method, Request, StatusCode};
    use sqlx::PgPool;
    use tower::ServiceExt;

    use super::*;

    /// Every `/admin/…` address written in this folder. Read from the source, because a router cannot list its routes and a
    /// list kept by hand misses the route somebody forgot.
    fn admin_addresses(folder: &std::path::Path, found: &mut std::collections::BTreeSet<String>) {
        for entry in std::fs::read_dir(folder).expect("the folder of the api") {
            let path = entry.expect("an entry").path();
            if path.is_dir() {
                admin_addresses(&path, found);
                continue;
            }
            let source = std::fs::read_to_string(&path).expect("a source file");
            for quoted in source.split('"').filter(|text| text.starts_with("/admin/")) {
                if quoted
                    .chars()
                    .all(|c| c.is_ascii_alphanumeric() || "/-_{}*".contains(c))
                {
                    found.insert(quoted.to_owned());
                }
            }
        }
    }

    fn filled_in(address: &str) -> String {
        address
            .split('/')
            .map(|part| {
                if part.starts_with('{') {
                    "019b0000-0000-7000-8000-000000000000"
                } else {
                    part
                }
            })
            .collect::<Vec<_>>()
            .join("/")
    }

    #[tokio::test]
    async fn every_admin_address_turns_away_whoever_is_not_the_owner() {
        let pool = PgPool::connect_lazy("postgres://nobody@127.0.0.1:1/none").expect("a lazy pool");
        let app = router().with_state(AppState::new(pool));
        let mut addresses = std::collections::BTreeSet::new();
        let folder = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("src/api");
        admin_addresses(&folder, &mut addresses);

        let mut routes = 0;
        for address in &addresses {
            let methods = [
                Method::GET,
                Method::POST,
                Method::PUT,
                Method::PATCH,
                Method::DELETE,
            ];
            for (method, token) in methods
                .iter()
                .flat_map(|method| [None, Some("forged")].map(|token| (method, token)))
            {
                let mut request = Request::builder()
                    .method(method.clone())
                    .uri(format!("/api{}", filled_in(address)));
                if let Some(token) = token {
                    request = request.header("authorization", format!("Bearer {token}"));
                }
                let status = app
                    .clone()
                    .oneshot(request.body(Body::empty()).expect("a request"))
                    .await
                    .expect("a response")
                    .status();
                // Text that only looks like a route (part of an address in a test) leads nowhere.
                if status == StatusCode::NOT_FOUND {
                    continue;
                }
                routes += 1;
                assert_eq!(
                    status,
                    StatusCode::UNAUTHORIZED,
                    "{method} {address} with {token:?}"
                );
            }
        }
        assert!(
            routes > 2_500,
            "only {routes} answers: the addresses were not found"
        );
    }

    #[tokio::test]
    async fn an_admin_route_whose_handler_forgot_to_ask_is_still_the_owners() {
        let forgotten = "/admin/forgotten";
        let app = Router::new()
            .nest(
                "/api",
                Router::new()
                    .route(forgotten, get(|| async { "secret" }))
                    .route("/posts", get(|| async { "public" })),
            )
            .route_layer(axum::middleware::from_fn(auth::owner_only));
        let ask = |path: &str, token: Option<String>| {
            let mut request = Request::get(path);
            if let Some(token) = token {
                request = request.header("authorization", format!("Bearer {token}"));
            }
            app.clone()
                .oneshot(request.body(Body::empty()).expect("a request"))
        };

        let stranger = ask("/api/admin/forgotten", None).await.expect("a response");
        let owner = auth::encode_jwt(uuid::Uuid::now_v7()).expect("a token");
        let signed_in = ask("/api/admin/forgotten", Some(owner))
            .await
            .expect("a response");
        let reader = ask("/api/posts", None).await.expect("a response");

        assert_eq!(stranger.status(), StatusCode::UNAUTHORIZED);
        assert_eq!(signed_in.status(), StatusCode::OK);
        assert_eq!(reader.status(), StatusCode::OK);
    }
}
