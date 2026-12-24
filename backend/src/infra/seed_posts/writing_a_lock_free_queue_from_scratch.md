A compare-and-swap only checks a pointer's *value* — not its history. That gap
is the **ABA problem**, and it's the reason a naive lock-free stack corrupts under
contention.

:::meta-pills
Language | Rust
Series | Lock-free, part one
Level | Comfortable with unsafe
Core idea | Compare the history, not just the address
:::

This post starts with the smallest broken loop, shows exactly how it breaks, fixes it, and then
builds the queue most real libraries are descended from: the Michael–Scott queue, with its odd but
essential step where one thread finishes another thread's work.

:::section what a CAS really promises
:::

A compare-and-swap is one indivisible instruction with a very narrow promise. You give it an address,
the value you expect to find there, and the value you want to put there. If the current value equals
the expected one, it writes the new value and reports success. If not, it writes nothing and hands you
what it found. That is all. It does not know how long ago you read the value, how many times it has
changed since, or whether the thing the pointer refers to is still the same thing.

Lock-free structures are built by turning that narrow promise into a retry loop: read the shared
state, compute the state you want, and ask the CAS to install it only if nothing moved. If something
did move, go round again with fresh information.

:::mermaid
flowchart LR
  A[Load head] --> B[Read head.next]
  B --> C{CAS head: old to next}
  C -- success --> D[Node is ours]
  C -- failure --> A
:::

:::cards
:::card blue "Blocking" "owns: a lock"
- mutex
- simple
A stalled lock holder stalls everyone waiting behind it.
:::
:::card teal "Lock-free" "owns: system progress"
- CAS loops
- retries
Some thread always completes, even if a particular one keeps losing.
:::
:::card green "Wait-free" "owns: per-thread progress"
- bounded steps
- hard
Every thread finishes in a bounded number of its own steps.
:::
:::

## The ABA problem

```rust filename="queue.rs" highlight="3"
loop {
    let head = self.head.load(Ordering::Acquire);
    let next = unsafe { (*head).next };  // danger lives here
    if self.head.compare_exchange(head, next, Acquire, Relaxed).is_ok() {
        break;
    }
}
```

:::aside 🦀 "Ferris' hot tip"
If you free that node between the `load` and the `compare_exchange`, another
thread can reuse the exact same address — same pointer value, totally different
node. CAS says "looks fine!" and you've corrupted the queue. That's ABA.
:::

The snippet is the pop side of a linked list, with the empty-list check left out to keep the shape
visible. It reads two things at two different moments: the head, and then the head's successor. The CAS
only re-checks the first. Everything it installs as the new head comes from the second read, which
nothing validates.

The name describes the history of the location as seen by a slow thread: it held `A`, then something
else, then `A` again. To a comparison of values, that history is invisible. Step through it below.

:::diagram-sequence
:::step "Thread 1 reads head = A and next = B, then is paused"
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg">
<title>Thread 1 reads head = A and next = B, then is paused</title>
<defs><marker id="wl-s1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5 z" fill="var(--dim)"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">THE LIST</text>
<rect x="20" y="36" width="100" height="40" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<text x="70.0" y="53.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">head</text>
<text x="70.0" y="69.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">A, tag 0</text>
<line x1="120" y1="56" x2="168" y2="56" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#wl-s1)"/>
<rect x="170" y="36" width="100" height="40" rx="7" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="220.0" y="53.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">A</text>
<text x="220.0" y="69.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">node</text>
<line x1="270" y1="56" x2="318" y2="56" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#wl-s1)"/>
<rect x="320" y="36" width="100" height="40" rx="7" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="370.0" y="53.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">B</text>
<text x="370.0" y="69.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">node</text>
<line x1="420" y1="56" x2="468" y2="56" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#wl-s1)"/>
<rect x="470" y="36" width="100" height="40" rx="7" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="520.0" y="53.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">C</text>
<text x="520.0" y="69.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">node</text>
<rect x="20" y="156" width="290" height="50" rx="7" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="165.0" y="178.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">Thread 1</text>
<text x="165.0" y="194.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">seen: A, next: B</text>
<rect x="330" y="156" width="290" height="50" rx="7" fill="var(--vio-bg)" stroke="var(--vio)"/>
<text x="475.0" y="178.0" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="12">Thread 2</text>
<text x="475.0" y="194.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">idle</text>
<text x="320" y="232" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12">Thread 1 now plans: CAS(head, A, B)</text>
<text x="320" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">The plan depends on both reads staying true.</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 306" xmlns="http://www.w3.org/2000/svg" role="img">
<title>Thread 1 reads head = A and next = B, then is paused</title>
<defs><marker id="wl-s1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5 z" fill="var(--dim)" /></marker></defs>
<text x="8" y="16" fill="var(--dim)" font-family="var(--mono)" font-size="13">THE LIST</text>
<rect x="4" y="28" width="79" height="48" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" />
<text x="43.5" y="48" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">head</text>
<text x="43.5" y="66" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">A, tag 0</text>
<line x1="83" y1="52" x2="97" y2="52" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#wl-s1)" />
<rect x="99" y="28" width="79" height="48" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" />
<text x="138.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">A</text>
<text x="138.5" y="66" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">node</text>
<line x1="178" y1="52" x2="192" y2="52" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#wl-s1)" />
<rect x="194" y="28" width="79" height="48" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" />
<text x="233.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">B</text>
<text x="233.5" y="66" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">node</text>
<line x1="273" y1="52" x2="287" y2="52" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#wl-s1)" />
<rect x="289" y="28" width="79" height="48" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" />
<text x="328.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">C</text>
<text x="328.5" y="66" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">node</text>
<rect x="4" y="148" width="176" height="56" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" />
<text x="92" y="172" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">Thread 1</text>
<text x="92" y="191" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">seen: A, next: B</text>
<rect x="192" y="148" width="176" height="56" rx="7" fill="var(--vio-bg)" stroke="var(--vio)" />
<text x="280" y="172" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="13">Thread 2</text>
<text x="280" y="191" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">idle</text>
<text x="186" y="232" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">Thread 1 now plans: CAS(head, A, B)</text>
<text x="186" y="274" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">The plan depends on both reads staying true.</text>
</svg>
:::
:::step "Thread 2 pops A and frees it"
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg">
<title>Thread 2 pops A and frees it</title>
<defs><marker id="wl-s2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5 z" fill="var(--dim)"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">THE LIST</text>
<rect x="20" y="36" width="100" height="40" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<text x="70.0" y="53.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">head</text>
<text x="70.0" y="69.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">B, tag 1</text>
<line x1="120" y1="56" x2="168" y2="56" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#wl-s2)"/>
<rect x="170" y="36" width="100" height="40" rx="7" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="220.0" y="53.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">B</text>
<text x="220.0" y="69.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">node</text>
<line x1="270" y1="56" x2="318" y2="56" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#wl-s2)"/>
<rect x="320" y="36" width="100" height="40" rx="7" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="370.0" y="53.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">C</text>
<text x="370.0" y="69.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">node</text>
<rect x="170" y="96" width="100" height="34" rx="7" fill="none" stroke="var(--dim)" stroke-dasharray="5 4"/>
<text x="220.0" y="117.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">A freed</text>
<rect x="20" y="156" width="290" height="50" rx="7" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="165.0" y="178.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">Thread 1</text>
<text x="165.0" y="194.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">paused</text>
<rect x="330" y="156" width="290" height="50" rx="7" fill="var(--vio-bg)" stroke="var(--vio)"/>
<text x="475.0" y="178.0" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="12">Thread 2</text>
<text x="475.0" y="194.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">popped A</text>
<text x="320" y="232" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12">The address of A is back with the allocator.</text>
<text x="320" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">Thread 1 knows nothing about this.</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 306" xmlns="http://www.w3.org/2000/svg" role="img">
<title>Thread 2 pops A and frees it</title>
<defs><marker id="wl-s2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5 z" fill="var(--dim)" /></marker></defs>
<text x="8" y="16" fill="var(--dim)" font-family="var(--mono)" font-size="13">THE LIST</text>
<rect x="4" y="28" width="79" height="48" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" />
<text x="43.5" y="48" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">head</text>
<text x="43.5" y="66" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">B, tag 1</text>
<line x1="83" y1="52" x2="97" y2="52" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#wl-s2)" />
<rect x="99" y="28" width="79" height="48" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" />
<text x="138.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">B</text>
<text x="138.5" y="66" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">node</text>
<line x1="178" y1="52" x2="192" y2="52" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#wl-s2)" />
<rect x="194" y="28" width="79" height="48" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" />
<text x="233.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">C</text>
<text x="233.5" y="66" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">node</text>
<rect x="99" y="88" width="79" height="34" rx="7" fill="none" stroke="var(--dim)" stroke-dasharray="5 4" />
<text x="138.5" y="109.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">A freed</text>
<rect x="4" y="148" width="176" height="56" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" />
<text x="92" y="172" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">Thread 1</text>
<text x="92" y="191" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">paused</text>
<rect x="192" y="148" width="176" height="56" rx="7" fill="var(--vio-bg)" stroke="var(--vio)" />
<text x="280" y="172" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="13">Thread 2</text>
<text x="280" y="191" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">popped A</text>
<text x="186" y="232" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">The address of A is back with the allocator.</text>
<text x="186" y="274" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">Thread 1 knows nothing about this.</text>
</svg>
:::
:::step "Thread 2 pops B and frees it too"
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg">
<title>Thread 2 pops B and frees it too</title>
<defs><marker id="wl-s3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5 z" fill="var(--dim)"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">THE LIST</text>
<rect x="20" y="36" width="100" height="40" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<text x="70.0" y="53.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">head</text>
<text x="70.0" y="69.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">C, tag 2</text>
<line x1="120" y1="56" x2="168" y2="56" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#wl-s3)"/>
<rect x="170" y="36" width="100" height="40" rx="7" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="220.0" y="53.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">C</text>
<text x="220.0" y="69.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">node</text>
<rect x="170" y="96" width="100" height="34" rx="7" fill="none" stroke="var(--dim)" stroke-dasharray="5 4"/>
<text x="220.0" y="117.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">A freed</text>
<rect x="320" y="96" width="100" height="34" rx="7" fill="none" stroke="var(--dim)" stroke-dasharray="5 4"/>
<text x="370.0" y="117.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">B freed</text>
<rect x="20" y="156" width="290" height="50" rx="7" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="165.0" y="178.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">Thread 1</text>
<text x="165.0" y="194.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">paused</text>
<rect x="330" y="156" width="290" height="50" rx="7" fill="var(--vio-bg)" stroke="var(--vio)"/>
<text x="475.0" y="178.0" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="12">Thread 2</text>
<text x="475.0" y="194.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">popped B</text>
<text x="320" y="232" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12">B is gone, but Thread 1 still intends to install it.</text>
<text x="320" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">A stale pointer is sitting in a local variable.</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 306" xmlns="http://www.w3.org/2000/svg" role="img">
<title>Thread 2 pops B and frees it too</title>
<defs><marker id="wl-s3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5 z" fill="var(--dim)" /></marker></defs>
<text x="8" y="16" fill="var(--dim)" font-family="var(--mono)" font-size="13">THE LIST</text>
<rect x="4" y="28" width="79" height="48" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" />
<text x="43.5" y="48" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">head</text>
<text x="43.5" y="66" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">C, tag 2</text>
<line x1="83" y1="52" x2="97" y2="52" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#wl-s3)" />
<rect x="99" y="28" width="79" height="48" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" />
<text x="138.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">C</text>
<text x="138.5" y="66" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">node</text>
<rect x="99" y="88" width="79" height="34" rx="7" fill="none" stroke="var(--dim)" stroke-dasharray="5 4" />
<text x="138.5" y="109.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">A freed</text>
<rect x="194" y="88" width="79" height="34" rx="7" fill="none" stroke="var(--dim)" stroke-dasharray="5 4" />
<text x="233.5" y="109.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">B freed</text>
<rect x="4" y="148" width="176" height="56" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" />
<text x="92" y="172" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">Thread 1</text>
<text x="92" y="191" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">paused</text>
<rect x="192" y="148" width="176" height="56" rx="7" fill="var(--vio-bg)" stroke="var(--vio)" />
<text x="280" y="172" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="13">Thread 2</text>
<text x="280" y="191" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">popped B</text>
<text x="186" y="232" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">B is gone, but Thread 1</text>
<text x="186" y="249.6" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">still intends to install it.</text>
<text x="186" y="274" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">A stale pointer is sitting</text>
<text x="186" y="291.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">in a local variable.</text>
</svg>
:::
:::step "Thread 2 pushes a new node that lands at the old address of A"
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg">
<title>Thread 2 pushes a new node that lands at the old address of A</title>
<defs><marker id="wl-s4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5 z" fill="var(--dim)"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">THE LIST</text>
<rect x="20" y="36" width="100" height="40" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<text x="70.0" y="53.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">head</text>
<text x="70.0" y="69.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">A, tag 3</text>
<line x1="120" y1="56" x2="168" y2="56" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#wl-s4)"/>
<rect x="170" y="36" width="100" height="40" rx="7" fill="var(--vio-bg)" stroke="var(--vio)"/>
<text x="220.0" y="53.0" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="12">A</text>
<text x="220.0" y="69.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">new node</text>
<line x1="270" y1="56" x2="318" y2="56" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#wl-s4)"/>
<rect x="320" y="36" width="100" height="40" rx="7" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="370.0" y="53.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">C</text>
<text x="370.0" y="69.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">node</text>
<rect x="170" y="96" width="100" height="34" rx="7" fill="none" stroke="var(--dim)" stroke-dasharray="5 4"/>
<text x="220.0" y="117.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">B freed</text>
<rect x="20" y="156" width="290" height="50" rx="7" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="165.0" y="178.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">Thread 1</text>
<text x="165.0" y="194.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">paused</text>
<rect x="330" y="156" width="290" height="50" rx="7" fill="var(--vio-bg)" stroke="var(--vio)"/>
<text x="475.0" y="178.0" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="12">Thread 2</text>
<text x="475.0" y="194.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">pushed at address A</text>
<text x="320" y="232" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12">Same address, different node.</text>
<text x="320" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">Its next pointer is C, not B.</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 306" xmlns="http://www.w3.org/2000/svg" role="img">
<title>Thread 2 pushes a new node that lands at the old address of A</title>
<defs><marker id="wl-s4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5 z" fill="var(--dim)" /></marker></defs>
<text x="8" y="16" fill="var(--dim)" font-family="var(--mono)" font-size="13">THE LIST</text>
<rect x="4" y="28" width="79" height="48" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" />
<text x="43.5" y="48" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">head</text>
<text x="43.5" y="66" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">A, tag 3</text>
<line x1="83" y1="52" x2="97" y2="52" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#wl-s4)" />
<rect x="99" y="28" width="79" height="48" rx="7" fill="var(--vio-bg)" stroke="var(--vio)" />
<text x="138.5" y="48" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="13">A</text>
<text x="138.5" y="66" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">new node</text>
<line x1="178" y1="52" x2="192" y2="52" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#wl-s4)" />
<rect x="194" y="28" width="79" height="48" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" />
<text x="233.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">C</text>
<text x="233.5" y="66" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">node</text>
<rect x="99" y="88" width="79" height="34" rx="7" fill="none" stroke="var(--dim)" stroke-dasharray="5 4" />
<text x="138.5" y="109.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">B freed</text>
<rect x="4" y="148" width="176" height="56" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" />
<text x="92" y="172" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">Thread 1</text>
<text x="92" y="191" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">paused</text>
<rect x="192" y="148" width="176" height="56" rx="7" fill="var(--vio-bg)" stroke="var(--vio)" />
<text x="280" y="172" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="13">Thread 2</text>
<text x="280" y="191" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">pushed at address A</text>
<text x="186" y="232" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">Same address, different node.</text>
<text x="186" y="274" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">Its next pointer is C, not B.</text>
</svg>
:::
:::step "Untagged CAS succeeds and installs the freed node B as head"
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg">
<title>Untagged CAS succeeds and installs the freed node B as head</title>
<defs><marker id="wl-s5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5 z" fill="var(--dim)"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">THE LIST</text>
<rect x="20" y="36" width="100" height="40" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<text x="70.0" y="53.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">head</text>
<text x="70.0" y="69.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">B (bad)</text>
<line x1="120" y1="56" x2="168" y2="56" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#wl-s5)"/>
<rect x="170" y="36" width="100" height="40" rx="7" fill="none" stroke="var(--dim)" stroke-dasharray="5 4"/>
<text x="220.0" y="53.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">B</text>
<text x="220.0" y="69.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">freed!</text>
<rect x="20" y="156" width="290" height="50" rx="7" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="165.0" y="178.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">Thread 1</text>
<text x="165.0" y="194.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">CAS(A to B): success</text>
<rect x="330" y="156" width="290" height="50" rx="7" fill="var(--vio-bg)" stroke="var(--vio)"/>
<text x="475.0" y="178.0" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="12">Thread 2</text>
<text x="475.0" y="194.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">done</text>
<text x="320" y="232" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12">head == A, so the CAS says yes. The list is corrupted.</text>
<text x="320" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">C is unreachable and head points at freed memory.</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 306" xmlns="http://www.w3.org/2000/svg" role="img">
<title>Untagged CAS succeeds and installs the freed node B as head</title>
<defs><marker id="wl-s5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5 z" fill="var(--dim)" /></marker></defs>
<text x="8" y="16" fill="var(--dim)" font-family="var(--mono)" font-size="13">THE LIST</text>
<rect x="4" y="28" width="79" height="48" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" />
<text x="43.5" y="48" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">head</text>
<text x="43.5" y="66" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">B (bad)</text>
<line x1="83" y1="52" x2="97" y2="52" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#wl-s5)" />
<rect x="99" y="28" width="79" height="48" rx="7" fill="none" stroke="var(--dim)" stroke-dasharray="5 4" />
<text x="138.5" y="48" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">B</text>
<text x="138.5" y="66" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">freed!</text>
<rect x="4" y="148" width="176" height="56" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" />
<text x="92" y="172" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">Thread 1</text>
<text x="92" y="191" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">CAS(A to B): success</text>
<rect x="192" y="148" width="176" height="56" rx="7" fill="var(--vio-bg)" stroke="var(--vio)" />
<text x="280" y="172" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="13">Thread 2</text>
<text x="280" y="191" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">done</text>
<text x="186" y="232" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">head == A, so the CAS says</text>
<text x="186" y="249.6" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">yes. The list is corrupted.</text>
<text x="186" y="274" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">C is unreachable and head</text>
<text x="186" y="291.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">points at freed memory.</text>
</svg>
:::
:::step "With a tag, the same CAS compares (A, 0) against (A, 3) and fails"
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg">
<title>With a tag, the same CAS compares (A, 0) against (A, 3) and fails</title>
<defs><marker id="wl-s6" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5 z" fill="var(--dim)"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">THE LIST</text>
<rect x="20" y="36" width="100" height="40" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<text x="70.0" y="53.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">head</text>
<text x="70.0" y="69.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">A, tag 3</text>
<line x1="120" y1="56" x2="168" y2="56" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#wl-s6)"/>
<rect x="170" y="36" width="100" height="40" rx="7" fill="var(--vio-bg)" stroke="var(--vio)"/>
<text x="220.0" y="53.0" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="12">A</text>
<text x="220.0" y="69.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">new node</text>
<line x1="270" y1="56" x2="318" y2="56" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#wl-s6)"/>
<rect x="320" y="36" width="100" height="40" rx="7" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="370.0" y="53.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">C</text>
<text x="370.0" y="69.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">node</text>
<rect x="20" y="156" width="290" height="50" rx="7" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="165.0" y="178.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">Thread 1</text>
<text x="165.0" y="194.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">CAS fails, loops</text>
<rect x="330" y="156" width="290" height="50" rx="7" fill="var(--vio-bg)" stroke="var(--vio)"/>
<text x="475.0" y="178.0" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="12">Thread 2</text>
<text x="475.0" y="194.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">done</text>
<text x="320" y="232" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12">Expected tag 0, found tag 3: retry with fresh reads.</text>
<text x="320" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">Nothing was written, so nothing broke.</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 306" xmlns="http://www.w3.org/2000/svg" role="img">
<title>With a tag, the same CAS compares (A, 0) against (A, 3) and fails</title>
<defs><marker id="wl-s6" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5 z" fill="var(--dim)" /></marker></defs>
<text x="8" y="16" fill="var(--dim)" font-family="var(--mono)" font-size="13">THE LIST</text>
<rect x="4" y="28" width="79" height="48" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" />
<text x="43.5" y="48" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">head</text>
<text x="43.5" y="66" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">A, tag 3</text>
<line x1="83" y1="52" x2="97" y2="52" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#wl-s6)" />
<rect x="99" y="28" width="79" height="48" rx="7" fill="var(--vio-bg)" stroke="var(--vio)" />
<text x="138.5" y="48" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="13">A</text>
<text x="138.5" y="66" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">new node</text>
<line x1="178" y1="52" x2="192" y2="52" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#wl-s6)" />
<rect x="194" y="28" width="79" height="48" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" />
<text x="233.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">C</text>
<text x="233.5" y="66" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">node</text>
<rect x="4" y="148" width="176" height="56" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" />
<text x="92" y="172" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">Thread 1</text>
<text x="92" y="191" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">CAS fails, loops</text>
<rect x="192" y="148" width="176" height="56" rx="7" fill="var(--vio-bg)" stroke="var(--vio)" />
<text x="280" y="172" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="13">Thread 2</text>
<text x="280" y="191" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">done</text>
<text x="186" y="232" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">Expected tag 0, found tag</text>
<text x="186" y="249.6" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">3: retry with fresh reads.</text>
<text x="186" y="274" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">Nothing was written, so nothing broke.</text>
</svg>
:::
:::

:::callout danger "Two bugs, not one"
ABA is the famous one, but line 3 has a second problem. If another thread has already freed `head`,
then `(*head).next` reads freed memory. That is undefined behaviour before the CAS is ever reached,
whatever the CAS later decides. A tag can rescue the comparison. It cannot make a dangling read legal.
:::

:::signals
:::signal Why tests stay green
The window between the read and the CAS is a handful of instructions. A thread has to be preempted
exactly there, and the allocator then has to hand the same address back. Both are rare on a quiet
laptop.
:::
:::signal Why production finds it
More threads than cores means preemption in awkward places. Allocators like to reuse a block that was
just freed, because it is still warm in cache.
:::
:::signal Why the symptom is far away
The bad CAS does not crash. It installs a stale pointer, and some later, innocent operation walks into
it. The stack trace points at the victim.
:::
:::

:::details "Does safe Rust stop this?"
No. Safe Rust stops data races on ordinary memory and stops you from using a value after you have
given it away. An `AtomicPtr` holds a raw pointer, and dereferencing it requires `unsafe`. At that
point the proof that the memory is still alive is yours to supply. The borrow checker has no idea what
another thread did to the node.

Garbage-collected languages dodge most ABA on fresh nodes for free, because an address cannot be reused
while your thread still holds a reference to it. Rust has no collector, so something else has to provide
that guarantee.
:::

## Why tagging works

crossbeam attaches a generation counter to each pointer. The CAS now compares
`(pointer, tag)` together, so a recycled address with a bumped tag fails the
swap — exactly what we want.

To be precise about the library: `crossbeam-epoch` gives you the means to pack a small tag into a
pointer's spare low bits, but its main defence against address reuse is that it does not free a node
while any pinned thread could still be looking at it. Tags and deferred reclamation are two different
tools, and they are often used together.

:::callout ⚠ "Gotcha"
Tagging needs spare bits in the pointer (alignment) or a double-width CAS. On
64-bit with 8-byte alignment you get 3 low bits for free — usually enough.
:::

Three bits count to eight and then wrap. A thread that sleeps through exactly eight changes, and wakes
to find the same address in the head, is fooled again. So low-bit tags make the failure much less likely
without ruling it out. A wide counter next to the pointer pushes the wrap so far away that it stops
being a practical concern, at the price of needing an atomic that covers both words.

:::math
\text{CAS succeeds} \iff (p_{now}, t_{now}) = (p_{seen}, t_{seen}), \qquad t_{next} = (t_{seen} + 1) \bmod 2^{k}
:::

:::tabs
:::tab "Low-bit tag"
:::concept rust "Borrow the alignment"
An 8-byte aligned address always ends in three zero bits, so those bits can carry a counter. Works with
an ordinary pointer-sized CAS. Remember to mask the tag off before every dereference.
:::
:::concept perf "Cost"
Almost free: a mask on the way in and an add on the way out. The weakness is the short
wrap-around.
:::
:::
:::tab "Double-width"
:::concept rust "Pointer plus counter"
Keep a full-width version number beside the pointer and swap both at once. x86-64 has cmpxchg16b and
AArch64 has paired exclusive or compare-and-swap instructions for this.
:::
:::concept perf "Cost"
Needs a 16-byte atomic. Stable Rust does not offer one on the standard integer types, so you reach for
a crate, and you must check what it falls back to on your target.
:::
:::
:::tab "Indices"
:::concept dist "Arena plus version"
Store nodes in a fixed array and pass around an index with a version in the same 64-bit word. Nodes are
never returned to the allocator, so a stale read is still a read of valid memory.
:::
:::concept perf "Cost"
Capacity is fixed up front. In exchange you get tidy memory layout and a wide counter with an ordinary
CAS.
:::
:::
:::tab "Never free early"
:::concept micro "Deferred reclamation"
Hazard pointers and epochs keep a node's address out of circulation until no thread can still hold it.
If the address cannot be reused, it cannot come back as an impostor.
:::
:::concept perf "Cost"
A little work on every read, plus some memory that waits to be freed.
:::
:::
:::

:::section from a stack to a queue
:::

## Building the queue

A stack has one hot word. A first-in, first-out queue has two, a head for removals and a tail for
insertions, and that makes life interesting: appending needs two writes, linking the new node after the
last one and then moving the tail to it. No single CAS covers both.

Michael and Scott's answer, published in 1996, is to let the queue be briefly untidy and make every
thread able to tidy it. The head always points at a **sentinel** node whose value has already been
taken. The tail points at the last node, or one behind it.

:::diagram "A Michael–Scott queue caught between the two writes of an enqueue: the tail lags one node behind"
<svg viewBox="0 0 640 220" xmlns="http://www.w3.org/2000/svg">
<title>Head points at a sentinel, then nodes one and two; tail still points at node one</title>
<defs><marker id="wl-q" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5 z" fill="var(--dim)"/></marker></defs>
<rect x="40" y="20" width="90" height="32" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<text x="85" y="41" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">head</text>
<rect x="40" y="90" width="130" height="50" rx="8" fill="none" stroke="var(--dim)" stroke-dasharray="5 4"/>
<text x="105" y="111" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">sentinel</text>
<text x="105" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">value taken</text>
<rect x="250" y="90" width="130" height="50" rx="8" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="315" y="120" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">node 1</text>
<rect x="460" y="90" width="130" height="50" rx="8" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="525" y="111" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">node 2</text>
<text x="525" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">just linked</text>
<line x1="85" y1="52" x2="85" y2="88" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#wl-q)"/>
<line x1="170" y1="115" x2="248" y2="115" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#wl-q)"/>
<line x1="380" y1="115" x2="458" y2="115" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#wl-q)"/>
<rect x="270" y="176" width="90" height="32" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<text x="315" y="197" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">tail</text>
<line x1="315" y1="176" x2="315" y2="142" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#wl-q)"/>
<text x="385" y="197" fill="var(--dim)" font-family="var(--mono)" font-size="11">lagging: help it forward</text>
</svg>
:::

Here is the enqueue, written against `crossbeam-epoch` so that reclamation is somebody else's problem
for the moment.

```rust filename="ms_queue.rs"
pub fn push(&self, value: T) {
    let guard = &epoch::pin();
    let new = Owned::new(Node::new(value)).into_shared(guard);
    loop {
        let tail = self.tail.load(Acquire, guard);
        let tail_ref = unsafe { tail.deref() };
        let next = tail_ref.next.load(Acquire, guard);
        if !next.is_null() {
            // The tail is lagging: help the other thread, then start again.
            let _ = self.tail.compare_exchange(tail, next, AcqRel, Relaxed, guard);
            continue;
        }
        let linked = tail_ref
            .next
            .compare_exchange_weak(Shared::null(), new, AcqRel, Relaxed, guard);
        if linked.is_ok() {
            let _ = self.tail.compare_exchange(tail, new, AcqRel, Relaxed, guard);
            return;
        }
    }
}
```

:::accordion 1 "Look" "read the tail and what follows it" blue open
:::decision Load the tail
Take a snapshot of the tail pointer while pinned, so the node it names cannot be freed underneath you.
:::
:::decision Load its successor
A non-null successor means another thread has linked a node but has not yet moved the tail.
:::
:::
:::accordion 2 "Help" "finish somebody else's enqueue" amber
:::decision Swing the tail
Try to move the tail to the successor. If the CAS fails, someone else already did it, which is just as
good. That is why the result is ignored.
:::
:::
:::accordion 3 "Link" "the moment the value joins the queue" green
:::decision Install on next
The CAS on the last node's next pointer, from null to the new node, is the linearization point. Before
it the value is not in the queue. After it, it is.
:::
:::
:::accordion 4 "Tidy" "move the tail, or let another thread" purple
:::decision Best effort
A failure here is harmless. The next thread to arrive sees the lag and repairs it.
:::
:::

:::callout tip "Why the weak variant is fine here"
`compare_exchange_weak` may fail even when the value matched, which on some architectures makes it
cheaper. Inside a loop that retries anyway, a spurious failure costs one more lap. Outside a loop,
where one failure means something, use the strong form.
:::

The helping step is what keeps the structure lock-free. Without it, a thread that linked a node and was
then descheduled would leave every other producer waiting for it to move the tail. That is a lock with
extra steps. With it, nobody waits: they do the work and carry on.

:::quote
In a lock-free queue you never wait for a slow thread. You finish its sentence.
:::

## The dequeue side

Removal is the loop from the top of this post with two extra cares. The new head becomes the next
sentinel, so its value is moved out instead of its node being freed. And if the tail still points at the
node you are about to retire, you move the tail on first.

```rust filename="ms_queue.rs"
pub fn pop(&self) -> Option<T> {
    let guard = &epoch::pin();
    loop {
        let head = self.head.load(Acquire, guard);
        let next = unsafe { head.deref() }.next.load(Acquire, guard);
        let next_ref = unsafe { next.as_ref() }?; // empty queue
        if self.head.compare_exchange(head, next, AcqRel, Relaxed, guard).is_ok() {
            if self.tail.load(Relaxed, guard) == head {
                let _ = self.tail.compare_exchange(head, next, AcqRel, Relaxed, guard);
            }
            unsafe {
                guard.defer_destroy(head);
                return Some(next_ref.value.assume_init_read());
            }
        }
    }
}
```

:::callout info "Where ABA went"
There is no tag in this code. The pinned guard keeps every node you can see alive, so its address
cannot be recycled while you are comparing against it. Reclamation is doing the job the tag did.
:::

## Testing something that only fails sometimes

:::grid
:::gitem Stress test
Many producers and consumers, tagged values, and a final check that everything arrived exactly once.
Cheap to write, weak at finding narrow windows.
:::
:::gitem Loom
A model checker that runs your code under many interleavings. It needs the code written against its
atomic types, and small thread counts.
:::
:::gitem Miri
An interpreter that reports use-after-free and many aliasing and data race errors on the paths a test
actually takes.
:::
:::gitem Sanitizers
AddressSanitizer and ThreadSanitizer instrument a native build and catch bad accesses as they happen.
:::
:::

:::timeline
2015 Crossbeam — epoch-based deferred reclamation arrives as a Rust library.
2004 Hazard pointers, journal version — Maged Michael's reclamation scheme for lock-free objects.
1996 Michael–Scott queue — the helping queue built above.
1986 Treiber stack — the CAS-on-head stack that every ABA lesson starts with.
:::

## Takeaways

- Lock-free ≠ wait-free. Our queue is lock-free; a thread can spin indefinitely
  if others keep succeeding.
- ABA is silent — the code compiles and *mostly* works in tests.
- Reach for `crossbeam-epoch` before rolling your own — which is exactly what
  [the next post](/writing/reclaiming-memory-hazard-pointers-vs-epochs) is about.

:::matrix
| Question to ask of any CAS loop | What a good answer looks like |
|---|---|
| What did I read that the CAS does not re-check? | Nothing, or something that cannot change while I hold it |
| Can the expected address be reused? | No, because reclamation waits, or a tag makes reuse visible |
| What if a thread stops between my two writes? | Another thread can finish the job |
| Is a spurious failure safe? | Yes, I am inside a retry loop |
:::

:::icon-cards accent
shield | Keep memory alive | A node you can reach must not be freed or reused under you.
layers | Version what you compare | If reuse is possible, make history part of the value.
work | Help, do not wait | Any half-finished step must be completable by anyone.
flag | Borrow before building | A reviewed library has already met the interleavings you have not imagined.
:::
