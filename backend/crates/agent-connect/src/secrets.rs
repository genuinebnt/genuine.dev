//! The secrets the host holds, by name. A contract names one; it never holds one.

use std::collections::BTreeMap;
use std::fmt;

/// Secret values by name. Its `Debug` shows names only.
#[derive(Clone, Default)]
pub struct Secrets(BTreeMap<String, String>);

impl Secrets {
    /// The secrets in `values`, name to value.
    pub fn new(values: BTreeMap<String, String>) -> Self {
        Self(values)
    }

    /// The names held.
    pub fn names(&self) -> impl Iterator<Item = &str> {
        self.0.keys().map(String::as_str)
    }

    pub(crate) fn get(&self, name: &str) -> Option<&str> {
        self.0.get(name).map(String::as_str)
    }
}

impl fmt::Debug for Secrets {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_list().entries(self.0.keys()).finish()
    }
}
