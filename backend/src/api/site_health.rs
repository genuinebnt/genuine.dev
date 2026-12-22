//! The site health board (M354): what needs care across the published site, with the owner's threshold and ignores applied.
//! The findings come from the content-health report and the pages themselves; the rules are `domain::site_health`.

use std::collections::BTreeMap;

use axum::Json;
use axum::extract::State;
use serde::Serialize;
use sqlx::PgPool;
use time::OffsetDateTime;

use crate::api::auth::AuthUser;
use crate::api::health::build_report;
use crate::api::{ApiError, site_blob};
use crate::domain::site_health::{
    Finding, PageFacts, SeriesFacts, SeriesPartFacts, SiteHealthSettings, evaluate,
};
use crate::infra::cache::SharedSiteSettingsRepo;
use crate::infra::health::PgContentHealth;

#[derive(Serialize)]
pub struct SiteHealthBoard {
    findings: Vec<Finding>,
    settings: SiteHealthSettings,
    /// When the newest link check ran; absent before the first, so "no broken links" is not read as "all clear".
    #[serde(with = "time::serde::rfc3339::option")]
    links_checked_at: Option<OffsetDateTime>,
}

/// `GET /api/admin/site-health`
pub async fn board(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(settings): State<SharedSiteSettingsRepo>,
) -> Result<Json<SiteHealthBoard>, ApiError> {
    let settings = site_blob::load::<SiteHealthSettings>(&settings).await?;
    let health = PgContentHealth::new(pool.clone());
    let (report, pages, parts) = tokio::try_join!(
        async { build_report(&pool, &settings).await },
        async { Ok(health.board_pages().await?) },
        async { Ok::<_, ApiError>(health.series_parts().await?) },
    )?;

    let mut broken = report.broken_links_per_page();
    let mut without_alt = report.images_without_alt_per_page();
    let mut orphans = report.orphans_with_suggestions();
    let pages: Vec<PageFacts> = pages
        .into_iter()
        .map(|page| PageFacts {
            broken_links: broken.remove(&page.slug).unwrap_or(0),
            images_without_alt: without_alt.remove(&page.slug).unwrap_or(0),
            no_inbound_links: orphans.remove(&page.slug),
            is_post: page.kind == "post",
            slug: page.slug,
            title: page.title,
            updated_at: page.updated_at,
            has_cover: page.has_cover,
        })
        .collect();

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
    let series: Vec<SeriesFacts> = series.into_values().collect();

    Ok(Json(SiteHealthBoard {
        findings: evaluate(&pages, &series, &settings, OffsetDateTime::now_utc()),
        settings,
        links_checked_at: report.links_checked_at(),
    }))
}
