//! What a memory is about: everything, one series or one post (docs/AGENT-PLAN.md §5). A post is named by its slug and a
//! series by its own; a rename of either carries its notes along (`follow_rename`).

use agent_ports::stores::Subject;
use serde::Deserialize;
use sqlx::PgPool;

use crate::error::AppError;

/// What one memory applies to.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Scope {
    /// Every conversation.
    Everywhere,
    /// Conversations about one series or one of its posts, by the series' slug.
    Series(String),
    /// Conversations about one post, by its slug.
    Post(String),
}

impl Scope {
    /// The stored kind, as migration 0083 names it.
    pub fn kind(&self) -> &'static str {
        match self {
            Self::Everywhere => "global",
            Self::Series(_) => "series",
            Self::Post(_) => "document",
        }
    }

    /// The slug of the series or post, when it is about one.
    pub fn reference(&self) -> Option<&str> {
        match self {
            Self::Everywhere => None,
            Self::Series(slug) | Self::Post(slug) => Some(slug),
        }
    }

    /// The same as the stores name it; nothing for everywhere.
    pub fn subject(&self) -> Option<Subject> {
        Some(Subject {
            kind: self.kind().to_owned(),
            reference: self.reference()?.to_owned(),
        })
    }

    /// The scope stored as `kind` and `reference`; `None` for a pair that names nothing.
    pub fn from_stored(kind: &str, reference: Option<&str>) -> Option<Self> {
        let reference = reference.map(str::trim).filter(|slug| !slug.is_empty());
        match (kind, reference) {
            ("global", None) => Some(Self::Everywhere),
            ("series", Some(slug)) => Some(Self::Series(slug.to_owned())),
            ("document", Some(slug)) => Some(Self::Post(slug.to_owned())),
            _ => None,
        }
    }

    /// Whether the series or post still exists: a note about nothing would never be recalled.
    pub async fn exists(&self, pool: &PgPool) -> Result<bool, AppError> {
        let sql = match self {
            Self::Everywhere => return Ok(true),
            Self::Series(_) => "select exists (select 1 from series where slug = $1)",
            Self::Post(_) => "select exists (select 1 from documents where slug = $1)",
        };
        Ok(sqlx::query_scalar(sql)
            .bind(self.reference())
            .fetch_one(pool)
            .await?)
    }
}

/// What the owner has open while they ask, as the page names it.
#[derive(Debug, Clone, Default, Deserialize)]
pub struct Open {
    /// The slug of the open post, draft or page.
    #[serde(default)]
    pub document: Option<String>,
    /// The slug of the open series page.
    #[serde(default)]
    pub series: Option<String>,
}

impl From<Scope> for Open {
    fn from(about: Scope) -> Self {
        match about {
            Scope::Everywhere => Self::default(),
            Scope::Series(slug) => Self {
                series: Some(slug),
                ..Self::default()
            },
            Scope::Post(slug) => Self {
                document: Some(slug),
                ..Self::default()
            },
        }
    }
}

/// The scopes a question asked over `open` may recall besides the global one: the post, and the series it is a part of. An
/// unknown slug (a draft not saved yet) is no scope.
pub async fn scopes_of(pool: &PgPool, open: &Open) -> Result<Vec<Scope>, AppError> {
    let mut scopes = Vec::new();
    if let Some(slug) = &open.document {
        let found: Option<Option<String>> = sqlx::query_scalar(
            "select s.slug from documents d left join series s on s.id = d.series_id where d.slug = $1",
        )
        .bind(slug)
        .fetch_optional(pool)
        .await?;
        if let Some(series) = found {
            scopes.push(Scope::Post(slug.clone()));
            scopes.extend(series.map(Scope::Series));
        }
    }
    if let Some(slug) = &open.series {
        let series = Scope::Series(slug.clone());
        if !scopes.contains(&series) && series.exists(pool).await? {
            scopes.push(series);
        }
    }
    Ok(scopes)
}

/// Moves the notes and conversations about `from` to its new slug, in the transaction that renames the post or series.
pub async fn follow_rename(
    tx: &mut sqlx::PgConnection,
    from: &Scope,
    to: &str,
) -> Result<(), sqlx::Error> {
    for sql in [
        "update agent_memories set scope_ref = $3 where scope = $1 and scope_ref = $2",
        "update agent_threads set about_ref = $3 where about_scope = $1 and about_ref = $2",
    ] {
        sqlx::query(sql)
            .bind(from.kind())
            .bind(from.reference())
            .bind(to)
            .execute(&mut *tx)
            .await?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_stored_scope_needs_a_name_exactly_when_it_is_not_global() {
        assert_eq!(Scope::from_stored("global", None), Some(Scope::Everywhere));
        assert_eq!(
            Scope::from_stored("document", Some(" wal ")),
            Some(Scope::Post("wal".to_owned()))
        );
        assert_eq!(Scope::from_stored("series", Some("  ")), None);
        assert_eq!(Scope::from_stored("global", Some("wal")), None);
        assert_eq!(Scope::from_stored("topic", Some("rust")), None);
    }
}
