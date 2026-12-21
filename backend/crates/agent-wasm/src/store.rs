//! Finding a module's bytes by the hash a contract pinned.

use std::path::{Path, PathBuf};

use sha2::{Digest, Sha256};

/// Why a module could not be loaded.
#[derive(Debug, thiserror::Error)]
pub enum StoreError {
    /// The hash is not 64 lower-case hex digits, so it could name a path outside the folder.
    #[error("`{0}` is not a SHA-256 hash")]
    BadHash(String),
    /// No file of that hash is in the folder.
    #[error("no module with hash {0} is installed")]
    Missing(String),
    /// The file could not be read.
    #[error("the module could not be read: {0}")]
    Unreadable(String),
    /// The file's bytes hash to something else: it was swapped or damaged after it was reviewed.
    #[error("the file for {pinned} holds bytes that hash to {actual}; it is not run")]
    Mismatch {
        /// The hash the contract pinned.
        pinned: String,
        /// The hash of what is on disk.
        actual: String,
    },
}

/// The hex SHA-256 of `bytes`.
pub fn sha256_hex(bytes: &[u8]) -> String {
    Sha256::digest(bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

/// A folder of modules, each in a file named `<sha256>.wasm`. An admin puts a reviewed module there; nothing the sandbox runs
/// ever arrives any other way.
#[derive(Debug, Clone)]
pub struct ModuleStore {
    folder: PathBuf,
}

impl ModuleStore {
    /// A store reading from `folder`.
    pub fn new(folder: impl Into<PathBuf>) -> Self {
        Self {
            folder: folder.into(),
        }
    }

    /// The folder it reads.
    pub fn folder(&self) -> &Path {
        &self.folder
    }

    /// The bytes pinned by `sha256`, checked against it.
    pub fn load(&self, sha256: &str) -> Result<Vec<u8>, StoreError> {
        let valid = sha256.len() == 64
            && sha256
                .chars()
                .all(|c| c.is_ascii_digit() || ('a'..='f').contains(&c));
        if !valid {
            return Err(StoreError::BadHash(sha256.to_owned()));
        }
        let bytes = std::fs::read(self.folder.join(format!("{sha256}.wasm"))).map_err(|error| {
            if error.kind() == std::io::ErrorKind::NotFound {
                StoreError::Missing(sha256.to_owned())
            } else {
                StoreError::Unreadable(error.to_string())
            }
        })?;
        let actual = sha256_hex(&bytes);
        if actual == sha256 {
            Ok(bytes)
        } else {
            Err(StoreError::Mismatch {
                pinned: sha256.to_owned(),
                actual,
            })
        }
    }
}
