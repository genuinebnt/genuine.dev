Consistent hashing shows up in every distributed systems interview — and in
production at NotiQ, Cassandra, and Dynamo-shaped stores. The
idea is simple; the *details* (virtual nodes, bounded loads, rebalancing) are where
teams actually lose sleep. The primer chapter
[[partitioning-sharding-and-consistent-hashing]] covers the shape; this post is the
implementation.

:::meta-pills
Topic | data placement
Level | working engineer
Lookup cost | binary search
Moves on change | about 1/N of keys
:::

:::callout tip "What you should be able to do at the end"
Explain why modulo placement falls apart on resize, build a ring with virtual nodes from
memory, choose replicas correctly, and say which problems the ring does **not** solve.
:::

:::section the problem
:::

## The naive problem

Modulo hashing (`hash(key) % N`) is easy until `N` changes. Add a worker and almost
every key moves — a thundering herd of cache misses and shard migrations.

Consistent hashing maps keys and nodes onto a ring. When a node leaves, only keys
*near* that node on the ring need to move — not the whole keyspace.

How bad is "almost every key"? A key stays put when growing from `N` to `N + 1` workers only
if `h mod N` and `h mod (N + 1)` happen to agree. For a uniform hash that is true for about
one key in `N + 1`.

:::math
\text{moved}_{\text{modulo}} \approx \frac{N}{N+1} \qquad \text{moved}_{\text{ring}} \approx \frac{1}{N+1}
:::

Going from 4 workers to 5 therefore relocates about 80% of keys with modulo, against about
20% on a well-balanced ring. And the gap widens as the cluster grows: the bigger you are,
the more modulo hashing punishes you for adding one machine.

:::grid
:::gitem Cache tier
A moved key is a miss. A mass move sends the whole read load to the database at once.
:::
:::gitem Sharded database
A moved key is data that must be copied, verified and cut over while writes continue.
:::
:::gitem Stateful workers
A moved key is in-memory state (a session, a window, a lock) that must be rebuilt.
:::
:::gitem Connection routing
A moved key is a client that reconnects somewhere cold.
:::
:::

:::section the ring
:::

## The ring, one step at a time

The construction has two rules. Hash every node to a position on a circle of hash values.
Hash every key onto the same circle, and give it to the first node you meet going clockwise.
"Clockwise" just means "the next larger number, wrapping from the maximum back to zero".

:::diagram-sequence
:::step "Three nodes are hashed onto the ring. Each one is just a number in the same space the keys will use."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Ring step 1">
<circle cx="160.0" cy="130.0" r="90" fill="none" stroke="var(--line)" stroke-width="2"/>
<text x="160" y="126" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">hash ring</text>
<text x="160" y="142" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">clockwise</text>
<circle cx="160.0" cy="40.0" r="13" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="160" y="44" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">A</text>
<circle cx="237.9" cy="175.0" r="13" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="238" y="179" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="700">B</text>
<circle cx="82.1" cy="175.0" r="13" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="2"/>
<text x="82" y="179" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="12" font-weight="700">C</text>
<rect x="350" y="60" width="280" height="112" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="364" y="88" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">A = hash(node-a)</text>
<text x="364" y="110" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B = hash(node-b)</text>
<text x="364" y="132" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">C = hash(node-c)</text>
<text x="364" y="154" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">one point per node</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 348" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Ring step 1">
<circle cx="186" cy="110" r="90" fill="none" stroke="var(--line)" stroke-width="2" />
<text x="186" y="106.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">hash ring</text>
<text x="186" y="122.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">clockwise</text>
<circle cx="186" cy="20" r="13" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="186" y="24.3" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">A</text>
<circle cx="263.9" cy="155" r="13" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="264" y="159.4" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">B</text>
<circle cx="108.1" cy="155" r="13" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="2" />
<text x="108" y="159.4" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="13" font-weight="700">C</text>
<rect x="4" y="226" width="364" height="92" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="20" y="248" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">A = hash(node-a)</text>
<text x="20" y="268" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B = hash(node-b)</text>
<text x="20" y="288" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">C = hash(node-c)</text>
<text x="20" y="308" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">one point per node</text>
</svg>
:::
:::step "Each key is hashed onto the same ring and belongs to the first node found going clockwise."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Ring step 2">
<circle cx="160.0" cy="130.0" r="90" fill="none" stroke="var(--line)" stroke-width="2"/>
<text x="160" y="126" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">hash ring</text>
<text x="160" y="142" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">clockwise</text>
<circle cx="190.8" cy="45.4" r="5" fill="var(--fnc)" stroke="var(--fnc)" stroke-width="1"/>
<text x="184" y="68" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">k1</text>
<circle cx="249.7" cy="137.8" r="5" fill="var(--fnc)" stroke="var(--fnc)" stroke-width="1"/>
<text x="230" y="140" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">k2</text>
<circle cx="205.0" cy="207.9" r="5" fill="var(--grn)" stroke="var(--grn)" stroke-width="1"/>
<text x="195" y="195" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">k3</text>
<circle cx="108.4" cy="203.7" r="5" fill="var(--grn)" stroke="var(--grn)" stroke-width="1"/>
<text x="120" y="191" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">k4</text>
<circle cx="70.3" cy="137.8" r="5" fill="var(--acc)" stroke="var(--acc)" stroke-width="1"/>
<text x="90" y="140" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">k5</text>
<circle cx="115.0" cy="52.1" r="5" fill="var(--acc)" stroke="var(--acc)" stroke-width="1"/>
<text x="125" y="73" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">k6</text>
<circle cx="160.0" cy="40.0" r="13" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="160" y="44" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">A</text>
<circle cx="237.9" cy="175.0" r="13" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="238" y="179" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="700">B</text>
<circle cx="82.1" cy="175.0" r="13" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="2"/>
<text x="82" y="179" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="12" font-weight="700">C</text>
<rect x="350" y="60" width="280" height="134" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="364" y="88" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">k1, k2      -&gt; B</text>
<text x="364" y="110" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">k3, k4      -&gt; C</text>
<text x="364" y="132" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">k5, k6      -&gt; A</text>
<text x="364" y="154" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">walk right, stop</text>
<text x="364" y="176" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">at first node</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 348" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Ring step 2">
<circle cx="186" cy="110" r="90" fill="none" stroke="var(--line)" stroke-width="2" />
<text x="186" y="106.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">hash ring</text>
<text x="186" y="122.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">clockwise</text>
<circle cx="216.8" cy="25.4" r="5" fill="var(--fnc)" stroke="var(--fnc)" stroke-width="1" />
<text x="210" y="48.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">k1</text>
<circle cx="275.7" cy="117.8" r="5" fill="var(--fnc)" stroke="var(--fnc)" stroke-width="1" />
<text x="256" y="120.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">k2</text>
<circle cx="231" cy="187.9" r="5" fill="var(--grn)" stroke="var(--grn)" stroke-width="1" />
<text x="221" y="175.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">k3</text>
<circle cx="134.4" cy="183.7" r="5" fill="var(--grn)" stroke="var(--grn)" stroke-width="1" />
<text x="146" y="171.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">k4</text>
<circle cx="96.3" cy="117.8" r="5" fill="var(--acc)" stroke="var(--acc)" stroke-width="1" />
<text x="116" y="120.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">k5</text>
<circle cx="141" cy="32.1" r="5" fill="var(--acc)" stroke="var(--acc)" stroke-width="1" />
<text x="151" y="53.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">k6</text>
<circle cx="186" cy="20" r="13" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="186" y="24.3" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">A</text>
<circle cx="263.9" cy="155" r="13" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="264" y="159.4" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">B</text>
<circle cx="108.1" cy="155" r="13" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="2" />
<text x="108" y="159.4" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="13" font-weight="700">C</text>
<rect x="4" y="226" width="364" height="112" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="20" y="248" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">k1, k2      -&gt; B</text>
<text x="20" y="268" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">k3, k4      -&gt; C</text>
<text x="20" y="288" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">k5, k6      -&gt; A</text>
<text x="20" y="308" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">walk right, stop</text>
<text x="20" y="328" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">at first node</text>
</svg>
:::
:::step "Node D joins between B and C. Only the keys between B and D change owner, here k3."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Ring step 3">
<circle cx="160.0" cy="130.0" r="90" fill="none" stroke="var(--line)" stroke-width="2"/>
<text x="160" y="126" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">hash ring</text>
<text x="160" y="142" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">clockwise</text>
<circle cx="190.8" cy="45.4" r="5" fill="var(--fnc)" stroke="var(--fnc)" stroke-width="1"/>
<text x="184" y="68" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">k1</text>
<circle cx="249.7" cy="137.8" r="5" fill="var(--fnc)" stroke="var(--fnc)" stroke-width="1"/>
<text x="230" y="140" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">k2</text>
<circle cx="205.0" cy="207.9" r="5" fill="var(--vio)" stroke="var(--vio)" stroke-width="1"/>
<text x="195" y="195" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="700">k3</text>
<circle cx="205.0" cy="207.9" r="10" fill="none" stroke="var(--vio)" stroke-width="1.5" stroke-dasharray="5 4"/>
<circle cx="108.4" cy="203.7" r="5" fill="var(--grn)" stroke="var(--grn)" stroke-width="1"/>
<text x="120" y="191" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">k4</text>
<circle cx="70.3" cy="137.8" r="5" fill="var(--acc)" stroke="var(--acc)" stroke-width="1"/>
<text x="90" y="140" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">k5</text>
<circle cx="115.0" cy="52.1" r="5" fill="var(--acc)" stroke="var(--acc)" stroke-width="1"/>
<text x="125" y="73" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">k6</text>
<circle cx="160.0" cy="40.0" r="13" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="160" y="44" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">A</text>
<circle cx="237.9" cy="175.0" r="13" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="238" y="179" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="700">B</text>
<circle cx="82.1" cy="175.0" r="13" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="2"/>
<text x="82" y="179" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="12" font-weight="700">C</text>
<circle cx="160.0" cy="220.0" r="13" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="2"/>
<text x="160" y="224" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="12" font-weight="700">D</text>
<rect x="350" y="60" width="280" height="112" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="364" y="88" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">D joins</text>
<text x="364" y="110" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">k3: C -&gt; D</text>
<text x="364" y="132" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">k1 k2 k4 k5 k6</text>
<text x="364" y="154" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">do not move</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 348" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Ring step 3">
<circle cx="186" cy="110" r="90" fill="none" stroke="var(--line)" stroke-width="2" />
<text x="186" y="106.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">hash ring</text>
<text x="186" y="122.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">clockwise</text>
<circle cx="216.8" cy="25.4" r="5" fill="var(--fnc)" stroke="var(--fnc)" stroke-width="1" />
<text x="210" y="48.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">k1</text>
<circle cx="275.7" cy="117.8" r="5" fill="var(--fnc)" stroke="var(--fnc)" stroke-width="1" />
<text x="256" y="120.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">k2</text>
<circle cx="231" cy="187.9" r="5" fill="var(--vio)" stroke="var(--vio)" stroke-width="1" />
<text x="221" y="175.7" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="700">k3</text>
<circle cx="231" cy="187.9" r="10" fill="none" stroke="var(--vio)" stroke-width="1.5" stroke-dasharray="5 4" />
<circle cx="134.4" cy="183.7" r="5" fill="var(--grn)" stroke="var(--grn)" stroke-width="1" />
<text x="146" y="171.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">k4</text>
<circle cx="96.3" cy="117.8" r="5" fill="var(--acc)" stroke="var(--acc)" stroke-width="1" />
<text x="116" y="120.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">k5</text>
<circle cx="141" cy="32.1" r="5" fill="var(--acc)" stroke="var(--acc)" stroke-width="1" />
<text x="151" y="53.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">k6</text>
<circle cx="186" cy="20" r="13" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="186" y="24.3" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">A</text>
<circle cx="263.9" cy="155" r="13" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="264" y="159.4" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">B</text>
<circle cx="108.1" cy="155" r="13" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="2" />
<text x="108" y="159.4" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="13" font-weight="700">C</text>
<circle cx="186" cy="200" r="13" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="2" />
<text x="186" y="204.4" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="13" font-weight="700">D</text>
<rect x="4" y="226" width="364" height="92" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="20" y="248" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">D joins</text>
<text x="20" y="268" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">k3: C -&gt; D</text>
<text x="20" y="288" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">k1 k2 k4 k5 k6</text>
<text x="20" y="308" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">do not move</text>
</svg>
:::
:::step "Node B fails. Its keys slide clockwise to the next node, D. Everything else stays where it was."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Ring step 4">
<circle cx="160.0" cy="130.0" r="90" fill="none" stroke="var(--line)" stroke-width="2"/>
<text x="160" y="126" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">hash ring</text>
<text x="160" y="142" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">clockwise</text>
<circle cx="190.8" cy="45.4" r="5" fill="var(--vio)" stroke="var(--vio)" stroke-width="1"/>
<text x="184" y="68" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="700">k1</text>
<circle cx="190.8" cy="45.4" r="10" fill="none" stroke="var(--vio)" stroke-width="1.5" stroke-dasharray="5 4"/>
<circle cx="249.7" cy="137.8" r="5" fill="var(--vio)" stroke="var(--vio)" stroke-width="1"/>
<text x="230" y="140" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="700">k2</text>
<circle cx="249.7" cy="137.8" r="10" fill="none" stroke="var(--vio)" stroke-width="1.5" stroke-dasharray="5 4"/>
<circle cx="205.0" cy="207.9" r="5" fill="var(--vio)" stroke="var(--vio)" stroke-width="1"/>
<text x="195" y="195" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">k3</text>
<circle cx="108.4" cy="203.7" r="5" fill="var(--grn)" stroke="var(--grn)" stroke-width="1"/>
<text x="120" y="191" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">k4</text>
<circle cx="70.3" cy="137.8" r="5" fill="var(--acc)" stroke="var(--acc)" stroke-width="1"/>
<text x="90" y="140" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">k5</text>
<circle cx="115.0" cy="52.1" r="5" fill="var(--acc)" stroke="var(--acc)" stroke-width="1"/>
<text x="125" y="73" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">k6</text>
<circle cx="160.0" cy="40.0" r="13" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="160" y="44" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">A</text>
<circle cx="82.1" cy="175.0" r="13" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="2"/>
<text x="82" y="179" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="12" font-weight="700">C</text>
<circle cx="160.0" cy="220.0" r="13" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="2"/>
<text x="160" y="224" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="12" font-weight="700">D</text>
<circle cx="237.9" cy="175.0" r="13" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="238" y="179" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">B</text>
<rect x="350" y="60" width="280" height="112" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="364" y="88" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B is gone</text>
<text x="364" y="110" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">k1, k2 -&gt; D</text>
<text x="364" y="132" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">D just took all</text>
<text x="364" y="154" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">of B's load</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 348" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Ring step 4">
<circle cx="186" cy="110" r="90" fill="none" stroke="var(--line)" stroke-width="2" />
<text x="186" y="106.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">hash ring</text>
<text x="186" y="122.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">clockwise</text>
<circle cx="216.8" cy="25.4" r="5" fill="var(--vio)" stroke="var(--vio)" stroke-width="1" />
<text x="210" y="48.7" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="700">k1</text>
<circle cx="216.8" cy="25.4" r="10" fill="none" stroke="var(--vio)" stroke-width="1.5" stroke-dasharray="5 4" />
<circle cx="275.7" cy="117.8" r="5" fill="var(--vio)" stroke="var(--vio)" stroke-width="1" />
<text x="256" y="120.7" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="700">k2</text>
<circle cx="275.7" cy="117.8" r="10" fill="none" stroke="var(--vio)" stroke-width="1.5" stroke-dasharray="5 4" />
<circle cx="231" cy="187.9" r="5" fill="var(--vio)" stroke="var(--vio)" stroke-width="1" />
<text x="221" y="175.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">k3</text>
<circle cx="134.4" cy="183.7" r="5" fill="var(--grn)" stroke="var(--grn)" stroke-width="1" />
<text x="146" y="171.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">k4</text>
<circle cx="96.3" cy="117.8" r="5" fill="var(--acc)" stroke="var(--acc)" stroke-width="1" />
<text x="116" y="120.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">k5</text>
<circle cx="141" cy="32.1" r="5" fill="var(--acc)" stroke="var(--acc)" stroke-width="1" />
<text x="151" y="53.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">k6</text>
<circle cx="186" cy="20" r="13" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="186" y="24.3" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">A</text>
<circle cx="108.1" cy="155" r="13" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="2" />
<text x="108" y="159.4" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="13" font-weight="700">C</text>
<circle cx="186" cy="200" r="13" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="2" />
<text x="186" y="204.4" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="13" font-weight="700">D</text>
<circle cx="263.9" cy="155" r="13" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="264" y="159.4" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">B</text>
<rect x="4" y="226" width="364" height="92" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="20" y="248" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B is gone</text>
<text x="20" y="268" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">k1, k2 -&gt; D</text>
<text x="20" y="288" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">D just took all</text>
<text x="20" y="308" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">of B's load</text>
</svg>
:::
:::step "With virtual nodes each machine appears several times, so a failure spreads its arcs over several survivors."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Ring step 5">
<circle cx="160.0" cy="130.0" r="90" fill="none" stroke="var(--line)" stroke-width="2"/>
<text x="160" y="126" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">hash ring</text>
<text x="160" y="142" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">clockwise</text>
<circle cx="160.0" cy="40.0" r="13" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="160" y="44" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">A</text>
<circle cx="217.9" cy="61.1" r="13" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="218" y="65" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="700">B</text>
<circle cx="248.6" cy="114.4" r="13" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="2"/>
<text x="249" y="118" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="12" font-weight="700">C</text>
<circle cx="237.9" cy="175.0" r="13" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="238" y="179" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">A</text>
<circle cx="190.8" cy="214.6" r="13" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="2"/>
<text x="191" y="219" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="12" font-weight="700">C</text>
<circle cx="129.2" cy="214.6" r="13" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="129" y="219" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="700">B</text>
<circle cx="82.1" cy="175.0" r="13" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="82" y="179" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">A</text>
<circle cx="71.4" cy="114.4" r="13" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="71" y="118" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="700">B</text>
<circle cx="102.1" cy="61.1" r="13" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="2"/>
<text x="102" y="65" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="12" font-weight="700">C</text>
<rect x="350" y="60" width="280" height="112" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="364" y="88" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">3 machines</text>
<text x="364" y="110" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">3 points each</text>
<text x="364" y="132" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">lose B: its arcs</text>
<text x="364" y="154" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">split between A, C</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 348" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Ring step 5">
<circle cx="186" cy="110" r="90" fill="none" stroke="var(--line)" stroke-width="2" />
<text x="186" y="106.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">hash ring</text>
<text x="186" y="122.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">clockwise</text>
<circle cx="186" cy="20" r="13" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="186" y="24.3" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">A</text>
<circle cx="243.9" cy="41.1" r="13" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="244" y="45.3" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">B</text>
<circle cx="274.6" cy="94.4" r="13" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="2" />
<text x="275" y="98.3" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="13" font-weight="700">C</text>
<circle cx="263.9" cy="155" r="13" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="264" y="159.4" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">A</text>
<circle cx="216.8" cy="194.6" r="13" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="2" />
<text x="217" y="199.4" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="13" font-weight="700">C</text>
<circle cx="155.2" cy="194.6" r="13" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="155" y="199.4" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">B</text>
<circle cx="108.1" cy="155" r="13" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="108" y="159.4" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">A</text>
<circle cx="97.4" cy="94.4" r="13" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="97" y="98.3" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">B</text>
<circle cx="128.1" cy="41.1" r="13" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="2" />
<text x="128" y="45.3" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="13" font-weight="700">C</text>
<rect x="4" y="226" width="364" height="92" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="20" y="248" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">3 machines</text>
<text x="20" y="268" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">3 points each</text>
<text x="20" y="288" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">lose B: its arcs</text>
<text x="20" y="308" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">split between A, C</text>
</svg>
:::
:::

Notice what did not happen in steps 3 and 4: no key moved between two nodes that were both
present before and after the change. That is the whole guarantee. A join only *takes* keys
for the newcomer, and a departure only *gives away* the keys of the node that left.

:::quote "Pull line"
The ring does not make keys move less by being clever. It makes each node's territory depend
only on its neighbours.
:::

:::aside 🧭 "Field note"
The original idea comes from Karger and co-authors in 1997, aimed at web caching: many
clients, a changing set of cache servers, and no wish to coordinate them on every change.
:::

## Virtual nodes

One physical machine as a single point on the ring is a hotspot magnet: remove it and
its entire arc lands on one successor.

**Virtual nodes** (vnodes) spread each physical worker at many points on the ring:

:::callout info "How many virtual nodes"
Cassandra shipped `num_tokens` 256 for years and lowered the default to 16 in 4.0, paired with a smarter token
allocator. Around 100 to 200 points per host is a common starting point in client libraries that place tokens
at random: enough spread to avoid hot successors, not so many that metadata overhead dominates. Tune for your
skew, not for folklore.
:::


Randomly placed points cut the circle into uneven arcs. With one point per machine it is
normal for one node to own several times as much as another. With `V` points per machine,
each node owns the sum of `V` small random arcs, and sums of many random pieces cluster
around their average. The relative spread shrinks roughly like this:

:::math
\frac{\sigma_{\text{load}}}{\mu_{\text{load}}} \sim \frac{1}{\sqrt{V}}
:::

So going from 1 to 100 points improves balance by about a factor of ten, while going from
100 to 200 buys far less. The table of tokens grows linearly the whole way.

:::now-progress
# relative ring metadata for the same hosts
16 points per host | 6 | acc
64 points per host | 25 | blue
128 points per host | 50 | purple
256 points per host | 100 | warn
:::

Virtual nodes also give you **weights** for free. A machine with twice the capacity gets
twice the points, and ends up with about twice the keys.

:::tabs
:::tab "One token each"
:::concept dist "Smallest table"
The ring has one entry per machine. Easy to reason about and easy to operate by hand, but balance depends entirely on where the tokens happen to land.
:::
:::concept dist "Failure shape"
The whole arc of a dead node falls on a single successor, which may then fail too.
:::
:::
:::tab "Many random tokens"
:::concept dist "Smoother load"
Each machine owns many small arcs, so ownership averages out and a failure spreads across many survivors.
:::
:::concept perf "Cost"
More metadata to gossip and search, and more distinct peers to stream from during a repair or a join.
:::
:::
:::tab "Planned tokens"
:::concept dist "Deliberate placement"
A coordinator or allocator picks positions to even out ownership, so far fewer points are needed for the same balance.
:::
:::concept perf "Cost"
Placement is no longer a pure function of the node name. The token assignment becomes state that must be agreed and stored.
:::
:::
:::

## Building it

In memory the ring is not a circle at all. It is a sorted map from token to node.

:::diagram "A ring in memory is a sorted list of tokens, each pointing at a physical node"
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Token table pointing at physical nodes">
<defs><marker id="ch-fig" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">sorted token table</text>
<text x="470" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">physical nodes</text>
<rect x="120" y="36" width="150" height="26" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="195" y="53" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">0x1c..  -&gt; A</text>
<path d="M270.0 49.0 L466.0 78.0" fill="none" stroke="var(--acc)" stroke-width="1.1" marker-end="url(#ch-fig)"/>
<rect x="120" y="70" width="150" height="26" rx="5" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.3"/>
<text x="195" y="87" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">0x3f..  -&gt; C</text>
<path d="M270.0 83.0 L466.0 198.0" fill="none" stroke="var(--grn)" stroke-width="1.1" marker-end="url(#ch-fig)"/>
<rect x="120" y="104" width="150" height="26" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="195" y="121" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">0x58..  -&gt; B</text>
<path d="M270.0 117.0 L466.0 138.0" fill="none" stroke="var(--fnc)" stroke-width="1.1" marker-end="url(#ch-fig)"/>
<rect x="120" y="138" width="150" height="26" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="195" y="155" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">0x8a..  -&gt; A</text>
<path d="M270.0 151.0 L466.0 78.0" fill="none" stroke="var(--acc)" stroke-width="1.1" marker-end="url(#ch-fig)"/>
<rect x="120" y="172" width="150" height="26" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="195" y="189" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">0xb1..  -&gt; B</text>
<path d="M270.0 185.0 L466.0 138.0" fill="none" stroke="var(--fnc)" stroke-width="1.1" marker-end="url(#ch-fig)"/>
<rect x="120" y="206" width="150" height="26" rx="5" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.3"/>
<text x="195" y="223" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">0xe7..  -&gt; C</text>
<path d="M270.0 219.0 L466.0 198.0" fill="none" stroke="var(--grn)" stroke-width="1.1" marker-end="url(#ch-fig)"/>
<rect x="470" y="60" width="120" height="36" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="530" y="83" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">node A</text>
<rect x="470" y="120" width="120" height="36" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="530" y="143" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="700">node B</text>
<rect x="470" y="180" width="120" height="36" rx="8" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.8"/>
<text x="530" y="203" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="12" font-weight="700">node C</text>
<rect x="16" y="104" width="74" height="30" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="53" y="123" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">hash(key)</text>
<path d="M90.0 119.0 L118.0 117.0" fill="none" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#ch-fig)"/>
<text x="20" y="250" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">binary search for the first token &gt;= hash(key), wrap to the top</text>
</svg>
:::

```rust filename="ring.rs"
use std::collections::BTreeMap;

pub struct Ring {
    tokens: BTreeMap<u64, String>,
    hash: fn(&[u8]) -> u64,
}

impl Ring {
    pub fn add(&mut self, node: &str, points: u32) {
        for i in 0..points {
            let token = (self.hash)(format!("{node}#{i}").as_bytes());
            self.tokens.insert(token, node.to_owned());
        }
    }

    pub fn remove(&mut self, node: &str) {
        self.tokens.retain(|_, owner| owner != node);
    }

    pub fn owner(&self, key: &str) -> Option<&str> {
        let start = (self.hash)(key.as_bytes());
        self.tokens
            .range(start..)
            .next()
            .or_else(|| self.tokens.iter().next())
            .map(|(_, node)| node.as_str())
    }
}
```

The `or_else` is the wrap-around: a key that hashes past the largest token belongs to the
smallest one. Forgetting it is the classic first bug.

:::callout danger "Every router must hash identically"
The hash function is part of your wire protocol. Rust's `DefaultHasher` does not promise the
same output across releases, and many languages seed their built-in hash per process. Pick a
named, stable hash, write it down, and test a few known key-to-node pairs in every client.
:::

:::mermaid
flowchart LR
  K[key] --> H[stable hash]
  H --> S{token at or after?}
  S -- yes --> N[that token's node]
  S -- no, past the end --> W[first token, wrap]
  W --> N
:::

The diagram above is the entire lookup: hash, search, and wrap if needed.

:::section replicas and failure
:::

## Replication on the ring

Most stores keep `R` copies. The rule is to keep walking clockwise and collect the next
nodes you meet. With virtual nodes there is a trap: the next three *tokens* may all belong
to the same machine. You must skip tokens until you have `R` **distinct physical nodes**,
and in a real deployment, distinct racks or zones too.

:::accordion 1 "Picking replicas" "what the walk must skip" blue open
:::decision Skip the same machine
Two tokens of one host are one failure domain. Counting both as replicas means a single power cut takes two of your copies.
:::
:::decision Skip the same zone
If zones can fail together, continue the walk until the replica set spans enough of them.
:::
:::decision Too few nodes
With fewer machines than R, decide explicitly whether to store fewer copies or refuse the write. Looping forever is not a third option.
:::
:::

:::accordion 2 "Changing membership" "moving data without losing it" amber
:::decision Stream before serving
A joining node should receive its ranges before it answers reads for them, or be backed by the old owner until it has caught up.
:::
:::decision Dual writes during the move
Writes that arrive mid-transfer must reach both the old and the new owner, or the copy is stale the moment it finishes.
:::
:::decision Version the ring
Stamp each topology with an epoch. A node that receives a request routed by an older epoch can reject it or forward it instead of silently accepting it.
:::
:::

## Bounded loads

Balancing *ownership* is not the same as balancing *load*. The bounded-load variant
(Mirrokni, Thorup and Zadimoghaddam) sets a ceiling on every node at a factor `c` above the
average. When the usual owner is full, the key continues clockwise to the next node with room.

:::math
\text{capacity} = \left\lceil c \cdot \frac{\text{total load}}{N} \right\rceil, \qquad c > 1
:::

A `c` close to 1 gives a flatter load but pushes more keys away from their natural home,
which costs cache locality. A larger `c` does the reverse. HAProxy exposes this idea as
`hash-balance-factor`.

## Alternatives worth knowing

The ring is the famous answer, not the only one.

:::matrix
| Scheme | Lookup | State needed | Arbitrary node removal | Good fit |
|---|---|---|---|---|
| Modulo | constant | just N | moves most keys | fixed shard counts |
| Ring with vnodes | logarithmic | sorted token table | yes | general clustering |
| Rendezvous | linear in N | node list | yes | small or medium clusters |
| Jump hash | logarithmic in N | just N | only the last bucket | numbered shards |
| Fixed hash slots | constant | slot to node map | yes, by reassigning slots | operator-controlled moves |
:::

:::details "Rendezvous hashing in one paragraph"
For each key, compute a score for every node from the pair (key, node) and pick the highest
score. Remove a node and only the keys it was winning move, each to its second choice. There
is no ring and no vnode tuning, and replicas are simply the top `R` scores. The price is that
every lookup touches every node.
:::

:::details "Fixed hash slots"
Redis Cluster takes another route: every key maps to one of 16384 slots, and slots are
assigned to nodes in an explicit table. Rebalancing means moving slots on purpose. It is
less automatic than a ring and much easier to inspect.
:::

## What to watch in production

:::cards
:::card ring "Rebalance cost" "owns: migration bandwidth"
- measure keys moved per topology change
- throttle background transfers
A ring change during peak traffic without rate limits is an outage.
:::
:::card worker "Hot keys" "owns: skew"
- salting / sub-sharding
- separate hot-key cache tier
Hashing doesn't fix popularity — it only spreads *average* load.
:::
:::

:::signals
:::signal Measure ownership
Export the fraction of the ring each node holds. A surprise there shows up long before a latency graph does.
:::
:::signal Measure real load
Requests and bytes per node, not just key counts. Keys are not equally popular or equally large.
:::
:::signal Test the resize
Rehearse adding and removing a node on realistic data, and time how long the cluster takes to settle.
:::
:::signal Compare ring views
Have each router publish a checksum of its token table. Two different checksums mean two different owners for some keys.
:::
:::

:::timeline
1 | Announce | The new node is known to the cluster but serves nothing yet. | network | current
2 | Stream | Its ranges are copied over at a throttled rate. | layers
3 | Cut over | Routers move to the new ring epoch. | flag
4 | Clean up | Old owners drop ranges they no longer hold, after verification. | shield
:::

When you're building membership + routing, pair consistent hashing with a gossip layer
(see [SWIM gossip](/writing/swim-gossip-membership-basics)) so the ring view converges
without a single coordinator.

Be clear about what that buys. Gossip makes views converge *eventually*. For a while, two
routers can disagree about who owns a key. A cache tolerates that. A store that must never
accept two conflicting writes needs quorums, epochs, or a consensus-backed topology, as in
[Raft election](/writing/raft-leader-election-walkthrough).

:::icon-cards accent
network | Ring | Keys and nodes share one hash space; walk clockwise to find the owner.
layers | Virtual nodes | Many points per machine smooth the load, weight capacity and spread failures.
shield | Replicas | Collect distinct machines and zones, not just the next tokens.
flag | Limits | Hot keys and disagreeing views need their own answers.
:::
