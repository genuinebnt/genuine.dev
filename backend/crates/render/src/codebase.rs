//! `:::codebase "title"`: a whole small program in a post, as files, tabs and an optional walkthrough.
//!
//! A project is a directive around ordinary code fences. Each fence's `filename=` is its path and
//! `run="true"` marks the entry; positional `:::step <file> <lines>` children carry the narration.
//! The server renders the default view (first file open, step 1 lit) with every file in the HTML;
//! `lib/codeProject/` in the frontend wires the controls. With no script the files stack as
//! ordinary code and the steps read as a list. Design: `docs/redesign/CODEBASE.md`.

use std::collections::{BTreeMap, HashSet};

use comrak::{Options, markdown_to_html};

use crate::directive::{Args, Block};
use crate::escape::{encode_attr_value, escape_html};
use crate::html::{
    MarkdownRenderer, STEP_BACK, STEP_NEXT, STEP_RESTART, parse_code_fence, slug_id,
};
use crate::line_marks::LineMarks;
use crate::types::Diagnostic;

/// At most this many files in one project; the rest are dropped and reported.
pub(crate) const MAX_FILES: usize = 24;
/// At most this much source in one project; a file that would pass it is dropped and reported.
pub(crate) const MAX_BYTES: usize = 64 * 1024;
const MAX_PATH_LEN: usize = 120;

/// Language token and display name by file extension, for a fence that names no language.
const LANGUAGES: [(&str, &str, &str); 17] = [
    ("rs", "rust", "Rust"),
    ("toml", "toml", "TOML"),
    ("py", "python", "Python"),
    ("js", "javascript", "JavaScript"),
    ("mjs", "javascript", "JavaScript"),
    ("ts", "typescript", "TypeScript"),
    ("tsx", "tsx", "TSX"),
    ("go", "go", "Go"),
    ("sh", "bash", "Shell"),
    ("json", "json", "JSON"),
    ("md", "markdown", "Markdown"),
    ("yaml", "yaml", "YAML"),
    ("yml", "yaml", "YAML"),
    ("c", "c", "C"),
    ("cpp", "cpp", "C++"),
    ("java", "java", "Java"),
    ("sql", "sql", "SQL"),
];

/// Where the project lives on GitHub, from the optional `repo=owner/name` and `path=folder` words after the title.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub(crate) struct RepoLink {
    pub repo: Option<String>,
    pub path: Option<String>,
}

/// A `:::codebase` argument line read once for both the renderer and the editor codec.
#[derive(Debug, Default)]
pub(crate) struct BlockArgs {
    /// The quoted title, when the line starts with one.
    pub quoted_title: Option<String>,
    /// Bare words that are neither a title nor an attribute (the legacy unquoted title).
    pub loose_words: Vec<String>,
    pub link: RepoLink,
    /// Attribute values that were refused, worded for a person.
    pub refused: Vec<String>,
}

/// `owner/name` as GitHub allows it, so the link built from it cannot point anywhere else.
pub(crate) fn repo_problem(repo: &str) -> Option<&'static str> {
    let valid = |part: &str| {
        !part.is_empty()
            && part.len() <= 100
            && part != "."
            && part != ".."
            && part
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-'))
    };
    match repo.split_once('/') {
        Some((owner, name)) if valid(owner) && valid(name) && !name.contains('/') => None,
        _ => Some("must look like owner/name"),
    }
}

/// A folder inside the repository, relative, with the characters a file path may have here.
pub(crate) fn repo_path_problem(path: &str) -> Option<&'static str> {
    if path.is_empty()
        || path.len() > MAX_PATH_LEN
        || path.starts_with('/')
        || !path
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-' | '/'))
    {
        return Some("must be a relative folder such as src/demo");
    }
    path.split('/')
        .any(|part| part.is_empty() || part == "." || part == "..")
        .then_some("has an empty, `.` or `..` part")
}

pub(crate) fn read_block_args(args: &Args) -> BlockArgs {
    let mut out = BlockArgs::default();
    for index in 0..args.len() {
        let text = args.get(index).unwrap_or_default();
        if index == 0 && args.quoted(0).is_some() {
            out.quoted_title = Some(text.to_owned());
        } else if let Some(repo) = args.word(index).and_then(|w| w.strip_prefix("repo=")) {
            match repo_problem(repo) {
                None => out.link.repo = Some(repo.to_owned()),
                Some(why) => out.refused.push(format!("`repo={repo}` {why}")),
            }
        } else if let Some(path) = args.word(index).and_then(|w| w.strip_prefix("path=")) {
            match repo_path_problem(path) {
                None => out.link.path = Some(path.to_owned()),
                Some(why) => out.refused.push(format!("`path={path}` {why}")),
            }
        } else {
            out.loose_words.push(text.to_owned());
        }
    }
    out
}

/// How many colours a step can take; the reader cycles through them when a step names none.
pub(crate) const STEP_COLORS: u8 = 10;

/// What follows `:::step`: the file and the lines, and an optional `color=1`..`color=10`.
#[derive(Default)]
pub(crate) struct StepArgs {
    pub(crate) positional: Vec<String>,
    pub(crate) color: Option<u8>,
    pub(crate) refused: Vec<String>,
}

pub(crate) fn read_step_args(args: &Args) -> StepArgs {
    let mut out = StepArgs::default();
    for index in 0..args.len() {
        let text = args.get(index).unwrap_or_default();
        match args.word(index).and_then(|w| w.strip_prefix("color=")) {
            Some(value) => match value.parse::<u8>() {
                Ok(n) if (1..=STEP_COLORS).contains(&n) => out.color = Some(n),
                _ => out.refused.push(format!(
                    "`color={value}` is not a colour from 1 to {STEP_COLORS}"
                )),
            },
            None => out.positional.push(text.to_owned()),
        }
    }
    out
}

struct ProjectFile<'a> {
    /// The line of the file's fence in the page, which is how the entry is told apart from the rest.
    line: usize,
    path: String,
    /// The fence's language token, or the one the extension implies.
    language: String,
    marks: LineMarks,
    code: &'a str,
    line_count: usize,
    entry: bool,
}

struct ProjectStep {
    file: usize,
    ranges: Vec<(usize, usize)>,
    narration_html: String,
    /// Chosen in the editor; `None` takes the next colour of the cycle.
    color: Option<u8>,
}

impl MarkdownRenderer {
    /// Render a `:::codebase` block. Returns nothing when no file survives validation, after
    /// reporting why, so a broken project never leaves a half-drawn frame on the page.
    pub(crate) fn render_codebase(
        &self,
        block: &Block,
        code: &[crate::html::DocumentFence<'_>],
        diagnostics: &mut Vec<Diagnostic>,
    ) -> String {
        let args = Args::parse(&block.arg, block.line, diagnostics);
        let block_args = read_block_args(&args);
        for refused in &block_args.refused {
            diagnostics.push(Diagnostic {
                line: block.line,
                message: format!("{refused}; the GitHub link is left out"),
            });
        }
        let title = block_args.quoted_title.clone().unwrap_or_else(|| {
            let rest = block_args.loose_words.join(" ");
            if rest.is_empty() {
                "Code project".to_owned()
            } else {
                rest
            }
        });

        let uid = format!("cp{}", block.line);
        let id = match slug_id(&title) {
            id if id.is_empty() => uid.clone(),
            id => id,
        };

        let files = collect_files(block, diagnostics);
        if files.is_empty() {
            diagnostics.push(Diagnostic {
                line: block.line,
                message: "`:::codebase` has no usable file — each file is a code fence with a `filename=`".to_owned(),
            });
            return String::new();
        }
        report_entries(&files, block, diagnostics);

        block.diagnose_unexpected_children(&["step"], diagnostics);
        let steps = collect_steps(block, &files, &id, diagnostics);
        if files.len() == 1 && steps.is_empty() {
            diagnostics.push(Diagnostic {
                line: block.line,
                message:
                    "`:::codebase` with one file and no steps — a plain code fence reads better"
                        .to_owned(),
            });
        }

        let entry = files.iter().position(|f| f.entry);
        let first_step = steps.first();
        let current = first_step.map(|s| s.file).or(entry).unwrap_or(0);

        // Step 1 is lit in the markup the server sends, so nothing shifts when scripts arrive.
        let mut files = files;
        if let Some(step) = first_step {
            files[step.file].marks.focused =
                step.ranges.iter().map(|&(from, to)| from..=to).collect();
        }

        let mut open: Vec<usize> = vec![current];
        if let Some(entry) = entry.filter(|e| *e != current) {
            open.push(entry);
        }

        let title_html = escape_html(&title);
        let steps_per_file: Vec<usize> = (0..files.len())
            .map(|i| steps.iter().filter(|s| s.file == i).count())
            .collect();
        let tree = render_tree(&files, &steps_per_file, current);
        let tabs = render_tabs(&files, &uid, &open, current);
        let panels = render_panels(self, &files, &title, &uid, current, first_step.is_some());
        let narration = render_narration(&files, &steps);
        let pane_bar = pane_bar(files.len() > 1, !steps.is_empty());
        let filter = if files.len() >= FILTER_FROM_FILES {
            FILTER_FIELD
        } else {
            ""
        };

        let language_label = language_label(&files);
        let solo = if files.len() == 1 { " solo" } else { "" };
        let aria = format!(
            "Code project {title_html}, {} file{}{}",
            files.len(),
            if files.len() == 1 { "" } else { "s" },
            match steps.len() {
                0 => String::new(),
                n => format!(", {n} step{}", if n == 1 { "" } else { "s" }),
            }
        );
        let current_name = language_name(&files[current]);
        let current_name = escape_html(&current_name);
        let current_lines = lines_label(files[current].line_count);
        // The project runs as a whole, so its one Run button names the project's place among the runnable blocks.
        let run_button = project_run(block)
            .and_then(|run| {
                code.iter()
                    .find(|f| f.fenced.line == run.entry_line)
                    .and_then(|f| f.run_index)
            })
            .map_or_else(String::new, |index| {
                format!(r#"<button type="button" class="k-btn go xs cp-run" data-run="{index}">▶ Run</button>"#)
            });
        let (github, repo_attrs) = github_parts(&block_args.link, &files[current].path);
        let entry_label = entry.map_or_else(String::new, |i| {
            format!(
                r#"<span class="sp"></span><span>entry <b>{}</b></span>"#,
                escape_html(&files[i].path)
            )
        });

        format!(
            concat!(
                r#"<figure class="cp{solo}" id="{id}" data-cp="idle" data-title="{title_attr}"{repo_attrs} aria-label="{aria}">"#,
                r#"<div class="cp-h"><b>{title_html}</b><span class="lab">code project · {count} file{plural}{language_label}</span><span class="sp"></span>"#,
                r#"{run_button}<span class="cp-grp" role="group" aria-label="Look">{find}{view}{split}</span><span class="cp-grp" role="group" aria-label="Take">{copy_all}{zip}{github}</span><span class="cp-grp" role="group" aria-label="Size">{expand}</span><button class="cp-leave" type="button" aria-label="Collapse project"><kbd>Esc</kbd> collapse</button></div>"#,
                r#"{pane_bar}<div class="cp-body" style="--cp-lines: {longest}"><nav class="cp-tree tree" aria-label="Files">{filter}<div class="dir">{title_html}</div><div role="tree" aria-label="Files">{tree}</div></nav>"#,
                r#"<div class="cp-grip" role="separator" aria-orientation="vertical" aria-label="Resize file list" tabindex="0"></div>"#,
                r#"<div class="cp-main"><div class="cp-tabs">{files_button}<div class="cp-tl" role="tablist" aria-label="Open files">{tabs}</div></div>{panels}"#,
                r#"<div class="cp-empty" hidden><b>No file open</b><span>Pick one from the file list, or start at the main file.</span><button type="button" class="k-btn xs" data-open="{current_path}">Open {current_leaf}</button></div></div></div>"#,
                r#"{narration}"#,
                r#"<div class="statusb"><span data-cp-file><b data-cp-lang>{current_name}</b></span><span class="wide" data-cp-file data-cp-lines>{current_lines}</span><span class="wide" data-cp-file>UTF-8</span>{entry_label}</div>"#,
                r#"<div class="cp-sheet"><div class="scrim"></div><div class="sheet" role="dialog" aria-label="Files"><div class="grab"></div>"#,
                r#"<nav class="tree" role="tree" aria-label="Files"><div class="dir">{title_html}</div>{tree}</nav></div></div>"#,
                r#"<span class="cp-live" role="status" aria-live="polite"></span></figure>"#,
            ),
            solo = solo,
            id = id,
            title_attr = encode_attr_value(&title),
            aria = aria,
            title_html = title_html,
            count = files.len(),
            plural = if files.len() == 1 { "" } else { "s" },
            language_label = language_label,
            run_button = run_button,
            find = FIND_BUTTON,
            view = VIEW_BUTTON,
            split = SPLIT_BUTTON,
            expand = EXPAND_BUTTON,
            copy_all = COPY_ALL_BUTTON,
            zip = ZIP_BUTTON,
            github = github,
            repo_attrs = repo_attrs,
            tree = tree,
            filter = filter,
            files_button = FILES_BUTTON,
            tabs = tabs,
            panels = panels,
            narration = narration,
            pane_bar = pane_bar,
            longest = files.iter().map(|f| f.line_count).max().unwrap_or(0),
            current_name = current_name,
            current_path = escape_html(&files[current].path),
            current_leaf = escape_html(base_name(&files[current].path)),
            current_lines = current_lines,
            entry_label = entry_label,
        )
    }
}

/// A project with this many files gets a filter field above the explorer; fewer fit on screen without one.
const FILTER_FROM_FILES: usize = 6;
const FILTER_FIELD: &str = r#"<label class="cp-flt"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><circle cx="7" cy="7" r="4.25"/><path d="m10.25 10.25 3.25 3.25"/></svg><input type="search" data-cp-filter placeholder="Filter files" aria-label="Filter files" autocomplete="off" spellcheck="false"><kbd aria-hidden="true">/</kbd></label>"#;

/// The file's address on GitHub, or the project's folder when `file` is `None`. `HEAD` follows the repository's default branch.
pub(crate) fn github_url(link: &RepoLink, file: &str) -> Option<String> {
    let repo = link.repo.as_deref()?;
    let folder = link
        .path
        .as_deref()
        .map(|p| format!("{p}/"))
        .unwrap_or_default();
    Some(format!(
        "https://github.com/{repo}/blob/HEAD/{folder}{file}"
    ))
}

/// The "Open in GitHub" link and the figure's data attributes, both empty when the block names no repository.
fn github_parts(link: &RepoLink, file: &str) -> (String, String) {
    let Some(url) = github_url(link, file) else {
        return (String::new(), String::new());
    };
    let repo = escape_html(link.repo.as_deref().unwrap_or_default());
    let path = link
        .path
        .as_deref()
        .map(|p| format!(r#" data-repo-path="{}""#, escape_html(p)))
        .unwrap_or_default();
    (
        format!(
            r#"<a class="cp-x cp-gh" href="{}" target="_blank" rel="noopener noreferrer" data-tip="Open in GitHub" aria-label="Open in GitHub, new tab"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.5 2.5h4v4M13.5 2.5 8 8M7 3.5H4a1.5 1.5 0 0 0-1.5 1.5v7A1.5 1.5 0 0 0 4 13.5h7a1.5 1.5 0 0 0 1.5-1.5V9"/></svg></a>"#,
            escape_html(&url)
        ),
        format!(r#" data-repo="{repo}"{path}"#),
    )
}

const COPY_ALL_BUTTON: &str = r#"<button class="cp-x cp-copyall" type="button" data-tip="Copy all files" aria-label="Copy all files"><svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 5.5v-2a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2"/></svg></button>"#;
const ZIP_BUTTON: &str = r#"<button class="cp-x cp-zip" type="button" data-tip="Download .zip" aria-label="Download project as a zip"><svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2v8M5 7.25 8 10.25l3-3M2.5 11v2.5h11V11"/></svg></button>"#;
const FIND_BUTTON: &str = r#"<button class="cp-x cp-find" type="button" data-tip="Find in project (⌘⇧F)" aria-label="Find in project" aria-keyshortcuts="Control+Shift+F Meta+Shift+F"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><circle cx="7" cy="7" r="4.25"/><path d="m10.25 10.25 3.25 3.25"/></svg></button>"#;
const VIEW_BUTTON: &str = r#"<button class="cp-x cp-view" type="button" data-tip="View options" aria-label="View options" aria-haspopup="dialog" aria-expanded="false"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M2.5 4.5h11M2.5 8h7.5M2.5 11.5h9"/></svg></button>"#;
const SPLIT_BUTTON: &str = r#"<button class="cp-x cp-split" type="button" data-tip="Side by side" aria-label="Show two files side by side" aria-pressed="false"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3" width="12" height="10" rx="1.5"/><path d="M8 3v10"/></svg></button>"#;
const EXPAND_BUTTON: &str = r#"<button class="cp-x cp-expand" type="button" data-tip="Expand (⌘⇧E)" aria-label="Expand project" aria-haspopup="dialog" aria-pressed="false" aria-keyshortcuts="Control+Shift+E Meta+Shift+E"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.5 2.5h4v4M13.5 2.5 9 7M6.5 13.5h-4v-4M2.5 13.5 7 9"/></svg></button>"#;
const FILES_BUTTON: &str = r#"<button class="cp-fb" type="button" aria-label="Show files"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="M1.75 4.25a1 1 0 0 1 1-1h3.2l1.4 1.5h6.9a1 1 0 0 1 1 1v6.5a1 1 0 0 1-1 1H2.75a1 1 0 0 1-1-1z"/></svg></button>"#;
const CLOSE_ICON: &str = r#"<svg viewBox="0 0 10 10" width="9" height="9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="m2 2 6 6M8 2 2 8"/></svg>"#;

/// The info string of a code fence that shows lines of the file at `path`: its language, with the path as the filename.
/// `None` when `path` could not be a path in a project.
pub fn file_fence_info(path: &str) -> Option<String> {
    path_problem(path).is_none().then(|| {
        let token = language_for_path(path).map_or("text", |(token, _)| token);
        format!("{token} filename=\"{path}\"")
    })
}

/// Why a project path is refused, or `None` when it is fine.
pub(crate) fn path_problem(path: &str) -> Option<&'static str> {
    if path.is_empty() {
        return Some("is empty");
    }
    if path.len() > MAX_PATH_LEN {
        return Some("is longer than 120 characters");
    }
    if path.starts_with('/') {
        return Some("must be relative, without a leading `/`");
    }
    if !path
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-' | '/'))
    {
        return Some("may use only letters, digits and `. _ - /`");
    }
    if path
        .split('/')
        .any(|segment| segment.is_empty() || segment == "." || segment == "..")
    {
        return Some("has an empty, `.` or `..` part");
    }
    None
}

fn collect_files<'a>(block: &'a Block, diagnostics: &mut Vec<Diagnostic>) -> Vec<ProjectFile<'a>> {
    let mut files: Vec<ProjectFile<'a>> = Vec::new();
    let mut bytes = 0;
    let mut seen = HashSet::new();
    for fence in &block.code {
        let attrs = parse_code_fence(&fence.info);
        let Some(path) = attrs.filename.clone() else {
            diagnostics.push(Diagnostic {
                line: fence.line,
                message: "a code fence in `:::codebase` needs `filename=\"path\"` and was dropped"
                    .to_owned(),
            });
            continue;
        };
        if let Some(problem) = path_problem(&path) {
            diagnostics.push(Diagnostic {
                line: fence.line,
                message: format!("file path `{path}` {problem} — the file was dropped"),
            });
            continue;
        }
        if !seen.insert(path.clone()) {
            diagnostics.push(Diagnostic {
                line: fence.line,
                message: format!("`{path}` appears twice in the project — the second was dropped"),
            });
            continue;
        }
        if files.len() == MAX_FILES {
            diagnostics.push(Diagnostic {
                line: fence.line,
                message: format!("a project holds at most {MAX_FILES} files — `{path}` and any after it were dropped"),
            });
            break;
        }
        if bytes + fence.body.len() > MAX_BYTES {
            diagnostics.push(Diagnostic {
                line: fence.line,
                message: format!(
                    "a project holds at most {} KB of source — `{path}` was dropped",
                    MAX_BYTES / 1024
                ),
            });
            continue;
        }
        bytes += fence.body.len();

        let language = if attrs.language.is_empty() {
            language_for_path(&path).map_or_else(String::new, |(token, _)| token.to_owned())
        } else {
            attrs.language.clone()
        };
        let code = fence.body.trim_end_matches('\n');
        files.push(ProjectFile {
            line: fence.line,
            line_count: code.lines().count().max(1),
            path,
            language,
            marks: attrs.marks,
            code,
            entry: attrs.runnable,
        });
    }
    files
}

/// A project that can be run: its files and the one entry, as the sandbox needs them. `None` unless exactly
/// one file survives validation marked `run="true"`; the renderer's Run button and the API both go
/// through here, so they always agree on which projects are runnable.
pub(crate) struct ProjectRun {
    /// The line of the entry's fence, which carries the project's place among the runnable blocks.
    pub entry_line: usize,
    pub entry: String,
    /// The entry's language token (`rust`, `py`), from its fence or its file extension.
    pub language: String,
    pub files: Vec<(String, String)>,
}

pub(crate) fn project_run(block: &Block) -> Option<ProjectRun> {
    let files = collect_files(block, &mut Vec::new());
    let mut entries = files.iter().filter(|f| f.entry);
    let entry = entries.next()?;
    if entries.next().is_some() {
        return None;
    }
    Some(started_from(entry, &files))
}

/// Like [`project_run`], for trying a project the page does not run: with no single entry marked it starts from the file
/// named `main` or `index`, else from the first. `None` only when the project has no file left.
pub(crate) fn project_to_try(block: &Block) -> Option<ProjectRun> {
    project_run(block).or_else(|| {
        let files = collect_files(block, &mut Vec::new());
        let stem = |path: &str| {
            let name = path.rsplit('/').next().unwrap_or(path);
            name.split('.').next().unwrap_or(name).to_owned()
        };
        let entry = files
            .iter()
            .find(|f| matches!(stem(&f.path).as_str(), "main" | "index"))
            .or_else(|| files.first())?;
        Some(started_from(entry, &files))
    })
}

fn started_from(entry: &ProjectFile<'_>, files: &[ProjectFile<'_>]) -> ProjectRun {
    ProjectRun {
        entry_line: entry.line,
        entry: entry.path.clone(),
        language: entry.language.clone(),
        files: files
            .iter()
            .map(|f| (f.path.clone(), f.code.to_owned()))
            .collect(),
    }
}

fn report_entries(files: &[ProjectFile<'_>], block: &Block, diagnostics: &mut Vec<Diagnostic>) {
    let entries: Vec<&ProjectFile<'_>> = files.iter().filter(|f| f.entry).collect();
    if entries.len() > 1 {
        let names = entries
            .iter()
            .map(|f| f.path.as_str())
            .collect::<Vec<_>>()
            .join("`, `");
        diagnostics.push(Diagnostic {
            line: block.line,
            message: format!(
                "more than one file has `run=\"true\"` (`{names}`) — a project has one entry"
            ),
        });
    }
}

fn collect_steps(
    block: &Block,
    files: &[ProjectFile<'_>],
    block_id: &str,
    diagnostics: &mut Vec<Diagnostic>,
) -> Vec<ProjectStep> {
    let mut steps = Vec::new();
    for step in block.children_named("step") {
        let parsed = Args::parse(&step.arg, step.line, diagnostics);
        let args = read_step_args(&parsed);
        for why in &args.refused {
            diagnostics.push(Diagnostic {
                line: step.line,
                message: format!("{why} — the step keeps the next colour of the cycle"),
            });
        }
        let Some(path) = args.positional.first().map(String::as_str) else {
            diagnostics.push(Diagnostic {
                line: step.line,
                message: "`:::step` needs a file: `:::step src/main.rs 4-7`".to_owned(),
            });
            continue;
        };
        let Some(file) = files.iter().position(|f| f.path == path) else {
            diagnostics.push(Diagnostic {
                line: step.line,
                message: format!("`:::step` names `{path}`, which is not a file of this project — the step was dropped"),
            });
            continue;
        };
        let ranges = match args.positional.get(1).map(String::as_str) {
            None => Vec::new(),
            Some(spec) => match parse_ranges(spec) {
                Some(ranges) if ranges.iter().all(|&(_, to)| to <= files[file].line_count) => {
                    ranges
                }
                Some(_) => {
                    diagnostics.push(Diagnostic {
                        line: step.line,
                        message: format!(
                            "`:::step {path} {spec}` reaches past the end of the file ({} lines) — the step was dropped",
                            files[file].line_count
                        ),
                    });
                    continue;
                }
                None => {
                    diagnostics.push(Diagnostic {
                        line: step.line,
                        message: format!("`{spec}` is not a line range — write `4`, `4-7` or `4-7,12`; the step was dropped"),
                    });
                    continue;
                }
            },
        };
        steps.push(ProjectStep {
            file,
            ranges,
            narration_html: link_references(&inline_markdown(&step.body), files, block_id),
            color: args.color,
        });
    }
    steps
}

/// `"4-7,12"` → `[(4, 7), (12, 12)]`. `None` when any part is not a positive, ordered range.
pub(crate) fn parse_ranges(spec: &str) -> Option<Vec<(usize, usize)>> {
    let mut ranges = Vec::new();
    for part in spec.split(',') {
        let part = part.trim();
        let (from, to) = match part.split_once('-') {
            Some((from, to)) => (
                from.trim().parse::<usize>().ok()?,
                to.trim().parse::<usize>().ok()?,
            ),
            None => {
                let line = part.parse::<usize>().ok()?;
                (line, line)
            }
        };
        if from == 0 || to < from {
            return None;
        }
        ranges.push((from, to));
    }
    (!ranges.is_empty()).then_some(ranges)
}

/// Markdown for one sentence or two: the surrounding `<p>` is dropped so it sits in a line.
fn inline_markdown(body: &str) -> String {
    let html = markdown_to_html(body.trim(), &Options::default());
    let html = html.trim();
    match html
        .strip_prefix("<p>")
        .and_then(|h| h.strip_suffix("</p>"))
    {
        Some(inner) if !inner.contains("<p>") => inner.to_owned(),
        _ => html.to_owned(),
    }
}

/// A `` `queue.rs:23-28` `` in a step's text becomes a link that opens that file and lights those lines.
/// The file is a project path, or a file name only one file has; lines are optional. Anything else stays code.
fn link_references(html: &str, files: &[ProjectFile<'_>], block_id: &str) -> String {
    const OPEN: &str = "<code>";
    const CLOSE: &str = "</code>";
    let mut out = String::with_capacity(html.len());
    let mut rest = html;
    while let Some(start) = rest.find(OPEN) {
        let after = &rest[start + OPEN.len()..];
        let Some(end) = after.find(CLOSE) else { break };
        out.push_str(&rest[..start]);
        let text = &after[..end];
        match reference_target(text, files) {
            Some((file, ranges)) => {
                let path = escape_html(&files[file].path);
                let (href, lines) = match &ranges {
                    Some(spec) => (format!("#{block_id}:{path}:{spec}"), spec.as_str()),
                    None => (format!("#{block_id}"), ""),
                };
                out.push_str(&format!(
                    r#"<a class="refchip" href="{href}" data-file="{path}" data-lines="{lines}"><code>{text}</code></a>"#
                ));
            }
            None => out.push_str(&rest[start..start + OPEN.len() + end + CLOSE.len()]),
        }
        rest = &after[end + CLOSE.len()..];
    }
    out.push_str(rest);
    out
}

/// The file index and the normalised line spec a reference such as `queue.rs:23-28` points at.
fn reference_target(text: &str, files: &[ProjectFile<'_>]) -> Option<(usize, Option<String>)> {
    let find = |name: &str| {
        files.iter().position(|f| f.path == name).or_else(|| {
            let mut named = files
                .iter()
                .enumerate()
                .filter(|(_, f)| base_name(&f.path) == name);
            match (named.next(), named.next()) {
                (Some((i, _)), None) => Some(i),
                _ => None,
            }
        })
    };
    if let Some(file) = find(text) {
        return Some((file, None));
    }
    let (name, spec) = text.rsplit_once(':')?;
    let file = find(name)?;
    let ranges = parse_ranges(spec)?;
    if ranges.iter().any(|&(_, to)| to > files[file].line_count) {
        return None;
    }
    let normalised = ranges
        .iter()
        .map(|&(from, to)| {
            if from == to {
                from.to_string()
            } else {
                format!("{from}-{to}")
            }
        })
        .collect::<Vec<_>>()
        .join(",");
    Some((file, Some(normalised)))
}

fn language_for_path(path: &str) -> Option<(&'static str, &'static str)> {
    let extension = path.rsplit_once('.')?.1;
    LANGUAGES
        .iter()
        .find(|(ext, _, _)| ext.eq_ignore_ascii_case(extension))
        .map(|&(_, token, name)| (token, name))
}

fn language_name(file: &ProjectFile<'_>) -> String {
    LANGUAGES
        .iter()
        .find(|(_, token, _)| token.eq_ignore_ascii_case(&file.language))
        .map(|&(_, _, name)| name.to_owned())
        .or_else(|| (!file.language.is_empty()).then(|| file.language.clone()))
        .unwrap_or_else(|| "Text".to_owned())
}

/// ` · rust` for a project in one language, ` · rust, toml` for two, nothing for a mixed bag.
fn language_label(files: &[ProjectFile<'_>]) -> String {
    let mut names: Vec<String> = Vec::new();
    for file in files {
        let name = language_name(file).to_lowercase();
        if !names.contains(&name) {
            names.push(name);
        }
    }
    match names.len() {
        0..=2 => format!(" · {}", escape_html(&names.join(", "))),
        _ => String::new(),
    }
}

/// `1 line`, `31 lines`.
fn lines_label(count: usize) -> String {
    format!("{count} line{}", if count == 1 { "" } else { "s" })
}

fn base_name(path: &str) -> &str {
    path.rsplit('/').next().unwrap_or(path)
}

/// What the explorer picks a file's icon by: its extension, or its whole name when it has none
/// (`Makefile`, `Dockerfile`, `.gitignore`), lower-cased. The stylesheet maps keys to icons.
fn icon_key(path: &str) -> String {
    let name = base_name(path);
    match name.rfind('.') {
        Some(dot) if dot > 0 => name[dot + 1..].to_lowercase(),
        _ => name.to_lowercase(),
    }
}

#[derive(Default)]
struct Folder {
    folders: BTreeMap<String, Folder>,
    files: BTreeMap<String, usize>,
}

fn render_tree(files: &[ProjectFile<'_>], steps_per_file: &[usize], current: usize) -> String {
    let mut root = Folder::default();
    for (index, file) in files.iter().enumerate() {
        let mut folder = &mut root;
        let mut parts = file.path.split('/').peekable();
        while let Some(part) = parts.next() {
            if parts.peek().is_some() {
                folder = folder.folders.entry(part.to_owned()).or_default();
            } else {
                folder.files.insert(part.to_owned(), index);
            }
        }
    }
    let mut out = String::new();
    render_folder(&root, "", 0, files, steps_per_file, current, &mut out);
    out
}

/// Folders first, then files, each alphabetical (the maps are ordered).
fn render_folder(
    folder: &Folder,
    prefix: &str,
    level: usize,
    files: &[ProjectFile<'_>],
    steps_per_file: &[usize],
    current: usize,
    out: &mut String,
) {
    for (name, child) in &folder.folders {
        let path = format!("{prefix}{name}/");
        out.push_str(&format!(
            r#"<button type="button" class="it" role="treeitem" aria-level="{}" aria-expanded="true" data-dir="{}" style="--lv:{level}"><span class="xc" aria-hidden="true"></span><span class="fi dir" aria-hidden="true"></span><span class="t">{}</span></button>"#,
            level + 1,
            escape_html(&path),
            escape_html(name),
        ));
        render_folder(child, &path, level + 1, files, steps_per_file, current, out);
    }
    for (name, &index) in &folder.files {
        let file = &files[index];
        let on = if index == current { " on" } else { "" };
        let badge = match steps_per_file[index] {
            0 => String::new(),
            n => n.to_string(),
        };
        let entry = if file.entry { "<em>▶ </em>" } else { "" };
        out.push_str(&format!(
            r#"<button type="button" class="it{on}" role="treeitem" aria-level="{}" aria-selected="{}" data-path="{}" style="--lv:{level}"><span class="xc0" aria-hidden="true"></span><span class="fi" data-ext="{}" aria-hidden="true"></span><span class="t">{}</span><span class="b">{entry}{badge}</span></button>"#,
            level + 1,
            index == current,
            escape_html(&file.path),
            escape_html(&icon_key(&file.path)),
            escape_html(name),
        ));
    }
}

/// Open tabs first, in the order the reader sees them; closed ones follow, hidden, so opening one
/// from the file list only has to unhide it.
fn render_tabs(files: &[ProjectFile<'_>], uid: &str, open: &[usize], current: usize) -> String {
    let closed = (0..files.len()).filter(|i| !open.contains(i));
    open.iter()
        .map(|&i| (i, true))
        .chain(closed.map(|i| (i, false)))
        .map(|(i, is_open)| {
            let file = &files[i];
            let name = escape_html(base_name(&file.path));
            let on = if i == current { " on" } else { "" };
            let hidden = if is_open { "" } else { " hidden" };
            format!(
                r#"<div class="cp-tab{on}" data-path="{path}"{hidden}><button type="button" role="tab" aria-keyshortcuts="Delete" title="{path}" id="{uid}-t{i}" aria-controls="{uid}-p{i}" aria-selected="{selected}"{stop}>{name}</button><button type="button" class="x" title="Close {name}" aria-hidden="true" tabindex="-1">{CLOSE_ICON}</button></div>"#,
                path = escape_html(&file.path),
                selected = i == current,
                stop = if i == current { "" } else { r#" tabindex="-1""# },
            )
        })
        .collect()
}

fn render_panels(
    renderer: &MarkdownRenderer,
    files: &[ProjectFile<'_>],
    title: &str,
    uid: &str,
    current: usize,
    walkthrough: bool,
) -> String {
    let mut out = String::new();
    for (i, file) in files.iter().enumerate() {
        let hidden = if i == current {
            ""
        } else {
            r#" hidden="until-found""#
        };
        let crumbs: String = file
            .path
            .rsplit_once('/')
            .map(|(dir, _)| {
                dir.split('/')
                    .map(|d| format!("{} › ", escape_html(d)))
                    .collect()
            })
            .unwrap_or_default();
        let name = language_name(file);
        let lit = if walkthrough && !file.marks.focused.is_empty() {
            " lit"
        } else {
            ""
        };
        let signs = if file.marks.changes() { " signs" } else { "" };
        let lines = renderer.highlighted_lines(file.code, &file.language, &file.marks);
        let width = file.line_count.to_string().len().max(2);
        out.push_str(&format!(
            r#"<div class="cp-file" id="{uid}-p{i}" role="tabpanel" aria-labelledby="{uid}-t{i}" data-path="{path}" data-lines="{count}" data-lang="{lang}"{hidden}><div class="cp-path"><span>{title} › {crumbs}</span><b>{leaf}</b><span class="sp"></span><span>{lang}</span><button type="button" class="cb-cp" data-copy="{copy}">Copy file</button></div><pre class="cp-code{lit}{signs}" tabindex="0" aria-label="{leaf}, {lang}, {size}" style="--code-ln-col:{width}ch">{lines}</pre></div>"#,
            path = escape_html(&file.path),
            count = file.line_count,
            size = lines_label(file.line_count),
            lang = escape_html(&name),
            title = escape_html(title),
            leaf = escape_html(base_name(&file.path)),
            copy = encode_attr_value(file.code),
        ));
    }
    out
}

fn range_label(&(from, to): &(usize, usize)) -> String {
    if from == to {
        from.to_string()
    } else {
        format!("{from}–{to}")
    }
}

fn step_where(files: &[ProjectFile<'_>], step: &ProjectStep) -> String {
    let name = base_name(&files[step.file].path);
    if step.ranges.is_empty() {
        name.to_owned()
    } else {
        let ranges = step
            .ranges
            .iter()
            .map(range_label)
            .collect::<Vec<_>>()
            .join(", ");
        format!("{name} · {ranges}")
    }
}

/// The walkthrough strip, plus the steps as a list that stays when there is no script.
/// The expanded popup's one-pane-at-a-time switch for narrow screens; absent when the project has only one thing to show.
fn pane_bar(has_files: bool, has_steps: bool) -> String {
    let mut panes = vec![("code", "Code")];
    if has_files {
        panes.push(("files", "Files"));
    }
    if has_steps {
        panes.push(("steps", "Steps"));
    }
    if panes.len() == 1 {
        return String::new();
    }
    let tabs: String = panes
        .iter()
        .map(|(pane, label)| {
            let selected = *pane == "code";
            format!(r#"<button type="button" role="tab" data-pane="{pane}" aria-selected="{selected}">{label}</button>"#)
        })
        .collect();
    format!(r#"<div class="cp-pseg" role="tablist" aria-label="Project view">{tabs}</div>"#)
}

/// The colour a step is drawn in: the one it names, else the cycle by position.
fn step_color(index: usize, step: &ProjectStep) -> u8 {
    step.color
        .unwrap_or((index % usize::from(STEP_COLORS)) as u8 + 1)
}

fn render_narration(files: &[ProjectFile<'_>], steps: &[ProjectStep]) -> String {
    let Some(first) = steps.first() else {
        return String::new();
    };
    let items: String = steps
        .iter()
        .enumerate()
        .map(|(n, step)| {
            let ranges = step
                .ranges
                .iter()
                .map(|&(from, to)| format!("{from}-{to}"))
                .collect::<Vec<_>>()
                .join(",");
            format!(
                r#"<li data-step="{n}" data-file="{}" data-lines="{ranges}" data-where="{}" data-color="{}">{}</li>"#,
                escape_html(&files[step.file].path),
                escape_html(&step_where(files, step)),
                step_color(n, step),
                step.narration_html,
            )
        })
        .collect();
    let ticks: String = steps
        .iter()
        .enumerate()
        .map(|(n, step)| {
            let class = if n == 0 { "pl-tick now" } else { "pl-tick" };
            format!(r#"<button type="button" class="{class}" data-step="{n}" data-color="{}" aria-label="Step {}"></button>"#, step_color(n, step), n + 1)
        })
        .collect();
    let total = steps.len();
    format!(
        concat!(
            r#"<div class="cp-narr" tabindex="0" role="group" aria-label="Walkthrough">"#,
            r#"<div class="pl-say"><b data-cp-n>STEP 1</b><span data-cp-say>{say}</span><span class="where" data-cp-where>{where_}</span></div>"#,
            r#"<div class="pl-ctl"><button type="button" data-act="back" disabled>{back}</button>"#,
            r#"<button type="button" data-act="next"{next_disabled}>{next}</button>"#,
            r#"<button type="button" data-act="play">Play</button><button type="button" data-act="restart">{restart}</button><span class="spd"></span>"#,
            r#"<span class="n" data-cp-count>step 1 of {total}</span></div>"#,
            r#"<div class="pl-ticks" role="group" aria-label="Steps"><span class="pl-track">{ticks}</span><span class="pl-keys"><kbd>←</kbd> <kbd>→</kbd> step · <kbd>Space</kbd> play</span></div>"#,
            r#"<ol class="cp-steps">{items}</ol></div>"#,
        ),
        back = STEP_BACK,
        next = STEP_NEXT,
        restart = STEP_RESTART,
        say = first.narration_html,
        where_ = escape_html(&step_where(files, first)),
        next_disabled = if total == 1 { " disabled" } else { "" },
        total = total,
        ticks = ticks,
        items = items,
    )
}

#[cfg(test)]
mod tests {
    use crate::html::MarkdownRenderer;
    use crate::types::{NoLinkTargets, Renderer};

    fn render(markdown: &str) -> crate::types::Rendered {
        MarkdownRenderer::new().render(markdown, &NoLinkTargets)
    }

    const PROJECT: &str = concat!(
        ":::codebase \"msqueue\"\n",
        "```rust filename=\"src/main.rs\" run=\"true\"\nmod queue;\nfn main() {}\n```\n",
        "```rust filename=\"src/queue.rs\" highlight=\"1\"\npub struct Queue;\nimpl Queue {}\n```\n",
        "```toml filename=\"Cargo.toml\"\n[package]\n```\n",
        ":::step src/queue.rs 1-2\nA queue is a **type**.\n:::\n",
        ":::step src/main.rs 2\nThe entry point.\n:::\n",
        ":::\n",
    );

    #[test]
    fn a_project_renders_every_file_and_lights_the_first_step() {
        let out = render(PROJECT);
        assert!(out.diagnostics.is_empty(), "{:?}", out.diagnostics);
        let html = out.html;
        assert!(
            html.contains(r#"<figure class="cp" id="msqueue" data-cp="idle""#),
            "{html}"
        );
        for path in ["src/main.rs", "src/queue.rs", "Cargo.toml"] {
            assert!(html.contains(&format!(r#"data-path="{path}""#)), "{path}");
        }
        // Step 1 names src/queue.rs, so that file is open and its lines carry the focus class.
        assert!(
            html.contains(
                r#"id="cp1-p1" role="tabpanel" aria-labelledby="cp1-t1" data-path="src/queue.rs""#
            ),
            "{html}"
        );
        assert!(
            html.contains(r#"<span class="ln foc hl" data-line="1">"#),
            "{html}"
        );
        assert!(
            html.contains(r#"<span class="ln foc" data-line="2">"#),
            "{html}"
        );
        // Files off screen stay in the page for find-in-page, but hidden.
        assert!(
            html.contains(
                r#"data-path="Cargo.toml" data-lines="1" data-lang="TOML" hidden="until-found""#
            ),
            "{html}"
        );
        assert!(
            html.contains("A queue is a <strong>type</strong>."),
            "{html}"
        );
    }

    #[test]
    fn the_tree_lists_folders_before_files_each_alphabetical() {
        let html = render(PROJECT).html;
        let dir = html.find(r#"data-dir="src/""#).unwrap();
        let cargo = html
            .find(r#"role="treeitem" aria-level="1" aria-selected="false" data-path="Cargo.toml""#)
            .unwrap();
        let main = html
            .find(r#"aria-level="2" aria-selected="false" data-path="src/main.rs""#)
            .unwrap();
        assert!(
            dir < main && main < cargo,
            "folder, its files, then root files"
        );
    }

    #[test]
    fn explorer_rows_carry_an_icon_key_not_a_text_label() {
        let html = render(PROJECT).html;
        assert!(
            html.contains(r#"<span class="fi" data-ext="rs" aria-hidden="true"></span><span class="t">main.rs</span>"#),
            "{html}"
        );
        assert!(
            html.contains(r#"<span class="xc" aria-hidden="true"></span><span class="fi dir" aria-hidden="true"></span><span class="t">src</span>"#),
            "{html}"
        );
    }

    #[test]
    fn toolbar_groups_run_then_look_then_size_and_the_step_list_carries_every_narration() {
        let html = render(PROJECT).html;
        let run = html.find("cp-run").expect("run button");
        let expand = html.find("cp-expand").expect("expand button");
        let find = html.find("cp-find").expect("find button");
        assert!(run < find && find < expand, "{html}");
        assert!(
            html.contains(r#"<li data-step="0""#) && html.contains(r#"<li data-step="1""#),
            "{html}"
        );
    }

    #[test]
    fn tabs_carry_the_full_path_and_the_explorer_filter_waits_for_six_files() {
        let html = render(PROJECT).html;
        assert!(
            html.contains(r#"role="tab" aria-keyshortcuts="Delete" title="src/queue.rs""#),
            "{html}"
        );
        assert!(!html.contains("data-cp-filter"), "{html}");
        let mut many = String::from(":::codebase \"many\"\n");
        for i in 0..6 {
            many.push_str(&format!(
                "```rust filename=\"f{i}.rs\"\nfn f{i}() {{}}\n```\n"
            ));
        }
        many.push_str(":::\n");
        assert!(render(&many).html.contains("data-cp-filter"));
    }

    #[test]
    fn steps_carry_their_colour_by_name_or_by_place_in_the_cycle() {
        let html = render(&format!(
            "{}:::step src/queue.rs 1-2 color=5\nOne.\n:::\n:::step src/main.rs 2\nTwo.\n:::\n:::step src/main.rs color=99\nThree.\n:::\n:::\n",
            PROJECT.split(":::step").next().unwrap()
        ));
        assert!(html.html.contains(r#"<li data-step="0" data-file="src/queue.rs" data-lines="1-2" data-where="queue.rs · 1–2" data-color="5">"#), "{}", html.html);
        assert!(
            html.html
                .contains(r#"class="pl-tick" data-step="1" data-color="2""#),
            "{}",
            html.html
        );
        assert!(
            html.html
                .contains(r#"class="pl-tick" data-step="2" data-color="3""#),
            "{}",
            html.html
        );
        assert!(
            html.diagnostics
                .iter()
                .any(|d| d.message.contains("color=99"))
        );
    }

    #[test]
    fn a_repository_adds_an_open_in_github_link_to_the_current_file() {
        let md = ":::codebase \"x\" repo=acme/ring path=demo\n```rust filename=\"src/main.rs\"\nfn main() {}\n```\n:::\n";
        let html = render(md).html;
        assert!(
            html.contains(r#"data-repo="acme/ring" data-repo-path="demo""#),
            "{html}"
        );
        assert!(
            html.contains(r#"href="https://github.com/acme/ring/blob/HEAD/demo/src/main.rs""#),
            "{html}"
        );
        let plain = render(PROJECT).html;
        assert!(
            !plain.contains("cp-gh") && !plain.contains("data-repo"),
            "{plain}"
        );
        let refused = render(
            ":::codebase \"x\" repo=../evil\n```rust filename=\"a.rs\"\nfn a() {}\n```\n:::\n",
        );
        assert!(!refused.html.contains("github.com"), "{}", refused.html);
        assert!(
            refused
                .diagnostics
                .iter()
                .any(|d| d.message.contains("owner/name"))
        );
    }

    #[test]
    fn pane_bar_lists_only_what_the_project_has() {
        let html = render(PROJECT).html;
        assert!(
            html.contains(r#"data-pane="code""#)
                && html.contains(r#"data-pane="files""#)
                && html.contains(r#"data-pane="steps""#),
            "{html}"
        );
        let solo =
            render(":::codebase \"one\"\n```rust filename=\"main.rs\"\nfn main() {}\n```\n:::\n")
                .html;
        assert!(!solo.contains("cp-pseg"), "{solo}");
    }

    #[test]
    fn icon_key_is_the_extension_or_the_whole_name_without_one() {
        assert_eq!(super::icon_key("src/Main.RS"), "rs");
        assert_eq!(super::icon_key("Makefile"), "makefile");
        assert_eq!(super::icon_key("docs/.gitignore"), ".gitignore");
        assert_eq!(super::icon_key("a.b/Dockerfile"), "dockerfile");
    }

    #[test]
    fn a_project_runs_as_a_whole_through_its_entry_and_its_files_are_searchable() {
        let out = render(PROJECT);
        assert_eq!(out.html.matches("data-run").count(), 1, "{}", out.html);
        assert_eq!(out.code_blocks.len(), 3);
        // Only the entry fence stands for the project among the runnable blocks; no file runs alone.
        assert_eq!(out.code_blocks.iter().filter(|b| b.runnable).count(), 1);
        assert_eq!(crate::runnable_sources(PROJECT).len(), 1);
    }

    #[test]
    fn a_step_for_a_missing_file_or_line_is_reported_and_dropped() {
        let md = concat!(
            ":::codebase \"x\"\n```rust filename=\"a.rs\"\none\n```\n```rust filename=\"b.rs\"\ntwo\n```\n",
            ":::step c.rs 1\nnope\n:::\n:::step a.rs 5\nnope\n:::\n:::step a.rs 1-x\nnope\n:::\n:::\n",
        );
        let out = render(md);
        let messages: Vec<&str> = out.diagnostics.iter().map(|d| d.message.as_str()).collect();
        assert_eq!(messages.len(), 3, "{messages:?}");
        assert!(messages[0].contains("`c.rs`, which is not a file"));
        assert!(messages[1].contains("past the end of the file (1 lines)"));
        assert!(messages[2].contains("not a line range"));
        assert!(!out.html.contains("cp-narr"));
    }

    #[test]
    fn unusable_files_are_reported_with_the_line_of_their_fence() {
        let md = concat!(
            ":::codebase \"x\"\n```rust\nno name\n```\n```rust filename=\"../evil.rs\"\nx\n```\n",
            "```rust filename=\"a.rs\"\none\n```\n```rust filename=\"a.rs\"\ntwo\n```\n:::\n",
        );
        let out = render(md);
        let lines: Vec<usize> = out.diagnostics.iter().map(|d| d.line).collect();
        assert!(lines.contains(&2), "{:?}", out.diagnostics);
        assert!(lines.contains(&5));
        assert!(lines.contains(&11));
        assert!(out.html.contains(r#"data-path="a.rs""#));
        assert!(!out.html.contains("evil"));
    }

    #[test]
    fn a_project_with_no_usable_file_renders_nothing() {
        let out = render(":::codebase \"x\"\njust words\n:::\n");
        assert!(!out.html.contains("cp-body"));
        assert!(
            out.diagnostics
                .iter()
                .any(|d| d.message.contains("no usable file"))
        );
    }

    #[test]
    fn more_than_one_entry_is_reported() {
        let md = concat!(
            ":::codebase \"x\"\n```rust filename=\"a.rs\" run=\"true\"\n1\n```\n",
            "```rust filename=\"b.rs\" run=\"true\"\n2\n```\n:::\n",
        );
        assert!(
            render(md)
                .diagnostics
                .iter()
                .any(|d| d.message.contains("one entry"))
        );
    }

    #[test]
    fn a_project_past_the_file_limit_drops_the_rest() {
        let mut md = String::from(":::codebase \"big\"\n");
        for i in 0..26 {
            md.push_str(&format!("```text filename=\"f{i:02}.txt\"\nx\n```\n"));
        }
        md.push_str(":::\n");
        let out = render(&md);
        assert_eq!(out.html.matches(r#"class="cp-file""#).count(), 24);
        assert!(
            out.diagnostics
                .iter()
                .any(|d| d.message.contains("at most 24 files"))
        );
    }

    #[test]
    fn a_markdown_file_may_contain_fences_when_its_own_fence_is_longer() {
        let md = "````codebase-not-a-lang\nignored\n````\n:::codebase \"d\"\n````md filename=\"README.md\"\n```rust\nfn x() {}\n```\n````\n```rust filename=\"a.rs\"\nx\n```\n:::\n";
        let out = render(md);
        let readme = out
            .code_blocks
            .iter()
            .find(|b| b.filename.as_deref() == Some("README.md"))
            .unwrap();
        assert!(readme.code.contains("```rust"));
    }

    #[test]
    fn open_tabs_come_first_in_the_order_they_open_and_closed_ones_stay_hidden() {
        // Step 1 lights src/queue.rs and the entry is src/main.rs, so queue.rs opens first.
        let html = render(PROJECT).html;
        let queue = html
            .find(r#"<div class="cp-tab on" data-path="src/queue.rs">"#)
            .unwrap();
        let main = html
            .find(r#"<div class="cp-tab" data-path="src/main.rs">"#)
            .unwrap();
        let cargo = html
            .find(r#"<div class="cp-tab" data-path="Cargo.toml" hidden>"#)
            .unwrap();
        assert!(queue < main && main < cargo, "{html}");
        // Only the selected tab is a tab stop before a script rolls the others in.
        assert!(
            html.contains(r#"aria-selected="false" tabindex="-1">main.rs"#),
            "{html}"
        );
    }

    #[test]
    fn a_language_token_is_escaped_in_the_status_line() {
        let md = concat!(
            ":::codebase \"x\"\n```<script>alert(1)</script> filename=\"a.rs\"\none\n```\n",
            "```rust filename=\"b.rs\"\ntwo\n```\n:::\n",
        );
        let html = render(md).html;
        assert!(!html.contains("<script>alert"), "{html}");
        assert!(html.contains("&lt;script&gt;alert(1)&lt;/script&gt;"));
    }

    #[test]
    fn counts_say_one_line_and_the_status_line_names_the_entry() {
        let html = render(PROJECT).html;
        assert!(
            html.contains("<span>entry <b>src/main.rs</b></span>"),
            "{html}"
        );
        let md = ":::codebase \"x\"\n```rust filename=\"a.rs\"\none\n```\n```rust filename=\"b.rs\"\n1\n2\n```\n:::\n";
        let html = render(md).html;
        assert!(html.contains(r#"data-cp-lines>1 line</span>"#), "{html}");
        assert!(
            html.contains(r#"aria-label="a.rs, Rust, 1 line""#),
            "{html}"
        );
        assert!(
            html.contains(r#"aria-label="b.rs, Rust, 2 lines""#),
            "{html}"
        );
    }

    #[test]
    fn a_title_with_no_letters_still_gives_the_block_an_id() {
        let md = ":::codebase \"???\"\n```rust filename=\"a.rs\"\none\n```\n```rust filename=\"b.rs\"\ntwo\n```\n:::\n";
        assert!(render(md).html.contains(r#"<figure class="cp" id="cp1""#));
    }

    #[test]
    fn a_file_reference_in_a_step_becomes_a_link_that_lights_the_lines() {
        let md = format!(
            "{}:::step src/main.rs 1\nSee `queue.rs:1-2`, `src/main.rs` and `queue.rs:9` and `other.rs:1`.\n:::\n",
            "```rust filename=\"src/queue.rs\"\na\nb\nc\n```\n```rust filename=\"src/main.rs\"\nfn main() {}\n```\n"
        );
        let html = render(&format!(":::codebase \"MS Queue\"\n{md}:::\n")).html;
        assert!(
            html.contains(r##"<a class="refchip" href="#ms-queue:src/queue.rs:1-2" data-file="src/queue.rs" data-lines="1-2"><code>queue.rs:1-2</code></a>"##),
            "{html}"
        );
        assert!(html.contains(r##"href="#ms-queue" data-file="src/main.rs" data-lines=""><code>src/main.rs</code>"##), "{html}");
        // Past the end of the file, or not a file of the project: plain code.
        assert!(html.contains("<code>queue.rs:9</code>"));
        assert!(html.contains("<code>other.rs:1</code>"));
    }

    #[test]
    fn a_file_name_two_files_share_is_not_guessed() {
        let files =
            "```rust filename=\"a/mod.rs\"\nx\n```\n```rust filename=\"b/mod.rs\"\ny\n```\n";
        let html = render(&format!(
            ":::codebase \"t\"\n{files}:::step a/mod.rs\nSee `mod.rs`.\n:::\n:::\n"
        ))
        .html;
        assert!(
            html.contains("<code>mod.rs</code>")
                && !html.contains(r#"data-file="a/mod.rs" data-lines=""><code>mod.rs"#),
            "{html}"
        );
    }

    #[test]
    fn step_ranges_parse_strictly() {
        use super::parse_ranges;
        assert_eq!(parse_ranges("4-7,12"), Some(vec![(4, 7), (12, 12)]));
        assert_eq!(parse_ranges("0"), None);
        assert_eq!(parse_ranges("7-4"), None);
        assert_eq!(parse_ranges("a"), None);
    }
}
