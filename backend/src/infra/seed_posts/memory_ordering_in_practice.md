The Rust memory model docs are precise and cold. On a hot path you need a smaller
question: *what synchronization does this atomic actually guarantee?*

This is part three of the [lock-free series](/writing/writing-a-lock-free-queue-from-scratch) —
after [ABA/tagging](/writing/writing-a-lock-free-queue-from-scratch) and [reclamation](/writing/reclaiming-memory-hazard-pointers-vs-epochs).
The marker traits underneath all of it are covered in
[[concurrency-send-sync-and-async|Send, Sync, and async]].

:::meta-pills
Language | Rust
Series | Lock-free, part three
Model | The C++20 atomics model, minus consume
Default | Acquire and Release
:::

:::section why order is a question at all
:::

You write two stores, one after the other. Nothing obliges another thread to see them in that order.
The compiler may move them, because in a single thread nobody could tell. The processor may let a later
operation become visible before an earlier one, because waiting would be slow. Single-threaded code
never notices. Two threads sharing memory notice immediately, or worse, once a month.

An `Ordering` argument is how you buy back exactly as much order as you need. It does not make the
operation more atomic. Every atomic operation is already indivisible, even `Relaxed`. The argument says
what *other* memory accesses may not move around it, and what another thread is entitled to conclude
when it sees your value.

:::mermaid
flowchart TD
  A[Your source order] --> B[Compiler may reorder]
  B --> C[CPU may reorder or buffer]
  C --> D[What another core observes]
  E[Ordering argument] -.limits.-> B
  E -.limits.-> C
:::

:::grid
:::gitem Sequenced-before
The order of operations within one thread, as written.
:::
:::gitem Synchronizes-with
A link between threads, made when an acquire load reads what a release store wrote.
:::
:::gitem Happens-before
Chains of the two above. If a write happens-before a read, the read cannot miss it.
:::
:::gitem Data race
Two threads touching the same non-atomic data, at least one writing, with no happens-before between
them. In Rust that is undefined behaviour.
:::
:::

:::quote
Ordering is not about when a write happens. It is about what else you are allowed to believe once you see it.
:::

## The three you use daily

:::cards
:::card worker "Relaxed" "owns: atomicity only"
- counters, statistics
- no cross-thread ordering
Cheapest. Don't use for publishing a pointer others will dereference.
:::
:::card queue "Acquire / Release" "owns: publish-subscribe"
- Release store after writing data
- Acquire load before reading it
The default pattern for lock-free handoff.
:::
:::card ring "SeqCst" "owns: global order"
- rare in app code
- debugging heisenbugs
Strongest, slowest. Reach for it when weaker orders fail and you need proof.
:::
:::

:::diagram "The orderings by how much they promise. Higher rungs include the lower guarantees"
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg">
<title>A ladder from Relaxed through Acquire and Release, then AcqRel, to SeqCst</title>
<rect x="200" y="16" width="240" height="44" rx="8" fill="var(--vio-bg)" stroke="var(--vio)"/>
<text x="320" y="36" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="12">SeqCst</text>
<text x="320" y="52" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">one order all threads agree on</text>
<rect x="200" y="78" width="240" height="44" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<text x="320" y="98" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">AcqRel</text>
<text x="320" y="114" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">both, for read-modify-write</text>
<rect x="60" y="140" width="240" height="44" rx="8" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="180" y="160" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">Acquire (loads)</text>
<text x="180" y="176" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">later work stays after</text>
<rect x="340" y="140" width="240" height="44" rx="8" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="460" y="160" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">Release (stores)</text>
<text x="460" y="176" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">earlier work stays before</text>
<rect x="200" y="202" width="240" height="44" rx="8" fill="none" stroke="var(--dim)" stroke-dasharray="5 4"/>
<text x="320" y="222" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">Relaxed</text>
<text x="320" y="238" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">atomic, and nothing more</text>
</svg>
:::

:::tabs
:::tab "Relaxed"
:::concept perf "What you get"
The operation is indivisible, and all threads agree on the order of changes to that one variable. A
thread will not see it go backwards. Nothing is said about any other memory.
:::
:::concept rust "Good fit"
A hit counter, a statistics total, an id generator. The number itself is the whole message.
:::
:::
:::tab "Acquire / Release"
:::concept dist "What you get"
When an acquire load reads the value a release store wrote, everything the writer did before the store
is visible to the reader after the load.
:::
:::concept rust "Good fit"
Handing over data through a flag or a pointer, and building locks. Locking is an acquire and unlocking
is a release.
:::
:::
:::tab "SeqCst"
:::concept micro "What you get"
Acquire and release behaviour, plus a single total order over all SeqCst operations that every thread
observes consistently.
:::
:::concept rust "Good fit"
Algorithms where each thread writes its own flag and then reads the other's.
:::
:::
:::

## A handoff that works

```rust filename="handoff.rs" highlight="4-5"
data.write(payload);
ready.store(true, Ordering::Release);

if ready.load(Ordering::Acquire) {
    let v = data.read();
}
```

Read it as a contract between two threads. The first two lines belong to the producer, the rest to the
consumer. The release store says: everything I did before this is part of the message. The acquire load
says: if I see your flag, I want the whole message. Neither half works alone. A release store read by a
relaxed load synchronizes nothing.

:::diagram-sequence
:::step "Before anything happens, data is empty and ready is false"
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg">
<title>Before anything happens, data is empty and ready is false</title>
<defs><marker id="mo-s1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5 z" fill="var(--dim)"/></marker></defs>
<rect x="20" y="24" width="190" height="60" rx="7" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="115.0" y="51.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">Producer</text>
<text x="115.0" y="67.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">idle</text>
<rect x="430" y="24" width="190" height="60" rx="7" fill="var(--vio-bg)" stroke="var(--vio)"/>
<text x="525.0" y="51.0" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="12">Consumer</text>
<text x="525.0" y="67.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">idle</text>
<rect x="225" y="118" width="90" height="46" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<text x="270.0" y="138.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">data</text>
<text x="270.0" y="154.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">empty</text>
<rect x="325" y="118" width="90" height="46" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<text x="370.0" y="138.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">ready</text>
<text x="370.0" y="154.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">false</text>
<text x="320" y="184" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">shared memory</text>
<text x="320" y="218" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12">The consumer may look at ready at any time.</text>
<text x="320" y="240" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">It may not look at data yet.</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 294" xmlns="http://www.w3.org/2000/svg" role="img">
<title>Before anything happens, data is empty and ready is false</title>
<defs><marker id="mo-s1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5 z" fill="var(--dim)" /></marker></defs>
<rect x="4" y="4" width="120" height="60" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" />
<text x="64" y="30" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">Producer</text>
<text x="64" y="49" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">idle</text>
<rect x="248" y="4" width="120" height="60" rx="7" fill="var(--vio-bg)" stroke="var(--vio)" />
<text x="308" y="30" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="13">Consumer</text>
<text x="308" y="49" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">idle</text>
<rect x="64" y="118" width="112" height="54" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" />
<text x="120" y="141" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">data</text>
<text x="120" y="160" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">empty</text>
<rect x="196" y="118" width="112" height="54" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" />
<text x="252" y="141" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">ready</text>
<text x="252" y="160" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">false</text>
<text x="186" y="192" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">shared memory</text>
<text x="186" y="220" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">The consumer may look at ready at any time.</text>
<text x="186" y="262" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">It may not look at data yet.</text>
</svg>
:::
:::step "The producer writes the payload with an ordinary store"
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg">
<title>The producer writes the payload with an ordinary store</title>
<defs><marker id="mo-s2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5 z" fill="var(--dim)"/></marker></defs>
<rect x="20" y="24" width="190" height="60" rx="7" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="115.0" y="51.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">Producer</text>
<text x="115.0" y="67.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">write data</text>
<rect x="430" y="24" width="190" height="60" rx="7" fill="var(--vio-bg)" stroke="var(--vio)"/>
<text x="525.0" y="51.0" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="12">Consumer</text>
<text x="525.0" y="67.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">idle</text>
<rect x="225" y="118" width="90" height="46" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<text x="270.0" y="138.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">data</text>
<text x="270.0" y="154.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">42</text>
<rect x="325" y="118" width="90" height="46" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<text x="370.0" y="138.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">ready</text>
<text x="370.0" y="154.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">false</text>
<text x="320" y="184" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">shared memory</text>
<line x1="150" y1="84" x2="222" y2="130" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#mo-s2)"/>
<text x="320" y="218" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12">Nothing yet forces other cores to see 42.</text>
<text x="320" y="240" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">The write is private as far as the model cares.</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 294" xmlns="http://www.w3.org/2000/svg" role="img">
<title>The producer writes the payload with an ordinary store</title>
<defs><marker id="mo-s2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5 z" fill="var(--dim)" /></marker></defs>
<rect x="4" y="4" width="120" height="60" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" />
<text x="64" y="30" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">Producer</text>
<text x="64" y="49" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">write data</text>
<rect x="248" y="4" width="120" height="60" rx="7" fill="var(--vio-bg)" stroke="var(--vio)" />
<text x="308" y="30" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="13">Consumer</text>
<text x="308" y="49" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">idle</text>
<rect x="64" y="118" width="112" height="54" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" />
<text x="120" y="141" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">data</text>
<text x="120" y="160" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">42</text>
<rect x="196" y="118" width="112" height="54" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" />
<text x="252" y="141" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">ready</text>
<text x="252" y="160" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">false</text>
<text x="186" y="192" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">shared memory</text>
<line x1="92" y1="64" x2="92" y2="116" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#mo-s2)" />
<text x="186" y="220" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">Nothing yet forces other cores to see 42.</text>
<text x="186" y="262" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">The write is private as</text>
<text x="186" y="279.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">far as the model cares.</text>
</svg>
:::
:::step "A Release store sets ready and seals the earlier writes into the message"
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg">
<title>A Release store sets ready and seals the earlier writes into the message</title>
<defs><marker id="mo-s3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5 z" fill="var(--dim)"/></marker></defs>
<rect x="20" y="24" width="190" height="60" rx="7" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="115.0" y="51.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">Producer</text>
<text x="115.0" y="67.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">store ready</text>
<rect x="430" y="24" width="190" height="60" rx="7" fill="var(--vio-bg)" stroke="var(--vio)"/>
<text x="525.0" y="51.0" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="12">Consumer</text>
<text x="525.0" y="67.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">idle</text>
<rect x="225" y="118" width="90" height="46" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<text x="270.0" y="138.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">data</text>
<text x="270.0" y="154.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">42</text>
<rect x="325" y="118" width="90" height="46" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<text x="370.0" y="138.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">ready</text>
<text x="370.0" y="154.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">true</text>
<text x="320" y="184" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">shared memory</text>
<line x1="170" y1="84" x2="345" y2="116" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#mo-s3)"/>
<text x="320" y="218" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12">The payload write may not sink below this store.</text>
<text x="320" y="240" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">A release on its own synchronizes with nobody.</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 294" xmlns="http://www.w3.org/2000/svg" role="img">
<title>A Release store sets ready and seals the earlier writes into the message</title>
<defs><marker id="mo-s3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5 z" fill="var(--dim)" /></marker></defs>
<rect x="4" y="4" width="120" height="60" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" />
<text x="64" y="30" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">Producer</text>
<text x="64" y="49" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">store ready</text>
<rect x="248" y="4" width="120" height="60" rx="7" fill="var(--vio-bg)" stroke="var(--vio)" />
<text x="308" y="30" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="13">Consumer</text>
<text x="308" y="49" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">idle</text>
<rect x="64" y="118" width="112" height="54" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" />
<text x="120" y="141" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">data</text>
<text x="120" y="160" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">42</text>
<rect x="196" y="118" width="112" height="54" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" />
<text x="252" y="141" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">ready</text>
<text x="252" y="160" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">true</text>
<text x="186" y="192" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">shared memory</text>
<path stroke="var(--dim)" stroke-width="1.5" marker-end="url(#mo-s3)" d="M108 64 L108 84 Q108 92 116 92 L220 92 Q228 92 228 100 L228 116" fill="none" />
<text x="186" y="220" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">The payload write may not</text>
<text x="186" y="237.6" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">sink below this store.</text>
<text x="186" y="262" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">A release on its own synchronizes with nobody.</text>
</svg>
:::
:::step "An Acquire load reads true and the two threads synchronize"
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg">
<title>An Acquire load reads true and the two threads synchronize</title>
<defs><marker id="mo-s4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5 z" fill="var(--dim)"/></marker></defs>
<rect x="20" y="24" width="190" height="60" rx="7" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="115.0" y="51.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">Producer</text>
<text x="115.0" y="67.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">done</text>
<rect x="430" y="24" width="190" height="60" rx="7" fill="var(--vio-bg)" stroke="var(--vio)"/>
<text x="525.0" y="51.0" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="12">Consumer</text>
<text x="525.0" y="67.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">load ready</text>
<rect x="225" y="118" width="90" height="46" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<text x="270.0" y="138.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">data</text>
<text x="270.0" y="154.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">42</text>
<rect x="325" y="118" width="90" height="46" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<text x="370.0" y="138.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">ready</text>
<text x="370.0" y="154.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">true</text>
<text x="320" y="184" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">shared memory</text>
<line x1="415" y1="130" x2="466" y2="86" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#mo-s4)"/>
<line x1="214" y1="46" x2="426" y2="46" stroke="var(--dim)" stroke-width="1.5" stroke-dasharray="5 4" marker-end="url(#mo-s4)"/>
<text x="320" y="38" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11">synchronizes-with</text>
<text x="320" y="218" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12">Reading the released value creates the link.</text>
<text x="320" y="240" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">Later reads may not float above this load.</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 294" xmlns="http://www.w3.org/2000/svg" role="img">
<title>An Acquire load reads true and the two threads synchronize</title>
<defs><marker id="mo-s4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5 z" fill="var(--dim)" /></marker></defs>
<rect x="4" y="4" width="120" height="60" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" />
<text x="64" y="30" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">Producer</text>
<text x="64" y="49" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">done</text>
<rect x="248" y="4" width="120" height="60" rx="7" fill="var(--vio-bg)" stroke="var(--vio)" />
<text x="308" y="30" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="13">Consumer</text>
<text x="308" y="49" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">load ready</text>
<rect x="64" y="118" width="112" height="54" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" />
<text x="120" y="141" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">data</text>
<text x="120" y="160" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">42</text>
<rect x="196" y="118" width="112" height="54" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" />
<text x="252" y="141" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">ready</text>
<text x="252" y="160" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">true</text>
<text x="186" y="192" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">shared memory</text>
<line x1="278" y1="118" x2="278" y2="66" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#mo-s4)" />
<line x1="126" y1="50" x2="246" y2="50" stroke="var(--dim)" stroke-width="1.5" stroke-dasharray="5 4" marker-end="url(#mo-s4)" />
<text x="186" y="22" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">synchronizes</text>
<text x="186" y="39.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">with</text>
<text x="186" y="220" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">Reading the released value creates the link.</text>
<text x="186" y="262" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">Later reads may not float above this load.</text>
</svg>
:::
:::step "The consumer reads data and is guaranteed to see the payload"
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg">
<title>The consumer reads data and is guaranteed to see the payload</title>
<defs><marker id="mo-s5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5 z" fill="var(--dim)"/></marker></defs>
<rect x="20" y="24" width="190" height="60" rx="7" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="115.0" y="51.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">Producer</text>
<text x="115.0" y="67.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">done</text>
<rect x="430" y="24" width="190" height="60" rx="7" fill="var(--vio-bg)" stroke="var(--vio)"/>
<text x="525.0" y="51.0" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="12">Consumer</text>
<text x="525.0" y="67.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">read data: 42</text>
<rect x="225" y="118" width="90" height="46" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<text x="270.0" y="138.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">data</text>
<text x="270.0" y="154.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">42</text>
<rect x="325" y="118" width="90" height="46" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<text x="370.0" y="138.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">ready</text>
<text x="370.0" y="154.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">true</text>
<text x="320" y="184" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">shared memory</text>
<line x1="270" y1="116" x2="456" y2="86" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#mo-s5)"/>
<line x1="214" y1="46" x2="426" y2="46" stroke="var(--dim)" stroke-width="1.5" stroke-dasharray="5 4" marker-end="url(#mo-s5)"/>
<text x="320" y="38" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11">happens-before</text>
<text x="320" y="218" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12">The write happens-before the read.</text>
<text x="320" y="240" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">No lock, no SeqCst, no fence by hand.</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 294" xmlns="http://www.w3.org/2000/svg" role="img">
<title>The consumer reads data and is guaranteed to see the payload</title>
<defs><marker id="mo-s5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5 z" fill="var(--dim)" /></marker></defs>
<rect x="4" y="4" width="120" height="60" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" />
<text x="64" y="30" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">Producer</text>
<text x="64" y="49" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">done</text>
<rect x="248" y="4" width="120" height="60" rx="7" fill="var(--vio-bg)" stroke="var(--vio)" />
<text x="308" y="30" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="13">Consumer</text>
<text x="308" y="49" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">read data: 42</text>
<rect x="64" y="118" width="112" height="54" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" />
<text x="120" y="141" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">data</text>
<text x="120" y="160" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">42</text>
<rect x="196" y="118" width="112" height="54" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" />
<text x="252" y="141" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">ready</text>
<text x="252" y="160" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">true</text>
<text x="186" y="192" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">shared memory</text>
<path stroke="var(--dim)" stroke-width="1.5" marker-end="url(#mo-s5)" d="M144 118 L144 100 Q144 92 152 92 L292 92 Q300 92 300 84 L300 66" fill="none" />
<line x1="126" y1="50" x2="246" y2="50" stroke="var(--dim)" stroke-width="1.5" stroke-dasharray="5 4" marker-end="url(#mo-s5)" />
<text x="186" y="22" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">happens</text>
<text x="186" y="39.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">before</text>
<text x="186" y="220" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">The write happens-before the read.</text>
<text x="186" y="262" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">No lock, no SeqCst, no fence by hand.</text>
</svg>
:::
:::step "With Relaxed on the flag the chain is broken"
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg">
<title>With Relaxed on the flag the chain is broken</title>
<defs><marker id="mo-s6" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5 z" fill="var(--dim)"/></marker></defs>
<rect x="20" y="24" width="190" height="60" rx="7" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="115.0" y="51.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">Producer</text>
<text x="115.0" y="67.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">done</text>
<rect x="430" y="24" width="190" height="60" rx="7" fill="var(--vio-bg)" stroke="var(--vio)"/>
<text x="525.0" y="51.0" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="12">Consumer</text>
<text x="525.0" y="67.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">read data: ?</text>
<rect x="225" y="118" width="90" height="46" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<text x="270.0" y="138.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">data</text>
<text x="270.0" y="154.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">42 ?</text>
<rect x="325" y="118" width="90" height="46" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<text x="370.0" y="138.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">ready</text>
<text x="370.0" y="154.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">true</text>
<text x="320" y="184" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">shared memory</text>
<line x1="270" y1="116" x2="456" y2="86" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#mo-s6)"/>
<text x="320" y="50" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11">no synchronizes-with link</text>
<text x="320" y="218" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12">Seeing ready = true now proves nothing about data.</text>
<text x="320" y="240" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">Reading plain data here is a data race.</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 294" xmlns="http://www.w3.org/2000/svg" role="img">
<title>With Relaxed on the flag the chain is broken</title>
<defs><marker id="mo-s6" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5 z" fill="var(--dim)" /></marker></defs>
<rect x="4" y="4" width="120" height="60" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" />
<text x="64" y="30" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">Producer</text>
<text x="64" y="49" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">done</text>
<rect x="248" y="4" width="120" height="60" rx="7" fill="var(--vio-bg)" stroke="var(--vio)" />
<text x="308" y="30" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="13">Consumer</text>
<text x="308" y="49" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">read data: ?</text>
<rect x="64" y="118" width="112" height="54" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" />
<text x="120" y="141" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">data</text>
<text x="120" y="160" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">42 ?</text>
<rect x="196" y="118" width="112" height="54" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" />
<text x="252" y="141" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">ready</text>
<text x="252" y="160" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">true</text>
<text x="186" y="192" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">shared memory</text>
<path stroke="var(--dim)" stroke-width="1.5" marker-end="url(#mo-s6)" d="M144 118 L144 100 Q144 92 152 92 L292 92 Q300 92 300 84 L300 66" fill="none" />
<text x="186" y="22" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">no link</text>
<text x="186" y="39.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">between them</text>
<text x="186" y="220" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">Seeing ready = true now</text>
<text x="186" y="237.6" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">proves nothing about data.</text>
<text x="186" y="262" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">Reading plain data here is a data race.</text>
</svg>
:::
:::

:::callout danger "The condition matters"
The guarantee applies only when the load actually **reads the value the store wrote**. If `ready` still
reads false, you have learned nothing about `data`, and you must not touch it. That is why the read sits
inside the `if`.
:::

:::math
W_{data} \xrightarrow{\text{sequenced}} W^{rel}_{ready} \xrightarrow{\text{synchronizes}} R^{acq}_{ready} \xrightarrow{\text{sequenced}} R_{data}
:::

:::accordion 1 "Write the payload" "plain memory, private for now" blue open
:::decision No atomics needed
Only one thread touches the data at this point, so an ordinary write is correct.
:::
:::
:::accordion 2 "Publish" "the release store" amber
:::decision Everything above stays above
Neither the compiler nor the processor may move the payload write below this store.
:::
:::
:::accordion 3 "Observe" "the acquire load" green
:::decision Everything below stays below
The read of the payload cannot be moved, or speculated into visibility, ahead of seeing the flag.
:::
:::
:::accordion 4 "Consume" "read without further ceremony" purple
:::decision Ownership has moved
The producer must not touch the payload again unless it is handed back through another synchronization.
:::
:::

:::section a counter, where Relaxed is right
:::

## When Relaxed is fine

```rust filename="stats.rs"
static REQUESTS: AtomicU64 = AtomicU64::new(0);

pub fn record() {
    REQUESTS.fetch_add(1, Ordering::Relaxed);
}

pub fn total() -> u64 {
    REQUESTS.load(Ordering::Relaxed)
}
```

No increment is ever lost, because `fetch_add` is atomic at every ordering. What you do not get is any
link between this number and anything else. A reader may see the new total before it sees the log line
or the response that caused it. For a dashboard that is perfectly acceptable. For "the count reached
ten, so all ten results are in the vector" it is a bug.

:::callout success "A quick test"
Ask what the reader does after seeing the value. If it only displays or adds up the number, `Relaxed`
is enough. If it goes on to read other memory *because* of the number, you need acquire and release.
:::

## The case that needs SeqCst

Two threads each raise their own flag and then check the other's. With only acquire and release, both
can read the old value and both proceed. A release store followed by an acquire load of a *different*
variable is free to be observed out of order.

```rust filename="dekker.rs"
// thread one
a.store(true, SeqCst);
if !b.load(SeqCst) { /* enter */ }

// thread two
b.store(true, SeqCst);
if !a.load(SeqCst) { /* enter */ }
```

With `SeqCst` on all four operations there is one agreed order, so at least one thread must see the
other's flag.

:::matrix
| Pattern | Store side | Load side |
|---|---|---|
| Statistics counter | Relaxed | Relaxed |
| Publish data through a flag | Release | Acquire |
| Take and give back a lock | Release on unlock | Acquire on lock |
| Update a shared node with CAS | AcqRel on success | Acquire on failure if you follow the pointer |
| Two flags, each checks the other | SeqCst | SeqCst |
:::

:::details "Compare-and-swap takes two orderings"
`compare_exchange` has one ordering for success and another for failure. A failed CAS writes nothing, so
its ordering describes only a load: it cannot be `Release` or `AcqRel`. If the failed value is a pointer
that you are about to dereference, use `Acquire` there. If you only retry with the number, `Relaxed` is
fine.
:::

:::signals
:::signal It passed on my laptop
x86 gives ordinary loads and stores much of the acquire and release behaviour in hardware. A missing
ordering can stay hidden there and appear on ARM.
:::
:::signal The compiler is also in play
Even on strong hardware the compiler reorders according to the orderings you wrote, not according to the
chip you happen to have.
:::
:::signal Volatile is not a substitute
A volatile access is for device memory. It does not create happens-before between threads.
:::
:::

:::aside 🦀 "Ferris' hot tip"
If you're mixing atomics and mutexes on the same data, stop — pick one story. Hybrid
"mostly lock-free" code is where ordering bugs hide for months.
:::

:::callout warn "Stronger is not a fix"
Changing everything to `SeqCst` can hide a mistake without removing it. It cannot turn two separate
operations into one atomic step, and it does nothing for a non-atomic access that has no
synchronization at all.
:::

## Checking your work

:::stack
loom | explores interleavings and permitted reorderings in a small model
miri | finds data races and some weak memory outcomes in tests it runs
ThreadSanitizer | detects races in a native build at run time
crossbeam | ready-made queues and reclamation, so you write less of this
:::

:::timeline
2015 Rust 1.0 — atomics arrive with orderings taken from the C++ model.
2011 C11 and C++11 — the languages gain a formal multithreaded memory model.
1979 Lamport — defines sequential consistency for multiprocessors.
:::

## When to read the spec

Before you ship a general-purpose concurrent crate. Before you argue on Twitter.
For application queues and metrics, Acquire/Release + `crossbeam` gets you home.

:::icon-cards accent
chip | Atomic is not ordered | Indivisibility and visibility order are separate promises.
network | Pairs, not singles | A release means something only to an acquire that reads it.
flag | Relaxed for lone numbers | If nothing else depends on the value, order nothing.
shield | Reach for SeqCst with a reason | Know which two operations must not be seen out of order.
:::
