//! What the model already judged about the owner's notes, so a clean-up asks about each pair of wordings once
//! (docs/AGENT-PLAN.md §54). A verdict is found by the words it was given for, not by the notes' ids: edit a note, or the
//! style sheet, and the question is a new one.

use std::collections::HashMap;

use serde::Serialize;
use serde::de::DeserializeOwned;
use sha2::{Digest, Sha256};
use sqlx::PgPool;
use uuid::Uuid;

use crate::error::AppError;

/// Verdicts by the key of what was compared.
pub type Known<V> = HashMap<String, V>;

/// A verdict the model has just given.
#[derive(Debug)]
pub struct Fresh<V> {
    pub key: String,
    pub memory: Uuid,
    /// The other note, when two notes were compared.
    pub other: Option<Uuid>,
    pub verdict: V,
}

/// The key of a comparison: what kind it was and the exact words on each side.
pub fn key(kind: &str, left: &str, right: &str) -> String {
    let mut digest = Sha256::new();
    for part in [kind, left, right] {
        digest.update(part.len().to_le_bytes());
        digest.update(part);
    }
    digest
        .finalize()
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

/// The stored verdicts among `keys`. One that can no longer be read is left out, so it is asked again.
pub async fn load<V: DeserializeOwned>(
    pool: &PgPool,
    keys: &[String],
) -> Result<Known<V>, AppError> {
    let rows: Vec<(String, serde_json::Value)> =
        sqlx::query_as("select key, verdict from agent_memory_verdicts where key = any($1)")
            .bind(keys)
            .fetch_all(pool)
            .await?;
    Ok(rows
        .into_iter()
        .filter_map(|(key, verdict)| Some((key, serde_json::from_value(verdict).ok()?)))
        .collect())
}

/// Keeps what was just judged. A note deleted while the model was thinking takes its verdict with it.
pub async fn store<V: Serialize>(pool: &PgPool, fresh: &[Fresh<V>]) -> Result<(), AppError> {
    for item in fresh {
        let Ok(verdict) = serde_json::to_value(&item.verdict) else {
            continue;
        };
        sqlx::query(
            "insert into agent_memory_verdicts (key, memory_id, other_id, verdict)
             select $1, $2, $3, $4
             where exists (select 1 from agent_memories where id = $2)
               and ($3::uuid is null or exists (select 1 from agent_memories where id = $3))
             on conflict (key) do update
                set memory_id = excluded.memory_id, other_id = excluded.other_id,
                    verdict = excluded.verdict, judged_at = now()",
        )
        .bind(&item.key)
        .bind(item.memory)
        .bind(item.other)
        .bind(verdict)
        .execute(pool)
        .await?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::key;

    #[test]
    fn a_key_changes_with_the_kind_the_words_and_where_one_side_ends() {
        let pair = key("pair", "ab", "c");
        assert_eq!(pair, key("pair", "ab", "c"));
        assert_ne!(pair, key("sheet", "ab", "c"));
        assert_ne!(pair, key("pair", "a", "bc"));
        assert_ne!(pair, key("pair", "c", "ab"));
    }
}
