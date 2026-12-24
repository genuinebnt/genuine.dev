use std::sync::{Mutex, PoisonError};

use agent_core::retrieval::{Section, query_terms, stems};
use agent_ports::BoxFuture;
use agent_ports::stores::{NearPiece, PageIndex, PageScope, StoreFailed, StoredPage};

/// A piece of a page and the vector its words were turned into.
#[derive(Debug, Clone, PartialEq)]
pub struct IndexedPiece {
    /// The piece's words.
    pub text: String,
    /// The model that turned them into `meaning`.
    pub model: String,
    /// The vector.
    pub meaning: Vec<f32>,
}

struct Shelved {
    page: StoredPage,
    published: bool,
    pieces: Vec<IndexedPiece>,
}

/// Pages held in memory. Words are matched by a rough English stem, with no fallback to close spelling.
#[derive(Default)]
pub struct InMemoryPages {
    shelf: Mutex<Vec<Shelved>>,
}

impl InMemoryPages {
    /// Puts a page in, in place of one with the same name.
    pub fn put(&self, page: StoredPage, published: bool, pieces: Vec<IndexedPiece>) {
        let mut shelf = self.shelf.lock().unwrap_or_else(PoisonError::into_inner);
        shelf.retain(|held| held.page.name != page.name);
        shelf.push(Shelved {
            page,
            published,
            pieces,
        });
    }

    /// `read` over the pages `scope` allows, in the order they were put in.
    fn within<T>(&self, scope: PageScope, read: impl FnOnce(&[&Shelved]) -> T) -> T {
        let shelf = self.shelf.lock().unwrap_or_else(PoisonError::into_inner);
        let allowed: Vec<&Shelved> = shelf
            .iter()
            .filter(|held| held.published || scope == PageScope::EveryPage)
            .collect();
        read(&allowed)
    }
}

/// How many of `terms` the page holds, and how often it holds any of them.
fn matches(page: &StoredPage, terms: &[String]) -> (usize, usize) {
    let words: Vec<String> = [&page.title, &page.summary]
        .into_iter()
        .chain(page.sections.iter().flat_map(written))
        .flat_map(|text| stems(text))
        .collect();
    let counts = terms
        .iter()
        .map(|term| words.iter().filter(|word| *word == term).count());
    counts.fold((0, 0), |(held, times), count| {
        (held + usize::from(count > 0), times + count)
    })
}

fn written(section: &Section) -> impl Iterator<Item = &String> {
    section.heading.iter().chain([&section.text])
}

/// The cosine of the angle between two vectors: 1 for the same direction. Nothing is near a vector of zeros.
pub(super) fn likeness(a: &[f32], b: &[f32]) -> f32 {
    let dot: f32 = a.iter().zip(b).map(|(x, y)| x * y).sum();
    let length = |v: &[f32]| v.iter().map(|x| x * x).sum::<f32>().sqrt();
    let lengths = length(a) * length(b);
    if lengths > 0.0 { dot / lengths } else { -1.0 }
}

impl PageIndex for InMemoryPages {
    fn by_words<'a>(
        &'a self,
        question: &'a str,
        scope: PageScope,
        most: usize,
    ) -> BoxFuture<'a, Result<Vec<String>, StoreFailed>> {
        Box::pin(async move {
            let terms = query_terms(question);
            Ok(self.within(scope, |pages| {
                let mut found: Vec<((usize, usize), &str)> = pages
                    .iter()
                    .map(|held| (matches(&held.page, &terms), held.page.name.as_str()))
                    .filter(|((held, _), _)| *held > 0)
                    .collect();
                found.sort_by_key(|(score, _)| std::cmp::Reverse(*score));
                let names = found.into_iter().map(|(_, name)| name.to_owned());
                names.take(most).collect()
            }))
        })
    }

    fn by_meaning<'a>(
        &'a self,
        meaning: Vec<f32>,
        model: &'a str,
        scope: PageScope,
        most: usize,
    ) -> BoxFuture<'a, Result<Vec<NearPiece>, StoreFailed>> {
        Box::pin(async move {
            Ok(self.within(scope, |pages| {
                let mut near: Vec<(f32, NearPiece)> = pages
                    .iter()
                    .flat_map(|held| held.pieces.iter().map(|piece| (&held.page.name, piece)))
                    .filter(|(_, piece)| piece.model == model)
                    .map(|(page, piece)| {
                        let found = NearPiece {
                            page: page.clone(),
                            text: piece.text.clone(),
                        };
                        (likeness(&meaning, &piece.meaning), found)
                    })
                    .collect();
                near.sort_by(|a, b| b.0.total_cmp(&a.0));
                near.into_iter()
                    .map(|(_, piece)| piece)
                    .take(most)
                    .collect()
            }))
        })
    }

    fn pages<'a>(
        &'a self,
        names: &'a [String],
        scope: PageScope,
    ) -> BoxFuture<'a, Result<Vec<StoredPage>, StoreFailed>> {
        Box::pin(async move {
            Ok(self.within(scope, |pages| {
                let named = pages.iter().filter(|held| names.contains(&held.page.name));
                named.map(|held| held.page.clone()).collect()
            }))
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::conformance::{self, PageShelf, WrittenPage};

    struct Shelf(InMemoryPages);

    impl PageShelf for Shelf {
        fn index(&self) -> &dyn PageIndex {
            &self.0
        }

        fn write<'a>(&'a self, page: WrittenPage<'a>) -> BoxFuture<'a, ()> {
            Box::pin(async move {
                let status = if page.published { "public" } else { "private" };
                let stored = StoredPage {
                    name: page.name.to_owned(),
                    kind: "page".to_owned(),
                    title: page.name.to_owned(),
                    summary: String::new(),
                    status: status.to_owned(),
                    address: format!("/{}", page.name),
                    sections: vec![Section {
                        anchor: Some(page.heading.to_lowercase()),
                        heading: Some(page.heading.to_owned()),
                        text: page.text.to_owned(),
                    }],
                };
                let piece = IndexedPiece {
                    text: page.piece(),
                    model: page.model.to_owned(),
                    meaning: page.meaning,
                };
                self.0.put(stored, page.published, vec![piece]);
            })
        }
    }

    #[tokio::test]
    async fn pages_in_memory_pass_the_conformance_suite() {
        conformance::page_index_conformance(&Shelf(InMemoryPages::default()), 8).await;
    }
}
