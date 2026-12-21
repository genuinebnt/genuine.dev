//! A `:::codebase` block as plain data, and back to Markdown.
//!
//! The admin editor edits a code project through forms (file explorer, code, steps), and every
//! form action is a command on a plain model (`frontend/lib/codeProject/commands.ts`). This module
//! is the codec between that model and the block's Markdown, so the editor never parses
//! Markdown itself. The block stays a directive atom in the document, like cards and timelines:
//! [`parse_project`] reads its source, [`write_project`] writes it back.
//!
//! Reading is strict about what it cannot hold. Anything the model would lose when written back
//! (a fence with no `filename=`, text between the files, an attribute it does not understand) is
//! reported in [`ParsedProject::problems`], and the editor then offers the source only, so
//! opening a block in the form never changes it.

use std::collections::HashSet;

use serde::{Deserialize, Serialize};

use crate::codebase::{
    MAX_BYTES, MAX_FILES, STEP_COLORS, parse_ranges, path_problem, read_block_args, read_step_args,
    repo_path_problem, repo_problem,
};
use crate::directive::{self, Args, Block, Node};

/// One file of a project: a fence with a `filename=`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectFileData {
    pub path: String,
    /// The fence's own language token; empty means "from the file name".
    pub language: String,
    /// The text without its final newline.
    pub code: String,
    pub highlight: Vec<(usize, usize)>,
    pub ins: Vec<(usize, usize)>,
    pub del: Vec<(usize, usize)>,
    /// Other `key="value"` attributes of the fence (`wrap`, `linenos`), kept as written.
    pub extra: String,
}

/// One walkthrough step.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectStepData {
    pub file: String,
    /// Empty: the whole file.
    pub ranges: Vec<(usize, usize)>,
    /// Inline Markdown, as the author wrote it.
    pub text: String,
    /// `color=1`..`color=10`; `None` takes the cycle's colour for the step's place.
    #[serde(default)]
    pub color: Option<u8>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectData {
    pub title: String,
    pub files: Vec<ProjectFileData>,
    pub steps: Vec<ProjectStepData>,
    /// The path of the file marked `run="true"`.
    pub entry: Option<String>,
    /// `owner/name` of the repository the files came from (`repo=` on the opening line), for "Open in GitHub".
    #[serde(default)]
    pub repo: Option<String>,
    /// The folder of the repository the project's files sit in (`path=`); none means the top.
    #[serde(default)]
    pub repo_path: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ParsedProject {
    pub project: ProjectData,
    /// What the form cannot hold without changing the block. Empty means writing it back is lossless.
    pub problems: Vec<String>,
}

/// The attributes the model has fields for; every other `key="value"` goes to `extra`.
const KNOWN_KEYS: [&str; 5] = ["filename", "run", "highlight", "ins", "del"];

/// A fence's info string as its language token and `key="value"` pairs, or `None` when it has
/// anything else in it (a bare word after the language, an unquoted value, an unclosed quote).
fn parse_info(info: &str) -> Option<(String, Vec<(String, String)>)> {
    let mut language = String::new();
    let mut pairs = Vec::new();
    let mut rest = info.trim();
    let mut first = true;
    while !rest.is_empty() {
        let end = rest
            .find(|c: char| c.is_whitespace() || c == '=')
            .unwrap_or(rest.len());
        let (word, after) = rest.split_at(end);
        if let Some(value_start) = after.strip_prefix("=\"") {
            let close = value_start.find('"')?;
            if word.is_empty() {
                return None;
            }
            pairs.push((word.to_owned(), value_start[..close].to_owned()));
            rest = value_start[close + 1..].trim_start();
        } else if after.starts_with('=') || !first || word.is_empty() {
            return None;
        } else {
            language = word.to_owned();
            rest = after.trim_start();
        }
        first = false;
    }
    Some((language, pairs))
}

fn ranges_of(
    spec: Option<&str>,
    what: &str,
    path: &str,
    problems: &mut Vec<String>,
) -> Vec<(usize, usize)> {
    match spec {
        None => Vec::new(),
        Some(spec) => parse_ranges(spec).unwrap_or_else(|| {
            problems.push(format!("`{what}=\"{spec}\"` on {path} is not a line range"));
            Vec::new()
        }),
    }
}

/// The files, and the paths of those marked `run="true"`.
fn read_files(block: &Block, problems: &mut Vec<String>) -> (Vec<ProjectFileData>, Vec<String>) {
    let mut files: Vec<ProjectFileData> = Vec::new();
    let mut entries = Vec::new();
    let mut seen = HashSet::new();
    let mut bytes = 0;
    for fence in &block.code {
        let Some((language, pairs)) = parse_info(&fence.info) else {
            problems.push(format!(
                "the fence on line {} has attributes the form cannot read",
                fence.line
            ));
            continue;
        };
        let value = |key: &str| {
            pairs
                .iter()
                .find(|(k, _)| k == key)
                .map(|(_, v)| v.as_str())
        };
        let Some(path) = value("filename") else {
            problems.push(format!(
                "the fence on line {} has no `filename=`",
                fence.line
            ));
            continue;
        };
        if let Some(problem) = path_problem(path) {
            problems.push(format!("the path `{path}` {problem}"));
            continue;
        }
        if !seen.insert(path.to_owned()) {
            problems.push(format!("`{path}` appears twice"));
            continue;
        }
        let code = fence.body.trim_end_matches('\n').replace("\r\n", "\n");
        if files.len() == MAX_FILES || bytes + code.len() > MAX_BYTES {
            problems.push(format!("`{path}` is past the project's size limits"));
            continue;
        }
        bytes += code.len();
        let extra = pairs
            .iter()
            .filter(|(k, _)| !KNOWN_KEYS.contains(&k.as_str()))
            .map(|(k, v)| format!("{k}=\"{v}\""))
            .collect::<Vec<_>>()
            .join(" ");
        files.push(ProjectFileData {
            path: path.to_owned(),
            language,
            code,
            highlight: ranges_of(value("highlight"), "highlight", path, problems),
            ins: ranges_of(value("ins"), "ins", path, problems),
            del: ranges_of(value("del"), "del", path, problems),
            extra,
        });
        if value("run") == Some("true") {
            entries.push(path.to_owned());
        }
    }
    (files, entries)
}

/// Reads the first `:::codebase` block of `source`. `None` when there is none.
pub fn parse_project(source: &str) -> Option<ParsedProject> {
    let (nodes, diagnostics) = directive::parse(source);
    let block = nodes.into_iter().find_map(|node| match node {
        Node::Directive(block) if block.name == "codebase" => Some(block),
        _ => None,
    })?;
    let mut problems: Vec<String> = diagnostics.iter().map(|d| d.message.clone()).collect();

    let mut ignored = Vec::new();
    let args = Args::parse(&block.arg, block.line, &mut ignored);
    let block_args = read_block_args(&args);
    let title = match &block_args.quoted_title {
        Some(title) => {
            if !block_args.loose_words.is_empty() {
                problems.push("the title is followed by more text".to_owned());
            }
            title.clone()
        }
        None => block_args.loose_words.join(" "),
    };
    // A refused value would be lost on writing back, so it is a reason to offer the source instead.
    problems.extend(block_args.refused.iter().cloned());

    let (files, entries) = read_files(&block, &mut problems);
    if entries.len() > 1 {
        problems.push("more than one file is marked `run=\"true\"`".to_owned());
    }
    let entry = entries.into_iter().next();

    let mut steps = Vec::new();
    for child in &block.children {
        if child.name != "step" {
            problems.push(format!(
                "`:::{}` inside the project is not a step",
                child.name
            ));
            continue;
        }
        let mut ignored = Vec::new();
        let parsed = Args::parse(&child.arg, child.line, &mut ignored);
        let args = read_step_args(&parsed);
        for why in &args.refused {
            problems.push(format!("{why} on the step at line {}", child.line));
        }
        let Some(file) = args
            .positional
            .first()
            .map(String::as_str)
            .filter(|f| files.iter().any(|x| x.path == *f))
        else {
            problems.push(format!(
                "the step on line {} names a file that is not in the project",
                child.line
            ));
            continue;
        };
        let ranges = match args.positional.get(1).map(String::as_str) {
            None => Vec::new(),
            Some(spec) => match parse_ranges(spec) {
                Some(ranges) => ranges,
                None => {
                    problems.push(format!(
                        "`{spec}` on the step at line {} is not a line range",
                        child.line
                    ));
                    continue;
                }
            },
        };
        if args.positional.len() > 2 || !child.children.is_empty() {
            problems.push(format!(
                "the step on line {} has parts the form cannot read",
                child.line
            ));
        }
        steps.push(ProjectStepData {
            file: file.to_owned(),
            ranges,
            text: child.body.trim().to_owned(),
            color: args.color,
        });
    }
    if !block.loose_text.is_empty() {
        problems.push(
            "there is text between the files and steps that the project does not show".to_owned(),
        );
    }

    Some(ParsedProject {
        project: ProjectData {
            title,
            files,
            steps,
            entry,
            repo: block_args.link.repo,
            repo_path: block_args.link.path,
        },
        problems,
    })
}

fn ranges_spec(ranges: &[(usize, usize)]) -> String {
    ranges
        .iter()
        .map(|&(from, to)| {
            if from == to {
                from.to_string()
            } else {
                format!("{from}-{to}")
            }
        })
        .collect::<Vec<_>>()
        .join(",")
}

/// The fence for `code`: longer than any run of backticks inside it, so the code can show a fence.
fn fence_for(code: &str) -> String {
    let longest = code.split(|c| c != '`').map(str::len).max().unwrap_or(0);
    "`".repeat(longest.max(2) + 1)
}

/// A step's text with any line that would read as a directive fence escaped.
fn escape_step_text(text: &str) -> String {
    text.lines()
        .map(|line| {
            if line.trim_start().starts_with(":::") {
                format!("\\{line}")
            } else {
                line.to_owned()
            }
        })
        .collect::<Vec<_>>()
        .join("\n")
}

/// The block's Markdown, from its opening `:::codebase` line to the closing `:::`, with no final newline.
pub fn write_project(project: &ProjectData) -> String {
    let mut out = String::from(":::codebase");
    let title = project.title.trim().replace(['"', '\n', '\r'], "");
    if !title.is_empty() {
        out.push_str(&format!(" \"{title}\""));
    }
    // Values the grammar would refuse are not written, so what is saved always reads back.
    if let Some(repo) = project
        .repo
        .as_deref()
        .filter(|r| repo_problem(r).is_none())
    {
        out.push_str(&format!(" repo={repo}"));
        if let Some(path) = project
            .repo_path
            .as_deref()
            .filter(|p| repo_path_problem(p).is_none())
        {
            out.push_str(&format!(" path={path}"));
        }
    }
    out.push('\n');
    for file in &project.files {
        let fence = fence_for(&file.code);
        out.push_str(&fence);
        out.push_str(&file.language);
        let mut attrs = vec![format!("filename=\"{}\"", file.path)];
        if project.entry.as_deref() == Some(file.path.as_str()) {
            attrs.push("run=\"true\"".to_owned());
        }
        for (key, ranges) in [
            ("highlight", &file.highlight),
            ("ins", &file.ins),
            ("del", &file.del),
        ] {
            if !ranges.is_empty() {
                attrs.push(format!("{key}=\"{}\"", ranges_spec(ranges)));
            }
        }
        if !file.extra.is_empty() {
            attrs.push(file.extra.clone());
        }
        if !file.language.is_empty() {
            out.push(' ');
        }
        out.push_str(&attrs.join(" "));
        out.push('\n');
        if !file.code.is_empty() {
            out.push_str(&file.code);
            out.push('\n');
        }
        out.push_str(&fence);
        out.push('\n');
    }
    for step in &project.steps {
        out.push_str(&format!(":::step {}", step.file));
        if !step.ranges.is_empty() {
            out.push(' ');
            out.push_str(&ranges_spec(&step.ranges));
        }
        if let Some(color) = step.color.filter(|c| (1..=STEP_COLORS).contains(c)) {
            out.push_str(&format!(" color={color}"));
        }
        out.push('\n');
        if !step.text.is_empty() {
            out.push_str(&escape_step_text(&step.text));
            out.push('\n');
        }
        out.push_str(":::\n");
    }
    out.push_str(":::");
    out
}

#[cfg(test)]
mod tests {
    use proptest::prelude::*;

    use super::*;

    const SOURCE: &str = concat!(
        ":::codebase \"msqueue\"\n",
        "```toml filename=\"Cargo.toml\"\n[package]\nname = \"msqueue\"\n```\n",
        "```rust filename=\"src/main.rs\" run=\"true\"\nmod queue;\nfn main() {}\n```\n",
        "```rust filename=\"src/queue.rs\" highlight=\"1-2\" ins=\"4\" del=\"3,5\" wrap=\"true\"\nuse std::ptr;\nstruct Node;\n\nlet a = 1;\nlet b = 2;\n```\n",
        ":::step src/queue.rs 1-2\nA node is a **value**.\n:::\n",
        ":::step src/main.rs\nThe whole file.\n:::\n",
        ":::",
    );

    fn parsed(source: &str) -> ParsedProject {
        parse_project(source).expect("a codebase block")
    }

    #[test]
    fn reads_files_markers_entry_steps_and_extra_attributes() {
        let p = parsed(SOURCE);
        assert!(p.problems.is_empty(), "{:?}", p.problems);
        let project = p.project;
        assert_eq!(project.title, "msqueue");
        assert_eq!(
            project
                .files
                .iter()
                .map(|f| f.path.as_str())
                .collect::<Vec<_>>(),
            ["Cargo.toml", "src/main.rs", "src/queue.rs"]
        );
        assert_eq!(project.entry.as_deref(), Some("src/main.rs"));
        let queue = &project.files[2];
        assert_eq!(
            (
                queue.highlight.clone(),
                queue.ins.clone(),
                queue.del.clone()
            ),
            (vec![(1, 2)], vec![(4, 4)], vec![(3, 3), (5, 5)])
        );
        assert_eq!(queue.extra, "wrap=\"true\"");
        assert_eq!(
            queue.code,
            "use std::ptr;\nstruct Node;\n\nlet a = 1;\nlet b = 2;"
        );
        assert_eq!(
            project.steps[0],
            ProjectStepData {
                file: "src/queue.rs".into(),
                ranges: vec![(1, 2)],
                text: "A node is a **value**.".into(),
                color: None,
            }
        );
        assert!(project.steps[1].ranges.is_empty());
    }

    #[test]
    fn writing_what_was_read_gives_the_same_block() {
        assert_eq!(write_project(&parsed(SOURCE).project), SOURCE);
    }

    #[test]
    fn written_markdown_renders_the_same_project() {
        let again = parsed(&write_project(&parsed(SOURCE).project));
        assert_eq!(again.project, parsed(SOURCE).project);
        assert!(again.problems.is_empty());
    }

    #[test]
    fn a_file_that_shows_a_fence_gets_a_longer_one() {
        let project = ProjectData {
            title: String::new(),
            files: vec![ProjectFileData {
                path: "README.md".into(),
                language: "md".into(),
                code: "```rust\nfn x() {}\n```".into(),
                highlight: vec![],
                ins: vec![],
                del: vec![],
                extra: String::new(),
            }],
            steps: vec![],
            entry: None,
            repo: None,
            repo_path: None,
        };
        let source = write_project(&project);
        assert!(
            source.starts_with(":::codebase\n````md filename=\"README.md\"\n"),
            "{source}"
        );
        assert_eq!(parsed(&source).project, project);
    }

    #[test]
    fn a_step_line_that_looks_like_a_directive_is_escaped_and_comes_back() {
        let mut p = parsed(SOURCE).project;
        p.steps[0].text = "Before\n:::note\nAfter".into();
        let again = parsed(&write_project(&p));
        assert_eq!(again.project.steps[0].text, "Before\n:::note\nAfter");
        assert!(again.problems.is_empty());
    }

    #[test]
    fn a_repository_link_round_trips_and_a_bad_one_is_reported() {
        let source = ":::codebase \"t\" repo=acme/ring path=demo/src\n```rust filename=\"a.rs\"\nfn a() {}\n```\n:::";
        let read = parsed(source);
        assert_eq!(
            (
                read.project.repo.as_deref(),
                read.project.repo_path.as_deref()
            ),
            (Some("acme/ring"), Some("demo/src"))
        );
        assert!(read.problems.is_empty(), "{:?}", read.problems);
        assert_eq!(write_project(&read.project), source);

        let bad =
            parsed(":::codebase \"t\" repo=nope\n```rust filename=\"a.rs\"\nfn a() {}\n```\n:::");
        assert!(
            bad.problems.iter().any(|p| p.contains("owner/name")),
            "{:?}",
            bad.problems
        );
        assert_eq!(bad.project.repo, None);
    }

    #[test]
    fn a_step_colour_round_trips_and_a_bad_one_is_reported() {
        let source = ":::codebase \"t\"\n```rust filename=\"a.rs\"\nfn a() {}\n```\n:::step a.rs 1 color=4\nOne.\n:::\n:::step a.rs color=7\nTwo.\n:::\n:::";
        let read = parsed(source);
        assert_eq!(
            read.project
                .steps
                .iter()
                .map(|s| s.color)
                .collect::<Vec<_>>(),
            vec![Some(4), Some(7)]
        );
        assert!(read.problems.is_empty(), "{:?}", read.problems);
        assert_eq!(write_project(&read.project), source);

        let bad = parsed(
            ":::codebase \"t\"\n```rust filename=\"a.rs\"\nfn a() {}\n```\n:::step a.rs 1 color=11\nOne.\n:::\n:::",
        );
        assert!(
            bad.problems.iter().any(|p| p.contains("color=11")),
            "{:?}",
            bad.problems
        );
        assert_eq!(bad.project.steps[0].color, None);
    }

    #[test]
    fn a_title_cannot_break_out_of_its_quotes() {
        let mut p = parsed(SOURCE).project;
        p.title = "say \"hi\"\nthere".into();
        assert_eq!(parsed(&write_project(&p)).project.title, "say hithere");
    }

    #[test]
    fn says_what_the_form_could_not_keep() {
        let source = concat!(
            ":::codebase \"t\"\nloose words\n",
            "```rust\nno name\n```\n",
            "```rust filename=\"../x.rs\"\nbad path\n```\n",
            "```rust filename=\"a.rs\" run=true\nunquoted\n```\n",
            "```rust filename=\"b.rs\" highlight=\"9-2\"\nx\n```\n",
            "```rust filename=\"b.rs\"\ntwice\n```\n",
            ":::step nope.rs 1\nlost\n:::\n:::",
        );
        let p = parsed(source);
        let all = p.problems.join(" | ");
        for expected in [
            "no `filename=`",
            "`..` part",
            "cannot read",
            "is not a line range",
            "appears twice",
            "not in the project",
            "text between",
        ] {
            assert!(all.contains(expected), "missing {expected:?} in {all}");
        }
    }

    #[test]
    fn is_none_without_a_codebase_block() {
        assert!(parse_project("# Title\n\nprose").is_none());
        assert!(parse_project(":::callout\nhi\n:::").is_none());
    }

    #[test]
    fn a_second_entry_is_reported_and_only_the_first_kept() {
        let source = ":::codebase\n```rust filename=\"a.rs\" run=\"true\"\n1\n```\n```rust filename=\"b.rs\" run=\"true\"\n2\n```\n:::";
        let p = parsed(source);
        assert_eq!(p.project.entry.as_deref(), Some("a.rs"));
        assert!(p.problems.iter().any(|m| m.contains("more than one")));
    }

    fn arb_code() -> impl Strategy<Value = String> {
        proptest::collection::vec(
            proptest::string::string_regex("[ a-z`:{};]{0,12}").unwrap(),
            0..6,
        )
        .prop_map(|lines| lines.join("\n").trim_end_matches('\n').to_owned())
    }

    fn arb_ranges() -> impl Strategy<Value = Vec<(usize, usize)>> {
        proptest::collection::vec(
            (1usize..40, 0usize..10).prop_map(|(from, len)| (from, from + len)),
            0..3,
        )
    }

    fn arb_project() -> impl Strategy<Value = ProjectData> {
        let file = (
            arb_code(),
            arb_ranges(),
            arb_ranges(),
            arb_ranges(),
            prop::sample::select(vec!["", "rust", "toml", "py"]),
        );
        (
            proptest::string::string_regex("[A-Za-z ]{0,12}").unwrap(),
            proptest::collection::vec(file, 1..5),
            proptest::collection::vec(
                (
                    0usize..5,
                    arb_ranges(),
                    proptest::string::string_regex("[A-Za-z .:*`]{1,20}").unwrap(),
                ),
                0..4,
            ),
            prop::option::of(0usize..5),
        )
            .prop_map(|(title, files, steps, entry)| {
                let files: Vec<ProjectFileData> = files
                    .into_iter()
                    .enumerate()
                    .map(
                        |(i, (code, highlight, ins, del, language))| ProjectFileData {
                            path: format!("d{}/f{i}.rs", i % 2),
                            language: language.to_owned(),
                            code,
                            highlight,
                            ins,
                            del,
                            extra: String::new(),
                        },
                    )
                    .collect();
                let steps = steps
                    .into_iter()
                    .map(|(file, ranges, text)| ProjectStepData {
                        file: files[file % files.len()].path.clone(),
                        ranges,
                        text: text.trim().to_owned(),
                        color: None,
                    })
                    .filter(|s| !s.text.is_empty())
                    // Step text is Markdown: a line opening a code fence legitimately needs its closing fence, and the
                    // linter reports it when it has none. That is not a round-trip property of the writer.
                    .filter(|s| !s.text.starts_with("```"))
                    .collect();
                let entry = entry.map(|e| files[e % files.len()].path.clone());
                ProjectData {
                    title: title.trim().to_owned(),
                    files,
                    steps,
                    entry,
                    repo: None,
                    repo_path: None,
                }
            })
    }

    proptest! {
        /// What the form writes is what the form reads back, whatever the code contains.
        #[test]
        fn write_then_parse_is_the_identity(project in arb_project()) {
            let source = write_project(&project);
            let again = parse_project(&source).expect("a codebase block");
            prop_assert!(again.problems.is_empty(), "{:?}\n{}", again.problems, source);
            prop_assert_eq!(again.project, project);
        }
    }
}
