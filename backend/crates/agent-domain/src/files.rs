//! Contracts that point at files: tools, agents, skills and prompts kept as files beside the contract and named in its
//! `include` section. The host supplies the one port that reads them, confined to the contract's own folder.

use std::collections::BTreeMap;
use std::sync::Arc;

use serde::{Deserialize, Serialize};

use crate::{AgentDecl, Binding, DomainContract, DomainError, ToolDecl};

/// Where a contract's files are read from. Paths are relative to the contract's folder; the host's implementation must
/// refuse anything that leaves it (including through links).
pub trait Files {
    /// The text of one file.
    fn read(&self, path: &str) -> Result<String, String>;
    /// The bytes of one file, for what is not text, such as a WebAssembly module. Text-only sources need not override it.
    fn read_bytes(&self, path: &str) -> Result<Vec<u8>, String> {
        self.read(path).map(String::into_bytes)
    }
    /// The files directly inside a folder, sorted by name.
    fn list(&self, folder: &str) -> Result<Vec<String>, String>;
}

/// Files held in memory, for tests and for a contract fetched whole.
#[derive(Debug, Default, Clone)]
pub struct InMemoryFiles(pub BTreeMap<String, String>);

impl Files for InMemoryFiles {
    fn read(&self, path: &str) -> Result<String, String> {
        self.0
            .get(path)
            .cloned()
            .ok_or_else(|| format!("no file `{path}`"))
    }

    fn list(&self, folder: &str) -> Result<Vec<String>, String> {
        let prefix = format!("{}/", folder.trim_end_matches('/'));
        Ok(self
            .0
            .keys()
            .filter(|path| {
                path.strip_prefix(&prefix)
                    .is_some_and(|rest| !rest.contains('/'))
            })
            .cloned()
            .collect())
    }
}

/// What a contract takes from files. An entry is a file, or a folder (ending in `/`) of files.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(deny_unknown_fields)]
pub struct Include {
    /// JSON files, each one a tool.
    #[serde(default)]
    pub tools: Vec<String>,
    /// JSON files, each one an agent with its audience.
    #[serde(default)]
    pub agents: Vec<String>,
    /// `SKILL.md` files, each with the audiences that may load it.
    #[serde(default)]
    pub skills: Vec<Grant>,
    /// Prompt segment files (front matter with `kind`, then the text), each with the audiences that are given it; a
    /// file's name is the segment's name.
    #[serde(default)]
    pub prompts: Vec<Grant>,
}

/// A file or folder of files, and who may have what is in it. Required, so a file is never open by leaving it out.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(deny_unknown_fields)]
pub struct Grant {
    /// The file, or a folder ending in `/`.
    pub path: String,
    /// The audiences that may have it.
    pub audiences: Vec<String>,
}

/// A file's text with its path and the audiences granted.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FileText {
    /// Where it was read from.
    pub path: String,
    /// What it holds.
    pub text: String,
    /// The audiences granted.
    pub audiences: Vec<String>,
}

fn safe(path: &str) -> Result<(), String> {
    let bad = path.is_empty()
        || path.starts_with('/')
        || path.contains('\\')
        || path.contains('\0')
        || path.split('/').any(|part| part == ".." || part == ".");
    if bad {
        return Err(format!(
            "`{path}` must be a plain path inside the contract's folder"
        ));
    }
    Ok(())
}

fn expand(entries: &[String], files: &dyn Files, problems: &mut Vec<String>) -> Vec<String> {
    let mut found = Vec::new();
    for entry in entries {
        if let Err(problem) = safe(entry.trim_end_matches('/')) {
            problems.push(problem);
        } else if entry.ends_with('/') {
            match files.list(entry) {
                Ok(list) => found.extend(list),
                Err(error) => problems.push(format!("{entry}: {error}")),
            }
        } else {
            found.push(entry.clone());
        }
    }
    found
}

fn read_all(
    paths: Vec<String>,
    files: &dyn Files,
    problems: &mut Vec<String>,
) -> Vec<(String, String)> {
    paths
        .into_iter()
        .filter_map(|path| match files.read(&path) {
            Ok(text) => Some((path, text)),
            Err(error) => {
                problems.push(format!("{path}: {error}"));
                None
            }
        })
        .collect()
}

fn grant_files(grants: &[Grant], files: &dyn Files, problems: &mut Vec<String>) -> Vec<FileText> {
    let mut out = Vec::new();
    for grant in grants {
        let paths = expand(std::slice::from_ref(&grant.path), files, problems);
        for (path, text) in read_all(paths, files, problems) {
            out.push(FileText {
                path,
                text,
                audiences: grant.audiences.clone(),
            });
        }
    }
    out
}

fn read_modules(
    contract: &DomainContract,
    files: &dyn Files,
    problems: &mut Vec<String>,
) -> BTreeMap<String, Arc<[u8]>> {
    let mut modules = BTreeMap::new();
    for decl in &contract.tools {
        let Binding::Wasm { module, .. } = &decl.bind else {
            continue;
        };
        if modules.contains_key(module) {
            continue;
        }
        match safe(module).and_then(|()| files.read_bytes(module)) {
            Ok(bytes) => {
                modules.insert(module.clone(), Arc::from(bytes));
            }
            Err(error) => problems.push(format!("{}: {module}: {error}", decl.name)),
        }
    }
    modules
}

/// A contract with its files read: ready to assemble.
#[derive(Debug, Clone, PartialEq)]
pub struct Loaded {
    /// The contract, with included tools and agents added to the ones written in it.
    pub contract: DomainContract,
    /// Included skills.
    pub skill_files: Vec<FileText>,
    /// Included prompt segments.
    pub prompt_files: Vec<FileText>,
    /// The module file of every `wasm` tool, by the path the tool names. Read here, once, so the bytes that are hashed and
    /// checked are the bytes that run.
    pub wasm_modules: BTreeMap<String, Arc<[u8]>>,
}

impl DomainContract {
    /// Reads the contract and every file its `include` names. Every problem found is reported together.
    pub fn load(text: &str, files: &dyn Files) -> Result<Loaded, DomainError> {
        let mut contract = Self::from_json(text)?;
        let mut problems = Vec::new();
        let include = std::mem::take(&mut contract.include);

        for (path, text) in read_all(
            expand(&include.tools, files, &mut problems),
            files,
            &mut problems,
        ) {
            match serde_json::from_str::<ToolDecl>(&text) {
                Ok(tool) => contract.tools.push(tool),
                Err(error) => problems.push(format!("{path}: not a tool: {error}")),
            }
        }
        for (path, text) in read_all(
            expand(&include.agents, files, &mut problems),
            files,
            &mut problems,
        ) {
            match serde_json::from_str::<AgentDecl>(&text) {
                Ok(agent) => contract.agents.push(agent),
                Err(error) => problems.push(format!("{path}: not an agent: {error}")),
            }
        }
        let wasm_modules = read_modules(&contract, files, &mut problems);
        let skill_files = grant_files(&include.skills, files, &mut problems);
        let prompt_files = grant_files(&include.prompts, files, &mut problems);

        if problems.is_empty() {
            Ok(Loaded {
                contract,
                skill_files,
                prompt_files,
                wasm_modules,
            })
        } else {
            Err(DomainError {
                domain: contract.domain,
                problems,
            })
        }
    }
}

/// The name of the file at `path` without its folder and extension.
pub(crate) fn stem(path: &str) -> &str {
    let name = path.rsplit('/').next().unwrap_or(path);
    name.rsplit_once('.').map_or(name, |(stem, _)| stem)
}
