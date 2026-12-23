//! A page's outline — its `h2`/`h3` headings — read from the rendered HTML, for the
//! post page's contents rail and its section shortcuts.
//!
//! Read with an HTML parser rather than kept from the render: the stored HTML is its
//! source of truth. Reading a long post takes milliseconds, so what was read is kept
//! for as long as the HTML stays the same ([`KeptOutlines`]).

use std::hash::{DefaultHasher, Hash, Hasher};
use std::sync::Arc;

use moka::future::Cache;
use scraper::{Html, Selector};
use serde::Serialize;

use crate::cpu;
use crate::error::AppError;
use crate::infra::search_text::text_of;

/// One heading a reader can jump to.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Heading {
    /// 2 or 3.
    pub level: u8,
    /// The anchor id comrak gave it.
    pub id: String,
    pub text: String,
}

/// What a page's HTML says about it, from one reading of it: taking a long post apart is most of the work of answering for it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Outline {
    pub headings: Vec<Heading>,
    /// Prose words only: markup, directive syntax and code don't count.
    pub words: usize,
}

pub fn outline(html: &str) -> Outline {
    let page = Html::parse_fragment(html);
    Outline {
        headings: headings_of(&page),
        words: text_of(&page).split_whitespace().count(),
    }
}

/// The outlines of the pages read lately, each under the HTML it was read from, so a changed page is read again.
#[derive(Clone)]
pub struct KeptOutlines(Cache<u64, Arc<Outline>>);

/// An outline is a few kilobytes, so this many cost less than one long post's HTML in the page cache.
const KEPT_OUTLINES: u64 = 256;

impl Default for KeptOutlines {
    fn default() -> Self {
        Self(Cache::new(KEPT_OUTLINES))
    }
}

impl KeptOutlines {
    /// The outline of `html`. Readers who ask for the same page while it is being read wait for that reading.
    pub async fn of(&self, html: &str) -> Result<Arc<Outline>, AppError> {
        let mut key = DefaultHasher::new();
        html.hash(&mut key);
        let read = async {
            let html = html.to_owned();
            Ok::<_, AppError>(Arc::new(cpu::run(move || outline(&html)).await?))
        };
        self.0
            .try_get_with(key.finish(), read)
            .await
            .map_err(|error| AppError::Busy(error.to_string()))
    }
}

/// The `h2` and `h3` headings of `html`, in document order. Headings without an
/// anchor can't be linked to, so they're left out.
pub fn headings(html: &str) -> Vec<Heading> {
    headings_of(&Html::parse_fragment(html))
}

fn headings_of(page: &Html) -> Vec<Heading> {
    let heading = Selector::parse("h2, h3").expect("static selector");
    let anchor = Selector::parse("a[id]").expect("static selector");
    page.select(&heading)
        .filter_map(|element| {
            // comrak puts the id on an empty anchor inside the heading, not on the heading.
            let id = element
                .value()
                .id()
                .or_else(|| element.select(&anchor).next()?.value().id())?;
            let text = element.text().collect::<String>();
            let text = text.trim_matches(|c: char| c.is_whitespace() || c == '\u{200b}');
            let level = if element.value().name() == "h2" { 2 } else { 3 };
            (!text.is_empty()).then(|| Heading {
                level,
                id: id.to_owned(),
                text: text.to_owned(),
            })
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_comrak_heading_anchors_in_order() {
        let html = r##"<h2><a href="#why" aria-hidden="true" class="anchor" id="why"></a>Why</h2><p>x</p><h3><a id="tags" href="#tags"></a>Tagged <code>ptrs</code></h3>"##;
        assert_eq!(
            headings(html),
            vec![
                Heading {
                    level: 2,
                    id: "why".into(),
                    text: "Why".into()
                },
                Heading {
                    level: 3,
                    id: "tags".into(),
                    text: "Tagged ptrs".into()
                },
            ]
        );
    }

    #[test]
    fn skips_headings_without_an_anchor_and_deeper_levels() {
        let html = "<h2>No id</h2><h4 id=\"deep\">Deep</h4><h3 id=\"own\">Own id</h3>";
        assert_eq!(
            headings(html),
            vec![Heading {
                level: 3,
                id: "own".into(),
                text: "Own id".into()
            }]
        );
    }
}
