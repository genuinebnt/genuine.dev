:::meta-pills
Runtime | Tokio
Scheduling | cooperative
Failure mode | starvation
Symptom | tail latency
:::

Tokio feels like magic until one task runs a 200ms CPU loop on a worker thread and
every other future on that worker stalls. Async Rust is **cooperative** — tasks must
yield explicitly or at await points — see [[concurrency-send-sync-and-async]] for what
`async fn` desugars to before any of this applies.

The word "cooperative" carries the whole design. An operating system scheduler can
interrupt a thread at almost any instruction, save its registers and run another one.
Tokio cannot do that to a task. A task is a state machine, and the runtime only gets
control back when the state machine's `poll` method returns. Everything in this post
follows from that one fact: the scheduler is polite, and it assumes your code is too.

:::callout info "The one-sentence model"
A worker thread calls `poll` on one task at a time, and nothing else runs on that thread until `poll` returns.
:::

:::section the machinery
:::

## Workers and the run queue

Each Tokio worker thread pulls tasks from a local queue (and occasionally steals from
siblings). There's no preemption: a future that never awaits monopolizes its worker.

By default the multi-thread runtime starts one worker per CPU core available to the
process. Each worker keeps its own queue so that the common case, a task waking another
task, needs no shared lock. A shared injection queue takes work that arrives from
outside the runtime and the overflow from full local queues, and workers look at it
periodically so that nothing there waits forever. Sockets and timers are watched by the
I/O and time drivers, which workers service between tasks. A worker that never gets
"between tasks" is not doing that chore either.

:::grid
:::gitem Local queue
A bounded per-worker queue of runnable tasks. Cheap to push and pop.
:::
:::gitem LIFO slot
Holds the task most recently woken by the running one, so a message and its reader stay close.
:::
:::gitem Injection queue
Shared by all workers. Receives spawns from outside the runtime and local overflow.
:::
:::gitem Work stealing
An idle worker takes a batch of tasks from a busy sibling's local queue.
:::
:::gitem Drivers
I/O and timer readiness. Workers check them between polls and when they go idle.
:::
:::gitem Blocking pool
A separate, larger set of threads for code that is allowed to block.
:::
:::

:::mermaid
flowchart LR
  S[spawn from outside] --> I[injection queue]
  I --> W1[worker 1: local queue]
  I --> W2[worker 2: local queue]
  W2 -. steals when idle .-> W1
  D[I/O and timer drivers] -- wake --> W1
  W1 -- poll --> T[one task at a time]
:::

Here is the smallest way to break it.

```rust filename="bad-task.rs" highlight="3-5"
async fn poison() {
    loop {
        heavy_cpu(); // no .await — blocks the worker
    }
}
```

:::callout ⚠ "Gotcha"
`block_in_place` and `spawn_blocking` exist for a reason — don't call blocking IO or
long CPU work inside async fn bodies without them.
:::

The compiler accepts `poison` without complaint. It is a perfectly valid future whose
`poll` never returns. Note also what an `.await` does and does not promise. It is a
point where the task *may* return `Pending`. If the awaited future is already ready,
execution runs straight through it. A loop that awaits a channel which always has a
message waiting never has to yield on its own.

:::section watching it go wrong
:::

## A stall, frame by frame

Two workers, a handful of tasks, one of them greedy. Step through it.

:::diagram-sequence
:::step "Healthy. Worker 1 polls task A, which soon returns Pending, and the queue moves. Worker 2 is busy with its own work."
<svg viewBox="0 0 640 246" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Scheduler stall, step 1">
<defs><marker id="tcs-s1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="10" width="620" height="80" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="22" y="28" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">worker 1</text>
<text x="75" y="46" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">polling</text>
<rect x="22" y="52" width="106" height="28" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="75.0" y="70.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">A</text>
<text x="160" y="46" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">local queue</text>
<rect x="160" y="52" width="82" height="28" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="201.0" y="70.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">B</text>
<rect x="252" y="52" width="82" height="28" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="293.0" y="70.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">C</text>
<rect x="344" y="52" width="82" height="28" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<rect x="436" y="52" width="82" height="28" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<rect x="528" y="52" width="82" height="28" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<rect x="10" y="104" width="300" height="90" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="22" y="122" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">worker 2</text>
<text x="75" y="140" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">polling</text>
<rect x="22" y="148" width="106" height="28" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="75.0" y="166.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">X</text>
<text x="146" y="140" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">queue</text>
<rect x="146" y="148" width="70" height="28" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<rect x="224" y="148" width="70" height="28" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<rect x="330" y="104" width="300" height="90" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="342" y="122" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">blocking pool</text>
<rect x="342" y="148" width="130" height="28" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="407.0" y="166.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">idle</text>
<rect x="10" y="206" width="620" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="320" y="225" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">every poll is short, so every task gets a turn quickly</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 382" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Scheduler stall, step 1">
<defs><marker id="tcs-s1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="4" width="364" height="148" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="14" y="23" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">worker 1</text>
<text x="62" y="44" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">polling</text>
<rect x="12" y="52" width="100" height="34" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="62" y="73.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">A</text>
<text x="12" y="104" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">local queue</text>
<rect x="12" y="110" width="60" height="34" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="42" y="131.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">B</text>
<rect x="79" y="110" width="60" height="34" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="109" y="131.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">C</text>
<rect x="146" y="110" width="60" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<rect x="230" y="110" width="60" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<rect x="298" y="110" width="60" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<rect x="4" y="162" width="364" height="92" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="14" y="181" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">worker 2</text>
<text x="62" y="202" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">polling</text>
<rect x="12" y="210" width="100" height="34" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="62" y="231.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">X</text>
<text x="230" y="202" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">queue</text>
<rect x="230" y="210" width="60" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<rect x="298" y="210" width="60" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<rect x="4" y="264" width="364" height="52" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="14" y="294.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">blocking pool</text>
<rect x="238" y="273" width="120" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="298" y="294.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">idle</text>
<rect x="4" y="328" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="186" y="345.7" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">every poll is short, so every</text>
<text x="186" y="363.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">task gets a turn quickly</text>
</svg>
:::
:::step "Task A enters a long computation with no await. Its poll call does not return."
<svg viewBox="0 0 640 246" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Scheduler stall, step 2">
<defs><marker id="tcs-s2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="10" width="620" height="80" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="22" y="28" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">worker 1</text>
<text x="75" y="46" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">polling</text>
<rect x="22" y="52" width="106" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="75.0" y="70.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">A: hashing</text>
<text x="160" y="46" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">local queue</text>
<rect x="160" y="52" width="82" height="28" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="201.0" y="70.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">B</text>
<rect x="252" y="52" width="82" height="28" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="293.0" y="70.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">C</text>
<rect x="344" y="52" width="82" height="28" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<rect x="436" y="52" width="82" height="28" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<rect x="528" y="52" width="82" height="28" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<rect x="10" y="104" width="300" height="90" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="22" y="122" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">worker 2</text>
<text x="75" y="140" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">polling</text>
<rect x="22" y="148" width="106" height="28" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="75.0" y="166.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">X</text>
<text x="146" y="140" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">queue</text>
<rect x="146" y="148" width="70" height="28" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<rect x="224" y="148" width="70" height="28" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<rect x="330" y="104" width="300" height="90" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="342" y="122" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">blocking pool</text>
<rect x="342" y="148" width="130" height="28" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="407.0" y="166.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">idle</text>
<rect x="10" y="206" width="620" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="320" y="225" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">worker 1 is now stuck inside one function call</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 382" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Scheduler stall, step 2">
<defs><marker id="tcs-s2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="4" width="364" height="148" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="14" y="23" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">worker 1</text>
<text x="62" y="44" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">polling</text>
<rect x="12" y="52" width="100" height="34" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="62" y="73.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">A: hashing</text>
<text x="12" y="104" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">local queue</text>
<rect x="12" y="110" width="60" height="34" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="42" y="131.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">B</text>
<rect x="79" y="110" width="60" height="34" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="109" y="131.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">C</text>
<rect x="146" y="110" width="60" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<rect x="230" y="110" width="60" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<rect x="298" y="110" width="60" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<rect x="4" y="162" width="364" height="92" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="14" y="181" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">worker 2</text>
<text x="62" y="202" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">polling</text>
<rect x="12" y="210" width="100" height="34" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="62" y="231.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">X</text>
<text x="230" y="202" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">queue</text>
<rect x="230" y="210" width="60" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<rect x="298" y="210" width="60" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<rect x="4" y="264" width="364" height="52" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="14" y="294.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">blocking pool</text>
<rect x="238" y="273" width="120" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="298" y="294.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">idle</text>
<rect x="4" y="328" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="186" y="345.7" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">worker 1 is now stuck</text>
<text x="186" y="363.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">inside one function call</text>
</svg>
:::
:::step "Sockets and timers make more tasks runnable. They line up behind A and their latency clock is running."
<svg viewBox="0 0 640 246" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Scheduler stall, step 3">
<defs><marker id="tcs-s3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="10" width="620" height="80" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="22" y="28" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">worker 1</text>
<text x="75" y="46" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">polling</text>
<rect x="22" y="52" width="106" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="75.0" y="70.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">A: hashing</text>
<text x="160" y="46" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">local queue</text>
<rect x="160" y="52" width="82" height="28" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="201.0" y="70.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">B</text>
<rect x="252" y="52" width="82" height="28" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="293.0" y="70.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">C</text>
<rect x="344" y="52" width="82" height="28" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="385.0" y="70.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">D</text>
<rect x="436" y="52" width="82" height="28" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="477.0" y="70.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">E</text>
<rect x="528" y="52" width="82" height="28" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<rect x="10" y="104" width="300" height="90" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="22" y="122" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">worker 2</text>
<text x="75" y="140" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">polling</text>
<rect x="22" y="148" width="106" height="28" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="75.0" y="166.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">X</text>
<text x="146" y="140" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">queue</text>
<rect x="146" y="148" width="70" height="28" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="181.0" y="166.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">Y</text>
<rect x="224" y="148" width="70" height="28" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<rect x="330" y="104" width="300" height="90" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="342" y="122" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">blocking pool</text>
<rect x="342" y="148" width="130" height="28" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="407.0" y="166.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">idle</text>
<rect x="10" y="206" width="620" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="320" y="225" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">queue grows, both workers busy, nobody can help</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 382" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Scheduler stall, step 3">
<defs><marker id="tcs-s3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="4" width="364" height="148" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="14" y="23" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">worker 1</text>
<text x="62" y="44" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">polling</text>
<rect x="12" y="52" width="100" height="34" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="62" y="73.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">A: hashing</text>
<text x="12" y="104" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">local queue</text>
<rect x="12" y="110" width="60" height="34" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="42" y="131.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">B</text>
<rect x="79" y="110" width="60" height="34" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="109" y="131.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">C</text>
<rect x="146" y="110" width="60" height="34" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="176" y="131.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">D</text>
<rect x="230" y="110" width="60" height="34" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="260" y="131.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">E</text>
<rect x="298" y="110" width="60" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<rect x="4" y="162" width="364" height="92" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="14" y="181" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">worker 2</text>
<text x="62" y="202" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">polling</text>
<rect x="12" y="210" width="100" height="34" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="62" y="231.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">X</text>
<text x="230" y="202" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">queue</text>
<rect x="230" y="210" width="60" height="34" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="260" y="231.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">Y</text>
<rect x="298" y="210" width="60" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<rect x="4" y="264" width="364" height="52" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="14" y="294.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">blocking pool</text>
<rect x="238" y="273" width="120" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="298" y="294.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">idle</text>
<rect x="4" y="328" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="186" y="345.7" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">queue grows, both workers</text>
<text x="186" y="363.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">busy, nobody can help</text>
</svg>
:::
:::step "If worker 2 runs out of work it steals from worker 1's queue. The queued tasks are saved, but A still occupies its thread."
<svg viewBox="0 0 640 246" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Scheduler stall, step 4">
<defs><marker id="tcs-s4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="10" width="620" height="80" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="22" y="28" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">worker 1</text>
<text x="75" y="46" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">polling</text>
<rect x="22" y="52" width="106" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="75.0" y="70.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">A: hashing</text>
<text x="160" y="46" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">local queue</text>
<rect x="160" y="52" width="82" height="28" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="201.0" y="70.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">D</text>
<rect x="252" y="52" width="82" height="28" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="293.0" y="70.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">E</text>
<rect x="344" y="52" width="82" height="28" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<rect x="436" y="52" width="82" height="28" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<rect x="528" y="52" width="82" height="28" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<rect x="10" y="104" width="300" height="90" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="22" y="122" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">worker 2</text>
<text x="75" y="140" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">polling</text>
<rect x="22" y="148" width="106" height="28" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="75.0" y="166.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">B</text>
<text x="146" y="140" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">queue</text>
<rect x="146" y="148" width="70" height="28" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="181.0" y="166.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">C</text>
<rect x="224" y="148" width="70" height="28" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<rect x="330" y="104" width="300" height="90" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="342" y="122" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">blocking pool</text>
<rect x="342" y="148" width="130" height="28" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="407.0" y="166.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">idle</text>
<path d="M243 82 C243 112 204 116 200 144" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#tcs-s4)"/>
<rect x="10" y="206" width="620" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="320" y="225" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">stealing moves waiting tasks, never the one that is running</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 382" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Scheduler stall, step 4">
<defs><marker id="tcs-s4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="4" width="364" height="148" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="14" y="23" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">worker 1</text>
<text x="62" y="44" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">polling</text>
<rect x="12" y="52" width="100" height="34" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="62" y="73.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">A: hashing</text>
<text x="12" y="104" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">local queue</text>
<rect x="12" y="110" width="60" height="34" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="42" y="131.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">D</text>
<rect x="79" y="110" width="60" height="34" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="109" y="131.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">E</text>
<rect x="146" y="110" width="60" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<rect x="230" y="110" width="60" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<rect x="298" y="110" width="60" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<rect x="4" y="162" width="364" height="92" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="14" y="181" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">worker 2</text>
<text x="62" y="202" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">polling</text>
<rect x="12" y="210" width="100" height="34" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="62" y="231.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">B</text>
<text x="230" y="202" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">queue</text>
<rect x="230" y="210" width="60" height="34" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="260" y="231.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">C</text>
<rect x="298" y="210" width="60" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<rect x="4" y="264" width="364" height="52" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="14" y="294.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">blocking pool</text>
<rect x="238" y="273" width="120" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="298" y="294.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">idle</text>
<path d="M310 144 L310 207" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#tcs-s4)" />
<rect x="4" y="328" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="186" y="345.7" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">stealing moves waiting tasks,</text>
<text x="186" y="363.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">never the one that is running</text>
</svg>
:::
:::step "The fix: A hands the computation to the blocking pool and awaits the handle. Its poll returns Pending at once."
<svg viewBox="0 0 640 246" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Scheduler stall, step 5">
<defs><marker id="tcs-s5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="10" width="620" height="80" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="22" y="28" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">worker 1</text>
<text x="75" y="46" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">polling</text>
<rect x="22" y="52" width="106" height="28" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="75.0" y="70.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">D</text>
<text x="160" y="46" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">local queue</text>
<rect x="160" y="52" width="82" height="28" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="201.0" y="70.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">E</text>
<rect x="252" y="52" width="82" height="28" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<rect x="344" y="52" width="82" height="28" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<rect x="436" y="52" width="82" height="28" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<rect x="528" y="52" width="82" height="28" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<rect x="10" y="104" width="300" height="90" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="22" y="122" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">worker 2</text>
<text x="75" y="140" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">polling</text>
<rect x="22" y="148" width="106" height="28" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="75.0" y="166.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">B</text>
<text x="146" y="140" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">queue</text>
<rect x="146" y="148" width="70" height="28" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="181.0" y="166.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">C</text>
<rect x="224" y="148" width="70" height="28" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<rect x="330" y="104" width="300" height="90" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="342" y="122" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">blocking pool</text>
<rect x="342" y="148" width="130" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="407.0" y="166.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">A's hashing</text>
<path d="M120 80 L140 97 L320 97 L320 162 L338 162" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#tcs-s5)" stroke-dasharray="4 4"/>
<rect x="10" y="206" width="620" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="320" y="225" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">A suspends, the pool computes, the worker keeps scheduling</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 382" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Scheduler stall, step 5">
<defs><marker id="tcs-s5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="4" width="364" height="148" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="14" y="23" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">worker 1</text>
<text x="62" y="44" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">polling</text>
<rect x="12" y="52" width="100" height="34" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="62" y="73.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">D</text>
<text x="12" y="104" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">local queue</text>
<rect x="12" y="110" width="60" height="34" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="42" y="131.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">E</text>
<rect x="79" y="110" width="60" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<rect x="146" y="110" width="60" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<rect x="230" y="110" width="60" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<rect x="298" y="110" width="60" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<rect x="4" y="162" width="364" height="92" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="14" y="181" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">worker 2</text>
<text x="62" y="202" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">polling</text>
<rect x="12" y="210" width="100" height="34" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="62" y="231.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">B</text>
<text x="230" y="202" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">queue</text>
<rect x="230" y="210" width="60" height="34" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="260" y="231.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">C</text>
<rect x="298" y="210" width="60" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<rect x="4" y="264" width="364" height="52" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="14" y="294.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">blocking pool</text>
<rect x="238" y="273" width="120" height="34" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="298" y="294.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">A's hashing</text>
<path d="M112 69 L210 69 Q218 69 218 77 L218 282 Q218 290 226 290 L235 290" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#tcs-s5)" stroke-dasharray="4 4" />
<rect x="4" y="328" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="186" y="345.7" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">A suspends, the pool computes,</text>
<text x="186" y="363.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">the worker keeps scheduling</text>
</svg>
:::
:::

Stealing is why this bug hides on a developer laptop. With many cores and little load,
some sibling is almost always idle and rescues the queued tasks, so the stall is
invisible. Under production load every worker is busy, nobody steals, and the same code
suddenly looks like a networking problem. The greedy task itself is never rescued or
moved: stealing only takes tasks that are waiting in a queue.

:::quote
An await is an offer to yield, not a promise that you will.
:::

:::section the safety net
:::

## Task budgets (Tokio 1.x+)

Tokio can **stop polling** a task after a budget expires, forcing other tasks on the
same worker to run. This mitigates starvation but doesn't replace good hygiene.

The mechanism is gentler than "stop polling" suggests, because the runtime still cannot
interrupt anything. Each time a task is scheduled it receives a small budget, 128 units.
Tokio's own resources (channels, sockets, timers, join handles) spend a unit when they
make progress. Once the budget is gone, the next such operation returns `Pending` even
though it could have succeeded, and wakes the task straight away. The `.await` turns into
a real yield, the task goes back in line, and it gets a fresh budget on its next turn.

:::diagram "A budget turns a ready operation into a yield"
<svg viewBox="0 0 640 170" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="A task spends its budget, is told to wait, and is rescheduled with a new budget">
<defs><marker id="tcs-f" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">one scheduling turn of one task</text>
<rect x="20" y="34" width="120" height="36" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="80.0" y="56.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">budget 128</text>
<path d="M140 52 L172 52" fill="none" stroke="var(--dim)" stroke-width="1.6" marker-end="url(#tcs-f)"/>
<rect x="176" y="34" width="130" height="36" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="241.0" y="56.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">recv: 127</text>
<path d="M306 52 L338 52" fill="none" stroke="var(--dim)" stroke-width="1.6" marker-end="url(#tcs-f)"/>
<rect x="342" y="34" width="100" height="36" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="392.0" y="56.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">...</text>
<path d="M442 52 L474 52" fill="none" stroke="var(--dim)" stroke-width="1.6" marker-end="url(#tcs-f)"/>
<rect x="478" y="34" width="142" height="36" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="549.0" y="56.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">budget 0</text>
<path d="M549 70 L549 112" fill="none" stroke="var(--dim)" stroke-width="1.6" marker-end="url(#tcs-f)"/>
<rect x="430" y="116" width="190" height="36" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="525.0" y="138.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">recv returns Pending</text>
<path d="M430 134 L312 134" fill="none" stroke="var(--dim)" stroke-width="1.6" marker-end="url(#tcs-f)"/>
<rect x="176" y="116" width="132" height="36" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="242.0" y="138.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">back of queue</text>
<path d="M176 134 L96 134 L96 74" fill="none" stroke="var(--dim)" stroke-width="1.6" marker-end="url(#tcs-f)"/>
<text x="96" y="156" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">next turn, refilled</text>
</svg>
:::

This rescues the busy receive loop. It does nothing for `poison`, which never touches a
Tokio resource and so never spends a unit. The same is true of futures from libraries
that do not take part in budgeting.

:::tabs
:::tab "Budget helps"
:::concept rust "Hot channel loop"
while let Some(msg) = rx.recv().await { handle(msg) } on a channel that is never empty. recv spends budget, so the loop is eventually told to wait.
:::
:::concept rust "Always-ready socket"
A peer that sends faster than you read keeps every read ready. Budgeting forces a turn for the neighbours.
:::
:::
:::tab "Budget does not help"
:::concept perf "Pure CPU loop"
Hashing, compression, parsing a huge document. No Tokio call, no budget spent, no yield.
:::
:::concept perf "Blocking system call"
std::fs, std::thread::sleep, a synchronous database driver. The thread is asleep in the kernel and poll has not returned.
:::
:::
:::tab "Opting in or out"
:::concept micro "consume_budget"
tokio::task::coop::consume_budget().await spends one unit and yields only when the budget is exhausted. Handy inside your own long loops.
:::
:::concept micro "unconstrained"
tokio::task::unconstrained(fut) switches budgeting off for one future. You then own its fairness.
:::
:::
:::

:::details "Why not just preempt like an operating system?"
Preemption would mean suspending a task at an arbitrary instruction. That task might hold a lock, or be halfway through updating a thread local. It would also need its own stack to resume on, and Rust futures deliberately have none: they are compact state machines that can only be resumed at an await. Cooperative scheduling is the price of that design, and the reward is that a task costs little more than its state.
:::

:::aside 🦀 "Ferris' hot tip"
If you're CPU-bound, use `rayon` or a dedicated thread pool. Async is for waiting,
not for saturating cores — that's what threads are for.
:::

:::section fixing it
:::

## Three ways out

The right fix depends on what the greedy code is doing.

:::cards
:::card blue "yield_now" "owns: chunked loops"
- cooperative
- same worker
Split the work into slices and hand the worker back between them. Best when each slice is short.
:::
:::card teal "spawn_blocking" "owns: blocking calls"
- blocking pool
- owned data
Ship a closure to a thread that is allowed to block, then await the join handle.
:::
:::card purple "rayon plus oneshot" "owns: heavy CPU"
- bounded threads
- parallel
Keep a compute pool sized to the cores and send the answer back over a channel.
:::
:::

:::tabs
:::tab "Chunk it"
:::concept rust "yield_now"
`for chunk in items.chunks(256) { process(chunk); tokio::task::yield_now().await; }` gives other tasks a chance after every chunk. It makes no promise about which task runs next.
:::
:::
:::tab "Offload it"
:::concept rust "spawn_blocking"
let digest = tokio::task::spawn_blocking(move || hash(data)).await?; The closure must be Send and 'static. Once it starts running it cannot be cancelled by aborting the handle.
:::
:::
:::tab "Stay put"
:::concept rust "block_in_place"
tokio::task::block_in_place(|| hash(&data)) runs on the current thread after handing the worker's other duties to another thread. It can borrow locals, needs the multi-thread runtime, and stalls every sibling future inside the same task.
:::
:::
:::

The blocking pool is large (up to 512 threads by default) because its usual job is
waiting on something slow. That makes it a poor limiter for CPU work: a few hundred
hashing threads on eight cores just take turns. If you offload CPU work there, put a
semaphore in front of it, or use a pool sized to the machine.

```rust filename="bounded-offload.rs"
async fn hash_bounded(limit: Arc<Semaphore>, data: Vec<u8>) -> Result<Digest, Error> {
    let permit = limit.acquire_owned().await?;
    let digest = tokio::task::spawn_blocking(move || {
        let _permit = permit; // released when the work finishes, not when the caller gives up
        hash(&data)
    })
    .await?;
    Ok(digest)
}
```

:::matrix
| What the code does | Reach for | Watch out for |
|---|---|---|
| Long loop over small items | `yield_now` between chunks | Chunks that are still too big |
| Blocking file or library call | `spawn_blocking` | Unbounded pile-up under load |
| Heavy parallel compute | `rayon` and a oneshot channel | A worker blocking while it waits for the answer |
| Borrowed data, one-off block | `block_in_place` | Panics on the current-thread runtime |
:::

:::callout danger "Locks count too"
A `std::sync::Mutex` held for a few instructions is fine in async code. One held across slow work blocks every worker that reaches for it, and a blocked worker cannot poll the task that would let it go.
:::

:::section finding it
:::

## Seeing starvation before users do

Average CPU can look healthy while one request in a hundred waits behind a greedy
neighbour. A rough way to see why: if a task occupies a worker for a time T, anything
queued behind it pays up to T before its own work even starts.

:::math
L_{\text{seen}} \approx W_{\text{queue}} + S_{\text{own}}, \qquad W_{\text{queue}} \le \sum_{\text{tasks ahead}} T_{\text{poll}}
:::

The quantity to keep small is the length of a single `poll`. A widely quoted rule of
thumb is to spend no more than about 10 to 100 microseconds between awaits, and to treat
anything much longer as work that belongs elsewhere.

:::signals
:::signal Heartbeat drift
Spawn a task that sleeps a fixed interval and records how late it wakes. Lateness is scheduling delay.
:::
:::signal Poll duration
The tokio-console tool shows tasks with long or frequent polls, when the program is built with task instrumentation.
:::
:::signal Runtime metrics
Tokio exposes counters such as queue depth and worker busy time. A growing queue with busy workers is the signature.
:::
:::signal Thread dumps
A profiler or debugger that shows a worker sitting inside your own function, or in a blocking system call, names the culprit.
:::
:::

```rust filename="heartbeat.rs"
tokio::spawn(async {
    let period = Duration::from_millis(100);
    loop {
        let started = Instant::now();
        tokio::time::sleep(period).await;
        let late = started.elapsed().saturating_sub(period);
        if late > Duration::from_millis(20) {
            tracing::warn!(?late, "runtime is slow to wake tasks");
        }
    }
});
```

:::timeline
2020 Tokio 1.0 — the runtime's API is declared stable, with budgeting already inside.
2020 Automatic cooperative yielding — Tokio 0.2.14 introduces per-task budgets to cut tail latency.
2019 async and await in stable Rust — Rust 1.39 lets you write these state machines as ordinary-looking functions.
:::

## Checklist

- Await at natural boundaries; chunk long loops with `yield_now().await`.
- Move blocking work to `spawn_blocking`.
- Watch p99 latency when load mixes fast handlers with heavy ones — starvation shows up
  as tail latency, not average CPU.

:::accordion 1 "Before you ship" "read the handler, not just the types" teal open
:::decision Find the loops
Any loop with no await, or only awaits that are usually ready, deserves a second look.
:::
:::decision Name the blocking calls
Search for std::fs, std::thread::sleep, synchronous clients and password hashing inside async functions.
:::
:::
:::accordion 2 "Under load" "prove it with a test" purple
:::decision Mix the traffic
Run cheap requests alongside expensive ones and watch the cheap ones. Testing each alone hides the problem.
:::
:::decision Shrink the runtime
Run with one or two workers in a test. Stealing can no longer hide a stall, so it shows up immediately.
:::
:::

:::icon-cards accent
clock | Poll briefly | The scheduler only gets a say when poll returns.
layers | Offload deliberately | Blocking and compute work belong on threads meant for them.
shield | Budgets are a net | They catch hot Tokio loops, not arbitrary CPU work.
chip | Measure delay | Late wake-ups and long polls show starvation that CPU graphs hide.
:::

Pinning and self-referential futures interact with this model too — see [Pin in practice](/writing/rust-pin-and-self-referential-structs).
