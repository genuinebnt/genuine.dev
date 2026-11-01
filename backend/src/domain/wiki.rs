//! Pure tree logic for wiki books. A chapter's placement lives in
//! `metadata.wiki = {book, parent, order}` (see `Document`'s doc comment);
//! this module turns the flat rows Postgres returns into a tree and back
//! into a depth-first reading order, with no I/O.

use std::collections::{BTreeMap, HashMap};

use serde_json::Value as JsonValue;

use super::Document;

/// One chapter as read from the database — a flat row, not yet a tree.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WikiRow {
    pub slug: String,
    pub title: String,
    pub parent: Option<String>,
    pub order: i32,
}

/// A chapter with its children attached.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WikiNode {
    pub slug: String,
    pub title: String,
    pub children: Vec<WikiNode>,
}

/// Nests flat rows by `parent`, sorting siblings by `order` (ties broken by
/// slug for determinism). A row whose `parent` doesn't match any other row's
/// `slug` in the set — a dangling pointer, e.g. the parent was deleted or
/// moved to another book — is treated as a root rather than dropped, so a
/// chapter never silently disappears from the tree.
///
/// A `parent` cycle (A's parent is B, B's parent is A) is the same kind of
/// problem one level indirect: every row in the cycle has a technically
/// "known" parent, so none of them are ever reachable from the true root
/// and the naive version of this function would just never visit them. The
/// fix is symmetric with the dangling-pointer case: after nesting from the
/// real root, anything left over in `children_of` was never reached — walk
/// it back out as extra top-level nodes instead of leaving it to vanish.
pub fn build_tree(rows: Vec<WikiRow>) -> Vec<WikiNode> {
    let known_slugs: std::collections::HashSet<String> =
        rows.iter().map(|r| r.slug.clone()).collect();

    let mut children_of: std::collections::HashMap<Option<String>, Vec<WikiRow>> =
        std::collections::HashMap::new();
    for row in rows {
        let parent = match &row.parent {
            Some(p) if known_slugs.contains(p) => Some(p.clone()),
            _ => None,
        };
        children_of.entry(parent).or_default().push(row);
    }

    let mut tree = nest(None, &mut children_of);

    let orphaned: Vec<WikiRow> = children_of.into_values().flatten().collect();
    if !orphaned.is_empty() {
        let mut rescue: std::collections::HashMap<Option<String>, Vec<WikiRow>> =
            std::collections::HashMap::new();
        rescue.insert(None, orphaned);
        tree.extend(nest(None, &mut rescue));
    }

    tree
}

fn nest(
    parent: Option<String>,
    children_of: &mut std::collections::HashMap<Option<String>, Vec<WikiRow>>,
) -> Vec<WikiNode> {
    let mut siblings = children_of.remove(&parent).unwrap_or_default();
    siblings.sort_by(|a, b| a.order.cmp(&b.order).then_with(|| a.slug.cmp(&b.slug)));

    siblings
        .into_iter()
        .map(|row| WikiNode {
            children: nest(Some(row.slug.clone()), children_of),
            slug: row.slug,
            title: row.title,
        })
        .collect()
}

/// Flattens a tree into depth-first reading order — the order a reader
/// steps through with book-wide prev/next.
pub fn dfs_flatten(tree: &[WikiNode]) -> Vec<&WikiNode> {
    let mut out = Vec::new();
    for node in tree {
        out.push(node);
        out.extend(dfs_flatten(&node.children));
    }
    out
}

/// Where a wiki page sits, read from `metadata.wiki = {book, parent, order}`.
/// `None` for a page with no book, which has no public route.
fn placement(page: &Document) -> Option<(String, WikiRow)> {
    let wiki = page.metadata.get("wiki")?;
    let book = wiki.get("book")?.as_str()?.to_owned();
    let parent = wiki
        .get("parent")
        .and_then(JsonValue::as_str)
        .map(str::to_owned);
    let order = wiki
        .get("order")
        .and_then(JsonValue::as_i64)
        .and_then(|n| i32::try_from(n).ok())
        .unwrap_or(0);
    let row = WikiRow {
        slug: page.slug.clone(),
        title: page.title.clone(),
        parent,
        order,
    };
    Some((book, row))
}

/// One book on the shelf: its pages in reading order. The page whose slug is
/// the book's own is its root, the book's title page.
pub struct Book<'a> {
    pub slug: String,
    pub pages: Vec<&'a Document>,
}

impl<'a> Book<'a> {
    pub fn root(&self) -> Option<&'a Document> {
        self.pages
            .iter()
            .copied()
            .find(|page| page.slug == self.slug)
    }

    /// The root's title, or the book's slug while it has no root page.
    pub fn title(&self) -> &str {
        self.root().map_or(&self.slug, |root| &root.title)
    }
}

/// Groups wiki pages into books, each in depth-first reading order, books
/// sorted by title. Pages without a book are left off the shelf.
pub fn shelve(pages: &[Document]) -> Vec<Book<'_>> {
    let mut rows_by_book: BTreeMap<String, Vec<WikiRow>> = BTreeMap::new();
    for (book, row) in pages.iter().filter_map(placement) {
        rows_by_book.entry(book).or_default().push(row);
    }
    let by_slug: HashMap<&str, &Document> = pages.iter().map(|p| (p.slug.as_str(), p)).collect();

    let mut books: Vec<Book<'_>> = rows_by_book
        .into_iter()
        .map(|(slug, rows)| {
            let tree = build_tree(rows);
            let pages = dfs_flatten(&tree)
                .into_iter()
                .filter_map(|node| by_slug.get(node.slug.as_str()).copied())
                .collect();
            Book { slug, pages }
        })
        .collect();
    books.sort_by_cached_key(|book| (book.title().to_lowercase(), book.slug.clone()));
    books
}

#[cfg(test)]
mod tests {
    use super::*;

    fn row(slug: &str, parent: Option<&str>, order: i32) -> WikiRow {
        WikiRow {
            slug: slug.to_owned(),
            title: slug.to_owned(),
            parent: parent.map(str::to_owned),
            order,
        }
    }

    #[test]
    fn a_single_root_with_no_children() {
        let tree = build_tree(vec![row("intro", None, 1)]);
        assert_eq!(tree.len(), 1);
        assert_eq!(tree[0].slug, "intro");
        assert!(tree[0].children.is_empty());
    }

    #[test]
    fn nests_children_under_their_parent_sorted_by_order() {
        let tree = build_tree(vec![
            row("root", None, 1),
            row("second", Some("root"), 2),
            row("first", Some("root"), 1),
        ]);
        assert_eq!(tree.len(), 1);
        let children: Vec<&str> = tree[0].children.iter().map(|n| n.slug.as_str()).collect();
        assert_eq!(children, vec!["first", "second"]);
    }

    #[test]
    fn nests_two_levels_deep() {
        let tree = build_tree(vec![
            row("root", None, 1),
            row("mid", Some("root"), 1),
            row("leaf", Some("mid"), 1),
        ]);
        assert_eq!(tree[0].children[0].slug, "mid");
        assert_eq!(tree[0].children[0].children[0].slug, "leaf");
    }

    #[test]
    fn a_chapter_pointing_at_a_missing_parent_falls_back_to_root() {
        let tree = build_tree(vec![row("orphan", Some("does-not-exist"), 1)]);
        assert_eq!(tree.len(), 1);
        assert_eq!(tree[0].slug, "orphan");
    }

    #[test]
    fn a_two_node_parent_cycle_surfaces_both_as_roots_instead_of_vanishing() {
        // a's parent is b, b's parent is a — neither is ever reachable from
        // the true root, so both must come back as extra top-level nodes.
        let tree = build_tree(vec![row("a", Some("b"), 1), row("b", Some("a"), 1)]);
        let mut slugs: Vec<&str> = tree.iter().map(|n| n.slug.as_str()).collect();
        slugs.sort();
        assert_eq!(slugs, vec!["a", "b"]);
    }

    #[test]
    fn a_real_descendant_of_a_cyclic_node_also_surfaces_rather_than_vanishing() {
        // "child" is a legitimate child of "a", but "a" itself is stuck in a
        // cycle with "b" — child was never reachable either, so it must not
        // be silently dropped along with its unreachable parent.
        let tree = build_tree(vec![
            row("a", Some("b"), 1),
            row("b", Some("a"), 1),
            row("child", Some("a"), 1),
        ]);
        let mut slugs: Vec<&str> = tree.iter().map(|n| n.slug.as_str()).collect();
        slugs.sort();
        assert_eq!(slugs, vec!["a", "b", "child"]);
    }

    #[test]
    fn a_cycle_does_not_disturb_an_unrelated_legitimate_subtree() {
        let tree = build_tree(vec![
            row("root", None, 1),
            row("real-child", Some("root"), 1),
            row("x", Some("y"), 1),
            row("y", Some("x"), 1),
        ]);
        let root = tree.iter().find(|n| n.slug == "root").unwrap();
        assert_eq!(root.children.len(), 1);
        assert_eq!(root.children[0].slug, "real-child");
        assert!(tree.iter().any(|n| n.slug == "x"));
        assert!(tree.iter().any(|n| n.slug == "y"));
    }

    #[test]
    fn ties_in_order_break_by_slug_for_determinism() {
        let tree = build_tree(vec![
            row("root", None, 1),
            row("b", Some("root"), 1),
            row("a", Some("root"), 1),
        ]);
        let children: Vec<&str> = tree[0].children.iter().map(|n| n.slug.as_str()).collect();
        assert_eq!(children, vec!["a", "b"]);
    }

    #[test]
    fn dfs_flatten_visits_parent_before_children_and_preserves_sibling_order() {
        let tree = build_tree(vec![
            row("root", None, 1),
            row("a", Some("root"), 1),
            row("a1", Some("a"), 1),
            row("b", Some("root"), 2),
        ]);
        let flat: Vec<&str> = dfs_flatten(&tree).iter().map(|n| n.slug.as_str()).collect();
        assert_eq!(flat, vec!["root", "a", "a1", "b"]);
    }

    fn page(slug: &str, title: &str, wiki: serde_json::Value) -> Document {
        Document {
            id: uuid::Uuid::now_v7(),
            slug: slug.to_owned(),
            kind: super::super::Kind::Wiki,
            title: title.to_owned(),
            summary: None,
            body_markdown: String::new(),
            body_html: String::new(),
            reading_min: 1,
            lifecycle: super::super::Lifecycle::Published {
                at: time::OffsetDateTime::UNIX_EPOCH,
            },
            cover_image: None,
            series: None,
            metadata: serde_json::json!({ "wiki": wiki }),
            updated_at: time::OffsetDateTime::UNIX_EPOCH,
        }
    }

    #[test]
    fn shelves_pages_into_books_in_reading_order_sorted_by_title() {
        let pages = [
            page(
                "locks",
                "Advisory locks",
                serde_json::json!({"book": "pg", "parent": "pg", "order": 2}),
            ),
            page(
                "pg",
                "Postgres notes",
                serde_json::json!({"book": "pg", "parent": null, "order": 0}),
            ),
            page(
                "explain",
                "Reading EXPLAIN",
                serde_json::json!({"book": "pg", "parent": "pg", "order": 1}),
            ),
            page(
                "cap",
                "CAP",
                serde_json::json!({"book": "dist", "parent": null, "order": 1}),
            ),
        ];
        let books = shelve(&pages);
        let shelf: Vec<(&str, Vec<&str>)> = books
            .iter()
            .map(|b| (b.title(), b.pages.iter().map(|p| p.slug.as_str()).collect()))
            .collect();
        assert_eq!(
            shelf,
            [
                ("dist", vec!["cap"]),
                ("Postgres notes", vec!["pg", "explain", "locks"]),
            ]
        );
    }

    #[test]
    fn leaves_pages_without_a_book_off_the_shelf() {
        let unfiled = page("loose", "Loose", serde_json::json!({}));
        assert!(shelve(std::slice::from_ref(&unfiled)).is_empty());
    }
}
