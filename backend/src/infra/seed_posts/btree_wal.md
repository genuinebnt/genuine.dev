:::meta-pills
Topic | Storage engines
Covers | Pages, fsync, WAL, ARIES, torn pages, splits
Engines | PostgreSQL and InnoDB
Code | Rust, one file, crash tested
:::

Your database answers `COMMIT` for an insert that split a B-tree leaf. That one insert changed at least three pages: the old leaf, the new leaf, and the parent that now has to point at both. Then the power fails. Some of those pages are on disk, some are not, and one may be half old and half new. When the machine comes back, the row must be there and the tree must still be a tree.

:::callout info "The problem in one line"
Three pages changed, one `COMMIT` answered, and the power can fail between any two sector writes.
:::

The disk and the kernel will not do this for you. They offer a way to say "make this durable before I continue", with fine print. The database builds the rest from an append-only file and a rule about ordering. We will go from the bytes of a page up to a small program that cuts the power millions of times and checks what survived.

:::icon-cards accent
layers | The page | Why one insert touches both ends of 8 KB.
terminal | fsync | What it promises, and the fine print.
book | The log | Write-ahead rules, LSNs, checkpoints and ARIES.
shield | Torn pages | Full page writes and the doublewrite buffer.
chip | A toy WAL | A Rust program that pulls the plug on itself.
:::

:::section part 1 · the bytes
:::

## The page: where the bytes live

A B-tree is a tree of fixed-size pages: 8 KB in PostgreSQL, 16 KB by default in InnoDB. Keys vary in length and arrive in random order, yet each page must stay binary searchable. The usual answer is the slotted page.

The front of the page holds a header and then an array of small fixed-size slots, each giving the offset and length of one item. The items themselves are packed from the back of the page towards the front. Free space is the gap in the middle. The slot array is kept in key order. The items are in whatever order they arrived.

:::cards
:::card blue "Header" "owns: the page's bookkeeping"
- front
- 24 bytes
Holds pd_lower, pd_upper and pd_lsn.
:::
:::card teal "Slot array" "owns: key order"
- grows forward
- 4 bytes each
Offset and length of one item. Kept sorted so the page stays binary searchable.
:::
:::card green "Items" "owns: the actual bytes"
- grows backward
- arrival order
Packed from the back of the page towards the front. They never need to be sorted.
:::
:::card purple "Special space" "owns: sibling links"
- back
- 16 bytes
On a B-tree page, the links to the left and right neighbours.
:::
:::

Here is an insert with PostgreSQL's layout: a 24-byte header, 4-byte slots (PostgreSQL calls them line pointers), and, for a B-tree page, 16 bytes of "special space" at the very end holding the sibling links. The item sizes are made up. The page starts with keys 10 and 30, and we insert key 20 as a 32-byte item.

Step through it first.

:::diagram-sequence
:::step "Before. The page holds keys 10 and 30. Slots grow from the front, items from the back, and the gap between them is the free space."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Slotted page insert, step 1">
<defs><marker id="bw1-1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">one 8192-byte leaf page (not to scale)</text>
<text x="20" y="52" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">byte 0</text>
<text x="620" y="52" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">byte 8191</text>
<rect x="20" y="62" width="90" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="65.0" y="80.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">header</text>
<text x="65.0" y="95.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">24 bytes</text>
<text x="65.0" y="110.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">pd_lsn</text>
<rect x="110" y="62" width="70" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="145.0" y="87.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="600">slot</text>
<text x="145.0" y="102.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">10→8136</text>
<rect x="180" y="62" width="70" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="215.0" y="87.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="600">slot</text>
<text x="215.0" y="102.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">30→8112</text>
<rect x="250" y="62" width="190" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="345.0" y="95.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">free</text>
<rect x="440" y="62" width="60" height="58" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="470.0" y="87.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">key 30</text>
<text x="470.0" y="102.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">24 B</text>
<rect x="500" y="62" width="70" height="58" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="535.0" y="87.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">key 10</text>
<text x="535.0" y="102.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">40 B</text>
<rect x="570" y="62" width="50" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="595.0" y="87.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="600">spec.</text>
<text x="595.0" y="102.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">16 B</text>
<path d="M250 152 L250 124" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#bw1-1)"/>
<text x="250" y="168" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="400">pd_lower = 32</text>
<path d="M440 188 L440 124" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#bw1-1)"/>
<text x="440" y="204" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="400">pd_upper = 8112</text>
<text x="320" y="236" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">free = 8112 - 32 = 8080 bytes</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 446" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Slotted page insert, step 1">
<defs><marker id="bw1-1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="8" y="18" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">one 8192-byte leaf page (not to scale)</text>
<text x="8" y="46" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">byte 0</text>
<text x="8" y="402" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">byte 8191</text>
<rect x="8" y="54" width="200" height="44" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="20" y="80.7" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">header</text>
<text x="108" y="80.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">24 bytes</text>
<text x="198" y="80.7" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">pd_lsn</text>
<rect x="8" y="98" width="200" height="36" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="20" y="120.7" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">slot</text>
<text x="198" y="120.7" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">10→8136</text>
<rect x="8" y="134" width="200" height="36" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="20" y="156.7" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">slot</text>
<text x="198" y="156.7" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">30→8112</text>
<rect x="8" y="170" width="200" height="108" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="108" y="228.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">free</text>
<rect x="8" y="278" width="200" height="36" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="20" y="300.7" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">key 30</text>
<text x="198" y="300.7" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">24 B</text>
<rect x="8" y="314" width="200" height="36" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="20" y="336.7" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">key 10</text>
<text x="198" y="336.7" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">40 B</text>
<rect x="8" y="350" width="200" height="34" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="20" y="371.7" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">spec.</text>
<text x="198" y="371.7" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">16 B</text>
<path d="M238 170.0 L212 170.0" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#bw1-1)" />
<text x="242" y="174.5" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">pd_lower = 32</text>
<path d="M238 278.0 L212 278.0" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#bw1-1)" />
<text x="242" y="282.5" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">pd_upper = 8112</text>
<text x="186" y="432" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">free = 8112 - 32 = 8080 bytes</text>
</svg>
:::
:::step "The 32-byte item for key 20 goes at the back of the free space, at byte 8080. No existing item moves."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Slotted page insert, step 2">
<defs><marker id="bw1-2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">one 8192-byte leaf page (not to scale)</text>
<text x="20" y="52" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">byte 0</text>
<text x="620" y="52" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">byte 8191</text>
<rect x="20" y="62" width="90" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="65.0" y="80.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">header</text>
<text x="65.0" y="95.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">24 bytes</text>
<text x="65.0" y="110.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">pd_lsn</text>
<rect x="110" y="62" width="70" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="145.0" y="87.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="600">slot</text>
<text x="145.0" y="102.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">10→8136</text>
<rect x="180" y="62" width="70" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="215.0" y="87.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="600">slot</text>
<text x="215.0" y="102.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">30→8112</text>
<rect x="250" y="62" width="120" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="310.0" y="95.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">free</text>
<rect x="370" y="62" width="70" height="58" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4"/>
<text x="405.0" y="87.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">key 20</text>
<text x="405.0" y="102.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">32 B</text>
<rect x="440" y="62" width="60" height="58" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="470.0" y="87.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">key 30</text>
<text x="470.0" y="102.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">24 B</text>
<rect x="500" y="62" width="70" height="58" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="535.0" y="87.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">key 10</text>
<text x="535.0" y="102.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">40 B</text>
<rect x="570" y="62" width="50" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="595.0" y="87.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="600">spec.</text>
<text x="595.0" y="102.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">16 B</text>
<path d="M250 152 L250 124" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#bw1-2)"/>
<text x="250" y="168" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="400">pd_lower = 32</text>
<path d="M370 188 L370 124" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#bw1-2)"/>
<text x="370" y="204" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="400">pd_upper = 8080</text>
<text x="320" y="236" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">item placed, slot array not yet told</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 446" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Slotted page insert, step 2">
<defs><marker id="bw1-2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="8" y="18" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">one 8192-byte leaf page (not to scale)</text>
<text x="8" y="46" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">byte 0</text>
<text x="8" y="402" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">byte 8191</text>
<rect x="8" y="54" width="200" height="44" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="20" y="80.7" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">header</text>
<text x="108" y="80.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">24 bytes</text>
<text x="198" y="80.7" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">pd_lsn</text>
<rect x="8" y="98" width="200" height="36" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="20" y="120.7" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">slot</text>
<text x="198" y="120.7" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">10→8136</text>
<rect x="8" y="134" width="200" height="36" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="20" y="156.7" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">slot</text>
<text x="198" y="156.7" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">30→8112</text>
<rect x="8" y="170" width="200" height="72" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="108" y="210.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">free</text>
<rect x="8" y="242" width="200" height="36" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4" />
<text x="20" y="264.7" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">key 20</text>
<text x="198" y="264.7" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">32 B</text>
<rect x="8" y="278" width="200" height="36" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="20" y="300.7" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">key 30</text>
<text x="198" y="300.7" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">24 B</text>
<rect x="8" y="314" width="200" height="36" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="20" y="336.7" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">key 10</text>
<text x="198" y="336.7" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">40 B</text>
<rect x="8" y="350" width="200" height="34" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="20" y="371.7" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">spec.</text>
<text x="198" y="371.7" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">16 B</text>
<path d="M238 170.0 L212 170.0" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#bw1-2)" />
<text x="242" y="174.5" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">pd_lower = 32</text>
<path d="M238 242.0 L212 242.0" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#bw1-2)" />
<text x="242" y="246.5" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">pd_upper = 8080</text>
<text x="186" y="432" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">item placed, slot array not yet told</text>
</svg>
:::
:::step "Slots are kept in key order, so the slot for 30 shifts 4 bytes to the right to open a gap."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Slotted page insert, step 3">
<defs><marker id="bw1-3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">one 8192-byte leaf page (not to scale)</text>
<text x="20" y="52" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">byte 0</text>
<text x="620" y="52" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">byte 8191</text>
<rect x="20" y="62" width="90" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="65.0" y="80.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">header</text>
<text x="65.0" y="95.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">24 bytes</text>
<text x="65.0" y="110.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">pd_lsn</text>
<rect x="110" y="62" width="70" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="145.0" y="87.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="600">slot</text>
<text x="145.0" y="102.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">10→8136</text>
<rect x="180" y="62" width="70" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="215.0" y="95.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="600">gap</text>
<rect x="250" y="62" width="70" height="58" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2.4"/>
<text x="285.0" y="87.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="600">slot</text>
<text x="285.0" y="102.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">30→8112</text>
<rect x="320" y="62" width="50" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="345.0" y="95.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">free</text>
<rect x="370" y="62" width="70" height="58" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="405.0" y="87.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">key 20</text>
<text x="405.0" y="102.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">32 B</text>
<rect x="440" y="62" width="60" height="58" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="470.0" y="87.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">key 30</text>
<text x="470.0" y="102.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">24 B</text>
<rect x="500" y="62" width="70" height="58" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="535.0" y="87.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">key 10</text>
<text x="535.0" y="102.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">40 B</text>
<rect x="570" y="62" width="50" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="595.0" y="87.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="600">spec.</text>
<text x="595.0" y="102.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">16 B</text>
<path d="M320 152 L320 124" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#bw1-3)"/>
<text x="338" y="168" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="400">pd_lower → 36</text>
<path d="M370 188 L370 124" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#bw1-3)"/>
<text x="370" y="204" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="400">pd_upper = 8080</text>
<text x="320" y="236" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">slot 30 moves 4 bytes to the right</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 446" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Slotted page insert, step 3">
<defs><marker id="bw1-3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="8" y="18" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">one 8192-byte leaf page (not to scale)</text>
<text x="8" y="46" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">byte 0</text>
<text x="8" y="402" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">byte 8191</text>
<rect x="8" y="54" width="200" height="44" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="20" y="80.7" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">header</text>
<text x="108" y="80.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">24 bytes</text>
<text x="198" y="80.7" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">pd_lsn</text>
<rect x="8" y="98" width="200" height="36" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="20" y="120.7" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">slot</text>
<text x="198" y="120.7" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">10→8136</text>
<rect x="8" y="134" width="200" height="36" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="108" y="156.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">gap</text>
<rect x="8" y="170" width="200" height="36" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2.4" />
<text x="20" y="192.7" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">slot</text>
<text x="198" y="192.7" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">30→8112</text>
<rect x="8" y="206" width="200" height="36" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="108" y="228.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">free</text>
<rect x="8" y="242" width="200" height="36" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="20" y="264.7" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">key 20</text>
<text x="198" y="264.7" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">32 B</text>
<rect x="8" y="278" width="200" height="36" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="20" y="300.7" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">key 30</text>
<text x="198" y="300.7" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">24 B</text>
<rect x="8" y="314" width="200" height="36" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="20" y="336.7" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">key 10</text>
<text x="198" y="336.7" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">40 B</text>
<rect x="8" y="350" width="200" height="34" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="20" y="371.7" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">spec.</text>
<text x="198" y="371.7" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">16 B</text>
<path d="M238 206.0 L212 206.0" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#bw1-3)" />
<text x="242" y="210.5" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">pd_lower → 36</text>
<path d="M238 242.0 L212 242.0" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#bw1-3)" />
<text x="242" y="246.5" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">pd_upper = 8080</text>
<text x="186" y="432" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">slot 30 moves 4 bytes to the right</text>
</svg>
:::
:::step "The new slot, 20 pointing at 8080, fills the gap. pd_lower is now 36 and pd_upper is 8080."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Slotted page insert, step 4">
<defs><marker id="bw1-4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">one 8192-byte leaf page (not to scale)</text>
<text x="20" y="52" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">byte 0</text>
<text x="620" y="52" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">byte 8191</text>
<rect x="20" y="62" width="90" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="65.0" y="80.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">header</text>
<text x="65.0" y="95.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">24 bytes</text>
<text x="65.0" y="110.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">pd_lsn</text>
<rect x="110" y="62" width="70" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="145.0" y="87.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="600">slot</text>
<text x="145.0" y="102.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">10→8136</text>
<rect x="180" y="62" width="70" height="58" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4"/>
<text x="215.0" y="87.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="600">slot</text>
<text x="215.0" y="102.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">20→8080</text>
<rect x="250" y="62" width="70" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="285.0" y="87.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="600">slot</text>
<text x="285.0" y="102.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">30→8112</text>
<rect x="320" y="62" width="50" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="345.0" y="95.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">free</text>
<rect x="370" y="62" width="70" height="58" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="405.0" y="87.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">key 20</text>
<text x="405.0" y="102.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">32 B</text>
<rect x="440" y="62" width="60" height="58" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="470.0" y="87.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">key 30</text>
<text x="470.0" y="102.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">24 B</text>
<rect x="500" y="62" width="70" height="58" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="535.0" y="87.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">key 10</text>
<text x="535.0" y="102.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">40 B</text>
<rect x="570" y="62" width="50" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="595.0" y="87.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="600">spec.</text>
<text x="595.0" y="102.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">16 B</text>
<path d="M320 152 L320 124" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#bw1-4)"/>
<text x="338" y="168" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="400">pd_lower = 36</text>
<path d="M370 188 L370 124" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#bw1-4)"/>
<text x="370" y="204" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="400">pd_upper = 8080</text>
<text x="320" y="236" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">free = 8080 - 36 = 8044 bytes</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 446" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Slotted page insert, step 4">
<defs><marker id="bw1-4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="8" y="18" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">one 8192-byte leaf page (not to scale)</text>
<text x="8" y="46" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">byte 0</text>
<text x="8" y="402" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">byte 8191</text>
<rect x="8" y="54" width="200" height="44" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="20" y="80.7" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">header</text>
<text x="108" y="80.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">24 bytes</text>
<text x="198" y="80.7" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">pd_lsn</text>
<rect x="8" y="98" width="200" height="36" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="20" y="120.7" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">slot</text>
<text x="198" y="120.7" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">10→8136</text>
<rect x="8" y="134" width="200" height="36" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4" />
<text x="20" y="156.7" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">slot</text>
<text x="198" y="156.7" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">20→8080</text>
<rect x="8" y="170" width="200" height="36" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="20" y="192.7" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">slot</text>
<text x="198" y="192.7" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">30→8112</text>
<rect x="8" y="206" width="200" height="36" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="108" y="228.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">free</text>
<rect x="8" y="242" width="200" height="36" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="20" y="264.7" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">key 20</text>
<text x="198" y="264.7" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">32 B</text>
<rect x="8" y="278" width="200" height="36" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="20" y="300.7" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">key 30</text>
<text x="198" y="300.7" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">24 B</text>
<rect x="8" y="314" width="200" height="36" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="20" y="336.7" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">key 10</text>
<text x="198" y="336.7" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">40 B</text>
<rect x="8" y="350" width="200" height="34" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="20" y="371.7" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">spec.</text>
<text x="198" y="371.7" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">16 B</text>
<path d="M238 206.0 L212 206.0" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#bw1-4)" />
<text x="242" y="210.5" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">pd_lower = 36</text>
<path d="M238 242.0 L212 242.0" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#bw1-4)" />
<text x="242" y="246.5" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">pd_upper = 8080</text>
<text x="186" y="432" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">free = 8080 - 36 = 8044 bytes</text>
</svg>
:::
:::step "The header records pd_lsn: how far into the log you have to read to know every change this page contains."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Slotted page insert, step 5">
<defs><marker id="bw1-5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">one 8192-byte leaf page (not to scale)</text>
<text x="20" y="52" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">byte 0</text>
<text x="620" y="52" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">byte 8191</text>
<rect x="20" y="62" width="90" height="58" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4"/>
<text x="65.0" y="80.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">header</text>
<text x="65.0" y="95.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">24 bytes</text>
<text x="65.0" y="110.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">pd_lsn</text>
<rect x="110" y="62" width="70" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="145.0" y="87.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="600">slot</text>
<text x="145.0" y="102.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">10→8136</text>
<rect x="180" y="62" width="70" height="58" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="215.0" y="87.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="600">slot</text>
<text x="215.0" y="102.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">20→8080</text>
<rect x="250" y="62" width="70" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="285.0" y="87.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="600">slot</text>
<text x="285.0" y="102.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">30→8112</text>
<rect x="320" y="62" width="50" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="345.0" y="95.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">free</text>
<rect x="370" y="62" width="70" height="58" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="405.0" y="87.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">key 20</text>
<text x="405.0" y="102.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">32 B</text>
<rect x="440" y="62" width="60" height="58" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="470.0" y="87.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">key 30</text>
<text x="470.0" y="102.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">24 B</text>
<rect x="500" y="62" width="70" height="58" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="535.0" y="87.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">key 10</text>
<text x="535.0" y="102.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">40 B</text>
<rect x="570" y="62" width="50" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="595.0" y="87.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="600">spec.</text>
<text x="595.0" y="102.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">16 B</text>
<path d="M320 152 L320 124" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#bw1-5)"/>
<text x="338" y="168" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="400">pd_lower = 36</text>
<path d="M370 188 L370 124" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#bw1-5)"/>
<text x="370" y="204" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="400">pd_upper = 8080</text>
<text x="320" y="236" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">pd_lsn = LSN of the log record for this insert</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 446" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Slotted page insert, step 5">
<defs><marker id="bw1-5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="8" y="18" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">one 8192-byte leaf page (not to scale)</text>
<text x="8" y="46" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">byte 0</text>
<text x="8" y="402" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">byte 8191</text>
<rect x="8" y="54" width="200" height="44" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4" />
<text x="20" y="80.7" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">header</text>
<text x="108" y="80.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">24 bytes</text>
<text x="198" y="80.7" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">pd_lsn</text>
<rect x="8" y="98" width="200" height="36" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="20" y="120.7" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">slot</text>
<text x="198" y="120.7" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">10→8136</text>
<rect x="8" y="134" width="200" height="36" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="20" y="156.7" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">slot</text>
<text x="198" y="156.7" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">20→8080</text>
<rect x="8" y="170" width="200" height="36" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="20" y="192.7" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">slot</text>
<text x="198" y="192.7" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">30→8112</text>
<rect x="8" y="206" width="200" height="36" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="108" y="228.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">free</text>
<rect x="8" y="242" width="200" height="36" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="20" y="264.7" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">key 20</text>
<text x="198" y="264.7" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">32 B</text>
<rect x="8" y="278" width="200" height="36" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="20" y="300.7" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">key 30</text>
<text x="198" y="300.7" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">24 B</text>
<rect x="8" y="314" width="200" height="36" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="20" y="336.7" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">key 10</text>
<text x="198" y="336.7" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">40 B</text>
<rect x="8" y="350" width="200" height="34" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="20" y="371.7" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">spec.</text>
<text x="198" y="371.7" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">16 B</text>
<path d="M238 206.0 L212 206.0" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#bw1-5)" />
<text x="242" y="210.5" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">pd_lower = 36</text>
<path d="M238 242.0 L212 242.0" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#bw1-5)" />
<text x="242" y="246.5" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">pd_upper = 8080</text>
<text x="186" y="432" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">pd_lsn = LSN of the log record for this insert</text>
</svg>
:::
:::step "Now look at the sectors. The changed bytes sit at both ends of the page, in sector 0 and sector 15."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Slotted page insert, step 6: sector view">
<defs><marker id="bw1-6" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">the same page as the drive sees it: 16 sectors of 512 bytes</text>
<rect x="20.0" y="80" width="34" height="66" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4"/>
<text x="37.0" y="117" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="400">0</text>
<rect x="57.5" y="80" width="34" height="66" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="74.5" y="117" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">1</text>
<rect x="95.0" y="80" width="34" height="66" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="112.0" y="117" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">2</text>
<rect x="132.5" y="80" width="34" height="66" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="149.5" y="117" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">3</text>
<rect x="170.0" y="80" width="34" height="66" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="187.0" y="117" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">4</text>
<rect x="207.5" y="80" width="34" height="66" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="224.5" y="117" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">5</text>
<rect x="245.0" y="80" width="34" height="66" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="262.0" y="117" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">6</text>
<rect x="282.5" y="80" width="34" height="66" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="299.5" y="117" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">7</text>
<rect x="320.0" y="80" width="34" height="66" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="337.0" y="117" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">8</text>
<rect x="357.5" y="80" width="34" height="66" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="374.5" y="117" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">9</text>
<rect x="395.0" y="80" width="34" height="66" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="412.0" y="117" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">10</text>
<rect x="432.5" y="80" width="34" height="66" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="449.5" y="117" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">11</text>
<rect x="470.0" y="80" width="34" height="66" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="487.0" y="117" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">12</text>
<rect x="507.5" y="80" width="34" height="66" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="524.5" y="117" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">13</text>
<rect x="545.0" y="80" width="34" height="66" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="562.0" y="117" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">14</text>
<rect x="582.5" y="80" width="34" height="66" rx="4" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2.4"/>
<text x="599.5" y="117" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="400">15</text>
<path d="M37 52 L37 76" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#bw1-6)"/>
<text x="20" y="44" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="400">header + slot array</text>
<path d="M599 52 L599 76" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#bw1-6)"/>
<text x="620" y="44" text-anchor="end" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="400">new item at 8080</text>
<text x="320" y="182" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">one insert modified the first sector and the last</text>
<text x="320" y="210" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">a power cut can keep one and lose the other</text>
<text x="320" y="238" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">sectors 1 to 14 did not change</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 446" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Slotted page insert, step 6: sector view">
<defs><marker id="bw1-6" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="8" y="18" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">the same page as the drive sees</text>
<text x="8" y="35.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">it: 16 sectors of 512 bytes</text>
<rect x="8" y="130" width="42" height="48" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4" />
<text x="29" y="159" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">0</text>
<rect x="52.7" y="130" width="42" height="48" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="73.7" y="159" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">1</text>
<rect x="97.4" y="130" width="42" height="48" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="118.4" y="159" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">2</text>
<rect x="142.1" y="130" width="42" height="48" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="163.1" y="159" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">3</text>
<rect x="186.8" y="130" width="42" height="48" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="207.8" y="159" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">4</text>
<rect x="231.5" y="130" width="42" height="48" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="252.5" y="159" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">5</text>
<rect x="276.2" y="130" width="42" height="48" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="297.2" y="159" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">6</text>
<rect x="320.9" y="130" width="42" height="48" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="341.9" y="159" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">7</text>
<rect x="8" y="184" width="42" height="48" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="29" y="213" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">8</text>
<rect x="52.7" y="184" width="42" height="48" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="73.7" y="213" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">9</text>
<rect x="97.4" y="184" width="42" height="48" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="118.4" y="213" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">10</text>
<rect x="142.1" y="184" width="42" height="48" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="163.1" y="213" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">11</text>
<rect x="186.8" y="184" width="42" height="48" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="207.8" y="213" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">12</text>
<rect x="231.5" y="184" width="42" height="48" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="252.5" y="213" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">13</text>
<rect x="276.2" y="184" width="42" height="48" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="297.2" y="213" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">14</text>
<rect x="320.9" y="184" width="42" height="48" rx="4" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2.4" />
<text x="341.9" y="213" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">15</text>
<path d="M28 104 L28 126" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#bw1-6)" />
<text x="8" y="96" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">header + slot array</text>
<path d="M344 262 L344 236" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#bw1-6)" />
<text x="364" y="280" text-anchor="end" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">new item at 8080</text>
<text x="186" y="322" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">one insert modified the</text>
<text x="186" y="339.6" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">first sector and the last</text>
<text x="186" y="372" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">a power cut can keep one and lose the other</text>
<text x="186" y="422" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">sectors 1 to 14 did not change</text>
</svg>
:::
:::

:::matrix
| | Before | After inserting 20 |
|---|---|---|
| Slot array (key order) | 10 → 8136, 30 → 8112 | 10 → 8136, **20 → 8080**, 30 → 8112 |
| End of slot array (`pd_lower`) | 32 | 36 |
| Start of item data (`pd_upper`) | 8112 | 8080 |
| Item bytes, back to front | 10 at 8136, 30 at 8112 | 10 at 8136, 30 at 8112, **20 at 8080** |
| Free space (`pd_upper - pd_lower`) | 8080 | 8044 |
:::

No existing item moved; keeping the order cost a shift of one 4-byte slot.

:::math
\text{free} = \text{pd\_upper} - \text{pd\_lower} = 8080 - 36 = 8044
:::

Now look at where the changed bytes are. The header and slot array are in the first 36 bytes. The new item starts at byte 8080. If the drive works in 512-byte sectors, this page is sixteen of them, and one insert modified the first and the last.

:::callout note "Eight bytes to remember: pd_lsn"
The header also carries `pd_lsn`, eight bytes that will matter a great deal. It records how far into the log you have to read to know every change this page contains.
:::

## Two different ways to be half written

A crash can break the tree at two levels, and they need different fixes.

:::grid
:::gitem Across pages
A split changes several pages. Some reach the disk and some do not. The tree loses keys or points at nothing.
:::
:::gitem Within one page
A drive writes sectors, not pages. One page is left half new and half old. This is a torn page.
:::
:::

**Across pages.** A full leaf cannot take another item, so it splits. The database allocates a new page, moves the upper half of the keys into it, links it into the chain of leaves, and adds a separator key to the parent. The diagram shows the pages before and after.

:::mermaid
flowchart TB
  subgraph after["After: L split, R is new"]
    P2["Parent P: new separator"] --> L2["L: 10 to 20"]
    P2 --> R2["R: 30 to 40"]
    P2 --> S2["S: 50 to 80"]
    L2 -. right link .-> R2
    R2 -. right link .-> S2
  end
  subgraph before["Before: leaf L is full"]
    P1["Parent P"] --> L1["L: 10 to 40"]
    P1 --> S1["S: 50 to 80"]
    L1 -. right link .-> S1
  end
:::

If only L reaches the disk, keys 30 and 40 are gone. If only P does, it points at a page full of zeroes. No write order is safe at every intermediate point without extra information. And a full parent splits too, possibly up to a new root.

**Within one page.** Drives transfer sectors, not database pages. A power cut during an 8 KB write can leave some sectors new and others old. This is a torn page. In the insert above, persisting sector 0 without sector 15 leaves a slot pointing at bytes that were never written.

:::diagram "A torn page, both ways round"
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="A torn page: one of the two changed sectors reaches the disk">
<defs><marker id="bw3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="24" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">what the insert intended</text>
<rect x="20.0" y="34" width="34" height="44" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.2"/>
<text x="37.0" y="60" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">new</text>
<rect x="57.5" y="34" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="74.5" y="60" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">1</text>
<rect x="95.0" y="34" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="112.0" y="60" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">2</text>
<rect x="132.5" y="34" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="149.5" y="60" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">3</text>
<rect x="170.0" y="34" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="187.0" y="60" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">4</text>
<rect x="207.5" y="34" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="224.5" y="60" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">5</text>
<rect x="245.0" y="34" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="262.0" y="60" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">6</text>
<rect x="282.5" y="34" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="299.5" y="60" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">7</text>
<rect x="320.0" y="34" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="337.0" y="60" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">8</text>
<rect x="357.5" y="34" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="374.5" y="60" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">9</text>
<rect x="395.0" y="34" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="412.0" y="60" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">10</text>
<rect x="432.5" y="34" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="449.5" y="60" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">11</text>
<rect x="470.0" y="34" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="487.0" y="60" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">12</text>
<rect x="507.5" y="34" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="524.5" y="60" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">13</text>
<rect x="545.0" y="34" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="562.0" y="60" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">14</text>
<rect x="582.5" y="34" width="34" height="44" rx="4" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2.2"/>
<text x="599.5" y="60" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="10.5" font-weight="400">new</text>
<text x="20" y="108" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">torn: header landed, item did not</text>
<rect x="20.0" y="118" width="34" height="44" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.2"/>
<text x="37.0" y="144" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">new</text>
<rect x="57.5" y="118" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="74.5" y="144" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">1</text>
<rect x="95.0" y="118" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="112.0" y="144" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">2</text>
<rect x="132.5" y="118" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="149.5" y="144" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">3</text>
<rect x="170.0" y="118" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="187.0" y="144" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">4</text>
<rect x="207.5" y="118" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="224.5" y="144" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">5</text>
<rect x="245.0" y="118" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="262.0" y="144" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">6</text>
<rect x="282.5" y="118" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="299.5" y="144" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">7</text>
<rect x="320.0" y="118" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="337.0" y="144" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">8</text>
<rect x="357.5" y="118" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="374.5" y="144" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">9</text>
<rect x="395.0" y="118" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="412.0" y="144" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">10</text>
<rect x="432.5" y="118" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="449.5" y="144" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">11</text>
<rect x="470.0" y="118" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="487.0" y="144" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">12</text>
<rect x="507.5" y="118" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="524.5" y="144" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">13</text>
<rect x="545.0" y="118" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="562.0" y="144" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">14</text>
<rect x="582.5" y="118" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="2.2" stroke-dasharray="5 4"/>
<text x="599.5" y="144" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">old</text>
<text x="20" y="192" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">torn the other way: item landed, header did not</text>
<rect x="20.0" y="202" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="2.2" stroke-dasharray="5 4"/>
<text x="37.0" y="228" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">old</text>
<rect x="57.5" y="202" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="74.5" y="228" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">1</text>
<rect x="95.0" y="202" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="112.0" y="228" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">2</text>
<rect x="132.5" y="202" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="149.5" y="228" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">3</text>
<rect x="170.0" y="202" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="187.0" y="228" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">4</text>
<rect x="207.5" y="202" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="224.5" y="228" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">5</text>
<rect x="245.0" y="202" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="262.0" y="228" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">6</text>
<rect x="282.5" y="202" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="299.5" y="228" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">7</text>
<rect x="320.0" y="202" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="337.0" y="228" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">8</text>
<rect x="357.5" y="202" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="374.5" y="228" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">9</text>
<rect x="395.0" y="202" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="412.0" y="228" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">10</text>
<rect x="432.5" y="202" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="449.5" y="228" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">11</text>
<rect x="470.0" y="202" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="487.0" y="228" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">12</text>
<rect x="507.5" y="202" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="524.5" y="228" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">13</text>
<rect x="545.0" y="202" width="34" height="44" rx="4" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="562.0" y="228" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">14</text>
<rect x="582.5" y="202" width="34" height="44" rx="4" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2.2"/>
<text x="599.5" y="228" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="10.5" font-weight="400">new</text>
</svg>
:::

:::callout danger "The part people miss"
A write-ahead log solves the first problem. A plain one does not solve the second, and people often miss that. Before either, we need to know what "written" means.
:::

:::section part 2 · what durable means
:::

## What fsync promises, and what it does not

`write()` copies your bytes into the kernel's page cache and returns. If your process dies now, the kernel still has them and will write them out. If the machine dies, they are gone. So `kill -9` testing tells you nothing about whether you flush correctly.

:::mermaid
flowchart LR
  A["Your process"] -->|"write()"| B["Kernel page cache"]
  B -->|"write-back"| C["Drive write cache"]
  C -->|"flush"| E["Stable media"]
  B -. "process dies: survives" .-> B
  A -. "fsync goes all the way" .-> E
:::

:::tabs
:::tab "The calls"
:::concept dist "write()"
Copies bytes into the page cache and returns. Survives a process crash, not a machine crash.
:::
:::concept rust "fsync"
Writes out the file's modified pages and metadata, including flushing a disk cache if present.
:::
:::concept perf "fdatasync"
Skips metadata that is not needed to read the data back. PostgreSQL uses it for its log by default on Linux.
:::
:::
:::tab "What survives"
:::concept micro "Process dies"
The kernel still has the bytes and will write them out.
:::
:::concept dist "Machine dies"
Unflushed bytes are gone. Only what a sync covered is safe.
:::
:::concept perf "Power dies mid-sync"
Any subset of the pending writes may have landed, in any order.
:::
:::
:::

`fsync` is how you ask for durability. On Linux it writes out the file's modified pages and metadata and, in the words of the man page, "includes writing through or flushing a disk cache if present". `fdatasync` skips metadata that is not needed to read the data back, and PostgreSQL uses it for its log by default on Linux.

The fine print is where databases get hurt.

:::signals
:::signal It is not atomic
If power fails during an fsync, any subset of the pending writes may have landed, in any order. A successful return is a barrier: what came before is durable before anything you do next. It does not make a group of writes all-or-nothing.
:::
:::signal A new file needs its directory synced too
The man page says it directly: syncing a file does not necessarily persist the directory entry that names it. After creating or renaming a file, fsync the directory.
:::
:::signal The hardware has to cooperate
Drives and RAID controllers have volatile write caches, and a flush command is only as good as the device's implementation of it. The PostgreSQL manual warns that many SSDs do not honour cache flushes by default.
:::
:::signal It differs by platform
Apple's fsync man page says the drive may keep the data in its cache and write it out of order, and points to fcntl(F_FULLFSYNC) for stronger guarantees. Rust's File::sync_all and sync_data already use F_FULLFSYNC on Apple targets (I checked the 1.100.1 standard library source).
:::
:::

:::callout danger "A failed fsync may not be retryable"
If write-back fails, Linux can report the error once and mark the dirty pages clean. A second `fsync` then succeeds, having written nothing. PostgreSQL assumed a retry was safe until the February 2019 minor releases. Since then it raises a `PANIC` on a failed data flush and recovers from its log, controlled by `data_sync_retry`, which is off by default. A 2020 study by Rebello and colleagues tested ext4, XFS and Btrfs under PostgreSQL, SQLite, LevelDB, LMDB and Redis, and found none of the applications' failure handling sufficient to rule out data loss or corruption.
:::

Here is that trap, drawn out.

:::mermaid
sequenceDiagram
  participant DB as Database
  participant K as Linux
  participant Disk
  DB->>K: fsync(file)
  K->>Disk: write back dirty pages
  Disk--xK: write fails
  K-->>DB: error (reported once)
  Note over K: dirty pages marked clean
  DB->>K: fsync(file) again
  K-->>DB: success, nothing written
:::

:::callout warn "Treat a failed fsync as a crash"
Do not log it and retry. You no longer know what is on disk. Stop, restart, and rebuild state from the last durable log.
:::

:::timeline
2024 Linux 6.11 — `RWF_ATOMIC` arrives for `pwritev2`.
2020 Rebello and colleagues — no tested application handled fsync failure well enough.
2019 PostgreSQL stops trusting a retry — a failed data flush now raises a `PANIC`.
1992 ARIES — Mohan and colleagues publish steal and no-force recovery.
1981 Lehman and Yao — right links and high keys for concurrent B-trees.
:::

:::section part 3 · the log
:::

## The write-ahead rule

Instead of updating several pages atomically, describe the change in an append-only log and update the pages whenever convenient. There are two ordering rules:

:::callout tip "Rule 1: log before page"
**Before a changed page is written to the data file, the log records for its changes must be durable.** This is what lets you repair or remove a change that reached the data file.
:::

:::callout success "Rule 2: log before acknowledgement"
**Before a commit is acknowledged, the log up to the commit record must be durable.** This is what lets you recreate a change that did not reach the data file.
:::

:::math
\text{write page } P \;\Rightarrow\; \text{flushedLSN} \ge \text{pageLSN}(P)
:::

:::math
\text{acknowledge } T \;\Rightarrow\; \text{flushedLSN} \ge \text{commitLSN}(T)
:::

:::diagram "The two ordering rules"
<svg viewBox="0 0 640 256" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The write-ahead rule: log durable before the page is written">
<defs><marker id="bw4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="20" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="600">MEMORY</text>
<text x="20" y="150" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="600">DISK</text>
<rect x="40" y="32" width="220" height="56" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="150.0" y="56.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">buffer pool</text>
<text x="150.0" y="71.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">changed pages</text>
<rect x="380" y="32" width="220" height="56" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="490.0" y="56.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">log buffer</text>
<text x="490.0" y="71.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">records, in LSN order</text>
<path d="M20 120 L620 120" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="4 4"/>
<rect x="40" y="162" width="220" height="56" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="150.0" y="186.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">data files</text>
<text x="150.0" y="201.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">written whenever</text>
<rect x="380" y="162" width="220" height="56" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="490.0" y="186.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">write-ahead log</text>
<text x="490.0" y="201.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">append only</text>
<path d="M490 90 L490 158" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#bw4)"/>
<text x="502" y="142" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="400">1 · fsync first</text>
<path d="M150 90 L150 158" fill="none" stroke="var(--fnc)" stroke-width="2.2" marker-end="url(#bw4)"/>
<text x="162" y="142" text-anchor="start" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="400">2 · then the page</text>
<path d="M378 190 L264 190" fill="none" stroke="var(--dim)" stroke-width="1.4" stroke-dasharray="4 4" marker-end="url(#bw4)"/>
<text x="321" y="182" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">allows</text>
<text x="320" y="244" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">commit is acknowledged when the log is durable, not the pages</text>
</svg>
:::

Together they free the buffer pool from the transaction. It may write a page holding uncommitted changes (called **steal**), because rule 1 guarantees there is a record of how to undo them. It need not write any page at commit (**no-force**), because rule 2 guarantees there is a record of how to redo them. A commit costs one sequential append and one flush, however many pages were touched, and transactions committing at the same moment can share that flush (group commit).

:::mermaid
sequenceDiagram
  participant A as Client A
  participant B as Client B
  participant W as WAL
  participant P as Data files
  A->>W: append records, commit
  B->>W: append records, commit
  W->>W: one fsync covers both
  W-->>A: committed
  W-->>B: committed
  Note over P: pages written later, after their log
:::

:::aside 🦀 "Ferris on group commit"
One flush, two happy clients. The boat leaves when it leaves, and everyone on the dock gets aboard.
:::

:::grid
:::gitem Steal
The pool may write a page holding uncommitted changes. Needs undo.
:::
:::gitem No-steal
Nothing may be written before commit. No undo needed.
:::
:::gitem Force
Every dirty page is written at commit. No redo needed.
:::
:::gitem No-force
Commit flushes only the log. Needs redo.
:::
:::

:::matrix
| Policy | At commit | Before commit | Recovery needs |
|---|---|---|---|
| no-steal, force | write every dirty page | nothing may be written | neither (but multi-page writes are not atomic) |
| no-steal, no-force | flush log | nothing may be written | redo |
| steal, force | write every dirty page | pages may be written | undo |
| steal, no-force | flush log | pages may be written | redo and undo |
:::

### LSNs make redo safe to repeat

Every log record has a **log sequence number**, in practice its position in the log, so LSNs only increase. When a change is applied to a page, the record's LSN is stored in the page header.

:::math
\text{redo record } r \iff \text{pageLSN} < \text{LSN}(r)
:::

That one field answers two questions. For rule 1: a page with LSN 9000 may not be written until the log is durable up to 9000. For recovery: when replaying record 7000 against a page whose LSN is 9000, the change is already there, so skip it.

The second matters because most log records are not idempotent. "Insert this item at slot 2" applied twice inserts two items. Databases log this way (physical about which page, logical about what happens inside it) because it is compact, and the page LSN is what makes it safe.

:::callout success "A free bonus"
It also means recovery can crash and start again from the top without harm.
:::

A log tail can be torn as well, so every record carries a checksum. Recovery reads until the first record that fails it and treats that point as the end. Anything after it was never acknowledged, provided rule 2 was followed.

:::details "What a torn log tail looks like to recovery"
Each record carries a checksum. The first one that fails it marks the end of the log, whether the bytes are half written or never written.

```text
[ record ok ][ record ok ][ record ok ][ bad checksum ... ]
                                       ^ recovery stops here
```
:::

## Checkpoints: where recovery starts

Without a bound, recovery would replay the log from the day the database was created. A checkpoint establishes a point before which the data files are known to be good, so older log can be recycled.

:::mermaid
flowchart LR
  R["redo point: checkpoint starts"] --> W["dirty pages written gradually"]
  W --> S["checkpoint completes"]
  S --> C["position saved in pg_control"]
  C --> O["older log recycled"]
:::

The simplest version stops all writers, writes every dirty page, syncs and logs a checkpoint record. Nobody wants that stall, so real systems take **fuzzy** checkpoints: writing continues, and the checkpoint records where redo must begin. In PostgreSQL that redo point is where the checkpoint started. The dirty pages are then written out gradually, spread over 90% of the interval by default, and the checkpoint's position is saved in a tiny file called `pg_control` once it completes. A checkpoint starts every 5 minutes or when the log approaches `max_wal_size` (1 GB by default), whichever comes first.

:::stack
checkpoint_timeout | a checkpoint every 5 minutes by default
max_wal_size | or when the log approaches 1 GB
pg_control | tiny file holding the last checkpoint position
fuzzy checkpoint | writing continues while pages are flushed
:::

:::cards
:::card amber "Frequent checkpoints" "buys: short recovery"
- more page writing
Less log to replay after a crash.
:::
:::card blue "Rare checkpoints" "buys: less page writing"
- longer recovery
The reverse trade. More log to replay.
:::
:::

:::section part 4 · recovery
:::

## ARIES in outline

ARIES, published by Mohan and colleagues at IBM in 1992, is the standard description of steal and no-force recovery. It runs three passes over the log.

:::accordion 1 "Analysis" "who was still running?" blue open
:::decision Rebuild two tables
Starting at the last checkpoint, rebuild two tables: transactions that had not finished, and pages that might be dirty.
:::
:::decision The losers
Transactions that had not finished are the losers.
:::
:::decision The dirty page table
Each page carries the LSN of the first change that may be missing from disk.
:::
:::

:::accordion 2 "Redo" "repeat history" teal
:::decision Where to start
At the smallest of those LSNs.
:::
:::decision What to apply
Every change whose LSN is newer than the page's, including changes by losers.
:::
:::decision Repeating history
Put the database exactly as it was at the instant of the crash.
:::
:::

:::accordion 3 "Undo" "roll back the losers" purple
:::decision Order
Newest change first.
:::
:::decision Compensation log records
Each undo writes a CLR that says what was undone and which record of that transaction to undo next.
:::
:::decision CLRs are one-way
They are redone like anything else but never undone.
:::
:::

Work one through by hand. T1 and T2 are transactions, P5, P7 and P9 are pages, and all six records are durable.

:::matrix
| LSN | Record | Page on disk at the crash |
|---|---|---|
| 10 | T1 updates P5: a, 100 → 70 | P5 was written, page LSN 10 |
| 20 | T2 updates P7: b, 40 → 90 | P7 was written, page LSN 20 |
| 30 | T1 updates P9: c, 0 → 30 | P9 never written, page LSN 0 |
| 40 | checkpoint: T1, T2 active; P7 dirty since 20, P9 since 30 | |
| 50 | T1 commit | |
| 60 | T2 updates P5: d, 10 → 20 | |
:::

P7 reached the disk after the checkpoint, so the checkpoint still lists it as dirty.

Now step through all three passes.

:::diagram-sequence
:::step "The crash. P5 was written with LSN 10 and P7 with LSN 20. P9 never reached the disk."
<svg viewBox="0 0 640 266" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="ARIES recovery, step 1">
<defs><marker id="bw2-1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="10" y="20" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">write-ahead log</text>
<rect x="10.0" y="30" width="72" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="46.0" y="48.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">10</text>
<text x="46.0" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">T1 P5</text>
<text x="46.0" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">a 100→70</text>
<rect x="88.5" y="30" width="72" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="124.5" y="48.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">20</text>
<text x="124.5" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">T2 P7</text>
<text x="124.5" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">b 40→90</text>
<rect x="167.0" y="30" width="72" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="203.0" y="48.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">30</text>
<text x="203.0" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">T1 P9</text>
<text x="203.0" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">c 0→30</text>
<rect x="245.5" y="30" width="72" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="281.5" y="48.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">40</text>
<text x="281.5" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">ckpt</text>
<text x="281.5" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">T1 T2</text>
<rect x="324.0" y="30" width="72" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="360.0" y="48.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">50</text>
<text x="360.0" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">T1</text>
<text x="360.0" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">commit</text>
<rect x="402.5" y="30" width="72" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="438.5" y="48.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">60</text>
<text x="438.5" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">T2 P5</text>
<text x="438.5" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">d 10→20</text>
<text x="10" y="118" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">data pages</text>
<rect x="30" y="128" width="160" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="110.0" y="153.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">P5  LSN 10</text>
<text x="110.0" y="168.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">a=70  d=10</text>
<rect x="240" y="128" width="160" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="320.0" y="153.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">P7  LSN 20</text>
<text x="320.0" y="168.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">b=90</text>
<rect x="450" y="128" width="160" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="530.0" y="153.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">P9  LSN 0</text>
<text x="530.0" y="168.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">c=0</text>
<rect x="20" y="200" width="600" height="56" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="34" y="223" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">CRASH</text>
<text x="180" y="223" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">POWER CUT. All six records are durable.</text>
<text x="180" y="243" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">the pages on disk are in three different states</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 406" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="ARIES recovery, step 1">
<defs><marker id="bw2-1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="8" y="18" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">write-ahead log</text>
<rect x="8" y="30" width="182" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="18" y="49" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">10</text>
<text x="50" y="48.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">T1 P5</text>
<text x="182" y="48.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">a 100→70</text>
<rect x="8" y="63" width="182" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="18" y="82" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">20</text>
<text x="50" y="81.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">T2 P7</text>
<text x="182" y="81.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">b 40→90</text>
<rect x="8" y="96" width="182" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="18" y="115" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">30</text>
<text x="50" y="114.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">T1 P9</text>
<text x="182" y="114.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">c 0→30</text>
<rect x="8" y="129" width="182" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="18" y="148" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">40</text>
<text x="50" y="147.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">ckpt</text>
<text x="182" y="147.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">T1 T2</text>
<rect x="8" y="162" width="182" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="18" y="181" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">50</text>
<text x="50" y="180.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">T1</text>
<text x="182" y="180.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">commit</text>
<rect x="8" y="195" width="182" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="18" y="214" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">60</text>
<text x="50" y="213.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">T2 P5</text>
<text x="182" y="213.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">d 10→20</text>
<text x="238" y="18" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">data pages</text>
<rect x="238" y="30" width="126" height="66" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="301" y="58" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">P5  LSN 10</text>
<text x="301" y="78" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">a=70  d=10</text>
<rect x="238" y="126" width="126" height="66" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="301" y="154" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">P7  LSN 20</text>
<text x="301" y="174" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">b=90</text>
<rect x="238" y="222" width="126" height="66" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="301" y="250" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">P9  LSN 0</text>
<text x="301" y="270" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">c=0</text>
<rect x="8" y="304" width="356" height="92" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="20" y="326" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">CRASH</text>
<text x="20" y="349" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">POWER CUT. All six records are durable.</text>
<text x="20" y="369" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">the pages on disk are in</text>
<text x="20" y="386.6" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">three different states</text>
</svg>
:::
:::step "Analysis starts at the checkpoint, record 40. T1 commits at 50, so only T2 is a loser. P5 joins the dirty table at 60."
<svg viewBox="0 0 640 266" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="ARIES recovery, step 2">
<defs><marker id="bw2-2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="10" y="20" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">write-ahead log</text>
<rect x="10.0" y="30" width="72" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="46.0" y="48.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">10</text>
<text x="46.0" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">T1 P5</text>
<text x="46.0" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">a 100→70</text>
<rect x="88.5" y="30" width="72" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="124.5" y="48.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">20</text>
<text x="124.5" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">T2 P7</text>
<text x="124.5" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">b 40→90</text>
<rect x="167.0" y="30" width="72" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="203.0" y="48.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">30</text>
<text x="203.0" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">T1 P9</text>
<text x="203.0" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">c 0→30</text>
<rect x="245.5" y="30" width="72" height="58" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4"/>
<text x="281.5" y="48.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">40</text>
<text x="281.5" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">ckpt</text>
<text x="281.5" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">T1 T2</text>
<rect x="324.0" y="30" width="72" height="58" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4"/>
<text x="360.0" y="48.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">50</text>
<text x="360.0" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">T1</text>
<text x="360.0" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">commit</text>
<rect x="402.5" y="30" width="72" height="58" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4"/>
<text x="438.5" y="48.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">60</text>
<text x="438.5" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">T2 P5</text>
<text x="438.5" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">d 10→20</text>
<text x="10" y="118" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">data pages</text>
<rect x="30" y="128" width="160" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="110.0" y="153.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">P5  LSN 10</text>
<text x="110.0" y="168.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">a=70  d=10</text>
<rect x="240" y="128" width="160" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="320.0" y="153.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">P7  LSN 20</text>
<text x="320.0" y="168.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">b=90</text>
<rect x="450" y="128" width="160" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="530.0" y="153.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">P9  LSN 0</text>
<text x="530.0" y="168.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">c=0</text>
<rect x="20" y="200" width="600" height="56" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="34" y="223" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">1 · ANALYSIS</text>
<text x="180" y="223" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">losers: T2</text>
<text x="180" y="243" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">dirty: P7 since 20, P9 since 30, P5 since 60</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 406" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="ARIES recovery, step 2">
<defs><marker id="bw2-2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="8" y="18" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">write-ahead log</text>
<rect x="8" y="30" width="182" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="18" y="49" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">10</text>
<text x="50" y="48.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">T1 P5</text>
<text x="182" y="48.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">a 100→70</text>
<rect x="8" y="63" width="182" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="18" y="82" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">20</text>
<text x="50" y="81.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">T2 P7</text>
<text x="182" y="81.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">b 40→90</text>
<rect x="8" y="96" width="182" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="18" y="115" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">30</text>
<text x="50" y="114.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">T1 P9</text>
<text x="182" y="114.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">c 0→30</text>
<rect x="8" y="129" width="182" height="28" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4" />
<text x="18" y="148" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">40</text>
<text x="50" y="147.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">ckpt</text>
<text x="182" y="147.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">T1 T2</text>
<rect x="8" y="162" width="182" height="28" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4" />
<text x="18" y="181" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">50</text>
<text x="50" y="180.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">T1</text>
<text x="182" y="180.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">commit</text>
<rect x="8" y="195" width="182" height="28" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4" />
<text x="18" y="214" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">60</text>
<text x="50" y="213.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">T2 P5</text>
<text x="182" y="213.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">d 10→20</text>
<text x="238" y="18" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">data pages</text>
<rect x="238" y="30" width="126" height="66" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="301" y="58" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">P5  LSN 10</text>
<text x="301" y="78" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">a=70  d=10</text>
<rect x="238" y="126" width="126" height="66" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="301" y="154" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">P7  LSN 20</text>
<text x="301" y="174" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">b=90</text>
<rect x="238" y="222" width="126" height="66" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="301" y="250" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">P9  LSN 0</text>
<text x="301" y="270" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">c=0</text>
<rect x="8" y="304" width="356" height="92" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="20" y="326" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">1 · ANALYSIS</text>
<text x="20" y="349" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">losers: T2</text>
<text x="20" y="369" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">dirty: P7 at 20, P9 at 30, P5 at 60</text>
</svg>
:::
:::step "Redo starts at the smallest LSN in the dirty table, 20, which is before the checkpoint. P7 already has it."
<svg viewBox="0 0 640 266" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="ARIES recovery, step 3">
<defs><marker id="bw2-3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="10" y="20" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">write-ahead log</text>
<rect x="10.0" y="30" width="72" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="46.0" y="48.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">10</text>
<text x="46.0" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">T1 P5</text>
<text x="46.0" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">a 100→70</text>
<rect x="88.5" y="30" width="72" height="58" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4"/>
<text x="124.5" y="48.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">20</text>
<text x="124.5" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">T2 P7</text>
<text x="124.5" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">b 40→90</text>
<rect x="167.0" y="30" width="72" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="203.0" y="48.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">30</text>
<text x="203.0" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">T1 P9</text>
<text x="203.0" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">c 0→30</text>
<rect x="245.5" y="30" width="72" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="281.5" y="48.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">40</text>
<text x="281.5" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">ckpt</text>
<text x="281.5" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">T1 T2</text>
<rect x="324.0" y="30" width="72" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="360.0" y="48.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">50</text>
<text x="360.0" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">T1</text>
<text x="360.0" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">commit</text>
<rect x="402.5" y="30" width="72" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="438.5" y="48.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">60</text>
<text x="438.5" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">T2 P5</text>
<text x="438.5" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">d 10→20</text>
<text x="10" y="118" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">data pages</text>
<rect x="30" y="128" width="160" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="110.0" y="153.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">P5  LSN 10</text>
<text x="110.0" y="168.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">a=70  d=10</text>
<rect x="240" y="128" width="160" height="58" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2.4"/>
<text x="320.0" y="153.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">P7  LSN 20</text>
<text x="320.0" y="168.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">b=90</text>
<rect x="450" y="128" width="160" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="530.0" y="153.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">P9  LSN 0</text>
<text x="530.0" y="168.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">c=0</text>
<rect x="20" y="200" width="600" height="56" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="34" y="223" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">2 · REDO</text>
<text x="180" y="223" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">redo 20: page LSN 20 is not older than 20</text>
<text x="180" y="243" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">SKIP, the change is already there</text>
<path d="M124.5 90 L320 125" fill="none" stroke="var(--fnc)" stroke-width="1.8" marker-end="url(#bw2-3)"/>
</svg>
<svg data-for="phone" viewBox="0 0 372 406" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="ARIES recovery, step 3">
<defs><marker id="bw2-3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="8" y="18" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">write-ahead log</text>
<rect x="8" y="30" width="182" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="18" y="49" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">10</text>
<text x="50" y="48.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">T1 P5</text>
<text x="182" y="48.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">a 100→70</text>
<rect x="8" y="63" width="182" height="28" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4" />
<text x="18" y="82" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">20</text>
<text x="50" y="81.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">T2 P7</text>
<text x="182" y="81.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">b 40→90</text>
<rect x="8" y="96" width="182" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="18" y="115" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">30</text>
<text x="50" y="114.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">T1 P9</text>
<text x="182" y="114.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">c 0→30</text>
<rect x="8" y="129" width="182" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="18" y="148" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">40</text>
<text x="50" y="147.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">ckpt</text>
<text x="182" y="147.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">T1 T2</text>
<rect x="8" y="162" width="182" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="18" y="181" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">50</text>
<text x="50" y="180.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">T1</text>
<text x="182" y="180.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">commit</text>
<rect x="8" y="195" width="182" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="18" y="214" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">60</text>
<text x="50" y="213.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">T2 P5</text>
<text x="182" y="213.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">d 10→20</text>
<text x="238" y="18" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">data pages</text>
<rect x="238" y="30" width="126" height="66" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="301" y="58" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">P5  LSN 10</text>
<text x="301" y="78" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">a=70  d=10</text>
<rect x="238" y="126" width="126" height="66" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2.4" />
<text x="301" y="154" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">P7  LSN 20</text>
<text x="301" y="174" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">b=90</text>
<rect x="238" y="222" width="126" height="66" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="301" y="250" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">P9  LSN 0</text>
<text x="301" y="270" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">c=0</text>
<rect x="8" y="304" width="356" height="92" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="20" y="326" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">2 · REDO</text>
<text x="20" y="349" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">redo 20: page LSN 20 is not older than 20</text>
<text x="20" y="369" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">SKIP, the change is already there</text>
<path d="M192 77 C216 77 210 159 234 159" fill="none" stroke="var(--fnc)" stroke-width="1.8" marker-end="url(#bw2-3)" />
</svg>
:::
:::step "Record 30: P9 still has LSN 0, so the change is applied and the page takes LSN 30."
<svg viewBox="0 0 640 266" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="ARIES recovery, step 4">
<defs><marker id="bw2-4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="10" y="20" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">write-ahead log</text>
<rect x="10.0" y="30" width="72" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="46.0" y="48.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">10</text>
<text x="46.0" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">T1 P5</text>
<text x="46.0" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">a 100→70</text>
<rect x="88.5" y="30" width="72" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="124.5" y="48.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">20</text>
<text x="124.5" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">T2 P7</text>
<text x="124.5" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">b 40→90</text>
<rect x="167.0" y="30" width="72" height="58" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4"/>
<text x="203.0" y="48.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">30</text>
<text x="203.0" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">T1 P9</text>
<text x="203.0" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">c 0→30</text>
<rect x="245.5" y="30" width="72" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="281.5" y="48.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">40</text>
<text x="281.5" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">ckpt</text>
<text x="281.5" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">T1 T2</text>
<rect x="324.0" y="30" width="72" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="360.0" y="48.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">50</text>
<text x="360.0" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">T1</text>
<text x="360.0" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">commit</text>
<rect x="402.5" y="30" width="72" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="438.5" y="48.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">60</text>
<text x="438.5" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">T2 P5</text>
<text x="438.5" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">d 10→20</text>
<text x="10" y="118" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">data pages</text>
<rect x="30" y="128" width="160" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="110.0" y="153.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">P5  LSN 10</text>
<text x="110.0" y="168.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">a=70  d=10</text>
<rect x="240" y="128" width="160" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="320.0" y="153.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">P7  LSN 20</text>
<text x="320.0" y="168.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">b=90</text>
<rect x="450" y="128" width="160" height="58" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2.4"/>
<text x="530.0" y="153.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">P9  LSN 30</text>
<text x="530.0" y="168.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">c=30</text>
<rect x="20" y="200" width="600" height="56" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="34" y="223" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">2 · REDO</text>
<text x="180" y="223" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">redo 30: page LSN 0 is older than 30</text>
<text x="180" y="243" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">APPLY c = 30</text>
<path d="M203.0 90 L530 125" fill="none" stroke="var(--fnc)" stroke-width="1.8" marker-end="url(#bw2-4)"/>
</svg>
<svg data-for="phone" viewBox="0 0 372 406" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="ARIES recovery, step 4">
<defs><marker id="bw2-4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="8" y="18" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">write-ahead log</text>
<rect x="8" y="30" width="182" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="18" y="49" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">10</text>
<text x="50" y="48.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">T1 P5</text>
<text x="182" y="48.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">a 100→70</text>
<rect x="8" y="63" width="182" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="18" y="82" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">20</text>
<text x="50" y="81.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">T2 P7</text>
<text x="182" y="81.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">b 40→90</text>
<rect x="8" y="96" width="182" height="28" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4" />
<text x="18" y="115" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">30</text>
<text x="50" y="114.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">T1 P9</text>
<text x="182" y="114.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">c 0→30</text>
<rect x="8" y="129" width="182" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="18" y="148" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">40</text>
<text x="50" y="147.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">ckpt</text>
<text x="182" y="147.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">T1 T2</text>
<rect x="8" y="162" width="182" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="18" y="181" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">50</text>
<text x="50" y="180.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">T1</text>
<text x="182" y="180.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">commit</text>
<rect x="8" y="195" width="182" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="18" y="214" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">60</text>
<text x="50" y="213.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">T2 P5</text>
<text x="182" y="213.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">d 10→20</text>
<text x="238" y="18" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">data pages</text>
<rect x="238" y="30" width="126" height="66" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="301" y="58" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">P5  LSN 10</text>
<text x="301" y="78" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">a=70  d=10</text>
<rect x="238" y="126" width="126" height="66" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="301" y="154" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">P7  LSN 20</text>
<text x="301" y="174" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">b=90</text>
<rect x="238" y="222" width="126" height="66" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2.4" />
<text x="301" y="250" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">P9  LSN 30</text>
<text x="301" y="270" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">c=30</text>
<rect x="8" y="304" width="356" height="92" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="20" y="326" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">2 · REDO</text>
<text x="20" y="349" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">redo 30: page LSN 0 is older than 30</text>
<text x="20" y="369" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">APPLY c = 30</text>
<path d="M192 110 C216 110 210 255 234 255" fill="none" stroke="var(--fnc)" stroke-width="1.8" marker-end="url(#bw2-4)" />
</svg>
:::
:::step "Record 60 belongs to a loser and is redone anyway. ARIES calls this repeating history."
<svg viewBox="0 0 640 266" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="ARIES recovery, step 5">
<defs><marker id="bw2-5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="10" y="20" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">write-ahead log</text>
<rect x="10.0" y="30" width="72" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="46.0" y="48.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">10</text>
<text x="46.0" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">T1 P5</text>
<text x="46.0" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">a 100→70</text>
<rect x="88.5" y="30" width="72" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="124.5" y="48.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">20</text>
<text x="124.5" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">T2 P7</text>
<text x="124.5" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">b 40→90</text>
<rect x="167.0" y="30" width="72" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="203.0" y="48.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">30</text>
<text x="203.0" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">T1 P9</text>
<text x="203.0" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">c 0→30</text>
<rect x="245.5" y="30" width="72" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="281.5" y="48.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">40</text>
<text x="281.5" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">ckpt</text>
<text x="281.5" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">T1 T2</text>
<rect x="324.0" y="30" width="72" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="360.0" y="48.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">50</text>
<text x="360.0" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">T1</text>
<text x="360.0" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">commit</text>
<rect x="402.5" y="30" width="72" height="58" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4"/>
<text x="438.5" y="48.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">60</text>
<text x="438.5" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">T2 P5</text>
<text x="438.5" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">d 10→20</text>
<text x="10" y="118" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">data pages</text>
<rect x="30" y="128" width="160" height="58" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2.4"/>
<text x="110.0" y="153.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">P5  LSN 60</text>
<text x="110.0" y="168.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">a=70  d=20</text>
<rect x="240" y="128" width="160" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="320.0" y="153.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">P7  LSN 20</text>
<text x="320.0" y="168.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">b=90</text>
<rect x="450" y="128" width="160" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="530.0" y="153.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">P9  LSN 30</text>
<text x="530.0" y="168.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">c=30</text>
<rect x="20" y="200" width="600" height="56" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="34" y="223" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">2 · REDO</text>
<text x="180" y="223" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">redo 60: page LSN 10 is older than 60</text>
<text x="180" y="243" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">APPLY d = 20, history is now repeated</text>
<path d="M438.5 90 L110 125" fill="none" stroke="var(--fnc)" stroke-width="1.8" marker-end="url(#bw2-5)"/>
</svg>
<svg data-for="phone" viewBox="0 0 372 406" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="ARIES recovery, step 5">
<defs><marker id="bw2-5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="8" y="18" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">write-ahead log</text>
<rect x="8" y="30" width="182" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="18" y="49" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">10</text>
<text x="50" y="48.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">T1 P5</text>
<text x="182" y="48.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">a 100→70</text>
<rect x="8" y="63" width="182" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="18" y="82" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">20</text>
<text x="50" y="81.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">T2 P7</text>
<text x="182" y="81.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">b 40→90</text>
<rect x="8" y="96" width="182" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="18" y="115" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">30</text>
<text x="50" y="114.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">T1 P9</text>
<text x="182" y="114.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">c 0→30</text>
<rect x="8" y="129" width="182" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="18" y="148" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">40</text>
<text x="50" y="147.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">ckpt</text>
<text x="182" y="147.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">T1 T2</text>
<rect x="8" y="162" width="182" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="18" y="181" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">50</text>
<text x="50" y="180.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">T1</text>
<text x="182" y="180.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">commit</text>
<rect x="8" y="195" width="182" height="28" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4" />
<text x="18" y="214" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">60</text>
<text x="50" y="213.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">T2 P5</text>
<text x="182" y="213.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">d 10→20</text>
<text x="238" y="18" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">data pages</text>
<rect x="238" y="30" width="126" height="66" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2.4" />
<text x="301" y="58" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">P5  LSN 60</text>
<text x="301" y="78" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">a=70  d=20</text>
<rect x="238" y="126" width="126" height="66" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="301" y="154" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">P7  LSN 20</text>
<text x="301" y="174" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">b=90</text>
<rect x="238" y="222" width="126" height="66" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="301" y="250" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">P9  LSN 30</text>
<text x="301" y="270" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">c=30</text>
<rect x="8" y="304" width="356" height="92" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="20" y="326" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">2 · REDO</text>
<text x="20" y="349" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">redo 60: page LSN 10 is older than 60</text>
<text x="20" y="369" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">APPLY d = 20, history is now repeated</text>
<path d="M192 209 C216 209 210 63 234 63" fill="none" stroke="var(--fnc)" stroke-width="1.8" marker-end="url(#bw2-5)" />
</svg>
:::
:::step "Undo goes newest first. Record 60 is rolled back, and a compensation log record says so."
<svg viewBox="0 0 640 266" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="ARIES recovery, step 6">
<defs><marker id="bw2-6" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="10" y="20" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">write-ahead log</text>
<rect x="10.0" y="30" width="72" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="46.0" y="48.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">10</text>
<text x="46.0" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">T1 P5</text>
<text x="46.0" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">a 100→70</text>
<rect x="88.5" y="30" width="72" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="124.5" y="48.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">20</text>
<text x="124.5" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">T2 P7</text>
<text x="124.5" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">b 40→90</text>
<rect x="167.0" y="30" width="72" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="203.0" y="48.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">30</text>
<text x="203.0" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">T1 P9</text>
<text x="203.0" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">c 0→30</text>
<rect x="245.5" y="30" width="72" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="281.5" y="48.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">40</text>
<text x="281.5" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">ckpt</text>
<text x="281.5" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">T1 T2</text>
<rect x="324.0" y="30" width="72" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="360.0" y="48.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">50</text>
<text x="360.0" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">T1</text>
<text x="360.0" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">commit</text>
<rect x="402.5" y="30" width="72" height="58" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4"/>
<text x="438.5" y="48.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">60</text>
<text x="438.5" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">T2 P5</text>
<text x="438.5" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">d 10→20</text>
<rect x="481.0" y="30" width="72" height="58" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4"/>
<text x="517.0" y="48.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">70</text>
<text x="517.0" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">CLR d</text>
<text x="517.0" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">next 20</text>
<text x="10" y="118" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">data pages</text>
<rect x="30" y="128" width="160" height="58" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2.4"/>
<text x="110.0" y="153.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">P5  LSN 70</text>
<text x="110.0" y="168.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">a=70  d=10</text>
<rect x="240" y="128" width="160" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="320.0" y="153.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">P7  LSN 20</text>
<text x="320.0" y="168.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">b=90</text>
<rect x="450" y="128" width="160" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="530.0" y="153.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">P9  LSN 30</text>
<text x="530.0" y="168.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">c=30</text>
<rect x="20" y="200" width="600" height="56" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="34" y="223" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">3 · UNDO</text>
<text x="180" y="223" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">undo 60: put d back to 10</text>
<text x="180" y="243" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">log CLR 70: next to undo is 20</text>
<path d="M517.0 90 L110 125" fill="none" stroke="var(--fnc)" stroke-width="1.8" marker-end="url(#bw2-6)"/>
</svg>
<svg data-for="phone" viewBox="0 0 372 406" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="ARIES recovery, step 6">
<defs><marker id="bw2-6" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="8" y="18" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">write-ahead log</text>
<rect x="8" y="30" width="182" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="18" y="49" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">10</text>
<text x="50" y="48.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">T1 P5</text>
<text x="182" y="48.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">a 100→70</text>
<rect x="8" y="63" width="182" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="18" y="82" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">20</text>
<text x="50" y="81.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">T2 P7</text>
<text x="182" y="81.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">b 40→90</text>
<rect x="8" y="96" width="182" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="18" y="115" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">30</text>
<text x="50" y="114.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">T1 P9</text>
<text x="182" y="114.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">c 0→30</text>
<rect x="8" y="129" width="182" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="18" y="148" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">40</text>
<text x="50" y="147.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">ckpt</text>
<text x="182" y="147.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">T1 T2</text>
<rect x="8" y="162" width="182" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="18" y="181" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">50</text>
<text x="50" y="180.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">T1</text>
<text x="182" y="180.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">commit</text>
<rect x="8" y="195" width="182" height="28" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4" />
<text x="18" y="214" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">60</text>
<text x="50" y="213.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">T2 P5</text>
<text x="182" y="213.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">d 10→20</text>
<rect x="8" y="228" width="182" height="28" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4" />
<text x="18" y="247" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">70</text>
<text x="50" y="246.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">CLR d</text>
<text x="182" y="246.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">next 20</text>
<text x="238" y="18" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">data pages</text>
<rect x="238" y="30" width="126" height="66" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2.4" />
<text x="301" y="58" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">P5  LSN 70</text>
<text x="301" y="78" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">a=70  d=10</text>
<rect x="238" y="126" width="126" height="66" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="301" y="154" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">P7  LSN 20</text>
<text x="301" y="174" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">b=90</text>
<rect x="238" y="222" width="126" height="66" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="301" y="250" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">P9  LSN 30</text>
<text x="301" y="270" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">c=30</text>
<rect x="8" y="304" width="356" height="92" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="20" y="326" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">3 · UNDO</text>
<text x="20" y="349" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">undo 60: put d back to 10</text>
<text x="20" y="369" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">log CLR 70: next to undo is 20</text>
<path d="M192 242 C216 242 210 63 234 63" fill="none" stroke="var(--fnc)" stroke-width="1.8" marker-end="url(#bw2-6)" />
</svg>
:::
:::step "Record 20 is rolled back and CLR 80 closes T2. A crash now would redo the CLRs and never undo them."
<svg viewBox="0 0 640 266" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="ARIES recovery, step 7">
<defs><marker id="bw2-7" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="10" y="20" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">write-ahead log</text>
<rect x="10.0" y="30" width="72" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="46.0" y="48.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">10</text>
<text x="46.0" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">T1 P5</text>
<text x="46.0" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">a 100→70</text>
<rect x="88.5" y="30" width="72" height="58" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4"/>
<text x="124.5" y="48.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">20</text>
<text x="124.5" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">T2 P7</text>
<text x="124.5" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">b 40→90</text>
<rect x="167.0" y="30" width="72" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="203.0" y="48.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">30</text>
<text x="203.0" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">T1 P9</text>
<text x="203.0" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">c 0→30</text>
<rect x="245.5" y="30" width="72" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="281.5" y="48.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">40</text>
<text x="281.5" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">ckpt</text>
<text x="281.5" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">T1 T2</text>
<rect x="324.0" y="30" width="72" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="360.0" y="48.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">50</text>
<text x="360.0" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">T1</text>
<text x="360.0" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">commit</text>
<rect x="402.5" y="30" width="72" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="438.5" y="48.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">60</text>
<text x="438.5" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">T2 P5</text>
<text x="438.5" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">d 10→20</text>
<rect x="481.0" y="30" width="72" height="58" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="517.0" y="48.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">70</text>
<text x="517.0" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">CLR d</text>
<text x="517.0" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">next 20</text>
<rect x="559.5" y="30" width="72" height="58" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4"/>
<text x="595.5" y="48.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">80</text>
<text x="595.5" y="63.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">CLR b</text>
<text x="595.5" y="78.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">done</text>
<text x="10" y="118" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">data pages</text>
<rect x="30" y="128" width="160" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="110.0" y="153.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">P5  LSN 70</text>
<text x="110.0" y="168.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">a=70  d=10</text>
<rect x="240" y="128" width="160" height="58" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2.4"/>
<text x="320.0" y="153.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">P7  LSN 80</text>
<text x="320.0" y="168.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">b=40</text>
<rect x="450" y="128" width="160" height="58" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="530.0" y="153.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">P9  LSN 30</text>
<text x="530.0" y="168.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">c=30</text>
<rect x="20" y="200" width="600" height="56" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="34" y="223" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">3 · UNDO</text>
<text x="180" y="223" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">undo 20: put b back to 40</text>
<text x="180" y="243" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">log CLR 80: nothing left to undo</text>
<path d="M124.5 90 L320 125" fill="none" stroke="var(--fnc)" stroke-width="1.8" marker-end="url(#bw2-7)"/>
</svg>
<svg data-for="phone" viewBox="0 0 372 406" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="ARIES recovery, step 7">
<defs><marker id="bw2-7" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="8" y="18" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">write-ahead log</text>
<rect x="8" y="30" width="182" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="18" y="49" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">10</text>
<text x="50" y="48.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">T1 P5</text>
<text x="182" y="48.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">a 100→70</text>
<rect x="8" y="63" width="182" height="28" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4" />
<text x="18" y="82" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">20</text>
<text x="50" y="81.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">T2 P7</text>
<text x="182" y="81.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">b 40→90</text>
<rect x="8" y="96" width="182" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="18" y="115" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">30</text>
<text x="50" y="114.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">T1 P9</text>
<text x="182" y="114.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">c 0→30</text>
<rect x="8" y="129" width="182" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="18" y="148" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">40</text>
<text x="50" y="147.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">ckpt</text>
<text x="182" y="147.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">T1 T2</text>
<rect x="8" y="162" width="182" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="18" y="181" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">50</text>
<text x="50" y="180.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">T1</text>
<text x="182" y="180.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">commit</text>
<rect x="8" y="195" width="182" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="18" y="214" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">60</text>
<text x="50" y="213.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">T2 P5</text>
<text x="182" y="213.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">d 10→20</text>
<rect x="8" y="228" width="182" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="18" y="247" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">70</text>
<text x="50" y="246.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">CLR d</text>
<text x="182" y="246.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">next 20</text>
<rect x="8" y="261" width="182" height="28" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4" />
<text x="18" y="280" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">80</text>
<text x="50" y="279.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">CLR b</text>
<text x="182" y="279.5" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">done</text>
<text x="238" y="18" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">data pages</text>
<rect x="238" y="30" width="126" height="66" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="301" y="58" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">P5  LSN 70</text>
<text x="301" y="78" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">a=70  d=10</text>
<rect x="238" y="126" width="126" height="66" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2.4" />
<text x="301" y="154" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">P7  LSN 80</text>
<text x="301" y="174" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">b=40</text>
<rect x="238" y="222" width="126" height="66" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="301" y="250" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">P9  LSN 30</text>
<text x="301" y="270" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">c=30</text>
<rect x="8" y="304" width="356" height="92" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="20" y="326" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">3 · UNDO</text>
<text x="20" y="349" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">undo 20: put b back to 40</text>
<text x="20" y="369" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">log CLR 80: nothing left to undo</text>
<path d="M192 77 C216 77 210 159 234 159" fill="none" stroke="var(--fnc)" stroke-width="1.8" marker-end="url(#bw2-7)" />
</svg>
:::
:::

:::details "The same walkthrough in words"
**Analysis** starts at 40. T1 commits at 50, so only T2 is a loser. P5 joins the dirty table at 60. The smallest LSN in the table is 20, so redo starts before the checkpoint.

**Redo.** At 20, P7 already has LSN 20, so skip. At 30, P9 has LSN 0, so apply `c = 30`. At 60, P5 has LSN 10, so apply `d = 20`. Record 10 is never looked at.

**Undo.** T2 has records 60 and 20. Undo 60: set `d` back to 10 and log CLR 70, "next to undo: 20". Undo 20: set `b` back to 40 and log CLR 80, "nothing left".
:::

:::callout info "Crash during recovery"
Suppose the machine dies again after CLR 70 is durable. The next recovery redoes history including the CLR, sees "next to undo: 20", and carries on from there. It never undoes an undo, so repeated crashes cannot make the rollback grow.
:::

The two big open source engines do not run the textbook the same way.

:::tabs
:::tab "PostgreSQL"
:::concept dist "Redo only"
PostgreSQL differs: its crash recovery only redoes.
:::
:::concept micro "MVCC does the rest"
An update creates a new row version instead of overwriting the old one, and a transaction with no commit record is presumed aborted, so its versions are simply invisible.
:::
:::concept perf "Vacuum later"
There is nothing to roll back, only dead rows for vacuum to remove later.
:::
:::
:::tab "InnoDB"
:::concept dist "Updates in place"
InnoDB updates rows in place and keeps undo logs.
:::
:::concept micro "Rollback after redo"
After redo it rolls back incomplete transactions in the background.
:::
:::concept perf "Open for business"
It accepts connections while that rollback runs.
:::
:::
:::

:::section part 5 · torn pages
:::

## Torn pages: the thing redo cannot fix

Go back to the torn insert. Sector 0 has the new header, including the new `pd_lsn`. Sector 15 does not have the new item. Redo reads the page, sees that its LSN says the insert is already there, and skips it. 

:::quote
The log was complete and correct, and the page is still corrupt.
:::

The reverse tear (new item, old header) is not safe either. Redo would apply a logical "insert at slot 2" to a page in a state the record never expected. A small record assumes it is applied to an intact earlier version of the page. So you need an intact copy somewhere.

:::callout warn "The rule"
A small record assumes it is applied to an intact earlier version of the page. No intact copy, no redo.
:::

### PostgreSQL: full page writes

With `full_page_writes` on (the default), the first change to a page after a checkpoint logs the **entire page** instead of a small delta. Replay restores that image without looking at the LSN on disk, then applies later records on top. Whatever state the data file's copy is in stops mattering. The log record's CRC vouches for the image.

:::mermaid
sequenceDiagram
  participant B as Buffer pool
  participant W as WAL
  participant F as Data file
  Note over B: first change since checkpoint
  B->>W: whole page image
  B->>W: later changes as small records
  W->>W: fsync
  B--xF: page write torn by power cut
  W-->>F: replay restores image, then applies later records
:::

Only the first change needs it. Any page that could have been mid-write when the power failed has changed since the redo point of the last completed checkpoint, so its image is in the part of the log being replayed.

The cost is log volume. A change that would take some tens of bytes now takes up to 8 KB (the unused gap in the middle of the page is left out). Right after each checkpoint, when every page's first touch is fresh, log traffic jumps. Two settings help: checkpoint less often, and `wal_compression` (off by default) to compress the images with `pglz`, `lz4` or `zstd`.

Data page checksums, on by default in current versions, detect a torn page. They do not repair it. The full page image does.

:::aside 🔍 "Detect vs repair"
A checksum is a smoke alarm. It tells you the page is bad. It does not bring the page back.
:::

### InnoDB: the doublewrite buffer

InnoDB takes the copy at flush time instead of at modification time. Before writing pages to their real positions, it writes them to a separate doublewrite area and syncs that. Only then does it write them in place. If a crash tears a page in the data file, recovery finds the good copy in the doublewrite files, restores it, and applies the redo log. If the crash tears the doublewrite copy, the original page has not been touched yet.

:::mermaid
flowchart TB
  P["dirty pages in buffer pool"] --> D["1 · write to doublewrite files"]
  D --> S["2 · fsync"]
  S --> H["3 · write pages in place"]
  H -. "torn in place" .-> R["recovery copies the good page back, then redo"]
  D -. "torn copy" .-> O["original page untouched"]
:::

Every page is written twice, but the manual notes this does not double the I/O operations, because the doublewrite copies go out as one large sequential write with a single `fsync`.

:::matrix
| | PostgreSQL full page writes | InnoDB doublewrite |
|---|---|---|
| Copy lives in | the WAL | separate doublewrite files |
| Taken | first change after each checkpoint | each time a page is flushed |
| Extra cost | WAL volume, spiking after checkpoints | a second write of every flushed page |
| Also carried to replicas and archives | yes, it is part of the WAL | no |
| Turn off | `full_page_writes = off` | `innodb_doublewrite = OFF` |
:::

:::callout danger "Do not switch these off on faith"
Either is safe to turn off only if storage cannot tear a page. Some can promise that. PostgreSQL's manual names ZFS, which never overwrites in place. Linux 6.11 added an `RWF_ATOMIC` flag to `pwritev2` that asks for an all-or-nothing write, within size and alignment limits that the file system and device report. Verify it for your exact stack rather than assuming it because the drive is new.
:::

:::section part 6 · splits
:::

## Splits, again

The log can give multi-page atomicity. Is a split then one atomic step or several?

:::cards
:::card blue "ARIES" "uses: a nested top action"
- dummy CLR
A later rollback jumps over the finished split.
:::
:::card teal "InnoDB" "uses: a mini-transaction"
- end marker
Recovery applies the group only if it is complete.
:::
:::card purple "PostgreSQL" "uses: two records"
- right link
- high key
The state between them is a valid tree.
:::
:::

A split must not be undone just because the transaction that triggered it rolls back, since other transactions may already have inserted into the new page. ARIES handles this with a **nested top action**: once the structural change is complete, a dummy CLR makes a later rollback jump over it. A crash part way through it still undoes it.

InnoDB wraps a structural change in a **mini-transaction**: its redo records form a group closed by an end marker, and recovery applies the group only if it is complete.

PostgreSQL logs a split as two records. The first covers the split level: L, the new page R, and the old neighbour's left link. The second adds R's separator to the parent. A crash can land between them, leaving R with no pointer from above. That is still a correct tree, because PostgreSQL uses Lehman and Yao's design: each page has a right link and a **high key** bounding what it may contain. A search that arrives at L for a key above L's high key just follows the link to R. L is flagged `INCOMPLETE_SPLIT`, and the next insert that comes across the flag adds the missing parent entry.

:::diagram "The split between its two records is still searchable"
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="A PostgreSQL B-tree split between its two log records">
<defs><marker id="bw5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="220" y="16" width="200" height="46" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="320.0" y="35.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">parent P</text>
<text x="320.0" y="50.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">knows L and S only</text>
<rect x="20" y="128" width="170" height="66" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4"/>
<text x="105.0" y="150.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">L: 10 to 20</text>
<text x="105.0" y="165.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">has a high key</text>
<text x="105.0" y="180.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">INCOMPLETE_SPLIT</text>
<rect x="235" y="128" width="170" height="66" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="320.0" y="150.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">R: 30 to 40</text>
<text x="320.0" y="165.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">no pointer</text>
<text x="320.0" y="180.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">from above yet</text>
<rect x="450" y="128" width="170" height="66" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="535.0" y="157.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">S: 50 to 80</text>
<text x="535.0" y="172.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">old neighbour</text>
<path d="M260 62 L110 124" fill="none" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#bw5)"/>
<path d="M380 62 L530 124" fill="none" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#bw5)"/>
<path d="M320 62 L320 124" fill="none" stroke="var(--line)" stroke-width="1.4" stroke-dasharray="4 4" marker-end="url(#bw5)"/>
<text x="330" y="98" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">missing</text>
<path d="M192 161 L231 161" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#bw5)"/>
<path d="M407 161 L446 161" fill="none" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#bw5)"/>
<text x="320" y="224" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">search for 30 arrives at L, is above the high key, follows the right link</text>
<text x="320" y="246" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">the halfway state is a correct tree</text>
</svg>
:::

:::mermaid
stateDiagram-v2
  [*] --> Full
  Full --> HalfSplit: record 1, split the level
  HalfSplit --> Complete: record 2, add separator to parent
  HalfSplit --> HalfSplit: crash, searches follow the right link
  HalfSplit --> Complete: a later insert sees INCOMPLETE_SPLIT
  Complete --> [*]
:::

I like this one best.

:::quote
It does not make the two steps atomic. It makes the state between them legal.
:::

:::section part 7 · pull the plug
:::

## A toy WAL you can crash

Claims about crash safety are cheap, so here is a test: a tiny transactional store with two pages, a buffer pool, a log with CRCs, checkpoints, full page images and three-pass recovery. It runs on a **fake disk**: writes sit in a pending list until `sync`, and a power cut keeps an arbitrary subset of them, sector by sector. Real files cannot do that on demand.

:::mermaid
flowchart LR
  A["pick a disk operation"] --> B["cut the power there"]
  B --> C["keep some subset of pending sectors"]
  C --> D["recover"]
  D --> E{"promises kept?"}
  E -->|"yes"| A
  E -->|"no"| F["count a failure"]
  F --> A
:::

The harness runs three transactions, cuts the power at every disk operation, tries every subset of pending sectors, recovers and checks.

:::grid
:::gitem Acknowledged
Must be fully present.
:::
:::gitem Commit running at the cut
Must be all or nothing.
:::
:::gitem Commit never called
Must be nothing.
:::
:::

It simplifies to stay small.

:::signals
:::signal Sectors
They are 64 bytes and assumed atomic.
:::
:::signal Updates
Each sets one 8-byte value and logs its before and after images.
:::
:::signal Locks
Concurrent transactions never touch the same value, standing in for row locks.
:::
:::signal Checkpoints
The stop-and-flush kind.
:::
:::signal Recovery
It scans the whole log, and instead of following a next to undo pointer, a CLR just pops the transaction's newest pending update.
:::
:::

```rust filename="toywal.rs"
//! A toy write-ahead log with crash recovery, run against a fake disk that can
//! lose or tear any write that was not synced. Build: rustc -O --edition 2024 toywal.rs

use std::collections::BTreeMap;

const SECTOR: usize = 64; // the unit the fake disk writes atomically
const PAGE: usize = 4 * SECTOR; // one database page
const PAGES: usize = 2;
const DATA: usize = 0; // file numbers
const LOG: usize = 1;
const UPDATE: u8 = 1;
const COMMIT: u8 = 2;
const CHECKPOINT: u8 = 3;
const CLR: u8 = 4; // compensation: "I undid one update"

#[derive(Debug)]
struct Crash;
type Io<T> = Result<T, Crash>;

/// Two files. `durable` survives a power cut; `pending` sector writes may or may not.
#[derive(Clone, Default)]
struct Disk {
    durable: [Vec<u8>; 2],
    pending: Vec<(usize, usize, [u8; SECTOR])>, // file, sector number, contents
    ops_left: usize,                            // the power fails when this reaches zero
}

impl Disk {
    fn tick(&mut self) -> Io<()> {
        self.ops_left = self.ops_left.checked_sub(1).ok_or(Crash)?;
        Ok(())
    }
    /// What a running process sees: the durable bytes with pending writes on top.
    fn read(&self, file: usize) -> Vec<u8> {
        let mut bytes = self.durable[file].clone();
        for (f, n, data) in &self.pending {
            if *f == file {
                put(&mut bytes, n * SECTOR, data);
            }
        }
        bytes
    }
    fn write(&mut self, file: usize, at: usize, data: &[u8]) -> Io<()> {
        let mut view = self.read(file);
        put(&mut view, at, data);
        view.resize(view.len().next_multiple_of(SECTOR), 0);
        for n in at / SECTOR..(at + data.len()).div_ceil(SECTOR) {
            let sector = view[n * SECTOR..(n + 1) * SECTOR].try_into().unwrap();
            self.pending.push((file, n, sector));
        }
        self.tick() // the writes are in flight when the power goes
    }
    fn sync(&mut self, file: usize) -> Io<()> {
        self.tick()?; // crashing here means the sync never finished
        let view = self.read(file);
        self.durable[file] = view;
        self.pending.retain(|w| w.0 != file);
        Ok(())
    }
    /// Power cut: only the pending writes selected by `keep` reach the platter.
    fn crash(&mut self, keep: u64) {
        for (i, (f, n, data)) in std::mem::take(&mut self.pending).iter().enumerate() {
            if keep & (1 << i) != 0 {
                put(&mut self.durable[*f], n * SECTOR, data);
            }
        }
    }
}

fn put(buf: &mut Vec<u8>, at: usize, data: &[u8]) {
    buf.resize(buf.len().max(at + data.len()), 0);
    buf[at..at + data.len()].copy_from_slice(data);
}

fn u64_at(bytes: &[u8], at: usize) -> u64 {
    u64::from_le_bytes(bytes[at..at + 8].try_into().unwrap())
}

fn crc32(bytes: &[u8]) -> u32 {
    !bytes.iter().fold(!0u32, |crc, &b| {
        (0..8).fold(crc ^ b as u32, |c, _| {
            (c >> 1) ^ (0xEDB8_8320 & (c & 1).wrapping_neg())
        })
    })
}

/// A page is its LSN in bytes 0..8 and one value per sector, so tearing splits them.
type Page = [u8; PAGE];
fn value_at(slot: u8) -> usize {
    slot as usize * SECTOR + 8
}

struct Record {
    lsn: u64, // log offset just past this record
    kind: u8,
    txn: u8,
    page: u8,
    slot: u8,
    before: u64,
    after: u64,
    image: Option<Page>,
}

/// On disk: [length u32][crc u32][kind txn page slot][before][after][image?]
fn parse_log(log: &[u8]) -> Vec<Record> {
    let (mut at, mut records) = (0, Vec::new());
    while at + 8 <= log.len() {
        let len = u32::from_le_bytes(log[at..at + 4].try_into().unwrap()) as usize;
        let crc = u32::from_le_bytes(log[at + 4..at + 8].try_into().unwrap());
        let Some(body) = log.get(at + 8..at + 8 + len) else {
            break;
        };
        if len < 20 || crc32(body) != crc {
            break; // a torn or never-written tail: the log ends here
        }
        at += 8 + len;
        records.push(Record {
            lsn: at as u64,
            kind: body[0],
            txn: body[1],
            page: body[2],
            slot: body[3],
            before: u64_at(body, 4),
            after: u64_at(body, 12),
            image: body[20..].try_into().ok(),
        });
    }
    records
}

#[derive(Clone, Copy)]
struct Config {
    full_page_images: bool,
    log_before_data: bool,
    sync_on_commit: bool,
}

struct Db {
    disk: Disk,
    cfg: Config,
    pool: [Page; PAGES], // buffer pool
    log_tail: Vec<u8>,   // log bytes not yet handed to the disk
    log_written: usize,
    checkpoint_lsn: u64,
}

impl Db {
    fn append(&mut self, kind: u8, txn: u8, page: u8, slot: u8, before: u64, after: u64) -> u64 {
        let mut body = vec![kind, txn, page, slot];
        body.extend(before.to_le_bytes());
        body.extend(after.to_le_bytes());
        if kind == UPDATE || kind == CLR {
            let p = &mut self.pool[page as usize];
            put_value(p, slot, after);
            // First change since the checkpoint: log the whole page too.
            if self.cfg.full_page_images && u64_at(p, 0) <= self.checkpoint_lsn {
                body.extend_from_slice(p);
            }
        }
        self.log_tail.extend((body.len() as u32).to_le_bytes());
        self.log_tail.extend(crc32(&body).to_le_bytes());
        self.log_tail.extend(body);
        let lsn = (self.log_written + self.log_tail.len()) as u64;
        if kind == UPDATE || kind == CLR {
            self.pool[page as usize][0..8].copy_from_slice(&lsn.to_le_bytes());
        }
        lsn
    }
    fn write_log(&mut self) -> Io<()> {
        let tail = std::mem::take(&mut self.log_tail);
        if tail.is_empty() {
            return Ok(());
        }
        let at = self.log_written;
        self.log_written += tail.len();
        self.disk.write(LOG, at, &tail)
    }
    fn flush_log(&mut self) -> Io<()> {
        self.write_log()?;
        self.disk.sync(LOG)
    }
    fn update(&mut self, txn: u8, page: u8, slot: u8, after: u64) {
        let before = u64_at(&self.pool[page as usize], value_at(slot));
        self.append(UPDATE, txn, page, slot, before, after);
    }
    fn commit(&mut self, txn: u8) -> Io<()> {
        self.append(COMMIT, txn, 0, 0, 0, 0);
        if self.cfg.sync_on_commit {
            self.flush_log()
        } else {
            self.write_log()
        }
    }
    fn write_page(&mut self, page: usize) -> Io<()> {
        if self.cfg.log_before_data {
            self.flush_log()?; // the write-ahead rule
        }
        let bytes = self.pool[page];
        self.disk.write(DATA, page * PAGE, &bytes)
    }
    fn checkpoint(&mut self) -> Io<()> {
        for page in 0..PAGES {
            self.write_page(page)?;
        }
        self.disk.sync(DATA)?;
        let lsn = self.append(CHECKPOINT, 0, 0, 0, 0, 0);
        self.flush_log()?;
        self.checkpoint_lsn = lsn;
        Ok(())
    }

    /// Analysis, redo, undo.
    fn recover(&mut self) -> Io<()> {
        let records = parse_log(&self.disk.read(LOG));
        self.log_written = records.last().map_or(0, |r| r.lsn as usize);
        self.disk.durable[LOG].truncate(self.log_written); // drop the torn tail
        self.log_tail.clear();

        // Analysis: find the checkpoint, and which updates still need undoing.
        let mut losers: BTreeMap<u8, Vec<(u8, u8, u64)>> = BTreeMap::new();
        self.checkpoint_lsn = 0;
        for r in &records {
            match r.kind {
                UPDATE => losers
                    .entry(r.txn)
                    .or_default()
                    .push((r.page, r.slot, r.before)),
                CLR => drop(losers.entry(r.txn).or_default().pop()),
                COMMIT => drop(losers.remove(&r.txn)),
                _ => self.checkpoint_lsn = r.lsn,
            }
        }

        // Redo: repeat history, losers included, from the checkpoint on.
        let data = self.disk.read(DATA);
        for (i, page) in self.pool.iter_mut().enumerate() {
            page.fill(0);
            if let Some(on_disk) = data.get(i * PAGE..) {
                let n = on_disk.len().min(PAGE);
                page[..n].copy_from_slice(&on_disk[..n]);
            }
        }
        for r in records.iter().filter(|r| r.lsn > self.checkpoint_lsn) {
            if r.kind != UPDATE && r.kind != CLR {
                continue;
            }
            let page = &mut self.pool[r.page as usize];
            if let Some(image) = r.image {
                *page = image; // never trust what was on disk, LSN included
            } else if u64_at(page, 0) >= r.lsn {
                continue; // the page already has this change
            } else {
                put_value(page, r.slot, r.after);
            }
            page[0..8].copy_from_slice(&r.lsn.to_le_bytes());
        }

        // Undo: roll the losers back, logging each step.
        for (txn, updates) in losers {
            for (page, slot, before) in updates.into_iter().rev() {
                self.append(CLR, txn, page, slot, 0, before);
            }
        }
        self.checkpoint() // flushes the log, then every page
    }

    fn value(&self, page: usize, slot: u8) -> u64 {
        u64_at(&self.pool[page], value_at(slot))
    }
}

fn put_value(page: &mut Page, slot: u8, v: u64) {
    page[value_at(slot)..value_at(slot) + 8].copy_from_slice(&v.to_le_bytes());
}

fn open(disk: Disk, cfg: Config) -> Db {
    Db {
        disk,
        cfg,
        pool: [[0; PAGE]; PAGES],
        log_tail: vec![],
        log_written: 0,
        checkpoint_lsn: 0,
    }
}

/// Transaction t writes the value t to two slots, one on each page.
const WRITES: [[(usize, u8); 2]; 3] = [[(0, 1), (1, 1)], [(0, 2), (1, 2)], [(0, 3), (1, 3)]];

#[derive(Clone, Copy, PartialEq)]
enum Commit {
    NotAsked,
    Asked,        // commit() was running when the power went
    Acknowledged, // commit() returned to the client
}

fn workload(db: &mut Db, acked: &mut [Commit; 3]) -> Io<()> {
    let update = |db: &mut Db, t: usize| {
        for (page, slot) in WRITES[t] {
            db.update(t as u8, page as u8, slot, t as u64 + 1);
        }
    };
    let commit = |db: &mut Db, t: usize, acked: &mut [Commit; 3]| -> Io<()> {
        acked[t] = Commit::Asked;
        db.commit(t as u8)?;
        acked[t] = Commit::Acknowledged;
        Ok(())
    };
    update(db, 0);
    commit(db, 0, acked)?;
    db.checkpoint()?;
    update(db, 1); // transaction 1 never commits
    db.write_page(0)?; // its uncommitted data reaches the disk
    update(db, 2);
    commit(db, 2, acked)?;
    db.write_page(1)?;
    db.checkpoint()
}

fn check(db: &Db, acked: &[Commit; 3]) -> bool {
    (0..3).all(|t| {
        let found = WRITES[t].map(|(p, s)| db.value(p, s));
        let all = found == [t as u64 + 1; 2];
        let none = found == [0; 2];
        match acked[t] {
            Commit::NotAsked => none,
            Commit::Asked => all || none,
            Commit::Acknowledged => all,
        }
    })
}

/// Every subset of the pending writes, as bit masks.
fn outcomes(disk: &Disk) -> std::ops::Range<u64> {
    assert!(disk.pending.len() < 24, "too many to enumerate");
    0..1 << disk.pending.len()
}

/// Cuts the power at every disk operation, in every way; returns (runs, failures).
fn torture(cfg: Config, crash_recovery_too: bool) -> (u64, u64) {
    let (mut runs, mut failures) = (0, 0);
    for stop in 0.. {
        let mut db = open(
            Disk {
                ops_left: stop,
                ..Disk::default()
            },
            cfg,
        );
        let mut acked = [Commit::NotAsked; 3];
        let finished = workload(&mut db, &mut acked).is_ok();
        for keep in outcomes(&db.disk) {
            let mut disk = db.disk.clone();
            disk.crash(keep);
            // Optionally cut the power again, part way through recovery.
            for second in 0.. {
                let mut next = open(disk.clone(), cfg);
                next.disk.ops_left = if crash_recovery_too {
                    second
                } else {
                    usize::MAX
                };
                if next.recover().is_ok() {
                    if !crash_recovery_too {
                        runs += 1;
                        failures += !check(&next, &acked) as u64;
                    }
                    break;
                }
                // Too many combinations to try all: take none, all, odd, even.
                for keep in [0, u64::MAX, 0xAAAA_AAAA_AAAA_AAAA, 0x5555_5555_5555_5555] {
                    let mut again = next.disk.clone();
                    again.crash(keep);
                    again.ops_left = usize::MAX;
                    let mut last = open(again, cfg);
                    last.recover().expect("no more power cuts");
                    runs += 1;
                    failures += !check(&last, &acked) as u64;
                }
            }
        }
        if finished {
            break;
        }
    }
    (runs, failures)
}

fn main() {
    let good = Config {
        full_page_images: true,
        log_before_data: true,
        sync_on_commit: true,
    };
    let cases = [
        ("all three rules", good, false),
        ("all rules, recovery crashes too", good, true),
        (
            "no full-page images",
            Config {
                full_page_images: false,
                ..good
            },
            false,
        ),
        (
            "data page before log",
            Config {
                log_before_data: false,
                ..good
            },
            false,
        ),
        (
            "commit without fsync",
            Config {
                sync_on_commit: false,
                ..good
            },
            false,
        ),
    ];
    for (name, cfg, twice) in cases {
        let (runs, failures) = torture(cfg, twice);
        println!("{name:<32} {runs:>7} crashes  {failures:>6} wrong");
    }
}
```

Built with `rustc -O --edition 2024` (1.100.1) and run on a 4 vCPU cloud VM, this finishes in under a minute and prints:

```text filename="output"
all three rules                   144590 crashes       0 wrong
all rules, recovery crashes too  4610684 crashes       0 wrong
no full-page images               140510 crashes   55144 wrong
data page before log              203565 crashes   30760 wrong
commit without fsync              144573 crashes    1056 wrong
```

:::callout note "Reading the table"
A "crash" is one combination of stopping point and surviving sectors. The second row also cuts the power during recovery. Trying every subset twice over was too much, so that second cut tries only four patterns: nothing, everything, odd sectors, even sectors.
:::

:::now-progress
# crash runs that ended wrong (rounded)
all three rules | 0 | acc
all rules, recovery crashes too | 0 | acc
no full-page images | 39 | warn
data page before log | 15 | purple
commit without fsync | 1 | blue
:::

### One failure, by hand

With full page images off, the first failure appears almost at once. Transaction 0 writes slot 1 on each page and commits. The log holds three 28-byte records, so the LSNs are 28 (page 0), 56 (page 1) and 84 (commit). The commit is flushed and acknowledged.

:::mermaid
sequenceDiagram
  participant T as Transaction 0
  participant C as Checkpoint
  participant L as Log
  participant P0 as Page 0
  participant R as Recovery
  T->>L: records at LSN 28, 56, 84
  L->>L: fsync
  L-->>T: acknowledged
  C->>P0: writes the page
  Note over P0: power fails, only the first of 4 sectors lands
  R->>P0: LSN is 28, skip record 28
  Note over R: slot 1 on page 0 stays zero
:::

Then the checkpoint writes page 0, and the power fails with only its first sector on disk. That sector holds the page LSN, 28. Slot 1 lives in the second sector, which still holds zero.

Recovery reaches record 28, finds that page 0's LSN is already 28, and skips it. It reaches record 56, finds page 1 at LSN 0, and applies it. 

:::callout danger "Half a transaction"
An acknowledged transaction is now half there.
:::

To check that tearing explains the whole row, I changed one line so that a data page's four sectors survive together or not at all:

```rust
// in Disk::crash, replacing `if keep & (1 << i) != 0 {`
if keep & (1 << if *f == DATA { i - n % 4 } else { i }) != 0 {
```

The "no full-page images" count drops from 55,144 to 0. The other two broken rows stay broken, as they should, since atomic pages do nothing for a missing log flush.

Think about the last row. Skipping `fsync` at commit fails in only 1,056 of 144,573 cases. On a real machine the window is narrow too, so the bug can survive testing for a long time.

:::now-chips
*fake disk
deterministic
drops unsynced writes
tears by sector
crashes during recovery
:::

:::callout tip "Test the ordering, not the happy path"
A fake disk that drops unsynced writes is under a hundred lines, deterministic, and finds ordering bugs that killing a process never will. If you write any storage code, put your file operations behind a trait from the start so you can swap one in.
:::

:::section part 8 · what to take home
:::

## What I would do

:::accordion 1 "If you run a database" "leave the safety on" green open
:::decision Keep fsync and full_page_writes on
Turning them off risks a corrupt cluster, not just lost transactions.
:::
:::decision Slow commits and some loss is acceptable
Use synchronous_commit = off for those transactions only. PostgreSQL bounds the loss window at three times wal_writer_delay and the database stays consistent.
:::
:::decision On MySQL the safe values are the defaults
innodb_flush_log_at_trx_commit = 1 and the doublewrite buffer on. Values 2 and 0 trade roughly a second of commits for speed.
:::
:::decision Log spikes after every checkpoint
Raise checkpoint_timeout and max_wal_size, try wal_compression, and accept the longer recovery.
:::
:::decision Check your drives
Find out whether your drives honour flushes. No setting compensates for one that lies.
:::
:::

:::math
\text{loss window (synchronous\_commit = off)} \le 3 \times \text{wal\_writer\_delay}
:::

:::accordion 2 "If you write storage code" "think twice" amber
:::decision My first answer is don't
Embed SQLite or a library that has been through this.
:::
:::decision If you must
Checksum everything you will read after a crash and make recovery something a test can run a million times.
:::
:::

## Takeaways

:::icon-cards accent
layers | Both ends | A slotted page changes bytes at both ends for one insert, so a partial page write corrupts it in ways that look valid.
shield | A barrier, not a transaction | fsync is not atomic, does not cover the directory entry, and its failure is not safely retryable.
flag | Two orderings | Log durable before page write, log durable before commit acknowledgement. Everything else follows.
clock | Repeatable redo | The page LSN makes redo repeatable. ARIES redoes all history, then undoes losers and logs the undo.
book | Whole copies | A log of small records does not repair torn pages. Full page images or a doublewrite buffer do.
network | Splits | Either grouped so they apply entirely, or designed so the halfway state is a valid tree.
:::

## Further reading

- Mohan et al., [ARIES: A Transaction Recovery Method](https://cs.uwaterloo.ca/~david/cs448/aries-mohan.pdf) (ACM TODS, 1992).
- PostgreSQL manual: [Reliability](https://www.postgresql.org/docs/current/wal-reliability.html), [WAL configuration](https://www.postgresql.org/docs/current/wal-configuration.html) and [page layout](https://www.postgresql.org/docs/19/storage-page-layout.html).
- PostgreSQL source: the [transaction and WAL README](https://raw.githubusercontent.com/postgres/postgres/master/src/backend/access/transam/README) and the [nbtree README](https://raw.githubusercontent.com/postgres/postgres/master/src/backend/access/nbtree/README).
- PostgreSQL wiki, [Fsync Errors](https://wiki.postgresql.org/wiki/Fsync_Errors).
- Rebello et al., [Can Applications Recover from fsync Failures?](https://www.usenix.org/conference/atc20/presentation/rebello) (USENIX ATC 2020).
- MySQL 8.4 manual: [doublewrite buffer](https://dev.mysql.com/doc/refman/8.4/en/innodb-doublewrite-buffer.html) and [InnoDB recovery](https://dev.mysql.com/doc/refman/8.4/en/innodb-recovery.html).
- Linux man pages: [fsync(2)](https://man7.org/linux/man-pages/man2/fsync.2.html) and [pwritev2(2)](https://man7.org/linux/man-pages/man2/pwritev2.2.html).
