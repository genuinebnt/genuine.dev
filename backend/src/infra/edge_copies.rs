//! Copies of public pages and answers that Cloudflare keeps near the readers (docs/EDGE-COPIES.md): this clears them when
//! something a reader could see has changed. Postgres says when, on [`CHANNEL`] (the triggers of migration
//! `announce-public-changes`).

use std::sync::Arc;
use std::time::Duration;

use serde_json::json;
use sqlx::postgres::PgListener;
use tokio::sync::Notify;
use tokio::time::{Instant, sleep, sleep_until};

use crate::config::CloudflareZone;

const CHANNEL: &str = "public_changes";
/// The wait before listening again after the connection was lost.
const LISTEN_AGAIN: Duration = Duration::from_secs(5);
const REQUEST_TIMEOUT: Duration = Duration::from_secs(10);
/// Changes that come together are cleared together.
const TOGETHER: Duration = Duration::from_millis(200);
/// Between two clearings. Cloudflare's free plan allows 25 at once and 5 more each minute.
const APART: Duration = Duration::from_secs(5);
/// A page made right after a change may still hold what this process or the page server remembered from before it, for a
/// minute at most. The copies are cleared once more when that is over.
const ONCE_MORE_AFTER: Duration = Duration::from_secs(65);
/// The waits before trying a refused clearing again; the last one repeats until it works.
const TRY_AGAIN_AFTER: [Duration; 3] = [
    Duration::from_secs(2),
    Duration::from_secs(15),
    Duration::from_secs(60),
];

/// Whether copies may be kept, and the way to say that they are out of date.
#[derive(Clone, Default)]
pub struct EdgeCopies(Option<Arc<Notify>>);

impl EdgeCopies {
    /// Clears `site`'s copies in `zone` at every change from now on. Without a zone nothing is kept, and nothing cleared.
    pub fn spawn(zone: Option<CloudflareZone>, site: &str, database_url: String) -> Self {
        let Some((zone, host)) = zone.zip(host_of(site)) else {
            return Self::default();
        };
        let changed = Arc::new(Notify::new());
        tokio::spawn(listen(database_url, changed.clone()));
        tokio::spawn(clear_at_changes(zone, host, changed.clone()));
        Self(Some(changed))
    }

    #[cfg(test)]
    pub(crate) fn somewhere() -> Self {
        Self(Some(Arc::default()))
    }

    pub fn kept(&self) -> bool {
        self.0.is_some()
    }

    /// What was kept so far may be wrong.
    pub fn out_of_date(&self) {
        if let Some(changed) = &self.0 {
            changed.notify_one();
        }
    }
}

fn host_of(site: &str) -> Option<String> {
    Some(reqwest::Url::parse(site).ok()?.host_str()?.to_owned())
}

/// A connection of its own, like `live_changes`: a listener holds it for good.
async fn listen(database_url: String, changed: Arc<Notify>) {
    loop {
        let heard = async {
            let mut listener = PgListener::connect(&database_url).await?;
            listener.listen(CHANNEL).await?;
            // What was announced before this connection is not known, at the start and after every gap.
            changed.notify_one();
            while listener.try_recv().await?.is_some() {
                changed.notify_one();
            }
            Ok::<_, sqlx::Error>(())
        };
        if let Err(error) = heard.await {
            tracing::warn!(%error, "could not listen for changes to the public pages");
        }
        sleep(LISTEN_AGAIN).await;
    }
}

async fn clear_at_changes(zone: CloudflareZone, host: String, changed: Arc<Notify>) {
    let client = reqwest::Client::builder()
        .timeout(REQUEST_TIMEOUT)
        .build()
        .expect("a client with nothing but a time limit");
    let mut once_more: Option<Instant> = None;
    loop {
        tokio::select! {
            () = changed.notified() => once_more = Some(Instant::now() + ONCE_MORE_AFTER),
            () = sleep_until(once_more.unwrap_or_else(Instant::now)), if once_more.is_some() => once_more = None,
        }
        sleep(TOGETHER).await;
        let mut refused = 0;
        while let Err(error) = clear(&client, &zone, &host).await {
            tracing::error!(%error, "Cloudflare kept its copies of the public pages; trying again");
            sleep(TRY_AGAIN_AFTER[refused.min(TRY_AGAIN_AFTER.len() - 1)]).await;
            refused += 1;
        }
        sleep(APART).await;
    }
}

/// Drops every copy of the site's pages and answers. Which pages a change shows on is not worth working out: a post alone is
/// on its own page, the lists, its topic, its series, the feeds, the search index and the navigation.
async fn clear(
    client: &reqwest::Client,
    zone: &CloudflareZone,
    host: &str,
) -> Result<(), reqwest::Error> {
    client
        .post(format!("{}/zones/{}/purge_cache", zone.api_url, zone.id))
        .bearer_auth(&zone.purge_token)
        .json(&json!({ "hosts": [host] }))
        .send()
        .await?
        .error_for_status()?;
    Ok(())
}
