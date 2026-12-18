//! A multi-file project to run (`:::codebase` with an entry): validated here, packed as a tar stream
//! that goes in on the container's stdin, exactly as a single block's source does.
//!
//! The paths come from a published post and were already checked by the renderer, but the runner is
//! the component with the Docker socket, so it trusts nothing and checks again: relative paths of
//! `[A-Za-z0-9._/-]`, no `..`, no file that is also a folder, bounded in count and size.

use std::collections::BTreeSet;

use serde::{Deserialize, Serialize};

/// The same limits the renderer enforces on a `:::codebase` block.
pub const MAX_PROJECT_FILES: usize = 24;
pub const MAX_PROJECT_BYTES: usize = 64 * 1024;
const MAX_PATH_LEN: usize = 120;
/// A ustar name field holds 100 bytes; longer paths split at a `/` into prefix and name.
const TAR_NAME_LEN: usize = 100;
const TAR_PREFIX_LEN: usize = 155;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ProjectFile {
    pub path: String,
    pub content: String,
}

/// The files of a project and the one the language's tool starts from.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Project {
    pub entry: String,
    pub files: Vec<ProjectFile>,
}

fn path_problem(path: &str) -> Option<&'static str> {
    if path.is_empty() || path.len() > MAX_PATH_LEN {
        return Some("a path is empty or longer than 120 characters");
    }
    if !path
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-' | '/'))
    {
        return Some("a path may use only letters, digits and `. _ - /`");
    }
    let mut segments = path.split('/').peekable();
    while let Some(segment) = segments.next() {
        if segment.is_empty() || segment == "." || segment == ".." {
            return Some("a path has an empty, `.` or `..` part");
        }
        if segments.peek().is_none() && segment.len() > TAR_NAME_LEN {
            return Some("a file name is longer than 100 characters");
        }
    }
    None
}

impl Project {
    /// Why this project must not be run, or `None` when it is safe to pack.
    pub fn problem(&self) -> Option<&'static str> {
        if self.files.is_empty() || self.files.len() > MAX_PROJECT_FILES {
            return Some("a project holds between 1 and 24 files");
        }
        let bytes: usize = self.files.iter().map(|f| f.content.len()).sum();
        if bytes > MAX_PROJECT_BYTES {
            return Some("a project holds at most 64 KB of source");
        }
        if let Some(problem) = self
            .files
            .iter()
            .map(|f| f.path.as_str())
            .chain([self.entry.as_str()])
            .find_map(path_problem)
        {
            return Some(problem);
        }
        let paths: BTreeSet<&str> = self.files.iter().map(|f| f.path.as_str()).collect();
        if paths.len() != self.files.len() {
            return Some("a path appears twice");
        }
        if !paths.contains(self.entry.as_str()) {
            return Some("the entry is not one of the files");
        }
        // `a` as a file and `a/b` as another cannot both exist on disk.
        if paths
            .iter()
            .any(|p| paths.iter().any(|q| q.starts_with(&format!("{p}/"))))
        {
            return Some("a file is also used as a folder");
        }
        if self.files.iter().all(|f| f.content.trim().is_empty()) {
            return Some("every file is empty");
        }
        None
    }

    /// The folder the entry sits in, as a path from the project root (`.` for the root itself).
    pub fn entry_dir(&self) -> &str {
        self.entry.rsplit_once('/').map_or(".", |(dir, _)| dir)
    }

    /// A tar (ustar) stream of the project, folders first, for `tar -x` in the container.
    pub fn to_tar(&self) -> Vec<u8> {
        let mut out = Vec::new();
        let mut dirs: BTreeSet<String> = BTreeSet::new();
        for file in &self.files {
            let mut at = 0;
            while let Some(slash) = file.path[at..].find('/') {
                at += slash;
                dirs.insert(file.path[..at].to_owned());
                at += 1;
            }
        }
        // A shorter path sorts before the longer ones it contains, so parents are made first.
        for dir in &dirs {
            out.extend(header(&format!("{dir}/"), 0, b'5', 0o755));
        }
        for file in &self.files {
            let bytes = file.content.as_bytes();
            out.extend(header(&file.path, bytes.len(), b'0', 0o644));
            out.extend(bytes);
            out.resize(out.len().next_multiple_of(512), 0);
        }
        // The end of an archive is two empty blocks.
        out.extend([0u8; 1024]);
        out
    }
}

fn put(block: &mut [u8; 512], at: usize, text: &[u8]) {
    block[at..at + text.len()].copy_from_slice(text);
}

fn header(path: &str, size: usize, kind: u8, mode: u32) -> [u8; 512] {
    let (prefix, name) = split_name(path);
    let mut block = [0u8; 512];
    put(&mut block, 0, name.as_bytes());
    put(&mut block, 100, format!("{mode:07o}\0").as_bytes());
    put(&mut block, 108, b"0000000\0");
    put(&mut block, 116, b"0000000\0");
    put(&mut block, 124, format!("{size:011o}\0").as_bytes());
    put(&mut block, 136, b"00000000000\0");
    // The checksum is taken with its own field read as spaces.
    put(&mut block, 148, b"        ");
    block[156] = kind;
    put(&mut block, 257, b"ustar\0");
    put(&mut block, 263, b"00");
    put(&mut block, 345, prefix.as_bytes());
    let sum: u32 = block.iter().map(|&b| u32::from(b)).sum();
    put(&mut block, 148, format!("{sum:06o}\0 ").as_bytes());
    block
}

/// Splits a path into ustar's prefix and name so each fits its field.
fn split_name(path: &str) -> (&str, &str) {
    if path.len() <= TAR_NAME_LEN {
        return ("", path);
    }
    // A folder entry ends in `/`; the split must leave it on the name.
    let search = path.trim_end_matches('/').len();
    for (at, _) in path[..search]
        .match_indices('/')
        .collect::<Vec<_>>()
        .into_iter()
        .rev()
    {
        let (prefix, name) = (&path[..at], &path[at + 1..]);
        if prefix.len() <= TAR_PREFIX_LEN && name.len() <= TAR_NAME_LEN {
            return (prefix, name);
        }
    }
    ("", &path[..path.len().min(TAR_NAME_LEN)])
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use std::process::{Command, Stdio};

    fn project(files: &[(&str, &str)], entry: &str) -> Project {
        Project {
            entry: entry.to_owned(),
            files: files
                .iter()
                .map(|(path, content)| ProjectFile {
                    path: (*path).to_owned(),
                    content: (*content).to_owned(),
                })
                .collect(),
        }
    }

    #[test]
    fn a_well_formed_project_has_no_problem() {
        let p = project(
            &[("src/main.rs", "fn main() {}"), ("src/queue.rs", "x")],
            "src/main.rs",
        );
        assert_eq!(p.problem(), None);
        assert_eq!(p.entry_dir(), "src");
        assert_eq!(
            project(&[("main.py", "print(1)")], "main.py").entry_dir(),
            "."
        );
    }

    #[test]
    fn paths_that_could_leave_the_project_or_clash_are_refused() {
        for (files, entry) in [
            (vec![("../x.py", "1")], "../x.py"),
            (vec![("/etc/x", "1")], "/etc/x"),
            (vec![("a b.py", "1")], "a b.py"),
            (vec![("a//b.py", "1")], "a//b.py"),
            (vec![("main.py", "1"), ("main.py", "2")], "main.py"),
            (vec![("a", "1"), ("a/b.py", "2")], "a/b.py"),
            (vec![("main.py", "1")], "other.py"),
        ] {
            assert!(
                project(&files, entry).problem().is_some(),
                "{files:?} {entry}"
            );
        }
    }

    #[test]
    fn count_and_size_are_bounded() {
        let many: Vec<(String, &str)> = (0..25).map(|i| (format!("f{i}.py"), "1")).collect();
        let refs: Vec<(&str, &str)> = many.iter().map(|(p, c)| (p.as_str(), *c)).collect();
        assert!(project(&refs, "f0.py").problem().is_some());
        let big = "x".repeat(MAX_PROJECT_BYTES + 1);
        assert!(project(&[("a.py", &big)], "a.py").problem().is_some());
    }

    /// Unpacks with the system `tar`, the same tool the container uses; skipped where there is none.
    fn extract(tar: &[u8]) -> Option<std::path::PathBuf> {
        let dir =
            std::env::temp_dir().join(format!("runner-tar-{}", uuid::Uuid::new_v4().simple()));
        std::fs::create_dir_all(&dir).ok()?;
        let mut child = Command::new("tar")
            .args(["-x", "-f", "-", "-C"])
            .arg(&dir)
            .stdin(Stdio::piped())
            .spawn()
            .ok()?;
        child.stdin.take()?.write_all(tar).ok()?;
        child.wait().ok()?.success().then_some(dir)
    }

    #[test]
    fn the_tar_unpacks_to_the_same_files() {
        let long_dir = "d".repeat(50);
        let long = format!("{long_dir}/{long_dir}/main.rs");
        let p = project(
            &[
                ("Cargo.toml", "[package]\n"),
                ("src/main.rs", "mod q;\n"),
                ("src/q.rs", "pub fn f() {}\n"),
                (&long, "fn main() {}\n"),
            ],
            "src/main.rs",
        );
        assert_eq!(p.problem(), None);
        let Some(dir) = extract(&p.to_tar()) else {
            eprintln!("no system tar; skipped");
            return;
        };
        for file in &p.files {
            assert_eq!(
                std::fs::read_to_string(dir.join(&file.path)).expect(&file.path),
                file.content
            );
        }
        let _ = std::fs::remove_dir_all(dir);
    }
}
