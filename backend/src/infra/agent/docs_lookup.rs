//! Reading rustdoc pages for `lookup.docs` (docs/AGENT-PLAN.md §61 `docs.lookup`): what an API item's signature is, since
//! which release it is stable, and whether it is deprecated or unstable. The pages are the ones `cargo doc` writes, at the
//! fixed hosts doc.rust-lang.org (std, core, alloc) and docs.rs (a crate, at one release). This module holds only the
//! reading: which address to try for a path and what to take from a page; fetching is the pack's.

use serde_json::{Value, json};

/// The kinds of page rustdoc writes for an item, in the order they are tried.
pub const ITEM_KINDS: [&str; 12] = [
    "struct", "enum", "trait", "fn", "type", "macro", "constant", "static", "union", "attr",
    "derive", "keyword",
];

/// The headings rustdoc gives the members of an item.
const MEMBER_KINDS: [&str; 6] = [
    "method",
    "tymethod",
    "associatedconstant",
    "associatedtype",
    "variant",
    "structfield",
];

const MAX_SEGMENTS: usize = 8;
const MAX_SEGMENT_CHARS: usize = 64;

/// A path such as `std::collections::HashMap::entry` as its segments, or why it is not one.
pub fn segments(path: &str) -> Result<Vec<String>, String> {
    let parts: Vec<String> = path
        .trim()
        .trim_end_matches("()")
        .split("::")
        .map(str::to_owned)
        .collect();
    let valid = |part: &String| {
        (1..=MAX_SEGMENT_CHARS).contains(&part.len())
            && part.chars().all(|c| c.is_ascii_alphanumeric() || c == '_')
    };
    if parts.len() < 2 || parts.len() > MAX_SEGMENTS || !parts.iter().all(valid) {
        return Err(format!(
            "`{path}` is not a Rust path; write it like `std::collections::HashMap::entry` or `serde::Serialize`"
        ));
    }
    Ok(parts)
}

/// Where a path's pages live: the base address, with a trailing slash, for the crate's documentation.
pub fn base_for(crate_name: &str, version: Option<&str>) -> Option<String> {
    match crate_name {
        "std" | "core" | "alloc" => Some(format!("https://doc.rust-lang.org/{crate_name}/")),
        _ => version.map(|version| {
            format!(
                "https://docs.rs/{crate_name}/{version}/{}/",
                crate_name.replace('-', "_")
            )
        }),
    }
}

/// Every address an item `name` inside the modules `mods` could be documented at, with what each would make it.
pub fn item_pages(base: &str, mods: &[String], name: &str) -> Vec<(&'static str, String)> {
    let dir = if mods.is_empty() {
        String::new()
    } else {
        format!("{}/", mods.join("/"))
    };
    let mut pages: Vec<(&'static str, String)> = ITEM_KINDS
        .iter()
        .map(|kind| (*kind, format!("{base}{dir}{kind}.{name}.html")))
        .collect();
    pages.push(("module", format!("{base}{dir}{name}/index.html")));
    if mods.is_empty() {
        pages.push(("primitive", format!("{base}primitive.{name}.html")));
    }
    pages
}

fn between<'a>(html: &'a str, start: &str, end: &str) -> Option<&'a str> {
    let from = html.find(start)? + start.len();
    let length = html[from..].find(end)?;
    Some(&html[from..from + length])
}

/// The words of some markup: tags dropped, the few entities rustdoc writes decoded, white space collapsed.
fn text_of(markup: &str) -> String {
    let mut plain = String::new();
    let mut inside = false;
    for c in markup.chars() {
        match c {
            '<' => inside = true,
            '>' if inside => {
                inside = false;
                plain.push(' ');
            }
            _ if !inside => plain.push(c),
            _ => {}
        }
    }
    let decoded = plain
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&nbsp;", " ")
        .replace("&amp;", "&");
    let flat = decoded.split_whitespace().collect::<Vec<_>>().join(" ");
    // Removing a tag leaves a space where rustdoc had none: `Vec<T>` read as `Vec < T >` is put back together.
    flat.replace(" <", "<")
        .replace("< ", "<")
        .replace(" >", ">")
        .replace(" ,", ",")
        .replace(" (", "(")
        .replace("( ", "(")
        .replace(" )", ")")
        .replace(" ;", ";")
        .replace(" :", ":")
        .replace("& ", "&")
}

/// What a stretch of a page says about one item: when it became stable, and whether it is deprecated or unstable.
fn stability(region: &str) -> Value {
    let since = between(region, "class=\"since\" title=\"", "\"")
        .and_then(|title| title.strip_prefix("Stable since Rust version "))
        .map(str::to_owned);
    let stab = |class: &str| {
        let start = format!("<div class=\"stab {class}\"");
        let from = region.find(&start)?;
        let end = region[from..].find("</div>")?;
        Some(text_of(&region[from..from + end]))
    };
    json!({
        "stable_since": since,
        "deprecated": stab("deprecated"),
        "unstable": stab("unstable"),
    })
}

/// An item's own page: its declaration and stability.
pub fn read_item(kind: &str, url: &str, html: &str) -> Value {
    let head_end = html.find("<div class=\"docblock\">").unwrap_or(html.len());
    let head_start = html.find("<div class=\"main-heading\">").unwrap_or(0);
    let region = &html[head_start.min(head_end)..head_end];
    let declaration = between(
        html,
        "<pre class=\"rust item-decl\"><code>",
        "</code></pre>",
    )
    .map(text_of);
    json!({ "found": true, "kind": kind, "page": url, "declaration": declaration, "stability": stability(region) })
}

/// A member of an item's page (a method, an associated constant, a variant, a field), or `None` when the page has none by
/// that name. A method a type gets from a trait is on that trait's page as well.
pub fn read_member(url: &str, html: &str, name: &str) -> Option<Value> {
    for kind in MEMBER_KINDS {
        let marker = format!("<section id=\"{kind}.{name}\"");
        let Some(start) = html.find(&marker) else {
            continue;
        };
        let rest = &html[start + marker.len()..];
        let stop = [
            rest.find("<div class=\"docblock\">"),
            rest.find("<section id=\""),
        ]
        .into_iter()
        .flatten()
        .min()
        .unwrap_or(rest.len());
        let region = &rest[..stop];
        let signature = between(region, "<h4 class=\"code-header\">", "</h4>")
            .or_else(|| between(region, "<h3 class=\"code-header\">", "</h3>"))
            .map(text_of);
        return Some(json!({
            "found": true,
            "kind": kind,
            "page": format!("{url}#{kind}.{name}"),
            "declaration": signature,
            "stability": stability(region),
        }));
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    const HASH_MAP: &str = r##"<div class="main-heading"><h1>Struct HashMap</h1><span class="out-of-band"><span class="since" title="Stable since Rust version 1.0.0">1.0.0</span></span></div><pre class="rust item-decl"><code>pub struct HashMap&lt;K, V, S = <a class="struct" href="x">RandomState</a>&gt; { <span class="comment">/* private fields */</span> }</code></pre><div class="docblock">text</div>
<section id="method.entry" class="method"><span class="rightside"><span class="since" title="Stable since Rust version 1.0.0">1.0.0</span> · <a>Source</a></span><h4 class="code-header">pub fn <a href="#method.entry" class="fn">entry</a>(&amp;mut self, key: K) -&gt; <a class="enum">Entry</a>&lt;'_, K, V&gt;</h4></section></summary><div class="docblock"><p>Gets</p></div>
<section id="method.trim_left" class="method"><span class="rightside"><span class="since" title="Stable since Rust version 1.0.0">1.0.0</span></span><h4 class="code-header">pub fn <a>trim_left</a>(&amp;self) -&gt; &amp;str</h4></section><span class="item-info"><div class="stab deprecated"><span class="emoji">👎</span><span>Deprecated since 1.33.0: <p>superseded by <code>trim_start</code></p>
</span></div></span></summary><div class="docblock">x</div>"##;

    #[test]
    fn a_path_must_look_like_a_rust_path_and_nothing_that_could_bend_an_address() {
        assert_eq!(
            segments("std::collections::HashMap::entry")
                .expect("path")
                .len(),
            4
        );
        assert!(segments("HashMap").is_err());
        assert!(segments("std::../etc").is_err());
        assert!(segments("std::a b").is_err());
    }

    #[test]
    fn std_and_a_crate_have_their_own_hosts_and_a_crate_needs_a_release() {
        assert_eq!(
            base_for("std", None).as_deref(),
            Some("https://doc.rust-lang.org/std/")
        );
        assert_eq!(base_for("serde-json", None), None);
        assert_eq!(
            base_for("serde-json", Some("1.0.1")).as_deref(),
            Some("https://docs.rs/serde-json/1.0.1/serde_json/")
        );
    }

    #[test]
    fn an_item_page_gives_its_declaration_and_since_without_markup() {
        let item = read_item("struct", "https://x/", HASH_MAP);

        assert_eq!(item["stability"]["stable_since"], "1.0.0");
        assert_eq!(item["stability"]["deprecated"], Value::Null);
        assert_eq!(
            item["declaration"],
            "pub struct HashMap<K, V, S = RandomState> { /* private fields */ }"
        );
    }

    #[test]
    fn a_member_gives_its_signature_and_a_deprecated_one_says_so() {
        let entry = read_member("https://x/", HASH_MAP, "entry").expect("entry");
        let old = read_member("https://x/", HASH_MAP, "trim_left").expect("trim_left");

        assert_eq!(
            entry["declaration"],
            "pub fn entry(&mut self, key: K) -> Entry<'_, K, V>"
        );
        assert_eq!(entry["stability"]["deprecated"], Value::Null);
        assert!(
            old["stability"]["deprecated"]
                .as_str()
                .expect("deprecated")
                .contains("superseded by trim_start")
        );
        assert!(read_member("https://x/", HASH_MAP, "nope").is_none());
    }
}
