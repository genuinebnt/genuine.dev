//! Seed CLI: inserts demo/placeholder content so a fresh database has something
//! to render. Safe to run against production (operator-triggered, not automatic)
//! but the content itself is sample data — replace it via the admin editor
//! before sharing the site.
//!
//! Flags:
//!   (none)       seed content + analytics, skipping what already exists
//!   --content    seed content only (posts/projects/pages/wiki)
//!   --analytics  seed analytics only (dev builds only — fabricated traffic data
//!                is never compiled into release builds; see infra/seed_analytics.rs)
//!   --landing    seed only the "home" and "about" pages — no demo posts/projects/wiki
//!   --wiki       seed only the wiki entries — no demo posts/projects/pages
//!   --refresh    re-render and upsert every seed document (content group only)

use std::env;

#[tokio::main]
async fn main() {
    genuine_dev::telemetry::init();
    #[cfg(debug_assertions)]
    let _ = dotenvy::dotenv_override();
    #[cfg(not(debug_assertions))]
    let _ = dotenvy::dotenv();

    let args: Vec<String> = env::args().collect();
    let refresh = args.iter().any(|a| a == "--refresh");
    let content_flag = args.iter().any(|a| a == "--content");
    let analytics_flag = args.iter().any(|a| a == "--analytics");
    let landing_flag = args.iter().any(|a| a == "--landing");
    let wiki_flag = args.iter().any(|a| a == "--wiki");
    // No group flag means "seed everything" — the common case for populating a fresh DB.
    let any_specific = content_flag || analytics_flag || landing_flag || wiki_flag;
    let (seed_content, seed_analytics) = if any_specific {
        (content_flag, analytics_flag)
    } else {
        (true, true)
    };

    let config = match genuine_dev::config::Config::from_env() {
        Ok(c) => c,
        Err(e) => {
            eprintln!("config error: {e}");
            std::process::exit(1);
        }
    };

    let pool = match genuine_dev::infra::db::connect(&config.database_url).await {
        Ok(p) => p,
        Err(e) => {
            eprintln!("database error: {e}");
            std::process::exit(1);
        }
    };

    if let Err(e) = genuine_dev::infra::db::migrate(&pool).await {
        eprintln!("migrate error: {e}");
        std::process::exit(1);
    }

    if seed_content {
        if refresh {
            if let Err(e) = genuine_dev::infra::seed::seed_refresh(&pool).await {
                eprintln!("seed_refresh error: {e}");
                std::process::exit(1);
            }
        } else {
            if let Err(e) = genuine_dev::infra::seed::seed_if_empty(&pool).await {
                eprintln!("seed_if_empty error: {e}");
                std::process::exit(1);
            }
            if let Err(e) = genuine_dev::infra::seed::seed_missing(&pool).await {
                eprintln!("seed_missing error: {e}");
                std::process::exit(1);
            }
        }
    }

    if seed_analytics {
        seed_analytics_if_available(&pool).await;
    }

    if landing_flag && let Err(e) = genuine_dev::infra::seed::seed_landing_page(&pool).await {
        eprintln!("seed_landing_page error: {e}");
        std::process::exit(1);
    }

    if wiki_flag && let Err(e) = genuine_dev::infra::seed::seed_wiki(&pool).await {
        eprintln!("seed_wiki error: {e}");
        std::process::exit(1);
    }

    tracing::info!(
        content = seed_content,
        analytics = seed_analytics,
        landing = landing_flag,
        wiki = wiki_flag,
        refresh,
        "seed complete"
    );
}

#[cfg(debug_assertions)]
async fn seed_analytics_if_available(pool: &sqlx::PgPool) {
    if let Err(e) = genuine_dev::infra::seed_analytics::seed_if_empty(pool).await {
        eprintln!("seed_analytics error: {e}");
        std::process::exit(1);
    }
}

#[cfg(not(debug_assertions))]
async fn seed_analytics_if_available(_pool: &sqlx::PgPool) {
    eprintln!(
        "--analytics is dev-only: fabricated traffic data is never compiled into release builds; ignoring"
    );
}
