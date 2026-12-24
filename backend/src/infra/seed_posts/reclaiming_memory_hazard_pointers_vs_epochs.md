The queue from [part one](/writing/writing-a-lock-free-queue-from-scratch) works —
until you try to `free` a popped node. Who guarantees no other thread still holds
a pointer to it? That's the **memory reclamation** problem, and it has two classic
answers.

:::meta-pills
Language | Rust
Series | Lock-free, part two
Contenders | Hazard pointers and epochs
Question | When is it safe to free?
:::

:::section the shape of the problem
:::

In a structure guarded by a mutex, freeing is easy. You hold the lock, so nobody else is inside, so the
node you unlinked is yours alone. Take the lock away and that argument goes with it. Unlinking a node
stops *new* readers from finding it. It does nothing about readers who found it a moment ago and are
still holding the address.

So every safe scheme splits removal into two events that may be far apart in time: **retire**, meaning
the node is no longer reachable from the structure, and **reclaim**, meaning its memory goes back to the
allocator. Between the two sits a grace period, and the whole subject is about how to know it has ended.

:::mermaid
flowchart LR
  A[Linked] -->|CAS unlinks it| B[Retired]
  B -->|nobody can still hold it| C[Reclaimed]
  B -->|a reader still might| B
:::

:::cards
:::card pink "Free at once" "owns: use-after-free"
- broken
A reader that loaded the pointer just before the unlink now reads freed memory.
:::
:::card amber "Never free" "owns: a leak"
- safe
- unbounded
Correct, and fine for a short experiment. Memory grows with every removal.
:::
:::card teal "Free later" "owns: the grace period"
- hazard pointers
- epochs
The two real answers. They differ in what a reader has to announce.
:::
:::

:::quote
A reader has to say something before the writer can safely forget. The only question is how much it says.
:::

## Hazard pointers

Each thread publishes the pointers it's currently dereferencing into a shared,
per-thread "hazard" slot. A node can only be freed once no hazard slot references
it.

The announcement is very specific: not "I am reading the structure" but "I am reading *this node*".
A writer that wants to free memory collects its retired nodes in a private list, and every so often
reads all the hazard slots of all threads. Anything on the list that no slot names is freed. Anything
still named stays for the next round.

:::diagram "Hazard slots are public, retire lists are private. A scan frees whatever no slot names"
<svg viewBox="0 0 640 240" xmlns="http://www.w3.org/2000/svg">
<title>Two threads' hazard slots name nodes A and C; of the retired nodes A, B and D only A is kept</title>
<defs><marker id="rm-h" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5 z" fill="var(--dim)"/></marker></defs>
<text x="20" y="22" fill="var(--dim)" font-family="var(--mono)" font-size="11">HAZARD SLOTS (everyone can read)</text>
<rect x="20" y="34" width="150" height="34" rx="6" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="95" y="56" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">T1 slot: A</text>
<rect x="190" y="34" width="150" height="34" rx="6" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="265" y="56" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">T2 slot: C</text>
<text x="20" y="196" fill="var(--dim)" font-family="var(--mono)" font-size="11">T3 RETIRE LIST (private)</text>
<rect x="20" y="142" width="80" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<text x="60" y="164" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">A</text>
<rect x="112" y="142" width="80" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<text x="152" y="164" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">B</text>
<rect x="204" y="142" width="80" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<text x="244" y="164" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">D</text>
<line x1="60" y1="142" x2="85" y2="72" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#rm-h)"/>
<rect x="420" y="86" width="200" height="34" rx="6" fill="none" stroke="var(--acc)" stroke-width="1.4"/>
<text x="520" y="108" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">keep: A (named)</text>
<rect x="420" y="142" width="200" height="34" rx="6" fill="none" stroke="var(--dim)" stroke-dasharray="5 4"/>
<text x="520" y="164" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">free: B and D</text>
<line x1="296" y1="159" x2="416" y2="159" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#rm-h)"/>
<text x="304" y="151" fill="var(--dim)" font-family="var(--mono)" font-size="11">scan slots</text>
<text x="20" y="222" fill="var(--dim)" font-family="var(--mono)" font-size="11">C is named but not retired, so it does not appear in the list at all.</text>
</svg>
:::

The reader's side has a subtlety that is easy to miss. Publishing a pointer is not enough, because the
node may have been retired and scanned between the moment you loaded it and the moment your slot became
visible. So the reader publishes, then **reads the source again** to confirm the pointer is still there.

```rust filename="protect.rs"
fn protect<T>(source: &AtomicPtr<T>, slot: &AtomicPtr<T>) -> *mut T {
    let mut seen = source.load(Ordering::Relaxed);
    loop {
        slot.store(seen, Ordering::SeqCst);        // announce
        let again = source.load(Ordering::SeqCst); // validate
        if again == seen {
            return seen;
        }
        seen = again;
    }
}
```

:::accordion 1 "Announce" "write the address into your slot" blue open
:::decision One slot per pointer held
A traversal that holds a previous and a current node needs two slots. That count is the K in the bound
below.
:::
:::
:::accordion 2 "Validate" "read the source a second time" amber
:::decision Why re-read
If the source still holds the same pointer after your announcement is visible, the node was not yet
retired, so any later scan will see your slot.
:::
:::decision Why the strong ordering
Your store must be seen before your second load happens. Release and acquire do not order a store
before a later load, so this needs sequential consistency or an explicit SeqCst fence.
:::
:::
:::accordion 3 "Use, then clear" "drop the protection" green
:::decision Clear the slot
Write null when you are done. A forgotten slot pins one node for as long as it stays set.
:::
:::

:::callout ℹ "The trade-off"
Hazard pointers give tight, predictable memory bounds — at most `O(threads × K)`
unreclaimed nodes. The cost is a memory fence on *every* access to publish the
hazard, which hurts read-heavy workloads.
:::

It helps to separate two numbers. The set of nodes that slots can *protect* is at most threads times K.
Each thread also lets its retire list grow to some threshold before it bothers scanning, so the total
waiting to be freed is bounded by that threshold times the number of threads. Either way it is a bound
you can compute in advance, and a stalled thread cannot push past it.

:::math
\text{protected} \le N \cdot K, \qquad \text{waiting} \le N \cdot R
:::

:::details "Choosing the scan threshold R"
If a thread scans when its list reaches R, and at most N times K entries can be protected, then each
scan frees at least R minus N times K nodes. Pick R as a small multiple of N times K and the cost of a
scan, spread over the nodes it frees, stays constant. A tiny R scans all the time. A huge R holds more
memory than it needs to.
:::

## Epoch-based reclamation

Threads advance through global *epochs*. Retired nodes are stashed in per-epoch
bags and only freed once every thread has moved two epochs past the retirement.

The announcement here is coarse: "I am inside the structure, and the clock said *e* when I arrived".
That is called pinning. There is one global counter. It may move from *e* to *e + 1* only when every
thread that is currently pinned has recorded *e*. A thread that is not pinned holds no references and
is ignored.

```rust filename="reclaim.rs" highlight="2,3"
let guard = epoch::pin();              // enter the current epoch
let shared = self.head.load(Acquire, &guard);
guard.defer_destroy(shared);           // freed once all threads advance
```

This is a sketch of the three moves. In real code `defer_destroy` is `unsafe`, and you call it only
after a successful CAS has unlinked the node, never on a pointer that is still in the structure.

:::diagram-sequence
:::step "Three threads are pinned at epoch 0 and T2 holds a pointer to X"
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg">
<title>Three threads are pinned at epoch 0 and T2 holds a pointer to X</title>
<defs><marker id="rm-s1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5 z" fill="var(--dim)"/></marker></defs>
<rect x="20" y="20" width="180" height="46" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<text x="110.0" y="47.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">global epoch 0</text>
<rect x="240" y="20" width="160" height="46" rx="7" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="320.0" y="40.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">node X</text>
<text x="320.0" y="56.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">in the list</text>
<rect x="440" y="20" width="180" height="46" rx="7" fill="none" stroke="var(--dim)" stroke-dasharray="5 4"/>
<text x="530.0" y="40.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">bag for epoch 0</text>
<text x="530.0" y="56.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">empty</text>
<rect x="20" y="120" width="180" height="56" rx="7" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="110.0" y="145.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">T1</text>
<text x="110.0" y="161.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">pinned at 0</text>
<rect x="230" y="120" width="180" height="56" rx="7" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="320.0" y="145.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">T2</text>
<text x="320.0" y="161.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">pinned at 0, holds X</text>
<rect x="440" y="120" width="180" height="56" rx="7" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="530.0" y="145.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">T3</text>
<text x="530.0" y="161.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">pinned at 0</text>
<line x1="200" y1="43" x2="238" y2="43" stroke="var(--dim)" stroke-width="1.5" stroke-dasharray="5 4" marker-end="url(#rm-s1)"/>
<text x="320" y="214" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12">Everyone who arrived has written down the clock value.</text>
<text x="320" y="236" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">Nothing has been retired yet.</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 300" xmlns="http://www.w3.org/2000/svg" role="img">
<title>Three threads are pinned at epoch 0 and T2 holds a pointer to X</title>
<defs><marker id="rm-s1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5 z" fill="var(--dim)" /></marker></defs>
<rect x="96" y="4" width="180" height="36" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" />
<text x="186" y="26.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">global epoch 0</text>
<rect x="4" y="64" width="150" height="54" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" />
<text x="79" y="87" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">node X</text>
<text x="79" y="106" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">in the list</text>
<rect x="206" y="64" width="162" height="54" rx="7" fill="none" stroke="var(--dim)" stroke-dasharray="5 4" />
<text x="287" y="87" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">bag for epoch 0</text>
<text x="287" y="106" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">empty</text>
<rect x="4" y="146" width="116" height="70" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" />
<text x="62" y="168" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">T1</text>
<text x="62" y="187" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">pinned at 0</text>
<rect x="128" y="146" width="116" height="70" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" />
<text x="186" y="168" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">T2</text>
<text x="186" y="187" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">pinned at 0,</text>
<text x="186" y="204.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">holds X</text>
<rect x="252" y="146" width="116" height="70" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" />
<text x="310" y="168" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">T3</text>
<text x="310" y="187" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">pinned at 0</text>
<path stroke="var(--dim)" stroke-width="1.5" stroke-dasharray="5 4" marker-end="url(#rm-s1)" d="M96 22 L87 22 Q79 22 79 30 L79 62" fill="none" />
<text x="186" y="244" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">Everyone who arrived has</text>
<text x="186" y="261.6" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">written down the clock value.</text>
<text x="186" y="286" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">Nothing has been retired yet.</text>
</svg>
:::
:::step "T1 unlinks X and puts it in the bag for epoch 0"
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg">
<title>T1 unlinks X and puts it in the bag for epoch 0</title>
<defs><marker id="rm-s2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5 z" fill="var(--dim)"/></marker></defs>
<rect x="20" y="20" width="180" height="46" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<text x="110.0" y="47.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">global epoch 0</text>
<rect x="240" y="20" width="160" height="46" rx="7" fill="var(--vio-bg)" stroke="var(--vio)"/>
<text x="320.0" y="40.0" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="12">node X</text>
<text x="320.0" y="56.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">retired</text>
<rect x="440" y="20" width="180" height="46" rx="7" fill="var(--vio-bg)" stroke="var(--vio)"/>
<text x="530.0" y="40.0" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="12">bag for epoch 0</text>
<text x="530.0" y="56.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">holds X</text>
<rect x="20" y="120" width="180" height="56" rx="7" fill="var(--vio-bg)" stroke="var(--vio)"/>
<text x="110.0" y="145.0" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="12">T1</text>
<text x="110.0" y="161.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">retired X</text>
<rect x="230" y="120" width="180" height="56" rx="7" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="320.0" y="145.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">T2</text>
<text x="320.0" y="161.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">pinned at 0, holds X</text>
<rect x="440" y="120" width="180" height="56" rx="7" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="530.0" y="145.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">T3</text>
<text x="530.0" y="161.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">pinned at 0</text>
<line x1="400" y1="43" x2="438" y2="43" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#rm-s2)"/>
<text x="320" y="214" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12">New readers cannot find X. T2 still can.</text>
<text x="320" y="236" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">Retired is not the same as freed.</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 300" xmlns="http://www.w3.org/2000/svg" role="img">
<title>T1 unlinks X and puts it in the bag for epoch 0</title>
<defs><marker id="rm-s2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5 z" fill="var(--dim)" /></marker></defs>
<rect x="96" y="4" width="180" height="36" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" />
<text x="186" y="26.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">global epoch 0</text>
<rect x="4" y="64" width="150" height="54" rx="7" fill="var(--vio-bg)" stroke="var(--vio)" />
<text x="79" y="87" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="13">node X</text>
<text x="79" y="106" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">retired</text>
<rect x="206" y="64" width="162" height="54" rx="7" fill="var(--vio-bg)" stroke="var(--vio)" />
<text x="287" y="87" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="13">bag for epoch 0</text>
<text x="287" y="106" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">holds X</text>
<rect x="4" y="146" width="116" height="70" rx="7" fill="var(--vio-bg)" stroke="var(--vio)" />
<text x="62" y="168" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="13">T1</text>
<text x="62" y="187" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">retired X</text>
<rect x="128" y="146" width="116" height="70" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" />
<text x="186" y="168" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">T2</text>
<text x="186" y="187" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">pinned at 0,</text>
<text x="186" y="204.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">holds X</text>
<rect x="252" y="146" width="116" height="70" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" />
<text x="310" y="168" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">T3</text>
<text x="310" y="187" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">pinned at 0</text>
<line x1="154" y1="91" x2="204" y2="91" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#rm-s2)" />
<text x="186" y="244" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">New readers cannot find X. T2 still can.</text>
<text x="186" y="286" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">Retired is not the same as freed.</text>
</svg>
:::
:::step "Every pinned thread has seen 0, so the clock may move to 1"
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg">
<title>Every pinned thread has seen 0, so the clock may move to 1</title>
<defs><marker id="rm-s3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5 z" fill="var(--dim)"/></marker></defs>
<rect x="20" y="20" width="180" height="46" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<text x="110.0" y="47.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">global epoch 1</text>
<rect x="240" y="20" width="160" height="46" rx="7" fill="var(--vio-bg)" stroke="var(--vio)"/>
<text x="320.0" y="40.0" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="12">node X</text>
<text x="320.0" y="56.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">retired</text>
<rect x="440" y="20" width="180" height="46" rx="7" fill="var(--vio-bg)" stroke="var(--vio)"/>
<text x="530.0" y="40.0" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="12">bag for epoch 0</text>
<text x="530.0" y="56.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">holds X</text>
<rect x="20" y="120" width="180" height="56" rx="7" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="110.0" y="145.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">T1</text>
<text x="110.0" y="161.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">repinned at 1</text>
<rect x="230" y="120" width="180" height="56" rx="7" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="320.0" y="145.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">T2</text>
<text x="320.0" y="161.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">pinned at 0, holds X</text>
<rect x="440" y="120" width="180" height="56" rx="7" fill="none" stroke="var(--dim)" stroke-dasharray="5 4"/>
<text x="530.0" y="145.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">T3</text>
<text x="530.0" y="161.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">unpinned</text>
<line x1="400" y1="43" x2="438" y2="43" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#rm-s3)"/>
<text x="320" y="214" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12">One advance is not enough to free X.</text>
<text x="320" y="236" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">T2 is still reading from epoch 0.</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 300" xmlns="http://www.w3.org/2000/svg" role="img">
<title>Every pinned thread has seen 0, so the clock may move to 1</title>
<defs><marker id="rm-s3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5 z" fill="var(--dim)" /></marker></defs>
<rect x="96" y="4" width="180" height="36" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" />
<text x="186" y="26.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">global epoch 1</text>
<rect x="4" y="64" width="150" height="54" rx="7" fill="var(--vio-bg)" stroke="var(--vio)" />
<text x="79" y="87" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="13">node X</text>
<text x="79" y="106" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">retired</text>
<rect x="206" y="64" width="162" height="54" rx="7" fill="var(--vio-bg)" stroke="var(--vio)" />
<text x="287" y="87" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="13">bag for epoch 0</text>
<text x="287" y="106" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">holds X</text>
<rect x="4" y="146" width="116" height="70" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" />
<text x="62" y="168" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">T1</text>
<text x="62" y="187" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">repinned at 1</text>
<rect x="128" y="146" width="116" height="70" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" />
<text x="186" y="168" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">T2</text>
<text x="186" y="187" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">pinned at 0,</text>
<text x="186" y="204.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">holds X</text>
<rect x="252" y="146" width="116" height="70" rx="7" fill="none" stroke="var(--dim)" stroke-dasharray="5 4" />
<text x="310" y="168" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">T3</text>
<text x="310" y="187" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">unpinned</text>
<line x1="154" y1="91" x2="204" y2="91" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#rm-s3)" />
<text x="186" y="244" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">One advance is not enough to free X.</text>
<text x="186" y="286" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">T2 is still reading from epoch 0.</text>
</svg>
:::
:::step "The next advance is refused because T2 is still at 0"
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg">
<title>The next advance is refused because T2 is still at 0</title>
<defs><marker id="rm-s4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5 z" fill="var(--dim)"/></marker></defs>
<rect x="20" y="20" width="180" height="46" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<text x="110.0" y="47.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">global epoch 1</text>
<rect x="240" y="20" width="160" height="46" rx="7" fill="var(--vio-bg)" stroke="var(--vio)"/>
<text x="320.0" y="40.0" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="12">node X</text>
<text x="320.0" y="56.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">retired</text>
<rect x="440" y="20" width="180" height="46" rx="7" fill="var(--vio-bg)" stroke="var(--vio)"/>
<text x="530.0" y="40.0" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="12">bag for epoch 0</text>
<text x="530.0" y="56.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">holds X</text>
<rect x="20" y="120" width="180" height="56" rx="7" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="110.0" y="145.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">T1</text>
<text x="110.0" y="161.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">pinned at 1</text>
<rect x="230" y="120" width="180" height="56" rx="7" fill="var(--vio-bg)" stroke="var(--vio)"/>
<text x="320.0" y="145.0" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="12">T2</text>
<text x="320.0" y="161.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">lagging at 0</text>
<rect x="440" y="120" width="180" height="56" rx="7" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="530.0" y="145.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">T3</text>
<text x="530.0" y="161.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">pinned at 1</text>
<line x1="400" y1="43" x2="438" y2="43" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#rm-s4)"/>
<text x="320" y="214" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12">The clock waits for the slowest pinned thread.</text>
<text x="320" y="236" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">If T2 never leaves, the bags only grow.</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 300" xmlns="http://www.w3.org/2000/svg" role="img">
<title>The next advance is refused because T2 is still at 0</title>
<defs><marker id="rm-s4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5 z" fill="var(--dim)" /></marker></defs>
<rect x="96" y="4" width="180" height="36" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" />
<text x="186" y="26.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">global epoch 1</text>
<rect x="4" y="64" width="150" height="54" rx="7" fill="var(--vio-bg)" stroke="var(--vio)" />
<text x="79" y="87" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="13">node X</text>
<text x="79" y="106" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">retired</text>
<rect x="206" y="64" width="162" height="54" rx="7" fill="var(--vio-bg)" stroke="var(--vio)" />
<text x="287" y="87" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="13">bag for epoch 0</text>
<text x="287" y="106" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">holds X</text>
<rect x="4" y="146" width="116" height="70" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" />
<text x="62" y="168" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">T1</text>
<text x="62" y="187" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">pinned at 1</text>
<rect x="128" y="146" width="116" height="70" rx="7" fill="var(--vio-bg)" stroke="var(--vio)" />
<text x="186" y="168" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="13">T2</text>
<text x="186" y="187" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">lagging at 0</text>
<rect x="252" y="146" width="116" height="70" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" />
<text x="310" y="168" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">T3</text>
<text x="310" y="187" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">pinned at 1</text>
<line x1="154" y1="91" x2="204" y2="91" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#rm-s4)" />
<text x="186" y="244" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">The clock waits for the slowest pinned thread.</text>
<text x="186" y="286" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">If T2 never leaves, the bags only grow.</text>
</svg>
:::
:::step "T2 drops its guard and the clock reaches 2"
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg">
<title>T2 drops its guard and the clock reaches 2</title>
<defs><marker id="rm-s5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5 z" fill="var(--dim)"/></marker></defs>
<rect x="20" y="20" width="180" height="46" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<text x="110.0" y="47.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">global epoch 2</text>
<rect x="240" y="20" width="160" height="46" rx="7" fill="var(--vio-bg)" stroke="var(--vio)"/>
<text x="320.0" y="40.0" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="12">node X</text>
<text x="320.0" y="56.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">retired</text>
<rect x="440" y="20" width="180" height="46" rx="7" fill="var(--vio-bg)" stroke="var(--vio)"/>
<text x="530.0" y="40.0" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="12">bag for epoch 0</text>
<text x="530.0" y="56.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">ready</text>
<rect x="20" y="120" width="180" height="56" rx="7" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="110.0" y="145.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">T1</text>
<text x="110.0" y="161.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">pinned at 1</text>
<rect x="230" y="120" width="180" height="56" rx="7" fill="none" stroke="var(--dim)" stroke-dasharray="5 4"/>
<text x="320.0" y="145.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">T2</text>
<text x="320.0" y="161.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">unpinned</text>
<rect x="440" y="120" width="180" height="56" rx="7" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="530.0" y="145.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">T3</text>
<text x="530.0" y="161.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">pinned at 1</text>
<line x1="400" y1="43" x2="438" y2="43" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#rm-s5)"/>
<text x="320" y="214" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12">Two advances since X was retired.</text>
<text x="320" y="236" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">No thread can still be holding it.</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 300" xmlns="http://www.w3.org/2000/svg" role="img">
<title>T2 drops its guard and the clock reaches 2</title>
<defs><marker id="rm-s5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5 z" fill="var(--dim)" /></marker></defs>
<rect x="96" y="4" width="180" height="36" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" />
<text x="186" y="26.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">global epoch 2</text>
<rect x="4" y="64" width="150" height="54" rx="7" fill="var(--vio-bg)" stroke="var(--vio)" />
<text x="79" y="87" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="13">node X</text>
<text x="79" y="106" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">retired</text>
<rect x="206" y="64" width="162" height="54" rx="7" fill="var(--vio-bg)" stroke="var(--vio)" />
<text x="287" y="87" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="13">bag for epoch 0</text>
<text x="287" y="106" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">ready</text>
<rect x="4" y="146" width="116" height="70" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" />
<text x="62" y="168" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">T1</text>
<text x="62" y="187" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">pinned at 1</text>
<rect x="128" y="146" width="116" height="70" rx="7" fill="none" stroke="var(--dim)" stroke-dasharray="5 4" />
<text x="186" y="168" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">T2</text>
<text x="186" y="187" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">unpinned</text>
<rect x="252" y="146" width="116" height="70" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" />
<text x="310" y="168" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">T3</text>
<text x="310" y="187" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">pinned at 1</text>
<line x1="154" y1="91" x2="204" y2="91" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#rm-s5)" />
<text x="186" y="244" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">Two advances since X was retired.</text>
<text x="186" y="286" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">No thread can still be holding it.</text>
</svg>
:::
:::step "The bag for epoch 0 is emptied and X is freed"
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg">
<title>The bag for epoch 0 is emptied and X is freed</title>
<defs><marker id="rm-s6" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5 z" fill="var(--dim)"/></marker></defs>
<rect x="20" y="20" width="180" height="46" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<text x="110.0" y="47.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">global epoch 2</text>
<rect x="240" y="20" width="160" height="46" rx="7" fill="none" stroke="var(--dim)" stroke-dasharray="5 4"/>
<text x="320.0" y="40.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">node X</text>
<text x="320.0" y="56.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">freed</text>
<rect x="440" y="20" width="180" height="46" rx="7" fill="none" stroke="var(--dim)" stroke-dasharray="5 4"/>
<text x="530.0" y="40.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">bag for epoch 0</text>
<text x="530.0" y="56.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">empty</text>
<rect x="20" y="120" width="180" height="56" rx="7" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="110.0" y="145.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">T1</text>
<text x="110.0" y="161.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">pinned at 2</text>
<rect x="230" y="120" width="180" height="56" rx="7" fill="none" stroke="var(--dim)" stroke-dasharray="5 4"/>
<text x="320.0" y="145.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">T2</text>
<text x="320.0" y="161.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">unpinned</text>
<rect x="440" y="120" width="180" height="56" rx="7" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="530.0" y="145.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">T3</text>
<text x="530.0" y="161.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">pinned at 2</text>
<text x="320" y="214" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12">The work is done in a batch by whoever notices.</text>
<text x="320" y="236" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">No reader paid anything per node.</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 300" xmlns="http://www.w3.org/2000/svg" role="img">
<title>The bag for epoch 0 is emptied and X is freed</title>
<defs><marker id="rm-s6" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5 z" fill="var(--dim)" /></marker></defs>
<rect x="96" y="4" width="180" height="36" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" />
<text x="186" y="26.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">global epoch 2</text>
<rect x="4" y="64" width="150" height="54" rx="7" fill="none" stroke="var(--dim)" stroke-dasharray="5 4" />
<text x="79" y="87" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">node X</text>
<text x="79" y="106" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">freed</text>
<rect x="206" y="64" width="162" height="54" rx="7" fill="none" stroke="var(--dim)" stroke-dasharray="5 4" />
<text x="287" y="87" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">bag for epoch 0</text>
<text x="287" y="106" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">empty</text>
<rect x="4" y="146" width="116" height="70" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" />
<text x="62" y="168" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">T1</text>
<text x="62" y="187" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">pinned at 2</text>
<rect x="128" y="146" width="116" height="70" rx="7" fill="none" stroke="var(--dim)" stroke-dasharray="5 4" />
<text x="186" y="168" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">T2</text>
<text x="186" y="187" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">unpinned</text>
<rect x="252" y="146" width="116" height="70" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" />
<text x="310" y="168" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">T3</text>
<text x="310" y="187" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">pinned at 2</text>
<text x="186" y="244" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">The work is done in a</text>
<text x="186" y="261.6" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">batch by whoever notices.</text>
<text x="186" y="286" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">No reader paid anything per node.</text>
</svg>
:::
:::

:::callout note "Why two epochs and not one"
A thread pinned at *e* may still be pinned while the clock already reads *e + 1*. So a node retired
around that time can be visible to readers from two neighbouring epochs. Only when the clock reaches
two past the retirement is every such reader guaranteed to have left. That is also why three bags are
enough: one being filled, one aging, one ready to empty.
:::

:::math
\text{safe to free a bag sealed at } e \iff E_{global} \ge e + 2
:::

:::aside 🦀 "Ferris' hot tip"
Epoch reclamation is what `crossbeam-epoch` uses under the hood. Pinning is cheap
(a single atomic), which is why it usually wins for general-purpose structures.
:::

:::callout warn "The stalled reader"
One thread that stays pinned stops the clock. Everyone else keeps retiring, nothing gets freed, and
memory grows for as long as the sleeper sleeps. Keep a guard short. Never hold one across blocking
I/O, a lock you might wait on, or an `.await`.
:::

:::signals
:::signal Guard scope
Pin at the start of an operation and drop the guard at the end. A guard stored in a long-lived struct
is a stalled reader waiting to happen.
:::
:::signal Destructors run later
Deferred destruction may happen on a different thread, at a time you do not choose. Do not put work
with deadlines or thread affinity in Drop.
:::
:::signal Long traversals
Walking a very large structure under one guard holds back reclamation for the whole walk. Repin between
chunks if you can restart safely.
:::
:::

## Which one?

:::cards
:::card worker "Hazard pointers" "owns: bounded memory"
- read fence per access
- tight memory bound
Best when you must cap unreclaimed memory hard — allocators, embedded systems.
:::
:::card queue "Epoch-based" "owns: throughput"
- cheap pinning
- deferred batch free
Best for general-purpose structures where a brief reclamation lag is fine.
:::
:::

The short version: **epochs for throughput, hazard pointers for bounded memory.**

:::matrix
| Question | Hazard pointers | Epochs |
|---|---|---|
| What a reader announces | Each node it holds | That it is inside, and since when |
| Cost paid | Per node visited | Per pinned operation |
| A stalled reader blocks | Only the nodes in its slots | All reclamation from then on |
| Memory bound | Known in advance | None if a reader stalls |
| Effort to use | Choose slots by hand | Take a guard |
:::

:::tabs
:::tab "Linked list walk"
:::concept perf "Favour epochs"
A walk visits many nodes. Hazard pointers would publish and validate at every step, while one pin covers
the whole walk.
:::
:::
:::tab "Threads that block"
:::concept rust "Favour hazard pointers"
If a reader can be parked for a long time while holding a reference, you want the damage limited to the
nodes it actually holds.
:::
:::
:::tab "Read-mostly config"
:::concept dist "Consider reference swaps"
When writes are rare, swapping a whole reference-counted snapshot, for example with the arc-swap crate,
is often simpler than either scheme.
:::
:::
:::

:::grid
:::gitem crossbeam-epoch
Epoch-based reclamation with guards, atomic pointers and deferred destruction.
:::
:::gitem haphazard
A hazard pointer implementation for Rust, modelled on the one in the Folly C++ library.
:::
:::gitem Arc
Reference counting. Simple and safe, but every clone writes to a shared counter.
:::
:::gitem RCU
Read-copy-update, the grace-period technique used widely in the Linux kernel. Epochs are a close
relative.
:::
:::

:::timeline
2015 Crossbeam — epoch reclamation arrives as a Rust library.
2004 Fraser's thesis — epoch-based reclamation described in "Practical lock-freedom".
2004 Michael's hazard pointers — the journal paper on safe reclamation for lock-free objects.
:::

:::icon-cards accent
clock | Retire is not free | Unlinking hides a node from new readers only.
shield | Readers must announce | Either which node they hold, or that they are inside.
chip | Pay per node or per visit | That is the throughput difference.
flag | Plan for the sleeper | Ask what one stuck thread does to your memory use.
:::

[Part three](/writing/memory-ordering-in-practice) looks at the memory orderings that make all of these
announcements visible in the right order.
