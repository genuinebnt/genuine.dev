//! How the owner spells things: the names a listener would otherwise get wrong ("sqlx", "Raft", "axum").

use std::collections::HashSet;

use sqlx::PgPool;

use crate::error::AppError;

/// Enough for a blog's own terms, and short enough to go with every recording.
const MAX_TERMS: usize = 150;

/// Glossary terms first, then the words in the writing checker's dictionary, tags by how often they are used, and the
/// titles of the latest documents.
pub async fn of_the_site(pool: &PgPool) -> Result<Vec<String>, AppError> {
    let glossary = sqlx::query_scalar("select term from glossary_terms order by lower(term)")
        .fetch_all(pool)
        .await?;
    let dictionary = super::grammar_settings::PgGrammarSettings::new(pool.clone())
        .words()
        .await?;
    let tags = sqlx::query_scalar(
        "select t.name from tags t left join document_tags d on d.tag_id = t.id
         group by t.name order by count(d.tag_id) desc, t.name",
    )
    .fetch_all(pool)
    .await?;
    let titles =
        sqlx::query_scalar("select title from documents order by updated_at desc limit 30")
            .fetch_all(pool)
            .await?;
    Ok(first_of_each([glossary, dictionary, tags, titles]))
}

fn first_of_each(sources: [Vec<String>; 4]) -> Vec<String> {
    let mut seen = HashSet::new();
    sources
        .into_iter()
        .flatten()
        .map(|term| term.trim().to_owned())
        .filter(|term| !term.is_empty() && seen.insert(term.to_lowercase()))
        .take(MAX_TERMS)
        .collect()
}

#[cfg(test)]
mod tests {
    use super::first_of_each;

    #[test]
    fn a_term_is_named_once_as_its_first_source_spells_it() {
        let words = |list: &[&str]| list.iter().map(|word| (*word).to_owned()).collect();
        let named = first_of_each([
            words(&["Raft", "WAL"]),
            words(&["sqlx", " "]),
            words(&["raft", "rust"]),
            words(&[]),
        ]);
        assert_eq!(named, ["Raft", "WAL", "sqlx", "rust"]);
    }
}
