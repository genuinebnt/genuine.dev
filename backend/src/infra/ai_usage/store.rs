//! The usage log in this app's own tables: `ai_calls`, a row for each request, and `ai_call_days`, what the rows of a day
//! came to once they are gone. The pages under Analytics read both tables themselves; what decides whether a request may
//! leave goes through [`UsageStore`].

use std::collections::BTreeMap;

use agent_ports::BoxFuture;
use agent_ports::stores::{ModelCall, Spending, StoreFailed, Subject, UsageStore};
use serde_json::Value;
use sqlx::PgPool;
use uuid::Uuid;

/// The kind of a [`Subject`] that names a post by its slug.
pub(super) const POST_BY_SLUG: &str = "document";
/// The same by its id.
pub(super) const POST_BY_ID: &str = "document-id";

/// See the module's own words.
pub struct PgUsage {
    pool: PgPool,
}

impl PgUsage {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

fn failed(error: impl std::fmt::Display) -> StoreFailed {
    StoreFailed(error.to_string())
}

fn whole(number: u64) -> i64 {
    i64::try_from(number).unwrap_or(i64::MAX)
}

fn counted(number: i64) -> u64 {
    u64::try_from(number).unwrap_or_default()
}

/// The post a call was about, by id or by slug.
fn post(about: Option<&Subject>) -> Result<(Option<Uuid>, Option<&str>), StoreFailed> {
    let Some(about) = about else {
        return Ok((None, None));
    };
    match about.kind.as_str() {
        POST_BY_ID => Ok((Some(about.reference.parse().map_err(failed)?), None)),
        POST_BY_SLUG => Ok((None, Some(&about.reference))),
        other => Err(failed(format!("a call is about a post, not a {other}"))),
    }
}

#[derive(sqlx::FromRow)]
struct SpendingRow {
    feature: String,
    calls: i64,
    answered: i64,
    input_tokens: i64,
    output_tokens: i64,
    cost_usd: f64,
}

impl UsageStore for PgUsage {
    fn record(&self, call: ModelCall) -> BoxFuture<'_, Result<(), StoreFailed>> {
        Box::pin(async move {
            let (document, slug) = post(call.about.as_ref())?;
            sqlx::query(
                "insert into ai_calls (feature, label, input_tokens, output_tokens, cost_usd, cache_read_tokens, \
                 cache_write_tokens, agent, provider, model, took_ms, outcome, started_by, action_id, run_id, document_id, \
                 sent_hash, asked_for, held) \
                 values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, \
                 coalesce($16, (select id from documents where slug = $17 limit 1)), $18, $19, $20)",
            )
            .bind(call.purpose)
            .bind(call.label)
            .bind(whole(call.input_tokens))
            .bind(whole(call.output_tokens))
            .bind(call.cost_usd)
            .bind(whole(call.cache_read_tokens))
            .bind(whole(call.cache_write_tokens))
            .bind(call.agent)
            .bind(call.provider)
            .bind(call.model)
            .bind(call.took_ms.map(whole))
            .bind(call.outcome.key())
            .bind(call.started_by)
            .bind(call.action)
            .bind(call.run.map(|run| run.0))
            .bind(document)
            .bind(slug)
            .bind(call.sent_hash)
            .bind((!call.asked_for.is_empty()).then_some(call.asked_for))
            .bind(Some(call.detail).filter(|detail| *detail != Value::Null))
            .execute(&self.pool)
            .await
            .map_err(failed)?;
            Ok(())
        })
    }

    fn judge(&self, action: Uuid, useful: bool) -> BoxFuture<'_, Result<(), StoreFailed>> {
        Box::pin(async move {
            sqlx::query("update ai_calls set useful = $2 where action_id = $1")
                .bind(action)
                .bind(useful)
                .execute(&self.pool)
                .await
                .map_err(failed)?;
            Ok(())
        })
    }

    fn since(
        &self,
        from_ms: u64,
    ) -> BoxFuture<'_, Result<BTreeMap<String, Spending>, StoreFailed>> {
        Box::pin(async move {
            let rows: Vec<SpendingRow> = sqlx::query_as(
                "select feature, count(*) as calls, count(*) filter (where outcome = 'ok') as answered, \
                        coalesce(sum(input_tokens), 0)::int8 as input_tokens, \
                        coalesce(sum(output_tokens), 0)::int8 as output_tokens, \
                        coalesce(sum(cost_usd), 0)::float8 as cost_usd \
                 from ai_calls where created_at >= to_timestamp($1 / 1000.0) group by feature",
            )
            .bind(whole(from_ms))
            .fetch_all(&self.pool)
            .await
            .map_err(failed)?;
            let spending = |row: SpendingRow| {
                let spent = Spending {
                    calls: counted(row.calls),
                    answered: counted(row.answered),
                    input_tokens: counted(row.input_tokens),
                    output_tokens: counted(row.output_tokens),
                    cost_usd: row.cost_usd,
                };
                (row.feature, spent)
            };
            Ok(rows.into_iter().map(spending).collect())
        })
    }

    /// Adds the requests to the totals of their days (UTC) as they go, in one statement, so none is counted twice nor lost.
    fn forget(&self, before_ms: u64) -> BoxFuture<'_, Result<u64, StoreFailed>> {
        Box::pin(async move {
            let gone: i64 = sqlx::query_scalar(
                "with gone as (
                     delete from ai_calls where created_at < to_timestamp($1 / 1000.0) returning *),
                 added as (
                     insert into ai_call_days (day, feature, model, started_by, requests, failed, input_tokens, output_tokens, cost_usd)
                     select (created_at at time zone 'utc')::date, feature, coalesce(model, ''), coalesce(started_by, ''), count(*),
                            count(*) filter (where outcome not in ('ok', 'stopped')), sum(input_tokens), sum(output_tokens),
                            coalesce(sum(cost_usd), 0)
                     from gone group by 1, 2, 3, 4
                     on conflict (day, feature, model, started_by) do update set
                         requests = ai_call_days.requests + excluded.requests,
                         failed = ai_call_days.failed + excluded.failed,
                         input_tokens = ai_call_days.input_tokens + excluded.input_tokens,
                         output_tokens = ai_call_days.output_tokens + excluded.output_tokens,
                         cost_usd = ai_call_days.cost_usd + excluded.cost_usd)
                 select count(*) from gone",
            )
            .bind(whole(before_ms))
            .fetch_one(&self.pool)
            .await
            .map_err(failed)?;
            Ok(counted(gone))
        })
    }
}
