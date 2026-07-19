//! Use cases for reordering content — series membership/part order and
//! wiki-book tree placement — extracted out of `api::admin`'s reorder
//! handlers, same reasoning as `document_use_cases.rs`.

use crate::app::ports::{BookNode, ContentOrderingRepository};
use crate::error::AppError;

pub struct ReorderSeriesInput {
    pub name: String,
    pub slugs: Vec<String>,
}

pub struct ReorderSeries<'a, R> {
    repo: &'a R,
}

impl<'a, R> ReorderSeries<'a, R>
where
    R: ContentOrderingRepository,
{
    pub fn new(repo: &'a R) -> Self {
        Self { repo }
    }

    pub async fn execute(&self, input: ReorderSeriesInput) -> Result<(), AppError> {
        let name = input.name.trim();
        if name.is_empty() {
            return Err(AppError::Validation("series name required".to_owned()));
        }
        if input.slugs.is_empty() {
            return Err(AppError::Validation("slugs required".to_owned()));
        }
        self.repo.set_series_order(name, &input.slugs).await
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
        async fn set_series_order(
            &self,
            name: &str,
            ordered_slugs: &[String],
        ) -> Result<(), AppError> {
            self.series_calls
                .lock()
                .unwrap()
                .push((name.to_owned(), ordered_slugs.to_vec()));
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

    #[tokio::test]
    async fn reorder_series_rejects_a_blank_name() {
        let repo = FakeOrderingRepo::default();
        let err = ReorderSeries::new(&repo)
            .execute(ReorderSeriesInput {
                name: "   ".to_owned(),
                slugs: vec!["a".to_owned()],
            })
            .await
            .unwrap_err();
        assert!(matches!(err, AppError::Validation(_)));
    }

    #[tokio::test]
    async fn reorder_series_rejects_an_empty_slug_list() {
        let repo = FakeOrderingRepo::default();
        let err = ReorderSeries::new(&repo)
            .execute(ReorderSeriesInput {
                name: "rust-async".to_owned(),
                slugs: vec![],
            })
            .await
            .unwrap_err();
        assert!(matches!(err, AppError::Validation(_)));
    }

    #[tokio::test]
    async fn reorder_series_forwards_a_valid_request() {
        let repo = FakeOrderingRepo::default();
        ReorderSeries::new(&repo)
            .execute(ReorderSeriesInput {
                name: "rust-async".to_owned(),
                slugs: vec!["part-1".to_owned(), "part-2".to_owned()],
            })
            .await
            .unwrap();
        let calls = repo.series_calls.lock().unwrap();
        assert_eq!(calls.len(), 1);
        assert_eq!(calls[0].0, "rust-async");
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
