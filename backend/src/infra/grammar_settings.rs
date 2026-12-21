//! The owner's grammar tuning: extra known words and switched-off rules (migrations 0058, 0059).

use std::collections::HashSet;

use sqlx::PgPool;

use crate::error::AppError;
use crate::infra::grammar::CheckProfile;

pub struct PgGrammarSettings {
    pool: PgPool,
}

impl PgGrammarSettings {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    /// The owner's words, sorted A to Z.
    pub async fn words(&self) -> Result<Vec<String>, AppError> {
        Ok(
            sqlx::query_scalar("select word from grammar_dictionary order by lower(word)")
                .fetch_all(&self.pool)
                .await?,
        )
    }

    pub async fn add_word(&self, word: &str) -> Result<(), AppError> {
        sqlx::query("insert into grammar_dictionary (word) values ($1) on conflict do nothing")
            .bind(word)
            .execute(&self.pool)
            .await?;
        Ok(())
    }

    pub async fn remove_word(&self, word: &str) -> Result<(), AppError> {
        sqlx::query("delete from grammar_dictionary where word = $1")
            .bind(word)
            .execute(&self.pool)
            .await?;
        Ok(())
    }

    pub async fn disabled_rules(&self) -> Result<HashSet<String>, AppError> {
        let rules: Vec<String> = sqlx::query_scalar("select rule from grammar_disabled_rules")
            .fetch_all(&self.pool)
            .await?;
        Ok(rules.into_iter().collect())
    }

    pub async fn set_rule_enabled(&self, rule: &str, enabled: bool) -> Result<(), AppError> {
        if enabled {
            sqlx::query("delete from grammar_disabled_rules where rule = $1")
                .bind(rule)
                .execute(&self.pool)
                .await?;
        } else {
            sqlx::query(
                "insert into grammar_disabled_rules (rule) values ($1) on conflict do nothing",
            )
            .bind(rule)
            .execute(&self.pool)
            .await?;
        }
        Ok(())
    }

    /// Everything a check needs. Topic and tag names and glossary terms are the site's technical
    /// vocabulary by definition, never typos (AGENT-PLAN §65.2 G4).
    pub async fn profile(&self) -> Result<CheckProfile, AppError> {
        let mut extra_words = self.words().await?;
        let site_names: Vec<String> = sqlx::query_scalar(
            "select label from topics union select name from tags union select term from glossary_terms",
        )
        .fetch_all(&self.pool)
        .await?;
        extra_words.extend(vocabulary_words(&site_names));
        extra_words.sort();
        extra_words.dedup();
        Ok(CheckProfile {
            extra_words,
            disabled_rules: self.disabled_rules().await?,
        })
    }
}

/// The words inside site names, one per entry of the dictionary: a tag "lock-free queues" teaches
/// the spell checker `lock`, `free` and `queues`, because it looks words up one at a time.
fn vocabulary_words(names: &[String]) -> Vec<String> {
    names
        .iter()
        .flat_map(|name| name.split(|c: char| !(c.is_alphanumeric() || c == '\'' || c == '_')))
        .filter(|word| !word.is_empty())
        .map(str::to_owned)
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn site_names_teach_the_checker_each_of_their_words() {
        let names = [
            "Lock-free queues".to_owned(),
            "ABA problem".to_owned(),
            "epoch_gc".to_owned(),
        ];
        assert_eq!(
            vocabulary_words(&names),
            ["Lock", "free", "queues", "ABA", "problem", "epoch_gc"]
        );
    }
}
