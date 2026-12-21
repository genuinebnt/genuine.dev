//! Use cases for reordering content — series membership and part order, and
//! wiki-book tree placement — extracted out of `api::admin`'s reorder
//! handlers, same reasoning as `document_use_cases.rs`.

use crate::app::ports::{BookNode, ChangeNote, ContentOrderingRepository};
use crate::domain::Slug;
use crate::error::AppError;

pub struct SetSeriesPartsInput {
    pub series: Slug,
    /// Every part of the series after the change, in reading order. Empty
    /// leaves the series with no parts.
    pub slugs: Vec<String>,
}

/// Sets which posts make up a series and in what order: reorder, add at a
/// position, move from another series and remove are all this one write.
pub struct SetSeriesParts<'a, R> {
    repo: &'a R,
    note: Option<ChangeNote>,
}

impl<'a, R> SetSeriesParts<'a, R>
where
    R: ContentOrderingRepository,
{
    pub fn new(repo: &'a R) -> Self {
        Self { repo, note: None }
    }

    /// Writes `note` (the assistant's journal row) in the same transaction as the parts.
    pub fn noting(mut self, note: Option<ChangeNote>) -> Self {
        self.note = note;
        self
    }

    pub async fn execute(&self, input: SetSeriesPartsInput) -> Result<(), AppError> {
        let mut seen = std::collections::HashSet::new();
        if let Some(repeated) = input.slugs.iter().find(|slug| !seen.insert(slug.as_str())) {
            return Err(AppError::Validation(format!(
                "{repeated} is listed twice; a post is one part of a series"
            )));
        }
        self.repo
            .set_series_parts(&input.series, &input.slugs, self.note.as_ref())
            .await
    }
}

pub struct ReorderBookInput {
    pub book: String,
    pub nodes: Vec<BookNode>,
}

pub struct ReorderBook<'a, R> {
    repo: &'a R,
}

impl<'a, R> ReorderBook<'a, R>
where
    R: ContentOrderingRepository,
{
    pub fn new(repo: &'a R) -> Self {
        Self { repo }
    }

    pub async fn execute(&self, input: ReorderBookInput) -> Result<(), AppError> {
        let book = input.book.trim();
        if book.is_empty() {
            return Err(AppError::Validation("book required".to_owned()));
        }
        if input.nodes.is_empty() {
            return Err(AppError::Validation("nodes required".to_owned()));
        }
        if input
            .nodes
            .iter()
            .any(|n| n.parent.as_deref() == Some(n.slug.as_str()))
        {
            return Err(AppError::Validation(
                "a chapter cannot be its own parent".to_owned(),
            ));
        }
        self.repo.set_book_order(book, &input.nodes).await
    }
}

#[cfg(test)]
mod tests {
    use std::sync::Mutex;

    use super::*;

    #[derive(Default)]
    struct FakeOrderingRepo {
        series_calls: Mutex<Vec<(String, Vec<String>)>>,
    }

    impl ContentOrderingRepository for FakeOrderingRepo {
        async fn set_series_parts(
            &self,
            series: &Slug,
            ordered_slugs: &[String],
            _note: Option<&ChangeNote>,
        ) -> Result<(), AppError> {
            self.series_calls
                .lock()
                .unwrap()
                .push((series.as_str().to_owned(), ordered_slugs.to_vec()));
            Ok(())
        }

        async fn set_book_order(&self, _book: &str, _nodes: &[BookNode]) -> Result<(), AppError> {
            Ok(())
        }
    }

    fn node(slug: &str, parent: Option<&str>) -> BookNode {
        BookNode {
            slug: slug.to_owned(),
            parent: parent.map(str::to_owned),
            order: 0,
        }
    }

    fn series(slug: &str) -> Slug {
        Slug::parse(slug).unwrap()
    }

    #[tokio::test]
    async fn set_series_parts_rejects_a_post_listed_twice() {
        let repo = FakeOrderingRepo::default();
        let err = SetSeriesParts::new(&repo)
            .execute(SetSeriesPartsInput {
                series: series("rust-async"),
                slugs: vec!["a".to_owned(), "b".to_owned(), "a".to_owned()],
            })
            .await
            .unwrap_err();
        assert!(matches!(err, AppError::Validation(_)));
        assert!(repo.series_calls.lock().unwrap().is_empty());
    }

    #[tokio::test]
    async fn set_series_parts_accepts_an_empty_series() {
        let repo = FakeOrderingRepo::default();
        SetSeriesParts::new(&repo)
            .execute(SetSeriesPartsInput {
                series: series("rust-async"),
                slugs: vec![],
            })
            .await
            .unwrap();
        let calls = repo.series_calls.lock().unwrap();
        assert_eq!(calls.as_slice(), [("rust-async".to_owned(), vec![])]);
    }

    #[tokio::test]
    async fn reorder_book_rejects_a_blank_book() {
        let repo = FakeOrderingRepo::default();
        let err = ReorderBook::new(&repo)
            .execute(ReorderBookInput {
                book: " ".to_owned(),
                nodes: vec![node("intro", None)],
            })
            .await
            .unwrap_err();
        assert!(matches!(err, AppError::Validation(_)));
    }

    #[tokio::test]
    async fn reorder_book_rejects_empty_nodes() {
        let repo = FakeOrderingRepo::default();
        let err = ReorderBook::new(&repo)
            .execute(ReorderBookInput {
                book: "guide".to_owned(),
                nodes: vec![],
            })
            .await
            .unwrap_err();
        assert!(matches!(err, AppError::Validation(_)));
    }

    #[tokio::test]
    async fn reorder_book_rejects_a_chapter_that_is_its_own_parent() {
        let repo = FakeOrderingRepo::default();
        let err = ReorderBook::new(&repo)
            .execute(ReorderBookInput {
                book: "guide".to_owned(),
                nodes: vec![node("intro", Some("intro"))],
            })
            .await
            .unwrap_err();
        assert!(matches!(err, AppError::Validation(_)));
    }

    #[tokio::test]
    async fn reorder_book_accepts_a_valid_tree() {
        let repo = FakeOrderingRepo::default();
        ReorderBook::new(&repo)
            .execute(ReorderBookInput {
                book: "guide".to_owned(),
                nodes: vec![node("intro", None), node("setup", Some("intro"))],
            })
            .await
            .unwrap();
    }
}
