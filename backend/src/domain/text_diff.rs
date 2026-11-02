//! Paragraph-level diff of a document's markdown, for the reader's "Show changes".

use serde::Serialize;
use similar::{ChangeTag, DiffOp, TextDiff};

/// Hunks past this many are dropped; the reader is told the diff was cut short.
const MAX_HUNKS: usize = 40;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Edit {
    Equal,
    Removed,
    Added,
}

/// A run of words that is the same, removed from the old text or added in the new one.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Segment {
    pub edit: Edit,
    pub text: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum HunkKind {
    Changed,
    Added,
    Removed,
}

/// One edited paragraph. `new_index` is its position among the new text's paragraphs
/// (none for a removed one), which is how a reader's highlight on it is found.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Hunk {
    pub kind: HunkKind,
    pub new_index: Option<usize>,
    pub segments: Vec<Segment>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct TextDiffResult {
    pub hunks: Vec<Hunk>,
    pub unchanged_paragraphs: usize,
    pub truncated: bool,
}

/// Paragraphs of markdown: blocks separated by blank lines, except inside a code fence
/// where a blank line belongs to the code.
fn paragraphs(markdown: &str) -> Vec<String> {
    let mut blocks = Vec::new();
    let mut current: Vec<&str> = Vec::new();
    let mut in_fence = false;
    for line in markdown.lines() {
        if line.trim_start().starts_with("```") {
            in_fence = !in_fence;
        }
        if line.trim().is_empty() && !in_fence {
            if !current.is_empty() {
                blocks.push(current.join("\n"));
                current.clear();
            }
        } else {
            current.push(line);
        }
    }
    if !current.is_empty() {
        blocks.push(current.join("\n"));
    }
    blocks
}

fn whole(edit: Edit, text: &str) -> Vec<Segment> {
    vec![Segment {
        edit,
        text: text.to_owned(),
    }]
}

/// Word-level segments turning `old` into `new`, adjacent same-edit words merged.
fn word_segments(old: &str, new: &str) -> Vec<Segment> {
    let mut segments: Vec<Segment> = Vec::new();
    for change in TextDiff::from_words(old, new).iter_all_changes() {
        let edit = match change.tag() {
            ChangeTag::Equal => Edit::Equal,
            ChangeTag::Delete => Edit::Removed,
            ChangeTag::Insert => Edit::Added,
        };
        match segments.last_mut() {
            Some(last) if last.edit == edit => last.text.push_str(change.value()),
            _ => segments.push(Segment {
                edit,
                text: change.value().to_owned(),
            }),
        }
    }
    segments
}

/// The paragraphs that differ between `old` and `new`; a paragraph edited in place gets
/// a word diff, one replaced by an unrelated number of paragraphs is paired up in order
/// with the leftovers shown as added or removed.
pub fn diff_paragraphs(old: &str, new: &str) -> TextDiffResult {
    let old_blocks = paragraphs(old);
    let new_blocks = paragraphs(new);
    let old_refs: Vec<&str> = old_blocks.iter().map(String::as_str).collect();
    let new_refs: Vec<&str> = new_blocks.iter().map(String::as_str).collect();
    let diff = TextDiff::from_slices(&old_refs, &new_refs);
    let mut hunks = Vec::new();
    let mut unchanged = 0;
    for op in diff.ops() {
        match *op {
            DiffOp::Equal { len, .. } => unchanged += len,
            DiffOp::Delete {
                old_index, old_len, ..
            } => hunks.extend((old_index..old_index + old_len).map(|i| Hunk {
                kind: HunkKind::Removed,
                new_index: None,
                segments: whole(Edit::Removed, &old_blocks[i]),
            })),
            DiffOp::Insert {
                new_index, new_len, ..
            } => hunks.extend((new_index..new_index + new_len).map(|i| Hunk {
                kind: HunkKind::Added,
                new_index: Some(i),
                segments: whole(Edit::Added, &new_blocks[i]),
            })),
            DiffOp::Replace {
                old_index,
                old_len,
                new_index,
                new_len,
            } => {
                for offset in 0..old_len.max(new_len) {
                    let old_block = (offset < old_len).then(|| &old_blocks[old_index + offset]);
                    let new_block = (offset < new_len).then(|| &new_blocks[new_index + offset]);
                    hunks.push(match (old_block, new_block) {
                        (Some(old_text), Some(new_text)) => Hunk {
                            kind: HunkKind::Changed,
                            new_index: Some(new_index + offset),
                            segments: word_segments(old_text, new_text),
                        },
                        (Some(old_text), None) => Hunk {
                            kind: HunkKind::Removed,
                            new_index: None,
                            segments: whole(Edit::Removed, old_text),
                        },
                        (None, Some(new_text)) => Hunk {
                            kind: HunkKind::Added,
                            new_index: Some(new_index + offset),
                            segments: whole(Edit::Added, new_text),
                        },
                        (None, None) => continue,
                    });
                }
            }
        }
    }
    let truncated = hunks.len() > MAX_HUNKS;
    hunks.truncate(MAX_HUNKS);
    TextDiffResult {
        hunks,
        unchanged_paragraphs: unchanged,
        truncated,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn text_of(hunk: &Hunk, edit: Edit) -> String {
        hunk.segments
            .iter()
            .filter(|s| s.edit == edit)
            .map(|s| s.text.as_str())
            .collect()
    }

    #[test]
    fn edited_paragraph_gets_a_word_diff_and_the_rest_counts_as_unchanged() {
        let old = "Intro stays.\n\nUse Relaxed ordering here.\n\nOutro stays.";
        let new = "Intro stays.\n\nUse Release ordering here.\n\nOutro stays.";
        let diff = diff_paragraphs(old, new);
        assert_eq!(diff.unchanged_paragraphs, 2);
        assert_eq!(diff.hunks.len(), 1);
        let hunk = &diff.hunks[0];
        assert_eq!(hunk.kind, HunkKind::Changed);
        assert_eq!(hunk.new_index, Some(1));
        assert_eq!(text_of(hunk, Edit::Removed), "Relaxed");
        assert_eq!(text_of(hunk, Edit::Added), "Release");
    }

    #[test]
    fn added_and_removed_paragraphs_are_whole_hunks() {
        let diff = diff_paragraphs("A.\n\nB.", "A.\n\nB.\n\nC.");
        assert_eq!(diff.hunks.len(), 1);
        assert_eq!(diff.hunks[0].kind, HunkKind::Added);
        assert_eq!(diff.hunks[0].new_index, Some(2));

        let diff = diff_paragraphs("A.\n\nB.", "A.");
        assert_eq!(diff.hunks[0].kind, HunkKind::Removed);
        assert_eq!(diff.hunks[0].new_index, None);
    }

    #[test]
    fn blank_line_inside_a_code_fence_does_not_split_the_paragraph() {
        let code = "```rust\nlet a = 1;\n\nlet b = 2;\n```";
        assert_eq!(paragraphs(&format!("Before.\n\n{code}\n\nAfter.")).len(), 3);
    }

    #[test]
    fn identical_text_has_no_hunks() {
        let diff = diff_paragraphs("A.\n\nB.", "A.\n\nB.");
        assert!(diff.hunks.is_empty());
        assert_eq!(diff.unchanged_paragraphs, 2);
    }

    #[test]
    fn a_huge_diff_is_cut_and_flagged() {
        let new: Vec<String> = (0..MAX_HUNKS + 5)
            .map(|i| format!("Paragraph {i}."))
            .collect();
        let diff = diff_paragraphs("", &new.join("\n\n"));
        assert_eq!(diff.hunks.len(), MAX_HUNKS);
        assert!(diff.truncated);
    }
}
