use std::collections::HashMap;
use std::sync::{Arc, Mutex, MutexGuard};

use agent_core::RunId;
use agent_ports::stores::{
    AboutFilter, Added, Changed, Likeness, Memory, MemoryChange, MemoryFilter, MemoryId,
    MemorySearch, MemoryState, MemoryStore, NewMemory, Recall, StoreFailed,
};
use agent_ports::{BoxFuture, Clock};
use serde_json::Value;

use super::pages::likeness;

/// Notes in memory (see [`crate::conformance::memory_store_conformance`]).
pub struct InMemoryMemories {
    clock: Arc<dyn Clock>,
    kept: Mutex<Kept>,
}

#[derive(Default)]
struct Kept {
    /// Oldest first.
    notes: Vec<Memory>,
    /// The model that made the vector of a note, and the vector.
    meanings: HashMap<MemoryId, (String, Vec<f32>)>,
    /// Oldest first.
    recalls: Vec<(MemoryId, Recall)>,
    records: Vec<Value>,
}

impl Kept {
    /// The notes `filter` lets through, the oldest first.
    fn matching<'a>(&'a self, filter: &'a MemoryFilter) -> impl Iterator<Item = &'a Memory> {
        self.notes.iter().filter(|note| lets_through(filter, note))
    }

    /// The notes that can be recalled and have a vector, with it.
    fn meant(&self) -> impl Iterator<Item = (&Memory, &str, &[f32])> {
        let recallable =
            |note: &&Memory| note.state == MemoryState::Approved && note.trashed_at_ms.is_none();
        self.notes.iter().filter(recallable).filter_map(|note| {
            let (model, vector) = self.meanings.get(&note.id)?;
            Some((note, model.as_str(), vector.as_slice()))
        })
    }
}

fn lets_through(filter: &MemoryFilter, note: &Memory) -> bool {
    let named = |text: &String| note.text.to_lowercase().contains(&text.to_lowercase());
    let from = |runs: &Vec<RunId>| note.learned_in.is_some_and(|run| runs.contains(&run));
    let about = |about: &AboutFilter| about.lets_through(note.about.as_ref());
    let in_trash = |trashed| note.trashed_at_ms.is_some() == trashed;
    let states = |states: &Vec<MemoryState>| states.contains(&note.state);
    filter.states.as_ref().is_none_or(states)
        && filter.trashed.is_none_or(in_trash)
        && filter.about.as_ref().is_none_or(about)
        && filter.text.as_ref().is_none_or(named)
        && filter
            .only
            .as_ref()
            .is_none_or(|ids| ids.contains(&note.id))
        && filter.learned_in.as_ref().is_none_or(from)
}

impl InMemoryMemories {
    /// An empty store that takes the time from `clock`, which must count from 1970 for the times to mean anything.
    pub fn new(clock: Arc<dyn Clock>) -> Self {
        Self {
            clock,
            kept: Mutex::default(),
        }
    }

    /// What was to be written with each change, in order.
    pub fn records(&self) -> Result<Vec<Value>, StoreFailed> {
        Ok(self.kept()?.records.clone())
    }

    fn kept(&self) -> Result<MutexGuard<'_, Kept>, StoreFailed> {
        self.kept
            .lock()
            .map_err(|_| StoreFailed("a change of this store panicked".to_owned()))
    }
}

impl MemoryStore for InMemoryMemories {
    fn add(
        &self,
        note: NewMemory,
        record: Option<Value>,
    ) -> BoxFuture<'_, Result<Added, StoreFailed>> {
        Box::pin(async move {
            let mut kept = self.kept()?;
            let words = note.text.to_lowercase();
            let same = kept.notes.iter().find(|one| {
                let stands = one.state == MemoryState::Approved
                    && one.trashed_at_ms.is_none()
                    && one.about == note.about;
                one.text.to_lowercase() == words && (note.state != MemoryState::Approved || stands)
            });
            if let Some(same) = same {
                return Ok(Added::Already(same.id));
            }
            kept.notes.push(Memory {
                id: note.id,
                text: note.text,
                about: note.about,
                state: note.state,
                always: note.always,
                learned_in: note.learned_in,
                origin: note.origin,
                uses: 0,
                last_used_at_ms: None,
                trashed_at_ms: None,
                created_at_ms: self.clock.now_ms(),
            });
            kept.records.extend(record);
            Ok(Added::New)
        })
    }

    fn list<'a>(
        &'a self,
        filter: &'a MemoryFilter,
    ) -> BoxFuture<'a, Result<Vec<Memory>, StoreFailed>> {
        Box::pin(async move {
            let kept = self.kept()?;
            let mut found: Vec<Memory> = kept.matching(filter).cloned().collect();
            found.reverse();
            Ok(found)
        })
    }

    fn change(
        &self,
        id: MemoryId,
        change: MemoryChange,
        record: Option<Value>,
    ) -> BoxFuture<'_, Result<Changed, StoreFailed>> {
        Box::pin(async move {
            let now = self.clock.now_ms();
            let mut kept = self.kept()?;
            let Some(note) = kept.notes.iter_mut().find(|note| note.id == id) else {
                return Ok(Changed::Gone);
            };
            let reworded = change.text.is_some();
            if let Some(text) = change.text {
                note.text = text;
            }
            if let Some(always) = change.always {
                note.always = always;
            }
            if let Some(state) = change.state {
                note.state = state;
            }
            match change.trashed {
                Some(true) => note.trashed_at_ms = note.trashed_at_ms.or(Some(now)),
                Some(false) => note.trashed_at_ms = None,
                None => {}
            }
            if reworded {
                kept.meanings.remove(&id);
            }
            kept.records.extend(record);
            Ok(Changed::Yes)
        })
    }

    fn trash<'a>(&'a self, filter: &'a MemoryFilter) -> BoxFuture<'a, Result<u64, StoreFailed>> {
        Box::pin(async move {
            let now = self.clock.now_ms();
            let mut kept = self.kept()?;
            let going: Vec<MemoryId> = kept
                .matching(filter)
                .filter(|note| note.trashed_at_ms.is_none())
                .map(|note| note.id)
                .collect();
            for note in &mut kept.notes {
                if going.contains(&note.id) {
                    note.trashed_at_ms = Some(now);
                }
            }
            kept.meanings.retain(|id, _| !going.contains(id));
            Ok(going.len() as u64)
        })
    }

    fn restore<'a>(&'a self, ids: &'a [MemoryId]) -> BoxFuture<'a, Result<(), StoreFailed>> {
        Box::pin(async move {
            for note in &mut self.kept()?.notes {
                if ids.contains(&note.id) {
                    note.trashed_at_ms = None;
                }
            }
            Ok(())
        })
    }

    fn remove_trashed(&self, before_ms: u64) -> BoxFuture<'_, Result<u64, StoreFailed>> {
        Box::pin(async move {
            let mut kept = self.kept()?;
            let held = kept.notes.len();
            kept.notes
                .retain(|note| note.trashed_at_ms.is_none_or(|at| at >= before_ms));
            let gone = held - kept.notes.len();
            let left: Vec<MemoryId> = kept.notes.iter().map(|note| note.id).collect();
            kept.recalls.retain(|(id, _)| left.contains(id));
            Ok(gone as u64)
        })
    }

    fn recalled<'a>(
        &'a self,
        run: Option<RunId>,
        ids: &'a [MemoryId],
    ) -> BoxFuture<'a, Result<(), StoreFailed>> {
        Box::pin(async move {
            let at_ms = self.clock.now_ms();
            let mut kept = self.kept()?;
            let mut shown = Vec::new();
            for note in &mut kept.notes {
                if ids.contains(&note.id) {
                    note.uses += 1;
                    note.last_used_at_ms = Some(at_ms);
                    shown.push(note.id);
                }
            }
            let Some(run) = run else {
                return Ok(());
            };
            for id in shown {
                if !kept
                    .recalls
                    .iter()
                    .any(|(note, one)| *note == id && one.run == run)
                {
                    kept.recalls.push((id, Recall { run, at_ms }));
                }
            }
            Ok(())
        })
    }

    fn recalls(
        &self,
        id: MemoryId,
        most: usize,
    ) -> BoxFuture<'_, Result<Vec<Recall>, StoreFailed>> {
        Box::pin(async move {
            let kept = self.kept()?;
            let of_note = kept.recalls.iter().rev().filter(|(note, _)| *note == id);
            Ok(of_note.take(most).map(|(_, recall)| *recall).collect())
        })
    }

    fn remove_recalls(&self, before_ms: u64) -> BoxFuture<'_, Result<u64, StoreFailed>> {
        Box::pin(async move {
            let mut kept = self.kept()?;
            let held = kept.recalls.len();
            kept.recalls.retain(|(_, recall)| recall.at_ms >= before_ms);
            Ok((held - kept.recalls.len()) as u64)
        })
    }
}

impl MemorySearch for InMemoryMemories {
    fn by_meaning<'a>(
        &'a self,
        about: &'a AboutFilter,
        meaning: Vec<f32>,
        model: &'a str,
        least: f64,
        most: usize,
    ) -> BoxFuture<'a, Result<Vec<MemoryId>, StoreFailed>> {
        Box::pin(async move {
            let kept = self.kept()?;
            let mut near: Vec<(f64, MemoryId)> = kept
                .meant()
                .filter(|(note, by, _)| *by == model && about.lets_through(note.about.as_ref()))
                .map(|(note, _, vector)| (f64::from(likeness(vector, &meaning)), note.id))
                .filter(|(alike, _)| *alike >= least)
                .collect();
            near.sort_by(|(a, _), (b, _)| b.total_cmp(a));
            Ok(near.into_iter().take(most).map(|(_, id)| id).collect())
        })
    }

    fn pairs(
        &self,
        alike: Likeness,
        most: usize,
    ) -> BoxFuture<'_, Result<Vec<(MemoryId, MemoryId)>, StoreFailed>> {
        Box::pin(async move {
            let kept = self.kept()?;
            let mut found = Vec::new();
            for (a, model, left) in kept.meant() {
                for (b, other, right) in kept.meant() {
                    let how = f64::from(likeness(left, right));
                    let near = how >= alike.least && alike.below.is_none_or(|end| how < end);
                    if a.id < b.id && a.about == b.about && model == other && near {
                        found.push((how, (a.id, b.id)));
                    }
                }
            }
            found.sort_by(|(a, _), (b, _)| b.total_cmp(a));
            Ok(found.into_iter().take(most).map(|(_, pair)| pair).collect())
        })
    }

    fn without_meaning<'a>(
        &'a self,
        model: &'a str,
        most: usize,
    ) -> BoxFuture<'a, Result<Vec<Memory>, StoreFailed>> {
        Box::pin(async move {
            let kept = self.kept()?;
            let lacks = |note: &&Memory| {
                kept.meanings
                    .get(&note.id)
                    .is_none_or(|(by, _)| by != model)
            };
            let recallable = MemoryFilter::recallable();
            let found = kept.matching(&recallable).filter(lacks);
            Ok(found.take(most).cloned().collect())
        })
    }

    fn keep_meaning<'a>(
        &'a self,
        id: MemoryId,
        text: &'a str,
        model: &'a str,
        meaning: Vec<f32>,
    ) -> BoxFuture<'a, Result<bool, StoreFailed>> {
        Box::pin(async move {
            let mut kept = self.kept()?;
            let same = kept
                .notes
                .iter()
                .any(|note| note.id == id && note.text == text);
            if same {
                kept.meanings.insert(id, (model.to_owned(), meaning));
            }
            Ok(same)
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::FakeClock;
    use crate::conformance;

    #[tokio::test]
    async fn notes_in_memory_pass_the_conformance_suite() {
        let store = InMemoryMemories::new(Arc::new(FakeClock::new(1_000)));
        conformance::memory_store_conformance(&store).await;
        conformance::memory_search_conformance(&store, &store, 8).await;
    }
}
