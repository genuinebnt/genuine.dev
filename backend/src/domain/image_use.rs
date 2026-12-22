//! Where a picture is shown, in the owner's words: the block, and whether a reader who cannot see it is told what it shows.

use super::block_ops::blocks;

/// "block 6, with alt text", once per block of `body` that shows `url`.
pub fn uses_in_body(body: &str, url: &str) -> Vec<String> {
    blocks(body)
        .iter()
        .enumerate()
        .filter_map(|(index, span)| {
            let block = &body[span.start..span.end];
            let at = block.find(url)?;
            let told = if has_alt(block, at) {
                "with alt text"
            } else {
                "no alt text"
            };
            Some(format!("block {}, {told}", index + 1))
        })
        .collect()
}

/// Whether the picture at byte `at` of `block` has alternative text: `![words](url)`, or an `alt="words"` beside it.
fn has_alt(block: &str, at: usize) -> bool {
    let before = &block[..at];
    if let Some(label) = before.strip_suffix("](") {
        return label
            .rfind("![")
            .is_some_and(|start| !label[start + 2..].trim().is_empty());
    }
    let tag = before.rfind(['<', '{', '\n']).unwrap_or(0);
    let end = block[at..]
        .find(['>', '}', '\n'])
        .map_or(block.len(), |end| at + end);
    ["alt=\"", "alt='"].iter().any(|alt| {
        block[tag..end]
            .find(alt)
            .is_some_and(|found| !block[tag + found + alt.len()..].starts_with(['"', '\'']))
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn says_which_block_shows_a_picture_and_whether_it_has_alt_text() {
        let body = "# Title\n\nWords.\n\n![Terms](/uploads/a.png)\n\n![](/uploads/a.png)\n\n![x](/uploads/b.png)\n";
        assert_eq!(
            uses_in_body(body, "/uploads/a.png"),
            ["block 3, with alt text", "block 4, no alt text"]
        );
        assert!(uses_in_body(body, "/uploads/c.png").is_empty());
    }

    #[test]
    fn reads_the_alt_text_of_a_picture_written_as_html_or_a_directive() {
        let html =
            "<img src=\"/uploads/a.png\" alt=\"Terms\">\n\n<img alt=\"\" src=\"/uploads/a.png\">";
        assert_eq!(
            uses_in_body(html, "/uploads/a.png"),
            ["block 1, with alt text", "block 2, no alt text"]
        );
        let directive = ":::figure{src=\"/uploads/a.png\" alt=\"Terms\"}\nWords\n:::";
        assert_eq!(
            uses_in_body(directive, "/uploads/a.png"),
            ["block 1, with alt text"]
        );
    }
}
