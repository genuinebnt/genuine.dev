//! The action journal (docs/AGENT-PLAN.md §56): what the assistant changed, and how to take it back. A row is never edited
//! except to say it was undone; undoing adds a row that is the inverse, so redo is undoing the undo.

use serde::Serialize;
use serde_json::Value;
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

/// One change.
#[derive(Debug, Clone, Serialize, sqlx::FromRow)]
pub struct Entry {
    pub id: Uuid,
    pub run_id: Option<Uuid>,
    pub actor: String,
    pub tool: String,
    pub target_kind: String,
    pub target_id: String,
    pub before: Value,
    pub after: Value,
    pub state: String,
    pub parent_id: Option<Uuid>,
    #[serde(with = "time::serde::rfc3339")]
    pub created_at: OffsetDateTime,
}

/// The columns of an [`Entry`]; a macro because sqlx only takes SQL that is known at compile time.
macro_rules! columns {
    () => {
        "id, run_id, actor, tool, target_kind, target_id, before, after, state, parent_id, created_at"
    };
}

/// Writes down a change the assistant has made.
pub async fn record(
    pool: &PgPool,
    run: Uuid,
    tool: &str,
    target: (&str, &str),
    before: &Value,
    after: &Value,
) -> Result<Uuid, sqlx::Error> {
    let id = Uuid::now_v7();
    sqlx::query(
        "insert into action_journal (id, run_id, tool, target_kind, target_id, before, after)
         values ($1, $2, $3, $4, $5, $6, $7)",
    )
    .bind(id)
    .bind(run)
    .bind(tool)
    .bind(target.0)
    .bind(target.1)
    .bind(before)
    .bind(after)
    .execute(pool)
    .await?;
    Ok(id)
}

/// The changes one run made, oldest first, with the undos and redos that followed.
pub async fn for_run(pool: &PgPool, run: Uuid) -> Result<Vec<Entry>, sqlx::Error> {
    sqlx::query_as(concat!(
        "select ",
        columns!(),
        " from action_journal where run_id = $1 order by created_at, id"
    ))
    .bind(run)
    .fetch_all(pool)
    .await
}

pub async fn get(pool: &PgPool, id: Uuid) -> Result<Option<Entry>, sqlx::Error> {
    sqlx::query_as(concat!(
        "select ",
        columns!(),
        " from action_journal where id = $1"
    ))
    .bind(id)
    .fetch_optional(pool)
    .await
}

/// Records that `entry` was taken back (`target` is the new address of the thing when putting it back gave it one): it becomes `undone` and its inverse is added as an applied row. Returns the
/// inverse, or `None` when another undo got there first (the change was already taken back, which is what was wanted).
pub async fn mark_undone(
    pool: &PgPool,
    entry: &Entry,
    target: Option<&str>,
) -> Result<Option<Entry>, sqlx::Error> {
    let mut tx = pool.begin().await?;
    let claimed = sqlx::query(
        "update action_journal set state = 'undone' where id = $1 and state = 'applied'",
    )
    .bind(entry.id)
    .execute(&mut *tx)
    .await?
    .rows_affected();
    if claimed == 0 {
        return Ok(None);
    }
    let inverse: Entry = sqlx::query_as(concat!(
        "insert into action_journal (id, run_id, actor, tool, target_kind, target_id, before, after, parent_id)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         returning ",
        columns!()
    ))
    .bind(Uuid::now_v7())
    .bind(entry.run_id)
    .bind(&entry.actor)
    .bind(&entry.tool)
    .bind(&entry.target_kind)
    .bind(target.unwrap_or(&entry.target_id))
    .bind(&entry.after)
    .bind(&entry.before)
    .bind(entry.id)
    .fetch_one(&mut *tx)
    .await?;
    tx.commit().await?;
    Ok(Some(inverse))
}
