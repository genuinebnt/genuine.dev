//! Content health (the AuthorTools board): which links have died, which code pins an
//! old crate, and the rules for calling either a problem.

/// A crate a code block pins, as written: `tokio = "1.38"` gives `tokio` at `1.38`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PinnedCrate {
    pub name: String,
    pub version: String,
}

/// The crates a code block pins, if it is a Cargo manifest: a `toml` block (or one
/// named `Cargo.toml`) read section by section, taking the version requirement of
/// each entry under a `dependencies` table. Path and git dependencies pin nothing.
pub fn pinned_crates(language: &str, filename: Option<&str>, code: &str) -> Vec<PinnedCrate> {
    let is_manifest = language.eq_ignore_ascii_case("toml")
        || filename.is_some_and(|f| f.ends_with("Cargo.toml"));
    if !is_manifest {
        return Vec::new();
    }
    let mut in_dependencies = false;
    let mut pinned = Vec::new();
    for line in code.lines() {
        let line = strip_comment(line).trim();
        if line.is_empty() {
            continue;
        }
        if let Some(header) = line.strip_prefix('[') {
            let table = header.trim_end_matches(']').trim();
            in_dependencies = is_dependency_table(table);
            continue;
        }
        if !in_dependencies {
            continue;
        }
        if let Some(found) = dependency_line(line) {
            pinned.push(found);
        }
    }
    pinned
}

/// `dependencies`, `dev-dependencies`, `build-dependencies`, `workspace.dependencies` and
/// `target.'cfg(…)'.dependencies`; not `dependencies.serde` (one crate's own table).
fn is_dependency_table(table: &str) -> bool {
    let last = table.rsplit('.').next().unwrap_or(table);
    matches!(
        last,
        "dependencies" | "dev-dependencies" | "build-dependencies"
    )
}

/// Strips a `#` comment, ignoring a `#` inside a quoted string.
fn strip_comment(line: &str) -> &str {
    let mut in_string = false;
    for (i, ch) in line.char_indices() {
        match ch {
            '"' => in_string = !in_string,
            '#' if !in_string => return &line[..i],
            _ => {}
        }
    }
    line
}

/// `name = "1.2"` or `name = { version = "1.2", features = [...] }`.
fn dependency_line(line: &str) -> Option<PinnedCrate> {
    let (name, value) = line.split_once('=')?;
    let name = name.trim().trim_matches('"');
    if name.is_empty()
        || !name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
    {
        return None;
    }
    let value = value.trim();
    let version = if value.starts_with('"') {
        quoted(value)?
    } else if value.starts_with('{') {
        inline_table_version(value)?
    } else {
        return None;
    };
    Some(PinnedCrate {
        name: name.to_owned(),
        version: version.to_owned(),
    })
}

fn quoted(value: &str) -> Option<&str> {
    let rest = value.strip_prefix('"')?;
    rest.split_once('"').map(|(inside, _)| inside)
}

fn inline_table_version(table: &str) -> Option<&str> {
    let inner = table.trim_start_matches('{').trim_end_matches('}');
    inner.split(',').find_map(|pair| {
        let (key, value) = pair.split_once('=')?;
        (key.trim() == "version")
            .then(|| quoted(value.trim()))
            .flatten()
    })
}

/// The crates `prose` names a version of: "tokio 1.38", "`time` 0.3", "axum version 0.7". `known` says which names are crates.
/// Many crates are named like ordinary words, so a name counts when it is written as code, its version is written as one
/// (`v0.3`, `0.3.1`), or `sure` knows this page is about it. A version told as history or as a minimum is not out of date.
pub fn mentioned_crates(
    prose: &str,
    known: impl Fn(&str) -> bool,
    sure: impl Fn(&str) -> bool,
) -> Vec<PinnedCrate> {
    let words: Vec<&str> = prose.split_whitespace().collect();
    let mut found = Vec::new();
    for (at, word) in words.iter().enumerate() {
        let name = word
            .trim_matches(|c: char| !c.is_alphanumeric())
            .to_ascii_lowercase();
        if !known(&name) || !word.ends_with(|c: char| c.is_alphanumeric() || c == '`') {
            continue;
        }
        let spelled_out = words
            .get(at + 1)
            .is_some_and(|next| next.eq_ignore_ascii_case("version"));
        let version_at = at + 1 + usize::from(spelled_out);
        let Some(written) = words.get(version_at) else {
            continue;
        };
        let written =
            written.trim_end_matches(['.', ',', ';', ':', ')', ']', '`', '"', '”', '?', '!']);
        let written = written.trim_start_matches('`');
        let version = written.strip_prefix('v').unwrap_or(written);
        let parts: Vec<&str> = version.split('.').collect();
        let is_version = (2..=3).contains(&parts.len())
            && parts
                .iter()
                .all(|part| !part.is_empty() && part.chars().all(|c| c.is_ascii_digit()));
        if !is_version {
            continue;
        }
        let written_as_version = spelled_out || version != written || parts.len() == 3;
        if !(word.starts_with('`') || written_as_version || sure(&name)) {
            continue;
        }
        let word_at = |at: usize| words.get(at).copied().unwrap_or_default();
        let history = at > 0 && is_one_of(word_at(at - 1), &["since", "before", "until", "from"]);
        let minimum = is_one_of(word_at(version_at + 1), &["and", "or"])
            && is_one_of(
                word_at(version_at + 2),
                &["newer", "later", "above", "up", "higher"],
            );
        let measure = is_one_of(
            word_at(version_at + 1),
            &["ms", "s", "ns", "µs", "times", "seconds"],
        );
        if history || minimum || measure {
            continue;
        }
        found.push(PinnedCrate {
            name,
            version: version.to_owned(),
        });
    }
    found
}

fn is_one_of(word: &str, words: &[&str]) -> bool {
    let word = word.trim_end_matches(['.', ',', ';', ':', ')']);
    words.iter().any(|one| word.eq_ignore_ascii_case(one))
}

/// Whether a pinned requirement is a release line behind `latest`. Releases on one
/// compatible line (`1.47.0` and `1.47.3`, or `0.12.1` and `0.12.4`) count as current,
/// since a requirement already accepts them; anything older is reported.
pub fn is_outdated(pinned: &str, latest: &str) -> bool {
    match (release_line(pinned), release_line(latest)) {
        (Some(pinned), Some(latest)) => pinned < latest,
        _ => false,
    }
}

/// The compatible release line of a version: `(major, minor)` from `1.x`, or
/// `(0, minor)` for `0.x`, where Cargo treats each minor as breaking. Operators like
/// `^`, `~` and `=` are dropped; wildcards and ranges are not compared.
fn release_line(version: &str) -> Option<(u64, u64)> {
    let version = version.trim().trim_start_matches(['^', '~', '=']).trim();
    let mut parts = version.split('.');
    let major: u64 = parts.next()?.parse().ok()?;
    let minor: u64 = match parts.next() {
        Some(minor) => minor.parse().ok()?,
        None => 0,
    };
    Some((major, minor))
}

/// What a link check found. Only a page the server says is gone counts as broken:
/// a timeout or a 5xx is often the other site having a bad hour.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LinkHealth {
    Fine,
    Broken,
    Unknown,
}

impl LinkHealth {
    pub fn from_status(status: Option<u16>) -> Self {
        match status {
            Some(404 | 410) => LinkHealth::Broken,
            Some(200..=399) => LinkHealth::Fine,
            _ => LinkHealth::Unknown,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn names(found: &[PinnedCrate]) -> Vec<(&str, &str)> {
        found
            .iter()
            .map(|c| (c.name.as_str(), c.version.as_str()))
            .collect()
    }

    #[test]
    fn reads_plain_and_table_dependencies_from_a_manifest() {
        let manifest = r#"
[package]
name = "queue"
version = "0.1.0"

[dependencies]
tokio = { version = "1.38", features = ["full"] } # async runtime
crossbeam = "0.8"
local = { path = "../local" }

[dev-dependencies]
proptest = "1"
"#;
        assert_eq!(
            names(&pinned_crates("toml", None, manifest)),
            [("tokio", "1.38"), ("crossbeam", "0.8"), ("proptest", "1")]
        );
    }

    #[test]
    fn a_block_named_cargo_toml_counts_whatever_its_language() {
        let found = pinned_crates("", Some("Cargo.toml"), "[dependencies]\nserde = \"1.0\"");
        assert_eq!(names(&found), [("serde", "1.0")]);
    }

    #[test]
    fn ignores_other_languages_and_non_dependency_tables() {
        assert!(pinned_crates("rust", None, "[dependencies]\ntokio = \"1\"").is_empty());
        assert!(pinned_crates("toml", None, "[package]\nversion = \"1.2\"").is_empty());
    }

    #[test]
    fn a_sentence_that_names_a_crate_and_its_version_is_read() {
        let read = |prose: &str| {
            let known = |name: &str| ["tokio", "time", "axum"].contains(&name);
            mentioned_crates(prose, known, |name| name == "tokio")
                .into_iter()
                .map(|found| format!("{} {}", found.name, found.version))
                .collect::<Vec<_>>()
        };
        assert_eq!(read("This runs on Tokio 1.38."), ["tokio 1.38"]);
        assert_eq!(
            read("We use `time` 0.3, axum version 0.7 and `axum 0.6`"),
            ["time 0.3", "axum 0.7", "axum 0.6"]
        );
        assert_eq!(read("(axum v0.7)"), ["axum 0.7"]);
        assert!(read("It took less time 1.5 of three runs.").is_empty());
        assert!(read("In tokio 1.5 ms pass.").is_empty());
        assert!(read("Stable since tokio 1.20, needs tokio 1.30 or newer.").is_empty());
        assert!(read("tokio, 1.38 of them").is_empty());
    }

    #[test]
    fn a_line_behind_the_latest_release_line_is_outdated() {
        assert!(is_outdated("1.38", "1.47.1"));
        assert!(is_outdated("0.11", "0.12.4"));
        assert!(!is_outdated("1.47", "1.47.3"));
        assert!(!is_outdated("^1", "1.0.9"));
        assert!(!is_outdated("*", "1.47.0"), "wildcards are not compared");
    }

    #[test]
    fn only_a_gone_page_is_a_broken_link() {
        assert_eq!(LinkHealth::from_status(Some(404)), LinkHealth::Broken);
        assert_eq!(LinkHealth::from_status(Some(410)), LinkHealth::Broken);
        assert_eq!(LinkHealth::from_status(Some(301)), LinkHealth::Fine);
        assert_eq!(LinkHealth::from_status(Some(503)), LinkHealth::Unknown);
        assert_eq!(LinkHealth::from_status(None), LinkHealth::Unknown);
    }
}
