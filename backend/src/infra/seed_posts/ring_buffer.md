A log you only ever read the tail of does not need to keep everything. It needs a queue of fixed size that quietly forgets its oldest entry when a new one arrives. That is a ring buffer, and it is small enough to read in one sitting: three source files, one `mod` line per file, and a `main` that pushes ten requests into a ring that holds four.

Below is the whole project. Press **Next** to be walked through it, open any file from the list, or press **Run** to compile and run it in a sandbox. The compiler prints a warning on purpose; click the file name in it.

:::codebase "ring-log"
```toml filename="Cargo.toml"
[package]
name = "ring-log"
version = "0.1.0"
edition = "2024"

[dependencies]
```

````markdown filename="README.md"
# ring-log

Keeps the last N log lines in memory and tells you how many it forgot.

```text
$ rustc --edition 2024 src/main.rs && ./main
```

Run it with `rustc`, not `cargo`: the sandbox has no network, so `Cargo.toml` is only here for show.
````

```rust filename="src/main.rs" run="true"
mod ring;
mod stats;

use ring::Ring;
use stats::Stats;

fn main() {
    let mut recent = Ring::with_capacity(4);
    let mut stats = Stats::default();

    for request in 1..=10 {
        let evicted = recent.push(format!("request {request}"));
        stats.record_push(evicted.is_some());
        if let Some(forgotten) = evicted {
            println!("forgot {forgotten}");
        }
    }

    let kept: Vec<&String> = recent.iter().collect();
    println!("kept {} of {}: {kept:?}", recent.len(), stats.pushed);
    println!("kept ratio {:.2}", stats.kept_ratio());
}
```

```rust filename="src/ring.rs" ins="29-40"
//! A fixed-size queue that drops its oldest item when it is full.

pub struct Ring<T> {
    slots: Vec<Option<T>>,
    head: usize,
    len: usize,
}

impl<T> Ring<T> {
    pub fn with_capacity(capacity: usize) -> Self {
        assert!(capacity > 0, "a ring needs room for at least one item");
        let mut slots = Vec::with_capacity(capacity);
        slots.resize_with(capacity, || None);
        Ring { slots, head: 0, len: 0 }
    }

    pub fn len(&self) -> usize {
        self.len
    }

    pub fn is_empty(&self) -> bool {
        self.len == 0
    }

    pub fn capacity(&self) -> usize {
        self.slots.len()
    }

    /// Adds an item. When the ring is full, the oldest item makes room and is returned.
    pub fn push(&mut self, item: T) -> Option<T> {
        if self.len == self.capacity() {
            let oldest = self.slots[self.head].replace(item);
            self.head = (self.head + 1) % self.capacity();
            return oldest;
        }
        let tail = (self.head + self.len) % self.capacity();
        self.slots[tail] = Some(item);
        self.len += 1;
        None
    }

    pub fn pop(&mut self) -> Option<T> {
        if self.is_empty() {
            return None;
        }
        let oldest = self.slots[self.head].take();
        self.head = (self.head + 1) % self.capacity();
        self.len -= 1;
        oldest
    }

    /// Oldest first.
    pub fn iter(&self) -> impl Iterator<Item = &T> {
        (0..self.len).filter_map(|offset| self.slots[(self.head + offset) % self.capacity()].as_ref())
    }
}
```

```rust filename="src/stats.rs"
//! Counts what the ring has seen, so a run can say how much it forgot.

#[derive(Default)]
pub struct Stats {
    pub pushed: u64,
    pub dropped: u64,
}

impl Stats {
    pub fn record_push(&mut self, evicted: bool) {
        self.pushed += 1;
        if evicted {
            self.dropped += 1;
        }
    }

    pub fn kept_ratio(&self) -> f64 {
        if self.pushed == 0 {
            return 1.0;
        }
        (self.pushed - self.dropped) as f64 / self.pushed as f64
    }
}
```

:::step src/ring.rs 3-7
A ring is a `Vec` of slots, the index of the oldest item (`head`), and how many slots are in use (`len`). Nothing is allocated after construction, which is the point.
:::
:::step src/ring.rs 30-40
Push has two cases. When the ring is full, the oldest slot is overwritten and `head` moves on, so the item that was pushed out comes back to the caller. Otherwise the item goes in the first free slot after the last one.
:::
:::step src/ring.rs 42-50
Pop is the mirror image: take the item at `head` and move `head` forward. The modulo is what makes the slots a ring instead of a line.
:::
:::step src/stats.rs 10-15
The ring cannot tell you how much it has forgotten, so `Stats` counts it. `push` returned the evicted item, which is all this needs.
:::
:::step src/main.rs 11-17
Ten pushes into a ring of four: the first four fit, the other six each push one out. Each `forgot` line in the output is the item that `push` handed back.
:::
:::

## Why `head` and `len`, not `head` and `tail`

With a `head` and a `tail` index, an empty ring and a full ring look the same: both have `head == tail`. The usual fixes are to waste one slot or to keep a flag. Keeping `len` costs one `usize` and makes both questions trivial: empty is `len == 0`, full is `len == capacity`. The tail is then derived, in one place, inside `push`.

## What to try

Run it, then change the capacity in `main.rs` to 10 and run it again: nothing is forgotten, and the kept ratio is `1.00`. Change `1..=10` to `1..=1000` and the output is still four kept items. That is the whole contract.
