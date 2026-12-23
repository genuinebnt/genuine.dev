//! How long the usage log is kept: each request for 90 days, its day's totals for good (docs/redesign/AiUsage.html, "What is
//! kept").

use sqlx::PgPool;

/// Days a request keeps its own row.
pub const KEEP_DAYS: i32 = 90;

/// Adds the requests of days that are past their keep time to the days' totals and deletes them, whole days (UTC) at a time.
/// One statement, so a request is never counted twice nor lost.
pub async fn trim(pool: &PgPool) -> Result<u64, sqlx::Error> {
    Ok(sqlx::query(
        "with gone as (
             delete from ai_calls
             where created_at < (date_trunc('day', now() at time zone 'utc') - make_interval(days => $1)) at time zone 'utc'
             returning *),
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
         select id from gone",
    )
    .bind(KEEP_DAYS)
    .fetch_all(pool)
    .await?
    .len() as u64)
}
