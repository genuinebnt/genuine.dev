//! Series: a named, ordered run of posts, and a post's place in one.

use super::{DomainError, Slug};

/// Which series a document belongs to, and where in it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SeriesPlacement {
    pub slug: String,
    pub name: String,
    /// 1-based reading position, unique within the series and without gaps.
    pub part: i32,
}

/// Whether the author is still adding parts.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SeriesStatus {
    InProgress,
    Complete,
}

impl SeriesStatus {
    pub fn as_str(&self) -> &'static str {
        match self {
            SeriesStatus::InProgress => "in_progress",
            SeriesStatus::Complete => "complete",
        }
    }

    pub fn parse(value: &str) -> Result<Self, DomainError> {
        match value {
            "in_progress" => Ok(SeriesStatus::InProgress),
            "complete" => Ok(SeriesStatus::Complete),
            other => Err(DomainError::Validation(format!(
                "unknown series status: {other}"
            ))),
        }
    }
}

/// The series record: what the Series page and the Library edit.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Series {
    pub slug: Slug,
    pub name: String,
    pub description: String,
    pub status: SeriesStatus,
    /// Titles of parts announced but not written yet, read after the written ones.
    pub planned_parts: Vec<String>,
}

impl Series {
    /// A series as the owner describes it. The slug comes from the name, so the
    /// same name always means the same series.
    pub fn new(
        name: &str,
        description: &str,
        status: SeriesStatus,
        planned_parts: Vec<String>,
    ) -> Result<Self, DomainError> {
        let name = name.trim();
        if name.is_empty() || name.chars().count() > 120 {
            return Err(DomainError::Validation(
                "series name must be 1 to 120 characters".to_owned(),
            ));
        }
        let slug = Slug::from_title(name).map_err(|_| {
            DomainError::Validation("series name needs a letter or digit".to_owned())
        })?;
        let planned_parts = planned_parts
            .into_iter()
            .map(|title| title.trim().to_owned())
            .filter(|title| !title.is_empty())
            .collect();
        Ok(Self {
            slug,
            name: name.to_owned(),
            description: description.trim().to_owned(),
            status,
            planned_parts,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_slug_is_derived_from_the_name() {
        let series = Series::new(
            "Lock-free data structures in Rust",
            "",
            SeriesStatus::InProgress,
            vec![],
        )
        .unwrap();
        assert_eq!(series.slug.as_str(), "lock-free-data-structures-in-rust");
    }

    #[test]
    fn rejects_a_blank_name_or_one_without_letters() {
        assert!(Series::new("  ", "", SeriesStatus::InProgress, vec![]).is_err());
        assert!(Series::new("—", "", SeriesStatus::InProgress, vec![]).is_err());
    }

    #[test]
    fn drops_blank_planned_parts() {
        let series = Series::new(
            "db",
            "",
            SeriesStatus::Complete,
            vec![" A Treiber stack ".to_owned(), "  ".to_owned()],
        )
        .unwrap();
        assert_eq!(series.planned_parts, vec!["A Treiber stack".to_owned()]);
    }

    #[test]
    fn parses_only_known_statuses() {
        assert_eq!(SeriesStatus::parse("complete"), Ok(SeriesStatus::Complete));
        assert!(SeriesStatus::parse("archived").is_err());
    }
}
