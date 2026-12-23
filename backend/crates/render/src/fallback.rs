//! Plain Markdown for every directive (docs/AGENT-PLAN.md §34 W19): what a reader gets in a feed, in print or in a
//! cross-post when the visual block is gone. How each directive reads is the catalogue's `fallback` field, so a new
//! directive says it once and this module, the audit and the repurposing outputs all follow it.
//!
//! The output is ordinary Markdown with no `:::` line in it. Text outside directives, and code fences, pass through
//! unchanged, so the conversion is safe to run on a whole post.

use crate::catalogue::{Fallback, find};
use crate::directive::{self, Args, Block, Node};

/// `markdown` with every directive block replaced by its fallback form.
pub fn plain_markdown(markdown: &str) -> String {
    let (nodes, _) = directive::parse(markdown);
    let mut out = String::new();
    write_nodes(&nodes, &mut out);
    let mut text = out.trim().to_owned();
    text.push('\n');
    text
}

/// Directive names in `markdown` (at any depth) the catalogue has no fallback for: they come out as their body alone.
pub fn unknown_directives(markdown: &str) -> Vec<String> {
    fn walk(blocks: &[Block], found: &mut Vec<String>) {
        for block in blocks {
            if find(&block.name).is_none() && !is_child(&block.name) && !found.contains(&block.name)
            {
                found.push(block.name.clone());
            }
            walk(&block.children, found);
        }
    }
    let (nodes, _) = directive::parse(markdown);
    let top: Vec<Block> = nodes
        .into_iter()
        .filter_map(|node| match node {
            Node::Directive(block) => Some(block),
            _ => None,
        })
        .collect();
    let mut found = Vec::new();
    walk(&top, &mut found);
    found
}

/// A child directive some catalogue entry owns (`tab`, `step`, `card`).
fn is_child(name: &str) -> bool {
    crate::catalogue::DIRECTIVES
        .iter()
        .any(|spec| spec.children.contains(&name))
}

fn write_nodes(nodes: &[Node], out: &mut String) {
    for node in nodes {
        match node {
            Node::Text(text) => out.push_str(text),
            Node::Code(code) => out.push_str(&fence(&code.info, &code.body)),
            Node::Directive(block) => {
                let converted = convert(block);
                if !converted.trim().is_empty() {
                    out.push_str(converted.trim_end());
                    out.push_str("\n\n");
                }
            }
        }
    }
}

/// A code fence long enough that nothing inside the code can close it.
fn fence(info: &str, body: &str) -> String {
    let longest = body
        .lines()
        .map(|line| line.trim_start().chars().take_while(|c| *c == '`').count())
        .max()
        .unwrap_or(0);
    let ticks = "`".repeat(longest.max(2) + 1);
    format!("{ticks}{info}\n{body}\n{ticks}\n\n")
}

/// Every quoted argument, skipping the bare words (a colour or a domain) before them.
fn quoted_all(args: &Args) -> Vec<&str> {
    (0..args.len())
        .filter_map(|index| args.quoted(index))
        .collect()
}

fn numbers(block: &Block) -> String {
    let args = args_of(block);
    match crate::chart::parse(&block.body) {
        Ok(table) => format!(
            "**{}**\n\n{}",
            crate::chart::heading(&args).title,
            table.to_markdown()
        ),
        Err(_) => inner(&block.body),
    }
}

fn args_of(block: &Block) -> Args {
    Args::parse(&block.arg, block.line, &mut Vec::new())
}

/// A block's own text with any directives inside it converted too.
fn inner(body: &str) -> String {
    plain_markdown(body).trim().to_owned()
}

fn quoted_lines(text: &str) -> String {
    text.lines()
        .map(|line| {
            if line.is_empty() {
                ">".to_owned()
            } else {
                format!("> {line}")
            }
        })
        .collect::<Vec<_>>()
        .join("\n")
}

fn convert(block: &Block) -> String {
    let Some(spec) = find(&block.name) else {
        return inner(&block.body);
    };
    match spec.fallback {
        Fallback::Callout => callout(block),
        Fallback::Aside => {
            let args = args_of(block);
            let name = args.quoted(0).unwrap_or("Note");
            quoted_lines(&format!("**{name}:** {}", inner(&block.body)))
        }
        Fallback::Quote => {
            let args = args_of(block);
            let mut text = quoted_lines(&inner(&block.body));
            if let Some(attribution) = args.quoted(0).filter(|a| !a.is_empty()) {
                text.push_str(&format!("\n>\n> — {attribution}"));
            }
            text
        }
        Fallback::Details => {
            let args = args_of(block);
            format!(
                "**{}**\n\n{}",
                args.quoted(0).unwrap_or("Details"),
                inner(&block.body)
            )
        }
        Fallback::Label => format!("**{}**", block.arg.trim()),
        Fallback::Figure => figure(block),
        Fallback::Numbers => numbers(block),
        Fallback::Layout => {
            crate::memory::to_markdown(&block.body).unwrap_or_else(|| inner(&block.body))
        }
        Fallback::Values => {
            crate::explore::to_markdown(args_of(block).quoted(0).unwrap_or_default(), &block.body)
                .unwrap_or_else(|| inner(&block.body))
        }
        Fallback::Arrows => {
            crate::diagram::to_markdown(block).unwrap_or_else(|| inner(&block.body))
        }
        Fallback::Steps => block
            .children_named("step")
            .enumerate()
            .map(|(index, step)| {
                format!(
                    "{}. {}",
                    index + 1,
                    args_of(step).quoted(0).unwrap_or("Step")
                )
            })
            .collect::<Vec<_>>()
            .join("\n"),
        Fallback::Words => {
            let title = args_of(block).quoted(0).unwrap_or_default().to_owned();
            let (mut words, _) = directive::parse(&block.body);
            words.retain(|node| !matches!(node, Node::Code(_)));
            let mut text = String::new();
            write_nodes(&words, &mut text);
            format!("**{title}**\n\n{}", text.trim())
        }
        Fallback::Procedure => block
            .children_named("step")
            .enumerate()
            .map(|(index, step)| procedure_step(index + 1, step))
            .collect::<Vec<_>>()
            .join("\n\n"),
        Fallback::Fence(language) => fence(language, block.body.trim()).trim_end().to_owned(),
        Fallback::List => block
            .body
            .lines()
            .filter(|line| !line.trim().is_empty())
            .map(|line| format!("- {}", list_entry(&block.name, line)))
            .collect::<Vec<_>>()
            .join("\n"),
        Fallback::Table => block.body.trim().to_owned(),
        Fallback::Headings => headings(block),
        Fallback::Link => crate::linked::to_markdown(block),
        Fallback::Body => inner(&block.body),
        Fallback::Drop => String::new(),
    }
}

/// `3. **Title**`, and what the step holds under it, indented so that a list reader keeps it in the step.
fn procedure_step(number: usize, step: &Block) -> String {
    let marker = format!("{number}. ");
    let title = crate::steps::title_of(step, &mut Vec::new());
    let mut item = format!("{marker}**{title}**");
    let body = inner(&step.body);
    if !body.is_empty() {
        item.push('\n');
    }
    for line in body.lines() {
        item.push('\n');
        if !line.is_empty() {
            item.push_str(&" ".repeat(marker.len()));
            item.push_str(line);
        }
    }
    item
}

fn callout(block: &Block) -> String {
    const TONES: [&str; 6] = ["note", "info", "tip", "warn", "danger", "success"];
    let args = args_of(block);
    let tone = args
        .word(0)
        .filter(|word| TONES.contains(word))
        .unwrap_or("warn");
    let title = (0..args.len())
        .find_map(|index| args.quoted(index))
        .filter(|title| !title.is_empty());
    let label = match title {
        Some(title) => format!("**{title}** ({tone})"),
        None => format!("**{}**", tone[..1].to_uppercase() + &tone[1..]),
    };
    quoted_lines(&format!("{label}\n\n{}", inner(&block.body)))
}

fn figure(block: &Block) -> String {
    let args = args_of(block);
    let caption = args.quoted(0).map(str::to_owned);
    let title = element_text(&block.body, "title");
    let description = element_text(&block.body, "desc");
    let words = [caption, title, description]
        .into_iter()
        .flatten()
        .collect::<Vec<_>>();
    // A caption and a title that say the same thing once.
    let mut unique: Vec<String> = Vec::new();
    for word in words {
        if !unique.iter().any(|seen| seen.eq_ignore_ascii_case(&word)) {
            unique.push(word);
        }
    }
    if unique.is_empty() {
        "*[Figure]*".to_owned()
    } else {
        format!("*Figure: {}*", unique.join(" — "))
    }
}

/// The text inside the first `<tag>…</tag>`, trimmed.
fn element_text(text: &str, tag: &str) -> Option<String> {
    let start = text.find(&format!("<{tag}>"))? + tag.len() + 2;
    let end = text[start..].find(&format!("</{tag}>"))? + start;
    let inner = text[start..end].trim();
    (!inner.is_empty()).then(|| inner.to_owned())
}

/// One entry of a line-based list (`name | role`, `icon | Title | Description`, `2026 Title — text`) as a sentence.
fn list_entry(directive: &str, line: &str) -> String {
    let parts: Vec<&str> = line.split('|').map(str::trim).collect();
    match (directive, parts.as_slice()) {
        ("icon-cards", [_icon, title, description, ..]) => format!("**{title}**: {description}"),
        ("timeline", [year, title, description, ..]) => {
            format!("**{year}** {title} — {description}")
        }
        (_, [name, role]) => format!("**{name}**: {role}"),
        _ => line.trim().to_owned(),
    }
}

fn headings(block: &Block) -> String {
    let args = args_of(block);
    let mut parts: Vec<String> = Vec::new();
    match block.name.as_str() {
        "tabs" => {
            for tab in block.children_named("tab") {
                parts.push(format!("### {}", args_of(tab).quoted(0).unwrap_or("Tab")));
                parts.push(tab_text(tab));
            }
            return parts.join("\n\n");
        }
        "accordion" => {
            let title = args.quoted(0).unwrap_or("Phase");
            let subtitle = args
                .quoted(1)
                .map(|text| format!(" — {text}"))
                .unwrap_or_default();
            parts.push(format!("### {title}{subtitle}"));
        }
        "uses-section" => parts.push(format!("### {}", args.rest(0).trim())),
        _ => {}
    }
    for child in &block.children {
        parts.extend(entry(child));
    }
    if block.children.is_empty() {
        parts.push(inner(&block.body));
    }
    parts.join("\n\n")
}

/// What a tab holds, in order: a concept as its bold name then its text, anything else as in the page.
fn tab_text(tab: &Block) -> String {
    let (nodes, _) = directive::parse(&tab.body);
    let parts: Vec<String> = nodes
        .iter()
        .filter_map(|node| match node {
            Node::Text(text) => Some(text.trim().to_owned()),
            Node::Code(code) => Some(fence(&code.info, &code.body).trim_end().to_owned()),
            Node::Directive(card) if card.name == "concept" => entry(card),
            Node::Directive(block) => Some(convert(block)),
        })
        .filter(|part| !part.is_empty())
        .collect();
    parts.join("\n\n")
}

/// One child of a container as bold name then its text.
fn entry(child: &Block) -> Option<String> {
    let args = args_of(child);
    let name = match child.name.as_str() {
        // `:::concept <domain> "Name"` and `:::card <colour> "Name" "owns: …"` carry a quoted name; the rest use the bare line.
        "concept" | "card" => quoted_all(&args).first().copied().unwrap_or("").to_owned(),
        _ => child.arg.trim().to_owned(),
    };
    let owns = (child.name == "card")
        .then(|| quoted_all(&args).get(1).copied().unwrap_or("").to_owned())
        .filter(|owns| !owns.is_empty());
    let heading = match owns {
        Some(owns) => format!("**{name}** — {owns}"),
        None => format!("**{name}**"),
    };
    let body = inner(&child.body);
    let mut text = heading;
    if !body.is_empty() {
        text.push_str("\n\n");
        text.push_str(&body);
    }
    Some(text)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::catalogue::DIRECTIVES;

    #[test]
    fn a_tab_reads_as_its_label_then_its_code_once() {
        let plain = plain_markdown(
            ":::tabs side-by-side\n:::tab \"Before\"\n```rust\nlet a = 1;\n```\n:::\n:::tab \"After\"\nWords.\n:::\n:::",
        );
        assert_eq!(
            plain,
            "### Before\n\n```rust\nlet a = 1;\n```\n\n### After\n\nWords.\n"
        );
    }

    fn plain(markdown: &str) -> String {
        plain_markdown(markdown)
    }

    #[test]
    fn a_callout_becomes_a_labelled_quote() {
        assert_eq!(
            plain(":::callout warn \"Heads up\"\nCheck the lock.\n:::"),
            "> **Heads up** (warn)\n>\n> Check the lock.\n"
        );
        assert!(plain(":::callout tip\nSmall win.\n:::").starts_with("> **Tip**"));
    }

    #[test]
    fn tabs_become_sequential_headings_with_their_concepts() {
        let text = plain(
            ":::tabs\n:::tab \"Rust\"\n:::concept rust \"Ownership\"\nOne owner at a time.\n:::\n:::\n:::tab \"Go\"\n:::concept dist \"Channels\"\nShare by talking.\n:::\n:::\n:::",
        );
        assert_eq!(
            text,
            "### Rust\n\n**Ownership**\n\nOne owner at a time.\n\n### Go\n\n**Channels**\n\nShare by talking.\n"
        );
    }

    #[test]
    fn a_figure_is_one_italic_line_from_its_caption_title_and_description() {
        let svg = "<svg><title>Queue</title><desc>Producers feed one queue.</desc></svg>";
        assert_eq!(
            plain(&format!(":::diagram \"Figure 1\"\n{svg}\n:::")),
            "*Figure: Figure 1 — Queue — Producers feed one queue.*\n"
        );
        assert_eq!(plain(":::diagram\n<svg></svg>\n:::"), "*[Figure]*\n");
        assert_eq!(
            plain(":::diagram \"Queue\"\n<svg><title>queue</title></svg>\n:::"),
            "*Figure: Queue*\n"
        );
    }

    #[test]
    fn mermaid_and_math_become_code_fences_a_diagram_sequence_a_numbered_list() {
        assert_eq!(
            plain(":::mermaid\ngraph TD\n A-->B\n:::"),
            "```mermaid\ngraph TD\n A-->B\n```\n"
        );
        assert!(plain(":::math\ne=mc^2\n:::").starts_with("```latex"));
        assert_eq!(
            plain(
                ":::diagram-sequence\n:::step \"Push\"\n<svg/>\n:::\n:::step \"Pop\"\n<svg/>\n:::\n:::"
            ),
            "1. Push\n2. Pop\n"
        );
    }

    #[test]
    fn line_lists_become_bullets_and_a_matrix_stays_a_table() {
        assert_eq!(
            plain(":::stack\naxum | HTTP API\ntokio | runtime\n:::"),
            "- **axum**: HTTP API\n- **tokio**: runtime\n"
        );
        assert_eq!(
            plain(":::icon-cards\nshield | Safe | Nothing publishes alone.\n:::"),
            "- **Safe**: Nothing publishes alone.\n"
        );
        assert_eq!(
            plain(":::matrix\n| a | b |\n|---|---|\n| 1 | 2 |\n:::"),
            "| a | b |\n|---|---|\n| 1 | 2 |\n"
        );
    }

    #[test]
    fn a_quote_keeps_its_attribution_and_details_opens() {
        assert_eq!(
            plain(":::quote \"Ada, 1843\"\nWeaves patterns.\n:::"),
            "> Weaves patterns.\n>\n> — Ada, 1843\n"
        );
        assert_eq!(
            plain(":::details \"Solution\"\nHidden.\n:::"),
            "**Solution**\n\nHidden.\n"
        );
    }

    #[test]
    fn text_and_code_around_a_block_pass_through_and_nested_blocks_convert() {
        let text = plain(
            "Intro.\n\n```rust\nfn main() {}\n```\n\n:::details \"More\"\n:::callout note \"Inner\"\nx\n:::\n:::\n\nOutro.",
        );
        assert!(text.starts_with("Intro.\n\n```rust\nfn main() {}\n```"));
        assert!(text.contains("**More**\n\n> **Inner** (note)"));
        assert!(!text.contains(":::"));
        assert!(text.trim_end().ends_with("Outro."));
    }

    #[test]
    fn an_unknown_directive_keeps_only_its_body_and_is_reported() {
        assert_eq!(plain(":::mystery\nstill here\n:::"), "still here\n");
        assert_eq!(
            unknown_directives(":::callout note\nx\n:::\n:::mystery\ny\n:::"),
            vec!["mystery".to_owned()]
        );
        assert!(
            unknown_directives(":::tabs\n:::tab \"A\"\n:::\n:::").is_empty(),
            "a child is not unknown"
        );
    }

    #[test]
    fn every_example_in_the_catalogue_converts_to_text_with_no_directive_left() {
        for spec in DIRECTIVES {
            let text = plain(spec.example);
            assert!(
                !text
                    .lines()
                    .any(|line| line.trim_start().starts_with(":::")),
                "{}: {text}",
                spec.name
            );
            if spec.fallback != Fallback::Drop {
                assert!(
                    !text.trim().is_empty(),
                    "{} left nothing for a reader",
                    spec.name
                );
            }
        }
    }
}
