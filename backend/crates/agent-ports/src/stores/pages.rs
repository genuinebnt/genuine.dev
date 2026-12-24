//! The written pages an assistant can look things up in. Only looking up is here: whoever writes the pages also keeps their
//! index, so what fills it stays the host's.

use agent_core::retrieval::Section;

use super::StoreFailed;
use crate::BoxFuture;

/// Which pages a search may read. It is part of every question asked of the index, never a filter on the answer: a private
/// page that is cut afterwards has already taken a place among the best.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PageScope {
    /// Only what anyone can open; the scope of everything a visitor can reach.
    PublishedOnly,
    /// Private pages too, for their owner's own tools.
    EveryPage,
}

/// A piece of a page whose meaning is close to a question's.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NearPiece {
    /// The page's name in the index.
    pub page: String,
    /// The words that were compared.
    pub text: String,
}

/// A page as it reads now.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct StoredPage {
    /// The page's name in the index.
    pub name: String,
    /// What sort of page it is, in the host's words.
    pub kind: String,
    /// Its title.
    pub title: String,
    /// What it is about in a line or two; empty when nobody wrote one.
    pub summary: String,
    /// Whether anyone can open it or what keeps it private, in the host's words.
    pub status: String,
    /// Where to read it.
    pub address: String,
    /// Its text, cut at its headings. A section has an anchor only when `address` takes one.
    pub sections: Vec<Section>,
}

/// Finds pages by words and by meaning. The two rankings are merged by place (`agent_core::retrieval::fuse`), so an index
/// never has to make its scores comparable.
pub trait PageIndex: Send + Sync {
    /// The names of at most `most` pages holding a word of `question`, best first: those that hold all of its words come
    /// before those that hold some. An index may fall back to close spelling when no word is held anywhere.
    fn by_words<'a>(
        &'a self,
        question: &'a str,
        scope: PageScope,
        most: usize,
    ) -> BoxFuture<'a, Result<Vec<String>, StoreFailed>>;

    /// At most `most` pieces nearest to `meaning`, nearest first, among those `model` turned into a vector: two models' vectors
    /// say nothing about each other. A page appears once for each of its pieces.
    fn by_meaning<'a>(
        &'a self,
        meaning: Vec<f32>,
        model: &'a str,
        scope: PageScope,
        most: usize,
    ) -> BoxFuture<'a, Result<Vec<NearPiece>, StoreFailed>>;

    /// The pages called `names`, in any order. One that is gone, outside `scope` by now or that nobody can be sent to is left
    /// out.
    fn pages<'a>(
        &'a self,
        names: &'a [String],
        scope: PageScope,
    ) -> BoxFuture<'a, Result<Vec<StoredPage>, StoreFailed>>;
}
