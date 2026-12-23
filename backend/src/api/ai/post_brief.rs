//! What every writing request says about the post it belongs to and about how the owner writes: the post's title, topic and
//! promise, the measured voice the editor sends, and the owner's style sheet. One place, so a rewrite, a summary and a review
//! are all told the same. Said even when "send only the selected block" is on: it holds nothing from the draft's body.

use serde::Deserialize;
use sqlx::PgPool;

use crate::api::ApiError;
use crate::infra::agent::style_sheet;

/// The most one line of the brief may add to a prompt.
const LINE_CHARS: usize = 400;

/// The post's details as the editor holds them, saved or not.
#[derive(Deserialize, Default)]
#[serde(default)]
pub struct PostBrief {
    /// The post's address, for the usage log; not told to the model.
    pub slug: String,
    pub title: String,
    pub summary: String,
    pub tags: Vec<String>,
    /// post, til, wiki and so on.
    pub kind: String,
    pub series: String,
    pub topic: String,
    /// The one sentence the post promises its reader.
    pub promise: String,
    /// Who it is written for: beginner, intermediate or advanced.
    pub level: String,
    /// The author's measured habits in one line, when they have measured their posts.
    pub voice: String,
}

impl PostBrief {
    /// The filled-in details, one per line; empty when nothing is known yet.
    pub fn lines(&self) -> String {
        let tags = self.tags.join(", ");
        [
            ("Title", &self.title),
            ("Kind", &self.kind),
            ("Topic", &self.topic),
            ("Summary", &self.summary),
            ("What it promises the reader", &self.promise),
            ("Written for", &self.level),
            ("Tags", &tags),
            ("Series", &self.series),
            ("How the author writes", &self.voice),
        ]
        .into_iter()
        .filter(|(_, value)| !value.trim().is_empty())
        .map(|(label, value)| {
            let value = value.split_whitespace().collect::<Vec<_>>().join(" ");
            format!("- {label}: {}\n", super::leading_chars(&value, LINE_CHARS))
        })
        .collect()
    }
}

/// The owner's style sheet as the end of a system prompt; empty when none is written.
pub async fn house_style(pool: &PgPool) -> Result<String, ApiError> {
    let sheet = style_sheet::get(pool).await?;
    Ok(style_sheet::with_notes(&sheet, None)
        .map(|text| format!("\n\n{text}"))
        .unwrap_or_default())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_known_details_are_said_and_each_stays_on_its_own_line() {
        let brief = PostBrief {
            title: "Locks".to_owned(),
            promise: "You will know when\na mutex is enough.".to_owned(),
            ..PostBrief::default()
        };
        assert_eq!(
            brief.lines(),
            "- Title: Locks\n- What it promises the reader: You will know when a mutex is enough.\n"
        );
        assert_eq!(PostBrief::default().lines(), "");
    }

    #[test]
    fn a_very_long_detail_cannot_crowd_out_the_request() {
        let brief = PostBrief {
            summary: "word ".repeat(2_000),
            ..PostBrief::default()
        };
        assert!(brief.lines().chars().count() < LINE_CHARS + 40);
    }
}
