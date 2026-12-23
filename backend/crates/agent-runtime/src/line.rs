//! Who is waiting for room in a hub, in the order they came.
//!
//! The hub refuses a launch it has no room for (see [`crate::capacity`]). A person who would rather wait takes a [`Spot`]
//! here: it says how many came before, and it is given up by dropping it, so a closed tab never holds the others back.

use std::collections::VecDeque;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

/// The line of one hub.
#[derive(Debug, Clone, Default)]
pub struct Line {
    waiting: Arc<Mutex<Waiting>>,
}

#[derive(Debug, Default)]
struct Waiting {
    next: u64,
    order: VecDeque<u64>,
}

impl Line {
    /// Takes the last spot in the line, or none when `most` are waiting already.
    pub fn join(&self, most: usize) -> Option<Spot> {
        let mut waiting = lock(&self.waiting);
        if waiting.order.len() >= most {
            return None;
        }
        let id = waiting.next;
        waiting.next += 1;
        waiting.order.push_back(id);
        Some(Spot {
            line: self.clone(),
            id,
        })
    }
}

/// One spot in a [`Line`], given up when dropped.
#[derive(Debug)]
pub struct Spot {
    line: Line,
    id: u64,
}

impl Spot {
    /// How many are waiting before this one.
    pub fn ahead(&self) -> usize {
        lock(&self.line.waiting)
            .order
            .iter()
            .take_while(|id| **id != self.id)
            .count()
    }
}

impl Drop for Spot {
    fn drop(&mut self) {
        lock(&self.line.waiting).order.retain(|id| *id != self.id);
    }
}

fn lock(waiting: &Mutex<Waiting>) -> MutexGuard<'_, Waiting> {
    // Every edit is one push or one removal, so a panicking holder cannot leave the line half-edited.
    waiting.lock().unwrap_or_else(PoisonError::into_inner)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_spot_moves_up_when_one_before_it_is_given_up() {
        let line = Line::default();
        let first = line.join(3).expect("room");
        let second = line.join(3).expect("room");
        let third = line.join(3).expect("room");
        assert_eq!(
            [first.ahead(), second.ahead(), third.ahead()],
            [0, 1, 2],
            "in the order they came"
        );
        drop(second);
        assert_eq!([first.ahead(), third.ahead()], [0, 1]);
        drop(first);
        assert_eq!(third.ahead(), 0);
    }

    #[test]
    fn a_full_line_takes_nobody_until_someone_leaves() {
        let line = Line::default();
        let only = line.join(1).expect("room");
        assert!(line.join(1).is_none());
        drop(only);
        assert!(line.join(1).is_some());
    }
}
