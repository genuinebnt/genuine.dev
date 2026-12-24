An LRU cache is four sentences of English. Keep the *k* most recently used entries. On a
hit, mark that entry newest. On a miss with room to spare, insert it as newest. On a miss
without room, evict the oldest and insert. There are a thousand posts that stop there,
paste sixty lines of code, and call it a data structures tutorial.

This isn't that, because the algorithm was never the hard part. The hard part is that the
data structure the algorithm implies — a doubly linked list, where every node points at its
neighbour and its neighbour points back — is the single structure Rust is worst at
expressing. Every node would need two owners. So the real question isn't "how do you write
an LRU," it's **what do you build when the language rejects the obvious shape**, what
you're trading away when you do, and which of the resulting bugs will fail loudly versus
quietly ruin your hit rate for six months.

:::meta-pills
Language | Rust
Structure | arena + HashMap
Unsafe | none
Series | part 1 of the cache policies
:::

That's the first post in this series. The later ones — ARC, LFU, CLOCK, W-TinyLFU — are
about the *policy* question: given that you can only keep *k* things, which *k*? This one
is about the mechanics underneath all of them, because every policy in the series reuses
some version of the machinery built here.

:::grid
:::gitem Hit
Mark the entry newest.
:::
:::gitem Miss with room
Insert it as newest.
:::
:::gitem Miss without room
Evict the oldest, then insert.
:::
:::gitem The catch
Recency order is a doubly linked list.
:::
:::

:::callout info "What you're getting"
A complete, working, tested arena-backed LRU — but the running commentary is the point.
Where the borrow checker pushed back, what it was actually objecting to, which fixes are
principled and which are bribes, and the three bugs that don't crash.
:::

:::section ownership and layout
:::

## Part 1 — The structure

### The shape that compiles and still loses

The direct translation of the textbook diagram is `Rc<RefCell<Node>>`: shared ownership,
interior mutability, done by lunch.

```rust filename="the-obvious-version.rs"
struct Node<K, V> {
    key: K,
    value: V,
    prev: Option<Rc<RefCell<Node<K, V>>>>,
    next: Option<Rc<RefCell<Node<K, V>>>>,
}
```

This compiles. It is also three separate bad deals at once, and only the first one is
famous.

:::signals
:::signal Runtime borrows
The aliasing rule is still there, checked while the program runs.
:::
:::signal Leaked cycles
Strong links in both directions never reach a count of zero.
:::
:::signal Cold memory
One allocation per node, and a pointer chase per hop.
:::
:::

**The borrow checker moved to runtime.** `RefCell` doesn't remove the aliasing rule, it
defers it to a runtime check that panics instead of failing to compile. Detaching a node
touches its `prev`, its `next`, and the node itself — three `borrow_mut()` calls alive
simultaneously. Now consider a circular list with a sentinel and a single entry, where that node's `prev`
and its `next` are *the same node*. Borrow it twice and you don't get a compile error, you get
`already mutably borrowed: BorrowMutError` at whatever hour your traffic first produces a
cache that holds exactly one entry.

**The cycles leak.** `prev` and `next` are mutual strong references: A keeps B alive, B
keeps A alive, the refcount never reaches zero, and the whole list leaks when the cache
drops. The fix is `Weak` in one direction — and then remembering, in every method you ever
write, which direction is the weak one and calling `.upgrade()` there forever.

**The layout is hostile.** Every node is an independent heap allocation, scattered wherever
the allocator felt like putting it. You are building a cache *because* you care about
speed, and you've guaranteed a pointer chase into cold memory for every hop. On a modern
machine an L1 hit is a few cycles and a main-memory hit is a few hundred; a linked list of
individually-allocated nodes is a machine for converting the former into the latter.

:::diagram "Scattered nodes with mutual strong links, against one contiguous arena"
<svg viewBox="0 0 640 248" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Scattered Rc nodes compared with an arena">
<defs><marker id="lrufig1-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="20" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">Rc&lt;RefCell&lt;Node&gt;&gt;: one allocation each</text>
<rect x="40" y="40" width="76" height="36" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.2"/>
<text x="78" y="63" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">node A</text>
<rect x="210" y="100" width="76" height="36" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.2"/>
<text x="248" y="123" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">node B</text>
<rect x="90" y="170" width="76" height="36" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.2"/>
<text x="128" y="193" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">node C</text>
<path d="M118 64 L208 110" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#lrufig1-a)" marker-start="url(#lrufig1-a)"/>
<path d="M208 130 L140 168" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#lrufig1-a)" marker-start="url(#lrufig1-a)"/>
<text x="370" y="20" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">Arena: one Vec owns all</text>
<rect x="370" y="90" width="78" height="56" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2"/>
<text x="409" y="114" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">node A</text>
<text x="409" y="134" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">slot 0</text>
<rect x="452" y="90" width="78" height="56" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2"/>
<text x="491" y="114" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">node B</text>
<text x="491" y="134" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">slot 1</text>
<rect x="534" y="90" width="78" height="56" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2"/>
<text x="573" y="114" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">node C</text>
<text x="573" y="134" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">slot 2</text>
<text x="493" y="176" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11.5">links are indices, side by side</text>
<text x="180" y="232" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11.5">strong both ways: nothing is ever freed</text>
<line x1="340" y1="12" x2="340" y2="236" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
</svg>
:::

:::callout ⚠ "The tell"
When a Rust design needs `RefCell` in every method, that's usually not the language being
awkward. It's the language declining to pretend you have a clear ownership story when you
don't. `RefCell` is the right tool when sharing is genuinely dynamic and rare. It is the
wrong tool when you reach for it because you couldn't answer "who owns this?"
:::

### Indices are pointers the borrow checker can't see

The alternative is an arena. One `Vec` owns every node. Links become `usize` indices into
that `Vec`, and a free list tracks which slots are reusable.

:::mermaid
graph LR
  M[store: HashMap K to usize] -->|index| A[arena: Vec of slots]
  F[free_slots: Vec of usize] -->|reusable index| A
  H[mru index] --> A
  T[lru index] --> A
:::

```rust filename="lru.rs"
use std::collections::HashMap;
use std::fmt::Debug;
use std::hash::Hash;

#[derive(Debug, Clone)]
struct Node<K, V> {
    key: K,
    value: V,
    prev: Option<usize>,
    next: Option<usize>,
}

#[derive(Debug, Clone)]
pub struct Lru<K, V> {
    arena: Vec<Option<Node<K, V>>>,
    free_slots: Vec<usize>,
    store: HashMap<K, usize>,
    capacity: usize,
    mru: Option<usize>,
    lru: Option<usize>,
}
```

Ownership is now trivial: the `Vec` owns every node, and no node owns anything. One
allocation instead of *k*. Contiguous memory. No cycles, so no leak. No `Rc`, so no
refcount traffic. No `RefCell`, so no runtime borrow panic is even representable.

Be honest about the trade, though, because most write-ups aren't. You did not defeat the
borrow checker — you **hid the pointers from it**. A `usize` carries none of the guarantees
a `&mut` carries. Nothing stops you from holding an index to a slot that was evicted and
refilled with a different entry three operations ago, and the compiler will not say a word;
you'll read a real, valid, completely wrong value. You have swapped a class of compile-time
errors for a class of silent logic bugs.

That is a good trade *here*, for reasons worth stating explicitly rather than absorbing by
osmosis: the structure is small, entirely private, and every index is created, used, and
destroyed inside one file you control. No index is ever handed to a caller. It becomes a
bad trade the moment those indices escape the module — at which point you want generational
indices, which is the same idea plus a counter that makes stale access detectable.

:::tabs
:::tab "Rc links"
:::concept rust "Shared ownership"
Every neighbour co-owns the node. Correctness depends on runtime borrow checks and on picking the right Weak direction.
:::
:::
:::tab "Plain indices"
:::concept perf "One owner"
The Vec owns everything and links are numbers. A stale index reads the wrong entry without complaint, so indices stay private.
:::
:::
:::tab "Generational"
:::concept rust "Checked handles"
An index plus a generation, compared on access. A handle to a reused slot is rejected, so it can safely leave the module.
:::
:::
:::

:::aside 🦀 "Ferris' hot tip"
This is the same move `slotmap`, `petgraph`, and essentially every Rust ECS makes. If you
want the escaped-index bug back under supervision, a generational index — `(index,
generation)`, with the generation bumped on every slot reuse and checked on access — buys
it back for one extra word and one extra branch.
:::

### The layout details that actually cost you

Two things about that struct are worth more than a shrug, because they're where the
"contiguous memory" win partly leaks back out.

`Option<usize>` is **16 bytes**, not 8. There's no spare bit pattern in a `usize` for the
niche optimisation to use, so the compiler adds a discriminant word. Two of them per node
means 32 bytes of links alone. Swap to `u32` indices with `u32::MAX` as the "none" sentinel
and it's 8 bytes for both, at the cost of capping capacity at four billion entries and
writing your own accessor helpers. For a cache that holds a few thousand entries, don't
bother. For one holding ten million, that's 240MB of pure overhead you just deleted.

:::diagram "Link overhead per node with usize options and with u32 sentinels"
<svg viewBox="0 0 640 160" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Byte layout of the links">
<text x="20" y="22" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">two Option&lt;usize&gt; links: 32 bytes</text>
<rect x="20" y="34" width="146" height="34" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.2"/>
<text x="93.0" y="56" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">tag 8</text>
<rect x="170" y="34" width="146" height="34" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2"/>
<text x="243.0" y="56" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">prev 8</text>
<rect x="320" y="34" width="146" height="34" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.2"/>
<text x="393.0" y="56" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">tag 8</text>
<rect x="470" y="34" width="146" height="34" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2"/>
<text x="543.0" y="56" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">next 8</text>
<text x="20" y="100" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">two u32 links with a sentinel: 8 bytes</text>
<rect x="20" y="112" width="71" height="34" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2"/>
<text x="55.5" y="134" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">prev 4</text>
<rect x="95" y="112" width="71" height="34" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2"/>
<text x="130.5" y="134" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">next 4</text>
<text x="180" y="134" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11.5">u32::MAX means none</text>
</svg>
:::

:::now-progress
# link bytes per node
Option<usize>, 32 B | 100 | warn
u32 pair, 8 B | 25 | acc
:::

:::math
10{,}000{,}000 \times (32 - 8)\ \text{bytes} = 240\ \text{MB}
:::

`Vec<Option<Node<K, V>>>` has the same problem one level up — the outer `Option` costs a
discriminant plus padding per slot. The alternative is `Vec<Node<K, V>>` with slots
tombstoned some other way, but then you need `Node` to be constructible in a dead state,
which usually means the fields become `Option` and you've moved the cost rather than
removed it. I kept the `Option` because "occupied or not" is genuinely the state being
modelled and `.as_mut().expect(...)` reads honestly at each use.

```rust filename="lru.rs"
impl<K, V> Lru<K, V>
where
    K: Debug + Clone + Hash + Eq,
    V: Clone,
{
    pub fn new(capacity: usize) -> Self {
        assert!(capacity > 0, "an LRU with capacity 0 is a function that discards its input");
        Self {
            arena: std::iter::repeat_with(|| None).take(capacity).collect(),
            // Reversed so `pop()` hands out 0, 1, 2… on the first fill: the initial
            // population walks the arena forward instead of backward, which is both
            // marginally friendlier to the prefetcher and much friendlier to reading
            // a debug dump.
            free_slots: (0..capacity).rev().collect(),
            store: HashMap::with_capacity(capacity),
            capacity,
            mru: None,
            lru: None,
        }
    }
}
```

That assert is not decoration. A zero-capacity cache has no valid state for the eviction
path: it must evict before every insert, but there's nothing to evict, so `self.lru` is
`None` and the code either panics somewhere less obvious or silently corrupts. Reject the
degenerate configuration at construction, where the error message can still explain itself.

:::callout success "What the arena bought"
One owner, no reference cycles, no `RefCell`. The price is that index mistakes are now logic bugs, which is what the next two parts are about.
:::

:::section three ways to get it wrong
:::

## Part 2 — The bugs

### Bug one: you cannot move a value out from behind `&mut`

The first real error shows up on the simplest path — key already exists, return the old
value, store the new one:

```rust filename="lru.rs" highlight="2,3"
if let Some(node) = self.arena[index].as_mut() {
    let old_value = node.value;     // error[E0507]: cannot move out of `node.value`
    node.value = value;             // which is behind a mutable reference
}
```

Worth understanding precisely, because the mental model generalises. `self.arena[index]` is
`Option<Node<K, V>>`; `.as_mut()` gives `Option<&mut Node<K, V>>`; the pattern binds `node`
as `&mut Node<K, V>`. Writing `mut node` in the pattern — a thing people try next — makes
the *binding* reassignable and changes nothing about ownership.

And you cannot move a non-`Copy` value out through a reference, because for the instant
between the move and the reassignment, `node.value` holds nothing. Rust never permits a
live place to sit in that state. If anything panicked between those two lines, unwinding
would run `Drop` over a field that had already been moved out — a double-free, exactly the
category of bug the language exists to eliminate. The compiler is not being pedantic; it
cannot verify that nothing happens in between, so it refuses the shape entirely.

:::mermaid
stateDiagram-v2
  Full: value holds old
  Hole: value holds nothing
  Done: value holds new
  Full --> Hole: move out (rejected)
  Full --> Done: mem replace (one step)
:::

`mem::replace` is the answer, and it's the answer *because* it is one indivisible step:

```rust filename="lru.rs"
let old_value = std::mem::replace(&mut node.value, value);
```

Old value out, new value in, no instant where the field is empty. Every alternative costs
something this doesn't:

:::matrix
| Approach | Requires | Cost |
|---|---|---|
| `mem::replace(&mut f, new)` | nothing | none — one move each way |
| `mem::take(&mut f)` | `V: Default` | constructs a default you throw away |
| field is `Option<V>`, `.take()` | changing the type everywhere | every read now unwraps |
| `let old = f.clone(); f = new;` | `V: Clone` | a full clone, per write |
:::

That last row is the one to notice. `V: Clone` is already in the bounds here, so cloning
*would* have compiled — it would have worked, passed tests, and quietly cost a deep copy of
every value on every overwrite. This is the recurring shape of Rust performance bugs: not
that the fast version is hard to write, but that the slow version compiles first.

:::callout info "The general pattern"
Any time you hold `&mut` to a struct and want a field's old contents, `mem::replace` is the
move. It comes up constantly outside caches: swapping out a buffer, taking a pending-work
queue, resetting a state machine's current state while inspecting the old one.
:::

### Bug two: the borrow you can't have

The `Entry` API is the reflex for "look up once, branch on present/absent," and here it
walks you straight into a wall:

```rust filename="lru.rs"
match self.store.entry(key) {
    Entry::Vacant(entry) => {
        if self.free_slots.is_empty() {
            let victim = self.lru.expect("a full cache has a tail");
            self.detach(victim);              // error: cannot borrow `*self` as mutable
            let evicted = self.arena[victim].take().unwrap();
            self.store.remove(&evicted.key);  // error: `self.store` is already borrowed
        }
        // ...
    }
    Entry::Occupied(entry) => { /* ... */ }
}
```

`entry` holds a mutable borrow of `self.store` for as long as it lives, and `self.store` is
part of `self`. Eviction needs to remove a *different* key from that same map, and `detach`
needs `&mut self` wholesale. Both are refused, and both refusals are correct: `Entry` exists
to hold a specific position in the map open across a decision, and you are asking to
restructure the map underneath it while it does.

:::callout danger "Two errors, one cause"
A live `Entry` is a mutable borrow of the whole map, and the map is part of `self`.
:::

This is the point where people start fighting — splitting the borrow with a helper, pulling
fields out into locals, reaching for `RefCell` to make the problem go away. All of that is
paying to keep a convenience you don't need. The fix is a retreat: copy the index out, let
the borrow die, then branch.

```rust filename="lru.rs"
pub fn insert(&mut self, key: K, value: V) -> Option<V> {
    // Hit: overwrite in place and promote. The map borrow ends on this line
    // because `Some(&index)` copies the usize out.
    if let Some(&index) = self.store.get(&key) {
        let node = self.arena[index].as_mut().expect("mapped slot is occupied");
        let old_value = std::mem::replace(&mut node.value, value);
        self.detach(index);
        self.push_front(index);
        return Some(old_value);
    }

    // Miss with no room: evict the tail first.
    if self.free_slots.is_empty() {
        let victim = self.lru.expect("a full cache always has a tail");
        self.detach(victim);
        let evicted = self.arena[victim].take().expect("tail slot is occupied");
        self.store.remove(&evicted.key);
        self.free_slots.push(victim);
    }

    let index = self.free_slots.pop().expect("a slot was just freed");
    self.arena[index] = Some(Node { key: key.clone(), value, prev: None, next: None });
    self.store.insert(key, index);
    self.push_front(index);
    None
}
```

`Some(&index)` destructures through the reference and copies the `usize`; the borrow of
`self.store` ends at the end of that expression, and everything after has clean access to
all of `self`. One extra hash lookup on the miss path versus the `Entry` version. That is
the entire cost of the retreat, and it buys code that a reader can follow top to bottom
without holding a borrow graph in their head.

Here is that miss path on a three-slot cache, one mutation at a time.

:::diagram-sequence
:::step "A full cache of three. Slot 2 is the newest entry, slot 0 the oldest."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Evicting on insert, step 1">
<defs><marker id="lruev1-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="20" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">insert("d", 4) on a full cache</text>
<rect x="40" y="68" width="170" height="72" rx="7" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="50" y="84" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">slot 0</text>
<text x="125" y="106" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "a"</text>
<text x="125" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">prev 1  next -</text>
<rect x="235" y="68" width="170" height="72" rx="7" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="245" y="84" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">slot 1</text>
<text x="320" y="106" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "b"</text>
<text x="320" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">prev 2  next 0</text>
<rect x="430" y="68" width="170" height="72" rx="7" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="440" y="84" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">slot 2</text>
<text x="515" y="106" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "c"</text>
<text x="515" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">prev -  next 1</text>
<text x="515" y="45" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">mru</text>
<path d="M515 49 L515 66" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#lruev1-a)"/>
<text x="125" y="45" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">lru</text>
<path d="M125 49 L125 66" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#lruev1-a)"/>
<text x="40" y="164" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5">store: {a:0, b:1, c:2}</text>
<text x="600" y="164" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="11.5">free_slots: []</text>
<text x="40" y="186" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">links, walked from mru:</text>
<rect x="40" y="196" width="58" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2"/>
<text x="69" y="215" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">c</text>
<path d="M101 210 L129 210" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#lruev1-a)"/>
<rect x="132" y="196" width="58" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2"/>
<text x="161" y="215" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">b</text>
<path d="M193 210 L221 210" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#lruev1-a)"/>
<rect x="224" y="196" width="58" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2"/>
<text x="253" y="215" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">a</text>
<text x="40" y="248" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11.5">a dash means None</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 318" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Evicting on insert, step 1">
<defs><marker id="lruev1-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="16" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">insert("d", 4) on a full cache</text>
<rect x="4" y="64" width="116" height="84" rx="7" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="12" y="81" fill="var(--dim)" font-family="var(--mono)" font-size="13">slot 0</text>
<text x="62" y="103" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "a"</text>
<text x="62" y="121" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">prev 1</text>
<text x="62" y="138.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">next -</text>
<rect x="128" y="64" width="116" height="84" rx="7" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="136" y="81" fill="var(--dim)" font-family="var(--mono)" font-size="13">slot 1</text>
<text x="186" y="103" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "b"</text>
<text x="186" y="121" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">prev 2</text>
<text x="186" y="138.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">next 0</text>
<rect x="252" y="64" width="116" height="84" rx="7" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="260" y="81" fill="var(--dim)" font-family="var(--mono)" font-size="13">slot 2</text>
<text x="310" y="103" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "c"</text>
<text x="310" y="121" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">prev -</text>
<text x="310" y="138.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">next 1</text>
<text x="310" y="43" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">mru</text>
<path d="M310 48 L310 62" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#lruev1-a)" />
<text x="62" y="43" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">lru</text>
<path d="M62 48 L62 62" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#lruev1-a)" />
<text x="4" y="172" fill="var(--fg)" font-family="var(--mono)" font-size="13">store: {a:0, b:1, c:2}</text>
<text x="4" y="192" fill="var(--fg)" font-family="var(--mono)" font-size="13">free_slots: []</text>
<text x="4" y="222" fill="var(--dim)" font-family="var(--mono)" font-size="13">links, walked from mru:</text>
<rect x="4" y="232" width="58" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2" />
<text x="33" y="251.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">c</text>
<path d="M65 247 L93 247" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#lruev1-a)" />
<rect x="96" y="232" width="58" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2" />
<text x="125" y="251.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">b</text>
<path d="M157 247 L185 247" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#lruev1-a)" />
<rect x="188" y="232" width="58" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2" />
<text x="217" y="251.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">a</text>
<text x="4" y="286" fill="var(--dim)" font-family="var(--mono)" font-size="13">a dash means None</text>
</svg>
:::
:::step "detach(victim): b becomes the tail. The node in slot 0 still holds its stale links."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Evicting on insert, step 2">
<defs><marker id="lruev2-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="20" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">detach(0)</text>
<rect x="40" y="68" width="170" height="72" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="50" y="84" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">slot 0</text>
<text x="125" y="106" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "a"</text>
<text x="125" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">prev 1  next -</text>
<rect x="235" y="68" width="170" height="72" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="245" y="84" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">slot 1</text>
<text x="320" y="106" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "b"</text>
<text x="320" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">prev 2  next -</text>
<rect x="430" y="68" width="170" height="72" rx="7" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="440" y="84" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">slot 2</text>
<text x="515" y="106" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "c"</text>
<text x="515" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">prev -  next 1</text>
<text x="515" y="45" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">mru</text>
<path d="M515 49 L515 66" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#lruev2-a)"/>
<text x="320" y="45" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">lru</text>
<path d="M320 49 L320 66" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#lruev2-a)"/>
<text x="40" y="164" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5">store: {a:0, b:1, c:2}</text>
<text x="600" y="164" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="11.5">free_slots: []</text>
<text x="40" y="186" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">links, walked from mru:</text>
<rect x="40" y="196" width="58" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2"/>
<text x="69" y="215" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">c</text>
<path d="M101 210 L129 210" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#lruev2-a)"/>
<rect x="132" y="196" width="58" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2"/>
<text x="161" y="215" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">b</text>
<text x="40" y="248" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11.5">slot 0 is off the list but still occupied</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 318" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Evicting on insert, step 2">
<defs><marker id="lruev2-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="16" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">detach(0)</text>
<rect x="4" y="64" width="116" height="84" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="12" y="81" fill="var(--dim)" font-family="var(--mono)" font-size="13">slot 0</text>
<text x="62" y="103" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "a"</text>
<text x="62" y="121" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">prev 1</text>
<text x="62" y="138.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">next -</text>
<rect x="128" y="64" width="116" height="84" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="136" y="81" fill="var(--dim)" font-family="var(--mono)" font-size="13">slot 1</text>
<text x="186" y="103" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "b"</text>
<text x="186" y="121" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">prev 2</text>
<text x="186" y="138.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">next -</text>
<rect x="252" y="64" width="116" height="84" rx="7" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="260" y="81" fill="var(--dim)" font-family="var(--mono)" font-size="13">slot 2</text>
<text x="310" y="103" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "c"</text>
<text x="310" y="121" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">prev -</text>
<text x="310" y="138.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">next 1</text>
<text x="310" y="43" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">mru</text>
<path d="M310 48 L310 62" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#lruev2-a)" />
<text x="186" y="43" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">lru</text>
<path d="M186 48 L186 62" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#lruev2-a)" />
<text x="4" y="172" fill="var(--fg)" font-family="var(--mono)" font-size="13">store: {a:0, b:1, c:2}</text>
<text x="4" y="192" fill="var(--fg)" font-family="var(--mono)" font-size="13">free_slots: []</text>
<text x="4" y="222" fill="var(--dim)" font-family="var(--mono)" font-size="13">links, walked from mru:</text>
<rect x="4" y="232" width="58" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2" />
<text x="33" y="251.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">c</text>
<path d="M65 247 L93 247" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#lruev2-a)" />
<rect x="96" y="232" width="58" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2" />
<text x="125" y="251.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">b</text>
<text x="4" y="286" fill="var(--dim)" font-family="var(--mono)" font-size="13">slot 0 is off the list but still occupied</text>
</svg>
:::
:::step "take() the node out, use its key to remove the map entry, and push the slot on the free list."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Evicting on insert, step 3">
<defs><marker id="lruev3-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="20" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">arena[0].take(); store.remove("a")</text>
<rect x="40" y="68" width="170" height="72" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="4 3"/>
<text x="50" y="84" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">slot 0</text>
<text x="125" y="112" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">None</text>
<rect x="235" y="68" width="170" height="72" rx="7" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="245" y="84" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">slot 1</text>
<text x="320" y="106" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "b"</text>
<text x="320" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">prev 2  next -</text>
<rect x="430" y="68" width="170" height="72" rx="7" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="440" y="84" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">slot 2</text>
<text x="515" y="106" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "c"</text>
<text x="515" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">prev -  next 1</text>
<text x="515" y="45" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">mru</text>
<path d="M515 49 L515 66" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#lruev3-a)"/>
<text x="320" y="45" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">lru</text>
<path d="M320 49 L320 66" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#lruev3-a)"/>
<text x="40" y="164" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5">store: {b:1, c:2}</text>
<text x="600" y="164" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="11.5">free_slots: [0]</text>
<text x="40" y="186" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">links, walked from mru:</text>
<rect x="40" y="196" width="58" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2"/>
<text x="69" y="215" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">c</text>
<path d="M101 210 L129 210" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#lruev3-a)"/>
<rect x="132" y="196" width="58" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2"/>
<text x="161" y="215" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">b</text>
<text x="40" y="248" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11.5">this is why the node stores the key</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 318" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Evicting on insert, step 3">
<defs><marker id="lruev3-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="16" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">arena[0].take(); store.remove("a")</text>
<rect x="4" y="64" width="116" height="84" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="4 3" />
<text x="12" y="81" fill="var(--dim)" font-family="var(--mono)" font-size="13">slot 0</text>
<text x="62" y="112" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">None</text>
<rect x="128" y="64" width="116" height="84" rx="7" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="136" y="81" fill="var(--dim)" font-family="var(--mono)" font-size="13">slot 1</text>
<text x="186" y="103" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "b"</text>
<text x="186" y="121" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">prev 2</text>
<text x="186" y="138.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">next -</text>
<rect x="252" y="64" width="116" height="84" rx="7" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="260" y="81" fill="var(--dim)" font-family="var(--mono)" font-size="13">slot 2</text>
<text x="310" y="103" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "c"</text>
<text x="310" y="121" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">prev -</text>
<text x="310" y="138.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">next 1</text>
<text x="310" y="43" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">mru</text>
<path d="M310 48 L310 62" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#lruev3-a)" />
<text x="186" y="43" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">lru</text>
<path d="M186 48 L186 62" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#lruev3-a)" />
<text x="4" y="172" fill="var(--fg)" font-family="var(--mono)" font-size="13">store: {b:1, c:2}</text>
<text x="4" y="192" fill="var(--fg)" font-family="var(--mono)" font-size="13">free_slots: [0]</text>
<text x="4" y="222" fill="var(--dim)" font-family="var(--mono)" font-size="13">links, walked from mru:</text>
<rect x="4" y="232" width="58" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2" />
<text x="33" y="251.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">c</text>
<path d="M65 247 L93 247" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#lruev3-a)" />
<rect x="96" y="232" width="58" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2" />
<text x="125" y="251.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">b</text>
<text x="4" y="286" fill="var(--dim)" font-family="var(--mono)" font-size="13">this is why the node stores the key</text>
</svg>
:::
:::step "Pop the freed slot, write the new node with no links, and register it in the map."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Evicting on insert, step 4">
<defs><marker id="lruev4-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="20" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">index = free_slots.pop()</text>
<rect x="40" y="68" width="170" height="72" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="50" y="84" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">slot 0</text>
<text x="125" y="106" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "d"</text>
<text x="125" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">prev -  next -</text>
<rect x="235" y="68" width="170" height="72" rx="7" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="245" y="84" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">slot 1</text>
<text x="320" y="106" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "b"</text>
<text x="320" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">prev 2  next -</text>
<rect x="430" y="68" width="170" height="72" rx="7" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="440" y="84" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">slot 2</text>
<text x="515" y="106" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "c"</text>
<text x="515" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">prev -  next 1</text>
<text x="515" y="45" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">mru</text>
<path d="M515 49 L515 66" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#lruev4-a)"/>
<text x="320" y="45" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">lru</text>
<path d="M320 49 L320 66" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#lruev4-a)"/>
<text x="40" y="164" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5">store: {b:1, c:2, d:0}</text>
<text x="600" y="164" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="11.5">free_slots: []</text>
<text x="40" y="186" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">links, walked from mru:</text>
<rect x="40" y="196" width="58" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2"/>
<text x="69" y="215" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">c</text>
<path d="M101 210 L129 210" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#lruev4-a)"/>
<rect x="132" y="196" width="58" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2"/>
<text x="161" y="215" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">b</text>
<text x="40" y="248" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11.5">d is in the map and the arena, not yet in the list</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 318" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Evicting on insert, step 4">
<defs><marker id="lruev4-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="16" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">index = free_slots.pop()</text>
<rect x="4" y="64" width="116" height="84" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="12" y="81" fill="var(--dim)" font-family="var(--mono)" font-size="13">slot 0</text>
<text x="62" y="103" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "d"</text>
<text x="62" y="121" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">prev -</text>
<text x="62" y="138.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">next -</text>
<rect x="128" y="64" width="116" height="84" rx="7" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="136" y="81" fill="var(--dim)" font-family="var(--mono)" font-size="13">slot 1</text>
<text x="186" y="103" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "b"</text>
<text x="186" y="121" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">prev 2</text>
<text x="186" y="138.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">next -</text>
<rect x="252" y="64" width="116" height="84" rx="7" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="260" y="81" fill="var(--dim)" font-family="var(--mono)" font-size="13">slot 2</text>
<text x="310" y="103" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "c"</text>
<text x="310" y="121" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">prev -</text>
<text x="310" y="138.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">next 1</text>
<text x="310" y="43" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">mru</text>
<path d="M310 48 L310 62" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#lruev4-a)" />
<text x="186" y="43" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">lru</text>
<path d="M186 48 L186 62" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#lruev4-a)" />
<text x="4" y="172" fill="var(--fg)" font-family="var(--mono)" font-size="13">store: {b:1, c:2, d:0}</text>
<text x="4" y="192" fill="var(--fg)" font-family="var(--mono)" font-size="13">free_slots: []</text>
<text x="4" y="222" fill="var(--dim)" font-family="var(--mono)" font-size="13">links, walked from mru:</text>
<rect x="4" y="232" width="58" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2" />
<text x="33" y="251.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">c</text>
<path d="M65 247 L93 247" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#lruev4-a)" />
<rect x="96" y="232" width="58" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2" />
<text x="125" y="251.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">b</text>
<text x="4" y="286" fill="var(--dim)" font-family="var(--mono)" font-size="13">d is in the map and the</text>
<text x="4" y="303.6" fill="var(--dim)" font-family="var(--mono)" font-size="13">arena, not yet in the list</text>
</svg>
:::
:::step "push_front(0): d points at the old head, the old head points back, and mru moves."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Evicting on insert, step 5">
<defs><marker id="lruev5-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="20" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">push_front(0)</text>
<rect x="40" y="68" width="170" height="72" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="50" y="84" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">slot 0</text>
<text x="125" y="106" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "d"</text>
<text x="125" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">prev -  next 2</text>
<rect x="235" y="68" width="170" height="72" rx="7" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="245" y="84" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">slot 1</text>
<text x="320" y="106" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "b"</text>
<text x="320" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">prev 2  next -</text>
<rect x="430" y="68" width="170" height="72" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="440" y="84" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">slot 2</text>
<text x="515" y="106" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "c"</text>
<text x="515" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">prev 0  next 1</text>
<text x="125" y="45" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">mru</text>
<path d="M125 49 L125 66" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#lruev5-a)"/>
<text x="320" y="45" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">lru</text>
<path d="M320 49 L320 66" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#lruev5-a)"/>
<text x="40" y="164" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5">store: {b:1, c:2, d:0}</text>
<text x="600" y="164" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="11.5">free_slots: []</text>
<text x="40" y="186" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">links, walked from mru:</text>
<rect x="40" y="196" width="58" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2"/>
<text x="69" y="215" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">d</text>
<path d="M101 210 L129 210" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#lruev5-a)"/>
<rect x="132" y="196" width="58" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2"/>
<text x="161" y="215" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">c</text>
<path d="M193 210 L221 210" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#lruev5-a)"/>
<rect x="224" y="196" width="58" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2"/>
<text x="253" y="215" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">b</text>
<text x="40" y="248" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11.5">no allocation in the arena, no search: just index writes</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 318" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Evicting on insert, step 5">
<defs><marker id="lruev5-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="16" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">push_front(0)</text>
<rect x="4" y="64" width="116" height="84" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="12" y="81" fill="var(--dim)" font-family="var(--mono)" font-size="13">slot 0</text>
<text x="62" y="103" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "d"</text>
<text x="62" y="121" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">prev -</text>
<text x="62" y="138.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">next 2</text>
<rect x="128" y="64" width="116" height="84" rx="7" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="136" y="81" fill="var(--dim)" font-family="var(--mono)" font-size="13">slot 1</text>
<text x="186" y="103" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "b"</text>
<text x="186" y="121" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">prev 2</text>
<text x="186" y="138.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">next -</text>
<rect x="252" y="64" width="116" height="84" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="260" y="81" fill="var(--dim)" font-family="var(--mono)" font-size="13">slot 2</text>
<text x="310" y="103" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "c"</text>
<text x="310" y="121" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">prev 0</text>
<text x="310" y="138.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">next 1</text>
<text x="62" y="43" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">mru</text>
<path d="M62 48 L62 62" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#lruev5-a)" />
<text x="186" y="43" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">lru</text>
<path d="M186 48 L186 62" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#lruev5-a)" />
<text x="4" y="172" fill="var(--fg)" font-family="var(--mono)" font-size="13">store: {b:1, c:2, d:0}</text>
<text x="4" y="192" fill="var(--fg)" font-family="var(--mono)" font-size="13">free_slots: []</text>
<text x="4" y="222" fill="var(--dim)" font-family="var(--mono)" font-size="13">links, walked from mru:</text>
<rect x="4" y="232" width="58" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2" />
<text x="33" y="251.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">d</text>
<path d="M65 247 L93 247" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#lruev5-a)" />
<rect x="96" y="232" width="58" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2" />
<text x="125" y="251.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">c</text>
<path d="M157 247 L185 247" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#lruev5-a)" />
<rect x="188" y="232" width="58" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2" />
<text x="217" y="251.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">b</text>
<text x="4" y="286" fill="var(--dim)" font-family="var(--mono)" font-size="13">no allocation in the arena,</text>
<text x="4" y="303.6" fill="var(--dim)" font-family="var(--mono)" font-size="13">no search: just index writes</text>
</svg>
:::
:::

:::mermaid
graph TD
  I[insert key value] --> Q{key in store?}
  Q -->|yes| R[replace value, detach, push_front]
  Q -->|no| S{free slot?}
  S -->|no| E[evict tail]
  S -->|yes| P[pop slot]
  E --> P
  P --> W[write node, map key, push_front]
:::

:::aside 🦀 "Ferris' hot tip"
`Entry` is genuinely great when the branch stays *inside* the map — insert-or-increment,
insert-or-push. It stops being the right tool the moment either arm needs to touch
something else the map is part of. Recognising that boundary early saves a lot of thrashing.
:::

### Why the node stores the key twice

That `key.clone()` deserves scrutiny, because the key now lives in two places: once in the
`HashMap`, once in the `Node`. That's real duplication, and for `String` keys it's a real
allocation per insert.

It's there because **eviction runs backwards**. Every other operation goes key → index. But
eviction starts from `self.lru`, an *index*, and must remove the corresponding entry from
the map — which needs the key. Without a key on the node, you'd be scanning the entire map
for the entry whose value equals `victim`: O(n) on the one path that has to stay O(1),
turning the cache's worst operation into its worst operation by a much wider margin.

The ways out, in increasing order of how much you have to swallow:

:::accordion 1 "Store the key once" "in increasing order of how much you have to swallow" amber open
:::decision Rc<K> in both places
The key is stored once, refcounted twice. Costs an indirection on every hash and comparison, plus refcount traffic.
:::
:::decision Store only the hash in the node
Then look up via hashbrown's raw entry API to find the map slot by hash and confirm by comparing against the arena's copy. This is fast and correct, and it drags an unsafe-adjacent API into an otherwise plain module.
:::
:::decision Self-referential keys
What the lru crate actually does: the map's keys are KeyRef wrappers holding raw pointers into the nodes, so the key exists exactly once and the map borrows it. It's the right answer for a library that will be depended on by thousands of crates and can afford to audit a hundred lines of unsafe once. It is emphatically not the right answer for the LRU inside your service.
:::
:::

Cloning the key is the correct default. It's one clone on the insert path only — never on
the read path, which is the one that actually runs constantly. Reach for a cleverer option
when a profile says the key clone is your problem, and not one minute earlier.

### Bug three: the one that doesn't crash

The list surgery splits into two operations, and the split is load-bearing. A hit needs
both — unlink from the middle, relink at the front. A fresh insert needs only the second.
Fusing them into one `promote()` seems tidier right up until the fresh-insert path calls it
on a node with garbage links.

:::cards
:::card blue "detach" "owns: unlinking"
- hit
- eviction
Repairs both neighbours and both list ends.
:::
:::card teal "push_front" "owns: linking at the head"
- hit
- fresh insert
Sets the new head, and the tail if the list was empty.
:::
:::

```rust filename="lru.rs"
/// Unlinks `index` from the list, repairing its neighbours and the list ends.
/// Leaves `arena[index]` occupied and its own links stale — the caller either
/// re-links it (`push_front`) or takes the node out entirely (eviction).
fn detach(&mut self, index: usize) {
    let (prev, next) = {
        let node = self.arena[index].as_ref().expect("detaching an occupied slot");
        (node.prev, node.next)
    };

    match prev {
        Some(p) => self.arena[p].as_mut().expect("linked slot is occupied").next = next,
        None => self.mru = next,   // it was the head
    }
    match next {
        Some(n) => self.arena[n].as_mut().expect("linked slot is occupied").prev = prev,
        None => self.lru = prev,   // it was the tail
    }
}
```

The two `None` arms are the entire bug, and they are the reason this section exists.
`prev == None` means this node *was* the head, so `self.mru` has to move. `next == None`
means it was the tail, so `self.lru` moves. Omit them — and it's easy to, because the
`Some` arms are the ones you're thinking about while writing — and **nothing crashes**.

Nothing even misbehaves at first. Hits still hit. Values are still correct. `insert` and
`get` both return exactly what your unit tests assert. What's happened is that `self.mru`
now points at a slot that will eventually be recycled into an unrelated entry, and some
eviction, minutes or days later, throws away the wrong key. The symptom is a hit rate a few
points below where it should be. Nobody notices a few points. That's a bug that lives in
production for a year.

Forget just the tail arm and the damage looks like this.

:::diagram-sequence
:::step "The same full cache. This time detach is missing its arm for next == None."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The missing None arm, step 1">
<defs><marker id="lrubg1-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="20" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">bug: no None => self.lru = prev arm</text>
<rect x="40" y="68" width="170" height="72" rx="7" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="50" y="84" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">slot 0</text>
<text x="125" y="106" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "a"</text>
<text x="125" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">prev 1  next -</text>
<rect x="235" y="68" width="170" height="72" rx="7" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="245" y="84" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">slot 1</text>
<text x="320" y="106" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "b"</text>
<text x="320" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">prev 2  next 0</text>
<rect x="430" y="68" width="170" height="72" rx="7" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="440" y="84" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">slot 2</text>
<text x="515" y="106" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "c"</text>
<text x="515" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">prev -  next 1</text>
<text x="515" y="45" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">mru</text>
<path d="M515 49 L515 66" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#lrubg1-a)"/>
<text x="125" y="45" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">lru</text>
<path d="M125 49 L125 66" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#lrubg1-a)"/>
<text x="40" y="164" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5">store: {a:0, b:1, c:2}</text>
<text x="600" y="164" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="11.5">free_slots: []</text>
<text x="40" y="186" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">links, walked from mru:</text>
<rect x="40" y="196" width="58" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2"/>
<text x="69" y="215" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">c</text>
<path d="M101 210 L129 210" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#lrubg1-a)"/>
<rect x="132" y="196" width="58" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2"/>
<text x="161" y="215" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">b</text>
<path d="M193 210 L221 210" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#lrubg1-a)"/>
<rect x="224" y="196" width="58" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2"/>
<text x="253" y="215" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">a</text>
<text x="40" y="248" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11.5">everything is still consistent</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 318" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The missing None arm, step 1">
<defs><marker id="lrubg1-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="16" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">bug: no None =&gt; self.lru = prev arm</text>
<rect x="4" y="64" width="116" height="84" rx="7" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="12" y="81" fill="var(--dim)" font-family="var(--mono)" font-size="13">slot 0</text>
<text x="62" y="103" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "a"</text>
<text x="62" y="121" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">prev 1</text>
<text x="62" y="138.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">next -</text>
<rect x="128" y="64" width="116" height="84" rx="7" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="136" y="81" fill="var(--dim)" font-family="var(--mono)" font-size="13">slot 1</text>
<text x="186" y="103" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "b"</text>
<text x="186" y="121" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">prev 2</text>
<text x="186" y="138.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">next 0</text>
<rect x="252" y="64" width="116" height="84" rx="7" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="260" y="81" fill="var(--dim)" font-family="var(--mono)" font-size="13">slot 2</text>
<text x="310" y="103" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "c"</text>
<text x="310" y="121" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">prev -</text>
<text x="310" y="138.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">next 1</text>
<text x="310" y="43" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">mru</text>
<path d="M310 48 L310 62" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#lrubg1-a)" />
<text x="62" y="43" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">lru</text>
<path d="M62 48 L62 62" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#lrubg1-a)" />
<text x="4" y="172" fill="var(--fg)" font-family="var(--mono)" font-size="13">store: {a:0, b:1, c:2}</text>
<text x="4" y="192" fill="var(--fg)" font-family="var(--mono)" font-size="13">free_slots: []</text>
<text x="4" y="222" fill="var(--dim)" font-family="var(--mono)" font-size="13">links, walked from mru:</text>
<rect x="4" y="232" width="58" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2" />
<text x="33" y="251.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">c</text>
<path d="M65 247 L93 247" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#lrubg1-a)" />
<rect x="96" y="232" width="58" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2" />
<text x="125" y="251.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">b</text>
<path d="M157 247 L185 247" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#lrubg1-a)" />
<rect x="188" y="232" width="58" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2" />
<text x="217" y="251.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">a</text>
<text x="4" y="286" fill="var(--dim)" font-family="var(--mono)" font-size="13">everything is still consistent</text>
</svg>
:::
:::step "get('a') detaches the tail. b.next is repaired, but lru is left pointing at slot 0."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The missing None arm, step 2">
<defs><marker id="lrubg2-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="20" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">get("a"): detach(0)</text>
<rect x="40" y="68" width="170" height="72" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="50" y="84" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">slot 0</text>
<text x="125" y="106" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "a"</text>
<text x="125" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">prev 1  next -</text>
<rect x="235" y="68" width="170" height="72" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="245" y="84" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">slot 1</text>
<text x="320" y="106" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "b"</text>
<text x="320" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">prev 2  next -</text>
<rect x="430" y="68" width="170" height="72" rx="7" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="440" y="84" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">slot 2</text>
<text x="515" y="106" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "c"</text>
<text x="515" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">prev -  next 1</text>
<text x="515" y="45" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">mru</text>
<path d="M515 49 L515 66" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#lrubg2-a)"/>
<text x="125" y="45" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">lru</text>
<path d="M125 49 L125 66" fill="none" stroke="var(--fnc)" stroke-width="1.5" marker-end="url(#lrubg2-a)"/>
<text x="40" y="164" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5">store: {a:0, b:1, c:2}</text>
<text x="600" y="164" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="11.5">free_slots: []</text>
<text x="40" y="186" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">links, walked from mru:</text>
<rect x="40" y="196" width="58" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2"/>
<text x="69" y="215" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">c</text>
<path d="M101 210 L129 210" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#lrubg2-a)"/>
<rect x="132" y="196" width="58" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2"/>
<text x="161" y="215" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">b</text>
<text x="40" y="248" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11.5">lru should be 1 now</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 318" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The missing None arm, step 2">
<defs><marker id="lrubg2-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="16" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">get("a"): detach(0)</text>
<rect x="4" y="64" width="116" height="84" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="12" y="81" fill="var(--dim)" font-family="var(--mono)" font-size="13">slot 0</text>
<text x="62" y="103" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "a"</text>
<text x="62" y="121" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">prev 1</text>
<text x="62" y="138.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">next -</text>
<rect x="128" y="64" width="116" height="84" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="136" y="81" fill="var(--dim)" font-family="var(--mono)" font-size="13">slot 1</text>
<text x="186" y="103" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "b"</text>
<text x="186" y="121" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">prev 2</text>
<text x="186" y="138.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">next -</text>
<rect x="252" y="64" width="116" height="84" rx="7" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="260" y="81" fill="var(--dim)" font-family="var(--mono)" font-size="13">slot 2</text>
<text x="310" y="103" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "c"</text>
<text x="310" y="121" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">prev -</text>
<text x="310" y="138.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">next 1</text>
<text x="310" y="43" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">mru</text>
<path d="M310 48 L310 62" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#lrubg2-a)" />
<text x="62" y="43" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">lru</text>
<path d="M62 48 L62 62" fill="none" stroke="var(--fnc)" stroke-width="1.5" marker-end="url(#lrubg2-a)" />
<text x="4" y="172" fill="var(--fg)" font-family="var(--mono)" font-size="13">store: {a:0, b:1, c:2}</text>
<text x="4" y="192" fill="var(--fg)" font-family="var(--mono)" font-size="13">free_slots: []</text>
<text x="4" y="222" fill="var(--dim)" font-family="var(--mono)" font-size="13">links, walked from mru:</text>
<rect x="4" y="232" width="58" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2" />
<text x="33" y="251.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">c</text>
<path d="M65 247 L93 247" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#lrubg2-a)" />
<rect x="96" y="232" width="58" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2" />
<text x="125" y="251.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">b</text>
<text x="4" y="286" fill="var(--dim)" font-family="var(--mono)" font-size="13">lru should be 1 now</text>
</svg>
:::
:::step "push_front(0) makes a the head. mru and lru both name slot 0 in a list of three."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The missing None arm, step 3">
<defs><marker id="lrubg3-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="20" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">push_front(0)</text>
<rect x="40" y="68" width="170" height="72" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="50" y="84" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">slot 0</text>
<text x="125" y="106" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "a"</text>
<text x="125" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">prev -  next 2</text>
<rect x="235" y="68" width="170" height="72" rx="7" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="245" y="84" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">slot 1</text>
<text x="320" y="106" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "b"</text>
<text x="320" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">prev 2  next -</text>
<rect x="430" y="68" width="170" height="72" rx="7" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="440" y="84" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">slot 2</text>
<text x="515" y="106" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "c"</text>
<text x="515" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">prev 0  next 1</text>
<text x="95" y="45" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">mru</text>
<path d="M95 49 L95 66" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#lrubg3-a)"/>
<text x="155" y="45" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">lru</text>
<path d="M155 49 L155 66" fill="none" stroke="var(--fnc)" stroke-width="1.5" marker-end="url(#lrubg3-a)"/>
<text x="40" y="164" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5">store: {a:0, b:1, c:2}</text>
<text x="600" y="164" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="11.5">free_slots: []</text>
<text x="40" y="186" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">links, walked from mru:</text>
<rect x="40" y="196" width="58" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2"/>
<text x="69" y="215" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">a</text>
<path d="M101 210 L129 210" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#lrubg3-a)"/>
<rect x="132" y="196" width="58" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2"/>
<text x="161" y="215" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">c</text>
<path d="M193 210 L221 210" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#lrubg3-a)"/>
<rect x="224" y="196" width="58" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2"/>
<text x="253" y="215" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">b</text>
<text x="40" y="248" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11.5">get returned the right value; no test on values fails</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 318" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The missing None arm, step 3">
<defs><marker id="lrubg3-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="16" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">push_front(0)</text>
<rect x="4" y="64" width="116" height="84" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="12" y="81" fill="var(--dim)" font-family="var(--mono)" font-size="13">slot 0</text>
<text x="62" y="103" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "a"</text>
<text x="62" y="121" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">prev -</text>
<text x="62" y="138.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">next 2</text>
<rect x="128" y="64" width="116" height="84" rx="7" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="136" y="81" fill="var(--dim)" font-family="var(--mono)" font-size="13">slot 1</text>
<text x="186" y="103" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "b"</text>
<text x="186" y="121" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">prev 2</text>
<text x="186" y="138.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">next -</text>
<rect x="252" y="64" width="116" height="84" rx="7" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="260" y="81" fill="var(--dim)" font-family="var(--mono)" font-size="13">slot 2</text>
<text x="310" y="103" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "c"</text>
<text x="310" y="121" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">prev 0</text>
<text x="310" y="138.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">next 1</text>
<text x="40" y="43" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">mru</text>
<path d="M40 48 L40 62" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#lrubg3-a)" />
<text x="84" y="43" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">lru</text>
<path d="M84 48 L84 62" fill="none" stroke="var(--fnc)" stroke-width="1.5" marker-end="url(#lrubg3-a)" />
<text x="4" y="172" fill="var(--fg)" font-family="var(--mono)" font-size="13">store: {a:0, b:1, c:2}</text>
<text x="4" y="192" fill="var(--fg)" font-family="var(--mono)" font-size="13">free_slots: []</text>
<text x="4" y="222" fill="var(--dim)" font-family="var(--mono)" font-size="13">links, walked from mru:</text>
<rect x="4" y="232" width="58" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2" />
<text x="33" y="251.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">a</text>
<path d="M65 247 L93 247" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#lrubg3-a)" />
<rect x="96" y="232" width="58" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2" />
<text x="125" y="251.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">c</text>
<path d="M157 247 L185 247" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#lrubg3-a)" />
<rect x="188" y="232" width="58" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2" />
<text x="217" y="251.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">b</text>
<text x="4" y="286" fill="var(--dim)" font-family="var(--mono)" font-size="13">get returned the right value;</text>
<text x="4" y="303.6" fill="var(--dim)" font-family="var(--mono)" font-size="13">no test on values fails</text>
</svg>
:::
:::step "insert('d') asks lru for a victim and throws away a, the key that was just read."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The missing None arm, step 4">
<defs><marker id="lrubg4-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="20" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">insert("d")</text>
<rect x="40" y="68" width="170" height="72" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="50" y="84" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">slot 0</text>
<text x="125" y="106" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "d"</text>
<text x="125" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">prev -  next 2</text>
<rect x="235" y="68" width="170" height="72" rx="7" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="245" y="84" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">slot 1</text>
<text x="320" y="106" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "b"</text>
<text x="320" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">prev 2  next -</text>
<rect x="430" y="68" width="170" height="72" rx="7" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="440" y="84" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">slot 2</text>
<text x="515" y="106" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "c"</text>
<text x="515" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">prev 0  next 1</text>
<text x="95" y="45" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">mru</text>
<path d="M95 49 L95 66" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#lrubg4-a)"/>
<text x="155" y="45" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">lru</text>
<path d="M155 49 L155 66" fill="none" stroke="var(--fnc)" stroke-width="1.5" marker-end="url(#lrubg4-a)"/>
<text x="40" y="164" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5">store: {b:1, c:2, d:0}</text>
<text x="600" y="164" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="11.5">free_slots: []</text>
<text x="40" y="186" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">links, walked from mru:</text>
<rect x="40" y="196" width="58" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2"/>
<text x="69" y="215" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">d</text>
<path d="M101 210 L129 210" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#lrubg4-a)"/>
<rect x="132" y="196" width="58" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2"/>
<text x="161" y="215" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">c</text>
<path d="M193 210 L221 210" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#lrubg4-a)"/>
<rect x="224" y="196" width="58" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2"/>
<text x="253" y="215" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">b</text>
<text x="40" y="248" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11.5">evicted: a (should have been b)</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 318" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The missing None arm, step 4">
<defs><marker id="lrubg4-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="16" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">insert("d")</text>
<rect x="4" y="64" width="116" height="84" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="12" y="81" fill="var(--dim)" font-family="var(--mono)" font-size="13">slot 0</text>
<text x="62" y="103" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "d"</text>
<text x="62" y="121" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">prev -</text>
<text x="62" y="138.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">next 2</text>
<rect x="128" y="64" width="116" height="84" rx="7" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="136" y="81" fill="var(--dim)" font-family="var(--mono)" font-size="13">slot 1</text>
<text x="186" y="103" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "b"</text>
<text x="186" y="121" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">prev 2</text>
<text x="186" y="138.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">next -</text>
<rect x="252" y="64" width="116" height="84" rx="7" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="260" y="81" fill="var(--dim)" font-family="var(--mono)" font-size="13">slot 2</text>
<text x="310" y="103" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "c"</text>
<text x="310" y="121" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">prev 0</text>
<text x="310" y="138.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">next 1</text>
<text x="40" y="43" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">mru</text>
<path d="M40 48 L40 62" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#lrubg4-a)" />
<text x="84" y="43" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">lru</text>
<path d="M84 48 L84 62" fill="none" stroke="var(--fnc)" stroke-width="1.5" marker-end="url(#lrubg4-a)" />
<text x="4" y="172" fill="var(--fg)" font-family="var(--mono)" font-size="13">store: {b:1, c:2, d:0}</text>
<text x="4" y="192" fill="var(--fg)" font-family="var(--mono)" font-size="13">free_slots: []</text>
<text x="4" y="222" fill="var(--dim)" font-family="var(--mono)" font-size="13">links, walked from mru:</text>
<rect x="4" y="232" width="58" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2" />
<text x="33" y="251.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">d</text>
<path d="M65 247 L93 247" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#lrubg4-a)" />
<rect x="96" y="232" width="58" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2" />
<text x="125" y="251.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">c</text>
<path d="M157 247 L185 247" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#lrubg4-a)" />
<rect x="188" y="232" width="58" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2" />
<text x="217" y="251.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">b</text>
<text x="4" y="286" fill="var(--dim)" font-family="var(--mono)" font-size="13">evicted: a (should have been b)</text>
</svg>
:::
:::step "insert('e') now throws away d. Slot 0 churns while b and c can never be evicted."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The missing None arm, step 5">
<defs><marker id="lrubg5-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="20" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">insert("e")</text>
<rect x="40" y="68" width="170" height="72" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="50" y="84" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">slot 0</text>
<text x="125" y="106" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "e"</text>
<text x="125" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">prev -  next 2</text>
<rect x="235" y="68" width="170" height="72" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="245" y="84" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">slot 1</text>
<text x="320" y="106" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "b"</text>
<text x="320" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">prev 2  next -</text>
<rect x="430" y="68" width="170" height="72" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="440" y="84" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">slot 2</text>
<text x="515" y="106" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "c"</text>
<text x="515" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">prev 0  next 1</text>
<text x="95" y="45" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">mru</text>
<path d="M95 49 L95 66" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#lrubg5-a)"/>
<text x="155" y="45" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">lru</text>
<path d="M155 49 L155 66" fill="none" stroke="var(--fnc)" stroke-width="1.5" marker-end="url(#lrubg5-a)"/>
<text x="40" y="164" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5">store: {b:1, c:2, e:0}</text>
<text x="600" y="164" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="11.5">free_slots: []</text>
<text x="40" y="186" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">links, walked from mru:</text>
<rect x="40" y="196" width="58" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2"/>
<text x="69" y="215" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">e</text>
<path d="M101 210 L129 210" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#lrubg5-a)"/>
<rect x="132" y="196" width="58" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2"/>
<text x="161" y="215" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">c</text>
<path d="M193 210 L221 210" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#lrubg5-a)"/>
<rect x="224" y="196" width="58" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2"/>
<text x="253" y="215" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">b</text>
<text x="40" y="248" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11.5">nothing panics: the hit rate just drops</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 318" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The missing None arm, step 5">
<defs><marker id="lrubg5-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="16" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">insert("e")</text>
<rect x="4" y="64" width="116" height="84" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="12" y="81" fill="var(--dim)" font-family="var(--mono)" font-size="13">slot 0</text>
<text x="62" y="103" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "e"</text>
<text x="62" y="121" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">prev -</text>
<text x="62" y="138.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">next 2</text>
<rect x="128" y="64" width="116" height="84" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="136" y="81" fill="var(--dim)" font-family="var(--mono)" font-size="13">slot 1</text>
<text x="186" y="103" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "b"</text>
<text x="186" y="121" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">prev 2</text>
<text x="186" y="138.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">next -</text>
<rect x="252" y="64" width="116" height="84" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="260" y="81" fill="var(--dim)" font-family="var(--mono)" font-size="13">slot 2</text>
<text x="310" y="103" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">key "c"</text>
<text x="310" y="121" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">prev 0</text>
<text x="310" y="138.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">next 1</text>
<text x="40" y="43" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">mru</text>
<path d="M40 48 L40 62" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#lrubg5-a)" />
<text x="84" y="43" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">lru</text>
<path d="M84 48 L84 62" fill="none" stroke="var(--fnc)" stroke-width="1.5" marker-end="url(#lrubg5-a)" />
<text x="4" y="172" fill="var(--fg)" font-family="var(--mono)" font-size="13">store: {b:1, c:2, e:0}</text>
<text x="4" y="192" fill="var(--fg)" font-family="var(--mono)" font-size="13">free_slots: []</text>
<text x="4" y="222" fill="var(--dim)" font-family="var(--mono)" font-size="13">links, walked from mru:</text>
<rect x="4" y="232" width="58" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2" />
<text x="33" y="251.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">e</text>
<path d="M65 247 L93 247" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#lrubg5-a)" />
<rect x="96" y="232" width="58" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2" />
<text x="125" y="251.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">c</text>
<path d="M157 247 L185 247" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#lrubg5-a)" />
<rect x="188" y="232" width="58" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2" />
<text x="217" y="251.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">b</text>
<text x="4" y="286" fill="var(--dim)" font-family="var(--mono)" font-size="13">nothing panics: the hit rate just drops</text>
</svg>
:::
:::

:::details "The other half — push_front"
```rust filename="lru.rs"
/// Makes `index` the head of the list. Assumes it is already detached
/// (or freshly allocated, hence unlinked).
fn push_front(&mut self, index: usize) {
    let old_mru = self.mru;
    {
        let node = self.arena[index].as_mut().expect("slot is occupied");
        node.prev = None;
        node.next = old_mru;
    }
    if let Some(old) = old_mru {
        self.arena[old].as_mut().expect("old head is occupied").prev = Some(index);
    }
    self.mru = Some(index);
    if self.lru.is_none() {
        self.lru = Some(index);   // first node in an empty list is both ends
    }
}
```

The `self.lru.is_none()` line is the counterpart to `detach`'s `None` arms: a list of one
has the same node at both ends, and every off-by-one in this structure lives in the
transitions between zero, one, and two elements.
:::

### `get` is not a read

Here's the design consequence people meet later than they should:

```rust filename="lru.rs"
pub fn get(&mut self, key: &K) -> Option<&V> {
    let &index = self.store.get(key)?;
    self.detach(index);
    self.push_front(index);
    Some(&self.arena[index].as_ref().expect("mapped slot is occupied").value)
}
```

`&mut self`. On a read. Because a cache read *is* a write — the whole premise of LRU is
that reading something changes its priority, and the recency ordering is the data
structure's real state.

This is not a Rust wart; it's the truth about the algorithm, and Rust merely refuses to let
you hide it. But it propagates all the way up your stack and constrains the shape of
everything above:

:::signals
:::signal RwLock is useless here
RwLock<Lru<K, V>>: every reader needs the write lock. You get all of an RwLock's overhead and none of its concurrency; use a Mutex and be honest about it.
:::
:::signal One Mutex serialises reads
One Mutex around one cache means every read serialises through one lock. Under load that lock, not the memory or the hashing, becomes the entire performance story.
:::
:::signal Sharding
The standard fix is sharding: N independent caches, each behind its own mutex, key routed by hash(key) % N. Contention drops by roughly N. What you lose is global recency: eviction decisions are now per-shard, so a shard that happens to collect hot keys evicts things a global LRU would have kept.
:::
:::signal Make reads not writes
The other fix is to change the policy so reads aren't writes. That's precisely why CLOCK exists: a read sets one bit, which can be a relaxed atomic store, which means reads need no exclusive access at all. It's a later post in this series, and this is the reason it's in it.
:::
:::

:::mermaid
graph LR
  K[key] --> H[hash mod N]
  H --> A[Mutex shard 0]
  H --> B[Mutex shard 1]
  H --> C[Mutex shard N-1]
:::

:::callout ⚠ "Worth internalising"
"Reads mutate" isn't a property of your implementation. It's a property of recency-based
eviction. Any policy that reorders on access inherits it, and any policy that doesn't
(CLOCK, and the sampling approach Redis uses) is buying read concurrency by giving up
precision about *which* entry is genuinely oldest.
:::

:::section tests that look inside
:::

## Part 3 — Proving it

### Point assertions can't see a shredded list

Bug three is the one that should shape your entire testing approach, because it's invisible
to the obvious tests. `assert_eq!(cache.get(&"a"), Some(&1))` passes happily on a cache
whose internal list is thoroughly corrupt. The failure isn't in the return values. It's in
the links — so test the links.

One invariant check covers essentially all of it:

```rust filename="lru.rs"
#[cfg(test)]
impl<K, V> Lru<K, V>
where
    K: Debug + Clone + Hash + Eq,
    V: Clone,
{
    fn assert_invariants(&self) {
        let mut seen = 0;
        let mut cursor = self.mru;
        let mut last = None;

        while let Some(i) = cursor {
            let node = self.arena[i].as_ref().expect("linked slot is occupied");
            assert_eq!(node.prev, last, "back-pointer disagrees with the forward walk");
            assert_eq!(self.store.get(&node.key), Some(&i), "map and arena disagree");
            last = cursor;
            cursor = node.next;
            seen += 1;
            assert!(seen <= self.capacity, "cycle in the list");
        }

        assert_eq!(self.lru, last, "tail is not the last node the walk reached");
        assert_eq!(seen, self.store.len(), "list length disagrees with map size");
        assert_eq!(seen + self.free_slots.len(), self.capacity, "slots leaked");
    }
}
```

Five properties, each of which is exactly one bug:

:::grid
:::gitem Back-pointers agree with the forward walk
Catches a broken detach neighbour repair.
:::
:::gitem Every node's key maps back to its own slot
Catches a stale map entry after eviction.
:::
:::gitem The walk terminates at lru
Bug three, the missing None arm, caught the instant it happens.
:::
:::gitem List length equals map size
A node linked but not registered, or vice versa.
:::
:::gitem Occupied plus free equals capacity
A slot leaked, which is the arena equivalent of a memory leak and just as silent.
:::
:::

Call it after every mutation in tests. The value is not that it catches these bugs — it's
that it catches them *at the operation that caused them* rather than fifty operations later
when a wrong value finally surfaces.

### Then stop writing the sequences yourself

Hand-written test sequences find the bugs you already thought of. The interesting ones live
in three-operation sequences on a two-element cache that nobody would think to write.

```rust filename="lru.rs"
proptest! {
    #[test]
    fn matches_a_naive_model(
        capacity in 1usize..8,
        ops in prop::collection::vec((0u8..12, 0u8..4), 0..200),
    ) {
        let mut cache = Lru::new(capacity);
        let mut model: Vec<(u8, u8)> = Vec::new();   // front = most recent

        for (key, value) in ops {
            cache.insert(key, value);
            cache.assert_invariants();

            model.retain(|(k, _)| *k != key);
            model.insert(0, (key, value));
            model.truncate(capacity);

            let mut expected: Vec<_> = model.iter().map(|(k, _)| *k).collect();
            let mut actual = cache.keys_mru_first();
            expected.sort_unstable();
            actual.sort_unstable();
            prop_assert_eq!(expected, actual);
        }
    }
}
```

The model is a `Vec` that is obviously correct and obviously too slow — O(n) on every
operation, which is fine for a capacity of eight. That's the trick: you are not testing the
implementation against your beliefs, you're testing an optimised structure against an
unoptimised one whose correctness is self-evident on inspection.

:::mermaid
sequenceDiagram
  participant P as proptest
  participant C as Lru
  participant M as Vec model
  P->>C: insert(key, value)
  P->>M: retain, insert front, truncate
  P->>C: assert_invariants
  P->>M: compare key sets
:::

And when it fails, proptest **shrinks**. It doesn't hand you the 200-operation sequence that
broke; it hands you the three-operation minimum that still breaks, which is usually
readable enough to diagnose without a debugger. For linked-list bugs that shrinking step is
worth more than the random generation.

:::aside 🦀 "Ferris' hot tip"
Commit the failure files proptest writes under `proptest-regressions`. Old counterexamples then run again before new random ones.
:::

:::callout info "The general version"
Point assertions test the interface. The interface is the part that was already fine.
Invariant checks test the part the interface can't reach — and property testing is how you
reach it enough times to be convinced.
:::

### The test that proves the `Rc` version was wrong

One more, because it's the payoff for the whole structural argument:

```rust filename="lru.rs"
#[test]
fn evicted_values_are_dropped_not_leaked() {
    static LIVE: AtomicUsize = AtomicUsize::new(0);

    #[derive(Clone)]
    struct Counted;
    impl Counted {
        fn new() -> Self { LIVE.fetch_add(1, Ordering::SeqCst); Self }
    }
    impl Drop for Counted {
        fn drop(&mut self) { LIVE.fetch_sub(1, Ordering::SeqCst); }
    }

    {
        let mut cache = Lru::new(4);
        for key in 0..100 { cache.insert(key, Counted::new()); }
        assert_eq!(LIVE.load(Ordering::SeqCst), 4, "only capacity-many values are live");
    }
    assert_eq!(LIVE.load(Ordering::SeqCst), 0, "dropping the cache drops everything");
}
```

The `Rc<RefCell<Node>>` version fails the second assertion. Not "might" — will, every time,
until someone works out which link should be `Weak`. It's the kind of bug that never
surfaces in a test suite full of small caches that get dropped at the end of a test, and
surfaces beautifully in a long-lived process as unbounded memory growth in something that
was supposed to be bounded by construction.

:::callout tip "Run it under Miri too"
`cargo +nightly miri test` reports memory still allocated at exit as a leak, which is another way to see the cycle.
:::

### Benchmarking the wrong thing

If you reach for `criterion` here, be careful what you measure. The instinct is a loop of
random gets and a number in nanoseconds per operation. That number is nearly meaningless,
for two reasons.

:::tabs
:::tab "Uniform keys"
:::concept perf "Flattens everything"
Hit rate is roughly capacity divided by keyspace for any policy, so the benchmark cannot tell policies apart.
:::
:::
:::tab "Skewed keys"
:::concept perf "Shows the policy"
A few hot keys and a long tail, as a Zipf distribution gives. This is where LRU, LFU and ARC separate.
:::
:::
:::tab "Scan"
:::concept perf "Breaks LRU"
One pass over more keys than the capacity flushes the working set, because each scanned key is the newest.
:::
:::
:::

**Uniform random access makes every cache look identical and useless.** If keys are drawn
uniformly from a space much larger than the cache, the hit rate is capacity ÷ keyspace
regardless of policy, and you have measured your hash function. Real workloads are skewed —
a Zipf distribution with a small handful of very hot keys is far closer to what an HTTP
cache or a database buffer pool actually sees. Every interesting difference between LRU,
LFU, and ARC only exists under skew.

**Throughput is the second-order metric.** The first-order metric is **hit rate**, because
a hit that takes 80ns instead of 40ns is irrelevant next to a miss that costs a 500µs
database round trip. A policy that is twice as slow per operation and three points better
on hit rate wins overwhelmingly in any system where a miss is expensive — which is every
system where you'd install a cache in the first place. Optimise the ns/op after you've
stopped being able to improve the hit rate, and not before.

:::math
\text{mean cost} = h \cdot t_{hit} + (1 - h) \cdot t_{miss}
:::

:::details "What that formula says with the numbers above"
With a 500µs miss, one extra point of hit rate saves about 5µs per request on average. Going from 80ns to 40ns per hit saves at most 0.04µs.
:::

:::quote "Phil Karlton, as widely attributed"
There are only two hard things in Computer Science: cache invalidation and naming things.
:::

That reordering of priorities is exactly what the rest of this series is about.

## What carries forward

The parts of this that have nothing to do with caches:

:::icon-cards accent
shield | Ownership first | When the borrow checker rejects a data structure, it's usually rejecting an ownership story you hadn't finished writing. The arena isn't a workaround for the rules; it's the version of the design where the rules had an answer.
chip | Indices | Indices are pointers with the guarantees removed. Fine while they stay private, dangerous the moment they escape, and generational indices are the priced-in middle ground.
terminal | mem::replace | The general shape for taking a field's old value through a mutable reference. The cloning version compiles too, and that's the trap.
book | Entry | Entry holds a borrow on the entire map. Any operation that restructures the map is off the table until it's dropped, and retreating to two lookups is usually cheaper than the fight.
flag | Invariant tests | Bugs that produce plausible results demand invariant tests. Assertions on return values cannot see a corrupt interior.
network | Reads that write | When a read mutates, that's a property of the algorithm, and it propagates all the way up to your locking strategy.
:::

:::stack
HashMap | key to slot index
Vec | owns every node
proptest | random operations and shrinking
criterion | benchmarks, after hit rate
:::

## Next in this series

**ARC — Adaptive Replacement Cache.** LRU's fatal flaw is that recency alone can't
distinguish a hot key from one you touched once: a single scan of a large file evicts your
entire working set, and there is nothing LRU can do about it, because from LRU's point of
view every one of those scan keys is the most recently used thing in the world. ARC keeps
*four* lists — two of live entries split by recency and frequency, two of "ghosts" holding
only the keys of things it recently evicted — and uses ghost hits to tune the balance
between the two at runtime. It has considerably more than three ways to go wrong, and the
bugs are much harder to see, because a mistuned ARC still returns correct values while
quietly performing worse than the LRU it replaced.

After that: **LFU** and the O(1) frequency-bucket construction that makes it viable,
**CLOCK** and why giving up exact recency buys read concurrency, and **W-TinyLFU**, which
admits it can't afford to track frequencies exactly and uses a count-min sketch to be
approximately right for a fraction of the memory.

:::timeline
1 | LRU | This post: the machinery under every policy. | layers | current
2 | ARC | Recency and frequency lists, tuned by ghost hits. | chip
3 | LFU | O(1) frequency buckets. | star
4 | CLOCK | Gives up exact recency for read concurrency. | clock
5 | W-TinyLFU | Approximate frequencies in a count-min sketch. | network
:::
