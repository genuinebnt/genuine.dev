:::meta-pills
Topic | compilers
Form | static single assignment
Code | Python, three small files
Worked example | one loop, six blocks
:::

Here is a function with a variable that never changes, hiding behind an assignment that says it does.

```python filename="f.py"
def f(n):
    i = 0
    s = 0
    k = 1
    d = 0
    while i < n:
        if k != 1:
            k = 2
        s = s + k
        d = d + i
        i = i + 1
    return s
```

:::callout info "What you can see at a glance"
`k` is always 1, so `s = s + k` is `s = s + 1`, and `d` is computed and thrown away. You can see both in a few seconds.
:::

A machine has a harder time. A compiler looking at `s = s + k` sees two assignments to `k`, one of them `k = 2`, inside a loop. Which of them reaches this use? The answer depends on a branch that depends on `k`.

Static single assignment (SSA) form makes that question cheap to ask. Every name is assigned exactly once in the program text, so a use points at exactly one definition. Where control flow merges two definitions, a phi function picks one according to the edge you arrived by. This article takes `f` into SSA by hand, optimizes it, and takes it back out, with a small program for each half.

:::cards
:::card blue "one definition" "owns: every name"
- static
- single assignment
Each name is assigned exactly once in the program text, so a use points at exactly one definition.
:::
:::card purple "phi function" "owns: every merge"
- join points
- per edge
Where control flow brings two definitions together, a phi picks one according to the edge you arrived by.
:::
:::card teal "dominator tree" "owns: who reigns where"
- paths from entry
- idom
It says which blocks a definition is guaranteed to have run before, and drives renaming.
:::
:::card amber "parallel copy" "owns: the way out"
- per edge
- late sequencing
Real machines have no phi, so each edge gets copies that all read before any of them writes.
:::
:::


:::diagram "The life of k in SSA form: four names, each defined once, stitched together by two phis"
<svg viewBox="0 0 640 212" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The life of k in SSA form: four names, each defined once, stitched together by two phis">
<defs><marker id="ssaf1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<g transform="translate(0 14)">
<path d="M120 58 L190 58" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaf1)"/>
<path d="M350 58 L420 58" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssaf1)"/>
<path d="M500 154 L500 78" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaf1)"/>
<path d="M420 48 C395 4 305 4 270 38" fill="none" stroke="var(--fnc)" stroke-width="2.2" marker-end="url(#ssaf1)"/>
<rect x="20" y="40" width="100" height="36" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="70" y="62" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">k1 = 1</text>
<rect x="190" y="40" width="160" height="36" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="270" y="62" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">k2 = phi(k1,k4)</text>
<rect x="420" y="40" width="160" height="36" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="500" y="62" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">k4 = phi(k2,k3)</text>
<rect x="450" y="154" width="100" height="36" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="500" y="176" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">k3 = 2</text>
<text x="345" y="6" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">back edge</text>
<text x="385" y="76" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">B2 edge</text>
<text x="508" y="122" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">B3 edge</text>
<text x="20" y="130" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">one source variable: k</text>
<text x="20" y="152" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">four SSA names: k1 k2 k3 k4</text>
<text x="20" y="174" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">one definition each</text>
</g>
</svg>
:::


:::section the journey: into SSA, optimize, back out
:::

:::mermaid
graph LR
  A["source with mutable variables"] --> B["control flow graph"]
  B --> C["dominators and frontiers"]
  C --> D["place phis"]
  D --> E["rename"]
  E --> F["optimize: SCCP and dead code"]
  F --> G["leave SSA: parallel copies"]
:::

:::eyebrow part one: building it
:::

## The control flow graph

SSA construction works on a control flow graph (CFG), not on an AST. A basic block is a run of instructions that is only entered at the top and only left at the bottom. To find the blocks in linear code, mark the leaders: the first instruction, every jump target, and every instruction after a jump or branch. Each block runs from a leader to just before the next.

:::grid
:::gitem Leader
The first instruction, every jump target, and every instruction after a jump or branch.
:::
:::gitem Basic block
A run of instructions entered only at the top and left only at the bottom.
:::
:::gitem Edge
A possible transfer of control from the end of one block to the start of another.
:::
:::gitem Join
A block with two or more predecessors. Phis only ever live here.
:::
:::

If you are starting from a tree, as in [the parser series](/writing/crafting-a-parser-ast), you can emit blocks directly: a `while` becomes a header, a body and an exit, and an `if` becomes a test, an arm and a join.

The diagram below shows the six blocks of `f`: a loop with its header at B1, and inside it an `if` with no `else`.

:::mermaid
graph TD
  B0["B0: n = param, i = 0, s = 0, k = 1, d = 0"] --> B1["B1: more = i less than n"]
  B1 -->|true| B2["B2: moved = k != 1"]
  B1 -->|false| B5["B5: return s"]
  B2 -->|true| B3["B3: k = 2"]
  B2 -->|false| B4["B4: s = s + k, d = d + i, i = i + 1"]
  B3 --> B4
  B4 --> B1
:::

Two temporaries appeared, `more` and `moved`, to hold the branch conditions. The parameter `n` is defined by an instruction in the entry block, so that every name has a definition somewhere.

## Dominators

Block A **dominates** block B if every path from the entry to B goes through A. Every block dominates itself. This matters for SSA because a definition may only be used where it dominates the use: otherwise some path reaches the use without ever computing the value.

:::aside 🧭 "The pathfinder"
Think of dominators as compulsory checkpoints. If there is any route from the entry to B that sneaks around A, then A does not dominate B.
:::

The definition turns into an equation. The entry is dominated only by itself. Any other block is dominated by itself plus whatever dominates all of its predecessors:

:::math
Dom(b) = \{b\} \cup \bigcap_{p \in \mathrm{preds}(b)} Dom(p)
:::

Start every non-entry set as "all blocks" and apply the equation until nothing changes. For `f`, B1 has predecessors B0 and B4, and only B0 is common to both of their sets, so `Dom(B1) = {B0, B1}`. B4 has predecessors B2 and B3, and B3's set contains B2's set plus B3 itself, so the intersection is `Dom(B2)` and B3 drops out. You can skip the `then` arm, so it dominates nothing after it.

The **immediate dominator** of a block, `idom`, is its closest dominator other than itself. Linking each block to its immediate dominator gives a tree, and the tree holds all the information in the sets: `Dom(b)` is the path from `b` to the root.

:::mermaid
graph TD
  B0 --> B1
  B1 --> B2
  B1 --> B5
  B2 --> B3
  B2 --> B4
:::

Note that B4 hangs off B2, not B3, although B3 jumps to it. The dominator tree is not the CFG with some edges removed.

:::details "Why B3 drops out of the intersection"
B4 has two predecessors, B2 and B3. Everything on the way to B3 includes everything on the way to B2, plus B3 itself. Intersecting the two sets keeps only the shared part:

- `Dom(B2) = {B0, B1, B2}`
- `Dom(B3) = {B0, B1, B2, B3}`
- `Dom(B4) = {B4} ∪ (Dom(B2) ∩ Dom(B3)) = {B0, B1, B2, B4}`
:::

Real code rarely stores the sets. Cooper, Harvey and Kennedy's algorithm keeps only the `idom` array and intersects two dominator sets by walking two fingers up the tree until they meet. Blocks are numbered in reverse postorder, so a dominator always has a smaller number than the blocks it dominates, and whichever finger has the larger number moves up. Visiting blocks in that order, an ordinary reducible graph settles almost at once. It is about twenty lines of Python, shown below. LLVM builds its tree with a different algorithm, Semi-NCA, and has separate machinery for updating it incrementally. For a compiler you are writing yourself, I would start with the iterative one and measure before replacing it.

:::callout warn "Two preconditions"
The entry block must have no predecessors. If the source starts with a loop, add an empty block in front of it, or the initial values have no edge to flow in on. And delete unreachable blocks first: they have no dominators, and their edges would pollute the phi functions.
:::

## Dominance frontiers

Now the key question: where do two definitions of a variable first meet?

:::quote
A definition reigns over the blocks it dominates. Phis live on the border of that kingdom.
:::

A definition in block X is the only one in play throughout the region X dominates. The first places where that stops are the blocks just past the edge of the region, where control can arrive from inside or from somewhere else. That set is the **dominance frontier** of X: every block Y such that X dominates a predecessor of Y but does not strictly dominate Y.

Only blocks with two or more predecessors can be in a frontier. So go through each join block, and from each predecessor walk up the dominator tree until you reach the join's immediate dominator. Every block you pass has the join in its frontier.

`f` has two joins.

- **B1**, immediate dominator B0. From predecessor B0 we are already there. From predecessor B4 we pass B4, then B2, then B1, then stop at B0. So B1 is in the frontiers of B4, B2 and B1.
- **B4**, immediate dominator B2. From predecessor B2 we are already there. From predecessor B3 we pass B3 and stop. So B4 is in the frontier of B3.

:::matrix
| Block | Predecessors | Dominators | idom | Dominance frontier |
|---|---|---|---|---|
| B0 | none | B0 | none | empty |
| B1 | B0, B4 | B0, B1 | B0 | B1 |
| B2 | B1 | B0, B1, B2 | B1 | B1 |
| B3 | B2 | B0, B1, B2, B3 | B2 | B4 |
| B4 | B2, B3 | B0, B1, B2, B4 | B2 | B1 |
| B5 | B1 | B0, B1, B5 | B1 | empty |
:::

:::callout note "B1 is in its own frontier"
That is not a bug. B1 dominates its predecessor B4 and does not *strictly* dominate itself, which is exactly the situation at a loop header: a definition in the header meets itself coming round the back edge.
:::

## Placing the phi functions

For each variable, put a phi in the dominance frontier of every block that defines it. A phi is itself a new definition, so its block's frontier needs phis too. Keep a worklist until nothing is added. This is the *iterated* dominance frontier from Cytron and others.

`k` is the interesting one. It is defined in B0 and B3.

Step through it. The right hand panel is the worklist.

:::diagram-sequence
:::step "k is assigned in two blocks, B0 and B3. Both go on the worklist."
<svg viewBox="0 0 640 284" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Phi placement step 1">
<defs><marker id="ssaphi1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<path d="M200 46 L200 62" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi1)"/>
<path d="M200 102 L200 120" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi1)"/>
<path d="M265 72 Q355 72 355 120" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi1)"/>
<path d="M135 140 Q65 140 65 178" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi1)"/>
<path d="M200 160 L200 236" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi1)"/>
<path d="M65 218 Q65 256 135 256" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi1)"/>
<path d="M265 256 C310 256 310 92 265 92" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi1)"/>
<rect x="135" y="6" width="130" height="40" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="200" y="30" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B0: k = 1</text>
<rect x="135" y="62" width="130" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="200" y="86" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B1: i &lt; n ?</text>
<rect x="135" y="120" width="130" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="200" y="144" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B2: k != 1 ?</text>
<rect x="10" y="178" width="110" height="40" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="65" y="202" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B3: k = 2</text>
<rect x="135" y="236" width="130" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="200" y="260" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B4: s = s + k</text>
<rect x="300" y="120" width="110" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="355" y="144" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B5: return s</text>
<rect x="430" y="6" width="200" height="270" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="530" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">placing phis for k</text>
<text x="446" y="60" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">worklist</text>
<text x="446" y="80" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">[B0, B3]</text>
<text x="446" y="116" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">blocks with a phi</text>
<text x="446" y="136" text-anchor="start" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">{}</text>
<text x="446" y="178" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">Two definitions.</text>
<text x="446" y="198" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">Where do they meet?</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 476" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Phi placement step 1">
<defs><marker id="ssaphi1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<path d="M172 50.9 L172 68.5" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi1)" />
<path d="M172 112.8 L172 132.7" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi1)" />
<path d="M232 79.6 Q315 79.6 315 132.7" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi1)" />
<path d="M112 154.8 Q52 154.8 52 196.8" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi1)" />
<path d="M172 176.9 L172 260.9" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi1)" />
<path d="M52 241 Q52 283 112 283" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi1)" />
<path d="M232 283 C262 283 262 101.7 232 101.7" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi1)" />
<rect x="112" y="6.6" width="120" height="44.2" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="172" y="33.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B0: k = 1</text>
<rect x="112" y="68.5" width="120" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="172" y="95.4" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B1: i &lt; n ?</text>
<rect x="112" y="132.7" width="120" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="172" y="159.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B2: k != 1 ?</text>
<rect x="4" y="196.8" width="96" height="44.2" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="52" y="223.6" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B3: k = 2</text>
<rect x="112" y="260.9" width="120" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="172" y="287.8" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B4: s = s + k</text>
<rect x="262" y="132.7" width="106" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="315" y="159.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B5: return s</text>
<rect x="4" y="322" width="364" height="144" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="186" y="344" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">placing phis for k</text>
<text x="18" y="368" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">worklist</text>
<text x="18" y="388" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">[B0, B3]</text>
<text x="190" y="368" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">blocks with a phi</text>
<text x="190" y="388" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">{}</text>
<text x="18" y="416" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">Two definitions.</text>
<text x="18" y="436" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">Where do they meet?</text>
</svg>
:::
:::step "Take B0. Its dominance frontier is empty, because it dominates everything. Nothing to add."
<svg viewBox="0 0 640 284" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Phi placement step 2">
<defs><marker id="ssaphi2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<path d="M200 46 L200 62" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi2)"/>
<path d="M200 102 L200 120" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi2)"/>
<path d="M265 72 Q355 72 355 120" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi2)"/>
<path d="M135 140 Q65 140 65 178" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi2)"/>
<path d="M200 160 L200 236" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi2)"/>
<path d="M65 218 Q65 256 135 256" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi2)"/>
<path d="M265 256 C310 256 310 92 265 92" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi2)"/>
<rect x="135" y="6" width="130" height="40" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="200" y="30" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B0: k = 1</text>
<rect x="135" y="62" width="130" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="200" y="86" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B1: i &lt; n ?</text>
<rect x="135" y="120" width="130" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="200" y="144" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B2: k != 1 ?</text>
<rect x="10" y="178" width="110" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="65" y="202" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B3: k = 2</text>
<rect x="135" y="236" width="130" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="200" y="260" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B4: s = s + k</text>
<rect x="300" y="120" width="110" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="355" y="144" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B5: return s</text>
<rect x="430" y="6" width="200" height="270" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="530" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">placing phis for k</text>
<text x="446" y="60" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">worklist</text>
<text x="446" y="80" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">[B3]</text>
<text x="446" y="116" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">blocks with a phi</text>
<text x="446" y="136" text-anchor="start" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">{}</text>
<text x="446" y="178" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">DF(B0) = {}</text>
<text x="446" y="198" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">Nothing escapes the</text>
<text x="446" y="218" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">entry block's region.</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 476" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Phi placement step 2">
<defs><marker id="ssaphi2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<path d="M172 50.9 L172 68.5" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi2)" />
<path d="M172 112.8 L172 132.7" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi2)" />
<path d="M232 79.6 Q315 79.6 315 132.7" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi2)" />
<path d="M112 154.8 Q52 154.8 52 196.8" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi2)" />
<path d="M172 176.9 L172 260.9" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi2)" />
<path d="M52 241 Q52 283 112 283" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi2)" />
<path d="M232 283 C262 283 262 101.7 232 101.7" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi2)" />
<rect x="112" y="6.6" width="120" height="44.2" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="172" y="33.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B0: k = 1</text>
<rect x="112" y="68.5" width="120" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="172" y="95.4" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B1: i &lt; n ?</text>
<rect x="112" y="132.7" width="120" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="172" y="159.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B2: k != 1 ?</text>
<rect x="4" y="196.8" width="96" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="52" y="223.6" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B3: k = 2</text>
<rect x="112" y="260.9" width="120" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="172" y="287.8" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B4: s = s + k</text>
<rect x="262" y="132.7" width="106" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="315" y="159.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B5: return s</text>
<rect x="4" y="322" width="364" height="144" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="186" y="344" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">placing phis for k</text>
<text x="18" y="368" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">worklist</text>
<text x="18" y="388" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">[B3]</text>
<text x="190" y="368" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">blocks with a phi</text>
<text x="190" y="388" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">{}</text>
<text x="18" y="416" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">DF(B0) = {}</text>
<text x="18" y="436" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">Nothing escapes the</text>
<text x="18" y="456" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">entry block's region.</text>
</svg>
:::
:::step "Take B3. Its frontier is B4, where control can also arrive straight from B2. B4 gets a phi and joins the worklist."
<svg viewBox="0 0 640 284" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Phi placement step 3">
<defs><marker id="ssaphi3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<path d="M200 46 L200 62" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi3)"/>
<path d="M200 102 L200 120" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi3)"/>
<path d="M265 72 Q355 72 355 120" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi3)"/>
<path d="M135 140 Q65 140 65 178" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi3)"/>
<path d="M200 160 L200 236" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssaphi3)"/>
<path d="M65 218 Q65 256 135 256" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssaphi3)"/>
<path d="M265 256 C310 256 310 92 265 92" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi3)"/>
<rect x="135" y="6" width="130" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="200" y="30" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B0: k = 1</text>
<rect x="135" y="62" width="130" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="200" y="86" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B1: i &lt; n ?</text>
<rect x="135" y="120" width="130" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="200" y="144" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B2: k != 1 ?</text>
<rect x="10" y="178" width="110" height="40" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="65" y="202" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B3: k = 2</text>
<rect x="135" y="236" width="130" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="200" y="253" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B4: s = s + k</text>
<text x="200" y="269" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="600">k = phi(..)</text>
<rect x="300" y="120" width="110" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="355" y="144" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B5: return s</text>
<rect x="430" y="6" width="200" height="270" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="530" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">placing phis for k</text>
<text x="446" y="60" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">worklist</text>
<text x="446" y="80" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">[B4]</text>
<text x="446" y="116" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">blocks with a phi</text>
<text x="446" y="136" text-anchor="start" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">{B4}</text>
<text x="446" y="178" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">DF(B3) = {B4}</text>
<text x="446" y="198" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">k = 2 and the old k</text>
<text x="446" y="218" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">collide at B4.</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 476" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Phi placement step 3">
<defs><marker id="ssaphi3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<path d="M172 50.9 L172 68.5" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi3)" />
<path d="M172 112.8 L172 132.7" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi3)" />
<path d="M232 79.6 Q315 79.6 315 132.7" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi3)" />
<path d="M112 154.8 Q52 154.8 52 196.8" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi3)" />
<path d="M172 176.9 L172 260.9" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssaphi3)" />
<path d="M52 241 Q52 283 112 283" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssaphi3)" />
<path d="M232 283 C262 283 262 101.7 232 101.7" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi3)" />
<rect x="112" y="6.6" width="120" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="172" y="33.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B0: k = 1</text>
<rect x="112" y="68.5" width="120" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="172" y="95.4" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B1: i &lt; n ?</text>
<rect x="112" y="132.7" width="120" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="172" y="159.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B2: k != 1 ?</text>
<rect x="4" y="196.8" width="96" height="44.2" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="52" y="223.6" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B3: k = 2</text>
<rect x="112" y="260.9" width="120" height="44.2" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="172" y="280" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B4: s = s + k</text>
<text x="172" y="297.7" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">k = phi(..)</text>
<rect x="262" y="132.7" width="106" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="315" y="159.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B5: return s</text>
<rect x="4" y="322" width="364" height="144" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="186" y="344" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">placing phis for k</text>
<text x="18" y="368" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">worklist</text>
<text x="18" y="388" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">[B4]</text>
<text x="190" y="368" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">blocks with a phi</text>
<text x="190" y="388" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">{B4}</text>
<text x="18" y="416" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">DF(B3) = {B4}</text>
<text x="18" y="436" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">k = 2 and the old k</text>
<text x="18" y="456" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">collide at B4.</text>
</svg>
:::
:::step "The new phi is itself a definition. The frontier of B4 is the loop header B1, so B1 gets a phi too."
<svg viewBox="0 0 640 284" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Phi placement step 4">
<defs><marker id="ssaphi4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<path d="M200 46 L200 62" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssaphi4)"/>
<path d="M200 102 L200 120" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi4)"/>
<path d="M265 72 Q355 72 355 120" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi4)"/>
<path d="M135 140 Q65 140 65 178" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi4)"/>
<path d="M200 160 L200 236" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi4)"/>
<path d="M65 218 Q65 256 135 256" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi4)"/>
<path d="M265 256 C310 256 310 92 265 92" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssaphi4)"/>
<rect x="135" y="6" width="130" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="200" y="30" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B0: k = 1</text>
<rect x="135" y="62" width="130" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="200" y="79" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B1: i &lt; n ?</text>
<text x="200" y="95" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="600">k = phi(..)</text>
<rect x="135" y="120" width="130" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="200" y="144" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B2: k != 1 ?</text>
<rect x="10" y="178" width="110" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="65" y="202" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B3: k = 2</text>
<rect x="135" y="236" width="130" height="40" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="200" y="253" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B4: s = s + k</text>
<text x="200" y="269" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="600">k = phi(..)</text>
<rect x="300" y="120" width="110" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="355" y="144" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B5: return s</text>
<rect x="430" y="6" width="200" height="270" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="530" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">placing phis for k</text>
<text x="446" y="60" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">worklist</text>
<text x="446" y="80" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">[B1]</text>
<text x="446" y="116" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">blocks with a phi</text>
<text x="446" y="136" text-anchor="start" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">{B1, B4}</text>
<text x="446" y="178" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">DF(B4) = {B1}</text>
<text x="446" y="198" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">The source never assigns</text>
<text x="446" y="218" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">k here. A phi does.</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 476" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Phi placement step 4">
<defs><marker id="ssaphi4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<path d="M172 50.9 L172 68.5" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssaphi4)" />
<path d="M172 112.8 L172 132.7" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi4)" />
<path d="M232 79.6 Q315 79.6 315 132.7" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi4)" />
<path d="M112 154.8 Q52 154.8 52 196.8" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi4)" />
<path d="M172 176.9 L172 260.9" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi4)" />
<path d="M52 241 Q52 283 112 283" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi4)" />
<path d="M232 283 C262 283 262 101.7 232 101.7" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssaphi4)" />
<rect x="112" y="6.6" width="120" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="172" y="33.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B0: k = 1</text>
<rect x="112" y="68.5" width="120" height="44.2" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="172" y="87.6" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B1: i &lt; n ?</text>
<text x="172" y="105.3" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">k = phi(..)</text>
<rect x="112" y="132.7" width="120" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="172" y="159.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B2: k != 1 ?</text>
<rect x="4" y="196.8" width="96" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="52" y="223.6" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B3: k = 2</text>
<rect x="112" y="260.9" width="120" height="44.2" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="172" y="280" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B4: s = s + k</text>
<text x="172" y="297.7" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">k = phi(..)</text>
<rect x="262" y="132.7" width="106" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="315" y="159.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B5: return s</text>
<rect x="4" y="322" width="364" height="144" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="186" y="344" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">placing phis for k</text>
<text x="18" y="368" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">worklist</text>
<text x="18" y="388" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">[B1]</text>
<text x="190" y="368" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">blocks with a phi</text>
<text x="190" y="388" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">{B1, B4}</text>
<text x="18" y="416" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">DF(B4) = {B1}</text>
<text x="18" y="436" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">The source never assigns</text>
<text x="18" y="456" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">k here. A phi does.</text>
</svg>
:::
:::step "Take B1. Its frontier is B1 itself, which already has a phi. The worklist is empty."
<svg viewBox="0 0 640 284" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Phi placement step 5">
<defs><marker id="ssaphi5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<path d="M200 46 L200 62" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi5)"/>
<path d="M200 102 L200 120" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi5)"/>
<path d="M265 72 Q355 72 355 120" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi5)"/>
<path d="M135 140 Q65 140 65 178" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi5)"/>
<path d="M200 160 L200 236" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi5)"/>
<path d="M65 218 Q65 256 135 256" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi5)"/>
<path d="M265 256 C310 256 310 92 265 92" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssaphi5)"/>
<rect x="135" y="6" width="130" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="200" y="30" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B0: k = 1</text>
<rect x="135" y="62" width="130" height="40" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="200" y="79" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B1: i &lt; n ?</text>
<text x="200" y="95" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="600">k = phi(..)</text>
<rect x="135" y="120" width="130" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="200" y="144" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B2: k != 1 ?</text>
<rect x="10" y="178" width="110" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="65" y="202" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B3: k = 2</text>
<rect x="135" y="236" width="130" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="200" y="253" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B4: s = s + k</text>
<text x="200" y="269" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="600">k = phi(..)</text>
<rect x="300" y="120" width="110" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="355" y="144" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B5: return s</text>
<rect x="430" y="6" width="200" height="270" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="530" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">placing phis for k</text>
<text x="446" y="60" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">worklist</text>
<text x="446" y="80" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">[]</text>
<text x="446" y="116" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">blocks with a phi</text>
<text x="446" y="136" text-anchor="start" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">{B1, B4}</text>
<text x="446" y="178" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">DF(B1) = {B1}</text>
<text x="446" y="198" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">Already placed.</text>
<text x="446" y="218" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">Fixed point.</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 476" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Phi placement step 5">
<defs><marker id="ssaphi5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<path d="M172 50.9 L172 68.5" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi5)" />
<path d="M172 112.8 L172 132.7" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi5)" />
<path d="M232 79.6 Q315 79.6 315 132.7" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi5)" />
<path d="M112 154.8 Q52 154.8 52 196.8" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi5)" />
<path d="M172 176.9 L172 260.9" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi5)" />
<path d="M52 241 Q52 283 112 283" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi5)" />
<path d="M232 283 C262 283 262 101.7 232 101.7" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssaphi5)" />
<rect x="112" y="6.6" width="120" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="172" y="33.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B0: k = 1</text>
<rect x="112" y="68.5" width="120" height="44.2" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="172" y="87.6" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B1: i &lt; n ?</text>
<text x="172" y="105.3" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">k = phi(..)</text>
<rect x="112" y="132.7" width="120" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="172" y="159.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B2: k != 1 ?</text>
<rect x="4" y="196.8" width="96" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="52" y="223.6" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B3: k = 2</text>
<rect x="112" y="260.9" width="120" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="172" y="280" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B4: s = s + k</text>
<text x="172" y="297.7" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">k = phi(..)</text>
<rect x="262" y="132.7" width="106" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="315" y="159.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B5: return s</text>
<rect x="4" y="322" width="364" height="144" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="186" y="344" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">placing phis for k</text>
<text x="18" y="368" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">worklist</text>
<text x="18" y="388" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">[]</text>
<text x="190" y="368" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">blocks with a phi</text>
<text x="190" y="388" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">{B1, B4}</text>
<text x="18" y="416" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">DF(B1) = {B1}</text>
<text x="18" y="436" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">Already placed.</text>
<text x="18" y="456" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">Fixed point.</text>
</svg>
:::
:::step "Two phis for k: one in the header, one at the end of the if. That is the iterated dominance frontier of B0 and B3."
<svg viewBox="0 0 640 284" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Phi placement step 6">
<defs><marker id="ssaphi6" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<path d="M200 46 L200 62" fill="none" stroke="var(--fnc)" stroke-width="2.2" marker-end="url(#ssaphi6)"/>
<path d="M200 102 L200 120" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi6)"/>
<path d="M265 72 Q355 72 355 120" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi6)"/>
<path d="M135 140 Q65 140 65 178" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi6)"/>
<path d="M200 160 L200 236" fill="none" stroke="var(--fnc)" stroke-width="2.2" marker-end="url(#ssaphi6)"/>
<path d="M65 218 Q65 256 135 256" fill="none" stroke="var(--fnc)" stroke-width="2.2" marker-end="url(#ssaphi6)"/>
<path d="M265 256 C310 256 310 92 265 92" fill="none" stroke="var(--fnc)" stroke-width="2.2" marker-end="url(#ssaphi6)"/>
<rect x="135" y="6" width="130" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="200" y="30" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B0: k = 1</text>
<rect x="135" y="62" width="130" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="200" y="79" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B1: i &lt; n ?</text>
<text x="200" y="95" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="600">k = phi(..)</text>
<rect x="135" y="120" width="130" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="200" y="144" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B2: k != 1 ?</text>
<rect x="10" y="178" width="110" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="65" y="202" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B3: k = 2</text>
<rect x="135" y="236" width="130" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="200" y="253" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B4: s = s + k</text>
<text x="200" y="269" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="600">k = phi(..)</text>
<rect x="300" y="120" width="110" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="355" y="144" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B5: return s</text>
<rect x="430" y="6" width="200" height="270" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="530" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">placing phis for k</text>
<text x="446" y="60" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">worklist</text>
<text x="446" y="80" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">done</text>
<text x="446" y="116" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">blocks with a phi</text>
<text x="446" y="136" text-anchor="start" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">{B1, B4}</text>
<text x="446" y="178" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">DF+({B0, B3})</text>
<text x="446" y="198" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">  = {B1, B4}</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 476" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Phi placement step 6">
<defs><marker id="ssaphi6" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<path d="M172 50.9 L172 68.5" fill="none" stroke="var(--fnc)" stroke-width="2.2" marker-end="url(#ssaphi6)" />
<path d="M172 112.8 L172 132.7" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi6)" />
<path d="M232 79.6 Q315 79.6 315 132.7" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi6)" />
<path d="M112 154.8 Q52 154.8 52 196.8" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaphi6)" />
<path d="M172 176.9 L172 260.9" fill="none" stroke="var(--fnc)" stroke-width="2.2" marker-end="url(#ssaphi6)" />
<path d="M52 241 Q52 283 112 283" fill="none" stroke="var(--fnc)" stroke-width="2.2" marker-end="url(#ssaphi6)" />
<path d="M232 283 C262 283 262 101.7 232 101.7" fill="none" stroke="var(--fnc)" stroke-width="2.2" marker-end="url(#ssaphi6)" />
<rect x="112" y="6.6" width="120" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="172" y="33.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B0: k = 1</text>
<rect x="112" y="68.5" width="120" height="44.2" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="172" y="87.6" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B1: i &lt; n ?</text>
<text x="172" y="105.3" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">k = phi(..)</text>
<rect x="112" y="132.7" width="120" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="172" y="159.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B2: k != 1 ?</text>
<rect x="4" y="196.8" width="96" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="52" y="223.6" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B3: k = 2</text>
<rect x="112" y="260.9" width="120" height="44.2" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="172" y="280" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B4: s = s + k</text>
<text x="172" y="297.7" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">k = phi(..)</text>
<rect x="262" y="132.7" width="106" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="315" y="159.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B5: return s</text>
<rect x="4" y="322" width="364" height="144" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="186" y="344" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">placing phis for k</text>
<text x="18" y="368" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">worklist</text>
<text x="18" y="388" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">done</text>
<text x="190" y="368" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">blocks with a phi</text>
<text x="190" y="388" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">{B1, B4}</text>
<text x="18" y="416" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">DF+({B0, B3})</text>
<text x="18" y="436" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">  = {B1, B4}</text>
</svg>
:::
:::

:::details "The same walk as a checklist"
1. B0 has an empty frontier.
2. B3's frontier is B4, so B4 gets `k = phi(...)`.
3. B4 is now a defining block. Its frontier is B1, so B1 gets a phi for `k` as well.
4. B1's frontier is B1, which already has one. Done.
:::

The second phi is the one people miss. Nothing in the source assigns `k` in B4, but two values of `k` merge there, and that merged value then flows round the loop to meet the initial one.

`i`, `s` and `d` are each defined in B0 and B4, so each gets one phi in B1.

What about `more`, defined in B1? B1 is in its own frontier, so the algorithm as described puts a phi for `more` at the top of B1. So does `moved`. This is called **minimal** SSA, and the name is about the placement rule, not about having no waste. These two phis merge values that nobody reads across a block boundary. Here is what comes out if you ask for them:

```text
B1:
    i2 = phi(B0: i1, B4: i3)
    s2 = phi(B0: s1, B4: s3)
    k2 = phi(B0: k1, B4: k4)
    d2 = phi(B0: d1, B4: d3)
    more1 = phi(B0: undef, B4: more2)
    moved1 = phi(B0: undef, B4: moved2)
    more2 = i2 < n1
    br more2 ? B2 : B5
```

`undef` is honest: on the first entry there is no `moved` yet. There are two ways to avoid the junk.

:::tabs
:::tab "Minimal"
:::concept dist "The frontier rule, nothing else"
A phi goes wherever the iterated dominance frontier says. No extra analysis. In f that is 7 phis, including two that merge values nobody reads across a block boundary.
:::
:::
:::tab "Semi-pruned"
:::concept rust "Only names that cross blocks"
A phi is placed only if the name is also read in some block before being written there. One pass per block filters out most compiler temporaries. In f that leaves 5 phis.
:::
:::
:::tab "Pruned"
:::concept perf "Only live variables"
A phi is placed only if the variable is live on entry to that block, which needs full liveness. It is precise. In f that is also 5 phis.
:::
:::
:::

:::matrix
| Flavor | A phi is placed at a frontier block when | Extra analysis | Phis in `f` |
|---|---|---|---|
| Minimal | the frontier rule says so | none | 7 |
| Semi-pruned | the name is also read in some block before being written there | one pass per block | 5 |
| Pruned | the variable is also live on entry to that block | full liveness | 5 |
:::

:::now-progress
# phis in f, relative to minimal SSA
Minimal (7 phis) | 100 | warn
Semi-pruned (5 phis) | 71 | blue
Pruned (5 phis) | 71 | purple
After SCCP and dead code removal (2 phis) | 29 | acc
:::

Semi-pruned SSA, from Briggs, Cooper, Harvey and Simpson, filters out names that live and die inside one block, which covers most compiler temporaries. Pruned SSA is precise. LLVM's `mem2reg` pass is an example: it computes the blocks where each variable is live-in and hands that set to its iterated-frontier calculation.

:::callout warn "Liveness is not usefulness"
`d` is read by `d = d + i` on the next iteration, so it is live, and even pruned SSA keeps its phi. Removing `d` is a job for dead code elimination.
:::

## Renaming

Phis are placed, but everything is still called `k`. Renaming is one walk over the **dominator tree**, keeping for each variable a stack of names whose top is the definition currently in force. On entering a block:

:::accordion 1 "Enter the block" "define first, then read" blue open
:::decision Step 1
Give each phi in the block a new name and push it.
:::
:::decision Step 2
For each instruction, first replace its uses with the names on top of the stacks, then give its destination a new name and push that. The order matters: in i = i + 1 the right side is the old i.
:::
:::
:::accordion 2 "Feed the successors" "the use happens on the edge" purple
:::decision Step 3
For each CFG successor, fill in the phi argument for the edge from this block, using the current tops.
:::
:::
:::accordion 3 "Recurse and unwind" "follow the dominator tree" teal
:::decision Step 4
Visit the dominator tree children.
:::
:::decision Step 5
Pop everything this block pushed.
:::
:::

Step 3 is where hand simulations go wrong. A phi argument is filled in by the *predecessor*, while its names are in scope, not when the walk reaches the phi's own block. The use happens on the edge.

Follow `k` through the `if`. B2 sees `k2`, the loop header's phi. Its successor B4 has a phi for `k`, so the argument for edge B2 is `k2`. Down into B3, which pushes `k3` and fills the B3 argument with `k3`, then pops it. Back in B2's children, B4 is next: its phi becomes `k4`, and `s = s + k` becomes `s3 = s2 + k4`. B4 then fills the back edge argument of the header phi with `k4`.

The dominator tree walk is what makes the stacks correct. When we reach B4, the stack holds what B2 and its dominators defined, and nothing from B3, which is right because B3 need not have run.

:::mermaid
sequenceDiagram
  participant W as Walk
  participant S as Stack for k
  W->>S: B1 pushes k2 (header phi)
  W->>W: B2 reads k2, fills the B4 phi argument for edge B2
  W->>S: B3 pushes k3
  W->>W: B3 fills the B4 phi argument with k3
  W->>S: leave B3, pop k3
  W->>S: B4 pushes k4 (its phi)
  W->>W: B4 fills the back edge argument of the header phi with k4
  W->>S: unwind, pop k4 then k2
:::

:::section run it yourself
:::

## The program

This does all of the above. It has no parser: the CFG of `f` is written out as data. Constants are Python integers and variables are strings. It assumes every variable is assigned before it is read.

:::stack
Instr | one instruction: op, destination, arguments
Phi | variable, new name, one argument per predecessor
Block | code, successors and phis
immediate_dominators | Cooper, Harvey and Kennedy
dominance_frontiers | walk up from each predecessor of a join
place_phis | worklist over the iterated frontier
rename | dominator tree walk with stacks
:::

```python filename="ssa.py"
"""Build SSA form: dominators, dominance frontiers, phi placement, renaming."""

from collections import defaultdict
from dataclasses import dataclass, field
from functools import reduce


@dataclass
class Instr:
    op: str
    dest: str | None = None
    args: list = field(default_factory=list)  # str = variable, int = constant


@dataclass
class Phi:
    var: str
    dest: str
    args: dict = field(default_factory=dict)  # predecessor block -> name


@dataclass
class Block:
    code: list
    succs: list
    phis: dict = field(default_factory=dict)  # variable -> Phi


def example():
    I = Instr
    return {
        "B0": Block([I("param", "n"), I("copy", "i", [0]), I("copy", "s", [0]),
                     I("copy", "k", [1]), I("copy", "d", [0])], ["B1"]),
        "B1": Block([I("<", "more", ["i", "n"]), I("br", args=["more"])], ["B2", "B5"]),
        "B2": Block([I("!=", "moved", ["k", 1]), I("br", args=["moved"])], ["B3", "B4"]),
        "B3": Block([I("copy", "k", [2])], ["B4"]),
        "B4": Block([I("+", "s", ["s", "k"]), I("+", "d", ["d", "i"]),
                     I("+", "i", ["i", 1])], ["B1"]),
        "B5": Block([I("ret", args=["s"])], []),
    }


def predecessors(blocks):
    preds = {name: [] for name in blocks}
    for name, block in blocks.items():
        for succ in block.succs:
            preds[succ].append(name)
    return preds


def reverse_postorder(blocks, entry):
    seen, order = set(), []

    def visit(name):
        seen.add(name)
        for succ in blocks[name].succs:
            if succ not in seen:
                visit(succ)
        order.append(name)

    visit(entry)
    return order[::-1]


def immediate_dominators(blocks, entry):
    """Cooper, Harvey and Kennedy's iterative algorithm. Assumes every block is reachable."""
    preds = predecessors(blocks)
    order = reverse_postorder(blocks, entry)
    number = {name: n for n, name in enumerate(order)}
    idom = {entry: entry}

    def intersect(a, b):
        while a != b:
            while number[a] > number[b]:
                a = idom[a]
            while number[b] > number[a]:
                b = idom[b]
        return a

    changed = True
    while changed:
        changed = False
        for name in order[1:]:
            new = reduce(intersect, [p for p in preds[name] if p in idom])
            if idom.get(name) != new:
                idom[name], changed = new, True
    return idom


def dominance_frontiers(blocks, idom):
    frontier = {name: set() for name in blocks}
    for join, preds in predecessors(blocks).items():
        if len(preds) < 2:
            continue
        for runner in preds:
            while runner != idom[join]:
                frontier[runner].add(join)
                runner = idom[runner]
    return frontier


def global_names(blocks):
    """Names that some block reads before writing: only these can need a phi."""
    names = set()
    for block in blocks.values():
        written = set()
        for ins in block.code:
            names |= {a for a in ins.args if isinstance(a, str) and a not in written}
            written.add(ins.dest)
    return names


def place_phis(blocks, frontier, semi_pruned=True):
    def_blocks = defaultdict(list)
    for name, block in blocks.items():
        for ins in block.code:
            if ins.dest:
                def_blocks[ins.dest].append(name)
    wanted = global_names(blocks) if semi_pruned else set(def_blocks)

    for var, sites in def_blocks.items():
        if var not in wanted:
            continue
        work = list(sites)
        while work:
            for join in sorted(frontier[work.pop()]):
                if var not in blocks[join].phis:
                    blocks[join].phis[var] = Phi(var, var)
                    work.append(join)  # the phi is itself a new definition


def rename(blocks, idom, entry):
    count = defaultdict(int)
    stack = defaultdict(list)

    def fresh(var, pushed):
        count[var] += 1
        stack[var].append(f"{var}{count[var]}")
        pushed.append(var)
        return stack[var][-1]

    def current(var):
        return stack[var][-1] if stack[var] else "undef"

    def visit(name):
        block, pushed = blocks[name], []
        for phi in block.phis.values():
            phi.dest = fresh(phi.var, pushed)
        for ins in block.code:
            ins.args = [current(a) if isinstance(a, str) else a for a in ins.args]
            if ins.dest:
                ins.dest = fresh(ins.dest, pushed)
        for succ in block.succs:
            for phi in blocks[succ].phis.values():
                phi.args[name] = current(phi.var)
        for child in sorted(b for b in blocks if idom[b] == name and b != entry):
            visit(child)
        for var in pushed:
            stack[var].pop()

    visit(entry)


def show(blocks):
    for name, block in blocks.items():
        print(f"{name}:")
        for phi in block.phis.values():
            args = ", ".join(f"{p}: {a}" for p, a in sorted(phi.args.items()))
            print(f"    {phi.dest} = phi({args})")
        for ins in block.code:
            args = [str(a) for a in ins.args]
            if ins.op == "br":
                print(f"    br {args[0]} ? {block.succs[0]} : {block.succs[1]}")
            elif ins.op == "ret":
                print(f"    ret {args[0]}")
            elif ins.op == "param":
                print(f"    {ins.dest} = param")
            elif ins.op == "copy":
                print(f"    {ins.dest} = {args[0]}")
            else:
                print(f"    {ins.dest} = {args[0]} {ins.op} {args[1]}")
        if len(block.succs) == 1:
            print(f"    jump {block.succs[0]}")


def build_ssa(blocks, entry="B0", semi_pruned=True):
    idom = immediate_dominators(blocks, entry)
    frontier = dominance_frontiers(blocks, idom)
    place_phis(blocks, frontier, semi_pruned)
    rename(blocks, idom, entry)
    return idom, frontier


if __name__ == "__main__":
    blocks = example()
    idom, frontier = build_ssa(blocks)
    for name in blocks:
        print(f"{name}  idom={idom[name]}  frontier={sorted(frontier[name])}")
    print()
    show(blocks)
```

The output, from Python 3.13 on a 4 vCPU cloud VM:

```text
B0  idom=B0  frontier=[]
B1  idom=B0  frontier=['B1']
B2  idom=B1  frontier=['B1']
B3  idom=B2  frontier=['B4']
B4  idom=B2  frontier=['B1']
B5  idom=B1  frontier=[]

B0:
    n1 = param
    i1 = 0
    s1 = 0
    k1 = 1
    d1 = 0
    jump B1
B1:
    i2 = phi(B0: i1, B4: i3)
    s2 = phi(B0: s1, B4: s3)
    k2 = phi(B0: k1, B4: k4)
    d2 = phi(B0: d1, B4: d3)
    more1 = i2 < n1
    br more1 ? B2 : B5
B2:
    moved1 = k2 != 1
    br moved1 ? B3 : B4
B3:
    k3 = 2
    jump B4
B4:
    k4 = phi(B2: k2, B3: k3)
    s3 = s2 + k4
    d3 = d2 + i2
    i3 = i2 + 1
    jump B1
B5:
    ret s2
```

:::callout success "Differential testing"
I also ran it against 200,000 random CFGs of up to nine blocks, including irreducible ones. The `idom` results matched the set equation, the frontiers matched the definition, and an interpreter got the same results before and after conversion. For code like this, that kind of differential test is worth far more than three hand-picked examples.
:::

Notice something about this output. Delete every subscript and every phi and you have the original program back. Freshly built SSA is that well behaved because the versions of one variable never need to be alive at the same moment. Keep that in mind, because optimization breaks it.

:::eyebrow part two: cashing it in
:::

## What SSA makes easy

Each name has one definition, so a fact about a name ("this is 1") is true everywhere the name appears. There is no need to track it per program point. And from a definition you can jump straight to its uses, so when a fact changes you revisit only the instructions that care.

:::signals
:::signal Facts are global
A fact about a name holds everywhere the name appears, so there is nothing to track per program point.
:::
:::signal Uses are one hop away
When a value changes, only its users go back on the worklist.
:::
:::signal Merges are explicit
Every place where information has to be combined is a phi you can see.
:::
:::

### Constant propagation

Give every name one of three states: `⊤` (no evidence yet), a specific constant, or `⊥` (not a constant). At a phi, combine the incoming states with the meet:

:::matrix
| meet of | gives |
|---|---|
| `⊤` and anything x | x |
| c and c | c |
| two different constants | `⊥` |
| `⊥` and anything | `⊥` |
:::

:::mermaid
graph TD
  T["top: no evidence yet"] --> C0["0"]
  T --> C1["1"]
  T --> C2["2"]
  C0 --> B["bottom: not a constant"]
  C1 --> B
  C2 --> B
:::

A cautious analysis only calls something constant once all its inputs are proven constant. It gets stuck immediately: `k2` depends on `k4`, and `k4` depends on `k2`. An optimistic analysis starts everything at `⊤` and lowers a name only when forced to, so a cycle that is consistently 1 stays 1.

Optimism alone is still not enough, because `k4` also has the argument `k3 = 2`, and the meet of 1 and 2 is `⊥`. Wegman and Zadeck's **sparse conditional constant propagation** (SCCP) adds the second half: track which CFG edges can execute, and ignore phi arguments on edges that can't. Both facts start optimistic and feed each other.

Watch both facts grow together. Dashed edges have not been shown to execute; the panel shows each name's current value.

:::diagram-sequence
:::step "Start optimistic: every name is top (no evidence) and no edge is executable. B0 runs: k1 is 1, the parameter n1 is bottom."
<svg viewBox="0 0 640 284" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="SCCP step 1">
<defs><marker id="ssacp1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<path d="M200 46 L200 62" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="3 4" opacity=".55" marker-end="url(#ssacp1)"/>
<path d="M200 102 L200 120" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="3 4" opacity=".55" marker-end="url(#ssacp1)"/>
<path d="M265 72 Q355 72 355 120" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="3 4" opacity=".55" marker-end="url(#ssacp1)"/>
<path d="M135 140 Q65 140 65 178" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="3 4" opacity=".55" marker-end="url(#ssacp1)"/>
<path d="M200 160 L200 236" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="3 4" opacity=".55" marker-end="url(#ssacp1)"/>
<path d="M65 218 Q65 256 135 256" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="3 4" opacity=".55" marker-end="url(#ssacp1)"/>
<path d="M265 256 C310 256 310 92 265 92" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="3 4" opacity=".55" marker-end="url(#ssacp1)"/>
<rect x="135" y="6" width="130" height="40" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="200" y="30" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B0: k1 = 1</text>
<rect x="135" y="62" width="130" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="200" y="86" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B1: k2 = phi</text>
<rect x="135" y="120" width="130" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="200" y="144" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B2: k2 != 1 ?</text>
<rect x="10" y="178" width="110" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="65" y="202" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B3: k3 = 2</text>
<rect x="135" y="236" width="130" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="200" y="260" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B4: k4 = phi</text>
<rect x="300" y="120" width="110" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="355" y="144" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B5: return s2</text>
<rect x="430" y="6" width="200" height="270" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="530" y="26" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">lattice values</text>
<rect x="440" y="34" width="180" height="19" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="452" y="48" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">n1</text>
<text x="606" y="48" text-anchor="end" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">⊥</text>
<rect x="440" y="54" width="180" height="19" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="452" y="68" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">k1</text>
<text x="606" y="68" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">1</text>
<text x="452" y="88" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">i2</text>
<text x="606" y="88" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">⊤</text>
<text x="452" y="108" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">s2</text>
<text x="606" y="108" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">⊤</text>
<text x="452" y="128" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">d2</text>
<text x="606" y="128" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">⊤</text>
<text x="452" y="148" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">k2</text>
<text x="606" y="148" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">⊤</text>
<text x="452" y="168" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">moved1</text>
<text x="606" y="168" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">⊤</text>
<text x="452" y="188" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">k4</text>
<text x="606" y="188" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">⊤</text>
<text x="452" y="208" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">s3</text>
<text x="606" y="208" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">⊤</text>
<text x="452" y="228" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">d3</text>
<text x="606" y="228" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">⊤</text>
<text x="452" y="248" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">i3</text>
<text x="606" y="248" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">⊤</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 518" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="SCCP step 1">
<defs><marker id="ssacp1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<path d="M172 50.9 L172 68.5" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="3 4" opacity=".55" marker-end="url(#ssacp1)" />
<path d="M172 112.8 L172 132.7" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="3 4" opacity=".55" marker-end="url(#ssacp1)" />
<path d="M232 79.6 Q315 79.6 315 132.7" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="3 4" opacity=".55" marker-end="url(#ssacp1)" />
<path d="M112 154.8 Q52 154.8 52 196.8" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="3 4" opacity=".55" marker-end="url(#ssacp1)" />
<path d="M172 176.9 L172 260.9" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="3 4" opacity=".55" marker-end="url(#ssacp1)" />
<path d="M52 241 Q52 283 112 283" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="3 4" opacity=".55" marker-end="url(#ssacp1)" />
<path d="M232 283 C262 283 262 101.7 232 101.7" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="3 4" opacity=".55" marker-end="url(#ssacp1)" />
<rect x="112" y="6.6" width="120" height="44.2" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="172" y="33.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B0: k1 = 1</text>
<rect x="112" y="68.5" width="120" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="172" y="95.4" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B1: k2 = phi</text>
<rect x="112" y="132.7" width="120" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="172" y="159.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B2: k2 != 1 ?</text>
<rect x="4" y="196.8" width="96" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="52" y="223.6" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B3: k3 = 2</text>
<rect x="112" y="260.9" width="120" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="172" y="287.8" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B4: k4 = phi</text>
<rect x="262" y="132.7" width="106" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="315" y="159.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B5: return s2</text>
<rect x="4" y="322" width="364" height="186" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="186" y="344" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">lattice values</text>
<rect x="12" y="354" width="170" height="23" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="24" y="370.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">n1</text>
<text x="170" y="371" text-anchor="end" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">⊥</text>
<rect x="12" y="379" width="170" height="23" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="24" y="395.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">k1</text>
<text x="170" y="396" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">1</text>
<text x="24" y="420.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">i2</text>
<text x="170" y="421" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">⊤</text>
<text x="24" y="445.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">s2</text>
<text x="170" y="446" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">⊤</text>
<text x="24" y="470.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">d2</text>
<text x="170" y="471" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">⊤</text>
<text x="24" y="495.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">k2</text>
<text x="170" y="496" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">⊤</text>
<text x="202" y="370.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">moved1</text>
<text x="348" y="371" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">⊤</text>
<text x="202" y="395.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">k4</text>
<text x="348" y="396" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">⊤</text>
<text x="202" y="420.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">s3</text>
<text x="348" y="421" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">⊤</text>
<text x="202" y="445.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">d3</text>
<text x="348" y="446" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">⊤</text>
<text x="202" y="470.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">i3</text>
<text x="348" y="471" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">⊤</text>
</svg>
:::
:::step "The header is reached only from B0, so k2 meets just k1 and is 1. The loop test depends on n1, so both exits open."
<svg viewBox="0 0 640 284" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="SCCP step 2">
<defs><marker id="ssacp2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<path d="M200 46 L200 62" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssacp2)"/>
<path d="M200 102 L200 120" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssacp2)"/>
<path d="M265 72 Q355 72 355 120" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssacp2)"/>
<path d="M135 140 Q65 140 65 178" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="3 4" opacity=".55" marker-end="url(#ssacp2)"/>
<path d="M200 160 L200 236" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="3 4" opacity=".55" marker-end="url(#ssacp2)"/>
<path d="M65 218 Q65 256 135 256" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="3 4" opacity=".55" marker-end="url(#ssacp2)"/>
<path d="M265 256 C310 256 310 92 265 92" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="3 4" opacity=".55" marker-end="url(#ssacp2)"/>
<rect x="135" y="6" width="130" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="200" y="30" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B0: k1 = 1</text>
<rect x="135" y="62" width="130" height="40" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="200" y="86" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B1: k2 = phi</text>
<rect x="135" y="120" width="130" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="200" y="144" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B2: k2 != 1 ?</text>
<rect x="10" y="178" width="110" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="65" y="202" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B3: k3 = 2</text>
<rect x="135" y="236" width="130" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="200" y="260" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B4: k4 = phi</text>
<rect x="300" y="120" width="110" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="355" y="144" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B5: return s2</text>
<rect x="430" y="6" width="200" height="270" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="530" y="26" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">lattice values</text>
<text x="452" y="48" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">n1</text>
<text x="606" y="48" text-anchor="end" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">⊥</text>
<text x="452" y="68" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">k1</text>
<text x="606" y="68" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">1</text>
<rect x="440" y="74" width="180" height="19" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="452" y="88" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">i2</text>
<text x="606" y="88" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">0</text>
<rect x="440" y="94" width="180" height="19" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="452" y="108" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">s2</text>
<text x="606" y="108" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">0</text>
<rect x="440" y="114" width="180" height="19" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="452" y="128" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">d2</text>
<text x="606" y="128" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">0</text>
<rect x="440" y="134" width="180" height="19" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="452" y="148" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">k2</text>
<text x="606" y="148" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">1</text>
<text x="452" y="168" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">moved1</text>
<text x="606" y="168" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">⊤</text>
<text x="452" y="188" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">k4</text>
<text x="606" y="188" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">⊤</text>
<text x="452" y="208" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">s3</text>
<text x="606" y="208" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">⊤</text>
<text x="452" y="228" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">d3</text>
<text x="606" y="228" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">⊤</text>
<text x="452" y="248" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">i3</text>
<text x="606" y="248" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">⊤</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 518" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="SCCP step 2">
<defs><marker id="ssacp2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<path d="M172 50.9 L172 68.5" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssacp2)" />
<path d="M172 112.8 L172 132.7" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssacp2)" />
<path d="M232 79.6 Q315 79.6 315 132.7" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssacp2)" />
<path d="M112 154.8 Q52 154.8 52 196.8" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="3 4" opacity=".55" marker-end="url(#ssacp2)" />
<path d="M172 176.9 L172 260.9" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="3 4" opacity=".55" marker-end="url(#ssacp2)" />
<path d="M52 241 Q52 283 112 283" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="3 4" opacity=".55" marker-end="url(#ssacp2)" />
<path d="M232 283 C262 283 262 101.7 232 101.7" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="3 4" opacity=".55" marker-end="url(#ssacp2)" />
<rect x="112" y="6.6" width="120" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="172" y="33.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B0: k1 = 1</text>
<rect x="112" y="68.5" width="120" height="44.2" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="172" y="95.4" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B1: k2 = phi</text>
<rect x="112" y="132.7" width="120" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="172" y="159.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B2: k2 != 1 ?</text>
<rect x="4" y="196.8" width="96" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="52" y="223.6" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B3: k3 = 2</text>
<rect x="112" y="260.9" width="120" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="172" y="287.8" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B4: k4 = phi</text>
<rect x="262" y="132.7" width="106" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="315" y="159.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B5: return s2</text>
<rect x="4" y="322" width="364" height="186" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="186" y="344" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">lattice values</text>
<text x="24" y="370.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">n1</text>
<text x="170" y="371" text-anchor="end" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">⊥</text>
<text x="24" y="395.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">k1</text>
<text x="170" y="396" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">1</text>
<rect x="12" y="404" width="170" height="23" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="24" y="420.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">i2</text>
<text x="170" y="421" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">0</text>
<rect x="12" y="429" width="170" height="23" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="24" y="445.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">s2</text>
<text x="170" y="446" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">0</text>
<rect x="12" y="454" width="170" height="23" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="24" y="470.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">d2</text>
<text x="170" y="471" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">0</text>
<rect x="12" y="479" width="170" height="23" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="24" y="495.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">k2</text>
<text x="170" y="496" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">1</text>
<text x="202" y="370.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">moved1</text>
<text x="348" y="371" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">⊤</text>
<text x="202" y="395.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">k4</text>
<text x="348" y="396" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">⊤</text>
<text x="202" y="420.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">s3</text>
<text x="348" y="421" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">⊤</text>
<text x="202" y="445.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">d3</text>
<text x="348" y="446" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">⊤</text>
<text x="202" y="470.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">i3</text>
<text x="348" y="471" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">⊤</text>
</svg>
:::
:::step "In B2, moved1 is 1 != 1, which is false. Only the edge to B4 opens. B3 stays unreached."
<svg viewBox="0 0 640 284" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="SCCP step 3">
<defs><marker id="ssacp3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<path d="M200 46 L200 62" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssacp3)"/>
<path d="M200 102 L200 120" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssacp3)"/>
<path d="M265 72 Q355 72 355 120" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssacp3)"/>
<path d="M135 140 Q65 140 65 178" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="3 4" opacity=".55" marker-end="url(#ssacp3)"/>
<path d="M200 160 L200 236" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssacp3)"/>
<path d="M65 218 Q65 256 135 256" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="3 4" opacity=".55" marker-end="url(#ssacp3)"/>
<path d="M265 256 C310 256 310 92 265 92" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="3 4" opacity=".55" marker-end="url(#ssacp3)"/>
<rect x="135" y="6" width="130" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="200" y="30" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B0: k1 = 1</text>
<rect x="135" y="62" width="130" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="200" y="86" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B1: k2 = phi</text>
<rect x="135" y="120" width="130" height="40" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="200" y="144" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B2: k2 != 1 ?</text>
<rect x="10" y="178" width="110" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="4 4"/>
<text x="65" y="202" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">B3: k3 = 2</text>
<rect x="135" y="236" width="130" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="200" y="260" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B4: k4 = phi</text>
<rect x="300" y="120" width="110" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="355" y="144" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B5: return s2</text>
<rect x="430" y="6" width="200" height="270" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="530" y="26" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">lattice values</text>
<text x="452" y="48" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">n1</text>
<text x="606" y="48" text-anchor="end" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">⊥</text>
<text x="452" y="68" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">k1</text>
<text x="606" y="68" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">1</text>
<text x="452" y="88" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">i2</text>
<text x="606" y="88" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">0</text>
<text x="452" y="108" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">s2</text>
<text x="606" y="108" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">0</text>
<text x="452" y="128" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">d2</text>
<text x="606" y="128" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">0</text>
<text x="452" y="148" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">k2</text>
<text x="606" y="148" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">1</text>
<rect x="440" y="154" width="180" height="19" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="452" y="168" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">moved1</text>
<text x="606" y="168" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">0</text>
<text x="452" y="188" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">k4</text>
<text x="606" y="188" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">⊤</text>
<text x="452" y="208" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">s3</text>
<text x="606" y="208" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">⊤</text>
<text x="452" y="228" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">d3</text>
<text x="606" y="228" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">⊤</text>
<text x="452" y="248" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">i3</text>
<text x="606" y="248" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">⊤</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 518" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="SCCP step 3">
<defs><marker id="ssacp3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<path d="M172 50.9 L172 68.5" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssacp3)" />
<path d="M172 112.8 L172 132.7" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssacp3)" />
<path d="M232 79.6 Q315 79.6 315 132.7" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssacp3)" />
<path d="M112 154.8 Q52 154.8 52 196.8" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="3 4" opacity=".55" marker-end="url(#ssacp3)" />
<path d="M172 176.9 L172 260.9" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssacp3)" />
<path d="M52 241 Q52 283 112 283" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="3 4" opacity=".55" marker-end="url(#ssacp3)" />
<path d="M232 283 C262 283 262 101.7 232 101.7" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="3 4" opacity=".55" marker-end="url(#ssacp3)" />
<rect x="112" y="6.6" width="120" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="172" y="33.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B0: k1 = 1</text>
<rect x="112" y="68.5" width="120" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="172" y="95.4" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B1: k2 = phi</text>
<rect x="112" y="132.7" width="120" height="44.2" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="172" y="159.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B2: k2 != 1 ?</text>
<rect x="4" y="196.8" width="96" height="44.2" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="4 4" />
<text x="52" y="223.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">B3: k3 = 2</text>
<rect x="112" y="260.9" width="120" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="172" y="287.8" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B4: k4 = phi</text>
<rect x="262" y="132.7" width="106" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="315" y="159.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B5: return s2</text>
<rect x="4" y="322" width="364" height="186" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="186" y="344" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">lattice values</text>
<text x="24" y="370.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">n1</text>
<text x="170" y="371" text-anchor="end" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">⊥</text>
<text x="24" y="395.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">k1</text>
<text x="170" y="396" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">1</text>
<text x="24" y="420.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">i2</text>
<text x="170" y="421" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">0</text>
<text x="24" y="445.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">s2</text>
<text x="170" y="446" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">0</text>
<text x="24" y="470.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">d2</text>
<text x="170" y="471" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">0</text>
<text x="24" y="495.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">k2</text>
<text x="170" y="496" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">1</text>
<rect x="190" y="354" width="170" height="23" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="202" y="370.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">moved1</text>
<text x="348" y="371" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">0</text>
<text x="202" y="395.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">k4</text>
<text x="348" y="396" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">⊤</text>
<text x="202" y="420.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">s3</text>
<text x="348" y="421" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">⊤</text>
<text x="202" y="445.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">d3</text>
<text x="348" y="446" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">⊤</text>
<text x="202" y="470.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">i3</text>
<text x="348" y="471" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">⊤</text>
</svg>
:::
:::step "In B4 the phi meets only the argument on the live edge, so k4 is 1. The argument k3 = 2 is ignored."
<svg viewBox="0 0 640 284" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="SCCP step 4">
<defs><marker id="ssacp4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<path d="M200 46 L200 62" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssacp4)"/>
<path d="M200 102 L200 120" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssacp4)"/>
<path d="M265 72 Q355 72 355 120" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssacp4)"/>
<path d="M135 140 Q65 140 65 178" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="3 4" opacity=".55" marker-end="url(#ssacp4)"/>
<path d="M200 160 L200 236" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssacp4)"/>
<path d="M65 218 Q65 256 135 256" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="3 4" opacity=".55" marker-end="url(#ssacp4)"/>
<path d="M265 256 C310 256 310 92 265 92" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="3 4" opacity=".55" marker-end="url(#ssacp4)"/>
<rect x="135" y="6" width="130" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="200" y="30" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B0: k1 = 1</text>
<rect x="135" y="62" width="130" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="200" y="86" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B1: k2 = phi</text>
<rect x="135" y="120" width="130" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="200" y="144" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B2: k2 != 1 ?</text>
<rect x="10" y="178" width="110" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="4 4"/>
<text x="65" y="202" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">B3: k3 = 2</text>
<rect x="135" y="236" width="130" height="40" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="200" y="260" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B4: k4 = phi</text>
<rect x="300" y="120" width="110" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="355" y="144" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B5: return s2</text>
<rect x="430" y="6" width="200" height="270" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="530" y="26" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">lattice values</text>
<text x="452" y="48" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">n1</text>
<text x="606" y="48" text-anchor="end" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">⊥</text>
<text x="452" y="68" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">k1</text>
<text x="606" y="68" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">1</text>
<text x="452" y="88" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">i2</text>
<text x="606" y="88" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">0</text>
<text x="452" y="108" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">s2</text>
<text x="606" y="108" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">0</text>
<text x="452" y="128" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">d2</text>
<text x="606" y="128" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">0</text>
<text x="452" y="148" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">k2</text>
<text x="606" y="148" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">1</text>
<text x="452" y="168" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">moved1</text>
<text x="606" y="168" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">0</text>
<rect x="440" y="174" width="180" height="19" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="452" y="188" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">k4</text>
<text x="606" y="188" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">1</text>
<rect x="440" y="194" width="180" height="19" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="452" y="208" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">s3</text>
<text x="606" y="208" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">1</text>
<rect x="440" y="214" width="180" height="19" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="452" y="228" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">d3</text>
<text x="606" y="228" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">0</text>
<rect x="440" y="234" width="180" height="19" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="452" y="248" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">i3</text>
<text x="606" y="248" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">1</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 518" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="SCCP step 4">
<defs><marker id="ssacp4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<path d="M172 50.9 L172 68.5" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssacp4)" />
<path d="M172 112.8 L172 132.7" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssacp4)" />
<path d="M232 79.6 Q315 79.6 315 132.7" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssacp4)" />
<path d="M112 154.8 Q52 154.8 52 196.8" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="3 4" opacity=".55" marker-end="url(#ssacp4)" />
<path d="M172 176.9 L172 260.9" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssacp4)" />
<path d="M52 241 Q52 283 112 283" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="3 4" opacity=".55" marker-end="url(#ssacp4)" />
<path d="M232 283 C262 283 262 101.7 232 101.7" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="3 4" opacity=".55" marker-end="url(#ssacp4)" />
<rect x="112" y="6.6" width="120" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="172" y="33.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B0: k1 = 1</text>
<rect x="112" y="68.5" width="120" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="172" y="95.4" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B1: k2 = phi</text>
<rect x="112" y="132.7" width="120" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="172" y="159.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B2: k2 != 1 ?</text>
<rect x="4" y="196.8" width="96" height="44.2" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="4 4" />
<text x="52" y="223.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">B3: k3 = 2</text>
<rect x="112" y="260.9" width="120" height="44.2" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="172" y="287.8" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B4: k4 = phi</text>
<rect x="262" y="132.7" width="106" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="315" y="159.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B5: return s2</text>
<rect x="4" y="322" width="364" height="186" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="186" y="344" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">lattice values</text>
<text x="24" y="370.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">n1</text>
<text x="170" y="371" text-anchor="end" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">⊥</text>
<text x="24" y="395.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">k1</text>
<text x="170" y="396" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">1</text>
<text x="24" y="420.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">i2</text>
<text x="170" y="421" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">0</text>
<text x="24" y="445.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">s2</text>
<text x="170" y="446" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">0</text>
<text x="24" y="470.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">d2</text>
<text x="170" y="471" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">0</text>
<text x="24" y="495.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">k2</text>
<text x="170" y="496" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">1</text>
<text x="202" y="370.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">moved1</text>
<text x="348" y="371" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">0</text>
<rect x="190" y="379" width="170" height="23" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="202" y="395.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">k4</text>
<text x="348" y="396" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">1</text>
<rect x="190" y="404" width="170" height="23" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="202" y="420.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">s3</text>
<text x="348" y="421" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">1</text>
<rect x="190" y="429" width="170" height="23" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="202" y="445.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">d3</text>
<text x="348" y="446" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">0</text>
<rect x="190" y="454" width="170" height="23" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="202" y="470.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">i3</text>
<text x="348" y="471" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">1</text>
</svg>
:::
:::step "The back edge opens. i2 and s2 meet 0 with 1 and fall to bottom, d2 follows once d3 does. k2 meets 1 with 1 and stays put."
<svg viewBox="0 0 640 284" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="SCCP step 5">
<defs><marker id="ssacp5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<path d="M200 46 L200 62" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssacp5)"/>
<path d="M200 102 L200 120" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssacp5)"/>
<path d="M265 72 Q355 72 355 120" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssacp5)"/>
<path d="M135 140 Q65 140 65 178" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="3 4" opacity=".55" marker-end="url(#ssacp5)"/>
<path d="M200 160 L200 236" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssacp5)"/>
<path d="M65 218 Q65 256 135 256" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="3 4" opacity=".55" marker-end="url(#ssacp5)"/>
<path d="M265 256 C310 256 310 92 265 92" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssacp5)"/>
<rect x="135" y="6" width="130" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="200" y="30" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B0: k1 = 1</text>
<rect x="135" y="62" width="130" height="40" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="200" y="86" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B1: k2 = phi</text>
<rect x="135" y="120" width="130" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="200" y="144" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B2: k2 != 1 ?</text>
<rect x="10" y="178" width="110" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="4 4"/>
<text x="65" y="202" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">B3: k3 = 2</text>
<rect x="135" y="236" width="130" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="200" y="260" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B4: k4 = phi</text>
<rect x="300" y="120" width="110" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="355" y="144" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B5: return s2</text>
<rect x="430" y="6" width="200" height="270" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="530" y="26" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">lattice values</text>
<text x="452" y="48" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">n1</text>
<text x="606" y="48" text-anchor="end" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">⊥</text>
<text x="452" y="68" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">k1</text>
<text x="606" y="68" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">1</text>
<rect x="440" y="74" width="180" height="19" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="452" y="88" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">i2</text>
<text x="606" y="88" text-anchor="end" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">⊥</text>
<rect x="440" y="94" width="180" height="19" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="452" y="108" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">s2</text>
<text x="606" y="108" text-anchor="end" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">⊥</text>
<rect x="440" y="114" width="180" height="19" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="452" y="128" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">d2</text>
<text x="606" y="128" text-anchor="end" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">⊥</text>
<text x="452" y="148" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">k2</text>
<text x="606" y="148" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">1</text>
<text x="452" y="168" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">moved1</text>
<text x="606" y="168" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">0</text>
<text x="452" y="188" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">k4</text>
<text x="606" y="188" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">1</text>
<rect x="440" y="194" width="180" height="19" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="452" y="208" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">s3</text>
<text x="606" y="208" text-anchor="end" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">⊥</text>
<rect x="440" y="214" width="180" height="19" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="452" y="228" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">d3</text>
<text x="606" y="228" text-anchor="end" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">⊥</text>
<rect x="440" y="234" width="180" height="19" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="452" y="248" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">i3</text>
<text x="606" y="248" text-anchor="end" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">⊥</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 518" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="SCCP step 5">
<defs><marker id="ssacp5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<path d="M172 50.9 L172 68.5" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssacp5)" />
<path d="M172 112.8 L172 132.7" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssacp5)" />
<path d="M232 79.6 Q315 79.6 315 132.7" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssacp5)" />
<path d="M112 154.8 Q52 154.8 52 196.8" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="3 4" opacity=".55" marker-end="url(#ssacp5)" />
<path d="M172 176.9 L172 260.9" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssacp5)" />
<path d="M52 241 Q52 283 112 283" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="3 4" opacity=".55" marker-end="url(#ssacp5)" />
<path d="M232 283 C262 283 262 101.7 232 101.7" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssacp5)" />
<rect x="112" y="6.6" width="120" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="172" y="33.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B0: k1 = 1</text>
<rect x="112" y="68.5" width="120" height="44.2" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="172" y="95.4" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B1: k2 = phi</text>
<rect x="112" y="132.7" width="120" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="172" y="159.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B2: k2 != 1 ?</text>
<rect x="4" y="196.8" width="96" height="44.2" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="4 4" />
<text x="52" y="223.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">B3: k3 = 2</text>
<rect x="112" y="260.9" width="120" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="172" y="287.8" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B4: k4 = phi</text>
<rect x="262" y="132.7" width="106" height="44.2" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="315" y="159.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B5: return s2</text>
<rect x="4" y="322" width="364" height="186" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="186" y="344" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">lattice values</text>
<text x="24" y="370.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">n1</text>
<text x="170" y="371" text-anchor="end" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">⊥</text>
<text x="24" y="395.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">k1</text>
<text x="170" y="396" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">1</text>
<rect x="12" y="404" width="170" height="23" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="24" y="420.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">i2</text>
<text x="170" y="421" text-anchor="end" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">⊥</text>
<rect x="12" y="429" width="170" height="23" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="24" y="445.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">s2</text>
<text x="170" y="446" text-anchor="end" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">⊥</text>
<rect x="12" y="454" width="170" height="23" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="24" y="470.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">d2</text>
<text x="170" y="471" text-anchor="end" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">⊥</text>
<text x="24" y="495.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">k2</text>
<text x="170" y="496" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">1</text>
<text x="202" y="370.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">moved1</text>
<text x="348" y="371" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">0</text>
<text x="202" y="395.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">k4</text>
<text x="348" y="396" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">1</text>
<rect x="190" y="404" width="170" height="23" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="202" y="420.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">s3</text>
<text x="348" y="421" text-anchor="end" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">⊥</text>
<rect x="190" y="429" width="170" height="23" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="202" y="445.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">d3</text>
<text x="348" y="446" text-anchor="end" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">⊥</text>
<rect x="190" y="454" width="170" height="23" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="202" y="470.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">i3</text>
<text x="348" y="471" text-anchor="end" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">⊥</text>
</svg>
:::
:::step "Fixed point. k2 and k4 are 1, moved1 is false, and B3 never became reachable, so the whole if can go."
<svg viewBox="0 0 640 284" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="SCCP step 6">
<defs><marker id="ssacp6" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<path d="M200 46 L200 62" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssacp6)"/>
<path d="M200 102 L200 120" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssacp6)"/>
<path d="M265 72 Q355 72 355 120" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssacp6)"/>
<path d="M135 140 Q65 140 65 178" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="3 4" opacity=".55" marker-end="url(#ssacp6)"/>
<path d="M200 160 L200 236" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssacp6)"/>
<path d="M65 218 Q65 256 135 256" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="3 4" opacity=".55" marker-end="url(#ssacp6)"/>
<path d="M265 256 C310 256 310 92 265 92" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssacp6)"/>
<rect x="135" y="6" width="130" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="200" y="30" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B0: k1 = 1</text>
<rect x="135" y="62" width="130" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="200" y="86" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B1: k2 = phi</text>
<rect x="135" y="120" width="130" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="200" y="144" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B2: k2 != 1 ?</text>
<rect x="10" y="178" width="110" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="4 4"/>
<text x="65" y="202" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">B3: k3 = 2</text>
<rect x="135" y="236" width="130" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="200" y="260" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B4: k4 = phi</text>
<rect x="300" y="120" width="110" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="355" y="144" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">B5: return s2</text>
<rect x="430" y="6" width="200" height="270" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="530" y="26" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">lattice values</text>
<text x="452" y="48" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">n1</text>
<text x="606" y="48" text-anchor="end" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">⊥</text>
<text x="452" y="68" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">k1</text>
<text x="606" y="68" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">1</text>
<text x="452" y="88" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">i2</text>
<text x="606" y="88" text-anchor="end" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">⊥</text>
<text x="452" y="108" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">s2</text>
<text x="606" y="108" text-anchor="end" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">⊥</text>
<text x="452" y="128" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">d2</text>
<text x="606" y="128" text-anchor="end" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">⊥</text>
<rect x="440" y="134" width="180" height="19" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="452" y="148" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">k2</text>
<text x="606" y="148" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">1</text>
<rect x="440" y="154" width="180" height="19" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="452" y="168" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">moved1</text>
<text x="606" y="168" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">0</text>
<rect x="440" y="174" width="180" height="19" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="452" y="188" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">k4</text>
<text x="606" y="188" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">1</text>
<text x="452" y="208" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">s3</text>
<text x="606" y="208" text-anchor="end" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">⊥</text>
<text x="452" y="228" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">d3</text>
<text x="606" y="228" text-anchor="end" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">⊥</text>
<text x="452" y="248" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">i3</text>
<text x="606" y="248" text-anchor="end" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">⊥</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 518" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="SCCP step 6">
<defs><marker id="ssacp6" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<path d="M172 50.9 L172 68.5" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssacp6)" />
<path d="M172 112.8 L172 132.7" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssacp6)" />
<path d="M232 79.6 Q315 79.6 315 132.7" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssacp6)" />
<path d="M112 154.8 Q52 154.8 52 196.8" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="3 4" opacity=".55" marker-end="url(#ssacp6)" />
<path d="M172 176.9 L172 260.9" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssacp6)" />
<path d="M52 241 Q52 283 112 283" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="3 4" opacity=".55" marker-end="url(#ssacp6)" />
<path d="M232 283 C262 283 262 101.7 232 101.7" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssacp6)" />
<rect x="112" y="6.6" width="120" height="44.2" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="172" y="33.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B0: k1 = 1</text>
<rect x="112" y="68.5" width="120" height="44.2" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="172" y="95.4" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B1: k2 = phi</text>
<rect x="112" y="132.7" width="120" height="44.2" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="172" y="159.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B2: k2 != 1 ?</text>
<rect x="4" y="196.8" width="96" height="44.2" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="4 4" />
<text x="52" y="223.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">B3: k3 = 2</text>
<rect x="112" y="260.9" width="120" height="44.2" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="172" y="287.8" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B4: k4 = phi</text>
<rect x="262" y="132.7" width="106" height="44.2" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="315" y="159.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">B5: return s2</text>
<rect x="4" y="322" width="364" height="186" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="186" y="344" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">lattice values</text>
<text x="24" y="370.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">n1</text>
<text x="170" y="371" text-anchor="end" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">⊥</text>
<text x="24" y="395.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">k1</text>
<text x="170" y="396" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">1</text>
<text x="24" y="420.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">i2</text>
<text x="170" y="421" text-anchor="end" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">⊥</text>
<text x="24" y="445.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">s2</text>
<text x="170" y="446" text-anchor="end" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">⊥</text>
<text x="24" y="470.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">d2</text>
<text x="170" y="471" text-anchor="end" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">⊥</text>
<rect x="12" y="479" width="170" height="23" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="24" y="495.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">k2</text>
<text x="170" y="496" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">1</text>
<rect x="190" y="354" width="170" height="23" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="202" y="370.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">moved1</text>
<text x="348" y="371" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">0</text>
<rect x="190" y="379" width="170" height="23" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="202" y="395.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">k4</text>
<text x="348" y="396" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">1</text>
<text x="202" y="420.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">s3</text>
<text x="348" y="421" text-anchor="end" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">⊥</text>
<text x="202" y="445.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">d3</text>
<text x="348" y="446" text-anchor="end" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">⊥</text>
<text x="202" y="470.5" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">i3</text>
<text x="348" y="471" text-anchor="end" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">⊥</text>
</svg>
:::
:::

:::details "The same five moves in text"
1. B0 runs. `i1`, `s1`, `d1` are 0, `k1` is 1, the parameter `n1` is `⊥`.
2. The header is reached only from B0, so `i2`, `s2`, `d2` are 0 and `k2` is 1. `more1` depends on `n1`, so both of its edges become executable.
3. In B2, `moved1` is `1 != 1`, false. Only the edge to B4 becomes executable. B3 stays unreached.
4. In B4, `k4` meets only the argument from B2, so it is 1. `s3` and `i3` are 1, `d3` is 0.
5. The back edge is now executable. `i2` and `s2` meet 0 with 1 and drop to `⊥`, and `d2` follows once `d3` does. `k2` meets 1 with 1 and stays put.
:::

Nothing else moves. Each name can only be lowered twice, from `⊤` to a constant and from there to `⊥`, so the work stays small however many times the loop would run.

:::callout danger "A deadlock that optimism breaks"
Running constant folding and unreachable code removal alternately cannot find this. Each waits for the other to go first: B3 is dead only if `k` is 1, and `k` is obviously 1 only if B3 is dead.
:::

### Dead code

In SSA, dead code elimination is graph marking. Start from the instructions that must happen (here, branches and returns; in a real compiler also stores and calls). Mark the definitions of their operands, then the operands of those, and so on. Delete whatever is unmarked.

The tempting shortcut is to delete definitions with no uses and repeat. It fails on `d`: `d2` is used by `d3`, and `d3` is used by the phi that defines `d2`. Each keeps the other's use count at one. Marking from the roots never reaches either, so both go.

:::mermaid
graph LR
  R["roots: br more1, br moved1, ret s2"] --> M["marked: more1, moved1, s2"]
  M --> N["marked: their operands, and so on"]
  d2["d2 = phi"] --> d3["d3 = d2 + i2"]
  d3 --> d2
:::

This version keeps every branch, so it keeps every loop. A more aggressive one treats branches as dead until some live instruction is control dependent on them, which you compute with dominance frontiers on the reversed CFG. Be careful there: deleting a loop that never terminates changes what the program does, and whether that is allowed depends on your language.

```python filename="opt.py"
"""Sparse conditional constant propagation, then mark-and-sweep dead code removal."""

import operator
from collections import defaultdict

from ssa import Instr, build_ssa, example, show

TOP, BOTTOM = "top", "bottom"  # no evidence yet / not a constant
FOLD = {"+": operator.add, "<": operator.lt, "!=": operator.ne}


def meet(a, b):
    if a == TOP:
        return b
    if b == TOP:
        return a
    return a if a == b else BOTTOM


def sccp(blocks, entry="B0"):
    value = {}
    live_edges, visited = set(), set()
    flow_work, ssa_work = [(None, entry)], []
    uses = defaultdict(list)
    for name, block in blocks.items():
        for phi in block.phis.values():
            for arg in phi.args.values():
                uses[arg].append((name, phi))
        for ins in block.code:
            for arg in ins.args:
                uses[arg].append((name, ins))

    def val(a):
        return a if isinstance(a, int) else value.get(a, TOP)

    def evaluate(name, ins):
        succs = blocks[name].succs
        if not isinstance(ins, Instr):  # a phi: meet over executable edges only
            result = TOP
            for pred, arg in ins.args.items():
                if (pred, name) in live_edges:
                    result = meet(result, val(arg))
        elif ins.op == "br":
            cond = val(ins.args[0])
            if cond == BOTTOM:
                flow_work.extend((name, s) for s in succs)
            elif cond != TOP:
                flow_work.append((name, succs[0] if cond else succs[1]))
            return
        elif ins.op == "ret":
            return
        elif ins.op == "param":
            result = BOTTOM
        else:
            args = [val(a) for a in ins.args]
            if BOTTOM in args:
                result = BOTTOM
            elif TOP in args:
                result = TOP
            else:
                result = args[0] if ins.op == "copy" else int(FOLD[ins.op](*args))
        if value.get(ins.dest, TOP) != result:
            value[ins.dest] = result
            ssa_work.append(ins.dest)

    while flow_work or ssa_work:
        if flow_work:
            edge = flow_work.pop()
            if edge in live_edges:
                continue
            live_edges.add(edge)
            name = edge[1]
            block = blocks[name]
            for phi in block.phis.values():
                evaluate(name, phi)
            if name not in visited:
                visited.add(name)
                for ins in block.code:
                    evaluate(name, ins)
                if len(block.succs) == 1:
                    flow_work.append((name, block.succs[0]))
        else:
            for name, ins in uses[ssa_work.pop()]:
                if name in visited:
                    evaluate(name, ins)

    constants = {k: v for k, v in value.items() if v not in (TOP, BOTTOM)}
    return constants, live_edges, visited


def rewrite(blocks, constants, live_edges, visited):
    for name in list(blocks):
        if name not in visited:
            del blocks[name]
    for name, block in blocks.items():
        for phi in block.phis.values():
            phi.args = {p: constants.get(a, a) for p, a in phi.args.items()
                        if (p, name) in live_edges}
        for ins in block.code:
            ins.args = [constants.get(a, a) for a in ins.args]
        block.succs = [s for s in block.succs if (name, s) in live_edges]
        if len(block.succs) == 1 and block.code and block.code[-1].op == "br":
            block.code.pop()  # the branch is now a plain jump


def eliminate_dead_code(blocks):
    defs, work = {}, []
    for block in blocks.values():
        for phi in block.phis.values():
            defs[phi.dest] = list(phi.args.values())
        for ins in block.code:
            if ins.dest:
                defs[ins.dest] = ins.args
            else:
                work.extend(ins.args)  # roots: branches and returns

    live = set()
    while work:
        name = work.pop()
        if isinstance(name, str) and name not in live:
            live.add(name)
            work.extend(defs.get(name, []))

    for block in blocks.values():
        block.phis = {v: p for v, p in block.phis.items() if p.dest in live}
        block.code = [i for i in block.code
                      if not i.dest or i.dest in live or i.op == "param"]


if __name__ == "__main__":
    blocks = example()
    build_ssa(blocks)
    constants, live_edges, visited = sccp(blocks)
    print("constants:", dict(sorted(constants.items())))
    rewrite(blocks, constants, live_edges, visited)
    eliminate_dead_code(blocks)
    show(blocks)
```

```text
constants: {'d1': 0, 'i1': 0, 'k1': 1, 'k2': 1, 'k4': 1, 'moved1': 0, 's1': 0}
B0:
    n1 = param
    jump B1
B1:
    i2 = phi(B0: 0, B4: i3)
    s2 = phi(B0: 0, B4: s3)
    more1 = i2 < n1
    br more1 ? B2 : B5
B2:
    jump B4
B4:
    s3 = s2 + 1
    i3 = i2 + 1
    jump B1
B5:
    ret s2
```

:::callout success "Result"
`k`, `d` and the whole `if` are gone.
:::

:::tabs
:::tab "Before"
:::concept dist "Fresh SSA"
Four phis in the header, one at the end of the if, and a two way branch in B2. Six blocks, with k and d carried around the loop.
:::
:::
:::tab "After"
:::concept perf "Optimized"
Two phis in the header, for i and s. B3 is gone, B2 just jumps, and the addition of k has become an addition of 1.
:::
:::
:::

One limit is worth knowing. All of this reasons about names, not memory. A variable whose address is taken, a field, or an array element is reached through loads and stores, which SSA leaves alone. That is why promoting local variables out of memory is such an early and important pass.

:::eyebrow part three: getting back out
:::

## Getting out of SSA

No mainstream CPU has a phi instruction. The obvious lowering follows from the meaning: for `a = phi(B0: b, B4: c)`, put `a = b` at the end of B0 and `a = c` at the end of B4.

For the optimized `f` this works. After coalescing, which merges `i2` with `i3` and `s2` with `s3` because their lifetimes do not overlap, the copies disappear:

```text
    i = 0
    s = 0
loop:
    if not (i < n) goto done
    s = s + 1
    i = i + 1
    goto loop
done:
    return s
```

In general it is wrong in two different ways. Briggs and coauthors named them the lost-copy problem and the swap problem.

:::cards
:::card amber "lost copy" "owns: critical edges"
- copy in the wrong place
- one value too high
A copy for a critical edge also runs when control leaves the loop, and overwrites the value that was still needed.
:::
:::card pink "swap" "owns: ordering"
- cycle of copies
- both become b
Phis read all at once. Emitting their copies one after another lets the first destroy the source of the second.
:::
:::

### Critical edges and the lost copy

A **critical edge** goes from a block with several successors to a block with several predecessors. A copy for that edge has nowhere to live. At the end of the source block it also runs when control goes elsewhere. At the start of the target it also runs when control came from elsewhere. The original `f` has one, B2 to B4.

:::diagram "Splitting a critical edge gives the copy a place that runs only when the loop repeats"
<svg viewBox="0 0 640 264" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Splitting a critical edge gives the copy a place that runs only when the loop repeats">
<defs><marker id="ssaf2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="155" y="20" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">before: critical back edge</text>
<path d="M155 68 L155 100" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaf2)"/>
<path d="M155 166 L155 196" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaf2)"/>
<path d="M225 148 C295 160 295 90 225 118" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssaf2)"/>
<rect x="85" y="32" width="140" height="36" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="155" y="54" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">B0: x1 = 1</text>
<rect x="85" y="100" width="140" height="66" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="155" y="122" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">B1: x2 = phi</text>
<text x="155" y="140" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">x3 = x2 + 1</text>
<text x="155" y="158" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">br more</text>
<rect x="85" y="196" width="140" height="36" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="155" y="218" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">B2: ret x2</text>
<path d="M320 24 L320 240" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 5"/>
<text x="485" y="20" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">after: the edge is split</text>
<path d="M430 68 L430 100" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaf2)"/>
<path d="M430 166 L430 196" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#ssaf2)"/>
<path d="M480 166 Q480 214 510 214" fill="none" stroke="var(--fnc)" stroke-width="2.2" marker-end="url(#ssaf2)"/>
<path d="M570 196 Q570 120 500 120" fill="none" stroke="var(--fnc)" stroke-width="2.2" marker-end="url(#ssaf2)"/>
<rect x="360" y="32" width="140" height="36" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="430" y="54" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">B0: x1 = 1</text>
<rect x="360" y="100" width="140" height="66" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="430" y="122" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">B1: x2 = phi</text>
<text x="430" y="140" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">x3 = x2 + 1</text>
<text x="430" y="158" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">br more</text>
<rect x="360" y="196" width="100" height="36" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="410" y="218" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">B2: ret x2</text>
<rect x="510" y="196" width="110" height="36" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="565" y="218" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">x2 = x3</text>
<text x="565" y="252" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">new block</text>
</svg>
:::

Take this loop, which returns the value `x` had before its last increment:

```text
x = 1
do { y = x; x = x + 1 } while (more())
return y
```

In SSA, `y` is a copy of the header phi. An optimizer replaces uses of `y` with that phi and deletes the copy, giving:

```text
B0:  x1 = 1
B1:  x2 = phi(B0: x1, B1: x3)
     x3 = x2 + 1
     br more, B1, B2
B2:  ret x2
```

The back edge B1 to B1 is critical. Naive lowering puts `x2 = x3` before the branch, so on the final iteration it overwrites `x2` and then leaves the loop. `ret x2` returns a value one too high. The copy that preserved the old value was optimized away, hence "lost".

The fix is to **split the edge**: insert an empty block on it and put the copy there. Now it runs only when the loop actually repeats. When an edge cannot be split, as is often the case for edges out of an indirect jump, save the old value in a temporary before overwriting it and point the later uses at the temporary.

### The swap

Now a loop that exchanges two variables:

```text
a = 1; b = 2
while (more()) { t = a; a = b; b = t }
return (a, b)
```

After conversion and copy propagation, `t` has vanished:

:::aside 🕵️ "The detective"
The temporary was the only thing keeping the swap honest, and the optimizer quite correctly removed it. The order now lives only in the meaning of the phis.
:::

```text
B0:  a1 = 1; b1 = 2; jump B1
B1:  a2 = phi(B0: a1, B2: b2)
     b2 = phi(B0: b1, B2: a2)
     br more, B2, B3
B2:  jump B1
B3:  ret a2, b2
```

There is no critical edge here: B2 has a single successor. But the copies `a2 = b2; b2 = a2` at the end of B2 leave both equal to the old `b2`.

:::callout danger "Phis are simultaneous"
All phis at the top of a block read their arguments from the incoming edge at the same instant, then all write. Lowering them one at a time, in listing order, is a different program. Edge splitting does not help, because the problem is inside a single edge.
:::

The right model is one **parallel copy** per edge, `(a2, b2) ← (b2, a2)`, turned into a sequence as late as possible. The method is short. Emit any copy whose destination is not still needed as a source. When there is none, every remaining copy is part of a cycle, so save one destination in a temporary, redirect its readers there, and carry on. One temporary is enough, because a broken cycle drains completely before the next one has to be broken.

```python filename="unssa.py"
"""Leaving SSA: the two classic bugs, and parallel copy sequentialization."""


def sequentialize(copies, temp="tmp"):
    """copies maps dest -> source. All sources are read before any dest is written."""
    pending = {d: s for d, s in copies.items() if d != s}
    ordered = []
    while pending:
        free = [d for d in pending if d not in pending.values()]
        if free:  # nothing still needs the old value of this destination
            dest = free[0]
            ordered.append((dest, pending.pop(dest)))
        else:  # only cycles are left: save one value and redirect its readers
            dest = next(iter(pending))
            ordered.append((temp, dest))
            pending = {d: temp if s == dest else s for d, s in pending.items()}
    return ordered


def lost_copy_naive(turns):
    x2 = 1                  # copy at the end of B0
    while True:
        x3 = x2 + 1
        turns -= 1
        x2 = x3             # copy at the end of B1: also runs on the way out
        if turns == 0:
            return x2


def lost_copy_split(turns):
    x2 = 1
    while True:
        x3 = x2 + 1
        turns -= 1
        if turns == 0:
            return x2
        x2 = x3             # copy in a new block on the back edge only


def swap_naive(turns):
    a2, b2 = 1, 2
    for _ in range(turns):
        a2 = b2
        b2 = a2             # a2 has already been overwritten
    return a2, b2


def swap_sequentialized(turns):
    env = {"a2": 1, "b2": 2}
    for _ in range(turns):
        for dest, src in sequentialize({"a2": "b2", "b2": "a2"}):
            env[dest] = env[src]
    return env["a2"], env["b2"]


if __name__ == "__main__":
    print("lost copy, 3 turns: naive", lost_copy_naive(3), "split edge", lost_copy_split(3))
    print("swap, 1 turn: naive", swap_naive(1), "sequentialized", swap_sequentialized(1))
    print("cycle plus fan-out:", sequentialize({"a": "b", "b": "c", "c": "a", "d": "a"}))
```

```text
lost copy, 3 turns: naive 4 split edge 3
swap, 1 turn: naive (2, 2) sequentialized (2, 1)
cycle plus fan-out: [('d', 'a'), ('tmp', 'a'), ('a', 'b'), ('b', 'c'), ('c', 'tmp')]
```

The last line shows a missed refinement. After `d = a`, the old value of `a` already sits in `d`, so `d` could serve as the temporary and save a copy. A production sequentializer does that.

:::diagram "The swap problem: sequential copies lose a value, one temporary breaks the cycle"
<svg viewBox="0 0 640 310" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The swap problem: sequential copies lose a value, one temporary breaks the cycle">
<defs><marker id="ssaf3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="24" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">one at a time (wrong)</text>
<rect x="20" y="36" width="70" height="32" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="55" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">a2 = 1</text>
<rect x="20" y="92" width="70" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="55" y="112" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">b2 = 2</text>
<path d="M90 108 Q130 108 130 80 Q130 52 90 52" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssaf3)"/>
<text x="145" y="84" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">a2 = b2 first</text>
<rect x="245" y="36" width="70" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="280" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">a2 = 2</text>
<rect x="245" y="92" width="70" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="280" y="112" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">b2 = 2</text>
<text x="345" y="84" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">the 1 is gone</text>
<path d="M20 144 L620 144" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 5"/>
<text x="20" y="170" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">parallel copy, broken with tmp</text>
<rect x="20" y="196" width="70" height="32" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="55" y="216" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">a2</text>
<rect x="170" y="196" width="70" height="32" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="205" y="216" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">b2</text>
<rect x="95" y="262" width="70" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="130" y="282" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">tmp</text>
<path d="M40 228 Q40 278 95 278" fill="none" stroke="var(--fnc)" stroke-width="2.2" marker-end="url(#ssaf3)"/>
<path d="M170 212 L90 212" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssaf3)"/>
<path d="M165 278 Q220 278 220 228" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#ssaf3)"/>
<text x="30" y="260" text-anchor="start" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">1</text>
<text x="124" y="204" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="400">2</text>
<text x="226" y="260" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">3</text>
<text x="280" y="208" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">1. tmp = a2</text>
<text x="280" y="234" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">2. a2 = b2</text>
<text x="280" y="260" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">3. b2 = tmp</text>
<text x="450" y="234" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">result: (2, 1)</text>
</svg>
:::

### A blunter fix that always orders correctly

:::tabs
:::tab "Naive"
:::concept micro "Copy at the end of each predecessor"
Follows the meaning of a single phi and works on the optimized f. It breaks on critical edges and on phis that read each other.
:::
:::
:::tab "Split and parallel copy"
:::concept rust "One parallel copy per edge"
Split critical edges, keep the copies simultaneous as long as possible, then order them with at most one temporary at a time.
:::
:::
:::tab "Isolate with primed names"
:::concept perf "Private names per phi"
Always orders correctly, at the price of many copies that a coalescing pass has to remove afterwards.
:::
:::
:::

You can also sidestep both bugs by giving each phi private names. For `x2 = phi(x1, x3)`, invent `x2'`: copy the incoming value into `x2'` at the end of each predecessor, and put `x2 = x2'` at the top of the block. The end-of-block copies write only primed names, which nothing else reads, so their order no longer matters and running them on a critical edge does no harm.

The price is a pile of copies that a coalescing pass then has to remove. Sreedhar and others, and later Boissinot and others, build their out-of-SSA methods around this kind of isolation followed by careful coalescing. One corner it does not cover: if the branch instruction itself defines a value the phi needs, as a decrement-and-branch does, there is no place before it to put the copy.

:::eyebrow part four: opinions and history
:::

## What I would do

For a new compiler with its own parser, I would look first at Braun and others' construction, which builds SSA while lowering the syntax tree, with no dominator tree or frontiers. It tracks the current definition of each variable per block and creates phis on demand when a lookup crosses a join. It is a good fit when you only construct SSA once.

If you already have a CFG with mutable variables, and passes that introduce new ones, the machinery in this article earns its place: dominators are needed later anyway for moving code around safely. I would do the following.

:::signals
:::signal Semi-pruned placement
It costs one extra pass and removes most of the junk.
:::
:::signal Block parameters instead of phi instructions
A jump such as jump B1(i3, s3) passes values like arguments. MLIR and Swift's SIL do this. It makes the simultaneity visible and removes the special case of instructions that must be first.
:::
:::signal Leaving SSA
Split critical edges, emit one parallel copy per edge as a real IR instruction, let the register allocator or a coalescer remove what it can, and sequentialize last.
:::
:::signal A verifier after every pass
One definition per name, every use dominated by its definition (for a phi argument, the definition must dominate the end of the predecessor), one argument per predecessor. Most SSA bugs are a pass that moved something and broke one of those three.
:::
:::

:::callout tip "The test that pays off"
Keep a tiny interpreter for your IR. Run random programs before and after each transformation and compare results. It is how I checked the code here, including 100,000 random parallel copies against their simultaneous meaning.
:::

## A short history

:::timeline
2013 | Braun and others | Simple and Efficient Construction of Static Single Assignment Form: build SSA straight from the syntax tree. | chip | current
2009 | Boissinot and others | Revisiting Out-of-SSA Translation for Correctness, Code Quality, and Efficiency. | shield
2001 | Cooper, Harvey and Kennedy | A Simple, Fast Dominance Algorithm: two fingers walking up a tree. | network
1998 | Briggs, Cooper, Harvey and Simpson | Practical improvements: semi-pruned SSA, and the lost-copy and swap problems. | terminal
1991 | Cytron, Ferrante, Rosen, Wegman and Zadeck | Efficient SSA construction with dominance frontiers. | star
1991 | Wegman and Zadeck | Constant Propagation with Conditional Branches: SCCP. | book
:::

:::now-chips
*SSA
*phi functions
dominators
dominance frontiers
SCCP
critical edges
parallel copies
:::

## Takeaways

:::icon-cards accent
layers | Frontiers place phis | A definition reigns over the blocks it dominates. Phis go on the dominance frontier, where that stops, iterated because a phi is a definition too.
clock | Loops meet themselves | A block can be in its own dominance frontier. Loop headers are.
network | Rename down the tree | Walk the dominator tree with a stack per variable, and fill phi arguments from the predecessor.
flag | Minimal is not clean | Minimal SSA still places useless phis. Semi-pruned and pruned SSA remove them; neither removes dead code.
star | Optimism wins | SCCP is strong because it assumes the best about both values and edges, and backs off only on evidence.
shield | Phis are parallel | Split critical edges and sequentialize parallel copies, or lose values.
:::

## Further reading

- Cytron, Ferrante, Rosen, Wegman and Zadeck, [Efficiently Computing Static Single Assignment Form and the Control Dependence Graph](https://c9x.me/compile/bib/ssa.pdf), TOPLAS 1991.
- Cooper, Harvey and Kennedy, [A Simple, Fast Dominance Algorithm](https://www.cs.tufts.edu/comp/150FP/archive/keith-cooper/dom14.pdf).
- Wegman and Zadeck, [Constant Propagation with Conditional Branches](https://c9x.me/compile/bib/constpropssa.pdf), TOPLAS 1991.
- Briggs, Cooper, Harvey and Simpson, [Practical Improvements to the Construction and Destruction of Static Single Assignment Form](https://bernsteinbear.com/assets/img/briggs-ssa.pdf), 1998.
- Boissinot and others, [Revisiting Out-of-SSA Translation for Correctness, Code Quality, and Efficiency](https://hal-univ-tlse3.archives-ouvertes.fr/INRIA/inria-00349925v2), CGO 2009.
- Braun and others, [Simple and Efficient Construction of Static Single Assignment Form](https://bernsteinbear.com/assets/img/braun13cc.pdf), CC 2013.
- [MLIR rationale: block arguments versus PHI nodes](https://mlir.llvm.org/docs/Rationale/Rationale/).
- [LLVM's `PromoteMemoryToRegister.cpp`](https://llvm.org/docs/doxygen/PromoteMemoryToRegister_8cpp_source.html), the `mem2reg` implementation.
