//! Content health: reading the published corpus for what to check, the background
//! checker that asks the outside world (each link, crates.io), and the cached answers.

use std::collections::{BTreeSet, HashMap};
use std::sync::Arc;
use std::time::Duration;

use scraper::{Html, Selector};
use serde_json::Value as JsonValue;
use sqlx::PgPool;
use time::OffsetDateTime;
use tokio::sync::Semaphore;
use tokio::task::JoinSet;

use crate::domain::{PinnedCrate, pinned_crates, references_from_metadata};
use crate::error::AppError;
use crate::infra::linkcheck::{LinkChecker, LinkOutcome, LinkState};
use crate::infra::notifications::{NotificationHub, PgNotificationRepository, insert_notification};
use crate::infra::wayback;

/// A published page, with what the report needs to name it and find its links.
#[derive(Debug, Clone, sqlx::FromRow)]
pub struct PublishedPage {
    pub slug: String,
    pub title: String,
    pub kind: String,
    pub metadata: JsonValue,
    pub body_html: String,
    pub updated_at: OffsetDateTime,
}

/// A code block in a published page.
#[derive(Debug, Clone, sqlx::FromRow)]
pub struct PublishedCodeBlock {
    pub slug: String,
    pub title: String,
    pub language: String,
    pub filename: Option<String>,
    pub code: String,
}

#[derive(Debug, Clone, sqlx::FromRow)]
pub struct LinkCheck {
    pub url: String,
    pub status: Option<i32>,
    pub outcome: Option<String>,
    pub checked_at: OffsetDateTime,
}

#[derive(Debug, Clone, sqlx::FromRow)]
pub struct CrateVersion {
    pub name: String,
    pub latest: String,
}

#[derive(Debug, Clone, sqlx::FromRow)]
pub struct PageRef {
    pub slug: String,
    pub title: String,
}

/// A published page as the site health board sees it.
#[derive(Debug, Clone, sqlx::FromRow)]
pub struct BoardPage {
    pub slug: String,
    pub title: String,
    pub kind: String,
    pub updated_at: OffsetDateTime,
    pub has_cover: bool,
}

#[derive(Debug, Clone, sqlx::FromRow)]
pub struct SeriesPartRow {
    pub series_slug: String,
    pub series_name: String,
    pub part: i32,
    pub published: bool,
}

pub struct PgContentHealth {
    pool: PgPool,
}

impl PgContentHealth {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    pub async fn published_pages(&self) -> Result<Vec<PublishedPage>, AppError> {
        Ok(sqlx::query_as::<_, PublishedPage>(
            "select slug, title, kind, metadata, body_html, updated_at \
             from documents where status = 'published' order by published_at desc",
        )
        .fetch_all(&self.pool)
        .await?)
    }

    pub async fn published_code_blocks(&self) -> Result<Vec<PublishedCodeBlock>, AppError> {
        Ok(sqlx::query_as::<_, PublishedCodeBlock>(
            "select d.slug, d.title, c.language, c.filename, c.code \
             from document_code_blocks c join documents d on d.id = c.document_id \
             where d.status = 'published' order by d.published_at desc, c.position",
        )
        .fetch_all(&self.pool)
        .await?)
    }

    /// Published posts no other published page links to.
    pub async fn orphans(&self) -> Result<Vec<PageRef>, AppError> {
        Ok(sqlx::query_as::<_, PageRef>(
            "select d.slug, d.title from documents d \
             where d.kind = 'post' and d.status = 'published' \
               and not exists ( \
                 select 1 from document_links l join documents f on f.id = l.from_document_id \
                 where l.to_slug = d.slug and f.status = 'published' and f.id <> d.id) \
             order by d.published_at desc",
        )
        .fetch_all(&self.pool)
        .await?)
    }

    /// Every published page with the one fact the board cannot get from the rendered pages: whether it has a cover.
    pub async fn board_pages(&self) -> Result<Vec<BoardPage>, AppError> {
        Ok(sqlx::query_as::<_, BoardPage>(
            "select slug, title, kind, updated_at, coalesce(cover_image, '') <> '' as has_cover \
             from documents where status = 'published' order by published_at desc",
        )
        .fetch_all(&self.pool)
        .await?)
    }

    /// Every part of every series in reading order, with whether it is public yet.
    pub async fn series_parts(&self) -> Result<Vec<SeriesPartRow>, AppError> {
        Ok(sqlx::query_as::<_, SeriesPartRow>(
            "select s.slug as series_slug, s.name as series_name, d.series_part as part, \
                    d.status = 'published' as published \
             from documents d join series s on s.id = d.series_id \
             order by s.slug, d.series_part",
        )
        .fetch_all(&self.pool)
        .await?)
    }

    /// Published documents whose text never reached the search index.
    pub async fn unindexed_pages(&self) -> Result<Vec<PageRef>, AppError> {
        Ok(sqlx::query_as::<_, PageRef>(
            "select slug, title from documents where status = 'published' and search_text = '' \
             order by published_at desc",
        )
        .fetch_all(&self.pool)
        .await?)
    }

    pub async fn link_checks(&self) -> Result<Vec<LinkCheck>, AppError> {
        Ok(sqlx::query_as::<_, LinkCheck>(
            "select url, status, outcome, checked_at from link_checks",
        )
        .fetch_all(&self.pool)
        .await?)
    }

    /// Which of these links the last check found gone (404 or 410).
    async fn broken_among(
        &self,
        urls: &[String],
    ) -> Result<std::collections::HashSet<String>, AppError> {
        let rows: Vec<(String,)> = sqlx::query_as(
            "select url from link_checks where url = any($1) and status in (404, 410)",
        )
        .bind(urls)
        .fetch_all(&self.pool)
        .await?;
        Ok(rows.into_iter().map(|(url,)| url).collect())
    }

    pub async fn crate_versions(&self) -> Result<Vec<CrateVersion>, AppError> {
        Ok(
            sqlx::query_as::<_, CrateVersion>("select name, latest from crate_versions")
                .fetch_all(&self.pool)
                .await?,
        )
    }

    pub async fn record_link(&self, url: &str, outcome: &LinkOutcome) -> Result<(), AppError> {
        sqlx::query(
            "insert into link_checks (url, status, error, outcome, checked_at) \
             values ($1, $2, $3, $4, now()) \
             on conflict (url) do update set status = excluded.status, error = excluded.error, \
               outcome = excluded.outcome, checked_at = excluded.checked_at",
        )
        .bind(url)
        .bind(outcome.status().map(i32::from))
        .bind(outcome.detail())
        .bind(outcome.label())
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    async fn record_crate(&self, name: &str, latest: &str) -> Result<(), AppError> {
        sqlx::query(
            "insert into crate_versions (name, latest, checked_at) values ($1, $2, now()) \
             on conflict (name) do update set latest = excluded.latest, checked_at = excluded.checked_at",
        )
        .bind(name)
        .bind(latest)
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    /// Links last checked before `cutoff`, or never.
    pub async fn links_due(
        &self,
        urls: &[String],
        cutoff: OffsetDateTime,
    ) -> Result<Vec<String>, AppError> {
        let rows: Vec<(String,)> = sqlx::query_as(
            "select u.url from unnest($1::text[]) as u(url) \
             left join link_checks c on c.url = u.url \
             where c.url is null or c.checked_at < $2",
        )
        .bind(urls)
        .bind(cutoff)
        .fetch_all(&self.pool)
        .await?;
        Ok(rows.into_iter().map(|(url,)| url).collect())
    }

    async fn crates_due(
        &self,
        names: &[String],
        cutoff: OffsetDateTime,
    ) -> Result<Vec<String>, AppError> {
        let rows: Vec<(String,)> = sqlx::query_as(
            "select n.name from unnest($1::text[]) as n(name) \
             left join crate_versions v on v.name = n.name \
             where v.name is null or v.checked_at < $2",
        )
        .bind(names)
        .bind(cutoff)
        .fetch_all(&self.pool)
        .await?;
        Ok(rows.into_iter().map(|(name,)| name).collect())
    }
}

/// The external links in a rendered page: absolute http(s) links off this site.
pub fn external_links(body_html: &str, own_host: Option<&str>) -> Vec<String> {
    let Ok(anchors) = Selector::parse("a[href]") else {
        return Vec::new();
    };
    let document = Html::parse_fragment(body_html);
    let links: BTreeSet<String> = document
        .select(&anchors)
        .filter_map(|a| a.value().attr("href"))
        .filter_map(|href| external_address(href, own_host))
        .collect();
    links.into_iter().collect()
}

/// An absolute http(s) address off this site, without its fragment (a place on the page, not a
/// different page); `None` for anything else.
fn external_address(href: &str, own_host: Option<&str>) -> Option<String> {
    let mut url = url::Url::parse(href).ok()?;
    let off_site = url.host_str().is_some_and(|host| Some(host) != own_host);
    if !matches!(url.scheme(), "http" | "https") || !off_site {
        return None;
    }
    url.set_fragment(None);
    Some(url.to_string())
}

/// The addresses a page lists as references (`metadata.references`), off this site.
pub fn reference_links(metadata: &JsonValue, own_host: Option<&str>) -> Vec<String> {
    let addresses: BTreeSet<String> = references_from_metadata(metadata)
        .iter()
        .filter_map(|reference| external_address(&reference.url, own_host))
        .collect();
    addresses.into_iter().collect()
}

/// Every external address a published page points readers at: its body's links and its references.
pub fn page_links(page: &PublishedPage, own_host: Option<&str>) -> Vec<String> {
    let mut links = external_links(&page.body_html, own_host);
    links.extend(reference_links(&page.metadata, own_host));
    links.sort();
    links.dedup();
    links
}

/// How many images in a rendered page have no alt text. An empty `alt=""` counts as missing:
/// the editor writes one only for a decorative image it was never asked about.
pub fn images_without_alt(body_html: &str) -> usize {
    let Ok(images) = Selector::parse("img") else {
        return 0;
    };
    Html::parse_fragment(body_html)
        .select(&images)
        .filter(|img| {
            img.value()
                .attr("alt")
                .is_none_or(|alt| alt.trim().is_empty())
        })
        .count()
}

/// Every crate pinned across `blocks`, each name once.
pub fn pinned_in(blocks: &[PublishedCodeBlock]) -> Vec<(&PublishedCodeBlock, PinnedCrate)> {
    blocks
        .iter()
        .flat_map(|block| {
            pinned_crates(&block.language, block.filename.as_deref(), &block.code)
                .into_iter()
                .map(move |pinned| (block, pinned))
        })
        .collect()
}

/// The host of the public site, so its own links are not checked from outside.
pub fn own_host() -> Option<String> {
    url::Url::parse(&crate::config::site_url())
        .ok()
        .and_then(|url| url.host_str().map(str::to_owned))
}

const FIRST_RUN_DELAY: Duration = Duration::from_secs(60);
const RUN_EVERY: Duration = Duration::from_secs(6 * 60 * 60);
/// A link is asked about at most once a day, by the background run or by an editor ask alike,
/// so repeated saves never hammer another site.
const RECHECK_LINKS_AFTER: time::Duration = time::Duration::days(1);
const RECHECK_CRATES_AFTER: time::Duration = time::Duration::days(1);
/// Crates.io lookups in flight at once; links are limited by the checker itself.
const CRATE_CONCURRENCY: usize = 4;
const REQUEST_TIMEOUT: Duration = Duration::from_secs(15);

/// Checks links and crate versions in the background, a minute after startup and
/// every six hours after, each only when its last answer has gone stale.
pub fn spawn_health_checks(pool: PgPool, checker: Arc<LinkChecker>, hub: NotificationHub) {
    tokio::spawn(async move {
        tokio::time::sleep(FIRST_RUN_DELAY).await;
        let mut interval = tokio::time::interval(RUN_EVERY);
        loop {
            interval.tick().await;
            if let Err(err) = check_once(&pool, &checker, &hub).await {
                tracing::warn!("content health check failed: {err}");
            }
        }
    });
}

async fn check_once(
    pool: &PgPool,
    checker: &Arc<LinkChecker>,
    hub: &NotificationHub,
) -> Result<(), AppError> {
    let client = reqwest::Client::builder()
        .timeout(REQUEST_TIMEOUT)
        .user_agent(format!(
            "genuine.dev content health (+{})",
            crate::config::site_url()
        ))
        .build()
        .map_err(|err| AppError::Config(format!("content health http client: {err}")))?;
    let health = Arc::new(PgContentHealth::new(pool.clone()));
    let now = OffsetDateTime::now_utc();

    let host = own_host();
    let urls: BTreeSet<String> = health
        .published_pages()
        .await?
        .iter()
        .flat_map(|page| page_links(page, host.as_deref()))
        .collect();
    let due = health
        .links_due(
            &urls.into_iter().collect::<Vec<_>>(),
            now - RECHECK_LINKS_AFTER,
        )
        .await?;

    let blocks = health.published_code_blocks().await?;
    let names: BTreeSet<String> = pinned_in(&blocks)
        .into_iter()
        .map(|(_, c)| c.name)
        .collect();
    let crates_due = health
        .crates_due(
            &names.into_iter().collect::<Vec<_>>(),
            now - RECHECK_CRATES_AFTER,
        )
        .await?;

    tracing::info!(
        links = due.len(),
        crates = crates_due.len(),
        "content health: checking what has gone stale"
    );
    let previously_broken = Arc::new(health.broken_among(&due).await?);
    let newly_broken = Arc::new(std::sync::Mutex::new(0usize));
    let mut tasks = JoinSet::new();
    for url in due {
        let (checker, health, newly_broken, previously_broken) = (
            checker.clone(),
            health.clone(),
            newly_broken.clone(),
            previously_broken.clone(),
        );
        tasks.spawn(async move {
            let outcome = checker.check(&url).await;
            let gone =
                LinkState::from_stored(outcome.status().map(i32::from), Some(outcome.label()))
                    == LinkState::Broken;
            if gone && !previously_broken.contains(&url) {
                *newly_broken.lock().unwrap_or_else(|p| p.into_inner()) += 1;
            }
            if let Err(err) = health.record_link(&url, &outcome).await {
                tracing::warn!(url, "could not record a link check: {err}");
            }
        });
    }
    let limit = Arc::new(Semaphore::new(CRATE_CONCURRENCY));
    for name in crates_due {
        let (client, health, limit) = (client.clone(), health.clone(), limit.clone());
        tasks.spawn(async move {
            let _permit = limit.acquire_owned().await;
            match latest_release(&client, &name).await {
                Ok(Some(latest)) => {
                    if let Err(err) = health.record_crate(&name, &latest).await {
                        tracing::warn!(name, "could not record a crate version: {err}");
                    }
                }
                Ok(None) => {}
                Err(err) => tracing::debug!(name, "crates.io lookup failed: {err}"),
            }
        });
    }
    while tasks.join_next().await.is_some() {}
    archive_dead_references(pool, checker, &health, host.as_deref()).await;
    let newly_broken = *newly_broken.lock().unwrap_or_else(|p| p.into_inner());
    if newly_broken > 0 {
        insert_notification(
            &PgNotificationRepository::new(pool.clone()),
            hub,
            "link_broken",
            "Links have stopped working",
            &format!(
                "{newly_broken} external {} 404 or 410.",
                if newly_broken == 1 {
                    "link now returns"
                } else {
                    "links now return"
                }
            ),
            Some("/admin/tools"),
            None,
        )
        .await?;
    }
    Ok(())
}

/// The most dead reference addresses asked about at the Wayback Machine in one run: it is a
/// polite one-a-second walk of a single host, so a big backlog spreads over several runs.
const ARCHIVE_LOOKUPS_PER_RUN: usize = 25;

/// Asks the Wayback Machine about each reference address the link check found gone, so the editor can
/// offer a copy without waiting. Answers are kept for a week (`wayback::ASK_AGAIN_AFTER`); a failure
/// is not an answer and is simply retried on the next run.
async fn archive_dead_references(
    pool: &PgPool,
    checker: &LinkChecker,
    health: &PgContentHealth,
    host: Option<&str>,
) {
    let result: Result<(), AppError> = async {
        let listed: BTreeSet<String> = health
            .published_pages()
            .await?
            .iter()
            .flat_map(|page| reference_links(&page.metadata, host))
            .collect();
        let mut dead: Vec<String> = health
            .broken_among(&listed.into_iter().collect::<Vec<_>>())
            .await?
            .into_iter()
            .collect();
        dead.sort();
        dead.truncate(ARCHIVE_LOOKUPS_PER_RUN);
        wayback::snapshots_for(pool, checker, &dead).await?;
        Ok(())
    }
    .await;
    if let Err(err) = result {
        tracing::warn!("could not look up archived copies of dead references: {err}");
    }
}

/// How one reference's address stands, for the editor's Health card.
#[derive(Debug, Clone)]
pub struct ReferenceHealth {
    pub url: String,
    pub state: LinkState,
    pub status: Option<u16>,
    /// The Wayback Machine's copy, looked up only for an address that is gone.
    pub archive: Option<wayback::Snapshot>,
}

/// Where each reference address stands now (the shared 24-hour link cache, or asking its server) and,
/// for those the server says are gone, the Wayback Machine's copy.
pub async fn reference_health(
    pool: &PgPool,
    checker: &LinkChecker,
    urls: &[String],
) -> Result<Vec<ReferenceHealth>, AppError> {
    let states = link_states(pool, checker, urls).await?;
    let gone: Vec<String> = states
        .iter()
        .filter(|(_, state, _)| *state == LinkState::Broken)
        .map(|(url, _, _)| url.clone())
        .take(ARCHIVE_LOOKUPS_PER_RUN)
        .collect();
    let copies: HashMap<String, Option<wayback::Snapshot>> =
        wayback::snapshots_for(pool, checker, &gone)
            .await?
            .into_iter()
            .collect();
    Ok(states
        .into_iter()
        .map(|(url, state, status)| ReferenceHealth {
            archive: copies.get(&url).cloned().flatten(),
            url,
            state,
            status,
        })
        .collect())
}

/// Where a link stands now, asking its server only if the last answer is over a day old.
/// This is the editor's on-demand check; the nightly run shares the same cache.
pub async fn link_states(
    pool: &PgPool,
    checker: &LinkChecker,
    urls: &[String],
) -> Result<Vec<(String, LinkState, Option<u16>)>, AppError> {
    let health = PgContentHealth::new(pool.clone());
    let due = health
        .links_due(urls, OffsetDateTime::now_utc() - RECHECK_LINKS_AFTER)
        .await?;
    let health_ref = &health;
    let asked = futures_util::future::join_all(due.iter().map(|url| async move {
        let outcome = checker.check(url).await;
        health_ref.record_link(url, &outcome).await?;
        Ok::<_, AppError>(())
    }))
    .await;
    for result in asked {
        result?;
    }
    let stored = health.link_checks().await?;
    let by_url = link_index(stored);
    Ok(urls
        .iter()
        .map(|url| match by_url.get(url) {
            Some(check) => (
                url.clone(),
                LinkState::from_stored(check.status, check.outcome.as_deref()),
                check.status.and_then(|s| u16::try_from(s).ok()),
            ),
            None => (url.clone(), LinkState::Pending, None),
        })
        .collect())
}

/// The newest stable release on crates.io; None for an unknown crate.
async fn latest_release(
    client: &reqwest::Client,
    name: &str,
) -> Result<Option<String>, reqwest::Error> {
    #[derive(serde::Deserialize)]
    struct Body {
        #[serde(rename = "crate")]
        krate: Info,
    }
    #[derive(serde::Deserialize)]
    struct Info {
        max_stable_version: Option<String>,
        max_version: String,
    }
    let res = client
        .get(format!("https://crates.io/api/v1/crates/{name}"))
        .send()
        .await?;
    if res.status() == reqwest::StatusCode::NOT_FOUND {
        return Ok(None);
    }
    let body: Body = res.error_for_status()?.json().await?;
    Ok(Some(
        body.krate
            .max_stable_version
            .unwrap_or(body.krate.max_version),
    ))
}

/// The cached answers, keyed for the report.
pub fn link_index(checks: Vec<LinkCheck>) -> HashMap<String, LinkCheck> {
    checks.into_iter().map(|c| (c.url.clone(), c)).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn external_links_skip_the_sites_own_and_relative_links_and_drop_fragments() {
        let html = r##"<p><a href="https://doc.rust-lang.org/std/#x">std</a>
            <a href="https://example.dev/writing/a">own</a>
            <a href="/writing/b">relative</a>
            <a href="mailto:me@x.dev">mail</a>
            <a href="https://doc.rust-lang.org/std/">again</a></p>"##;
        assert_eq!(
            external_links(html, Some("example.dev")),
            ["https://doc.rust-lang.org/std/"]
        );
    }
}

#[cfg(test)]
mod reference_link_tests {
    use super::*;

    #[test]
    fn references_add_their_addresses_to_a_pages_links_once_and_off_site_only() {
        let page = PublishedPage {
            slug: "a".into(),
            title: "A".into(),
            kind: "post".into(),
            metadata: serde_json::json!({ "references": [
                { "kind": "paper", "title": "T", "url": "https://arxiv.org/abs/1706.03762#x" },
                { "kind": "blog", "title": "Own", "url": "https://example.dev/writing/b" },
                { "kind": "blog", "title": "Dup", "url": "https://doc.rust-lang.org/std/" },
            ]}),
            body_html: r#"<a href="https://doc.rust-lang.org/std/">std</a>"#.into(),
            updated_at: OffsetDateTime::UNIX_EPOCH,
        };
        assert_eq!(
            page_links(&page, Some("example.dev")),
            [
                "https://arxiv.org/abs/1706.03762",
                "https://doc.rust-lang.org/std/"
            ]
        );
    }
}

#[cfg(test)]
mod alt_tests {
    use super::images_without_alt;

    #[test]
    fn counts_images_with_missing_or_blank_alt() {
        let html = r#"<img src="a" alt="a diagram"><img src="b"><img src="c" alt=" ">"#;
        assert_eq!(images_without_alt(html), 2);
    }
}
