//! Seed CLI: inserts demo/placeholder content so a fresh database has something
//! to render. The backend already adds missing seed content on every start
//! (ADR-065); this is for the explicit cases, above all `--refresh`, which is the
//! one mode that overwrites the owner's copy of seed pages.
//!
//! Flags:
//!   (none)       seed content + demo activity, skipping what already exists
//!   --content    seed content only (posts/pages/wiki)
//!   --demo       seed demo activity only: analytics, notifications, drafts,
//!                comments and the rest (infra/seed_demo.rs; each block runs once)
//!   --landing    seed only the "home" page — no demo posts/wiki
//!   --wiki       seed only the wiki entries — no demo posts/pages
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
    let demo_flag = args.iter().any(|a| a == "--demo");
    let landing_flag = args.iter().any(|a| a == "--landing");
    let wiki_flag = args.iter().any(|a| a == "--wiki");
    // No group flag means "seed everything" — the common case for populating a fresh DB.
    let any_specific = content_flag || demo_flag || landing_flag || wiki_flag;
    let (seed_content, seed_demo) = if any_specific {
        (content_flag, demo_flag)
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

    if seed_demo && let Err(e) = genuine_dev::infra::seed_demo::seed_demo(&pool).await {
        eprintln!("seed_demo error: {e}");
        std::process::exit(1);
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
        demo = seed_demo,
        landing = landing_flag,
        wiki = wiki_flag,
        refresh,
        "seed complete"
    );
}
