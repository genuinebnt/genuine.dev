//! The AuthorTools content-health card and the Library's Site health panel: broken links, outdated crate pins, orphans
//! and old posts, built from the published corpus and the checker's cache. The owner's threshold and ignore list
//! (`domain::site_health`) apply here as they do on the site health board, so the two never disagree.

use std::collections::{BTreeMap, HashMap, HashSet};

use axum::Json;
use axum::extract::State;
use serde::Serialize;
use sqlx::PgPool;
use time::{Duration, OffsetDateTime};

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::app::ports::{AnalyticsRepository, DocumentAdjacencyRepository, SiteSettingsRepository};
use crate::domain::site_health::{Check, PageRef as LinkSource, SiteHealthSettings};
use crate::domain::{Kind, is_outdated, public_path};
use crate::infra::analytics_repo::PgAnalyticsRepository;
use crate::infra::health::{
    PageRef, PgContentHealth, images_without_alt, link_index, own_host, page_links, pinned_in,
};
use crate::infra::linkcheck::{LinkChecker, LinkState};
use crate::infra::repo::{PgDocumentAdjacencyRepository, PgSiteSettingsRepository};
use crate::infra::restore_drill::{self, DrillStatus};

#[derive(Serialize)]
pub struct HealthReport {
    broken_links: Vec<BrokenLink>,
    /// Links whose server never answered, or that we refused to fetch: told apart from a 404.
    unreachable_links: Vec<UnreachableLink>,
    outdated_crates: Vec<OutdatedCrate>,
    orphans: Vec<Orphan>,
    stale: Vec<StalePost>,
    /// The owner's threshold behind `stale`.
    untouched_months: u8,
    /// Published pages with images that have no alt text.
    images_without_alt: Vec<MissingAlt>,
    /// Published documents missing from the search index.
    unindexed_pages: Vec<DocRef>,
    /// When the newest link check ran; absent before the first.
    #[serde(with = "time::serde::rfc3339::option")]
    links_checked_at: Option<OffsetDateTime>,
    /// Whether the backups are fresh and a restore drill has proven them.
    backup_safety: DrillStatus,
}

#[derive(Serialize)]
pub struct DocRef {
    slug: String,
    title: String,
}

impl From<PageRef> for DocRef {
    fn from(page: PageRef) -> Self {
        Self {
            slug: page.slug,
            title: page.title,
        }
    }
}

#[derive(Serialize)]
pub struct BrokenLink {
    url: String,
    status: i32,
    docs: Vec<DocRef>,
}

#[derive(Serialize)]
pub struct UnreachableLink {
    url: String,
    state: LinkState,
    docs: Vec<DocRef>,
}

#[derive(Serialize)]
pub struct OutdatedCrate {
    name: String,
    /// Each distinct requirement written, oldest first.
    pinned: Vec<String>,
    latest: String,
    docs: Vec<DocRef>,
}

#[derive(Serialize)]
pub struct Orphan {
    slug: String,
    title: String,
    /// Posts sharing a tag with it: the likeliest places to link from.
    link_from: Vec<DocRef>,
}

#[derive(Serialize)]
pub struct MissingAlt {
    slug: String,
    title: String,
    images: usize,
}

#[derive(Serialize)]
pub struct StalePost {
    slug: String,
    title: String,
    #[serde(with = "time::serde::rfc3339")]
    updated_at: OffsetDateTime,
    views_30d: i64,
}

const SUGGESTIONS_PER_ORPHAN: usize = 3;

pub async fn report(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<HealthReport>, ApiError> {
    Ok(Json(owner_report(&pool).await?))
}

impl HealthReport {
    fn without_ignored(mut self, settings: &SiteHealthSettings) -> Self {
        let kept = |check: Check, slug: &str| !settings.ignores(check, slug);
        self.broken_links.retain_mut(|link| {
            link.docs.retain(|doc| kept(Check::BrokenLinks, &doc.slug));
            !link.docs.is_empty()
        });
        self.images_without_alt
            .retain(|page| kept(Check::MissingAlt, &page.slug));
        self.orphans
            .retain(|post| kept(Check::NoBacklinks, &post.slug));
        self.stale.retain(|post| kept(Check::Untouched, &post.slug));
        self
    }

    /// Links whose last check found the page gone.
    pub(crate) fn broken_link_count(&self) -> usize {
        self.broken_links.len()
    }

    /// How many distinct dead links each page holds, by slug.
    pub(crate) fn broken_links_per_page(&self) -> HashMap<String, usize> {
        let mut counts = HashMap::new();
        for link in &self.broken_links {
            let slugs: HashSet<&str> = link.docs.iter().map(|doc| doc.slug.as_str()).collect();
            for slug in slugs {
                *counts.entry(slug.to_owned()).or_insert(0) += 1;
            }
        }
        counts
    }

    /// How many images lack alt text on each page, by slug.
    pub(crate) fn images_without_alt_per_page(&self) -> HashMap<String, usize> {
        self.images_without_alt
            .iter()
            .map(|page| (page.slug.clone(), page.images))
            .collect()
    }

    /// The posts nothing links to, each with the posts it could be linked from.
    pub(crate) fn orphans_with_suggestions(&self) -> HashMap<String, Vec<LinkSource>> {
        self.orphans
            .iter()
            .map(|orphan| {
                let link_from = orphan
                    .link_from
                    .iter()
                    .map(|doc| LinkSource {
                        slug: doc.slug.clone(),
                        title: doc.title.clone(),
                    })
                    .collect();
                (orphan.slug.clone(), link_from)
            })
            .collect()
    }

    pub(crate) fn links_checked_at(&self) -> Option<OffsetDateTime> {
        self.links_checked_at
    }
}

/// The report as the owner sees it, without what they chose to ignore: also what the pinned "Broken links" card counts.
pub(crate) async fn owner_report(pool: &PgPool) -> Result<HealthReport, ApiError> {
    let settings = PgSiteSettingsRepository::new(pool.clone())
        .get(SiteHealthSettings::SETTINGS_KEY)
        .await?
        .and_then(|stored| serde_json::from_value(stored).ok())
        .unwrap_or_default();
    Ok(build_report(pool, &settings)
        .await?
        .without_ignored(&settings))
}

/// Everything found, ignored or not: the site health board shows the ignored findings apart.
pub(crate) async fn build_report(
    pool: &PgPool,
    settings: &SiteHealthSettings,
) -> Result<HealthReport, ApiError> {
    let pool = pool.clone();
    let health = PgContentHealth::new(pool.clone());
    let analytics = PgAnalyticsRepository::new(pool.clone());
    let now = OffsetDateTime::now_utc();
    let (pages, blocks, checks, versions, orphans, views, unindexed_pages) = tokio::try_join!(
        health.published_pages(),
        health.published_code_blocks(),
        health.link_checks(),
        health.crate_versions(),
        health.orphans(),
        analytics.views_by_path(now - Duration::days(30), now),
        health.unindexed_pages(),
    )?;
    let links_checked_at = checks.iter().map(|c| c.checked_at).max();

    let checks = link_index(checks);
    let host = own_host();
    let mut broken: BTreeMap<String, BrokenLink> = BTreeMap::new();
    let mut unreachable: BTreeMap<String, UnreachableLink> = BTreeMap::new();
    for page in &pages {
        for url in page_links(page, host.as_deref()) {
            let Some(check) = checks.get(&url) else {
                continue;
            };
            let state = LinkState::from_stored(check.status, check.outcome.as_deref());
            let doc = doc_ref(&page.slug, &page.title);
            match state {
                LinkState::Broken => broken
                    .entry(url.clone())
                    .or_insert_with(|| BrokenLink {
                        url,
                        status: check.status.unwrap_or_default(),
                        docs: Vec::new(),
                    })
                    .docs
                    .push(doc),
                LinkState::Timeout | LinkState::Unreachable | LinkState::Refused => unreachable
                    .entry(url.clone())
                    .or_insert_with(|| UnreachableLink {
                        url,
                        state,
                        docs: Vec::new(),
                    })
                    .docs
                    .push(doc),
                _ => {}
            }
        }
    }

    let latest: HashMap<String, String> =
        versions.into_iter().map(|v| (v.name, v.latest)).collect();
    let mut outdated: BTreeMap<String, OutdatedCrate> = BTreeMap::new();
    for (block, pinned) in pinned_in(&blocks) {
        let Some(newest) = latest.get(&pinned.name) else {
            continue;
        };
        if !is_outdated(&pinned.version, newest) {
            continue;
        }
        let entry = outdated
            .entry(pinned.name.clone())
            .or_insert_with(|| OutdatedCrate {
                name: pinned.name.clone(),
                pinned: Vec::new(),
                latest: newest.clone(),
                docs: Vec::new(),
            });
        if !entry.pinned.contains(&pinned.version) {
            entry.pinned.push(pinned.version);
        }
        if !entry.docs.iter().any(|d| d.slug == block.slug) {
            entry.docs.push(doc_ref(&block.slug, &block.title));
        }
    }
    for entry in outdated.values_mut() {
        entry.pinned.sort();
    }

    let adjacency = PgDocumentAdjacencyRepository::new(pool.clone());
    let mut orphan_out = Vec::with_capacity(orphans.len());
    for orphan in orphans {
        let link_from = adjacency
            .related_posts(&orphan.slug, SUGGESTIONS_PER_ORPHAN)
            .await?
            .into_iter()
            .map(|d| doc_ref(&d.slug, &d.title))
            .collect();
        orphan_out.push(Orphan {
            slug: orphan.slug,
            title: orphan.title,
            link_from,
        });
    }

    let images_without_alt = pages
        .iter()
        .filter_map(|page| {
            let images = images_without_alt(&page.body_html);
            (images > 0).then(|| MissingAlt {
                slug: page.slug.clone(),
                title: page.title.clone(),
                images,
            })
        })
        .collect();

    let views: HashMap<String, i64> = views.into_iter().collect();
    let untouched_before = settings.untouched_before(now);
    let mut stale: Vec<StalePost> = pages
        .into_iter()
        .filter(|page| page.updated_at < untouched_before)
        .filter(|page| Kind::parse(&page.kind) == Some(Kind::Post))
        .map(|page| {
            let views_30d = public_path(Kind::Post, &page.slug, &page.metadata)
                .and_then(|path| views.get(&path).copied())
                .unwrap_or(0);
            StalePost {
                slug: page.slug,
                title: page.title,
                updated_at: page.updated_at,
                views_30d,
            }
        })
        .collect();
    stale.sort_by_key(|post| post.updated_at);

    Ok(HealthReport {
        broken_links: broken.into_values().collect(),
        unreachable_links: unreachable.into_values().collect(),
        outdated_crates: outdated.into_values().collect(),
        orphans: orphan_out,
        stale,
        untouched_months: settings.untouched_months,
        images_without_alt,
        unindexed_pages: unindexed_pages.into_iter().map(DocRef::from).collect(),
        links_checked_at,
        backup_safety: restore_drill::status(&pool, now).await?,
    })
}

/// What one editor ask may carry: a long post has a few dozen outbound links at most.
const MAX_LINKS_PER_CHECK: usize = 40;

#[derive(serde::Deserialize)]
pub struct LinkCheckRequest {
    urls: Vec<String>,
}

#[derive(Serialize)]
pub struct LinkCheckAnswer {
    url: String,
    state: LinkState,
    status: Option<u16>,
}

/// `POST /api/admin/links/check`: where each outbound link stands, from the shared 24-hour
/// cache or by asking its server now. Private addresses are refused, never fetched.
pub async fn check_links(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(checker): State<std::sync::Arc<LinkChecker>>,
    Json(request): Json<LinkCheckRequest>,
) -> Result<Json<Vec<LinkCheckAnswer>>, ApiError> {
    if request.urls.len() > MAX_LINKS_PER_CHECK {
        return Err(ApiError::BadRequest(format!(
            "ask about at most {MAX_LINKS_PER_CHECK} links at a time"
        )));
    }
    let mut urls = request.urls;
    urls.sort();
    urls.dedup();
    let answers = crate::infra::health::link_states(&pool, &checker, &urls).await?;
    Ok(Json(
        answers
            .into_iter()
            .map(|(url, state, status)| LinkCheckAnswer { url, state, status })
            .collect(),
    ))
}

fn doc_ref(slug: &str, title: &str) -> DocRef {
    DocRef {
        slug: slug.to_owned(),
        title: title.to_owned(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::site_health::Ignored;

    fn link(url: &str, pages: &[&str]) -> BrokenLink {
        BrokenLink {
            url: url.to_owned(),
            status: 404,
            docs: pages.iter().map(|slug| doc_ref(slug, slug)).collect(),
        }
    }

    #[test]
    fn what_the_owner_ignores_on_the_board_is_left_out_page_by_page() {
        let report = HealthReport {
            broken_links: vec![
                link("https://a.dev", &["raft", "sql"]),
                link("https://b.dev", &["raft"]),
            ],
            unreachable_links: Vec::new(),
            outdated_crates: Vec::new(),
            orphans: Vec::new(),
            stale: Vec::new(),
            untouched_months: 12,
            images_without_alt: vec![MissingAlt {
                slug: "raft".to_owned(),
                title: "Raft".to_owned(),
                images: 2,
            }],
            unindexed_pages: Vec::new(),
            links_checked_at: None,
            backup_safety: DrillStatus {
                alert: restore_drill::assess::Alert::Ok,
                reason: String::new(),
                newest_good_dump: None,
                newest_good_content_backup: None,
                last_passed_at: None,
            },
        };
        let settings = SiteHealthSettings {
            ignored: vec![Ignored {
                check: Check::BrokenLinks,
                slug: "raft".to_owned(),
            }],
            ..SiteHealthSettings::default()
        };

        let shown = report.without_ignored(&settings);

        assert_eq!(shown.broken_link_count(), 1);
        assert_eq!(shown.broken_links[0].docs.len(), 1);
        assert_eq!(shown.broken_links[0].docs[0].slug, "sql");
        // The page is ignored for its links only.
        assert_eq!(shown.images_without_alt.len(), 1);
    }
}
