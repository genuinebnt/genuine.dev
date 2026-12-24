A batch compiler parses a file once and moves on. An editor parses *the same file* on
every keystroke, while it is syntactically broken, and expects a tree back in under a
millisecond. That changes the design — this is the IDE-grade end of parsing.

:::meta-pills
Series | Crafting a parser in Rust
Part | 7 of 8
Builds on | error recovery
You get | a tree that survives typing
:::

Think about what sits on top of that tree: highlighting, completion, go to definition,
rename, the outline panel. All of them must keep working while the code is half written,
which is exactly when you want them most.

:::matrix
| Question | Batch parser | Editor parser |
|---|---|---|
| How often does it run? | once per build | on every keystroke |
| Is the input valid? | usually | often not |
| Are comments kept? | no | yes |
| On error | report, then stop later passes | carry on and serve features |
| Unit of work | the whole file | the part that changed |
:::

## Lossless syntax trees

IDE parsers keep **everything**: whitespace, comments, even erroneous tokens, in a tree
where every node knows its full text range. rust-analyzer's `rowan` and Roslyn's red/green
trees are the canonical examples.

"Lossless" has a precise meaning: print the tree and you get the original file back, byte
for byte. The AST from part 3 cannot do that. It dropped the spaces, the comments and the
redundant parentheses, because a compiler has no use for them. A rename refactoring does,
since it must change three identifiers and leave every other byte alone.

:::tabs
:::tab "AST"
:::concept perf "Abstract"
Typed enums, one variant per construct, trivia thrown away. Pleasant to match on and compact, but it cannot reproduce the source.
:::
:::
:::tab "CST"
:::concept rust "Concrete and lossless"
Untyped nodes that each hold a kind and a list of children. Every token is a leaf, including whitespace. It can represent any mess a user types.
:::
:::
:::tab "Both"
:::concept dist "Typed views"
Store the lossless tree and put thin typed wrappers over it. Asking a wrapper for the value of a let returns an Option, because it may not be there yet.
:::
:::
:::

```rust filename="green.rs" highlight="3"
pub struct GreenNode {
    kind: SyntaxKind,
    text_len: u32,          // a length, never a position
    children: Vec<GreenChild>,
}

pub enum GreenChild {
    Node(Arc<GreenNode>),
    Token(Arc<GreenToken>), // the text lives here
}
```

The highlighted line is the trick. A node that stored its start offset would become wrong
the moment someone typed a character above it. A node that stores only its length stays
correct wherever it moves, so it can be shared.

:::callout ℹ "Green and red"
A *green* tree is immutable, deduplicated, and position-free — cheap to share across
edits. A *red* tree overlays absolute offsets and parent pointers on demand. Edits rebuild
only the green nodes that changed.
:::

:::diagram "Red wraps green: positions and parents live in a throwaway layer"
<svg viewBox="0 0 640 270" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Green nodes store kind, length and children; red nodes add offset and parent on top">
<defs><marker id="rif-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">RED: MADE ON DEMAND</text>
<rect x="20" y="34" width="170" height="42" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.3"/><text x="105.0" y="52.0" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="600">LetStmt</text><text x="105.0" y="67.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">offset 40, no parent</text>
<rect x="240" y="34" width="170" height="42" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.3"/><text x="325.0" y="52.0" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="600">Name "x"</text><text x="325.0" y="67.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">offset 44, parent</text>
<rect x="460" y="34" width="160" height="42" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.3"/><text x="540.0" y="52.0" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="600">Literal 12</text><text x="540.0" y="67.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">offset 48, parent</text>
<text x="20" y="222" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">GREEN: STORED, IMMUTABLE, SHARED</text>
<rect x="20" y="140" width="170" height="42" rx="6" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.3"/><text x="105.0" y="158.0" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="12" font-weight="600">LetStmt</text><text x="105.0" y="173.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">len 11, children</text>
<rect x="240" y="140" width="170" height="42" rx="6" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.3"/><text x="325.0" y="158.0" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="12" font-weight="600">Name "x"</text><text x="325.0" y="173.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">len 1</text>
<rect x="460" y="140" width="160" height="42" rx="6" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.3"/><text x="540.0" y="158.0" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="12" font-weight="600">Literal 12</text><text x="540.0" y="173.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">len 2</text>
<line x1="105" y1="78" x2="105" y2="138" stroke="var(--dim)" stroke-width="1.4" stroke-dasharray="4 4" marker-end="url(#rif-a)"/>
<line x1="325" y1="78" x2="325" y2="138" stroke="var(--dim)" stroke-width="1.4" stroke-dasharray="4 4" marker-end="url(#rif-a)"/>
<line x1="540" y1="78" x2="540" y2="138" stroke="var(--dim)" stroke-width="1.4" stroke-dasharray="4 4" marker-end="url(#rif-a)"/>
<line x1="105" y1="182" x2="105" y2="206" stroke="var(--grn)" stroke-width="1.3"/>
<line x1="105" y1="206" x2="540" y2="206" stroke="var(--grn)" stroke-width="1.3"/>
<line x1="325" y1="206" x2="325" y2="184" stroke="var(--grn)" stroke-width="1.4" marker-end="url(#rif-a)"/>
<line x1="540" y1="206" x2="540" y2="184" stroke="var(--grn)" stroke-width="1.4" marker-end="url(#rif-a)"/>
<rect x="20" y="234" width="600" height="26" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1"/>
<text x="320.0" y="251" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5">green knows how long it is; only red knows where it is</text>
</svg>
:::

A red node is nothing more than a green node plus the two facts you only know from the
path you took to reach it: where it starts, and who its parent is. You make one while
walking down, use it and drop it.

```rust filename="red.rs" highlight="4"
fn children(node: &SyntaxNode) -> impl Iterator<Item = SyntaxNode> {
    let mut offset = node.offset;
    node.green.children().map(move |green| {
        let child = SyntaxNode::new(green.clone(), offset, node.clone());
        offset += green.text_len();
        child
    })
}
```

:::details "Deduplication, or why ten thousand commas cost one"
Green nodes have no position and no parent, so two identical pieces of syntax are equal
values. A builder can keep a cache and hand out the same `Arc` for every `,`, every single
space and every common small subtree. The tree behaves like a tree and is stored more like
a directed acyclic graph.
:::

## Error-resilient by construction

Resilient parsers don't have an error *path* — error handling *is* the path. Every node
may contain missing or extra tokens, so a half-typed `let x =` still yields a `Let` node
with a missing value, which autocomplete can use immediately.

:::cards
:::card worker "Batch parser" "owns: correctness"
- one shot, valid input
- AST, errors abort passes
The compiler front-end.
:::
:::card delivery "Resilient parser" "owns: liveness"
- every keystroke, broken input
- lossless tree, always a result
The editor / language server.
:::
:::

One common way to build this, used by rust-analyzer, keeps the parser away from the tree
altogether. The parser emits a flat stream of events: open a node, take a token, close the
node. A separate builder turns events into green nodes and slots the whitespace back in.

:::mermaid
flowchart LR
  T[Text] --> L[Lexer]
  L -->|tokens without trivia| P[Parser]
  P -->|start, token, finish| B[Tree builder]
  L -->|trivia| B
  B --> G[(Green tree)]
  P --> D[Diagnostics]
:::

```rust filename="let_stmt.rs" highlight="5,6"
fn let_statement(p: &mut Parser) {
    let marker = p.start();
    p.bump(LET);
    name(p);
    if p.eat(EQ) && !expression(p) {
        p.error("expected a value");
    }
    p.expect(SEMI);
    marker.complete(p, LET_STMT);
}
```

Nothing here returns early. Whatever is missing, the node is completed, and the tree says
which children it has.

:::signals
:::signal Missing is normal
A child that was not typed yet is simply absent. Every typed accessor returns an Option, so callers must deal with it.
:::
:::signal Extra is kept
Tokens nobody can explain are wrapped in an error node. They stay in the tree, because lossless means lossless.
:::
:::signal Recovery sets
Each rule knows the tokens that mean stop, this belongs to my parent. It skips junk but never eats a closing brace that is not its own.
:::
:::signal No panics
An editor process that dies takes every feature with it. Cap recursion depth here as well.
:::
:::

:::callout warn "The brace that swallows the file"
Type a single `{` in the middle of a file and a naive parser nests everything after it one
level deeper. Good recovery sets treat a keyword such as `fn` as evidence that the block
was never closed, and end it there.
:::

## Incremental reparsing

When a user types inside one function, you shouldn't reparse the file. Keep the old tree,
find the smallest node spanning the edit, and reparse just that subtree — reusing
untouched green nodes.

:::timeline
1 Map the edit (a byte range plus its replacement) onto the old tree.
2 Find the smallest node fully covering the changed range.
3 Re-lex and re-parse only that node's text.
4 Splice the new subtree in; reuse every node outside the edit.
:::

Those four steps, on a file with three functions where you add one digit to the middle
one:

:::diagram-sequence
:::step "Start from the tree of the previous keystroke"
<svg viewBox="0 0 640 290" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="the old tree is complete and immutable">
<defs><marker id="ri-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">SOURCE OF fn b</text>
<rect x="20" y="32" width="220" height="30" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="130.0" y="51.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">let x = 1;</text>
<rect x="275" y="76" width="90" height="30" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="320.0" y="95.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">File</text>
<line x1="320" y1="106" x2="110" y2="126" stroke="var(--line)" stroke-width="1.3"/>
<rect x="40" y="126" width="140" height="40" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="110.0" y="143.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">fn a</text><text x="110.0" y="158.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">green</text>
<line x1="320" y1="106" x2="320" y2="126" stroke="var(--line)" stroke-width="1.3"/>
<rect x="250" y="126" width="140" height="40" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="320.0" y="143.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">fn b</text><text x="320.0" y="158.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">green</text>
<line x1="320" y1="106" x2="530" y2="126" stroke="var(--line)" stroke-width="1.3"/>
<rect x="460" y="126" width="140" height="40" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="530.0" y="143.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">fn c</text><text x="530.0" y="158.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">green</text>
<line x1="320" y1="166" x2="320" y2="180" stroke="var(--line)" stroke-width="1.3"/>
<rect x="250" y="180" width="140" height="30" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="320.0" y="199.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">Block</text>
<line x1="320" y1="210" x2="320" y2="220" stroke="var(--line)" stroke-width="1.3"/>
<rect x="250" y="220" width="140" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="320.0" y="238.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">Let x = 1</text>
<rect x="20" y="256" width="600" height="26" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1"/>
<text x="320.0" y="273" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5">the old tree is complete and immutable</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 332" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="the old tree is complete and immutable">
<defs><marker id="ri-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="16" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">SOURCE OF fn b</text>
<rect x="4" y="24" width="190" height="32" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="99" y="44.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">let x = 1;</text>
<rect x="136" y="72" width="100" height="32" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="186" y="92.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">File</text>
<line x1="160" y1="104" x2="60" y2="126" stroke="var(--line)" stroke-width="1.3" />
<rect x="4" y="126" width="116" height="48" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="62" y="146" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">fn a</text>
<text x="62" y="164" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">green</text>
<line x1="186" y1="104" x2="186" y2="126" stroke="var(--line)" stroke-width="1.3" />
<rect x="128" y="126" width="116" height="48" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="186" y="146" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">fn b</text>
<text x="186" y="164" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">green</text>
<line x1="212" y1="104" x2="312" y2="126" stroke="var(--line)" stroke-width="1.3" />
<rect x="252" y="126" width="116" height="48" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="310" y="146" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">fn c</text>
<text x="310" y="164" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">green</text>
<line x1="186" y1="174" x2="186" y2="186" stroke="var(--line)" stroke-width="1.3" />
<rect x="126" y="186" width="120" height="32" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="186" y="206.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">Block</text>
<line x1="186" y1="218" x2="186" y2="230" stroke="var(--line)" stroke-width="1.3" />
<rect x="126" y="230" width="120" height="32" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="186" y="250.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">Let x = 1</text>
<rect x="4" y="276" width="364" height="46" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1" />
<text x="186" y="303.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">the old tree is complete and immutable</text>
</svg>
:::
:::step "Map the edit onto the old tree"
<svg viewBox="0 0 640 290" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="the editor reports: insert &quot;2&quot; after the &quot;1&quot;">
<defs><marker id="ri-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">SOURCE OF fn b</text>
<rect x="20" y="32" width="220" height="30" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/><text x="130.0" y="51.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">let x = 12;</text>
<text x="256" y="51" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="11">one byte inserted</text>
<rect x="275" y="76" width="90" height="30" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="320.0" y="95.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">File</text>
<line x1="320" y1="106" x2="110" y2="126" stroke="var(--line)" stroke-width="1.3"/>
<rect x="40" y="126" width="140" height="40" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="110.0" y="143.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">fn a</text><text x="110.0" y="158.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">green</text>
<line x1="320" y1="106" x2="320" y2="126" stroke="var(--line)" stroke-width="1.3"/>
<rect x="250" y="126" width="140" height="40" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="320.0" y="143.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">fn b</text><text x="320.0" y="158.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">green</text>
<line x1="320" y1="106" x2="530" y2="126" stroke="var(--line)" stroke-width="1.3"/>
<rect x="460" y="126" width="140" height="40" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="530.0" y="143.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">fn c</text><text x="530.0" y="158.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">green</text>
<line x1="320" y1="166" x2="320" y2="180" stroke="var(--line)" stroke-width="1.3"/>
<rect x="250" y="180" width="140" height="30" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="320.0" y="199.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">Block</text>
<line x1="320" y1="210" x2="320" y2="220" stroke="var(--line)" stroke-width="1.3"/>
<rect x="250" y="220" width="140" height="28" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.3"/><text x="320.0" y="238.0" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="600">Let x = 1</text>
<rect x="20" y="256" width="600" height="26" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320.0" y="273" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11.5">the editor reports: insert "2" after the "1"</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 332" xmlns="http://www.w3.org/2000/svg" role="img" aria-label='the editor reports: insert "2" after the "1"'>
<defs><marker id="ri-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="16" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">SOURCE OF fn b</text>
<rect x="4" y="24" width="190" height="32" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="99" y="44.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">let x = 12;</text>
<text x="204" y="44.5" fill="var(--acc)" font-family="var(--mono)" font-size="13">one byte inserted</text>
<rect x="136" y="72" width="100" height="32" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="186" y="92.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">File</text>
<line x1="160" y1="104" x2="60" y2="126" stroke="var(--line)" stroke-width="1.3" />
<rect x="4" y="126" width="116" height="48" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="62" y="146" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">fn a</text>
<text x="62" y="164" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">green</text>
<line x1="186" y1="104" x2="186" y2="126" stroke="var(--line)" stroke-width="1.3" />
<rect x="128" y="126" width="116" height="48" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="186" y="146" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">fn b</text>
<text x="186" y="164" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">green</text>
<line x1="212" y1="104" x2="312" y2="126" stroke="var(--line)" stroke-width="1.3" />
<rect x="252" y="126" width="116" height="48" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="310" y="146" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">fn c</text>
<text x="310" y="164" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">green</text>
<line x1="186" y1="174" x2="186" y2="186" stroke="var(--line)" stroke-width="1.3" />
<rect x="126" y="186" width="120" height="32" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="186" y="206.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">Block</text>
<line x1="186" y1="218" x2="186" y2="230" stroke="var(--line)" stroke-width="1.3" />
<rect x="126" y="230" width="120" height="32" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.3" />
<text x="186" y="250.5" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="600">Let x = 1</text>
<rect x="4" y="276" width="364" height="46" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="303.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">the editor reports: insert "2" after the "1"</text>
</svg>
:::
:::step "Find the smallest node that covers the change"
<svg viewBox="0 0 640 290" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="descend while one child still covers the whole edit">
<defs><marker id="ri-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">SOURCE OF fn b</text>
<rect x="20" y="32" width="220" height="30" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/><text x="130.0" y="51.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">let x = 12;</text>
<rect x="275" y="76" width="90" height="30" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="320.0" y="95.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">File</text>
<line x1="320" y1="106" x2="110" y2="126" stroke="var(--line)" stroke-width="1.3"/>
<rect x="40" y="126" width="140" height="40" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="110.0" y="143.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">fn a</text><text x="110.0" y="158.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10"></text>
<line x1="320" y1="106" x2="320" y2="126" stroke="var(--line)" stroke-width="1.3"/>
<rect x="250" y="126" width="140" height="40" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="320.0" y="143.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">fn b</text><text x="320.0" y="158.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">on the path</text>
<line x1="320" y1="106" x2="530" y2="126" stroke="var(--line)" stroke-width="1.3"/>
<rect x="460" y="126" width="140" height="40" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="530.0" y="143.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">fn c</text><text x="530.0" y="158.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10"></text>
<line x1="320" y1="166" x2="320" y2="180" stroke="var(--line)" stroke-width="1.3"/>
<rect x="250" y="180" width="140" height="30" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/><text x="320.0" y="199.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Block</text>
<line x1="320" y1="210" x2="320" y2="220" stroke="var(--line)" stroke-width="1.3"/>
<rect x="250" y="220" width="140" height="28" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.3"/><text x="320.0" y="238.0" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="600">Let x = 1</text>
<text x="404" y="199" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">reparse root</text>
<rect x="20" y="256" width="600" height="26" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320.0" y="273" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11.5">descend while one child still covers the whole edit</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 332" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="descend while one child still covers the whole edit">
<defs><marker id="ri-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="16" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">SOURCE OF fn b</text>
<rect x="4" y="24" width="190" height="32" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="99" y="44.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">let x = 12;</text>
<rect x="136" y="72" width="100" height="32" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="186" y="92.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">File</text>
<line x1="160" y1="104" x2="60" y2="126" stroke="var(--line)" stroke-width="1.3" />
<rect x="4" y="126" width="116" height="48" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="62" y="146" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">fn a</text>
<text x="62" y="164" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" />
<line x1="186" y1="104" x2="186" y2="126" stroke="var(--line)" stroke-width="1.3" />
<rect x="128" y="126" width="116" height="48" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="186" y="146" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">fn b</text>
<text x="186" y="164" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">on the path</text>
<line x1="212" y1="104" x2="312" y2="126" stroke="var(--line)" stroke-width="1.3" />
<rect x="252" y="126" width="116" height="48" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="310" y="146" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">fn c</text>
<text x="310" y="164" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" />
<line x1="186" y1="174" x2="186" y2="186" stroke="var(--line)" stroke-width="1.3" />
<rect x="126" y="186" width="120" height="32" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="186" y="206.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">Block</text>
<line x1="186" y1="218" x2="186" y2="230" stroke="var(--line)" stroke-width="1.3" />
<rect x="126" y="230" width="120" height="32" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.3" />
<text x="186" y="250.5" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="600">Let x = 1</text>
<text x="254" y="206" fill="var(--dim)" font-family="var(--mono)" font-size="13">reparse root</text>
<rect x="4" y="276" width="364" height="46" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="294.7" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">descend while one child</text>
<text x="186" y="312.3" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">still covers the whole edit</text>
</svg>
:::
:::step "Re-lex and re-parse just that node"
<svg viewBox="0 0 640 290" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="re-lex and re-parse only the text between those braces">
<defs><marker id="ri-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">SOURCE OF fn b</text>
<rect x="20" y="32" width="220" height="30" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/><text x="130.0" y="51.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">let x = 12;</text>
<rect x="275" y="76" width="90" height="30" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="320.0" y="95.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">File</text>
<line x1="320" y1="106" x2="110" y2="126" stroke="var(--line)" stroke-width="1.3"/>
<rect x="40" y="126" width="140" height="40" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="110.0" y="143.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">fn a</text><text x="110.0" y="158.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10"></text>
<line x1="320" y1="106" x2="320" y2="126" stroke="var(--line)" stroke-width="1.3"/>
<rect x="250" y="126" width="140" height="40" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="320.0" y="143.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">fn b</text><text x="320.0" y="158.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">on the path</text>
<line x1="320" y1="106" x2="530" y2="126" stroke="var(--line)" stroke-width="1.3"/>
<rect x="460" y="126" width="140" height="40" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="530.0" y="143.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">fn c</text><text x="530.0" y="158.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10"></text>
<line x1="320" y1="166" x2="320" y2="180" stroke="var(--line)" stroke-width="1.3"/>
<rect x="250" y="180" width="140" height="30" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/><text x="320.0" y="199.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Block'</text>
<line x1="320" y1="210" x2="320" y2="220" stroke="var(--line)" stroke-width="1.3"/>
<rect x="250" y="220" width="140" height="28" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/><text x="320.0" y="238.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Let x = 12</text>
<text x="404" y="199" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">new</text>
<rect x="20" y="256" width="600" height="26" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320.0" y="273" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11.5">re-lex and re-parse only the text between those braces</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 332" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="re-lex and re-parse only the text between those braces">
<defs><marker id="ri-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="16" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">SOURCE OF fn b</text>
<rect x="4" y="24" width="190" height="32" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="99" y="44.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">let x = 12;</text>
<rect x="136" y="72" width="100" height="32" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="186" y="92.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">File</text>
<line x1="160" y1="104" x2="60" y2="126" stroke="var(--line)" stroke-width="1.3" />
<rect x="4" y="126" width="116" height="48" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="62" y="146" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">fn a</text>
<text x="62" y="164" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" />
<line x1="186" y1="104" x2="186" y2="126" stroke="var(--line)" stroke-width="1.3" />
<rect x="128" y="126" width="116" height="48" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="186" y="146" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">fn b</text>
<text x="186" y="164" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">on the path</text>
<line x1="212" y1="104" x2="312" y2="126" stroke="var(--line)" stroke-width="1.3" />
<rect x="252" y="126" width="116" height="48" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="310" y="146" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">fn c</text>
<text x="310" y="164" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" />
<line x1="186" y1="174" x2="186" y2="186" stroke="var(--line)" stroke-width="1.3" />
<rect x="126" y="186" width="120" height="32" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="186" y="206.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">Block'</text>
<line x1="186" y1="218" x2="186" y2="230" stroke="var(--line)" stroke-width="1.3" />
<rect x="126" y="230" width="120" height="32" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="186" y="250.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">Let x = 12</text>
<text x="254" y="206" fill="var(--dim)" font-family="var(--mono)" font-size="13">new</text>
<rect x="4" y="276" width="364" height="46" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="294.7" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">re-lex and re-parse only the</text>
<text x="186" y="312.3" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">text between those braces</text>
</svg>
:::
:::step "Splice: new path to the root, old subtrees shared"
<svg viewBox="0 0 640 290" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="copy the path to the root, share every other subtree">
<defs><marker id="ri-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">SOURCE OF fn b</text>
<rect x="20" y="32" width="220" height="30" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/><text x="130.0" y="51.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">let x = 12;</text>
<rect x="275" y="76" width="90" height="30" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/><text x="320.0" y="95.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">File'</text>
<line x1="320" y1="106" x2="110" y2="126" stroke="var(--line)" stroke-width="1.3"/>
<rect x="40" y="126" width="140" height="40" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="110.0" y="143.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">fn a</text><text x="110.0" y="158.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">reused</text>
<line x1="320" y1="106" x2="320" y2="126" stroke="var(--line)" stroke-width="1.3"/>
<rect x="250" y="126" width="140" height="40" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/><text x="320.0" y="143.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">fn b</text><text x="320.0" y="158.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">rebuilt</text>
<line x1="320" y1="106" x2="530" y2="126" stroke="var(--line)" stroke-width="1.3"/>
<rect x="460" y="126" width="140" height="40" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="530.0" y="143.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">fn c</text><text x="530.0" y="158.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">reused</text>
<line x1="320" y1="166" x2="320" y2="180" stroke="var(--line)" stroke-width="1.3"/>
<rect x="250" y="180" width="140" height="30" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/><text x="320.0" y="199.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Block'</text>
<line x1="320" y1="210" x2="320" y2="220" stroke="var(--line)" stroke-width="1.3"/>
<rect x="250" y="220" width="140" height="28" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/><text x="320.0" y="238.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Let x = 12</text>
<text x="404" y="199" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">new</text>
<rect x="20" y="256" width="600" height="26" rx="6" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1"/>
<text x="320.0" y="273" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="11.5">copy the path to the root, share every other subtree</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 332" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="copy the path to the root, share every other subtree">
<defs><marker id="ri-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="16" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">SOURCE OF fn b</text>
<rect x="4" y="24" width="190" height="32" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="99" y="44.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">let x = 12;</text>
<rect x="136" y="72" width="100" height="32" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="186" y="92.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">File'</text>
<line x1="160" y1="104" x2="60" y2="126" stroke="var(--line)" stroke-width="1.3" />
<rect x="4" y="126" width="116" height="48" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="62" y="146" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">fn a</text>
<text x="62" y="164" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">reused</text>
<line x1="186" y1="104" x2="186" y2="126" stroke="var(--line)" stroke-width="1.3" />
<rect x="128" y="126" width="116" height="48" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="186" y="146" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">fn b</text>
<text x="186" y="164" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">rebuilt</text>
<line x1="212" y1="104" x2="312" y2="126" stroke="var(--line)" stroke-width="1.3" />
<rect x="252" y="126" width="116" height="48" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="310" y="146" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">fn c</text>
<text x="310" y="164" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">reused</text>
<line x1="186" y1="174" x2="186" y2="186" stroke="var(--line)" stroke-width="1.3" />
<rect x="126" y="186" width="120" height="32" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="186" y="206.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">Block'</text>
<line x1="186" y1="218" x2="186" y2="230" stroke="var(--line)" stroke-width="1.3" />
<rect x="126" y="230" width="120" height="32" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="186" y="250.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">Let x = 12</text>
<text x="254" y="206" fill="var(--dim)" font-family="var(--mono)" font-size="13">new</text>
<rect x="4" y="276" width="364" height="46" rx="6" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1" />
<text x="186" y="294.7" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="13">copy the path to the root,</text>
<text x="186" y="312.3" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="13">share every other subtree</text>
</svg>
:::
:::step "Positions come from the red layer, on demand"
<svg viewBox="0 0 640 290" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="absolute offsets of fn c are computed only when asked">
<defs><marker id="ri-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">SOURCE OF fn b</text>
<rect x="20" y="32" width="220" height="30" rx="6" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.3"/><text x="130.0" y="51.0" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="12" font-weight="600">let x = 12;</text>
<rect x="275" y="76" width="90" height="30" rx="6" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.3"/><text x="320.0" y="95.0" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="12" font-weight="600">File'</text>
<line x1="320" y1="106" x2="110" y2="126" stroke="var(--line)" stroke-width="1.3"/>
<rect x="40" y="126" width="140" height="40" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="110.0" y="143.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">fn a</text><text x="110.0" y="158.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">same offset</text>
<line x1="320" y1="106" x2="320" y2="126" stroke="var(--line)" stroke-width="1.3"/>
<rect x="250" y="126" width="140" height="40" rx="6" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.3"/><text x="320.0" y="143.0" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="12" font-weight="600">fn b</text><text x="320.0" y="158.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">ready</text>
<line x1="320" y1="106" x2="530" y2="126" stroke="var(--line)" stroke-width="1.3"/>
<rect x="460" y="126" width="140" height="40" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="530.0" y="143.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">fn c</text><text x="530.0" y="158.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">offset + 1</text>
<line x1="320" y1="166" x2="320" y2="180" stroke="var(--line)" stroke-width="1.3"/>
<rect x="250" y="180" width="140" height="30" rx="6" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.3"/><text x="320.0" y="199.0" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="12" font-weight="600">Block'</text>
<line x1="320" y1="210" x2="320" y2="220" stroke="var(--line)" stroke-width="1.3"/>
<rect x="250" y="220" width="140" height="28" rx="6" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.3"/><text x="320.0" y="238.0" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="12" font-weight="600">Let x = 12</text>
<rect x="20" y="256" width="600" height="26" rx="6" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1"/>
<text x="320.0" y="273" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="11.5">absolute offsets of fn c are computed only when asked</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 332" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="absolute offsets of fn c are computed only when asked">
<defs><marker id="ri-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="16" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">SOURCE OF fn b</text>
<rect x="4" y="24" width="190" height="32" rx="6" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.3" />
<text x="99" y="44.5" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="14" font-weight="600">let x = 12;</text>
<rect x="136" y="72" width="100" height="32" rx="6" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.3" />
<text x="186" y="92.5" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="14" font-weight="600">File'</text>
<line x1="160" y1="104" x2="60" y2="126" stroke="var(--line)" stroke-width="1.3" />
<rect x="4" y="126" width="116" height="48" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="62" y="146" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">fn a</text>
<text x="62" y="164" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">same offset</text>
<line x1="186" y1="104" x2="186" y2="126" stroke="var(--line)" stroke-width="1.3" />
<rect x="128" y="126" width="116" height="48" rx="6" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.3" />
<text x="186" y="146" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="14" font-weight="600">fn b</text>
<text x="186" y="164" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">ready</text>
<line x1="212" y1="104" x2="312" y2="126" stroke="var(--line)" stroke-width="1.3" />
<rect x="252" y="126" width="116" height="48" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="310" y="146" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">fn c</text>
<text x="310" y="164" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">offset + 1</text>
<line x1="186" y1="174" x2="186" y2="186" stroke="var(--line)" stroke-width="1.3" />
<rect x="126" y="186" width="120" height="32" rx="6" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.3" />
<text x="186" y="206.5" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="14" font-weight="600">Block'</text>
<line x1="186" y1="218" x2="186" y2="230" stroke="var(--line)" stroke-width="1.3" />
<rect x="126" y="230" width="120" height="32" rx="6" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.3" />
<text x="186" y="250.5" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="14" font-weight="600">Let x = 12</text>
<rect x="4" y="276" width="364" height="46" rx="6" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1" />
<text x="186" y="294.7" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="13">absolute offsets of fn c</text>
<text x="186" y="312.3" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="13">are computed only when asked</text>
</svg>
:::
:::

Finding the node is a short descent. Keep going down while some child still contains the
whole edited range.

```rust filename="covering.rs" highlight="3"
fn covering(node: &SyntaxNode, edit: TextRange) -> SyntaxNode {
    children(node)
        .find(|child| child.text_range().contains_range(edit))
        .map(|child| covering(&child, edit))
        .unwrap_or_else(|| node.clone())
}
```

"Smallest covering node" is a starting point, not the answer. Reparsing is only safe for a
node whose boundaries cannot be moved by what is inside it. A braced block is a good
candidate: if the new text still begins with `{`, ends with the matching `}` and balances
in between, nothing outside it can have changed. Otherwise climb to the next candidate,
and in the worst case reparse the file.

:::callout danger "Lexing is the sneaky part"
Typing `/*` or an opening quote can change how every later byte is tokenized. Check that
the new fragment lexes into a complete, self-contained token sequence before you splice.
:::

:::math
\text{work} \approx \text{size(reparsed node)} + \text{depth} \times \text{children per node}
:::

The first term is the parsing. The second is copying the spine: each ancestor needs a new
node with one child pointer swapped. The size of the file does not appear, apart from how
it affects depth and fan-out.

:::accordion 1 "Do you even need it?" "measure before you splice" amber open
:::decision Start with a full reparse
Hand-written parsers are fast. For ordinary file sizes, reparsing everything on each change may be quick enough, and it has no invalidation bugs.
:::
:::decision Then cache above the parser
Type checking usually costs far more than parsing. Recomputing only what depends on the changed item often pays off sooner.
:::
:::

:::accordion 2 "If you do need it" "correctness first" pink
:::decision Compare against a full parse
In tests, apply random edits and assert that the incremental tree equals a fresh parse of the new text. This one property finds nearly every splicing bug.
:::
:::decision Always keep a fallback
Any doubt about boundaries means reparsing a larger node.
:::
:::

:::stack
rowan | lossless green and red trees for Rust
cstree | a fork of the same idea with persistent red nodes
tree-sitter | incremental parsing generator with bindings for many languages
salsa | on-demand incremental recomputation above the parser
:::

## How we got here

:::timeline
2022 rust-analyzer takes over — the older Rust Language Server is retired in its favour.
2018 tree-sitter gets wider attention — incremental parsing for editors, presented at Strange Loop.
2016 Language Server Protocol — one server can now serve many editors.
2014 Roslyn goes open source — red and green trees become widely known.
1997 Wagner's dissertation — practical algorithms for incremental development environments.
:::

:::quote "Phil Karlton"
There are only two hard things in Computer Science: cache invalidation and naming things.
:::

Incremental parsing is cache invalidation wearing a syntax tree.

:::aside 🦀 "Ferris' hot tip"
You don't need this on day one. Ship the batch parser from parts 1-6 first; reach for
lossless and incremental only when you are building tooling, not a compiler.
:::

:::details "Exercise: what can be reused after renaming fn a to fn ab?"
The name token is new, so the name node, the function node and the file node are rebuilt.
The body of that function is untouched and can be shared, and so can every other function.
Their absolute offsets all moved by one byte, which costs nothing because no green node
stored an offset.
:::

## Takeaways

- Editors need lossless trees that survive broken input on every keystroke.
- Make errors the normal path: missing and extra tokens live inside nodes.
- Incremental reparse touches only the edited subtree.

:::grid
:::gitem Green node
Kind, length and children. Immutable and shareable.
:::
:::gitem Red node
A cursor that knows offset and parent.
:::
:::gitem Event stream
Lets the parser ignore how the tree is stored.
:::
:::gitem Reparse root
The smallest node whose edges cannot move.
:::
:::

Next: [testing, snapshots, and fuzzing](/writing/crafting-a-parser-testing-fuzzing).
