//! The text of each top-level block of a draft, as the editor reads it.
//!
//! A text-quote anchor (`agent_core::anchor`) is searched for block by block, and the editor takes a block's text
//! with ProseMirror's `textBetween(0, size, "\n", "\n")`: text nodes as they are, every other leaf (a hard break, an
//! image, a footnote mark) as a line break, and a line break between text blocks that follow each other inside one
//! block (the paragraphs of a list, the cells of a table). Reading the same way here is what lets the backend find the
//! passage an anchor was made from in the editor.

use super::{EditorNode, parse_markdown};

/// Each top-level block of `markdown` as the editor would give its text, in order.
pub fn block_texts(markdown: &str) -> Vec<String> {
    let EditorNode::Doc { content } = parse_markdown(markdown) else {
        return Vec::new();
    };
    content
        .iter()
        .map(|block| {
            let mut text = String::new();
            let mut first_text_block = true;
            for child in children(block) {
                collect(child, &mut text, &mut first_text_block);
            }
            text
        })
        .collect()
}

fn children(node: &EditorNode) -> &[EditorNode] {
    match node {
        EditorNode::Doc { content }
        | EditorNode::Paragraph { content }
        | EditorNode::Heading { content, .. }
        | EditorNode::Blockquote { content }
        | EditorNode::BulletList { content, .. }
        | EditorNode::OrderedList { content, .. }
        | EditorNode::ListItem { content }
        | EditorNode::TaskList { content }
        | EditorNode::TaskItem { content, .. }
        | EditorNode::CodeBlock { content, .. }
        | EditorNode::Table { content, .. }
        | EditorNode::TableRow { content }
        | EditorNode::TableHeader { content }
        | EditorNode::TableCell { content }
        | EditorNode::Callout { content, .. }
        | EditorNode::Aside { content, .. } => content,
        EditorNode::HorizontalRule
        | EditorNode::Directive { .. }
        | EditorNode::RawBlock { .. }
        | EditorNode::Text { .. }
        | EditorNode::HardBreak { .. }
        | EditorNode::Image { .. }
        | EditorNode::FootnoteReference { .. }
        | EditorNode::RawInline { .. } => &[],
    }
}

/// What a node contributes to the text, by ProseMirror's own categories.
enum Role {
    Words,
    InlineLeaf,
    BlockLeaf,
    TextBlock,
    Container,
}

fn role(node: &EditorNode) -> Role {
    match node {
        EditorNode::Text { .. } => Role::Words,
        EditorNode::HardBreak { .. }
        | EditorNode::Image { .. }
        | EditorNode::FootnoteReference { .. }
        | EditorNode::RawInline { .. } => Role::InlineLeaf,
        EditorNode::HorizontalRule | EditorNode::Directive { .. } | EditorNode::RawBlock { .. } => {
            Role::BlockLeaf
        }
        EditorNode::Paragraph { .. }
        | EditorNode::Heading { .. }
        | EditorNode::CodeBlock { .. } => Role::TextBlock,
        _ => Role::Container,
    }
}

fn collect(node: &EditorNode, text: &mut String, first_text_block: &mut bool) {
    let role = role(node);
    if let EditorNode::Text { text: words, .. } = node {
        text.push_str(words);
    }
    if matches!(role, Role::TextBlock | Role::BlockLeaf) {
        if *first_text_block {
            *first_text_block = false;
        } else {
            text.push('\n');
        }
    }
    if matches!(role, Role::InlineLeaf | Role::BlockLeaf) {
        text.push('\n');
    }
    for child in children(node) {
        collect(child, text, first_text_block);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn each_top_level_block_is_one_entry_with_hard_breaks_as_line_breaks() {
        let blocks = block_texts("First *line*  \nsecond line.\n\n# A heading\n\nLast.");
        assert_eq!(blocks, ["First line\nsecond line.", "A heading", "Last."]);
    }

    #[test]
    fn the_paragraphs_of_a_list_are_separated_by_a_line_break() {
        let blocks = block_texts("- one\n- two\n\nAfter.");
        assert_eq!(blocks, ["one\ntwo", "After."]);
    }

    #[test]
    fn a_rule_between_paragraphs_keeps_its_place_in_the_numbering() {
        assert_eq!(block_texts("A.\n\n---\n\nB.").len(), 3);
    }
}
