//! Reads the files of a contract from its own folder and nowhere else (docs/AGENT-PLAN.md §66).
//!
//! A contract names its tools, agents, skills and prompts by relative path. The folder is the contract's whole world: a
//! path that climbs out of it, is absolute, or leads out through a link is refused, so a contract cannot read the app's
//! secrets by naming them.

use std::path::{Component, Path, PathBuf};

use agent_domain::Files;

/// One contract's folder.
pub struct DirFiles {
    root: PathBuf,
}

impl DirFiles {
    /// The folder at `root`. Its real path is taken now, so a link swapped in later cannot move it.
    pub fn open(root: &Path) -> std::io::Result<Self> {
        Ok(Self {
            root: root.canonicalize()?,
        })
    }

    /// The real path of `relative` when it lies inside the folder.
    fn inside(&self, relative: &str) -> Result<PathBuf, String> {
        let path = Path::new(relative);
        if relative.is_empty()
            || !path
                .components()
                .all(|part| matches!(part, Component::Normal(_)))
        {
            return Err(format!(
                "`{relative}` is not a path inside the contract's folder"
            ));
        }
        let real = self
            .root
            .join(path)
            .canonicalize()
            .map_err(|error| format!("{relative}: {error}"))?;
        if real.starts_with(&self.root) {
            Ok(real)
        } else {
            Err(format!("`{relative}` leads out of the contract's folder"))
        }
    }
}

impl Files for DirFiles {
    fn read(&self, path: &str) -> Result<String, String> {
        std::fs::read_to_string(self.inside(path)?).map_err(|error| format!("{path}: {error}"))
    }

    fn read_bytes(&self, path: &str) -> Result<Vec<u8>, String> {
        let real = self.inside(path)?;
        // A module is read whole to be hashed; a file past the largest module the format accepts is not read at all.
        let size = std::fs::metadata(&real)
            .map_err(|error| format!("{path}: {error}"))?
            .len();
        if size > agent_domain::MAX_MODULE_BYTES as u64 {
            return Err(format!("{path} is {size} bytes, more than a module may be"));
        }
        std::fs::read(real).map_err(|error| format!("{path}: {error}"))
    }

    fn list(&self, folder: &str) -> Result<Vec<String>, String> {
        let base = self.inside(folder.trim_end_matches('/'))?;
        let mut names = Vec::new();
        for entry in std::fs::read_dir(&base).map_err(|error| format!("{folder}: {error}"))? {
            let entry = entry.map_err(|error| format!("{folder}: {error}"))?;
            // A file that is a link out of the folder is left out rather than listed and then refused.
            if entry.path().is_file()
                && self
                    .inside(&format!(
                        "{}/{}",
                        folder.trim_end_matches('/'),
                        entry.file_name().to_string_lossy()
                    ))
                    .is_ok()
            {
                names.push(format!(
                    "{}/{}",
                    folder.trim_end_matches('/'),
                    entry.file_name().to_string_lossy()
                ));
            }
        }
        names.sort();
        Ok(names)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn scratch(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("dirfiles-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(dir.join("contract/tools")).expect("dirs");
        std::fs::write(dir.join("contract/tools/a.json"), "{}").expect("file");
        std::fs::write(dir.join("secret.txt"), "key").expect("file");
        dir
    }

    #[test]
    fn reads_and_lists_files_inside_the_folder() {
        let dir = scratch("inside");
        let files = DirFiles::open(&dir.join("contract")).expect("opens");
        assert_eq!(files.read("tools/a.json").expect("reads"), "{}");
        assert_eq!(files.list("tools/").expect("lists"), ["tools/a.json"]);
    }

    #[test]
    fn refuses_to_climb_out_or_name_an_absolute_path() {
        let dir = scratch("climb");
        let files = DirFiles::open(&dir.join("contract")).expect("opens");
        assert!(files.read("../secret.txt").is_err());
        assert!(files.read("tools/../../secret.txt").is_err());
        assert!(
            files
                .read(dir.join("secret.txt").to_str().expect("utf8"))
                .is_err()
        );
    }

    #[cfg(unix)]
    #[test]
    fn refuses_a_link_that_leads_out_of_the_folder() {
        let dir = scratch("link");
        std::os::unix::fs::symlink(dir.join("secret.txt"), dir.join("contract/tools/b.json"))
            .expect("link");
        let files = DirFiles::open(&dir.join("contract")).expect("opens");
        assert!(files.read("tools/b.json").is_err());
        assert_eq!(files.list("tools/").expect("lists"), ["tools/a.json"]);
    }
}
