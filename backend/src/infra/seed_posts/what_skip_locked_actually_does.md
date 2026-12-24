:::meta-pills
Topic | Postgres job queues
Keyword | FOR UPDATE SKIP LOCKED
Since | PostgreSQL 9.5
Extra moving parts | none
:::

You don't always need Kafka. For a lot of workloads, Postgres *is* the queue — and
`SKIP LOCKED` is the one keyword that makes it work under concurrency.

A job queue sounds like a small thing: put work in, take work out. The hard part is the second half when many workers ask at the same moment. Each job must go to one worker, no worker should sit waiting behind another, and a crash must not quietly lose work. Postgres already solves the first with row locks. `SKIP LOCKED` solves the second. The third is yours to design, and this article covers all three.

:::signals
:::signal One job, one claimant
A row lock can be held by only one transaction at a time, so two workers cannot both claim the same pending row.
:::
:::signal Nobody waits in line
A worker that meets a locked row moves to the next candidate instead of sleeping until the lock is released.
:::
:::signal One source of truth
The job and the data that caused it can be written in the same transaction, so neither can exist without the other.
:::
:::signal Plain SQL
You can inspect, retry and repair the queue with the same tools you use for every other table.
:::
:::

:::section the shape of a queue table
:::

The table needs very little. A status, a creation time to order by, and a few columns that earn their keep once things start going wrong.

```sql filename="schema.sql"
CREATE TABLE jobs (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    payload    jsonb       NOT NULL,
    status     text        NOT NULL DEFAULT 'pending',
    attempts   int         NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    run_at     timestamptz NOT NULL DEFAULT now(),
    claimed_at timestamptz
);

CREATE INDEX jobs_pending_idx ON jobs (created_at) WHERE status = 'pending';
```

The index is partial: it contains only pending rows. A queue table tends to fill up with finished jobs, and the dequeue query never wants to look at them. With the partial index, finding the oldest pending job stays cheap however much history sits beside it.

:::grid
:::gitem status
Where the job is in its life. The dequeue query filters on it.
:::
:::gitem attempts
How many times somebody has tried. It is what lets you give up on a poisonous job.
:::
:::gitem run_at
The earliest time the job may run. Delayed jobs and retry backoff both come from this one column.
:::
:::gitem claimed_at
When a worker took the job. A reaper uses it to find claims that went stale.
:::
:::

If you use `run_at`, add `AND run_at <= now()` to the inner query below. The examples that follow keep the shorter form so the locking stays easy to see.

## The whole queue

```sql filename="dequeue.sql" highlight="3,4"
UPDATE jobs SET status = 'claimed'
WHERE id = (
    SELECT id FROM jobs WHERE status = 'pending'
    ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1
)
RETURNING *;
```

Read it from the inside out. The inner `SELECT` walks pending jobs oldest first, tries to lock each one, and returns the first it manages to lock. The outer `UPDATE` marks that row as claimed and hands the whole row back to the caller. It is one statement, so there is no gap between choosing a job and marking it.

:::accordion 1 "Reading the statement" "four clauses, four jobs" blue open
:::decision WHERE status = 'pending'
Limits the candidates to work nobody has claimed. It is also what keeps a committed claim out of the next worker's reach.
:::
:::decision ORDER BY created_at
Asks for the oldest job first. It gives a rough first-in, first-out order, not a strict one.
:::
:::decision FOR UPDATE SKIP LOCKED
Takes a row lock on the chosen row, and passes over rows that another transaction has already locked.
:::
:::decision LIMIT 1 with RETURNING
Claims exactly one job and returns it in the same round trip, so the worker needs no second query.
:::
:::

Here is the statement running with two workers at once. Follow the locks.

:::diagram-sequence
:::step "Four jobs are pending and two workers are about to ask for one."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 1">
<defs><marker id="wsl-s1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="320" y="24" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">jobs, oldest first</text>
<rect x="220" y="36" width="200" height="36" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="320.0" y="58.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">job 1  pending</text>
<rect x="220" y="82" width="200" height="36" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="320.0" y="104.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">job 2  pending</text>
<rect x="220" y="128" width="200" height="36" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="320.0" y="150.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">job 3  pending</text>
<rect x="220" y="174" width="200" height="36" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="320.0" y="196.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">job 4  pending</text>
<rect x="20" y="44" width="150" height="52" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="95.0" y="67.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Worker A</text>
<text x="95.0" y="83.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">idle</text>
<rect x="470" y="90" width="150" height="52" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="545.0" y="113.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Worker B</text>
<text x="545.0" y="129.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">idle</text>
<text x="320" y="244" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">no locks held</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 376" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 1">
<defs><marker id="wsl-s1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="16" y="108" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">jobs, oldest first</text>
<rect x="16" y="118" width="314" height="42" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="173" y="144" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">job 1 · pending</text>
<rect x="16" y="170" width="314" height="42" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="173" y="196" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">job 2 · pending</text>
<rect x="16" y="222" width="314" height="42" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="173" y="248" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">job 3 · pending</text>
<rect x="16" y="274" width="314" height="42" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="173" y="300" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">job 4 · pending</text>
<rect x="16" y="10" width="160" height="58" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="96" y="35" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">Worker A</text>
<text x="96" y="54" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">idle</text>
<rect x="196" y="10" width="160" height="58" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="276" y="35" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">Worker B</text>
<text x="276" y="54" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">idle</text>
<text x="186" y="344" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">no locks held</text>
</svg>
:::
:::step "Worker A runs the dequeue query. It reaches the oldest pending row first and locks it."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 2">
<defs><marker id="wsl-s2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="320" y="24" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">jobs, oldest first</text>
<rect x="220" y="36" width="200" height="36" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="320.0" y="58.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">job 1  locked by A</text>
<rect x="220" y="82" width="200" height="36" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="320.0" y="104.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">job 2  pending</text>
<rect x="220" y="128" width="200" height="36" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="320.0" y="150.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">job 3  pending</text>
<rect x="220" y="174" width="200" height="36" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="320.0" y="196.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">job 4  pending</text>
<rect x="20" y="44" width="150" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="95.0" y="67.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Worker A</text>
<text x="95.0" y="83.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">locking</text>
<rect x="470" y="90" width="150" height="52" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="545.0" y="113.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Worker B</text>
<text x="545.0" y="129.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">idle</text>
<path d="M170 62 L216 56" fill="none" stroke="var(--acc)" stroke-width="1.8" marker-end="url(#wsl-s2)"/>
<text x="320" y="244" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">row lock on job 1</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 376" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 2">
<defs><marker id="wsl-s2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="16" y="108" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">jobs, oldest first</text>
<rect x="16" y="118" width="314" height="42" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="173" y="144" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">job 1 · locked by A</text>
<rect x="16" y="170" width="314" height="42" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="173" y="196" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">job 2 · pending</text>
<rect x="16" y="222" width="314" height="42" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="173" y="248" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">job 3 · pending</text>
<rect x="16" y="274" width="314" height="42" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="173" y="300" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">job 4 · pending</text>
<rect x="16" y="10" width="160" height="58" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="96" y="35" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">Worker A</text>
<text x="96" y="54" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">locking</text>
<rect x="196" y="10" width="160" height="58" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="276" y="35" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">Worker B</text>
<text x="276" y="54" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">idle</text>
<path d="M168 70 L168 114" fill="none" stroke="var(--acc)" stroke-width="1.8" marker-end="url(#wsl-s2)" />
<text x="186" y="344" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">row lock on job 1</text>
</svg>
:::
:::step "Worker B runs the same query. Job 1 is locked, so B does not wait: it passes over the row."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 3">
<defs><marker id="wsl-s3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="320" y="24" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">jobs, oldest first</text>
<rect x="220" y="36" width="200" height="36" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="320.0" y="58.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">job 1  locked by A</text>
<rect x="220" y="82" width="200" height="36" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="320.0" y="104.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">job 2  pending</text>
<rect x="220" y="128" width="200" height="36" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="320.0" y="150.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">job 3  pending</text>
<rect x="220" y="174" width="200" height="36" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="320.0" y="196.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">job 4  pending</text>
<rect x="20" y="44" width="150" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="95.0" y="67.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Worker A</text>
<text x="95.0" y="83.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">holds job 1</text>
<rect x="470" y="90" width="150" height="52" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="545.0" y="113.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">Worker B</text>
<text x="545.0" y="129.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">skips job 1</text>
<path d="M170 62 L216 56" fill="none" stroke="var(--acc)" stroke-width="1.8" marker-end="url(#wsl-s3)"/>
<path d="M470 104 L424 62" fill="none" stroke="var(--fnc)" stroke-width="1.8" stroke-dasharray="5 4" marker-end="url(#wsl-s3)"/>
<text x="320" y="244" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">SKIP LOCKED: no waiting, no error</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 376" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 3">
<defs><marker id="wsl-s3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="16" y="108" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">jobs, oldest first</text>
<rect x="16" y="118" width="314" height="42" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="173" y="144" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">job 1 · locked by A</text>
<rect x="16" y="170" width="314" height="42" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="173" y="196" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">job 2 · pending</text>
<rect x="16" y="222" width="314" height="42" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="173" y="248" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">job 3 · pending</text>
<rect x="16" y="274" width="314" height="42" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="173" y="300" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">job 4 · pending</text>
<rect x="16" y="10" width="160" height="58" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="96" y="35" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">Worker A</text>
<text x="96" y="54" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">holds job 1</text>
<rect x="196" y="10" width="160" height="58" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="276" y="35" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">Worker B</text>
<text x="276" y="54" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">skips job 1</text>
<path d="M168 70 L168 114" fill="none" stroke="var(--acc)" stroke-width="1.8" marker-end="url(#wsl-s3)" />
<path d="M276 70 L276 114" fill="none" stroke="var(--fnc)" stroke-width="1.8" stroke-dasharray="5 4" marker-end="url(#wsl-s3)" />
<text x="186" y="344" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">SKIP LOCKED: no waiting, no error</text>
</svg>
:::
:::step "B moves to the next candidate, job 2, and locks it. Both workers now have different rows."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 4">
<defs><marker id="wsl-s4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="320" y="24" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">jobs, oldest first</text>
<rect x="220" y="36" width="200" height="36" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="320.0" y="58.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">job 1  locked by A</text>
<rect x="220" y="82" width="200" height="36" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="320.0" y="104.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">job 2  locked by B</text>
<rect x="220" y="128" width="200" height="36" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="320.0" y="150.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">job 3  pending</text>
<rect x="220" y="174" width="200" height="36" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="320.0" y="196.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">job 4  pending</text>
<rect x="20" y="44" width="150" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="95.0" y="67.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Worker A</text>
<text x="95.0" y="83.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">holds job 1</text>
<rect x="470" y="90" width="150" height="52" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="545.0" y="113.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">Worker B</text>
<text x="545.0" y="129.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">holds job 2</text>
<path d="M170 62 L216 56" fill="none" stroke="var(--acc)" stroke-width="1.8" marker-end="url(#wsl-s4)"/>
<path d="M470 110 L424 102" fill="none" stroke="var(--fnc)" stroke-width="1.8" marker-end="url(#wsl-s4)"/>
<text x="320" y="244" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">two claims, zero coordination</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 376" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 4">
<defs><marker id="wsl-s4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="16" y="108" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">jobs, oldest first</text>
<rect x="16" y="118" width="314" height="42" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="173" y="144" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">job 1 · locked by A</text>
<rect x="16" y="170" width="314" height="42" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="173" y="196" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">job 2 · locked by B</text>
<rect x="16" y="222" width="314" height="42" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="173" y="248" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">job 3 · pending</text>
<rect x="16" y="274" width="314" height="42" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="173" y="300" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">job 4 · pending</text>
<rect x="16" y="10" width="160" height="58" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="96" y="35" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">Worker A</text>
<text x="96" y="54" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">holds job 1</text>
<rect x="196" y="10" width="160" height="58" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="276" y="35" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">Worker B</text>
<text x="276" y="54" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">holds job 2</text>
<path d="M168 70 L168 114" fill="none" stroke="var(--acc)" stroke-width="1.8" marker-end="url(#wsl-s4)" />
<path d="M276 70 L276 86 Q276 94 284 94 L344 94 Q352 94 352 102 L352 183 Q352 191 344 191 L334 191" fill="none" stroke="var(--fnc)" stroke-width="1.8" marker-end="url(#wsl-s4)" />
<text x="186" y="344" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">two claims, zero coordination</text>
</svg>
:::
:::step "Each UPDATE sets the status to claimed and commits. The row locks are released."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 5">
<defs><marker id="wsl-s5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="320" y="24" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">jobs, oldest first</text>
<rect x="220" y="36" width="200" height="36" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="320.0" y="58.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">job 1  claimed</text>
<rect x="220" y="82" width="200" height="36" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="320.0" y="104.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">job 2  claimed</text>
<rect x="220" y="128" width="200" height="36" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="320.0" y="150.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">job 3  pending</text>
<rect x="220" y="174" width="200" height="36" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="320.0" y="196.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">job 4  pending</text>
<rect x="20" y="44" width="150" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="95.0" y="67.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Worker A</text>
<text x="95.0" y="83.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">working</text>
<rect x="470" y="90" width="150" height="52" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="545.0" y="113.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">Worker B</text>
<text x="545.0" y="129.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">working</text>
<text x="320" y="244" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">locks gone: the status column now protects the rows</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 376" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 5">
<defs><marker id="wsl-s5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="16" y="108" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">jobs, oldest first</text>
<rect x="16" y="118" width="314" height="42" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="173" y="144" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">job 1 · claimed</text>
<rect x="16" y="170" width="314" height="42" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="173" y="196" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">job 2 · claimed</text>
<rect x="16" y="222" width="314" height="42" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="173" y="248" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">job 3 · pending</text>
<rect x="16" y="274" width="314" height="42" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="173" y="300" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">job 4 · pending</text>
<rect x="16" y="10" width="160" height="58" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="96" y="35" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">Worker A</text>
<text x="96" y="54" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">working</text>
<rect x="196" y="10" width="160" height="58" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="276" y="35" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">Worker B</text>
<text x="276" y="54" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">working</text>
<text x="186" y="344" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">locks gone: the status</text>
<text x="186" y="361.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">column now protects the rows</text>
</svg>
:::
:::step "A third worker arrives. Claimed rows no longer match the filter, so it gets job 3."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 6">
<defs><marker id="wsl-s6" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="320" y="24" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">jobs, oldest first</text>
<rect x="220" y="36" width="200" height="36" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="320.0" y="58.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">job 1  claimed</text>
<rect x="220" y="82" width="200" height="36" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="320.0" y="104.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">job 2  claimed</text>
<rect x="220" y="128" width="200" height="36" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="320.0" y="150.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">job 3  locked by C</text>
<rect x="220" y="174" width="200" height="36" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="320.0" y="196.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">job 4  pending</text>
<rect x="20" y="44" width="150" height="52" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="95.0" y="67.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Worker A</text>
<text x="95.0" y="83.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">working</text>
<rect x="470" y="90" width="150" height="52" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="545.0" y="113.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Worker B</text>
<text x="545.0" y="129.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">working</text>
<rect x="20" y="156" width="150" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="95.0" y="179.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Worker C</text>
<text x="95.0" y="195.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">takes job 3</text>
<path d="M170 178 L216 148" fill="none" stroke="var(--acc)" stroke-width="1.8" marker-end="url(#wsl-s6)"/>
<text x="320" y="244" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">WHERE status = pending does the rest</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 376" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 6">
<defs><marker id="wsl-s6" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="16" y="108" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">jobs, oldest first</text>
<rect x="16" y="118" width="314" height="42" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="173" y="144" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">job 1 · claimed</text>
<rect x="16" y="170" width="314" height="42" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="173" y="196" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">job 2 · claimed</text>
<rect x="16" y="222" width="314" height="42" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="173" y="248" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">job 3 · locked by C</text>
<rect x="16" y="274" width="314" height="42" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="173" y="300" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">job 4 · pending</text>
<rect x="16" y="10" width="108" height="58" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="70" y="35" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">Worker A</text>
<text x="70" y="54" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">working</text>
<rect x="132" y="10" width="108" height="58" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="35" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">Worker B</text>
<text x="186" y="54" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">working</text>
<rect x="248" y="10" width="108" height="58" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="302" y="35" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">Worker C</text>
<text x="302" y="54" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">takes job 3</text>
<path d="M302 70 L302 86 Q302 94 310 94 L344 94 Q352 94 352 102 L352 235 Q352 243 344 243 L334 243" fill="none" stroke="var(--acc)" stroke-width="1.8" marker-end="url(#wsl-s6)" />
<text x="186" y="344" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">WHERE status = pending does the rest</text>
</svg>
:::
:::

## Why it doesn't block

Without `SKIP LOCKED`, two workers running this query at once would serialize:
the second blocks on the first's row lock. With it, the second worker *skips* any
row already locked and grabs the next available one.

:::callout ℹ "The mental model"
`FOR UPDATE` says "lock these rows." `SKIP LOCKED` adds "...and ignore the ones
someone else already locked." Together they give you contention-free, concurrent
dequeue with zero coordination.
:::

:::aside 🦀 "Ferris' hot tip"
Pair this with `LISTEN/NOTIFY` to wake workers on insert instead of polling. Push
for latency, pull (this query) for correctness. That combo is the heart of every
Postgres-native queue — Graphile Worker, River, and NotiQ.
:::

:::diagram "Waiting in line versus taking the next free job"
<svg viewBox="0 0 640 282" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="With plain FOR UPDATE worker B waits for worker A. With SKIP LOCKED both work at the same time.">
<defs><marker id="wsl-fig" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="24" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">FOR UPDATE</text>
<text x="20" y="58" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">worker A</text>
<rect x="110" y="44" width="230" height="26" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="225.0" y="61.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">holds job 1</text>
<text x="20" y="94" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">worker B</text>
<rect x="110" y="80" width="230" height="26" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="225.0" y="97.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">waits for A</text>
<rect x="350" y="80" width="200" height="26" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="450.0" y="97.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">then runs</text>
<line x1="20" y1="130" x2="620" y2="130" stroke="var(--line)" stroke-width="1"/>
<text x="20" y="156" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">FOR UPDATE SKIP LOCKED</text>
<text x="20" y="190" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">worker A</text>
<rect x="110" y="176" width="230" height="26" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="225.0" y="193.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">holds job 1</text>
<text x="20" y="226" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">worker B</text>
<rect x="116" y="212" width="230" height="26" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="231.0" y="229.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">holds job 2 at once</text>
<path d="M110 256 L600 256" fill="none" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#wsl-fig)"/>
<text x="620" y="274" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">time</text>
</svg>
:::

:::toy "Two workers, one queue"
Let both workers take a job, then switch the lock and do it again. The difference is what the second one does.

```html
<style>
  main { display: grid; gap: 16px; }
  ol { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px; }
  li { border: 1.5px solid var(--line); border-radius: 10px; padding: 10px 4px; text-align: center; font: 600 14px/1.35 var(--mono); transition: background .3s, border-color .3s, opacity .3s; }
  li small { display: block; font: 500 12.5px var(--mono); color: var(--dim); }
  li.held { border-color: var(--c); background: color-mix(in oklab, var(--c) 16%, transparent); }
  li.held small { color: var(--c); }
  li.done { opacity: .45; text-decoration: line-through; text-decoration-color: var(--dim); }
  .workers { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .worker { border: 1.5px solid color-mix(in oklab, var(--c) 60%, var(--line2)); border-radius: 12px; padding: 12px; display: grid; gap: 10px; align-content: space-between; }
  .worker b { font: 700 14px var(--mono); color: var(--c); display: block; }
  .worker span { font-size: 14.5px; line-height: 1.4; color: var(--mut); display: block; min-height: 41px; }
  .worker.waits { border-style: dashed; }
  .worker.waits span { color: var(--warn); }
  .worker button { width: 100%; padding-inline: 8px; }
</style>
<main></main>
<script>
  const colour = { A: "fnc", B: "vio" };
  let lock = "skip", jobs, workers;

  function reset() {
    jobs = [1, 2, 3, 4, 5].map((n) => ({ n, by: null, done: false }));
    workers = { A: { job: null, waits: null }, B: { job: null, waits: null } };
  }
  function take(name) {
    const open = jobs.filter((job) => !job.done);
    const job = lock === "skip" ? open.find((each) => !each.by) : open[0];
    workers[name].waits = null;
    if (!job) return;
    if (job.by) workers[name].waits = job.n;
    else { job.by = name; workers[name].job = job.n; }
  }
  function finish(name) {
    const job = jobs[workers[name].job - 1];
    Object.assign(job, { done: true, by: null });
    workers[name].job = null;
    for (const other of "AB") if (workers[other].waits === job.n) take(other);
  }

  const act = { lock: (kind) => { lock = kind; reset(); }, take, finish, reset };
  const button = (what, whom, text, more = "") => `<button data-do="${what}" data-to="${whom}" ${more}>${text}</button>`;

  function draw() {
    const left = jobs.some((job) => !job.done);
    const free = lock === "skip" ? jobs.some((job) => !job.done && !job.by) : left;
    const kinds = [["skip", "SKIP LOCKED"], ["wait", "FOR UPDATE"]];
    const row = kinds.map(([kind, text]) => button("lock", kind, text, `aria-pressed="${lock === kind}"`)).join("");
    const list = jobs.map((job) => `<li class="${job.done ? "done" : job.by ? "held" : ""}" style="--c: var(--${colour[job.by] ?? "line"})">job ${job.n}<small>${job.done ? "done" : job.by ? `with ${job.by}` : "free"}</small></li>`).join("");
    const cards = ["A", "B"].map((name) => {
      const { job, waits } = workers[name];
      const other = name === "A" ? "B" : "A";
      const said = job ? `Working on job ${job}` : waits ? `Waits until ${other} lets go of job ${waits}` : free ? "Has nothing to do" : left ? "Nothing free to take" : "All jobs are done";
      const press = job ? button("finish", name, `Finish job ${job}`) : waits ? button("", "", "Waiting", "disabled") : free ? button("take", name, "Take a job") : left ? button("", "", "Take a job", "disabled") : button("reset", name, "Start again");
      return `<div class="worker${waits ? " waits" : ""}" style="--c: var(--${colour[name]})"><div><b>Worker ${name}</b><span aria-live="polite">${said}</span></div>${press}</div>`;
    }).join("");
    document.querySelector("main").innerHTML = `<div class="seg" role="group" aria-label="Kind of lock">${row}</div><ol>${list}</ol><div class="workers">${cards}</div>`;
  }

  document.querySelector("main").addEventListener("click", (event) => {
    const pressed = event.target.closest("button");
    if (!pressed || pressed.disabled) return;
    const at = [...document.querySelectorAll("button")].indexOf(pressed);
    act[pressed.dataset.do](pressed.dataset.to);
    draw();
    // Everything is drawn again, so the keyboard goes back to where it was, or to the first button that can be pressed.
    const buttons = [...document.querySelectorAll("button")];
    (buttons[at]?.disabled ? buttons.find((each) => !each.disabled) : buttons[at])?.focus({ preventScroll: true });
  });
  reset();
  draw();
</script>
```
:::

It helps to set the three locking behaviours side by side. They differ only in what happens when the row you want is already taken.

:::matrix
| Clause | Row already locked | Good for |
|---|---|---|
| `FOR UPDATE` | Wait until the holder finishes | Updating one specific row, such as an account balance |
| `FOR UPDATE NOWAIT` | Raise an error at once | A request that should fail fast rather than hang |
| `FOR UPDATE SKIP LOCKED` | Leave it out of the result | Taking any available item from a pile |
:::

The last column is the whole point. A queue worker does not care which job it gets, only that it gets one. A bank transfer cares very much which account it touches, and skipping a locked account there would be a bug. The PostgreSQL manual is direct about this.

:::quote "PostgreSQL documentation, SELECT: The Locking Clause"
Skipping locked rows provides an inconsistent view of the data, so this is not suitable for general purpose work, but can be used to avoid lock contention with multiple consumers accessing a queue-like table.
:::

:::details "What if a row changed after my query started?"
Under the default READ COMMITTED isolation level, a locking read that meets a row which another transaction has since updated and committed looks at the newest version and checks the `WHERE` clause again. A job that was claimed a moment ago is no longer `pending`, so it drops out. You do not get it a second time just because your query began before the other worker committed.
:::

:::section when things go wrong
:::

## What the lock does not protect

A row lock lives exactly as long as the transaction that took it. Run the dequeue statement on its own, in autocommit mode, and the transaction ends as soon as the statement does. From then on, the only thing keeping other workers away is the word `claimed`.

That is fine until a worker dies halfway through a job. Nothing will change the status back, and the job stays claimed for ever. You have two reasonable designs.

:::tabs
:::tab "Claim and commit"
:::concept dist "Short lock, long lease"
Commit the claim at once, record claimed_at, and do the work with no transaction open. A separate reaper returns stale claims to pending. Scales well, but a slow job can be handed out twice if the lease is too short.
:::
:::
:::tab "Hold the transaction"
:::concept perf "Lock for the whole job"
Keep the transaction open while working and commit when done. A crash drops the connection, Postgres rolls back, and the job is pending again with no reaper. Costs one connection per running job and holds back vacuum while it runs.
:::
:::
:::

For jobs that finish in milliseconds, holding the transaction is pleasantly simple. For anything that calls a slow outside service, claim and commit. Long transactions stop vacuum from removing dead row versions anywhere they might still be visible, and a queue produces a lot of dead row versions.

```sql filename="reaper.sql"
UPDATE jobs
SET status = 'pending', claimed_at = NULL
WHERE status = 'claimed'
  AND claimed_at < now() - interval '5 minutes';
```

To make this work, the dequeue statement also has to set `claimed_at = now()` and add one to `attempts`. Once `attempts` passes your limit, move the job to `failed` and leave it there for a person to look at. Without that step, a job that always crashes its worker comes back for ever.

:::callout warn "At least once, never exactly once"
A worker can finish the outside effect and die before marking the job done. The job will run again. Make handlers idempotent: give each effect a key, and have the receiver ignore a key it has already seen.
:::

The full life of a job is a small state machine. It helps to follow one of them from start to end.

:::flow "The life of a job" follow
@about A pending job is claimed by a worker. It ends as done, or as failed after too many attempts; a retry or a stale lease puts it back to pending.
pending dim: pending
claimed vio: claimed
done grn: done
failed bad: failed
pending -> claimed: claim
claimed -> done: success
claimed -> failed: 5 tries
claimed --> pending: try again
@step pending: A job starts as a row that nobody owns. It is **pending**, and it can stay that way for a millisecond or for a week. Nothing is locked yet.
@step pending, pending -> claimed, claimed: A worker asks for the oldest pending row. `SKIP LOCKED` steps over rows another worker is holding, so two workers never get the same job.
@step claimed, claimed -> done, done: If the work succeeds, the worker marks the row **done**. The filter on `status` keeps it out of every later query.
@step claimed, claimed -> pending, pending: If the handler fails, or the worker dies and its lease goes stale, the row is **pending** again. The next worker picks it up as if nothing had happened.
@step claimed, claimed -> failed, failed: After five failed attempts, or whatever limit you set, the job stops here. It is **failed**, it stays out of the queue, and it waits for a person to look at it.
:::

## Waking workers without hammering the table

A worker that finds nothing has to decide when to look again. Poll too often and an idle system spends its time asking an empty table. Poll too rarely and new jobs sit around. `NOTIFY` closes the gap: the inserting transaction sends it, and listeners receive it only once that transaction commits, so a worker never wakes before the row is visible.

:::flow "How a new job wakes a worker"
@about A producer inserts a job and notifies in one transaction. Postgres tells every listening worker once it commits, and each runs the dequeue query. A slow timer covers a notification nobody heard.
producer fnc: Producer
jobs: jobs table
notify warn: NOTIFY
worker vio: Worker
timer dim: Slow timer
@box Postgres: jobs, notify
@box Worker machine: worker, timer
producer -> jobs: insert
producer -> notify: pg_notify
notify -> worker: wake
worker -> jobs: dequeue
timer --> worker: just in case
@step producer, producer -> jobs, jobs, producer -> notify, notify: One transaction inserts the job and calls pg_notify.
@step notify, notify -> worker, worker: It commits, and Postgres notifies every session that listens.
@step worker, worker -> jobs, jobs: Each worker runs the dequeue query until it returns no row. SKIP LOCKED sorts out who gets what.
@step timer, timer -> worker, worker: A slow timer still runs, in case a notification came while nobody was connected.
:::

:::callout tip "Notifications are hints"
They are not stored for listeners that are offline. Treat one as a reason to look at the table, and never as the job itself. LISTEN also needs a stable session, so it does not work through a transaction-mode pooler.
:::

## Try it with two windows

Two open transactions and three rows are enough to watch a worker step past a job somebody else has.

:::steps
:::step "Make a small queue"
Any database you can throw a table away in will do.

```sql
CREATE TABLE demo_jobs (
    id     bigint PRIMARY KEY,
    status text NOT NULL DEFAULT 'pending'
);
INSERT INTO demo_jobs SELECT generate_series(1, 3);
```
:::
:::step "Take a job and keep it"
Open `psql` and leave the transaction open, as a worker does while it is busy. The answer is job 1.

```sql
BEGIN;
SELECT id FROM demo_jobs
WHERE status = 'pending'
ORDER BY id LIMIT 1
FOR UPDATE SKIP LOCKED;
```
:::
:::step "Run the same lines in a second window"
It answers at once, with job 2. Job 1 is locked, so the query went past it.
:::
:::step "Leave the two words out"
Type `ROLLBACK;` in the second window, then run the lines again without `SKIP LOCKED`.

:::callout note "Now it waits"
The second window hangs on job 1 until the first one lets go. With twenty workers, nineteen of them would hang there.
:::
:::
:::step "Clean up"
Type `ROLLBACK;` in both windows, then drop the table in one of them.

```sql
DROP TABLE demo_jobs;
```
:::
:::

## When to reach for a real broker

- Throughput beyond what a single primary can sustain.
- Cross-region replication of the queue itself.
- Fan-out to many independent consumer groups.

Until then, the database you already operate is one `SKIP LOCKED` away from being
a perfectly good job queue.

:::cards
:::card teal "Postgres queue" "owns: work tied to your data"
- transactional enqueue
- one system to run
Best when a job is a consequence of a database write and the volume fits comfortably on your primary.
:::
:::card purple "Log broker" "owns: streams many readers replay"
- consumer groups
- retention
Best when several independent consumers each need the whole stream, or need to rewind it.
:::
:::

There is one operational cost to budget for. Every claim and every completion is an `UPDATE`, and in Postgres an update writes a new row version and leaves the old one behind until vacuum removes it. On a busy queue, watch dead tuples on the table, keep transactions short, and delete or archive finished jobs on a schedule so the table does not grow without limit.

:::details "Claiming several jobs at once"
Batching saves round trips. Put the locking select in a common table expression and join the update to it, so the set of rows is chosen once. Writing it as `id IN (SELECT ... LIMIT 10 FOR UPDATE SKIP LOCKED)` can, under some query plans, run the subquery more than once and claim more rows than you asked for.

```sql
WITH picked AS (
    SELECT id FROM jobs WHERE status = 'pending'
    ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 10
)
UPDATE jobs SET status = 'claimed'
FROM picked WHERE jobs.id = picked.id
RETURNING jobs.*;
```
:::

:::eyebrow take these with you
:::

:::icon-cards accent
shield | Lock the row | FOR UPDATE makes sure one transaction owns a candidate at a time.
network | Skip, do not wait | SKIP LOCKED lets every worker make progress at once.
clock | Plan for death | Leases, a reaper and an attempt limit recover abandoned work.
book | Expect repeats | Delivery is at least once, so handlers must be idempotent.
:::

A queue inside the database will not win a contest against a dedicated broker on raw volume. It does not need to. It gives you transactional enqueue, inspectable state and one less service to keep alive, in a statement short enough to read in one breath. The [pooling pitfalls](/writing/postgres-connection-pooling-pitfalls) article covers what happens when many workers share a few connections.
