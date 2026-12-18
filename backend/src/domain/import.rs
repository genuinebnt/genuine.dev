//! Starting a draft from something already written (the AuthorTools board's Import):
//! a GitHub gist, a Jupyter or Rust (evcxr) notebook, or a Markdown file, each turned
//! into the site's Markdown with its title, summary, topic and tags pulled out.

use serde_json::Value as JsonValue;

use super::DomainError;

/// What an import produces before it is saved as a draft.
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct ImportedDraft {
    pub title: String,
    pub summary: Option<String>,
    pub topic: Option<String>,
    pub tags: Vec<String>,
    pub body: String,
    /// Images a notebook's outputs carried, each standing in the body as its placeholder
    /// until it is stored and the placeholder replaced with its URL.
    pub figures: Vec<NotebookFigure>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NotebookFigure {
    pub placeholder: String,
    /// The PNG, base64 as the notebook stores it.
    pub png_base64: String,
}

/// What the toast reports: "1 heading, 3 code blocks, 2 paragraphs".
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct ImportCounts {
    pub headings: usize,
    pub code_blocks: usize,
    pub paragraphs: usize,
    pub figures: usize,
}

/// One file of a gist, as the GitHub API returns it.
#[derive(Debug, Clone)]
pub struct GistFile {
    pub name: String,
    pub language: Option<String>,
    pub content: String,
}

/// A gist: Markdown files become prose, every other file a code block named after
/// it. The description, when there is one, is the title.
pub fn from_gist(
    description: Option<&str>,
    files: &[GistFile],
) -> Result<ImportedDraft, DomainError> {
    if files.is_empty() {
        return Err(DomainError::Validation("the gist has no files".to_owned()));
    }
    let mut parts = Vec::new();
    for file in files {
        if is_markdown_name(&file.name) {
            parts.push(file.content.trim().to_owned());
        } else {
            let language = file
                .language
                .as_deref()
                .map(str::to_lowercase)
                .unwrap_or_else(|| language_from_name(&file.name).to_owned());
            parts.push(fence(&language, Some(&file.name), &file.content));
        }
    }
    let mut body = parts.join("\n\n");
    let title = match description.map(str::trim).filter(|d| !d.is_empty()) {
        Some(description) => description.to_owned(),
        None => take_h1(&mut body).unwrap_or_else(|| files[0].name.clone()),
    };
    Ok(ImportedDraft {
        title,
        body,
        ..ImportedDraft::default()
    })
}

/// A notebook (nbformat 4): Markdown cells as they are, code cells as code blocks in
/// the kernel's language, text outputs as `text` blocks and image outputs as figures.
/// The first `# heading` is the title, else the file's name.
pub fn from_notebook(file_name: &str, notebook: &JsonValue) -> Result<ImportedDraft, DomainError> {
    let cells = notebook
        .get("cells")
        .and_then(JsonValue::as_array)
        .ok_or_else(|| DomainError::Validation("not a Jupyter notebook (no cells)".to_owned()))?;
    let language = notebook_language(notebook);
    let mut parts = Vec::new();
    let mut figures = Vec::new();
    for cell in cells {
        let source = joined(cell.get("source"));
        match cell.get("cell_type").and_then(JsonValue::as_str) {
            Some("markdown") if !source.trim().is_empty() => parts.push(source.trim().to_owned()),
            Some("code") => {
                if !source.trim().is_empty() {
                    parts.push(fence(&language, None, &source));
                }
                for output in cell
                    .get("outputs")
                    .and_then(JsonValue::as_array)
                    .into_iter()
                    .flatten()
                {
                    if let Some(part) = output_part(output, &mut figures) {
                        parts.push(part);
                    }
                }
            }
            _ => {}
        }
    }
    let mut body = parts.join("\n\n");
    let title = take_h1(&mut body).unwrap_or_else(|| stem(file_name));
    Ok(ImportedDraft {
        title,
        body,
        figures,
        ..ImportedDraft::default()
    })
}

fn notebook_language(notebook: &JsonValue) -> String {
    let metadata = notebook.get("metadata");
    metadata
        .and_then(|m| m.pointer("/kernelspec/language"))
        .or_else(|| metadata.and_then(|m| m.pointer("/language_info/name")))
        .and_then(JsonValue::as_str)
        .unwrap_or("python")
        .to_lowercase()
}

/// One output of a code cell, as Markdown; images are queued in `figures`.
fn output_part(output: &JsonValue, figures: &mut Vec<NotebookFigure>) -> Option<String> {
    match output.get("output_type").and_then(JsonValue::as_str)? {
        "stream" => non_blank(joined(output.get("text"))).map(|text| fence("text", None, &text)),
        "error" => {
            let name = output
                .get("ename")
                .and_then(JsonValue::as_str)
                .unwrap_or("Error");
            let value = output
                .get("evalue")
                .and_then(JsonValue::as_str)
                .unwrap_or("");
            Some(fence("text", None, &format!("{name}: {value}")))
        }
        "execute_result" | "display_data" => {
            let data = output.get("data")?;
            if let Some(png) = data.get("image/png") {
                let placeholder = format!("notebook-figure-{}", figures.len() + 1);
                figures.push(NotebookFigure {
                    placeholder: placeholder.clone(),
                    png_base64: joined(Some(png)).split_whitespace().collect(),
                });
                return Some(format!("![Output {}]({placeholder})", figures.len()));
            }
            non_blank(joined(data.get("text/plain"))).map(|text| fence("text", None, &text))
        }
        _ => None,
    }
}

/// A Markdown file: frontmatter (`title`, `summary` or `description`, `topic`, `tags`)
/// fills the document panel, GitHub alerts (`> [!NOTE]`) become callouts, and the rest
/// is kept as written.
pub fn from_markdown(file_name: &str, text: &str) -> Result<ImportedDraft, DomainError> {
    let (front, rest) = split_frontmatter(text);
    let fields = parse_frontmatter(front.unwrap_or(""));
    let mut body = alerts_to_callouts(rest.trim());
    let title = match fields.title {
        Some(title) => title,
        None => take_h1(&mut body).unwrap_or_else(|| stem(file_name)),
    };
    if body.trim().is_empty() && title.trim().is_empty() {
        return Err(DomainError::Validation("the file is empty".to_owned()));
    }
    Ok(ImportedDraft {
        title,
        summary: fields.summary,
        topic: fields.topic,
        tags: fields.tags,
        body,
        figures: Vec::new(),
    })
}

#[derive(Default)]
struct Frontmatter {
    title: Option<String>,
    summary: Option<String>,
    topic: Option<String>,
    tags: Vec<String>,
}

/// `---\n…\n---\n` at the very start, and what follows it.
fn split_frontmatter(text: &str) -> (Option<&str>, &str) {
    let text = text.strip_prefix('\u{feff}').unwrap_or(text);
    let Some(after) = text
        .strip_prefix("---\n")
        .or_else(|| text.strip_prefix("---\r\n"))
    else {
        return (None, text);
    };
    let mut offset = 0;
    for line in after.split_inclusive('\n') {
        if line.trim_end() == "---" {
            return (Some(&after[..offset]), &after[offset + line.len()..]);
        }
        offset += line.len();
    }
    (None, text)
}

/// The YAML subset frontmatter uses in practice: `key: value`, quoted or not, and
/// `tags` as `[a, b]`, `a, b` or an indented `- a` list. Unknown keys are ignored.
fn parse_frontmatter(front: &str) -> Frontmatter {
    let mut fields = Frontmatter::default();
    let mut in_tags_list = false;
    for line in front.lines() {
        if in_tags_list {
            if let Some(item) = line.trim().strip_prefix("- ") {
                push_tag(&mut fields.tags, item);
                continue;
            }
            in_tags_list = false;
        }
        let Some((key, value)) = line.split_once(':') else {
            continue;
        };
        let value = unquote(value.trim());
        match key.trim().to_lowercase().as_str() {
            "title" => fields.title = non_blank(value.to_owned()),
            "summary" | "description" => fields.summary = non_blank(value.to_owned()),
            "topic" => fields.topic = non_blank(value.to_lowercase()),
            "tags" if value.is_empty() => in_tags_list = true,
            "tags" => {
                for tag in value
                    .trim_start_matches('[')
                    .trim_end_matches(']')
                    .split(',')
                {
                    push_tag(&mut fields.tags, tag);
                }
            }
            _ => {}
        }
    }
    fields
}

fn push_tag(tags: &mut Vec<String>, raw: &str) {
    let tag = unquote(raw.trim()).to_lowercase();
    if !tag.is_empty() && !tags.contains(&tag) {
        tags.push(tag);
    }
}

fn unquote(value: &str) -> &str {
    value
        .strip_prefix('"')
        .and_then(|v| v.strip_suffix('"'))
        .or_else(|| value.strip_prefix('\'').and_then(|v| v.strip_suffix('\'')))
        .unwrap_or(value)
}

/// `> [!WARNING]` blocks to `:::callout warn` … `:::`, outside code fences.
fn alerts_to_callouts(body: &str) -> String {
    let mut out = Vec::new();
    let mut lines = body.lines().peekable();
    let mut in_fence = false;
    while let Some(line) = lines.next() {
        if line.trim_start().starts_with("```") {
            in_fence = !in_fence;
        }
        let tone = (!in_fence).then(|| alert_tone(line)).flatten();
        let Some(tone) = tone else {
            out.push(line.to_owned());
            continue;
        };
        out.push(format!(":::callout {tone}"));
        while let Some(next) = lines.peek() {
            let Some(inner) = next.trim_start().strip_prefix('>') else {
                break;
            };
            out.push(inner.strip_prefix(' ').unwrap_or(inner).to_owned());
            lines.next();
        }
        out.push(":::".to_owned());
    }
    out.join("\n")
}

fn alert_tone(line: &str) -> Option<&'static str> {
    let marker = line.trim().strip_prefix('>')?.trim();
    match marker.to_uppercase().as_str() {
        "[!NOTE]" => Some("note"),
        "[!TIP]" => Some("tip"),
        "[!IMPORTANT]" => Some("info"),
        "[!WARNING]" => Some("warn"),
        "[!CAUTION]" => Some("danger"),
        _ => None,
    }
}

/// Removes the first `# heading` (outside code) and returns its text.
fn take_h1(body: &mut String) -> Option<String> {
    let mut in_fence = false;
    let mut offset = 0;
    for line in body.split_inclusive('\n') {
        if line.trim_start().starts_with("```") {
            in_fence = !in_fence;
        }
        if !in_fence && let Some(title) = line.trim_end().strip_prefix("# ") {
            let title = title.trim().to_owned();
            body.replace_range(offset..offset + line.len(), "");
            *body = body.trim().to_owned();
            return Some(title);
        }
        offset += line.len();
    }
    None
}

/// A fenced block; the fence grows past any backtick run inside the code.
fn fence(language: &str, file_name: Option<&str>, code: &str) -> String {
    let longest_run = code.split(|c| c != '`').map(str::len).max().unwrap_or(0);
    let ticks = "`".repeat(longest_run.max(2) + 1);
    let name = file_name
        .map(|n| format!(" filename=\"{}\"", n.replace('"', "'")))
        .unwrap_or_default();
    format!(
        "{ticks}{language}{name}\n{}\n{ticks}",
        code.trim_end_matches('\n')
    )
}

/// A notebook stores text as one string or a list of lines.
fn joined(value: Option<&JsonValue>) -> String {
    match value {
        Some(JsonValue::String(text)) => text.clone(),
        Some(JsonValue::Array(lines)) => lines.iter().filter_map(JsonValue::as_str).collect(),
        _ => String::new(),
    }
}

fn non_blank(text: String) -> Option<String> {
    (!text.trim().is_empty()).then(|| text.trim().to_owned())
}

fn is_markdown_name(name: &str) -> bool {
    let lower = name.to_lowercase();
    lower.ends_with(".md") || lower.ends_with(".markdown")
}

fn stem(file_name: &str) -> String {
    let base = file_name.rsplit(['/', '\\']).next().unwrap_or(file_name);
    base.rsplit_once('.')
        .map_or(base, |(stem, _)| stem)
        .to_owned()
}

fn language_from_name(name: &str) -> &'static str {
    match name
        .rsplit_once('.')
        .map(|(_, ext)| ext.to_lowercase())
        .as_deref()
    {
        Some("rs") => "rust",
        Some("py") => "python",
        Some("ts" | "tsx") => "typescript",
        Some("js" | "jsx" | "mjs") => "javascript",
        Some("go") => "go",
        Some("sql") => "sql",
        Some("toml") => "toml",
        Some("sh" | "bash") => "bash",
        Some("json") => "json",
        Some("yml" | "yaml") => "yaml",
        Some("c" | "h") => "c",
        Some("cpp" | "cc" | "hpp") => "cpp",
        _ => "text",
    }
}

/// The id in a gist's address: `https://gist.github.com/<user>/<id>`, the same
/// without the user, or the bare id. Gist ids are hex; anything else is refused before
/// it reaches the GitHub API.
pub fn gist_id(input: &str) -> Result<String, DomainError> {
    let trimmed = input.trim().trim_end_matches('/');
    let path = trimmed
        .strip_prefix("https://")
        .or_else(|| trimmed.strip_prefix("http://"))
        .unwrap_or(trimmed);
    let path = path.strip_prefix("gist.github.com/").unwrap_or(path);
    let last = path.split(['#', '?']).next().unwrap_or_default();
    let id = last.rsplit('/').next().unwrap_or_default();
    let is_hex = !id.is_empty() && id.len() <= 64 && id.bytes().all(|b| b.is_ascii_hexdigit());
    if !is_hex || path.contains("..") {
        return Err(DomainError::Validation(
            "that is not a gist address; one looks like gist.github.com/you/1f2e3d".to_owned(),
        ));
    }
    Ok(id.to_lowercase())
}

/// A public GitHub repository named by the address a writer pastes into the code-project import.
#[derive(Debug, PartialEq, Eq, Clone)]
pub struct RepoAddress {
    pub owner: String,
    pub repo: String,
    /// The branch, tag or commit of a `/tree/<ref>/…` address; `None` means the default branch.
    pub reference: Option<String>,
    /// The folder inside the repository, without slashes at either end; empty for the whole repository.
    pub folder: String,
}

fn is_name(part: &str, extra: &[u8], max: usize) -> bool {
    !part.is_empty()
        && part.len() <= max
        && part
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || extra.contains(&b))
        && !part.starts_with('.')
}

/// `github.com/owner/repo`, optionally `/tree/<branch>/<folder>`, with or without the scheme or a `.git` suffix.
/// Every part is checked against GitHub's own name rules before it reaches a URL, so the address can only ever
/// name a repository on github.com. A branch name holding a slash is not understood: paste the repository address
/// and pick the folder instead.
pub fn repo_address(input: &str) -> Result<RepoAddress, DomainError> {
    let refused = || {
        DomainError::Validation(
            "that is not a GitHub repository address; one looks like github.com/owner/repo"
                .to_owned(),
        )
    };
    let trimmed = input.trim();
    let path = trimmed
        .strip_prefix("https://")
        .or_else(|| trimmed.strip_prefix("http://"))
        .unwrap_or(trimmed);
    let path = path.strip_prefix("www.").unwrap_or(path);
    let path = path.strip_prefix("github.com/").ok_or_else(refused)?;
    let path = path.split(['#', '?']).next().unwrap_or_default();
    let mut parts = path.split('/').filter(|part| !part.is_empty());
    let owner = parts.next().ok_or_else(refused)?;
    let repo = parts.next().ok_or_else(refused)?;
    let repo = repo.strip_suffix(".git").unwrap_or(repo);
    if !is_name(owner, b"-", 39) || !is_name(repo, b"-_.", 100) {
        return Err(refused());
    }
    let (reference, folder) = match parts.next() {
        None => (None, String::new()),
        Some("tree") => {
            let reference = parts.next().ok_or_else(refused)?;
            if !is_name(reference, b"-_.", 200) {
                return Err(refused());
            }
            let folder: Vec<&str> = parts.collect();
            if folder.iter().any(|part| *part == ".." || *part == ".") {
                return Err(refused());
            }
            (Some(reference.to_owned()), folder.join("/"))
        }
        Some(_) => return Err(refused()),
    };
    Ok(RepoAddress {
        owner: owner.to_owned(),
        repo: repo.to_owned(),
        reference,
        folder,
    })
}

/// Counts the blocks of a Markdown body for the import toast.
pub fn count_blocks(body: &str) -> ImportCounts {
    let mut counts = ImportCounts::default();
    let mut fence: Option<String> = None;
    let mut previous_blank = true;
    for line in body.lines() {
        let trimmed = line.trim_start();
        if let Some(open) = &fence {
            if trimmed.starts_with(open.as_str())
                && trimmed.trim_start_matches('`').trim().is_empty()
            {
                fence = None;
            }
            previous_blank = false;
            continue;
        }
        if trimmed.starts_with("```") {
            let ticks: String = trimmed.chars().take_while(|c| *c == '`').collect();
            fence = Some(ticks);
            counts.code_blocks += 1;
        } else if trimmed.starts_with('#') {
            counts.headings += 1;
        } else if trimmed.starts_with("![") {
            counts.figures += 1;
        } else if !trimmed.is_empty() && previous_blank && !is_structural(trimmed) {
            counts.paragraphs += 1;
        }
        previous_blank = trimmed.is_empty();
    }
    counts
}

fn is_structural(line: &str) -> bool {
    line.starts_with(":::")
        || line.starts_with('>')
        || line.starts_with("- ")
        || line.starts_with("* ")
        || line.starts_with('|')
        || line.chars().next().is_some_and(|c| c.is_ascii_digit()) && line.contains(". ")
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn reads_the_gist_id_from_its_address_or_alone() {
        for input in [
            "https://gist.github.com/genuinebnt/9f3A1c",
            "gist.github.com/genuinebnt/9f3a1c/",
            "https://gist.github.com/9f3a1c#file-queue-rs",
            "9f3a1c",
        ] {
            assert_eq!(gist_id(input).unwrap(), "9f3a1c", "{input}");
        }
    }

    #[test]
    fn reads_a_repository_address_with_or_without_a_branch_and_folder() {
        let whole = repo_address("https://github.com/rust-lang/rustlings.git").unwrap();
        assert_eq!(
            (whole.owner.as_str(), whole.repo.as_str()),
            ("rust-lang", "rustlings")
        );
        assert_eq!(whole.reference, None);
        assert_eq!(whole.folder, "");

        let folder =
            repo_address("github.com/genuinebnt/genuine.dev/tree/main/backend/crates/runner/?x=1")
                .unwrap();
        assert_eq!(folder.reference.as_deref(), Some("main"));
        assert_eq!(folder.folder, "backend/crates/runner");
    }

    #[test]
    fn refuses_an_address_that_cannot_name_a_public_repository() {
        for input in [
            "",
            "github.com/owner",
            "gitlab.com/owner/repo",
            "https://evil.test/github.com/owner/repo",
            "github.com/owner/repo/blob/main/a.rs",
            "github.com/owner/repo/tree",
            "github.com/owner/repo/tree/main/../secrets",
            "github.com/-/..",
            "github.com/own er/repo",
            "github.com/owner/.hidden",
        ] {
            assert!(repo_address(input).is_err(), "{input}");
        }
    }

    #[test]
    fn refuses_an_address_that_is_not_a_gist() {
        for input in [
            "",
            "https://gist.github.com/genuinebnt",
            "../../users",
            "9f3a1c/../x",
        ] {
            assert!(gist_id(input).is_err(), "{input}");
        }
    }

    #[test]
    fn a_gist_titles_itself_from_its_description_and_names_each_code_block() {
        let draft = from_gist(
            Some("Michael–Scott queue"),
            &[
                GistFile {
                    name: "README.md".into(),
                    language: Some("Markdown".into()),
                    content: "Why it works.\n".into(),
                },
                GistFile {
                    name: "ms-queue.rs".into(),
                    language: Some("Rust".into()),
                    content: "fn main() {}\n".into(),
                },
            ],
        )
        .unwrap();
        assert_eq!(draft.title, "Michael–Scott queue");
        assert_eq!(
            draft.body,
            "Why it works.\n\n```rust filename=\"ms-queue.rs\"\nfn main() {}\n```"
        );
    }

    #[test]
    fn a_code_block_fence_outgrows_backticks_inside_the_code() {
        assert_eq!(fence("md", None, "```x```"), "````md\n```x```\n````");
    }

    #[test]
    fn a_notebook_keeps_cells_in_order_and_turns_outputs_into_text_and_figures() {
        let notebook = json!({
            "metadata": { "kernelspec": { "language": "rust" } },
            "cells": [
                { "cell_type": "markdown", "source": ["# Atomics\n", "Ordering matters."] },
                { "cell_type": "code", "source": "println!(\"hi\");", "outputs": [
                    { "output_type": "stream", "text": ["hi\n"] },
                    { "output_type": "display_data", "data": { "image/png": "iVBO\nRw0=" } }
                ] }
            ]
        });
        let draft = from_notebook("atomics.ipynb", &notebook).unwrap();
        assert_eq!(draft.title, "Atomics");
        assert_eq!(
            draft.body,
            "Ordering matters.\n\n```rust\nprintln!(\"hi\");\n```\n\n```text\nhi\n```\n\n![Output 1](notebook-figure-1)"
        );
        assert_eq!(draft.figures[0].png_base64, "iVBORw0=");
    }

    #[test]
    fn a_json_file_that_is_not_a_notebook_is_refused() {
        assert!(from_notebook("x.ipynb", &json!({ "name": "x" })).is_err());
    }

    #[test]
    fn markdown_frontmatter_fills_the_document_and_alerts_become_callouts() {
        let text = "---\ntitle: \"Raft, simply\"\ndescription: Leaders and terms.\ntopic: Dist\ntags:\n  - raft\n  - Consensus\n---\nIntro.\n\n> [!WARNING]\n> Clocks lie.\n\n```md\n> [!NOTE]\n```\n";
        let draft = from_markdown("raft.md", text).unwrap();
        assert_eq!(draft.title, "Raft, simply");
        assert_eq!(draft.summary.as_deref(), Some("Leaders and terms."));
        assert_eq!(draft.topic.as_deref(), Some("dist"));
        assert_eq!(draft.tags, ["raft", "consensus"]);
        assert_eq!(
            draft.body,
            "Intro.\n\n:::callout warn\nClocks lie.\n:::\n\n```md\n> [!NOTE]\n```"
        );
    }

    #[test]
    fn markdown_without_frontmatter_takes_its_title_from_the_first_heading_or_the_file() {
        let draft = from_markdown("notes.md", "# Paxos\n\nBody.").unwrap();
        assert_eq!(
            (draft.title.as_str(), draft.body.as_str()),
            ("Paxos", "Body.")
        );
        assert_eq!(from_markdown("notes.md", "Body.").unwrap().title, "notes");
        let inline_tags = from_markdown("a.md", "---\ntags: [a, \"b\"]\n---\nx").unwrap();
        assert_eq!(inline_tags.tags, ["a", "b"]);
    }

    #[test]
    fn counts_headings_code_paragraphs_and_figures_but_not_what_is_inside_code() {
        let body = "## Setup\n\nFirst para\nstill first.\n\nSecond.\n\n```rust\n# not a heading\n\nnot a paragraph\n```\n\n![Output 1](x)\n\n- a list";
        assert_eq!(
            count_blocks(body),
            ImportCounts {
                headings: 1,
                code_blocks: 1,
                paragraphs: 2,
                figures: 1
            }
        );
    }
}
