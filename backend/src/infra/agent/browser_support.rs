//! Whether a web platform feature is Baseline, and since when (docs/AGENT-PLAN.md §61 `browser.support`). Offline: the table is
//! the trimmed `web-features` data (CC BY 4.0, https://github.com/web-platform-dx/web-features) kept in the repository and
//! rebuilt by `scripts/web_features.py` whenever that package is bumped, so an answer names the data version it came from.

use std::sync::OnceLock;

use serde::Deserialize;
use serde_json::{Value, json};

const DATA: &str = include_str!("data/web-features.json");
const MAX_RESULTS: usize = 5;

#[derive(Debug, Deserialize)]
struct Table {
    version: String,
    features: Vec<Feature>,
}

#[derive(Debug, Deserialize)]
struct Feature {
    id: String,
    name: Option<String>,
    baseline: Option<String>,
    low: Option<String>,
    high: Option<String>,
    #[serde(default)]
    support: std::collections::BTreeMap<String, String>,
    spec: Option<String>,
    /// A feature that was merged into another: the table keeps the old id so a post's wording still finds it.
    moved_to: Option<String>,
}

fn table() -> &'static Table {
    static TABLE: OnceLock<Table> = OnceLock::new();
    TABLE.get_or_init(|| {
        serde_json::from_str(DATA)
            .expect("web-features.json is valid; scripts/web_features.py wrote it")
    })
}

/// A name as an identifier: lower case words joined by `-` (`Container queries` → `container-queries`).
fn slug(text: &str) -> String {
    text.to_lowercase()
        .split(|c: char| !c.is_alphanumeric())
        .filter(|word| !word.is_empty())
        .collect::<Vec<_>>()
        .join("-")
}

fn words(text: &str) -> Vec<String> {
    text.to_lowercase()
        .split(|c: char| !c.is_alphanumeric())
        .filter(|word| !word.is_empty())
        .map(str::to_owned)
        .collect()
}

/// How well `query` names `feature`: an identifier match beats a name that holds the phrase beats one that holds every word.
fn score(feature: &Feature, query: &str, query_words: &[String]) -> u32 {
    let id = feature.id.as_str();
    let name = feature.name.as_deref().map(slug).unwrap_or_default();
    if id == query || name == query {
        100
    } else if id.contains(query) || name.contains(query) {
        60
    } else if !query_words.is_empty() && {
        let haystack = format!("{id} {name}");
        query_words
            .iter()
            .all(|word| haystack.contains(word.as_str()))
    } {
        30
    } else {
        0
    }
}

fn resolved(feature: &Feature) -> &Feature {
    feature
        .moved_to
        .as_deref()
        .and_then(|target| table().features.iter().find(|f| f.id == target))
        .unwrap_or(feature)
}

fn describe(feature: &Feature, asked: &Feature) -> Value {
    let (state, since) = match feature.baseline.as_deref() {
        Some("widely") => ("widely available", feature.high.clone()),
        Some("newly") => ("newly available", feature.low.clone()),
        _ => ("limited availability", None),
    };
    json!({
        "id": feature.id,
        "name": feature.name,
        "baseline": state,
        "since": since,
        "newly_available_since": feature.low,
        "first_release": feature.support,
        "spec": feature.spec,
        "was_called": (asked.id != feature.id).then(|| asked.id.clone()),
    })
}

/// The features that best match `query`, best first, with where each stands and the release that first shipped it in
/// Chrome, Edge, Firefox and Safari.
pub fn lookup(query: &str) -> Value {
    let slugged = slug(query);
    let query_words = words(query);
    let mut scored: Vec<(u32, &Feature)> = table()
        .features
        .iter()
        .filter_map(|feature| match score(feature, &slugged, &query_words) {
            0 => None,
            points => Some((points, feature)),
        })
        .collect();
    scored.sort_by(|a, b| b.0.cmp(&a.0).then(a.1.id.len().cmp(&b.1.id.len())));
    let mut seen: Vec<&str> = Vec::new();
    let mut found = Vec::new();
    for (_, asked) in scored {
        let feature = resolved(asked);
        if seen.contains(&feature.id.as_str()) {
            continue;
        }
        seen.push(&feature.id);
        found.push(describe(feature, asked));
        if found.len() == MAX_RESULTS {
            break;
        }
    }
    json!({
        "features": found,
        "source": format!("web-features {} (CC BY 4.0)", table().version),
        "note": if found.is_empty() {
            "no feature by that name; try the feature's usual name, such as `container queries` or `:has()`"
        } else {
            "Baseline is the web-features project's reading of support across the major browsers; `since` is when it reached that level"
        },
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_feature_is_found_by_identifier_or_by_its_name() {
        let by_name = lookup("container queries");
        let by_id = lookup("container-queries");

        assert_eq!(by_name["features"][0]["id"], "container-queries");
        assert_eq!(by_id["features"][0]["id"], "container-queries");
        assert_eq!(by_name["features"][0]["baseline"], "widely available");
        assert_eq!(by_name["features"][0]["first_release"]["safari"], "16");
    }

    #[test]
    fn a_feature_that_was_merged_answers_with_the_one_that_replaced_it() {
        let answer = lookup("masonry");

        assert_eq!(answer["features"][0]["id"], "grid-lanes");
        assert_eq!(answer["features"][0]["was_called"], "masonry");
    }

    #[test]
    fn a_name_that_matches_nothing_says_so_and_names_the_data_it_checked() {
        let answer = lookup("zorbleflux");

        assert_eq!(answer["features"], json!([]));
        assert!(
            answer["source"]
                .as_str()
                .expect("source")
                .starts_with("web-features ")
        );
    }
}
