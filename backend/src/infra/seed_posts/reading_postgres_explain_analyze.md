:::meta-pills
Command | EXPLAIN (ANALYZE, BUFFERS)
Subject | Reading query plans
Read order | inside out, bottom up
Warning | ANALYZE really runs the query
:::

The first time someone runs `EXPLAIN ANALYZE` on a slow query, they either panic
at **Seq Scan** or celebrate **Index Scan** without reading the numbers. Both reactions
are wrong often enough to hurt.

A plan is a tree of operators. Each one takes rows from the nodes below it, does one job, and passes rows upward. The planner builds that tree before the query runs, using statistics about your tables to guess how many rows each step will handle. `EXPLAIN` shows you the guess. `ANALYZE` adds what really happened. Most of the skill is in comparing the two.

:::signals
:::signal Estimates are the plan
The planner chose this shape because of its row estimates. If they are wrong, the shape may be wrong.
:::
:::signal Actuals are the truth
Measured time and row counts show where the query really spent its effort.
:::
:::signal Buffers are the work
Page counts show how much data was touched, and they vary less from run to run than timings do.
:::
:::

:::section the first command
:::

## Start with actual time

```sql filename="explain.sql" highlight="1"
EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
SELECT * FROM posts WHERE topic = 'rust' ORDER BY published_at DESC LIMIT 20;
```

`ANALYZE` runs the query; `BUFFERS` tells you whether you're hitting shared buffers
or disk. *Wall time* and *rows* matter more than the operator name.

:::callout danger "It really runs"
`EXPLAIN ANALYZE` executes the statement, side effects included. To inspect an `UPDATE` or `DELETE`, wrap it in `BEGIN;` and `ROLLBACK;`. Even then it takes its locks while it runs, and sequence values it consumes are not given back.
:::

Every node line carries two groups of figures. The first group, after `cost`, is the estimate. The second, after `actual`, is the measurement. The figure below names each part using letters in place of numbers.

:::diagram "The parts of one plan line, with letters standing in for numbers"
<svg viewBox="0 0 640 252" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="A plan line split into operator, estimated figures and measured figures">
<defs><marker id="rpe-fig" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="20" y="14" width="330" height="34" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="185.0" y="35.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Seq Scan on posts</text>
<path d="M354 31 L386 31" fill="none" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#rpe-fig)"/>
<text x="396" y="35" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">operator and table</text>
<rect x="20" y="62" width="330" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="185.0" y="83.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">cost=S..T</text>
<path d="M354 79 L386 79" fill="none" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#rpe-fig)"/>
<text x="396" y="83" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">estimate: startup..total</text>
<rect x="20" y="110" width="330" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="185.0" y="131.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">rows=E width=W</text>
<path d="M354 127 L386 127" fill="none" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#rpe-fig)"/>
<text x="396" y="131" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">estimated rows and bytes</text>
<rect x="20" y="158" width="330" height="34" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="185.0" y="179.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">actual time=F..L</text>
<path d="M354 175 L386 175" fill="none" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#rpe-fig)"/>
<text x="396" y="179" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">measured ms, per loop</text>
<rect x="20" y="206" width="330" height="34" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="185.0" y="227.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">rows=R loops=N</text>
<path d="M354 223 L386 223" fill="none" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#rpe-fig)"/>
<text x="396" y="227" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">measured rows, times run</text>
</svg>
:::

:::grid
:::gitem cost
An estimate in arbitrary planner units, not milliseconds. The first figure is the cost before the first row, the second the cost of all rows.
:::
:::gitem rows
How many rows the node emits. Compare the estimate with the actual value on every line.
:::
:::gitem width
The estimated average size of a row in bytes. Wide rows make sorts and hashes hungrier.
:::
:::gitem actual time
Milliseconds to the first row and to the last row, averaged over the loops.
:::
:::gitem loops
How many times the node ran. Time and rows are per loop, so multiply.
:::
:::

:::callout warn "Multiply by loops"
Suppose an inner index scan reports 0.05 ms and `loops=10000`. That is not a fast node. It is about half a second of work, spread across ten thousand small visits.
:::

Times on a parent node include its children. To find the node that is slow by itself, subtract the children's totals from the parent's. The slow spot is often a leaf, far below the operator printed at the top.

:::section follow the rows
:::

Imagine the query above on a table with no useful index. The plan has three nodes: a scan that filters, a sort, and a limit. Step through it, then see what an index on the right columns changes.

:::diagram-sequence
:::step "The plan is a tree. Data starts at the deepest node and flows upward."
<svg viewBox="0 0 640 262" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 1">
<defs><marker id="rpe-s1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="30" y="20" width="240" height="48" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="150.0" y="41.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Limit</text>
<text x="150.0" y="57.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">stop at 20 rows</text>
<rect x="30" y="96" width="240" height="48" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="150.0" y="117.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Sort</text>
<text x="150.0" y="133.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">by published_at DESC</text>
<path d="M150 94 L150 72" fill="none" stroke="var(--dim)" stroke-width="1.8" marker-end="url(#rpe-s1)"/>
<rect x="30" y="172" width="240" height="48" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="150.0" y="193.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Seq Scan on posts</text>
<text x="150.0" y="209.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">Filter: topic = rust</text>
<path d="M150 170 L150 148" fill="none" stroke="var(--dim)" stroke-width="1.8" marker-end="url(#rpe-s1)"/>
<text x="310" y="56" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">Read it bottom up</text>
<text x="310" y="80" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">1. scan the table</text>
<text x="310" y="104" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">2. sort what survives</text>
<text x="310" y="128" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">3. keep the first 20</text>
<text x="320" y="248" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">the most indented line in the text output is the deepest node</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 364" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 1">
<defs><marker id="rpe-s1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="56" y="4" width="260" height="50" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="25" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Limit</text>
<text x="186" y="43" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">stop at 20 rows</text>
<rect x="56" y="78" width="260" height="50" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="99" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Sort</text>
<text x="186" y="117" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">by published_at DESC</text>
<path d="M186 76 L186 57" fill="none" stroke="var(--dim)" stroke-width="1.8" marker-end="url(#rpe-s1)" />
<rect x="56" y="152" width="260" height="50" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="173" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Seq Scan on posts</text>
<text x="186" y="191" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">Filter: topic = rust</text>
<path d="M186 150 L186 131" fill="none" stroke="var(--dim)" stroke-width="1.8" marker-end="url(#rpe-s1)" />
<text x="56" y="228" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">Read it bottom up</text>
<text x="56" y="248" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">1. scan the table</text>
<text x="56" y="267" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">2. sort what survives</text>
<text x="56" y="286" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">3. keep the first 20</text>
<text x="186" y="332" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">the most indented line in the</text>
<text x="186" y="349.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">text output is the deepest node</text>
</svg>
:::
:::step "The sequential scan reads every page and tests every row against the filter."
<svg viewBox="0 0 640 262" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 2">
<defs><marker id="rpe-s2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="30" y="20" width="240" height="48" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="150.0" y="41.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Limit</text>
<text x="150.0" y="57.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">stop at 20 rows</text>
<rect x="30" y="96" width="240" height="48" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="150.0" y="117.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Sort</text>
<text x="150.0" y="133.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">by published_at DESC</text>
<path d="M150 94 L150 72" fill="none" stroke="var(--dim)" stroke-width="1.8" marker-end="url(#rpe-s2)"/>
<rect x="30" y="172" width="240" height="48" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="150.0" y="193.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Seq Scan on posts</text>
<text x="150.0" y="209.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">Filter: topic = rust</text>
<path d="M150 170 L150 148" fill="none" stroke="var(--acc)" stroke-width="1.8" marker-end="url(#rpe-s2)"/>
<text x="310" y="56" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">Seq Scan</text>
<text x="310" y="80" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">reads the whole table</text>
<text x="310" y="104" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">keeps topic = rust</text>
<text x="310" y="128" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">the rest show up as</text>
<text x="310" y="152" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">Rows Removed by Filter</text>
<text x="320" y="248" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">work grows with the size of the table, not of the answer</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 364" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 2">
<defs><marker id="rpe-s2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="56" y="4" width="260" height="50" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="25" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Limit</text>
<text x="186" y="43" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">stop at 20 rows</text>
<rect x="56" y="78" width="260" height="50" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="99" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Sort</text>
<text x="186" y="117" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">by published_at DESC</text>
<path d="M186 76 L186 57" fill="none" stroke="var(--dim)" stroke-width="1.8" marker-end="url(#rpe-s2)" />
<rect x="56" y="152" width="260" height="50" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="186" y="173" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Seq Scan on posts</text>
<text x="186" y="191" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">Filter: topic = rust</text>
<path d="M186 150 L186 131" fill="none" stroke="var(--acc)" stroke-width="1.8" marker-end="url(#rpe-s2)" />
<text x="56" y="228" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">Seq Scan</text>
<text x="56" y="248" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">reads the whole table</text>
<text x="56" y="267" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">keeps topic = rust</text>
<text x="56" y="286" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">the rest show up as</text>
<text x="56" y="305" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">Rows Removed by Filter</text>
<text x="186" y="332" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">work grows with the size of</text>
<text x="186" y="349.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">the table, not of the answer</text>
</svg>
:::
:::step "The sort needs all matching rows before it can emit one. With a limit above it, it keeps only the best 20."
<svg viewBox="0 0 640 262" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 3">
<defs><marker id="rpe-s3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="30" y="20" width="240" height="48" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="150.0" y="41.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Limit</text>
<text x="150.0" y="57.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">stop at 20 rows</text>
<rect x="30" y="96" width="240" height="48" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="150.0" y="117.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Sort</text>
<text x="150.0" y="133.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">by published_at DESC</text>
<path d="M150 94 L150 72" fill="none" stroke="var(--acc)" stroke-width="1.8" marker-end="url(#rpe-s3)"/>
<rect x="30" y="172" width="240" height="48" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="150.0" y="193.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Seq Scan on posts</text>
<text x="150.0" y="209.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">Filter: topic = rust</text>
<path d="M150 170 L150 148" fill="none" stroke="var(--dim)" stroke-width="1.8" marker-end="url(#rpe-s3)"/>
<text x="310" y="56" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">Sort</text>
<text x="310" y="80" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">consumes all matches</text>
<text x="310" y="104" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">Sort Method:</text>
<text x="310" y="128" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">top-N heapsort</text>
<text x="310" y="152" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">memory stays small</text>
<text x="320" y="248" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">first row time is high: nothing leaves until input ends</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 364" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 3">
<defs><marker id="rpe-s3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="56" y="4" width="260" height="50" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="25" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Limit</text>
<text x="186" y="43" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">stop at 20 rows</text>
<rect x="56" y="78" width="260" height="50" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="186" y="99" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Sort</text>
<text x="186" y="117" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">by published_at DESC</text>
<path d="M186 76 L186 57" fill="none" stroke="var(--acc)" stroke-width="1.8" marker-end="url(#rpe-s3)" />
<rect x="56" y="152" width="260" height="50" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="173" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Seq Scan on posts</text>
<text x="186" y="191" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">Filter: topic = rust</text>
<path d="M186 150 L186 131" fill="none" stroke="var(--dim)" stroke-width="1.8" marker-end="url(#rpe-s3)" />
<text x="56" y="228" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">Sort</text>
<text x="56" y="248" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">consumes all matches</text>
<text x="56" y="267" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">Sort Method:</text>
<text x="56" y="286" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">top-N heapsort</text>
<text x="56" y="305" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">memory stays small</text>
<text x="186" y="332" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">first row time is high:</text>
<text x="186" y="349.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">nothing leaves until input ends</text>
</svg>
:::
:::step "The limit passes 20 rows to the client. The cost below it has already been paid."
<svg viewBox="0 0 640 262" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 4">
<defs><marker id="rpe-s4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="30" y="20" width="240" height="48" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="150.0" y="41.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Limit</text>
<text x="150.0" y="57.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">stop at 20 rows</text>
<rect x="30" y="96" width="240" height="48" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="150.0" y="117.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Sort</text>
<text x="150.0" y="133.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">by published_at DESC</text>
<path d="M150 94 L150 72" fill="none" stroke="var(--dim)" stroke-width="1.8" marker-end="url(#rpe-s4)"/>
<rect x="30" y="172" width="240" height="48" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="150.0" y="193.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Seq Scan on posts</text>
<text x="150.0" y="209.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">Filter: topic = rust</text>
<path d="M150 170 L150 148" fill="none" stroke="var(--dim)" stroke-width="1.8" marker-end="url(#rpe-s4)"/>
<text x="310" y="56" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">Limit</text>
<text x="310" y="80" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">returns 20 rows</text>
<text x="310" y="104" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">but the scan read</text>
<text x="310" y="128" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">every row anyway</text>
<text x="320" y="248" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">a small answer can still be an expensive query</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 364" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 4">
<defs><marker id="rpe-s4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="56" y="4" width="260" height="50" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="186" y="25" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Limit</text>
<text x="186" y="43" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">stop at 20 rows</text>
<rect x="56" y="78" width="260" height="50" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="99" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Sort</text>
<text x="186" y="117" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">by published_at DESC</text>
<path d="M186 76 L186 57" fill="none" stroke="var(--dim)" stroke-width="1.8" marker-end="url(#rpe-s4)" />
<rect x="56" y="152" width="260" height="50" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="173" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Seq Scan on posts</text>
<text x="186" y="191" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">Filter: topic = rust</text>
<path d="M186 150 L186 131" fill="none" stroke="var(--dim)" stroke-width="1.8" marker-end="url(#rpe-s4)" />
<text x="56" y="228" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">Limit</text>
<text x="56" y="248" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">returns 20 rows</text>
<text x="56" y="267" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">but the scan read</text>
<text x="56" y="286" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">every row anyway</text>
<text x="186" y="332" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">a small answer can still be an expensive query</text>
</svg>
:::
:::step "With an index on (topic, published_at DESC), the rows arrive filtered and ordered. The sort is gone."
<svg viewBox="0 0 640 262" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 5">
<defs><marker id="rpe-s5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="30" y="20" width="240" height="48" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="150.0" y="41.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Limit</text>
<text x="150.0" y="57.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">stops the scan early</text>
<rect x="30" y="96" width="240" height="48" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="150.0" y="117.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">Index Scan</text>
<text x="150.0" y="133.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">Index Cond: topic = rust</text>
<path d="M150 94 L150 72" fill="none" stroke="var(--acc)" stroke-width="1.8" marker-end="url(#rpe-s5)"/>
<text x="310" y="56" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">Index Scan</text>
<text x="310" y="80" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">jumps to the rust keys</text>
<text x="310" y="104" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">already newest first</text>
<text x="310" y="128" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">stops after 20 rows</text>
<text x="320" y="248" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">work now follows the size of the answer</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 364" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 5">
<defs><marker id="rpe-s5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="56" y="4" width="260" height="50" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="186" y="25" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Limit</text>
<text x="186" y="43" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">stops the scan early</text>
<rect x="56" y="78" width="260" height="50" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="186" y="99" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">Index Scan</text>
<text x="186" y="117" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">Index Cond: topic = rust</text>
<path d="M186 76 L186 57" fill="none" stroke="var(--acc)" stroke-width="1.8" marker-end="url(#rpe-s5)" />
<text x="56" y="228" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">Index Scan</text>
<text x="56" y="248" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">jumps to the rust keys</text>
<text x="56" y="267" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">already newest first</text>
<text x="56" y="286" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">stops after 20 rows</text>
<text x="186" y="332" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">work now follows the size of the answer</text>
</svg>
:::
:::

## Seq scan vs index scan

:::aside 🦀 "Ferris' hot tip"
Postgres may choose a seq scan when it expects to read a large fraction of the table
anyway — an index lookup + heap fetch for half the rows is *more* expensive than one
sequential pass. Small tables almost always seq scan.
:::

The planner is not being lazy when it does that. A sequential scan reads pages in order, once each. An index scan walks the index and then jumps to the table for each match, which can mean visiting pages in a scattered order and visiting some of them repeatedly. The cost settings put a number on the difference.

:::now-progress
# Default planner costs, relative to a random page read
random_page_cost = 4.0 | 100 | warn
seq_page_cost = 1.0 | 25 | acc
cpu_tuple_cost = 0.01 | 1 | blue
:::

Leaving the finer details aside, the estimate for a sequential scan with one simple filter is easy to write down.

:::math
\text{cost} = P \cdot c_{\text{seq page}} + R \cdot c_{\text{tuple}} + R \cdot c_{\text{operator}}
:::

Here `P` is the number of pages in the table and `R` the number of rows. You can check this against a real plan by reading `relpages` and `reltuples` from `pg_class`. On fast solid-state storage many teams lower `random_page_cost`, which makes index scans look as cheap as they actually are there.

:::matrix
| Node | What it does | Look at |
|---|---|---|
| Seq Scan | Reads every page and filters | Rows Removed by Filter |
| Index Scan | Walks an index, fetches matching rows from the table | Index Cond and Filter |
| Index Only Scan | Answers from the index when pages are known all-visible | Heap Fetches |
| Bitmap Heap Scan | Collects matches first, then reads pages in physical order | Recheck Cond and lossy blocks |
| Nested Loop | Runs the inner side once per outer row | loops on the inner side |
| Hash Join | Builds a hash table from one side and probes it | Batches above 1 |
| Merge Join | Walks two sorted inputs together | the sorts feeding it |
:::

:::details "Index Cond or Filter: why the difference matters"
`Index Cond` is used to decide which part of the index to read. `Filter` is applied to rows after they have been fetched. A query can use an index and still throw away most of what it reads, and then the line says Index Scan while `Rows Removed by Filter` tells the real story.
:::

For the query in this article, the index that fits puts the equality column first and the sort column second.

```sql filename="index.sql"
CREATE INDEX posts_topic_published_idx ON posts (topic, published_at DESC);
```

With it, Postgres can go straight to the `rust` entries, read them already in order, and stop after twenty. No sort node is needed.

## Reading the buffers

`BUFFERS` counts pages, normally 8 kB each. It is the closest thing a plan has to a measure of effort, and it stays fairly steady even when timings jump around because the machine is busy.

:::tabs
:::tab "Shared"
:::concept perf "hit"
The page was already in Postgres shared buffers. Cheap, though millions of hits still cost CPU time.
:::
:::concept perf "read"
The page was not in shared buffers. Postgres asked the operating system, which may have served it from its own cache or from disk.
:::
:::
:::tab "Writes"
:::concept perf "dirtied"
The query changed a page that was clean. A plain SELECT can do this when it sets hint bits.
:::
:::concept perf "written"
The query itself had to write dirty pages out, often to make room for new ones.
:::
:::
:::tab "Temp"
:::concept perf "temp read and written"
A sort or hash did not fit in memory and spilled to temporary files.
:::
:::
:::

Run the same query twice and the second run often shows more hits and fewer reads, because the first run warmed the cache. Compare like with like before you claim a change made things faster. Recent releases, from PostgreSQL 18, include buffer counts with `ANALYZE` by default, but writing `BUFFERS` out does no harm.

:::details "track_io_timing"
With `track_io_timing` switched on, the plan also reports time spent reading and writing pages. That separates a query waiting on storage from one busy on the processor, which page counts alone cannot do.
:::

## Red flags in the plan

:::timeline
1 **Nested Loop** with huge row estimates on the inner side — missing index or stale stats.
2 **Sort** on millions of rows — consider an index that matches `ORDER BY`.
3 **Buffers: read=… written=…** dominated by `read` — you're IO-bound, not CPU-bound.
4 **Planning time** spikes — check for prepared-statement churn or pooler mode mismatches (see [pooling pitfalls](/writing/postgres-connection-pooling-pitfalls)).
:::

One more flag deserves its own box, because it causes many of the others. When the estimated row count and the actual one differ by a factor of ten or more, everything above that node was planned on a false picture. A nested loop that looked perfect for five rows is a disaster for fifty thousand.

:::callout info "Where bad estimates come from"
Statistics that are out of date after a large load, columns whose values depend on each other so the planner multiplies their odds as if they were independent, and expressions the planner has no statistics for.
:::

:::details "Sort methods, decoded"
`quicksort` means the sort fitted in memory. `top-N heapsort` means a `LIMIT` let Postgres keep only the best few rows while reading. `external merge` with a disk figure means it spilled. Raising `work_mem` can help, but the limit applies to each sort or hash in each process, not to the whole server, so raise it for one session before raising it for everyone.
:::

## Fix order

1. `ANALYZE` / autovacuum health — bad stats lie to the planner.
2. Indexes that match filter + sort columns.
3. Query shape — fewer round trips beats micro-optimizing operators.

The order matters because each step changes what the next one should be. An index added while the statistics are wrong may be ignored, or may be the wrong index. The flow below is a reasonable way to work through a slow query.

:::mermaid
flowchart TD
  A[Slow query] --> B[EXPLAIN ANALYZE, BUFFERS]
  B --> C{Estimates far from actuals?}
  C -- yes --> D[ANALYZE the tables, consider extended statistics]
  C -- no --> E{Many rows read then thrown away?}
  E -- yes --> F[Index that matches filter and sort]
  E -- no --> G[Change the query or the data model]
  D --> B
  F --> B
:::

:::accordion 2 "Finding the query worth explaining" "before you tune anything" teal
:::decision pg_stat_statements
Ranks statements by total time across all calls. A quick query run a million times can matter more than a slow one run once a day.
:::
:::decision auto_explain
Logs the plan of any statement slower than a threshold, which captures the plan production really used, with production parameters.
:::
:::decision Real parameters
A plan for a rare value can differ completely from a plan for a common one. Explain with the values that were actually slow.
:::
:::

:::details "Plans on your laptop are not plans in production"
The planner works from table sizes and value distributions. A development table with a few hundred rows will happily seq scan where a large table would use an index. Test with data of realistic size and skew, and run `ANALYZE` after loading it.
:::

:::eyebrow take these with you
:::

:::icon-cards accent
layers | Read the tree | Start at the innermost nodes and follow rows upward.
flag | Compare rows | A large gap between estimate and actual is the first thing to fix.
clock | Multiply by loops | Per-loop figures hide the total.
terminal | Count buffers | Pages touched show the work even when timings are noisy.
:::

`EXPLAIN` is a conversation with the planner, not a scoreboard.

A good session ends with a sentence you can say out loud: the planner expected this, it got that, and here is why. Once you can say it, the fix is usually small, and you can prove it worked by running the same command again.
