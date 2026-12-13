//! What the public GitHub mirror contains. Pure: published posts in, a map of file paths to
//! contents out, so the layout is testable without GitHub and the sync only diffs two maps.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use sha1::{Digest, Sha1};

use crate::domain::Document;
use crate::error::AppError;

/// Paths under these belong to the mirror and are created, changed and removed by it.
/// Anything else in the repository (issues' templates, a CI file) is never touched.
const MANAGED_ROOT_FILES: [&str; 2] = ["README.md", "LICENSE"];
const MANAGED_DIRECTORIES: [&str; 2] = ["posts/", "code/"];

/// Languages whose fences are prose-like output, not code a reader could run.
const NOT_CODE_LANGUAGES: [&str; 7] =
    ["", "text", "txt", "plain", "plaintext", "console", "output"];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum MirrorMode {
    /// Full Markdown with front matter, plus every code block as a file.
    ArticlesAndCode,
    /// Only the code folders, each with a README pointing back to the site.
    CodeOnly,
    ArticlesOnly,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum License {
    Mit,
    CcBy,
    None,
}

/// Where a post's GitHub Discussion lives, once created.
pub type DiscussionLinks = BTreeMap<String, String>;

pub struct MirrorInput<'a> {
    pub posts: &'a [Document],
    pub mode: MirrorMode,
    pub license: License,
    pub site_url: &'a str,
    pub repository: &'a str,
    pub holder: &'a str,
    pub year: i32,
    pub discussions: &'a DiscussionLinks,
}

/// One file to write (`Some`) or remove (`None`).
#[derive(Debug, PartialEq, Eq)]
pub struct FileChange {
    pub path: String,
    pub content: Option<Vec<u8>>,
}

/// The complete desired contents of the managed paths.
pub fn layout(input: &MirrorInput) -> BTreeMap<String, Vec<u8>> {
    let mut files = BTreeMap::new();
    for post in input.posts {
        if input.mode != MirrorMode::CodeOnly {
            files.insert(
                format!("posts/{}.md", post.slug),
                article_file(post, input).into_bytes(),
            );
        }
        if input.mode != MirrorMode::ArticlesOnly {
            insert_code_files(&mut files, post, input);
        }
    }
    files.insert("README.md".to_owned(), index_readme(input).into_bytes());
    if let Some(text) = license_text(input.license, input.holder, input.year) {
        files.insert("LICENSE".to_owned(), text.into_bytes());
    }
    files
}

/// Turns the desired files and the repository's current ones (path → git blob sha) into the
/// writes and removals that bring them level. Empty when nothing differs, so a sync with no
/// changes makes no commit.
pub fn plan_changes(
    desired: &BTreeMap<String, Vec<u8>>,
    existing: &BTreeMap<String, String>,
) -> Vec<FileChange> {
    let writes = desired
        .iter()
        .filter(|(path, content)| existing.get(*path) != Some(&git_blob_sha(content)))
        .map(|(path, content)| FileChange {
            path: path.clone(),
            content: Some(content.clone()),
        });
    let removals = existing
        .keys()
        .filter(|path| is_managed(path) && !desired.contains_key(*path))
        .map(|path| FileChange {
            path: path.clone(),
            content: None,
        });
    writes.chain(removals).collect()
}

/// The repository the mirror writes to. The one implementation talks to GitHub; tests use a fake.
#[allow(async_fn_in_trait)]
pub trait MirrorRemote {
    /// Every file now on the default branch, as path → git blob sha.
    async fn head_tree(&self) -> Result<BTreeMap<String, String>, AppError>;
    /// Applies all `changes` as one commit.
    async fn commit(&self, message: &str, changes: Vec<FileChange>) -> Result<CommitRef, AppError>;
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CommitRef {
    pub sha: String,
    pub url: String,
}

#[derive(Debug, PartialEq, Eq)]
pub enum SyncOutcome {
    Unchanged,
    Committed {
        commit: CommitRef,
        files_changed: usize,
    },
}

/// Brings the repository level with `desired`; commits only when something differs.
pub async fn sync(
    remote: &impl MirrorRemote,
    desired: &BTreeMap<String, Vec<u8>>,
) -> Result<SyncOutcome, AppError> {
    let changes = plan_changes(desired, &remote.head_tree().await?);
    if changes.is_empty() {
        return Ok(SyncOutcome::Unchanged);
    }
    let files_changed = changes.len();
    let message = commit_message(&changes);
    let commit = remote.commit(&message, changes).await?;
    Ok(SyncOutcome::Committed {
        commit,
        files_changed,
    })
}

/// Names the post when one article changed, so the repository history reads like the blog's.
fn commit_message(changes: &[FileChange]) -> String {
    let mut slugs: Vec<&str> = changes
        .iter()
        .filter_map(|change| change.path.strip_prefix("posts/")?.strip_suffix(".md"))
        .collect();
    slugs.dedup();
    match slugs.as_slice() {
        [slug] => {
            let removed = changes
                .iter()
                .any(|c| c.content.is_none() && c.path == format!("posts/{slug}.md"));
            let verb = if removed { "Unpublish" } else { "Publish" };
            format!("{verb} {slug}")
        }
        [] => "Update mirror".to_owned(),
        many => format!("Update {} posts", many.len()),
    }
}

/// Whether the post has code worth its own folder in the mirror.
pub fn has_code_files(post: &Document) -> bool {
    !code_blocks_of(post).is_empty()
}

fn code_blocks_of(post: &Document) -> Vec<render::CodeBlock> {
    render::code_blocks(&post.body_markdown)
        .into_iter()
        .filter(|block| !NOT_CODE_LANGUAGES.contains(&block.language.to_lowercase().as_str()))
        .collect()
}

fn is_managed(path: &str) -> bool {
    MANAGED_ROOT_FILES.contains(&path)
        || MANAGED_DIRECTORIES.iter().any(|dir| path.starts_with(dir))
}

/// The sha git itself gives a file's contents, so unchanged files can be recognised without
/// downloading them.
pub fn git_blob_sha(content: &[u8]) -> String {
    let mut hasher = Sha1::new();
    hasher.update(format!("blob {}\0", content.len()));
    hasher.update(content);
    hasher
        .finalize()
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

fn article_file(post: &Document, input: &MirrorInput) -> String {
    let mut front = String::from("---\n");
    front.push_str(&format!("title: {}\n", yaml_string(&post.title)));
    front.push_str(&format!("slug: {}\n", post.slug));
    if let Some(published) = post.published_at() {
        front.push_str(&format!("published: {}\n", published.date()));
    }
    front.push_str(&format!("updated: {}\n", post.updated_at.date()));
    let tags = crate::domain::metadata_tags(&post.metadata);
    if !tags.is_empty() {
        let quoted: Vec<String> = tags.iter().map(|tag| yaml_string(tag)).collect();
        front.push_str(&format!("tags: [{}]\n", quoted.join(", ")));
    }
    if let Some(summary) = &post.summary {
        front.push_str(&format!("summary: {}\n", yaml_string(summary)));
    }
    front.push_str(&format!("url: {}\n", post_url(post, input.site_url)));
    if let Some(discussion) = input.discussions.get(&post.slug) {
        front.push_str(&format!("discussion: {discussion}\n"));
    }
    front.push_str("---\n\n");
    front.push_str(post.body_markdown.trim_end());
    front.push('\n');
    front.push_str(&references_section(post));
    front
}

/// The post's references as the closing section the site shows, so the mirrored article reads whole.
fn references_section(post: &Document) -> String {
    let references = crate::domain::references_from_metadata(&post.metadata);
    if references.is_empty() {
        return String::new();
    }
    let items: Vec<String> = references
        .iter()
        .map(crate::domain::reference_markdown_item)
        .collect();
    format!("\n## References\n\n{}\n", items.join("\n"))
}

/// JSON strings are valid YAML scalars, which saves a YAML dependency and its quoting rules.
fn yaml_string(value: &str) -> String {
    serde_json::to_string(value).unwrap_or_else(|_| "\"\"".to_owned())
}

fn post_url(post: &Document, site_url: &str) -> String {
    format!(
        "{}{}",
        site_url.trim_end_matches('/'),
        crate::domain::post_path(&post.slug)
    )
}

fn insert_code_files(files: &mut BTreeMap<String, Vec<u8>>, post: &Document, input: &MirrorInput) {
    let blocks = code_blocks_of(post);
    if blocks.is_empty() {
        return;
    }
    for (index, block) in blocks.iter().enumerate() {
        let name = code_file_name(index + 1, block);
        let mut code = block.code.clone();
        code.push('\n');
        files.insert(format!("code/{}/{name}", post.slug), code.into_bytes());
    }
    let mut readme = format!(
        "# {}\n\nCode from [the article]({}).\n",
        post.title,
        post_url(post, input.site_url)
    );
    if let Some(discussion) = input.discussions.get(&post.slug) {
        readme.push_str(&format!("\nDiscuss it on [GitHub]({discussion}).\n"));
    }
    files.insert(format!("code/{}/README.md", post.slug), readme.into_bytes());
}

fn code_file_name(position: usize, block: &render::CodeBlock) -> String {
    let named = block.filename.as_deref().and_then(safe_file_name);
    match named {
        Some(name) => format!("{position:02}-{name}"),
        None => format!("{position:02}-snippet.{}", extension_for(&block.language)),
    }
}

/// A fence's `filename=` is author text; only a plain file name is allowed to become a path.
fn safe_file_name(raw: &str) -> Option<String> {
    let base = raw.rsplit(['/', '\\']).next()?.trim();
    let valid = !base.is_empty()
        && !base.starts_with('.')
        && base
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-'));
    valid.then(|| base.to_owned())
}

fn extension_for(language: &str) -> String {
    match language.to_lowercase().as_str() {
        "rust" | "rs" => "rs",
        "python" | "py" => "py",
        "javascript" | "js" => "js",
        "typescript" | "ts" => "ts",
        "go" | "golang" => "go",
        "shell" | "sh" | "bash" | "zsh" => "sh",
        "cpp" | "c++" => "cpp",
        "csharp" | "c#" => "cs",
        "yaml" | "yml" => "yaml",
        "markdown" | "md" => "md",
        other => return other.chars().filter(char::is_ascii_alphanumeric).collect(),
    }
    .to_owned()
}

fn index_readme(input: &MirrorInput) -> String {
    let mut readme = format!(
        "# Articles\n\nThe published articles of {}, with their code. The site is the source of truth: \
         changes made here are not imported, so suggest edits as pull requests and I will apply them there.\n\n",
        input.site_url.trim_end_matches('/')
    );
    readme.push_str("| Article | Published |\n| --- | --- |\n");
    for post in input.posts {
        let target = match input.mode {
            MirrorMode::CodeOnly => post_url(post, input.site_url),
            _ => format!("posts/{}.md", post.slug),
        };
        let published = post
            .published_at()
            .map(|at| at.date().to_string())
            .unwrap_or_default();
        readme.push_str(&format!(
            "| [{}]({target}) | {published} |\n",
            post.title.replace('|', "\\|")
        ));
    }
    readme
}

fn license_text(license: License, holder: &str, year: i32) -> Option<String> {
    match license {
        License::None => None,
        License::CcBy => Some(
            "This work is licensed under the Creative Commons Attribution 4.0 International License.\n\
             https://creativecommons.org/licenses/by/4.0/legalcode\n"
                .to_owned(),
        ),
        License::Mit => Some(format!(
            "MIT License\n\nCopyright (c) {year} {holder}\n\n\
             Permission is hereby granted, free of charge, to any person obtaining a copy of this \
             software and associated documentation files (the \"Software\"), to deal in the Software \
             without restriction, including without limitation the rights to use, copy, modify, merge, \
             publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons \
             to whom the Software is furnished to do so, subject to the following conditions:\n\n\
             The above copyright notice and this permission notice shall be included in all copies or \
             substantial portions of the Software.\n\n\
             THE SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, \
             INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR \
             PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE \
             FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR \
             OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER \
             DEALINGS IN THE SOFTWARE.\n"
        )),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::{Kind, Lifecycle};
    use time::OffsetDateTime;

    fn post(slug: &str, body: &str) -> Document {
        Document {
            id: uuid::Uuid::now_v7(),
            slug: slug.to_owned(),
            kind: Kind::Post,
            title: format!("Title of {slug}"),
            summary: Some("A \"quoted\" summary".to_owned()),
            body_markdown: body.to_owned(),
            body_html: String::new(),
            reading_min: 1,
            lifecycle: Lifecycle::Published {
                at: OffsetDateTime::UNIX_EPOCH,
            },
            cover_image: None,
            series: None,
            metadata: serde_json::json!({ "tags": ["rust"] }),
            updated_at: OffsetDateTime::UNIX_EPOCH,
        }
    }

    fn files_for(posts: &[Document], mode: MirrorMode) -> BTreeMap<String, Vec<u8>> {
        let discussions = DiscussionLinks::new();
        layout(&MirrorInput {
            posts,
            mode,
            license: License::Mit,
            site_url: "https://example.dev",
            repository: "o/r",
            holder: "Owner",
            year: 2026,
            discussions: &discussions,
        })
    }

    const BODY: &str = "Intro\n\n```rust filename=\"queue.rs\" run=\"true\"\nfn main() {}\n```\n\n```text\nignored\n```\n";

    #[test]
    fn an_article_ends_with_its_references() {
        let mut queue = post("queue", "Body\n");
        queue.metadata = serde_json::json!({ "references": [
            { "kind": "paper", "title": "Hazard Pointers", "url": "https://e.com/hp", "author": "Maged Michael" }
        ]});
        let files = files_for(&[queue, post("plain", "Body\n")], MirrorMode::ArticlesOnly);
        let article = String::from_utf8(files["posts/queue.md"].clone()).unwrap();
        assert!(article.ends_with(
            "Body\n\n## References\n\n- [Hazard Pointers](https://e.com/hp) — Maged Michael\n"
        ));
        let plain = String::from_utf8(files["posts/plain.md"].clone()).unwrap();
        assert!(!plain.contains("References"));
    }

    #[test]
    fn articles_and_code_writes_markdown_and_each_code_block_as_a_file() {
        let files = files_for(&[post("queue", BODY)], MirrorMode::ArticlesAndCode);
        let paths: Vec<_> = files.keys().map(String::as_str).collect();
        assert_eq!(
            paths,
            [
                "LICENSE",
                "README.md",
                "code/queue/01-queue.rs",
                "code/queue/README.md",
                "posts/queue.md"
            ]
        );
        let article = String::from_utf8(files["posts/queue.md"].clone()).unwrap();
        assert!(article.starts_with("---\ntitle: \"Title of queue\"\nslug: queue\n"));
        assert!(article.contains("summary: \"A \\\"quoted\\\" summary\""));
    }

    #[test]
    fn code_only_omits_articles_and_articles_only_omits_code() {
        let posts = [post("queue", BODY)];
        let code_only = files_for(&posts, MirrorMode::CodeOnly);
        assert!(!code_only.contains_key("posts/queue.md"));
        assert!(code_only.contains_key("code/queue/01-queue.rs"));
        let articles_only = files_for(&posts, MirrorMode::ArticlesOnly);
        assert!(articles_only.contains_key("posts/queue.md"));
        assert!(!articles_only.keys().any(|path| path.starts_with("code/")));
    }

    #[test]
    fn a_fence_filename_cannot_escape_the_post_folder() {
        let body = "```rust filename=\"../../.github/workflows/x.yml\"\nfn a() {}\n```\n";
        let files = files_for(&[post("queue", body)], MirrorMode::ArticlesAndCode);
        assert!(files.contains_key("code/queue/01-x.yml"));
        assert!(files.keys().all(|path| !path.contains("..")));
    }

    #[test]
    fn syncing_unchanged_files_plans_nothing() {
        let desired = files_for(&[post("queue", BODY)], MirrorMode::ArticlesAndCode);
        let existing = desired
            .iter()
            .map(|(path, content)| (path.clone(), git_blob_sha(content)))
            .collect();
        assert!(plan_changes(&desired, &existing).is_empty());
    }

    #[test]
    fn an_unpublished_post_is_removed_but_files_outside_the_mirror_are_kept() {
        let kept = files_for(&[post("queue", BODY)], MirrorMode::ArticlesAndCode);
        let mut existing: BTreeMap<String, String> = files_for(
            &[post("queue", BODY), post("old", "x")],
            MirrorMode::ArticlesAndCode,
        )
        .iter()
        .map(|(path, content)| (path.clone(), git_blob_sha(content)))
        .collect();
        existing.insert(".github/FUNDING.yml".to_owned(), "abc".to_owned());

        let changes = plan_changes(&kept, &existing);
        let removed: Vec<_> = changes
            .iter()
            .filter(|c| c.content.is_none())
            .map(|c| c.path.as_str())
            .collect();
        assert!(removed.contains(&"posts/old.md"));
        assert!(!removed.contains(&".github/FUNDING.yml"));
    }

    #[test]
    fn blob_sha_matches_gits_for_known_content() {
        assert_eq!(
            git_blob_sha(b"hello\n"),
            "ce013625030ba8dba906f756967f9e9ca394464a"
        );
    }

    struct FakeRemote {
        files: std::sync::Mutex<BTreeMap<String, String>>,
        commits: std::sync::Mutex<Vec<String>>,
    }

    impl FakeRemote {
        fn empty() -> Self {
            Self {
                files: Default::default(),
                commits: Default::default(),
            }
        }
    }

    impl MirrorRemote for FakeRemote {
        async fn head_tree(&self) -> Result<BTreeMap<String, String>, AppError> {
            Ok(self.files.lock().unwrap().clone())
        }

        async fn commit(
            &self,
            message: &str,
            changes: Vec<FileChange>,
        ) -> Result<CommitRef, AppError> {
            let mut files = self.files.lock().unwrap();
            for change in changes {
                match change.content {
                    Some(content) => files.insert(change.path, git_blob_sha(&content)),
                    None => files.remove(&change.path),
                };
            }
            self.commits.lock().unwrap().push(message.to_owned());
            Ok(CommitRef {
                sha: "abc".into(),
                url: "https://github.com/o/r/commit/abc".into(),
            })
        }
    }

    #[tokio::test]
    async fn syncing_twice_commits_once_and_unpublishing_commits_a_removal() {
        let remote = FakeRemote::empty();
        let both = files_for(
            &[post("queue", BODY), post("wal", "x")],
            MirrorMode::ArticlesAndCode,
        );
        assert!(matches!(
            sync(&remote, &both).await.unwrap(),
            SyncOutcome::Committed { .. }
        ));
        assert_eq!(sync(&remote, &both).await.unwrap(), SyncOutcome::Unchanged);

        let without_wal = files_for(&[post("queue", BODY)], MirrorMode::ArticlesAndCode);
        sync(&remote, &without_wal).await.unwrap();

        assert!(!remote.files.lock().unwrap().contains_key("posts/wal.md"));
        assert_eq!(
            remote.commits.lock().unwrap().last().unwrap(),
            "Unpublish wal"
        );
        assert_eq!(remote.commits.lock().unwrap().len(), 2);
    }
}
