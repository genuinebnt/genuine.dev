//! Link suggestions left when a post is published (AGENT-PLAN §34 W5): a published page that names another without
//! linking it gets a proposal in the inbox to make the name a wikilink. No model is called: the names are the page's
//! title and lead term (`domain::link_suggestion`), and only plain prose counts. Accepting stages the edit in the
//! editor, since a published page is never changed behind the owner's back. Only a page published within the last day
//! is looked at, so a first start does not work through the whole backlog of publish events.

use agent_ports::stores::{ProposalFilter, ProposalState};
use serde_json::Value;
use sqlx::PgPool;

use crate::cpu;
use crate::domain::link_suggestion::{find_name, page_names, unique_quote};
use crate::error::AppError;
use crate::infra::agent::inbox_settings;
use crate::infra::agent::proposals::{self, ReplaceText, Source};
use crate::infra::agent::stores::Stores;
use crate::infra::agent::workflows::POST_PUBLISHED;
use crate::infra::events::{Consumer, Event};

/// Suggestions on the new page, and on the older pages that name it: each capped, so one publish never floods the inbox.
const MAX_ON_NEW: usize = 3;
const MAX_ELSEWHERE: usize = 3;

struct Page {
    slug: String,
    title: String,
    body: String,
    prose: render::editor::Prose,
    /// Published within the last day.
    just_published: bool,
}

/// One link to suggest: on `on`, make `quote` read `replacement`.
struct Suggestion {
    on: String,
    to: String,
    quote: String,
    replacement: String,
    why: String,
}

/// The first place `from` names `target` in plain prose, as an edit; `None` when it already links it or never names it.
fn suggest(from: &Page, target: &Page) -> Option<Suggestion> {
    let linked = |href: &String| {
        href == &target.slug
            || href
                .trim_end_matches('/')
                .ends_with(&format!("/{}", target.slug))
    };
    if from.prose.links.iter().any(linked) || target.slug.contains(['|', ']']) {
        return None;
    }
    let occurs_once = |quote: &str| {
        from.body.matches(quote).count() == 1
            && from
                .prose
                .textblocks
                .iter()
                .map(|block| block.matches(quote).count())
                .sum::<usize>()
                == 1
    };
    page_names(&target.title).into_iter().find_map(|name| {
        from.prose.plain.iter().find_map(|run| {
            let hit = find_name(run, name)?;
            let phrase = &run[hit.clone()];
            if phrase.contains(['|', ']']) {
                return None;
            }
            let quote = unique_quote(run, hit, occurs_once)?;
            Some(Suggestion {
                on: from.slug.clone(),
                to: target.slug.clone(),
                quote: quote.to_owned(),
                replacement: quote.replacen(phrase, &format!("[[{}|{phrase}]]", target.slug), 1),
                why: format!("It names “{}” without linking it", target.title),
            })
        })
    })
}

pub struct PublishLinks {
    pool: PgPool,
    stores: Stores,
}

impl PublishLinks {
    pub fn new(pool: PgPool, stores: Stores) -> Self {
        Self { pool, stores }
    }

    async fn published_pages(&self) -> Result<Vec<Page>, AppError> {
        let rows: Vec<(String, String, String, bool)> = sqlx::query_as(
            "select slug, title, body_markdown, coalesce(published_at > now() - interval '1 day', false) \
             from documents where status = 'published' order by published_at desc nulls last",
        )
        .fetch_all(&self.pool)
        .await?;
        let pages = move || {
            rows.into_iter()
                .map(|(slug, title, body, just_published)| Page {
                    prose: render::editor::prose(&body),
                    slug,
                    title,
                    body,
                    just_published,
                })
                .collect()
        };
        Ok(cpu::run(pages).await?)
    }

    /// Whether this link is already waiting or was turned down, so republishing never asks twice.
    async fn already_asked(&self, on: &str, to: &str) -> Result<bool, AppError> {
        let answered_or_waiting = ProposalFilter {
            states: vec![ProposalState::Pending, ProposalState::Rejected],
            target: Some(on.to_owned()),
            ..ProposalFilter::default()
        };
        let link = format!("[[{to}|");
        let asked = self.stores.proposals.list(&answered_or_waiting).await?;
        Ok(asked.iter().any(|proposal| {
            proposal.asked.payload["replacement"]
                .as_str()
                .is_some_and(|replacement| replacement.contains(&link))
        }))
    }

    async fn leave_suggestions(&self, published: &str) -> Result<(), AppError> {
        if !inbox_settings::load(&self.pool).await.publishing {
            return Ok(());
        }
        let pages = self.published_pages().await?;
        let Some(new) = pages
            .iter()
            .find(|page| page.slug == published && page.just_published)
        else {
            return Ok(());
        };
        let others = || pages.iter().filter(|page| page.slug != new.slug);
        let suggestions: Vec<_> = cpu::in_place(|| {
            let on_new = others()
                .filter_map(|other| suggest(new, other))
                .take(MAX_ON_NEW);
            let elsewhere = others()
                .filter_map(|other| suggest(other, new))
                .take(MAX_ELSEWHERE);
            on_new.chain(elsewhere).collect()
        });
        for suggestion in suggestions {
            if self.already_asked(&suggestion.on, &suggestion.to).await? {
                continue;
            }
            let stored = proposals::submit_replace_text(
                &self.pool,
                &self.stores,
                None,
                Source::Publishing,
                &ReplaceText {
                    slug: &suggestion.on,
                    quote: &suggestion.quote,
                    replacement: &suggestion.replacement,
                    why: Some(&suggestion.why),
                },
            )
            .await;
            match stored {
                Ok(_) => {}
                // The inbox is full: these are only suggestions, and waiting for room would hold up every later event.
                Err(AppError::Validation(reason)) => {
                    tracing::info!(%reason, "link suggestions were not left");
                    break;
                }
                Err(error) => return Err(error),
            }
        }
        Ok(())
    }
}

impl Consumer for PublishLinks {
    fn name(&self) -> &'static str {
        "agent.publish_links"
    }

    fn wants(&self, kind: &str) -> bool {
        kind == POST_PUBLISHED
    }

    async fn handle(&self, event: &Event) -> Result<(), AppError> {
        match event.payload.get("slug").and_then(Value::as_str) {
            Some(slug) => self.leave_suggestions(slug).await,
            None => Ok(()),
        }
    }
}
