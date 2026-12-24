A table holds 100,000 rows. Nothing is inserted or deleted, only updated, and it goes from 12 MB to 72 MB. `VACUUM` runs, reports success, and frees nothing. The only unusual thing on the server is one session that opened a Repeatable Read transaction, ran a `SELECT`, and never committed. This article explains why that happens, from the bytes in a row header up to the settings that stop it.

:::meta-pills
Database | PostgreSQL 16.16
Newer release covered | 19 (November 2026)
Topic | MVCC, HOT, vacuum, wraparound
Demo schema | mvcc_demo
Depth | from row header bytes to settings
:::

:::grid
:::gitem 12 MB to 72 MB
A 100,000-row table that only ever gets updates. No inserts, no deletes, six times the size.
:::
:::gitem VACUUM frees nothing
It runs and reports success. The space stays where it is.
:::
:::gitem One quiet session
Repeatable Read, one SELECT, never committed. That is the whole cause.
:::
:::

:::details "About the lab: machine, sessions and settings"
Everything shown here ran on **PostgreSQL 16.16** on a 4 vCPU cloud VM. The current major release is 19 (November 2026), and a section near the end lists what is different there. The `A=>`, `B=>` prompts are separate `psql` sessions, labelled by the script that drove them. To keep listings short I cut command tags, row counts, some headers and repeated queries. I turned autovacuum off on the demo tables so that cleanup happens only when I ask for it, and set `synchronous_commit = on` because this sandbox defaults to off. The tables live in a schema called `mvcc_demo`, and the `pageinspect` extension lets us read raw pages.
:::

:::eyebrow part one
:::

:::section the anatomy of a row
:::

## Every row is a row version

PostgreSQL implements multiversion concurrency control by never overwriting a row in place. An `UPDATE` writes a new version and marks the old one. A `DELETE` only marks. Each version (a *tuple*) has an address and a header that records, among other things:

:::diagram "A row version: who made it, who ended it, where it lives"
<svg viewBox="0 0 640 142" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Layout of a heap tuple: xmin, xmax, ctid, infomask, then column data">
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">one tuple: a header, then your columns</text>
<rect x="20" y="36" width="100" height="56" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="70" y="59" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">xmin</text>
<text x="70" y="79" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">855</text>
<rect x="124" y="36" width="100" height="56" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="174" y="59" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">xmax</text>
<text x="174" y="79" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">0</text>
<rect x="228" y="36" width="100" height="56" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="278" y="59" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">ctid</text>
<text x="278" y="79" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">(0,1)</text>
<rect x="332" y="36" width="120" height="56" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="392" y="59" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">infomask</text>
<text x="392" y="79" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">hint bits</text>
<rect x="456" y="36" width="164" height="56" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="538" y="59" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">column data</text>
<text x="538" y="79" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">1, ada, 100</text>
<path d="M20 102 L20 110 L452 110 L452 102" fill="none" stroke="var(--dim)" stroke-width="1.5"/>
<text x="236" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">header: read on every visibility check</text>
<path d="M456 102 L456 110 L620 110 L620 102" fill="none" stroke="var(--dim)" stroke-width="1.5"/>
<text x="538" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">your row</text>
</svg>
:::

:::cards
:::card blue "xmin" "owns: the birth"
- creator
The ID of the transaction that created this version.
:::
:::card pink "xmax" "owns: the ending, maybe"
- delete
- replace
- lock
The ID of the transaction that deleted, replaced or locked it. Zero if none.
:::
:::card teal "ctid" "owns: the address"
- page
- slot
The address of this version, as (page number, slot in page).
:::
:::

All three can be selected like ordinary columns. Watch an update from two sessions:

```text
A=> CREATE TABLE account (id int PRIMARY KEY, owner text, balance int)
A->   WITH (autovacuum_enabled = off);
A=> INSERT INTO account VALUES (1, 'ada', 100), (2, 'grace', 200);
A=> SELECT ctid, xmin, xmax, * FROM account;
 ctid  | xmin | xmax | id | owner | balance 
-------+------+------+----+-------+---------
 (0,1) |  855 |    0 |  1 | ada   |     100
 (0,2) |  855 |    0 |  2 | grace |     200

A=> BEGIN;
A=> UPDATE account SET balance = 150 WHERE id = 1;
A=> SELECT pg_current_xact_id();
                856
A=> SELECT ctid, xmin, xmax, * FROM account;
 ctid  | xmin | xmax | id | owner | balance 
-------+------+------+----+-------+---------
 (0,2) |  855 |    0 |  2 | grace |     200
 (0,3) |  856 |    0 |  1 | ada   |     150

B=> SELECT ctid, xmin, xmax, * FROM account;
 ctid  | xmin | xmax | id | owner | balance 
-------+------+------+----+-------+---------
 (0,1) |  855 |  856 |  1 | ada   |     100
 (0,2) |  855 |    0 |  2 | grace |     200
```

Both versions of Ada's row are on disk at once. A sees the new one at `(0,3)`. B still sees the old one at `(0,1)`, which already says "transaction 856 replaced me". B ignores that note because 856 has not committed. Once it does, B's next statement shows `(0,3)`.

:::diagram-sequence
:::step "Two rows on page 0, both created by transaction 855 and long committed."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Update visibility, step 1">
<defs><marker id="mv-ua" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="var(--acc)" stroke-width="1.6"/></marker><marker id="mv-ub" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="var(--fnc)" stroke-width="1.6"/></marker></defs>
<rect x="172" y="10" width="296" height="200" rx="10" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="186" y="30" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">heap page 0</text>
<rect x="186" y="40" width="268" height="46" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="198" y="59" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">(0,1)  ada    100</text>
<text x="198" y="77" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">xmin 855   xmax 0</text>
<rect x="186" y="94" width="268" height="46" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="198" y="113" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">(0,2)  grace  200</text>
<text x="198" y="131" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">xmin 855   xmax 0</text>
<rect x="186" y="148" width="268" height="46" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="320" y="176" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">free space</text>
<rect x="12" y="76" width="128" height="54" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="76" y="99" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">session A</text>
<text x="76" y="117" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">idle</text>
<rect x="500" y="76" width="128" height="54" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="564" y="99" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">session B</text>
<text x="564" y="117" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">idle</text>
<rect x="172" y="220" width="296" height="32" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="320" y="240" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12">pg_xact:  855 committed</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 348" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Update visibility, step 1">
<defs><marker id="mv-ua" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="var(--acc)" stroke-width="1.6" /></marker><marker id="mv-ub" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="var(--fnc)" stroke-width="1.6" /></marker></defs>
<rect x="40" y="98" width="292" height="196" rx="10" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="54" y="118" fill="var(--dim)" font-family="var(--mono)" font-size="13">heap page 0</text>
<rect x="52" y="128" width="268" height="48" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="64" y="148.3" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">(0,1)  ada    100</text>
<text x="64" y="167.1" fill="var(--dim)" font-family="var(--mono)" font-size="13">xmin 855   xmax 0</text>
<rect x="52" y="182" width="268" height="48" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="64" y="202.3" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">(0,2)  grace  200</text>
<text x="64" y="221.1" fill="var(--dim)" font-family="var(--mono)" font-size="13">xmin 855   xmax 0</text>
<rect x="52" y="236" width="268" height="48" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="186" y="265.8" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">free space</text>
<rect x="8" y="8" width="170" height="54" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="93" y="31" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">session A</text>
<text x="93" y="50" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">idle</text>
<rect x="194" y="8" width="170" height="54" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="279" y="31" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">session B</text>
<text x="279" y="50" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">idle</text>
<rect x="40" y="304" width="292" height="34" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="186" y="326" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14">pg_xact:  855 committed</text>
</svg>
:::
:::step "A runs UPDATE. A new version appears at (0,3) and the old one is stamped with xmax 856."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Update visibility, step 2">
<defs><marker id="mv-ua" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="var(--acc)" stroke-width="1.6"/></marker><marker id="mv-ub" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="var(--fnc)" stroke-width="1.6"/></marker></defs>
<rect x="172" y="10" width="296" height="200" rx="10" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="186" y="30" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">heap page 0</text>
<rect x="186" y="40" width="268" height="46" rx="6" fill="none" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="198" y="59" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">(0,1)  ada    100</text>
<text x="198" y="77" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">xmin 855   xmax 856</text>
<rect x="186" y="94" width="268" height="46" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="198" y="113" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">(0,2)  grace  200</text>
<text x="198" y="131" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">xmin 855   xmax 0</text>
<rect x="186" y="148" width="268" height="46" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="198" y="167" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">(0,3)  ada    150</text>
<text x="198" y="185" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">xmin 856   xmax 0</text>
<rect x="12" y="76" width="128" height="54" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="76" y="99" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">session A</text>
<text x="76" y="117" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">updating</text>
<rect x="500" y="76" width="128" height="54" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="564" y="99" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">session B</text>
<text x="564" y="117" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">idle</text>
<path d="M76 130 C 76 171, 120 171, 182 171" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#mv-ua)"/>
<text x="76" y="190" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11">writes (0,3)</text>
<rect x="172" y="220" width="296" height="32" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="320" y="240" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12">pg_xact:  856 in progress</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 348" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Update visibility, step 2">
<defs><marker id="mv-ua" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="var(--acc)" stroke-width="1.6" /></marker><marker id="mv-ub" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="var(--fnc)" stroke-width="1.6" /></marker></defs>
<rect x="40" y="98" width="292" height="196" rx="10" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="54" y="118" fill="var(--dim)" font-family="var(--mono)" font-size="13">heap page 0</text>
<rect x="52" y="128" width="268" height="48" rx="6" fill="none" stroke="var(--fnc)" stroke-width="1.3" />
<text x="64" y="148.3" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">(0,1)  ada    100</text>
<text x="64" y="167.1" fill="var(--dim)" font-family="var(--mono)" font-size="13">xmin 855   xmax 856</text>
<rect x="52" y="182" width="268" height="48" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="64" y="202.3" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">(0,2)  grace  200</text>
<text x="64" y="221.1" fill="var(--dim)" font-family="var(--mono)" font-size="13">xmin 855   xmax 0</text>
<rect x="52" y="236" width="268" height="48" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="64" y="256.3" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">(0,3)  ada    150</text>
<text x="64" y="275.1" fill="var(--dim)" font-family="var(--mono)" font-size="13">xmin 856   xmax 0</text>
<rect x="8" y="8" width="170" height="54" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="93" y="31" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">session A</text>
<text x="93" y="50" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">updating</text>
<rect x="194" y="8" width="170" height="54" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="279" y="31" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">session B</text>
<text x="279" y="50" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">idle</text>
<path d="M22 64 L22 252 Q22 260 30 260 L48 260" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#mv-ua)" />
<text x="34" y="84" fill="var(--acc)" font-family="var(--mono)" font-size="13">writes (0,3)</text>
<rect x="40" y="304" width="292" height="34" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="186" y="326" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14">pg_xact:  856 in progress</text>
</svg>
:::
:::step "A reads its own change: it sees the new version at (0,3)."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Update visibility, step 3">
<defs><marker id="mv-ua" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="var(--acc)" stroke-width="1.6"/></marker><marker id="mv-ub" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="var(--fnc)" stroke-width="1.6"/></marker></defs>
<rect x="172" y="10" width="296" height="200" rx="10" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="186" y="30" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">heap page 0</text>
<rect x="186" y="40" width="268" height="46" rx="6" fill="none" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="198" y="59" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">(0,1)  ada    100</text>
<text x="198" y="77" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">xmin 855   xmax 856</text>
<rect x="186" y="94" width="268" height="46" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="198" y="113" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">(0,2)  grace  200</text>
<text x="198" y="131" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">xmin 855   xmax 0</text>
<rect x="186" y="148" width="268" height="46" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="198" y="167" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">(0,3)  ada    150</text>
<text x="198" y="185" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">xmin 856   xmax 0</text>
<rect x="12" y="76" width="128" height="54" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="76" y="99" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">session A</text>
<text x="76" y="117" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">reading</text>
<rect x="500" y="76" width="128" height="54" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="564" y="99" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">session B</text>
<text x="564" y="117" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">idle</text>
<path d="M76 130 C 76 171, 120 171, 182 171" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#mv-ua)"/>
<text x="76" y="190" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11">A sees (0,3)</text>
<rect x="172" y="220" width="296" height="32" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="320" y="240" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12">pg_xact:  856 in progress</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 348" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Update visibility, step 3">
<defs><marker id="mv-ua" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="var(--acc)" stroke-width="1.6" /></marker><marker id="mv-ub" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="var(--fnc)" stroke-width="1.6" /></marker></defs>
<rect x="40" y="98" width="292" height="196" rx="10" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="54" y="118" fill="var(--dim)" font-family="var(--mono)" font-size="13">heap page 0</text>
<rect x="52" y="128" width="268" height="48" rx="6" fill="none" stroke="var(--fnc)" stroke-width="1.3" />
<text x="64" y="148.3" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">(0,1)  ada    100</text>
<text x="64" y="167.1" fill="var(--dim)" font-family="var(--mono)" font-size="13">xmin 855   xmax 856</text>
<rect x="52" y="182" width="268" height="48" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="64" y="202.3" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">(0,2)  grace  200</text>
<text x="64" y="221.1" fill="var(--dim)" font-family="var(--mono)" font-size="13">xmin 855   xmax 0</text>
<rect x="52" y="236" width="268" height="48" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="64" y="256.3" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">(0,3)  ada    150</text>
<text x="64" y="275.1" fill="var(--dim)" font-family="var(--mono)" font-size="13">xmin 856   xmax 0</text>
<rect x="8" y="8" width="170" height="54" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="93" y="31" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">session A</text>
<text x="93" y="50" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">reading</text>
<rect x="194" y="8" width="170" height="54" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="279" y="31" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">session B</text>
<text x="279" y="50" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">idle</text>
<path d="M22 64 L22 252 Q22 260 30 260 L48 260" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#mv-ua)" />
<text x="34" y="84" fill="var(--acc)" font-family="var(--mono)" font-size="13">A sees (0,3)</text>
<rect x="40" y="304" width="292" height="34" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="186" y="326" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14">pg_xact:  856 in progress</text>
</svg>
:::
:::step "B reads the same page. 856 has not committed, so B ignores the stamp and sees (0,1)."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Update visibility, step 4">
<defs><marker id="mv-ua" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="var(--acc)" stroke-width="1.6"/></marker><marker id="mv-ub" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="var(--fnc)" stroke-width="1.6"/></marker></defs>
<rect x="172" y="10" width="296" height="200" rx="10" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="186" y="30" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">heap page 0</text>
<rect x="186" y="40" width="268" height="46" rx="6" fill="none" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="198" y="59" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">(0,1)  ada    100</text>
<text x="198" y="77" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">xmin 855   xmax 856</text>
<rect x="186" y="94" width="268" height="46" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="198" y="113" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">(0,2)  grace  200</text>
<text x="198" y="131" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">xmin 855   xmax 0</text>
<rect x="186" y="148" width="268" height="46" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="198" y="167" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">(0,3)  ada    150</text>
<text x="198" y="185" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">xmin 856   xmax 0</text>
<rect x="12" y="76" width="128" height="54" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="76" y="99" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">session A</text>
<text x="76" y="117" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">still open</text>
<rect x="500" y="76" width="128" height="54" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="564" y="99" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">session B</text>
<text x="564" y="117" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">reading</text>
<path d="M564 76 C 564 58, 520 58, 458 58" fill="none" stroke="var(--fnc)" stroke-width="1.5" marker-end="url(#mv-ub)"/>
<text x="564" y="40" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11">B sees (0,1)</text>
<rect x="172" y="220" width="296" height="32" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="320" y="240" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12">pg_xact:  856 in progress</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 348" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Update visibility, step 4">
<defs><marker id="mv-ua" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="var(--acc)" stroke-width="1.6" /></marker><marker id="mv-ub" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="var(--fnc)" stroke-width="1.6" /></marker></defs>
<rect x="40" y="98" width="292" height="196" rx="10" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="54" y="118" fill="var(--dim)" font-family="var(--mono)" font-size="13">heap page 0</text>
<rect x="52" y="128" width="268" height="48" rx="6" fill="none" stroke="var(--fnc)" stroke-width="1.3" />
<text x="64" y="148.3" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">(0,1)  ada    100</text>
<text x="64" y="167.1" fill="var(--dim)" font-family="var(--mono)" font-size="13">xmin 855   xmax 856</text>
<rect x="52" y="182" width="268" height="48" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="64" y="202.3" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">(0,2)  grace  200</text>
<text x="64" y="221.1" fill="var(--dim)" font-family="var(--mono)" font-size="13">xmin 855   xmax 0</text>
<rect x="52" y="236" width="268" height="48" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="64" y="256.3" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">(0,3)  ada    150</text>
<text x="64" y="275.1" fill="var(--dim)" font-family="var(--mono)" font-size="13">xmin 856   xmax 0</text>
<rect x="8" y="8" width="170" height="54" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="93" y="31" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">session A</text>
<text x="93" y="50" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">still open</text>
<rect x="194" y="8" width="170" height="54" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="279" y="31" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">session B</text>
<text x="279" y="50" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">reading</text>
<path d="M350 64 L350 144 Q350 152 342 152 L324 152" fill="none" stroke="var(--fnc)" stroke-width="1.5" marker-end="url(#mv-ub)" />
<text x="338" y="84" text-anchor="end" fill="var(--fnc)" font-family="var(--mono)" font-size="13">B sees (0,1)</text>
<rect x="40" y="304" width="292" height="34" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="186" y="326" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14">pg_xact:  856 in progress</text>
</svg>
:::
:::step "A commits. No tuple is touched: the commit log records that 856 committed."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Update visibility, step 5">
<defs><marker id="mv-ua" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="var(--acc)" stroke-width="1.6"/></marker><marker id="mv-ub" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="var(--fnc)" stroke-width="1.6"/></marker></defs>
<rect x="172" y="10" width="296" height="200" rx="10" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="186" y="30" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">heap page 0</text>
<rect x="186" y="40" width="268" height="46" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="198" y="59" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">(0,1)  ada    100</text>
<text x="198" y="77" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">xmin 855   xmax 856</text>
<rect x="186" y="94" width="268" height="46" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="198" y="113" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">(0,2)  grace  200</text>
<text x="198" y="131" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">xmin 855   xmax 0</text>
<rect x="186" y="148" width="268" height="46" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="198" y="167" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">(0,3)  ada    150</text>
<text x="198" y="185" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">xmin 856   xmax 0</text>
<rect x="12" y="76" width="128" height="54" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="76" y="99" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">session A</text>
<text x="76" y="117" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">COMMIT</text>
<rect x="500" y="76" width="128" height="54" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="564" y="99" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">session B</text>
<text x="564" y="117" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">idle</text>
<rect x="172" y="220" width="296" height="32" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="320" y="240" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">pg_xact:  856 committed</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 348" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Update visibility, step 5">
<defs><marker id="mv-ua" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="var(--acc)" stroke-width="1.6" /></marker><marker id="mv-ub" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="var(--fnc)" stroke-width="1.6" /></marker></defs>
<rect x="40" y="98" width="292" height="196" rx="10" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="54" y="118" fill="var(--dim)" font-family="var(--mono)" font-size="13">heap page 0</text>
<rect x="52" y="128" width="268" height="48" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="64" y="148.3" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">(0,1)  ada    100</text>
<text x="64" y="167.1" fill="var(--dim)" font-family="var(--mono)" font-size="13">xmin 855   xmax 856</text>
<rect x="52" y="182" width="268" height="48" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="64" y="202.3" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">(0,2)  grace  200</text>
<text x="64" y="221.1" fill="var(--dim)" font-family="var(--mono)" font-size="13">xmin 855   xmax 0</text>
<rect x="52" y="236" width="268" height="48" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="64" y="256.3" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">(0,3)  ada    150</text>
<text x="64" y="275.1" fill="var(--dim)" font-family="var(--mono)" font-size="13">xmin 856   xmax 0</text>
<rect x="8" y="8" width="170" height="54" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="93" y="31" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">session A</text>
<text x="93" y="50" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">COMMIT</text>
<rect x="194" y="8" width="170" height="54" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="279" y="31" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">session B</text>
<text x="279" y="50" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">idle</text>
<rect x="40" y="304" width="292" height="34" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="186" y="326" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14">pg_xact:  856 committed</text>
</svg>
:::
:::step "B runs its next statement with a new snapshot and sees (0,3). The old version is still on disk."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Update visibility, step 6">
<defs><marker id="mv-ua" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="var(--acc)" stroke-width="1.6"/></marker><marker id="mv-ub" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="var(--fnc)" stroke-width="1.6"/></marker></defs>
<rect x="172" y="10" width="296" height="200" rx="10" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="186" y="30" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">heap page 0</text>
<rect x="186" y="40" width="268" height="46" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="198" y="59" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">(0,1)  ada    100</text>
<text x="198" y="77" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">xmin 855   xmax 856</text>
<rect x="186" y="94" width="268" height="46" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="198" y="113" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">(0,2)  grace  200</text>
<text x="198" y="131" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">xmin 855   xmax 0</text>
<rect x="186" y="148" width="268" height="46" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="198" y="167" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">(0,3)  ada    150</text>
<text x="198" y="185" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">xmin 856   xmax 0</text>
<rect x="12" y="76" width="128" height="54" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="76" y="99" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">session A</text>
<text x="76" y="117" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">done</text>
<rect x="500" y="76" width="128" height="54" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="564" y="99" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">session B</text>
<text x="564" y="117" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">reading again</text>
<path d="M564 130 C 564 171, 520 171, 458 171" fill="none" stroke="var(--fnc)" stroke-width="1.5" marker-end="url(#mv-ub)"/>
<text x="564" y="190" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11">B sees (0,3)</text>
<rect x="172" y="220" width="296" height="32" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="320" y="240" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">pg_xact:  856 committed</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 348" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Update visibility, step 6">
<defs><marker id="mv-ua" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="var(--acc)" stroke-width="1.6" /></marker><marker id="mv-ub" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="var(--fnc)" stroke-width="1.6" /></marker></defs>
<rect x="40" y="98" width="292" height="196" rx="10" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="54" y="118" fill="var(--dim)" font-family="var(--mono)" font-size="13">heap page 0</text>
<rect x="52" y="128" width="268" height="48" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="64" y="148.3" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">(0,1)  ada    100</text>
<text x="64" y="167.1" fill="var(--dim)" font-family="var(--mono)" font-size="13">xmin 855   xmax 856</text>
<rect x="52" y="182" width="268" height="48" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="64" y="202.3" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">(0,2)  grace  200</text>
<text x="64" y="221.1" fill="var(--dim)" font-family="var(--mono)" font-size="13">xmin 855   xmax 0</text>
<rect x="52" y="236" width="268" height="48" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="64" y="256.3" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">(0,3)  ada    150</text>
<text x="64" y="275.1" fill="var(--dim)" font-family="var(--mono)" font-size="13">xmin 856   xmax 0</text>
<rect x="8" y="8" width="170" height="54" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="93" y="31" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">session A</text>
<text x="93" y="50" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">done</text>
<rect x="194" y="8" width="170" height="54" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="279" y="31" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">session B</text>
<text x="279" y="50" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">reading again</text>
<path d="M350 64 L350 252 Q350 260 342 260 L324 260" fill="none" stroke="var(--fnc)" stroke-width="1.5" marker-end="url(#mv-ub)" />
<text x="338" y="84" text-anchor="end" fill="var(--fnc)" font-family="var(--mono)" font-size="13">B sees (0,3)</text>
<rect x="40" y="304" width="292" height="34" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="186" y="326" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14">pg_xact:  856 committed</text>
</svg>
:::
:::

No reader took a lock and no reader waited. The price is that the old version is still there.

:::callout tip "The one-line model"
An UPDATE is an insert plus a note on the old row. Nothing is ever edited where it stands.
:::

### `xmax` does not mean "deleted"

It is tempting to read a non-zero `xmax` as a dead row. It is not.

```text
A=> BEGIN;
A=> DELETE FROM account WHERE id = 2;
A=> ROLLBACK;
A=> SELECT ctid, xmin, xmax, * FROM account WHERE id = 2;
 ctid  | xmin | xmax | id | owner | balance 
-------+------+------+----+-------+---------
 (0,2) |  855 |  857 |  2 | grace |     200

A=> BEGIN;
A=> SELECT * FROM account WHERE id = 1 FOR UPDATE;
A=> COMMIT;
A=> SELECT ctid, xmin, xmax, * FROM account WHERE id = 1;
 ctid  | xmin | xmax | id | owner | balance 
-------+------+------+----+-------+---------
 (0,3) |  856 |  858 |  1 | ada   |     150
```

The first result carries the ID of a transaction that rolled back. Rollback did not go back and erase anything; it only recorded, in the commit log (`pg_xact`), that 857 aborted. That is why rollback is cheap. The second carries the ID of a transaction that merely locked the row, with a header flag saying "lock only". When several transactions lock one row, `xmax` can instead hold a *multixact* ID that stands for the whole group.

:::tabs
:::tab "Rolled back"
:::concept abort "A delete that never happened"
The xmax still carries the ID of the aborted transaction. The commit log says it aborted, so readers ignore it and the row is alive.
:::
:::
:::tab "Locked"
:::concept lock "SELECT FOR UPDATE"
The xmax carries the ID of a transaction that only locked the row. A header flag says "lock only", so nothing was deleted.
:::
:::
:::tab "Shared"
:::concept group "Multixact"
When several transactions lock one row, xmax can instead hold a multixact ID that stands for the whole group.
:::
:::
:::tab "Really gone"
:::concept dead "Committed delete or update"
The transaction in xmax committed. Snapshots taken after that no longer see this version, although older ones still may.
:::
:::
:::

:::quote
An xmax is a question, not an answer.
:::

So an `xmax` is a question, not an answer: who was that transaction, and how did it end, as far as I am concerned?

:::eyebrow part two
:::

:::section who sees what
:::

## Snapshots

"As far as I am concerned" is defined by a snapshot. It has three parts, printed by `pg_current_snapshot()` as `xmin:xmax:xip_list`:

:::signals
:::signal xmin
Every transaction ID below this had finished when the snapshot was taken.
:::
:::signal xmax
One past the highest ID that had completed. Anything at or above it is treated as not yet happened.
:::
:::signal xip_list
IDs between the two that were still running.
:::
:::

:::diagram "The snapshot cuts the transaction ID line into past, in progress and future"
<svg viewBox="0 0 640 170" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Transaction IDs 860 to 866 marked as finished, running or future for snapshot 863:865:863">
<text x="20" y="20" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">R holds snapshot 863:865:863</text>
<line x1="30" y1="92" x2="615" y2="92" stroke="var(--line)" stroke-width="1.5"/>
<rect x="34" y="78" width="52" height="28" rx="6" fill="var(--bg)"/>
<rect x="34" y="78" width="52" height="28" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="60" y="96" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">860</text>
<rect x="120" y="78" width="52" height="28" rx="6" fill="var(--bg)"/>
<rect x="120" y="78" width="52" height="28" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="146" y="96" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">861</text>
<rect x="206" y="78" width="52" height="28" rx="6" fill="var(--bg)"/>
<rect x="206" y="78" width="52" height="28" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="232" y="96" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">862</text>
<rect x="292" y="78" width="52" height="28" rx="6" fill="var(--bg)"/>
<rect x="292" y="78" width="52" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="318" y="96" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">863</text>
<rect x="378" y="78" width="52" height="28" rx="6" fill="var(--bg)"/>
<rect x="378" y="78" width="52" height="28" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="404" y="96" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">864</text>
<rect x="464" y="78" width="52" height="28" rx="6" fill="var(--bg)" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="490" y="96" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">865</text>
<rect x="550" y="78" width="52" height="28" rx="6" fill="var(--bg)" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="576" y="96" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">866</text>
<line x1="318" y1="46" x2="318" y2="74" stroke="var(--fnc)" stroke-width="1.5"/>
<text x="318" y="38" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11">xmin = 863</text>
<line x1="490" y1="46" x2="490" y2="74" stroke="var(--dim)" stroke-width="1.5"/>
<text x="490" y="38" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">xmax = 865</text>
<path d="M34 116 L34 124 L258 124 L258 116" fill="none" stroke="var(--acc)" stroke-width="1.5"/>
<text x="146" y="142" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11">finished: ask pg_xact</text>
<text x="318" y="160" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11">in xip_list: running</text>
<path d="M464 116 L464 124 L602 124 L602 116" fill="none" stroke="var(--dim)" stroke-width="1.5"/>
<text x="590" y="142" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11">not yet happened</text>
<text x="404" y="62" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">aborted</text>
</svg>
:::

The snapshot is not a copy of any data. It is a few numbers that let a backend classify any version it finds. (These snapshot fields are not the tuple's `xmin` and `xmax`, despite the names.)

When a snapshot is taken depends on the isolation level. In **Read Committed**, the default, each statement takes a new one. In **Repeatable Read**, the transaction takes one at its first real statement (not at `BEGIN`) and keeps it until the end.

:::tabs
:::tab "Read Committed"
:::concept default "A snapshot per statement"
Each statement takes a new snapshot. Two SELECTs in one transaction can see different data.
:::
:::concept writers "Collisions wait, then recheck"
A writer that hits a locked row waits, follows the chain to the new version and rechecks its WHERE clause.
:::
:::
:::tab "Repeatable Read"
:::concept frozen "One snapshot per transaction"
Taken at the first real statement, not at BEGIN, and kept until the end.
:::
:::concept writers "Collisions fail"
A writer may not use a version its snapshot cannot see. It gets a serialization error and must retry.
:::
:::
:::

### Seven rows, one for each case

This setup produces one tuple for every interesting situation. A, C and D are ordinary history. Then W starts writing and stays open, another transaction inserts F and rolls back, and R takes its snapshot.

```text
A=> CREATE TABLE v (label text) WITH (autovacuum_enabled = off);
A=> INSERT INTO v VALUES ('A: plain committed row'),
A->   ('B: deleted by W'), ('C: delete rolled back'), ('D: deleted long ago');
A=> DELETE FROM v WHERE label LIKE 'D:%';
A=> BEGIN; DELETE FROM v WHERE label LIKE 'C:%'; ROLLBACK;
W=> BEGIN;
W=> INSERT INTO v VALUES ('E: inserted by W');
W=> DELETE FROM v WHERE label LIKE 'B:%';
A=> BEGIN; INSERT INTO v VALUES ('F: insert rolled back'); ROLLBACK;
R=> BEGIN ISOLATION LEVEL REPEATABLE READ;
R=> SELECT pg_current_snapshot();
 863:865:863
W=> COMMIT;
A=> INSERT INTO v VALUES ('G: inserted after R''s snapshot');

R=> SELECT xmin, xmax, label FROM v;
 xmin | xmax |         label          
------+------+------------------------
  860 |    0 | A: plain committed row
  860 |  863 | B: deleted by W
  860 |  862 | C: delete rolled back

B=> SELECT xmin, xmax, label FROM v;
 xmin | xmax |             label              
------+------+--------------------------------
  860 |    0 | A: plain committed row
  860 |  862 | C: delete rolled back
  863 |    0 | E: inserted by W
  865 |    0 | G: inserted after R's snapshot
```

The same table gives two different answers, and both are correct. All seven tuples are physically on page 0:

```text
B=> SELECT lp, t_xmin, t_xmax,
B->        convert_from(substr(t_data, 2), 'UTF8') AS label
B-> FROM heap_page_items(get_raw_page('v', 0));
 lp | t_xmin | t_xmax |             label              
----+--------+--------+--------------------------------
  1 |    860 |      0 | A: plain committed row
  2 |    860 |    863 | B: deleted by W
  3 |    860 |    862 | C: delete rolled back
  4 |    860 |    861 | D: deleted long ago
  5 |    863 |      0 | E: inserted by W
  6 |    864 |      0 | F: insert rolled back
  7 |    865 |      0 | G: inserted after R's snapshot
```


:::aside 🔍 "The page inspector"
`heap_page_items` does not care about your snapshot. It shows every tuple that is physically on the page: the aborted one, the deleted one and the one from your future.
:::

## The visibility rule

A version is visible if its creator committed from your point of view, and its deleter did not.

:::math
\text{visible}(t) \iff C_S(t.xmin) \;\land\; \lnot\big(t.xmax \neq 0 \,\land\, C_S(t.xmax)\big)
:::

:::mermaid
flowchart TD
  S[Tuple found on a page] --> A{Did xmin commit<br/>before my snapshot?}
  A -- no --> H[Invisible]
  A -- yes --> B{Is xmax empty<br/>or lock-only?}
  B -- yes --> V[Visible]
  B -- no --> C{Did xmax commit<br/>before my snapshot?}
  C -- no --> V
  C -- yes --> H
:::

"Committed before my snapshot" means all of: the ID is below the snapshot's `xmax`, it is not in `xip_list`, and the commit log says committed.

:::math
C_S(x) \iff x < S.xmax \;\land\; x \notin S.xip \;\land\; \text{pg\_xact}(x) = \text{committed}
:::

Apply it by hand to R's snapshot, `863:865:863`:

:::matrix
| Tuple | xmin / xmax | Reasoning | R | New snapshot |
|---|---|---|---|---|
| A | 860 / 0 | Created long ago, never touched | yes | yes |
| B | 860 / 863 | Deleter 863 was in `xip_list` | yes | no |
| C | 860 / 862 | Deleter aborted | yes | yes |
| D | 860 / 861 | Deleter committed before | no | no |
| E | 863 / 0 | Creator was in `xip_list` | no | yes |
| F | 864 / 0 | Below `xmax`, not running, but aborted | no | no |
| G | 865 / 0 | At or above `xmax` | no | yes |
:::

Note B and E. W committed before R queried, and it made no difference. R judges W by the state at snapshot time.

:::details "Walk tuple B and tuple E by hand"
**Tuple B** has `xmin = 860` and `xmax = 863`. The creator is below the snapshot's `xmin`, so it had finished, and it committed. The deleter, 863, is below `xmax = 865` but sits in `xip_list`. For R it never committed, so B stays visible.

**Tuple E** has `xmin = 863`. The creator is in `xip_list`, so for R it has not happened yet. E stays invisible to R for as long as R keeps that snapshot, while a new snapshot sees it at once.
:::

The same logic fits in a few lines of Rust. This is a model, not PostgreSQL's code: it leaves out your own transaction's changes, subtransactions, multixacts and lock-only `xmax`.

```rust filename="visible.rs"
/// What pg_xact records about a finished transaction.
#[derive(PartialEq)]
enum Status {
    Committed,
    Aborted,
}

struct Snapshot {
    xmin: u32,
    xmax: u32,
    running: Vec<u32>,
}

struct Tuple {
    xmin: u32,
    xmax: u32, // 0 means nobody has deleted or replaced it
    label: &'static str,
}

/// Is `a` older than `b` on a 32-bit circle? (Ordinary XIDs only.)
fn precedes(a: u32, b: u32) -> bool {
    (a.wrapping_sub(b) as i32) < 0
}

fn status(xid: u32) -> Status {
    // The XIDs that rolled back in the psql session above.
    match xid {
        862 | 864 => Status::Aborted,
        _ => Status::Committed,
    }
}

/// Had `xid` committed as far as this snapshot is concerned?
fn committed_in(snap: &Snapshot, xid: u32) -> bool {
    if !precedes(xid, snap.xmax) {
        return false; // started too late
    }
    if !precedes(xid, snap.xmin) && snap.running.contains(&xid) {
        return false; // still running when the snapshot was taken
    }
    status(xid) == Status::Committed
}

fn visible(snap: &Snapshot, t: &Tuple) -> bool {
    committed_in(snap, t.xmin) && !(t.xmax != 0 && committed_in(snap, t.xmax))
}

fn main() {
    let tuples = [
        Tuple { xmin: 860, xmax: 0, label: "A" },
        Tuple { xmin: 860, xmax: 863, label: "B" },
        Tuple { xmin: 860, xmax: 862, label: "C" },
        Tuple { xmin: 860, xmax: 861, label: "D" },
        Tuple { xmin: 863, xmax: 0, label: "E" },
        Tuple { xmin: 864, xmax: 0, label: "F" },
        Tuple { xmin: 865, xmax: 0, label: "G" },
    ];
    let r = Snapshot { xmin: 863, xmax: 865, running: vec![863] };
    let later = Snapshot { xmin: 866, xmax: 866, running: vec![] };

    for (name, snap) in [("R", &r), ("later", &later)] {
        let seen: Vec<&str> = tuples
            .iter()
            .filter(|t| visible(snap, t))
            .map(|t| t.label)
            .collect();
        println!("{name} sees {seen:?}");
    }

    // Wraparound: the same comparison, far apart on the circle.
    println!("{}", precedes(4_294_967_000, 100));
    println!("{}", precedes(100, 2_147_483_750));
}
```

With rustc 1.100.1 it prints:

```text
R sees ["A", "B", "C"]
later sees ["A", "C", "E", "G"]
true
false
```

The first two lines match `psql`. The last two matter in the wraparound section.

:::aside 🦀 "Ferris"
`wrapping_sub` followed by a cast to `i32` is the whole circle comparison in one line. No branches and no special case for the wrap.
:::

### Writers still collide

Snapshots remove waiting between readers and writers, not between two writers of the same row.

```text
A=> BEGIN;
A=> UPDATE account SET balance = balance + 10 WHERE id = 1;
B=> BEGIN;
B=> UPDATE account SET balance = balance + 5 WHERE id = 1
B->   RETURNING balance;
-- (B is now waiting)
A=> COMMIT;
     165
```

B waited for A, then followed the chain to the new version, rechecked its `WHERE` clause and applied `+ 5` to 160. That is Read Committed. Run the same thing with B in Repeatable Read and B may not use a version its snapshot cannot see:

:::accordion 1 "What B does next" "same UPDATE, two isolation levels" blue open
:::decision Read Committed
B waited for A, then followed the chain to the new version, rechecked its WHERE clause and applied + 5 to 160.
:::
:::decision Repeatable Read
B may not use a version its snapshot cannot see, so it raises an error instead.
:::
:::

This is the error B gets:

```text
ERROR:  could not serialize access due to concurrent update
```

:::callout warn "Retry, and do the maths in SQL"
The application has to retry the whole transaction. Also note that `balance = balance + 5` is safe under Read Committed, but reading the balance into application code and writing back a computed number is not. The recheck protects the expression, not your variable.
:::

:::callout info "A SELECT can write to disk"
Looking up commit status in `pg_xact` for every tuple would be slow, so the first backend to learn an outcome caches it in the tuple header as a *hint bit*. That dirties the page, so the first read after a bulk load can generate write I/O. With data checksums or `wal_log_hints` on, it can generate WAL too.
:::

:::eyebrow part three
:::

:::section cheap updates
:::

## HOT: updates that skip the indexes

If every update creates a new tuple at a new address, every index on the table needs a new entry, even indexes on columns that did not change. **Heap-only tuple (HOT)** updates avoid that. PostgreSQL can use HOT when both of these hold:

:::signals
:::signal 1. No indexed column changes
That includes columns used in index expressions and partial-index predicates. Summarizing indexes such as BRIN are the exception.
:::
:::signal 2. Room on the same page
The new version has to fit on the same page as the old one.
:::
:::

Indexes keep pointing at the first version, and the heap itself chains forward. Update one row three times:

```text
A=> CREATE TABLE h (id int PRIMARY KEY, n int) WITH (autovacuum_enabled = off);
A=> INSERT INTO h VALUES (1, 0);
A=> UPDATE h SET n = n + 1 WHERE id = 1;   -- run three times
A=> SELECT lp, lp_flags, lp_off, t_xmin, t_xmax, t_ctid,
A->        (t_infomask2 & x'4000'::int) <> 0 AS hot_updated,
A->        (t_infomask2 & x'8000'::int) <> 0 AS heap_only
A-> FROM heap_page_items(get_raw_page('h', 0));
 lp | lp_flags | lp_off | t_xmin | t_xmax | t_ctid | hot_updated | heap_only 
----+----------+--------+--------+--------+--------+-------------+-----------
  1 |        1 |   8160 |    871 |    872 | (0,2)  | t           | f
  2 |        1 |   8128 |    872 |    873 | (0,3)  | t           | t
  3 |        1 |   8096 |    873 |    874 | (0,4)  | t           | t
  4 |        1 |   8064 |    874 |      0 | (0,4)  | f           | t

A=> SELECT itemoffset, ctid, data FROM bt_page_items('h_pkey', 1);
 itemoffset | ctid  |          data           
------------+-------+-------------------------
          1 | (0,1) | 01 00 00 00 00 00 00 00
```

Four versions, one index entry, pointing at slot 1. Each `t_ctid` points to the next version. After cleanup:

:::diagram "One index entry, four versions: the HOT chain before and after cleanup"
<svg viewBox="0 0 640 194" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="A HOT chain before and after vacuum, with one unchanged index entry">
<defs><marker id="mv-hot" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="var(--acc)" stroke-width="1.6"/></marker><marker id="mv-hot2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="var(--fnc)" stroke-width="1.6"/></marker></defs>
<text x="16" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">before VACUUM: the heap chains forward</text>
<rect x="16" y="32" width="104" height="40" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="68" y="49" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">h_pkey</text>
<text x="68" y="64" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">(0,1)</text>
<line x1="120" y1="52" x2="156" y2="52" stroke="var(--fnc)" stroke-width="1.5" marker-end="url(#mv-hot2)"/>
<rect x="160" y="32" width="100" height="40" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="210" y="49" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">slot 1</text>
<text x="210" y="64" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">xmin 871</text>
<line x1="260" y1="52" x2="276" y2="52" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#mv-hot)"/>
<rect x="278" y="32" width="100" height="40" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="328" y="49" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">slot 2</text>
<text x="328" y="64" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">xmin 872</text>
<line x1="378" y1="52" x2="394" y2="52" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#mv-hot)"/>
<rect x="396" y="32" width="100" height="40" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="446" y="49" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">slot 3</text>
<text x="446" y="64" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">xmin 873</text>
<line x1="496" y1="52" x2="512" y2="52" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#mv-hot)"/>
<rect x="514" y="32" width="100" height="40" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="564" y="49" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">slot 4</text>
<text x="564" y="64" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">xmin 874</text>
<text x="16" y="104" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">after VACUUM: slot 1 redirects to slot 4</text>
<rect x="16" y="114" width="104" height="40" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="68" y="131" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">h_pkey</text>
<text x="68" y="146" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">(0,1)</text>
<line x1="120" y1="134" x2="156" y2="134" stroke="var(--fnc)" stroke-width="1.5" marker-end="url(#mv-hot2)"/>
<rect x="160" y="114" width="100" height="40" rx="6" fill="none" stroke="var(--fnc)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="210" y="131" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">slot 1</text>
<text x="210" y="146" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">redirect</text>
<rect x="278" y="114" width="100" height="40" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="328" y="131" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">slot 2</text>
<text x="328" y="146" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">free</text>
<rect x="396" y="114" width="100" height="40" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="446" y="131" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">slot 3</text>
<text x="446" y="146" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">free</text>
<rect x="514" y="114" width="100" height="40" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="564" y="131" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">slot 4</text>
<text x="564" y="146" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">live, moved</text>
<path d="M210 154 C 260 186, 510 186, 564 157" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#mv-hot)"/>
</svg>
:::

```text
A=> VACUUM h;
A=> -- same page query
 lp | lp_flags | lp_off | t_xmin | t_xmax | t_ctid | hot_updated | heap_only 
----+----------+--------+--------+--------+--------+-------------+-----------
  1 |        2 |      4 |        |        |        |             | 
  2 |        0 |      0 |        |        |        |             | 
  3 |        0 |      0 |        |        |        |             | 
  4 |        1 |   8160 |    874 |      0 | (0,4)  | f           | t
```

Slot 1 is now a *redirect* (`lp_flags = 2`) to slot 4, so the index entry still works without being touched. Slots 2 and 3 are free, and the live tuple's data moved up to offset 8160.

I used `VACUUM` to force it, but HOT chains do not need it. Any backend that reads a page that is running short of space can prune it on the spot, including during a `SELECT`.

:::callout info "Pruning can happen on a read"
A page that is running short of space can be tidied by whichever backend reads it next. Cleanup inside one page does not wait for a vacuum.
:::

### What an extra index costs

Two identical 100,000-row tables, both with `fillfactor = 80` (leave 20% of each page free when inserting). One also has an index on the column being updated. Then 20 rounds, each updating a different tenth of the rows:

```sql filename="hot.sql"
CREATE TABLE hot_on  (id int PRIMARY KEY, seen int, pad text) WITH (fillfactor = 80, autovacuum_enabled = off);
CREATE TABLE hot_off (id int PRIMARY KEY, seen int, pad text) WITH (fillfactor = 80, autovacuum_enabled = off);
CREATE INDEX hot_off_seen ON hot_off (seen);
INSERT INTO hot_on  SELECT g, 0, repeat('x', 80) FROM generate_series(1, 100000) g;
INSERT INTO hot_off SELECT g, 0, repeat('x', 80) FROM generate_series(1, 100000) g;
-- 20 rounds, for each table:
UPDATE hot_on  SET seen = seen + 1 WHERE id % 10 = 0;  -- then 1, 2, ... 9, 0, ...
UPDATE hot_off SET seen = seen + 1 WHERE id % 10 = 0;
```

A third table, `hot_full`, repeats the `hot_on` workload at the default `fillfactor = 100`. Counts come from `pg_stat_user_tables`, sizes from `pg_relation_size`:

:::matrix
| Table | HOT updates (of 200,000) | Heap before → after | Primary key before → after |
|---|---|---|---|
| `hot_on`, fillfactor 80 | 200,000 | 15 MB → 15 MB | 2208 kB → 2208 kB |
| `hot_full`, fillfactor 100 | 173,881 | 12 MB → 15 MB | 2208 kB → 3304 kB |
| `hot_off`, fillfactor 80, indexed | 0 | 15 MB → 15 MB | 2208 kB → 4408 kB |
:::

:::now-progress
# share of 200,000 updates that were HOT
hot_on, fillfactor 80 | 100 | acc
hot_full, fillfactor 100 | 87 | blue
hot_off, updated column indexed | 0 | warn
:::

The index on `seen` also grew, from 648 kB to 2560 kB. One index on one updated column turned HOT off completely and made the *primary key* double.

:::callout success "Room reserved early keeps the index small"
In `hot_full`, the first round of 10,000 updates had zero HOT updates because every page was packed. Later rounds found room that earlier ones had made. It ended at the same heap size as the fillfactor 80 table: the space gets made either way, and reserving it up front kept the index small. The cost of a low fillfactor is that sequential scans read more pages from day one, so it only pays on tables that are updated a lot.
:::

:::eyebrow part four
:::

:::section cleaning up
:::

## Dead tuples and vacuum

A version is **dead** when no current or future snapshot can see it. Two mechanisms clean up:

:::cards
:::card teal "Pruning" "owns: one heap page"
- removes dead data
- collapses HOT chains
It cannot free the item slot of a non-HOT dead tuple, because indexes still point at it.
:::
:::card purple "VACUUM" "owns: the whole table"
- index cleanup
- free space map
- visibility map
- freezing
It prunes, collects the addresses of dead items, removes matching index entries, then marks those slots reusable.
:::
:::

:::mermaid
flowchart LR
  A["Scan the heap<br/>prune and freeze"] --> B["Collect dead<br/>item addresses"]
  B --> C["Remove matching<br/>index entries"]
  C --> D["Mark slots<br/>reusable"]
  D --> E["Update free space map<br/>and visibility map"]
:::

The visibility map records pages where every tuple is visible to everyone. Vacuum can skip them, and index-only scans can avoid visiting the heap for them.

:::callout warn "VACUUM is not VACUUM FULL"
Plain `VACUUM` runs alongside reads and writes. It makes space reusable *inside* the table. It gives space back to the operating system only when pages at the very end are empty, since that just truncates the file. `VACUUM FULL` rewrites the table compactly, but holds an exclusive lock that blocks everything, including reads, and needs disk space for the copy.
:::

:::section the thing that stops it
:::

## The xmin horizon

Vacuum cannot ask "is this tuple dead to *me*?". It has to ask "is it dead to *everyone*?". So it computes a cutoff: the oldest transaction ID that any current snapshot, running transaction or replication consumer might still care about. This is usually called the **xmin horizon**. A tuple deleted by a transaction newer than the horizon must be kept.

:::math
\text{horizon} = \min\big(\text{backend\_xid},\; \text{backend\_xmin},\; \text{slot xmin},\; \text{prepared xid},\; \text{standby feedback}\big)
:::

:::quote
Vacuum does not ask whether a row is dead to you. It asks whether it is dead to everyone.
:::

There is one horizon for the database, not one per row. A session that only cares about one small table still holds back cleanup on all of them.

Here is the failure from the introduction. R takes a Repeatable Read snapshot, then A updates every row five times.

:::diagram-sequence
:::step "The starting point: a 12 MB table that a sequential scan reads in 1539 buffers."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Horizon and vacuum, step 1">
<rect x="14" y="12" width="232" height="52" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="130" y="34" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">session R</text>
<text x="130" y="53" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">not started</text>
<text x="626" y="36" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="20" font-weight="700">heap 12 MB</text>
<text x="626" y="56" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11">seq scan: 1539 buffers</text>
<rect x="14" y="88" width="47" height="70" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="37.5" y="127" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">live</text>
<rect x="65" y="88" width="47" height="70" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="88.5" y="127" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">live</text>
<rect x="116" y="88" width="47" height="70" rx="5" fill="none" stroke="var(--line)" stroke-width="0.8" stroke-dasharray="5 4"/>
<rect x="167" y="88" width="47" height="70" rx="5" fill="none" stroke="var(--line)" stroke-width="0.8" stroke-dasharray="5 4"/>
<rect x="218" y="88" width="47" height="70" rx="5" fill="none" stroke="var(--line)" stroke-width="0.8" stroke-dasharray="5 4"/>
<rect x="269" y="88" width="47" height="70" rx="5" fill="none" stroke="var(--line)" stroke-width="0.8" stroke-dasharray="5 4"/>
<rect x="320" y="88" width="47" height="70" rx="5" fill="none" stroke="var(--line)" stroke-width="0.8" stroke-dasharray="5 4"/>
<rect x="371" y="88" width="47" height="70" rx="5" fill="none" stroke="var(--line)" stroke-width="0.8" stroke-dasharray="5 4"/>
<rect x="422" y="88" width="47" height="70" rx="5" fill="none" stroke="var(--line)" stroke-width="0.8" stroke-dasharray="5 4"/>
<rect x="473" y="88" width="47" height="70" rx="5" fill="none" stroke="var(--line)" stroke-width="0.8" stroke-dasharray="5 4"/>
<rect x="524" y="88" width="47" height="70" rx="5" fill="none" stroke="var(--line)" stroke-width="0.8" stroke-dasharray="5 4"/>
<rect x="575" y="88" width="47" height="70" rx="5" fill="none" stroke="var(--line)" stroke-width="0.8" stroke-dasharray="5 4"/>
<text x="14" y="178" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">schematic: each box stands for about 6 MB of heap</text>
<rect x="14" y="192" width="612" height="58" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="320" y="216" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">100,000 live rows, freshly vacuumed</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 314" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Horizon and vacuum, step 1">
<rect x="8" y="8" width="176" height="52" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="96" y="31" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">session R</text>
<text x="96" y="49" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">not started</text>
<text x="364" y="28" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="20" font-weight="700">heap 12 MB</text>
<text x="364" y="49" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13">seq scan: 1539 buffers</text>
<rect x="8" y="76" width="54" height="56" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="35" y="109" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">live</text>
<rect x="68.4" y="76" width="54" height="56" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="95.4" y="109" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">live</text>
<rect x="128.8" y="76" width="54" height="56" rx="5" fill="none" stroke="var(--line)" stroke-width="0.8" stroke-dasharray="5 4" />
<rect x="189.2" y="76" width="54" height="56" rx="5" fill="none" stroke="var(--line)" stroke-width="0.8" stroke-dasharray="5 4" />
<rect x="249.6" y="76" width="54" height="56" rx="5" fill="none" stroke="var(--line)" stroke-width="0.8" stroke-dasharray="5 4" />
<rect x="310" y="76" width="54" height="56" rx="5" fill="none" stroke="var(--line)" stroke-width="0.8" stroke-dasharray="5 4" />
<rect x="8" y="138" width="54" height="56" rx="5" fill="none" stroke="var(--line)" stroke-width="0.8" stroke-dasharray="5 4" />
<rect x="68.4" y="138" width="54" height="56" rx="5" fill="none" stroke="var(--line)" stroke-width="0.8" stroke-dasharray="5 4" />
<rect x="128.8" y="138" width="54" height="56" rx="5" fill="none" stroke="var(--line)" stroke-width="0.8" stroke-dasharray="5 4" />
<rect x="189.2" y="138" width="54" height="56" rx="5" fill="none" stroke="var(--line)" stroke-width="0.8" stroke-dasharray="5 4" />
<rect x="249.6" y="138" width="54" height="56" rx="5" fill="none" stroke="var(--line)" stroke-width="0.8" stroke-dasharray="5 4" />
<rect x="310" y="138" width="54" height="56" rx="5" fill="none" stroke="var(--line)" stroke-width="0.8" stroke-dasharray="5 4" />
<text x="8" y="216" fill="var(--dim)" font-family="var(--mono)" font-size="13">schematic: each box stands</text>
<text x="8" y="233.6" fill="var(--dim)" font-family="var(--mono)" font-size="13">for about 6 MB of heap</text>
<rect x="8" y="246" width="356" height="58" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="186" y="271" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">100,000 live rows, freshly vacuumed</text>
</svg>
:::
:::step "R opens a Repeatable Read transaction and runs one SELECT. Its snapshot stays open."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Horizon and vacuum, step 2">
<rect x="14" y="12" width="232" height="52" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="130" y="34" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">session R</text>
<text x="130" y="53" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">snapshot taken</text>
<text x="626" y="36" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="20" font-weight="700">heap 12 MB</text>
<text x="626" y="56" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11">seq scan: 1539 buffers</text>
<rect x="14" y="88" width="47" height="70" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="37.5" y="127" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">live</text>
<rect x="65" y="88" width="47" height="70" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="88.5" y="127" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">live</text>
<rect x="116" y="88" width="47" height="70" rx="5" fill="none" stroke="var(--line)" stroke-width="0.8" stroke-dasharray="5 4"/>
<rect x="167" y="88" width="47" height="70" rx="5" fill="none" stroke="var(--line)" stroke-width="0.8" stroke-dasharray="5 4"/>
<rect x="218" y="88" width="47" height="70" rx="5" fill="none" stroke="var(--line)" stroke-width="0.8" stroke-dasharray="5 4"/>
<rect x="269" y="88" width="47" height="70" rx="5" fill="none" stroke="var(--line)" stroke-width="0.8" stroke-dasharray="5 4"/>
<rect x="320" y="88" width="47" height="70" rx="5" fill="none" stroke="var(--line)" stroke-width="0.8" stroke-dasharray="5 4"/>
<rect x="371" y="88" width="47" height="70" rx="5" fill="none" stroke="var(--line)" stroke-width="0.8" stroke-dasharray="5 4"/>
<rect x="422" y="88" width="47" height="70" rx="5" fill="none" stroke="var(--line)" stroke-width="0.8" stroke-dasharray="5 4"/>
<rect x="473" y="88" width="47" height="70" rx="5" fill="none" stroke="var(--line)" stroke-width="0.8" stroke-dasharray="5 4"/>
<rect x="524" y="88" width="47" height="70" rx="5" fill="none" stroke="var(--line)" stroke-width="0.8" stroke-dasharray="5 4"/>
<rect x="575" y="88" width="47" height="70" rx="5" fill="none" stroke="var(--line)" stroke-width="0.8" stroke-dasharray="5 4"/>
<text x="14" y="178" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">schematic: each box stands for about 6 MB of heap</text>
<rect x="14" y="192" width="612" height="58" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="320" y="216" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">R runs one SELECT and never commits</text>
<text x="320" y="237" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">the horizon is now pinned</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 314" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Horizon and vacuum, step 2">
<rect x="8" y="8" width="176" height="52" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="96" y="31" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">session R</text>
<text x="96" y="49" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">snapshot taken</text>
<text x="364" y="28" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="20" font-weight="700">heap 12 MB</text>
<text x="364" y="49" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13">seq scan: 1539 buffers</text>
<rect x="8" y="76" width="54" height="56" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="35" y="109" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">live</text>
<rect x="68.4" y="76" width="54" height="56" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="95.4" y="109" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">live</text>
<rect x="128.8" y="76" width="54" height="56" rx="5" fill="none" stroke="var(--line)" stroke-width="0.8" stroke-dasharray="5 4" />
<rect x="189.2" y="76" width="54" height="56" rx="5" fill="none" stroke="var(--line)" stroke-width="0.8" stroke-dasharray="5 4" />
<rect x="249.6" y="76" width="54" height="56" rx="5" fill="none" stroke="var(--line)" stroke-width="0.8" stroke-dasharray="5 4" />
<rect x="310" y="76" width="54" height="56" rx="5" fill="none" stroke="var(--line)" stroke-width="0.8" stroke-dasharray="5 4" />
<rect x="8" y="138" width="54" height="56" rx="5" fill="none" stroke="var(--line)" stroke-width="0.8" stroke-dasharray="5 4" />
<rect x="68.4" y="138" width="54" height="56" rx="5" fill="none" stroke="var(--line)" stroke-width="0.8" stroke-dasharray="5 4" />
<rect x="128.8" y="138" width="54" height="56" rx="5" fill="none" stroke="var(--line)" stroke-width="0.8" stroke-dasharray="5 4" />
<rect x="189.2" y="138" width="54" height="56" rx="5" fill="none" stroke="var(--line)" stroke-width="0.8" stroke-dasharray="5 4" />
<rect x="249.6" y="138" width="54" height="56" rx="5" fill="none" stroke="var(--line)" stroke-width="0.8" stroke-dasharray="5 4" />
<rect x="310" y="138" width="54" height="56" rx="5" fill="none" stroke="var(--line)" stroke-width="0.8" stroke-dasharray="5 4" />
<text x="8" y="216" fill="var(--dim)" font-family="var(--mono)" font-size="13">schematic: each box stands</text>
<text x="8" y="233.6" fill="var(--dim)" font-family="var(--mono)" font-size="13">for about 6 MB of heap</text>
<rect x="8" y="246" width="356" height="58" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="186" y="271" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">R runs one SELECT and never commits</text>
<text x="186" y="291" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">the horizon is now pinned</text>
</svg>
:::
:::step "Five full-table updates. Every one leaves 100,000 old versions behind."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Horizon and vacuum, step 3">
<rect x="14" y="12" width="232" height="52" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="130" y="34" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">session R</text>
<text x="130" y="53" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">idle in transaction</text>
<text x="626" y="36" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="20" font-weight="700">heap 72 MB</text>
<text x="626" y="56" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11">seq scan: 9231 buffers</text>
<rect x="14" y="88" width="47" height="70" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="37.5" y="127" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">dead</text>
<rect x="65" y="88" width="47" height="70" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="88.5" y="127" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">dead</text>
<rect x="116" y="88" width="47" height="70" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="139.5" y="127" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">dead</text>
<rect x="167" y="88" width="47" height="70" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="190.5" y="127" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">dead</text>
<rect x="218" y="88" width="47" height="70" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="241.5" y="127" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">dead</text>
<rect x="269" y="88" width="47" height="70" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="292.5" y="127" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">dead</text>
<rect x="320" y="88" width="47" height="70" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="343.5" y="127" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">dead</text>
<rect x="371" y="88" width="47" height="70" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="394.5" y="127" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">dead</text>
<rect x="422" y="88" width="47" height="70" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="445.5" y="127" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">dead</text>
<rect x="473" y="88" width="47" height="70" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="496.5" y="127" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">dead</text>
<rect x="524" y="88" width="47" height="70" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="547.5" y="127" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">live</text>
<rect x="575" y="88" width="47" height="70" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="598.5" y="127" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">live</text>
<text x="14" y="178" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">schematic: each box stands for about 6 MB of heap</text>
<rect x="14" y="192" width="612" height="58" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="320" y="216" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">A updates every row five times</text>
<text x="320" y="237" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">old versions pile up behind the new ones</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 314" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Horizon and vacuum, step 3">
<rect x="8" y="8" width="176" height="52" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="96" y="31" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">session R</text>
<text x="96" y="49" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">idle in transaction</text>
<text x="364" y="28" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="20" font-weight="700">heap 72 MB</text>
<text x="364" y="49" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13">seq scan: 9231 buffers</text>
<rect x="8" y="76" width="54" height="56" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="35" y="109" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">dead</text>
<rect x="68.4" y="76" width="54" height="56" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="95.4" y="109" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">dead</text>
<rect x="128.8" y="76" width="54" height="56" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="155.8" y="109" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">dead</text>
<rect x="189.2" y="76" width="54" height="56" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="216.2" y="109" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">dead</text>
<rect x="249.6" y="76" width="54" height="56" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="276.6" y="109" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">dead</text>
<rect x="310" y="76" width="54" height="56" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="337" y="109" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">dead</text>
<rect x="8" y="138" width="54" height="56" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="35" y="171" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">dead</text>
<rect x="68.4" y="138" width="54" height="56" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="95.4" y="171" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">dead</text>
<rect x="128.8" y="138" width="54" height="56" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="155.8" y="171" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">dead</text>
<rect x="189.2" y="138" width="54" height="56" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="216.2" y="171" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">dead</text>
<rect x="249.6" y="138" width="54" height="56" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="276.6" y="171" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">live</text>
<rect x="310" y="138" width="54" height="56" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="337" y="171" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">live</text>
<text x="8" y="216" fill="var(--dim)" font-family="var(--mono)" font-size="13">schematic: each box stands</text>
<text x="8" y="233.6" fill="var(--dim)" font-family="var(--mono)" font-size="13">for about 6 MB of heap</text>
<rect x="8" y="246" width="356" height="58" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="186" y="271" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">A updates every row five times</text>
<text x="186" y="291" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">old versions pile up behind the new ones</text>
</svg>
:::
:::step "VACUUM runs and reports success, but R might still need every old version."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Horizon and vacuum, step 4">
<rect x="14" y="12" width="232" height="52" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="130" y="34" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">session R</text>
<text x="130" y="53" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">idle in transaction</text>
<text x="626" y="36" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="20" font-weight="700">heap 72 MB</text>
<text x="626" y="56" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11">seq scan: 9231 buffers</text>
<rect x="14" y="88" width="47" height="70" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="37.5" y="127" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">dead</text>
<rect x="65" y="88" width="47" height="70" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="88.5" y="127" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">dead</text>
<rect x="116" y="88" width="47" height="70" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="139.5" y="127" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">dead</text>
<rect x="167" y="88" width="47" height="70" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="190.5" y="127" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">dead</text>
<rect x="218" y="88" width="47" height="70" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="241.5" y="127" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">dead</text>
<rect x="269" y="88" width="47" height="70" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="292.5" y="127" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">dead</text>
<rect x="320" y="88" width="47" height="70" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="343.5" y="127" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">dead</text>
<rect x="371" y="88" width="47" height="70" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="394.5" y="127" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">dead</text>
<rect x="422" y="88" width="47" height="70" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="445.5" y="127" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">dead</text>
<rect x="473" y="88" width="47" height="70" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="496.5" y="127" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">dead</text>
<rect x="524" y="88" width="47" height="70" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="547.5" y="127" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">live</text>
<rect x="575" y="88" width="47" height="70" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="598.5" y="127" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">live</text>
<text x="14" y="178" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">schematic: each box stands for about 6 MB of heap</text>
<rect x="14" y="192" width="612" height="58" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="320" y="216" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">VACUUM: 0 removed, cutoff 945</text>
<text x="320" y="237" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">500000 are dead but not yet removable</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 314" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Horizon and vacuum, step 4">
<rect x="8" y="8" width="176" height="52" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="96" y="31" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">session R</text>
<text x="96" y="49" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">idle in transaction</text>
<text x="364" y="28" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="20" font-weight="700">heap 72 MB</text>
<text x="364" y="49" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13">seq scan: 9231 buffers</text>
<rect x="8" y="76" width="54" height="56" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="35" y="109" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">dead</text>
<rect x="68.4" y="76" width="54" height="56" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="95.4" y="109" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">dead</text>
<rect x="128.8" y="76" width="54" height="56" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="155.8" y="109" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">dead</text>
<rect x="189.2" y="76" width="54" height="56" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="216.2" y="109" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">dead</text>
<rect x="249.6" y="76" width="54" height="56" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="276.6" y="109" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">dead</text>
<rect x="310" y="76" width="54" height="56" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="337" y="109" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">dead</text>
<rect x="8" y="138" width="54" height="56" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="35" y="171" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">dead</text>
<rect x="68.4" y="138" width="54" height="56" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="95.4" y="171" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">dead</text>
<rect x="128.8" y="138" width="54" height="56" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="155.8" y="171" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">dead</text>
<rect x="189.2" y="138" width="54" height="56" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="216.2" y="171" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">dead</text>
<rect x="249.6" y="138" width="54" height="56" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="276.6" y="171" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">live</text>
<rect x="310" y="138" width="54" height="56" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="337" y="171" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">live</text>
<text x="8" y="216" fill="var(--dim)" font-family="var(--mono)" font-size="13">schematic: each box stands</text>
<text x="8" y="233.6" fill="var(--dim)" font-family="var(--mono)" font-size="13">for about 6 MB of heap</text>
<rect x="8" y="246" width="356" height="58" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="186" y="271" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">VACUUM: 0 removed, cutoff 945</text>
<text x="186" y="291" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">500000 are dead but not yet removable</text>
</svg>
:::
:::step "R commits. Nothing on disk changes yet, but the cutoff is free to move."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Horizon and vacuum, step 5">
<rect x="14" y="12" width="232" height="52" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="130" y="34" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">session R</text>
<text x="130" y="53" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">committed</text>
<text x="626" y="36" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="20" font-weight="700">heap 72 MB</text>
<text x="626" y="56" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11">seq scan: 9231 buffers</text>
<rect x="14" y="88" width="47" height="70" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="37.5" y="127" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">dead</text>
<rect x="65" y="88" width="47" height="70" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="88.5" y="127" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">dead</text>
<rect x="116" y="88" width="47" height="70" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="139.5" y="127" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">dead</text>
<rect x="167" y="88" width="47" height="70" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="190.5" y="127" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">dead</text>
<rect x="218" y="88" width="47" height="70" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="241.5" y="127" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">dead</text>
<rect x="269" y="88" width="47" height="70" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="292.5" y="127" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">dead</text>
<rect x="320" y="88" width="47" height="70" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="343.5" y="127" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">dead</text>
<rect x="371" y="88" width="47" height="70" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="394.5" y="127" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">dead</text>
<rect x="422" y="88" width="47" height="70" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="445.5" y="127" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">dead</text>
<rect x="473" y="88" width="47" height="70" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="496.5" y="127" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">dead</text>
<rect x="524" y="88" width="47" height="70" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="547.5" y="127" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">live</text>
<rect x="575" y="88" width="47" height="70" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="598.5" y="127" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">live</text>
<text x="14" y="178" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">schematic: each box stands for about 6 MB of heap</text>
<rect x="14" y="192" width="612" height="58" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="320" y="216" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">R commits, the horizon moves forward</text>
<text x="320" y="237" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">the dead versions are now removable</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 314" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Horizon and vacuum, step 5">
<rect x="8" y="8" width="176" height="52" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="96" y="31" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">session R</text>
<text x="96" y="49" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">committed</text>
<text x="364" y="28" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="20" font-weight="700">heap 72 MB</text>
<text x="364" y="49" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13">seq scan: 9231 buffers</text>
<rect x="8" y="76" width="54" height="56" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="35" y="109" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">dead</text>
<rect x="68.4" y="76" width="54" height="56" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="95.4" y="109" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">dead</text>
<rect x="128.8" y="76" width="54" height="56" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="155.8" y="109" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">dead</text>
<rect x="189.2" y="76" width="54" height="56" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="216.2" y="109" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">dead</text>
<rect x="249.6" y="76" width="54" height="56" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="276.6" y="109" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">dead</text>
<rect x="310" y="76" width="54" height="56" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="337" y="109" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">dead</text>
<rect x="8" y="138" width="54" height="56" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="35" y="171" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">dead</text>
<rect x="68.4" y="138" width="54" height="56" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="95.4" y="171" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">dead</text>
<rect x="128.8" y="138" width="54" height="56" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="155.8" y="171" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">dead</text>
<rect x="189.2" y="138" width="54" height="56" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="216.2" y="171" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">dead</text>
<rect x="249.6" y="138" width="54" height="56" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="276.6" y="171" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">live</text>
<rect x="310" y="138" width="54" height="56" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="337" y="171" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">live</text>
<text x="8" y="216" fill="var(--dim)" font-family="var(--mono)" font-size="13">schematic: each box stands</text>
<text x="8" y="233.6" fill="var(--dim)" font-family="var(--mono)" font-size="13">for about 6 MB of heap</text>
<rect x="8" y="246" width="356" height="58" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="186" y="271" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">R commits, the horizon moves forward</text>
<text x="186" y="291" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">the dead versions are now removable</text>
</svg>
:::
:::step "VACUUM now removes all 500,000. The table is still 72 MB and the scan still reads 9231 buffers."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Horizon and vacuum, step 6">
<rect x="14" y="12" width="232" height="52" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="130" y="34" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">session R</text>
<text x="130" y="53" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">committed</text>
<text x="626" y="36" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="20" font-weight="700">heap 72 MB</text>
<text x="626" y="56" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11">seq scan: 9231 buffers</text>
<rect x="14" y="88" width="47" height="70" rx="5" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="37.5" y="127" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">free</text>
<rect x="65" y="88" width="47" height="70" rx="5" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="88.5" y="127" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">free</text>
<rect x="116" y="88" width="47" height="70" rx="5" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="139.5" y="127" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">free</text>
<rect x="167" y="88" width="47" height="70" rx="5" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="190.5" y="127" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">free</text>
<rect x="218" y="88" width="47" height="70" rx="5" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="241.5" y="127" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">free</text>
<rect x="269" y="88" width="47" height="70" rx="5" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="292.5" y="127" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">free</text>
<rect x="320" y="88" width="47" height="70" rx="5" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="343.5" y="127" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">free</text>
<rect x="371" y="88" width="47" height="70" rx="5" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="394.5" y="127" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">free</text>
<rect x="422" y="88" width="47" height="70" rx="5" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="445.5" y="127" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">free</text>
<rect x="473" y="88" width="47" height="70" rx="5" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="496.5" y="127" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">free</text>
<rect x="524" y="88" width="47" height="70" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="547.5" y="127" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">live</text>
<rect x="575" y="88" width="47" height="70" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="598.5" y="127" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">live</text>
<text x="14" y="178" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">schematic: each box stands for about 6 MB of heap</text>
<rect x="14" y="192" width="612" height="58" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="320" y="216" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">VACUUM: 500000 removed, cutoff 950</text>
<text x="320" y="237" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">space is reusable, the file does not shrink</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 314" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Horizon and vacuum, step 6">
<rect x="8" y="8" width="176" height="52" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="96" y="31" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">session R</text>
<text x="96" y="49" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">committed</text>
<text x="364" y="28" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="20" font-weight="700">heap 72 MB</text>
<text x="364" y="49" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13">seq scan: 9231 buffers</text>
<rect x="8" y="76" width="54" height="56" rx="5" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="35" y="109" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">free</text>
<rect x="68.4" y="76" width="54" height="56" rx="5" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="95.4" y="109" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">free</text>
<rect x="128.8" y="76" width="54" height="56" rx="5" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="155.8" y="109" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">free</text>
<rect x="189.2" y="76" width="54" height="56" rx="5" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="216.2" y="109" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">free</text>
<rect x="249.6" y="76" width="54" height="56" rx="5" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="276.6" y="109" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">free</text>
<rect x="310" y="76" width="54" height="56" rx="5" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="337" y="109" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">free</text>
<rect x="8" y="138" width="54" height="56" rx="5" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="35" y="171" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">free</text>
<rect x="68.4" y="138" width="54" height="56" rx="5" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="95.4" y="171" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">free</text>
<rect x="128.8" y="138" width="54" height="56" rx="5" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="155.8" y="171" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">free</text>
<rect x="189.2" y="138" width="54" height="56" rx="5" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="216.2" y="171" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">free</text>
<rect x="249.6" y="138" width="54" height="56" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="276.6" y="171" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">live</text>
<rect x="310" y="138" width="54" height="56" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="337" y="171" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">live</text>
<text x="8" y="216" fill="var(--dim)" font-family="var(--mono)" font-size="13">schematic: each box stands</text>
<text x="8" y="233.6" fill="var(--dim)" font-family="var(--mono)" font-size="13">for about 6 MB of heap</text>
<rect x="8" y="246" width="356" height="58" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="186" y="271" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">VACUUM: 500000 removed, cutoff 950</text>
<text x="186" y="291" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">space is reusable, the file does not shrink</text>
</svg>
:::
:::step "Another full update fills the free space instead of growing the file. Bloat stops, it does not reverse."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Horizon and vacuum, step 7">
<rect x="14" y="12" width="232" height="52" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="130" y="34" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">session R</text>
<text x="130" y="53" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">committed</text>
<text x="626" y="36" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="20" font-weight="700">heap 72 MB</text>
<text x="626" y="56" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11">size unchanged</text>
<rect x="14" y="88" width="47" height="70" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="37.5" y="127" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">live</text>
<rect x="65" y="88" width="47" height="70" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="88.5" y="127" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">live</text>
<rect x="116" y="88" width="47" height="70" rx="5" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="139.5" y="127" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">free</text>
<rect x="167" y="88" width="47" height="70" rx="5" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="190.5" y="127" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">free</text>
<rect x="218" y="88" width="47" height="70" rx="5" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="241.5" y="127" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">free</text>
<rect x="269" y="88" width="47" height="70" rx="5" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="292.5" y="127" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">free</text>
<rect x="320" y="88" width="47" height="70" rx="5" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="343.5" y="127" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">free</text>
<rect x="371" y="88" width="47" height="70" rx="5" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="394.5" y="127" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">free</text>
<rect x="422" y="88" width="47" height="70" rx="5" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="445.5" y="127" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">free</text>
<rect x="473" y="88" width="47" height="70" rx="5" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="496.5" y="127" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">free</text>
<rect x="524" y="88" width="47" height="70" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="547.5" y="127" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">dead</text>
<rect x="575" y="88" width="47" height="70" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="598.5" y="127" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">dead</text>
<text x="14" y="178" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">schematic: each box stands for about 6 MB of heap</text>
<rect x="14" y="192" width="612" height="58" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="320" y="216" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">one more full-table update</text>
<text x="320" y="237" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">new versions reuse the holes: still 72 MB</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 314" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Horizon and vacuum, step 7">
<rect x="8" y="8" width="176" height="52" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="96" y="31" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">session R</text>
<text x="96" y="49" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">committed</text>
<text x="364" y="28" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="20" font-weight="700">heap 72 MB</text>
<text x="364" y="49" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13">size unchanged</text>
<rect x="8" y="76" width="54" height="56" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="35" y="109" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">live</text>
<rect x="68.4" y="76" width="54" height="56" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="95.4" y="109" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">live</text>
<rect x="128.8" y="76" width="54" height="56" rx="5" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="155.8" y="109" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">free</text>
<rect x="189.2" y="76" width="54" height="56" rx="5" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="216.2" y="109" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">free</text>
<rect x="249.6" y="76" width="54" height="56" rx="5" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="276.6" y="109" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">free</text>
<rect x="310" y="76" width="54" height="56" rx="5" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="337" y="109" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">free</text>
<rect x="8" y="138" width="54" height="56" rx="5" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="35" y="171" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">free</text>
<rect x="68.4" y="138" width="54" height="56" rx="5" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="95.4" y="171" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">free</text>
<rect x="128.8" y="138" width="54" height="56" rx="5" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="155.8" y="171" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">free</text>
<rect x="189.2" y="138" width="54" height="56" rx="5" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="216.2" y="171" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">free</text>
<rect x="249.6" y="138" width="54" height="56" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="276.6" y="171" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">dead</text>
<rect x="310" y="138" width="54" height="56" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="337" y="171" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">dead</text>
<text x="8" y="216" fill="var(--dim)" font-family="var(--mono)" font-size="13">schematic: each box stands</text>
<text x="8" y="233.6" fill="var(--dim)" font-family="var(--mono)" font-size="13">for about 6 MB of heap</text>
<rect x="8" y="246" width="356" height="58" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="186" y="271" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">one more full-table update</text>
<text x="186" y="291" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">new versions reuse the holes: still 72 MB</text>
</svg>
:::
:::

```text
A=> CREATE TABLE orders (id int PRIMARY KEY, status int, pad text)
A->   WITH (autovacuum_enabled = off);
A=> INSERT INTO orders
A->   SELECT g, 0, repeat('x', 80) FROM generate_series(1, 100000) g;
A=> VACUUM (ANALYZE) orders;
A=> SET max_parallel_workers_per_gather = 0;
A=> EXPLAIN (ANALYZE, BUFFERS, COSTS OFF, TIMING OFF, SUMMARY OFF)
A-> SELECT sum(status) FROM orders;
   ->  Seq Scan on orders (actual rows=100000 loops=1)
         Buffers: shared hit=1539

R=> BEGIN ISOLATION LEVEL REPEATABLE READ;
R=> SELECT sum(status) FROM orders;
   0
A=> UPDATE orders SET status = status + 1;   -- five times
A=> EXPLAIN (ANALYZE, BUFFERS, COSTS OFF, TIMING OFF, SUMMARY OFF)
A-> SELECT sum(status) FROM orders;
   ->  Seq Scan on orders (actual rows=100000 loops=1)
         Buffers: shared hit=9231
```

:::now-progress
# buffers read by the same sum(status)
before: 1539 buffers | 17 | acc
after five updates: 9231 buffers | 100 | warn
:::

Same 100,000 live rows, six times as many pages to read. The heap went from 12 MB to 72 MB and the primary key from 2208 kB to 8792 kB. Now vacuum (I trimmed the TOAST table and I/O statistics from the output):

```text
A=> VACUUM (VERBOSE) orders;
pages: 0 removed, 9231 remain, 9231 scanned (100.00% of total)
tuples: 0 removed, 600000 remain, 500000 are dead but not yet removable
removable cutoff: 945, which was 5 XIDs old when operation ended
```

:::callout danger "The line to look for"
**Dead but not yet removable** is the line to look for. The cutoff, 945, names the culprit:
:::

```text
A=> SELECT pid, application_name, state, backend_xid, backend_xmin,
A->        age(backend_xmin) AS xmin_age
A-> FROM pg_stat_activity
A-> WHERE backend_xmin IS NOT NULL AND datname = current_database()
A-> ORDER BY age(backend_xmin) DESC;
  pid  | application_name |        state        | backend_xid | backend_xmin | xmin_age 
-------+------------------+---------------------+-------------+--------------+----------
 16503 | mvcc_R           | idle in transaction |             |          945 |        5
 16502 | mvcc_A           | active              |             |          950 |        0
```

R commits, and vacuum can do its job:

```text
R=> COMMIT;
A=> VACUUM (VERBOSE) orders;
tuples: 500000 removed, 100000 remain, 0 are dead but not yet removable
removable cutoff: 950, which was 0 XIDs old when operation ended
index scan needed: 7693 pages from table (83.34% of total) had 500000 dead item identifiers removed
```

All 500,000 are gone. The table is **still 72 MB**, and the sequential scan **still reads 9231 buffers**. The space is free but scattered through the file. One more full-table update leaves the size at 72 MB, so new versions are reusing the holes. Bloat stops growing; it does not reverse itself.

### "Idle in transaction" is not always the problem

It is common advice to hunt for sessions that are idle in a transaction. Which ones matter is more specific. In Read Committed, a transaction that has only read holds no snapshot between statements:

```text
I=> BEGIN;
I=> SELECT sum(status) FROM orders;
A=> SELECT application_name, state, backend_xid, backend_xmin FROM pg_stat_activity ...
 application_name |        state        | backend_xid | backend_xmin 
------------------+---------------------+-------------+--------------
 mvcc_I           | idle in transaction |             |             
A=> UPDATE orders SET status = status + 1 WHERE id <= 1000;
A=> VACUUM (VERBOSE) orders;
tuples: 1000 removed, ... 0 are dead but not yet removable
```

Both columns are empty, and vacuum was not held back. Now let an idle transaction *write* something, even in an unrelated table:

```text
J=> BEGIN;
J=> INSERT INTO note VALUES ('hello');
A=> -- same pg_stat_activity query
 mvcc_J           | idle in transaction |         953 |             
A=> UPDATE orders SET status = status + 1 WHERE id <= 1000;
A=> VACUUM (VERBOSE) orders;
tuples: 0 removed, ... 1000 are dead but not yet removable
removable cutoff: 953, which was 2 XIDs old when operation ended
```

The write gave it a transaction ID, and that ID now is the horizon. A diagnostic query must therefore look at both `backend_xid` and `backend_xmin`. An open cursor or a long-running single statement also holds a snapshot, whatever the isolation level.

:::tabs
:::tab "Idle reader"
:::concept safe "Read Committed, only reads"
No snapshot is held between statements. backend_xid and backend_xmin are both empty, and vacuum is not held back.
:::
:::
:::tab "Idle writer"
:::concept holds "Has written something"
The write gave it a transaction ID, even if it touched an unrelated table. That ID now is the horizon.
:::
:::
:::tab "Busy reader"
:::concept holds "Open cursor or long statement"
Both hold a snapshot while they run, whatever the isolation level.
:::
:::
:::

### Everything that can hold it

Sessions are only one of the suspects.

:::grid
:::gitem Sessions
An old snapshot or an open write transaction. Gone when the session ends.
:::
:::gitem Replication slots
Including abandoned ones. A forgotten slot survives an application restart.
:::
:::gitem Prepared transactions
Two-phase transactions that were prepared and never finished.
:::
:::gitem Standbys
With hot_standby_feedback on, a standby reports its own horizon to the primary.
:::
:::

These queries cover all of them:

```sql filename="horizon.sql"
-- Sessions
SELECT pid, datname, state, now() - xact_start AS xact_age,
       age(backend_xid) AS xid_age, age(backend_xmin) AS xmin_age,
       left(query, 60) AS query
FROM pg_stat_activity
WHERE backend_xid IS NOT NULL OR backend_xmin IS NOT NULL
ORDER BY greatest(age(backend_xid), age(backend_xmin)) DESC;

-- Replication slots, including abandoned ones
SELECT slot_name, active, age(xmin) AS xmin_age, age(catalog_xmin) AS catalog_age
FROM pg_replication_slots;

-- Two-phase transactions that were prepared and never finished
SELECT gid, prepared, database, age(transaction) AS xid_age FROM pg_prepared_xacts;

-- Standbys reporting their own horizon (hot_standby_feedback = on)
SELECT application_name, state, age(backend_xmin) AS xmin_age FROM pg_stat_replication;
```

`hot_standby_feedback` is off by default. Turning it on stops the primary from removing rows a replica's queries still need, which means a slow report on the replica can bloat the primary. A forgotten replication slot or prepared transaction is worse, because restarting the application does not make it go away.

:::eyebrow part five
:::

:::section running it in production
:::

## Autovacuum: when it runs, and how fast

Autovacuum triggers on a table when its dead tuples exceed:

```text
threshold + scale_factor × estimated rows
   50     +     0.2      × 10,000,000   =  2,000,050
```

:::math
\text{trigger} = \text{threshold} + \text{scale\_factor} \times \text{rows} = 50 + 0.2 \times 10^{7} = 2{,}000{,}050
:::

So with the defaults, a ten-million-row table accumulates about two million dead tuples before anything happens. (Inserts have their own trigger, so that insert-only tables get vacuumed too.) For big, busy tables I would lower the factor per table rather than globally:

```sql filename="tune.sql"
ALTER TABLE orders SET (autovacuum_vacuum_scale_factor = 0.01,
                        autovacuum_vacuum_threshold = 1000);
```

At ten million rows that triggers at 101,000.

:::stack
autovacuum_vacuum_threshold | the flat part of the trigger, 50 by default
autovacuum_vacuum_scale_factor | the share of the table, 0.2 by default
autovacuum_vacuum_cost_limit | the shared budget to raise when vacuum cannot keep up
autovacuum_freeze_max_age | the age that forces a vacuum, 200 million
:::

Speed is throttled by cost. Autovacuum sleeps 2 ms each time it has spent 200, and these are the default prices per page:

:::now-progress
# cost per page, relative to dirtying one
found in cache: 1 unit | 5 | acc
read from outside shared buffers: 2 units | 10 | blue
dirtied: 20 units | 100 | warn
:::

:::math
\frac{200}{2\,\text{ms}} = 100{,}000 \text{ units/s} \qquad \frac{100{,}000}{22} \approx 4{,}500 \text{ pages/s} \approx 35 \text{ MiB/s}
:::

Ignoring the time the work itself takes, that caps it at 100,000 cost units per second. If every page must be read and dirtied (22 units), that is about 4,500 pages, or 35 MiB, per second, **shared** across all autovacuum workers. It is an upper bound from the arithmetic, not a measurement. If vacuum cannot keep up on fast storage, raising `autovacuum_vacuum_cost_limit` does more than adding workers, because more workers split the same budget.

:::callout note "Check the horizon first"
A vacuum that runs constantly and removes nothing is not a tuning problem. Check the horizon first.
:::

## Wraparound and freezing

Transaction IDs are 32 bits. There are about 4.3 billion of them and they are reused. To compare two, PostgreSQL treats them as points on a circle: for any ID, the roughly 2.1 billion before it are the past and the 2.1 billion after it are the future. That is the `precedes` function above.

:::diagram "Transaction IDs live on a circle: half is the past, half is the future"
<svg viewBox="0 0 640 246" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="A circle of transaction IDs split into past and future halves around the current ID">
<circle cx="180" cy="130" r="96" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<path d="M180 34 A96 96 0 0 0 180 226" fill="none" stroke="var(--acc)" stroke-width="10" opacity="0.7"/>
<path d="M180 34 A96 96 0 0 1 180 226" fill="none" stroke="var(--fnc)" stroke-width="10" opacity="0.7" stroke-dasharray="6 5"/>
<circle cx="180" cy="34" r="8" fill="var(--fg)"/>
<text x="180" y="18" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">current XID</text>
<text x="180" y="126" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">2^32 IDs</text>
<text x="180" y="144" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">reused</text>
<text x="70" y="126" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">past</text>
<text x="290" y="126" text-anchor="start" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">future</text>
<rect x="370" y="50" width="250" height="64" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="495" y="74" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">about 2.1 billion behind</text>
<text x="495" y="96" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">visible as old history</text>
<rect x="370" y="146" width="250" height="64" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="495" y="170" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">about 2.1 billion ahead</text>
<text x="495" y="192" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">treated as not happened</text>
</svg>
:::

:::math
\text{precedes}(a, b) \iff \big((a - b) \bmod 2^{32}\big) \text{ read as a signed 32-bit number} < 0
:::

`precedes(4_294_967_000, 100)` is true: the counter wrapped, and the huge number is 396 steps in the past. But `precedes(100, 2_147_483_750)` is false. A row created by transaction 100, viewed more than 2^31 transactions later, would appear to come from the future and vanish.

The fix is **freezing**: marking an old tuple as "committed, and older than everything", so its `xmin` is never compared again.

```text
A=> CREATE TABLE f (id int) WITH (autovacuum_enabled = off);
A=> INSERT INTO f SELECT generate_series(1, 1000);
A=> SELECT lp, t_xmin, t_xmax,
A->        (heap_tuple_infomask_flags(t_infomask, t_infomask2)).raw_flags,
A->        (heap_tuple_infomask_flags(t_infomask, t_infomask2)).combined_flags
A-> FROM heap_page_items(get_raw_page('f', 0)) WHERE lp = 1;
 lp | t_xmin | t_xmax |      raw_flags      | combined_flags 
  1 |    957 |      0 | {HEAP_XMAX_INVALID} | {}

A=> SELECT sum(id) FROM f;
A=> -- same query: the SELECT set a hint bit
  1 |    957 |      0 | {HEAP_XMIN_COMMITTED,HEAP_XMAX_INVALID} | {}

A=> VACUUM (FREEZE) f;
A=> -- same query
  1 |    957 |      0 | {HEAP_XMIN_COMMITTED,HEAP_XMIN_INVALID,HEAP_XMAX_INVALID} | {HEAP_XMIN_FROZEN}
```

Freezing did not change `xmin`, which is still 957. It set two hint bits that are contradictory on their own ("committed" and "invalid"), and together mean frozen. The table's `relfrozenxid`, the oldest unfrozen ID it may contain, advanced from 956 to 958.

Vacuum does this routinely. These are the ages that matter, in transactions:

:::matrix
| Age of oldest unfrozen XID | What happens (defaults) |
|---|---|
| 50 million | `vacuum_freeze_min_age`: vacuum freezes tuples older than this |
| 150 million | `vacuum_freeze_table_age`: a vacuum becomes *aggressive* and visits every page not already frozen |
| 200 million | `autovacuum_freeze_max_age`: autovacuum is forced, even if disabled |
| 1.6 billion | `vacuum_failsafe_age`: vacuum drops cost delays and skips index cleanup to finish sooner |
| 40 million XIDs left | Warnings (100 million left from release 19) |
| 3 million XIDs left | No new transaction IDs: writes fail, reads continue |
:::

Only transactions that write consume IDs (I's `backend_xid` above was empty). At a steady 1,000 write transactions per second, a table reaches the forced-vacuum age in a little over two days, and 2.1 billion IDs last about 25 days. So freezing that is stuck, usually behind the same xmin horizon, turns a space problem into an outage.

:::callout danger "If the database stops accepting writes"
Do not restart into single-user mode as old guides suggest, and do not run `VACUUM FULL` or `VACUUM FREEZE`. Resolve old prepared transactions, end old sessions, drop dead replication slots, then run a plain `VACUUM` of the database. Read the official recovery steps before acting.
:::

Watch it long before then:

```sql filename="age.sql"
SELECT datname, age(datfrozenxid), mxid_age(datminmxid) FROM pg_database ORDER BY 2 DESC;
```

Multixact IDs have their own counter, their own freezing and their own wraparound, hence the second column.

## Where newer releases differ

The mechanics above (row versions, snapshots, HOT, the horizon, 32-bit XIDs) are unchanged in 19. The operational edges have moved:

:::timeline
2026 | PostgreSQL 19 | `REPACK (CONCURRENTLY)` rebuilds a bloated table without blocking reads or writes. Autovacuum can process indexes in parallel (off by default) and orders tables by a score. Table scans can mark pages all-visible. Wraparound warnings start at 100 million. | star | current
2025 | PostgreSQL 18 | Normal vacuums can eagerly freeze some all-visible pages. `autovacuum_vacuum_max_threshold` (default 100 million) caps the trigger formula for huge tables. `idle_replication_slot_timeout` added. New clusters have data checksums on by default. | layers
2024 | PostgreSQL 17 | Vacuum stores dead tuple references far more compactly and is no longer capped at 1 GB of memory. `transaction_timeout` added. `old_snapshot_threshold` removed. | layers
:::

I did not run these examples on 19. Expect the `VERBOSE` output in particular to look different.

:::eyebrow part six
:::

:::section what to do about it
:::

## What I would do

:::accordion 1 "Prevent" "stop old snapshots forming" green open
:::decision Limit transaction lifetime
Per role, not globally, so a migration or backup is not killed by a limit meant for web requests.
:::
:::decision Leave autovacuum on
Make it more eager on the few tables that need it.
:::
:::

**Limit how long a transaction can live.** For the role your web application uses, set `idle_in_transaction_session_timeout` and, from 17, `transaction_timeout`. Both are off by default. I would set them per role, not globally, so that a migration or a backup is not killed by a limit meant for web requests. A logical backup is itself one long snapshot, so schedule it knowing that.

```sql filename="limits.sql"
ALTER ROLE app_web SET idle_in_transaction_session_timeout = '30s';
ALTER ROLE app_web SET transaction_timeout = '2min';  -- 17 and later
```

:::accordion 2 "Detect" "see it while it is cheap" amber
:::decision Alert on the horizon
Watch the oldest age(backend_xmin), age(backend_xid) and slot xmin, not only bloat.
:::
:::decision Do not rely on n_dead_tup alone
It tells you later, and it is an estimate.
:::
:::

**Alert on the horizon, not only on bloat.** The oldest `age(backend_xmin)`, `age(backend_xid)` and slot `xmin` tell you there is a problem while it is still cheap. `n_dead_tup` tells you later, and it is an estimate.

:::accordion 3 "Design and repair" "fewer dead versions, then fix what is left" purple
:::decision Think before indexing a busy column
Compare n_tup_hot_upd with n_tup_upd on update-heavy tables, then consider a lower fillfactor.
:::
:::decision Treat rewriting as repair
If the space will be reused, leaving it may be fine. No rewrite helps while the horizon is stuck.
:::
:::

**Think before indexing a column that changes constantly.** Compare `n_tup_hot_upd` with `n_tup_upd`. If the ratio is low on an update-heavy table, look at which indexed columns the updates touch, then consider a lower fillfactor.

**Treat rewriting as repair.** If a table is already bloated and the space will be reused, leaving it may be fine. If not, the choices are `VACUUM FULL` in a maintenance window, an online tool such as the `pg_repack` extension, or `REPACK (CONCURRENTLY)` on 19. None of them help if the horizon is still stuck.

:::details "A five-step checklist for a table that keeps growing"
1. Run `VACUUM (VERBOSE)` on the table and read the `dead but not yet removable` count.
2. If it is above zero, find the holder with the four queries in `horizon.sql`.
3. End it: commit or roll back the session or prepared transaction, or drop the dead slot.
4. Vacuum again and confirm the removable count drops.
5. Only then decide whether the file needs rewriting.
:::

:::section the short version
:::

## Takeaways

:::icon-cards accent
layers | Updates add versions | An update writes a new row version. The old one stays until no one can need it.
shield | Visibility is computed | It is decided from xmin, xmax, the commit log and your snapshot. A non-zero xmax may be an aborted delete or just a lock.
chip | HOT has two conditions | It avoids index writes only if no indexed column changes and the page has room.
book | VACUUM reuses space | It makes space reusable. It rarely makes a table smaller.
clock | One old holder stops everything | One old snapshot, write transaction, slot or prepared transaction can stop cleanup across the database.
flag | Freezing keeps writes alive | Freezing is what makes 32-bit transaction IDs safe. Anything that blocks vacuum for long enough blocks writes eventually.
:::

:::now-chips
*xmin
*xmax
*ctid
*snapshot
HOT
fillfactor
horizon
freezing
pg_xact
multixact
:::

## Further reading

- [Transaction isolation](https://www.postgresql.org/docs/current/transaction-iso.html)
- [Heap-only tuples](https://www.postgresql.org/docs/19/storage-hot.html)
- [README.HOT in the source tree](https://github.com/postgres/postgres/blob/master/src/backend/access/heap/README.HOT)
- [Routine vacuuming, including wraparound recovery](https://www.postgresql.org/docs/19/routine-vacuuming.html)
- [Vacuuming configuration parameters](https://www.postgresql.org/docs/19/runtime-config-vacuum.html)
- [Client connection defaults, including timeouts](https://www.postgresql.org/docs/current/runtime-config-client.html)
- [PostgreSQL 19 release notes](https://www.postgresql.org/docs/19/release-19.html)
- [PostgreSQL 18 release notes](https://www.postgresql.org/docs/release/18.0/)
- [PostgreSQL 17 release notes](https://www.postgresql.org/docs/release/17.0/)
