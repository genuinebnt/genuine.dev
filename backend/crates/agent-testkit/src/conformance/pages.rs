use agent_ports::BoxFuture;
use agent_ports::stores::{PageIndex, PageScope};

/// A page as a case writes it: one heading with words under it.
pub struct WrittenPage<'a> {
    /// The page's name in the index.
    pub name: &'a str,
    /// Its only heading, one capitalised word.
    pub heading: &'a str,
    /// The words under the heading.
    pub text: &'a str,
    /// Whether anyone can open it.
    pub published: bool,
    /// The vector the page's one piece has.
    pub meaning: Vec<f32>,
    /// The model that vector is from.
    pub model: &'a str,
}

impl WrittenPage<'_> {
    /// The page as Markdown, which is also its one piece.
    pub fn piece(&self) -> String {
        format!("## {}\n\n{}", self.heading, self.text)
    }
}

/// An index under test, with a way to write into it: how a page gets into an index is the host's own business, so the cases
/// have to be told.
pub trait PageShelf: Send + Sync {
    /// The index the cases ask.
    fn index(&self) -> &dyn PageIndex;
    /// Writes a page and its piece, as the host would.
    fn write<'a>(&'a self, page: WrittenPage<'a>) -> BoxFuture<'a, ()>;
}

const MODEL: &str = "current";

/// Runs every search case against an index that starts empty, with vectors of `dimensions` numbers (at least 3); panics with
/// the case name on the first failure.
pub async fn page_index_conformance(shelf: &dyn PageShelf, dimensions: usize) {
    let axis = |axis: usize| {
        let mut vector = vec![0.0; dimensions];
        vector[axis] = 1.0;
        vector
    };
    let between = |near: usize, far: usize| {
        let mut vector = vec![0.0; dimensions];
        vector[near] = 1.0;
        vector[far] = 0.5;
        vector
    };
    let written = |name, heading, text, published, meaning, model| WrittenPage {
        name,
        heading,
        text,
        published,
        meaning,
        model,
    };
    for page in [
        written(
            "some",
            "Harbour",
            "A lantern by the water.",
            true,
            between(0, 1),
            MODEL,
        ),
        written(
            "both",
            "Lantern",
            "The lantern lights a compass.",
            true,
            axis(1),
            MODEL,
        ),
        written(
            "hidden",
            "Compass",
            "A lantern and a compass, kept back.",
            false,
            axis(0),
            MODEL,
        ),
        written("old", "Orchard", "Apples only.", true, axis(0), "retired"),
    ] {
        shelf.write(page).await;
    }
    let index = shelf.index();
    words_find_pages_and_all_of_them_come_first(index).await;
    a_private_page_is_found_only_when_asked_for(index, axis(0)).await;
    the_nearest_meaning_comes_first_and_only_from_one_model(index, axis(0)).await;
    a_private_page_takes_no_place_from_a_public_one(index, axis(0)).await;
    a_page_reads_back_with_its_sections(index).await;
}

async fn by_words(index: &dyn PageIndex, question: &str, scope: PageScope) -> Vec<String> {
    match index.by_words(question, scope, 10).await {
        Ok(names) => names,
        Err(error) => unreachable!("the index answers: {error}"),
    }
}

async fn by_meaning(
    index: &dyn PageIndex,
    meaning: Vec<f32>,
    scope: PageScope,
    most: usize,
) -> Vec<String> {
    match index.by_meaning(meaning, MODEL, scope, most).await {
        Ok(near) => near.into_iter().map(|piece| piece.page).collect(),
        Err(error) => unreachable!("the index answers: {error}"),
    }
}

async fn names(index: &dyn PageIndex, asked: &[&str], scope: PageScope) -> Vec<String> {
    let asked: Vec<String> = asked.iter().map(|name| (*name).to_owned()).collect();
    match index.pages(&asked, scope).await {
        Ok(pages) => pages.into_iter().map(|page| page.name).collect(),
        Err(error) => unreachable!("the index answers: {error}"),
    }
}

async fn words_find_pages_and_all_of_them_come_first(index: &dyn PageIndex) {
    let found = by_words(index, "lanterns and a compass", PageScope::PublishedOnly).await;
    assert_eq!(
        found,
        ["both", "some"],
        "words_find_pages_and_all_of_them_come_first"
    );
    let nothing = by_words(index, "", PageScope::EveryPage).await;
    assert!(nothing.is_empty(), "an empty question finds nothing");
}

async fn a_private_page_is_found_only_when_asked_for(index: &dyn PageIndex, near: Vec<f32>) {
    for (scope, seen) in [
        (PageScope::PublishedOnly, false),
        (PageScope::EveryPage, true),
    ] {
        let words = by_words(index, "lantern compass", scope).await;
        let meaning = by_meaning(index, near.clone(), scope, 10).await;
        let named = names(index, &["hidden"], scope).await;
        for found in [words, meaning, named] {
            assert_eq!(
                found.iter().any(|name| name == "hidden"),
                seen,
                "a_private_page_is_found_only_when_asked_for: {scope:?} gave {found:?}"
            );
        }
    }
}

async fn the_nearest_meaning_comes_first_and_only_from_one_model(
    index: &dyn PageIndex,
    near: Vec<f32>,
) {
    let found = by_meaning(index, near, PageScope::EveryPage, 10).await;
    assert_eq!(
        found,
        ["hidden", "some", "both"],
        "the_nearest_meaning_comes_first_and_only_from_one_model"
    );
}

async fn a_private_page_takes_no_place_from_a_public_one(index: &dyn PageIndex, near: Vec<f32>) {
    let found = by_meaning(index, near, PageScope::PublishedOnly, 1).await;
    assert_eq!(
        found,
        ["some"],
        "a_private_page_takes_no_place_from_a_public_one"
    );
}

async fn a_page_reads_back_with_its_sections(index: &dyn PageIndex) {
    let asked = ["both".to_owned(), "never written".to_owned()];
    let pages = match index.pages(&asked, PageScope::PublishedOnly).await {
        Ok(pages) => pages,
        Err(error) => unreachable!("the index answers: {error}"),
    };
    assert_eq!(pages.len(), 1, "a page nobody wrote is left out");
    let section = &pages[0].sections[0];
    assert_eq!(
        (section.heading.as_deref(), section.text.as_str()),
        (Some("Lantern"), "The lantern lights a compass."),
        "a_page_reads_back_with_its_sections"
    );
    assert!(section.anchor.is_some() && !pages[0].address.is_empty());
}
