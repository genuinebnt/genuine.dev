//! The site health board (M354): what needs care across the published site, with the owner's threshold and ignores applied.
//! This is the one health list; the Library panel, Author tools and the pinned "Broken links" card count from it. The rules
//! are `domain::site_health`; this file gathers the facts.

use std::collections::{BTreeMap, BTreeSet, HashMap};

use axum::Json;
use axum::extract::State;
use serde::Serialize;
use sqlx::PgPool;
use time::{Duration, OffsetDateTime};

use crate::api::auth::AuthUser;
use crate::api::{ApiError, site_blob};
use crate::app::ports::{AnalyticsRepository, DocumentAdjacencyRepository, SiteSettingsRepository};
use crate::cpu;
use crate::domain::site_health::{
    Check, Detail, Finding, PageFacts, PageRef, SeriesFacts, SeriesPartFacts, SiteHealthSettings,
    evaluate,
};
use crate::domain::{Kind, is_outdated, public_path};
use crate::infra::analytics_repo::PgAnalyticsRepository;
use crate::infra::cache::SharedSiteSettingsRepo;
use crate::infra::health::{
    PgContentHealth, PublishedCodeBlock, PublishedPage, SeriesPartRow, images_without_alt,
    link_index, lost_covers, own_host, page_links, versions_named,
};
use crate::infra::linkcheck::LinkState;
use crate::infra::repo::{PgDocumentAdjacencyRepository, PgSiteSettingsRepository};
use crate::infra::restore_drill::{self, DrillStatus};
use crate::infra::storage::LocalDiskStorage;

const SUGGESTIONS_PER_ORPHAN: usize = 3;

#[derive(Serialize)]
pub struct SiteHealthBoard {
    findings: Vec<Finding>,
    settings: SiteHealthSettings,
    /// When the newest link check ran; absent before the first, so "no broken links" is not read as "all clear".
    #[serde(with = "time::serde::rfc3339::option")]
    links_checked_at: Option<OffsetDateTime>,
    /// Whether the backups are fresh and a restore drill has proven them.
    backups: DrillStatus,
}

/// `GET /api/admin/site-health`
pub async fn board(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(settings): State<SharedSiteSettingsRepo>,
) -> Result<Json<SiteHealthBoard>, ApiError> {
    let settings = site_blob::load::<SiteHealthSettings>(&settings).await?;
    Ok(Json(build_board(&pool, settings).await?))
}

/// The dead links the board lists, without what the owner ignores: what the pinned "Broken links" card shows.
pub(crate) async fn broken_link_count(pool: &PgPool) -> Result<usize, ApiError> {
    let settings = PgSiteSettingsRepository::new(pool.clone())
        .get(SiteHealthSettings::SETTINGS_KEY)
        .await?
        .and_then(|stored| serde_json::from_value(stored).ok())
        .unwrap_or_default();
    let board = build_board(pool, settings).await?;
    Ok(board
        .findings
        .iter()
        .filter(|finding| finding.check == Check::BrokenLinks)
        .flat_map(|finding| &finding.items)
        .filter_map(|item| item.count)
        .sum())
}

async fn build_board(
    pool: &PgPool,
    settings: SiteHealthSettings,
) -> Result<SiteHealthBoard, ApiError> {
    let health = PgContentHealth::new(pool.clone());
    let analytics = PgAnalyticsRepository::new(pool.clone());
    let now = OffsetDateTime::now_utc();
    let (pages, blocks, checks, versions, orphans, parts, views) = tokio::try_join!(
        health.published_pages(),
        health.published_code_blocks(),
        health.link_checks(),
        health.crate_versions(),
        health.orphans(),
        health.series_parts(),
        analytics.views_by_path(now - Duration::days(30), now),
    )?;
    let links_checked_at = checks.iter().map(|check| check.checked_at).max();

    let checks = link_index(checks);
    let host = own_host();
    let latest: HashMap<String, String> = versions
        .into_iter()
        .map(|version| (version.name, version.latest))
        .collect();
    let mut old_versions = cpu::in_place(|| old_versions(&pages, &blocks, &latest));
    let lost_covers = lost_covers(
        &LocalDiskStorage::new(crate::config::upload_dir()),
        pages
            .iter()
            .filter_map(|page| Some((page.slug.clone(), page.cover_image.clone()?)))
            .collect(),
    )
    .await?;
    let mut lonely = link_suggestions(pool, orphans).await?;
    let views: HashMap<String, i64> = views.into_iter().collect();

    let facts = |page: PublishedPage| {
        let mut broken_links = Vec::new();
        let mut unreachable_links = Vec::new();
        for url in page_links(&page, host.as_deref()) {
            let Some(check) = checks.get(&url) else {
                continue;
            };
            match LinkState::from_stored(check.status, check.outcome.as_deref()) {
                LinkState::Broken => broken_links.push(Detail {
                    text: check
                        .status
                        .map_or_else(|| "gone".to_owned(), |s| s.to_string()),
                    url: Some(url),
                }),
                state => {
                    if let Some(why) = unanswered(state) {
                        unreachable_links.push(Detail {
                            text: why.to_owned(),
                            url: Some(url),
                        });
                    }
                }
            }
        }
        let kind = Kind::parse(&page.kind);
        let views_30d = kind
            .and_then(|kind| public_path(kind, &page.slug, &page.metadata))
            .and_then(|path| views.get(&path).copied())
            .unwrap_or(0);
        PageFacts {
            broken_links,
            unreachable_links,
            old_versions: old_versions
                .remove(page.slug.as_str())
                .into_iter()
                .flatten()
                .map(|text| Detail { text, url: None })
                .collect(),
            in_search: page.in_search,
            views_30d,
            images_without_alt: images_without_alt(&page.body_html),
            no_inbound_links: lonely.remove(&page.slug),
            is_post: kind == Some(Kind::Post),
            updated_at: page.updated_at,
            cover_lost: lost_covers.contains(&page.slug),
            slug: page.slug,
            title: page.title,
        }
    };
    let pages: Vec<PageFacts> = cpu::in_place(|| pages.into_iter().map(facts).collect());

    Ok(SiteHealthBoard {
        findings: evaluate(&pages, &series_facts(parts), &settings, now),
        settings,
        links_checked_at,
        backups: restore_drill::status(pool, now).await?,
    })
}

/// What each page's pinned or named crate versions lag behind, by the page's slug.
fn old_versions(
    pages: &[PublishedPage],
    blocks: &[PublishedCodeBlock],
    latest: &HashMap<String, String>,
) -> HashMap<String, BTreeSet<String>> {
    let mut old_versions: HashMap<String, BTreeSet<String>> = HashMap::new();
    for one in versions_named(pages, blocks, latest) {
        let newest = &latest[&one.named.name];
        if is_outdated(&one.named.version, newest) {
            old_versions
                .entry(one.slug.to_owned())
                .or_default()
                .insert(format!(
                    "{} {}{}, crates.io has {newest}",
                    one.named.name,
                    one.named.version,
                    if one.in_text { " in the text" } else { "" }
                ));
        }
    }
    old_versions
}

/// Why a link that is not dead still needs a look, or nothing when it is fine or not judged yet.
fn unanswered(state: LinkState) -> Option<&'static str> {
    match state {
        LinkState::Timeout => Some("timed out"),
        LinkState::Unreachable => Some("could not be reached"),
        LinkState::Refused => Some("points at a private address, so it was not fetched"),
        LinkState::Fine
        | LinkState::Broken
        | LinkState::Skipped
        | LinkState::Unknown
        | LinkState::Pending => None,
    }
}

/// The posts nothing links to, by slug, each with the posts sharing a tag with it: the likeliest places to link from.
async fn link_suggestions(
    pool: &PgPool,
    orphans: Vec<crate::infra::health::PageRef>,
) -> Result<HashMap<String, Vec<PageRef>>, ApiError> {
    let adjacency = PgDocumentAdjacencyRepository::new(pool.clone());
    let mut suggestions = HashMap::with_capacity(orphans.len());
    for orphan in orphans {
        let link_from = adjacency
            .related_posts(&orphan.slug, SUGGESTIONS_PER_ORPHAN)
            .await?
            .into_iter()
            .map(|post| PageRef {
                slug: post.slug,
                title: post.title,
            })
            .collect();
        suggestions.insert(orphan.slug, link_from);
    }
    Ok(suggestions)
}

fn series_facts(parts: Vec<SeriesPartRow>) -> Vec<SeriesFacts> {
    let mut series: BTreeMap<String, SeriesFacts> = BTreeMap::new();
    for part in parts {
        series
            .entry(part.series_slug.clone())
            .or_insert_with(|| SeriesFacts {
                slug: part.series_slug,
                name: part.series_name,
                parts: Vec::new(),
            })
            .parts
            .push(SeriesPartFacts {
                part: part.part,
                published: part.published,
            });
    }
    series.into_values().collect()
}
