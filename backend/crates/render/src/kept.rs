//! Finished work that is kept for the next render of the same text. Between two saves of a post, two keystrokes in the editor or
//! two readings of a full feed hardly any of its code and drawings change, and those are most of the time a page takes.

use std::collections::HashMap;
use std::sync::{Arc, LazyLock, Mutex, PoisonError};

/// What was made from a text, by that text.
///
/// Two tables take turns: when the newer one is full the older one is dropped, so what is asked for again stays and nothing has
/// to be put in order.
pub(crate) struct Kept<T> {
    tables: LazyLock<Mutex<Tables<T>>>,
}

/// The most text and results each table holds; those of a whole blog come to about as much.
const MOST_BYTES: usize = 2 * 1024 * 1024;

struct Tables<T> {
    newer: HashMap<String, Entry<T>>,
    older: HashMap<String, Entry<T>>,
    /// The bytes in `newer`.
    held: usize,
}

struct Entry<T> {
    made: Arc<T>,
    bytes: usize,
}

impl<T> Kept<T> {
    pub(crate) const fn new() -> Self {
        Self {
            tables: LazyLock::new(|| {
                Mutex::new(Tables {
                    newer: HashMap::new(),
                    older: HashMap::new(),
                    held: 0,
                })
            }),
        }
    }

    /// What was made from `text`, or what `make` makes of it now with the number of bytes it takes. Two threads that ask for the
    /// same text at once both make it: neither holds up the other.
    pub(crate) fn of(&self, text: String, make: impl FnOnce(&str) -> (T, usize)) -> Arc<T> {
        if let Some(made) = self.tables().get(&text) {
            return made;
        }
        let (made, bytes) = make(&text);
        let made = Arc::new(made);
        let bytes = bytes + text.len();
        self.tables().put(
            text,
            Entry {
                made: Arc::clone(&made),
                bytes,
            },
        );
        made
    }

    fn tables(&self) -> std::sync::MutexGuard<'_, Tables<T>> {
        self.tables.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

impl<T> Tables<T> {
    fn get(&mut self, text: &str) -> Option<Arc<T>> {
        if let Some(entry) = self.newer.get(text) {
            return Some(Arc::clone(&entry.made));
        }
        let (text, entry) = self.older.remove_entry(text)?;
        let made = Arc::clone(&entry.made);
        self.put(text, entry);
        Some(made)
    }

    fn put(&mut self, text: String, entry: Entry<T>) {
        if entry.bytes > MOST_BYTES {
            return;
        }
        if self.held + entry.bytes > MOST_BYTES {
            self.older = std::mem::take(&mut self.newer);
            self.held = 0;
        }
        self.held += entry.bytes;
        self.newer.insert(text, entry);
    }
}

#[cfg(test)]
mod tests {
    use std::cell::Cell;

    use super::*;

    /// How often something is made when `asked` are asked for in turn, each taking `bytes`.
    fn made_for(asked: &[&str], bytes: usize) -> usize {
        let kept = Kept::new();
        let made = Cell::new(0);
        for text in asked {
            let answer = kept.of((*text).to_owned(), |text| {
                made.set(made.get() + 1);
                (text.to_uppercase(), bytes)
            });
            assert_eq!(*answer, text.to_uppercase());
        }
        made.get()
    }

    #[test]
    fn the_same_text_is_made_once() {
        assert_eq!(made_for(&["a", "b", "a", "b"], 10), 2);
    }

    #[test]
    fn what_is_asked_for_again_outlives_what_is_not() {
        let third = MOST_BYTES / 3;
        // "a" is asked for between all the others, "b" is not.
        assert_eq!(
            made_for(&["a", "b", "c", "a", "d", "a", "e", "a"], third),
            5
        );
        assert_eq!(made_for(&["b", "a", "c", "d", "a", "e", "b"], third), 6);
    }

    #[test]
    fn a_text_too_large_to_keep_is_made_each_time() {
        assert_eq!(made_for(&["a", "a"], MOST_BYTES + 1), 2);
    }
}
