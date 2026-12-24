Recursive descent tells us *when* to build a node. This post is about *what* the node
is. A well-shaped abstract syntax tree (AST) makes every later pass —
[precedence](/writing/crafting-a-parser-pratt), resolution, type-checking — pleasant or
painful.

:::meta-pills
Series | Crafting a parser in Rust
Part | 3 of 8
Stage | tree design
Language | Rust
:::

:::diagram "Where this part sits in the front end"
<svg viewBox="0 0 640 170" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The front end pipeline with this part highlighted">
<defs><marker id="cpa-pipe-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<g opacity=".45">
<rect x="10" y="12" width="108" height="46" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="64" y="32" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">source</text>
<text x="64" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">characters</text>
</g>
<rect x="138" y="12" width="108" height="46" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="192" y="32" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">lexer</text>
<text x="192" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">part 1</text>
<path d="M118 35 L137 35" fill="none" stroke="var(--line)" stroke-width="1.3" marker-end="url(#cpa-pipe-a)"/>
<rect x="266" y="12" width="108" height="46" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="320" y="32" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">parser</text>
<text x="320" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">parts 2 and 4</text>
<path d="M246 35 L265 35" fill="none" stroke="var(--line)" stroke-width="1.3" marker-end="url(#cpa-pipe-a)"/>
<rect x="394" y="12" width="108" height="46" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="448" y="32" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">AST</text>
<text x="448" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">part 3</text>
<path d="M374 35 L393 35" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#cpa-pipe-a)"/>
<g opacity=".45">
<rect x="522" y="12" width="108" height="46" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="576" y="32" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">later passes</text>
<text x="576" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">names, types</text>
</g>
<path d="M502 35 L521 35" fill="none" stroke="var(--line)" stroke-width="1.3" marker-end="url(#cpa-pipe-a)"/>
<rect x="10" y="76" width="74" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="47" y="93" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">lexer</text>
<text x="47" y="108" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">part 1</text>
<rect x="88" y="76" width="74" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="125" y="93" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">descent</text>
<text x="125" y="108" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">part 2</text>
<rect x="166" y="76" width="74" height="40" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="203" y="93" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">AST</text>
<text x="203" y="108" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">part 3</text>
<g opacity=".45">
<rect x="244" y="76" width="74" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="281" y="93" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Pratt</text>
<text x="281" y="108" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">part 4</text>
</g>
<g opacity=".45">
<rect x="322" y="76" width="74" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="359" y="93" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">recovery</text>
<text x="359" y="108" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">part 5</text>
</g>
<g opacity=".45">
<rect x="400" y="76" width="74" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="437" y="93" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">ambiguity</text>
<text x="437" y="108" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">part 6</text>
</g>
<g opacity=".45">
<rect x="478" y="76" width="74" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="515" y="93" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">increm.</text>
<text x="515" y="108" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">part 7</text>
</g>
<g opacity=".45">
<rect x="556" y="76" width="74" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="593" y="93" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">fuzzing</text>
<text x="593" y="108" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">part 8</text>
</g>
<rect x="10" y="136" width="620" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="154" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">The AST is the contract between the parser and everything after it.</text>
</svg>
:::

The concrete problem: `(1 + 2) * 3` has seven tokens. How many nodes should it become,
what should each one remember, and how will a type checker attach its findings to them
later without rewriting the tree?

:::section the types
:::

## Enums all the way down

Rust's enums are a perfect fit: one variant per syntactic form, recursion behind `Box`
(a tree node cannot contain itself by value).

```rust filename="ast.rs" highlight="3,8"
pub enum Expr {
    Literal(Literal),
    Unary { op: UnOp, rhs: Box<Expr> },
    Binary { lhs: Box<Expr>, op: BinOp, rhs: Box<Expr> },
    Group(Box<Expr>),
}

pub enum Stmt {
    Let { name: Ident, value: Expr },
    Expr(Expr),
}
```

The supporting types are small on purpose. Operators get their own enums, so a `match`
on them is exhaustive and a `TokenKind` that is not an operator cannot sneak in.

```rust filename="ast.rs"
pub enum Literal { Number(i64), Bool(bool) }
#[derive(Clone, Copy)] pub enum UnOp { Neg, Not }
#[derive(Clone, Copy)] pub enum BinOp { Add, Sub, Mul, Div, Eq }
pub struct Ident { pub span: Span }
```

:::details "What happens without the Box?"
The compiler has to know the size of Expr. A variant that holds an Expr by value would
make that size include itself, and rustc rejects it with error E0072, a recursive type
with infinite size. A Box is one pointer, so the size is finite again.
:::

:::callout tip "Let exhaustiveness do the reviewing"
Avoid a catch-all `_` arm in passes over the tree. When you add a `Call` variant, the
compiler then lists every place that has to learn about it.
:::

:::signals
:::signal One variant per form
If two syntax forms need different handling later, give them different variants now.
:::
:::signal Statements and expressions apart
A let cannot appear where a value is needed, and the types say so without a runtime check.
:::
:::signal Operators are data
Binary is one variant with an op field, not five variants that are walked identically.
:::
:::signal An error variant
Add Expr::Error so a broken expression still yields a tree. Passes skip it quietly.
:::
:::

## Spans belong on nodes too

The lexer attached spans to tokens; carry them onto AST nodes. A node without a span is
a diagnostic you can't print and a go-to-definition you can't serve.

One tidy way is to rename the enum to `ExprKind` and wrap it, so that every node gets
the common fields in one place:

```rust filename="ast.rs" highlight="3,4"
pub struct Expr {
    pub id: NodeId,
    pub span: Span,
    pub kind: ExprKind,
}
```

The span of a parent runs from its first token to its last, so for a binary node it
comes straight from the two children.

:::math
\text{span}(a \oplus b) = [\,\text{start}(a),\ \text{end}(b)\,)
:::

:::callout warn "Parentheses move the edges"
For a grouped expression the span has to include both parentheses, which no child
knows about. Take it from the tokens the parser consumed, not from the inner node.
:::

## Concrete against abstract

:::callout info "Concrete vs abstract"
A *parse tree* records every token, paren, and semicolon. An *AST* keeps only what later
passes need. Most compilers build the AST directly; IDE-grade tools keep a lossless tree
and derive the AST — more on that in [part seven](/writing/crafting-a-parser-resilient-incremental).
:::

:::diagram "Parse tree against abstract syntax tree"
<svg viewBox="0 0 640 292" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="A parse tree keeps every token, the AST keeps meaning">
<defs><marker id="cpa-cst-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="155" y="16" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">parse tree of (1 + 2) * 3</text>
<text x="485" y="16" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">AST</text>
<path d="M155 62 L90 85" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<path d="M155 62 L190 85" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<path d="M155 62 L260 85" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<path d="M90 118 L30 147" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<path d="M90 118 L100 147" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<path d="M90 118 L170 147" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<path d="M100 180 L50 209" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<path d="M100 180 L100 209" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<path d="M100 180 L150 209" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<rect x="110" y="30" width="90" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="155" y="50" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">product</text>
<rect x="50" y="86" width="80" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="90" y="106" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">group</text>
<g opacity=".45">
<rect x="173" y="86" width="34" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="190" y="106" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">*</text>
</g>
<rect x="243" y="86" width="34" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="260" y="106" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">3</text>
<g opacity=".45">
<rect x="13" y="148" width="34" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="30" y="168" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">(</text>
</g>
<rect x="70" y="148" width="60" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="100" y="168" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">sum</text>
<g opacity=".45">
<rect x="153" y="148" width="34" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="170" y="168" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">)</text>
</g>
<rect x="33" y="210" width="34" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="50" y="230" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">1</text>
<g opacity=".45">
<rect x="83" y="210" width="34" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="100" y="230" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">+</text>
</g>
<rect x="133" y="210" width="34" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="150" y="230" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">2</text>
<path d="M485 62 L430 85" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<path d="M485 62 L550 85" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<path d="M430 118 L430 147" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<path d="M430 180 L385 209" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<path d="M430 180 L475 209" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<rect x="435" y="30" width="100" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="485" y="50" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Binary *</text>
<rect x="390" y="86" width="80" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="430" y="106" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Group</text>
<rect x="530" y="86" width="40" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="550" y="106" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">3</text>
<rect x="380" y="148" width="100" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="430" y="168" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Binary +</text>
<rect x="365" y="210" width="40" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="385" y="230" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">1</text>
<rect x="455" y="210" width="40" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="475" y="230" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">2</text>
<path d="M320 30 L320 240" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4"/>
<rect x="10" y="258" width="620" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="276" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">Punctuation shaped the tree, then left. Group stays because tools care.</text>
</svg>
:::

So the question from the top has an answer. The seven tokens of `(1 + 2) * 3` become six
nodes: the multiplication, the group, the addition and three literals. Drop `Group` and
it is five. A parse tree from the layered grammar in part two would be far deeper, with a
node for every `term` and `factor` the parser passed through, each holding a single child
and saying nothing.

That difference is what you feel in every later pass. A constant folder over the AST has
four cases to handle. Over a parse tree it would spend most of its code stepping through
wrappers and skipping punctuation.

:::details "The six nodes written out"
```text
Binary(Mul)
├── Group
│   └── Binary(Add)
│       ├── Literal(1)
│       └── Literal(2)
└── Literal(3)
```
:::

:::matrix
| Token or rule | In the parse tree | In the AST |
|---|---|---|
| `+`, `*` | leaf | the `op` field |
| `(` and `)` | two leaves | one `Group` node, or nothing |
| `;` | leaf | nothing |
| chain of precedence rules | one node each | nothing |
| comments | attached somewhere | nothing |
:::

Whether to keep `Group` is a real choice. A compiler does not need it, because the tree
shape already records the grouping. A formatter or a lint about redundant parentheses does.

:::section semantics stays outside
:::

## Don't bake semantics into syntax

Tempting mistakes: storing a resolved variable *slot* on a name node, or a *type* on an
expression. The parser knows neither yet. Keep the AST purely syntactic; attach analysis
results in side tables keyed by node id.

:::aside 🦀 "Ferris' hot tip"
Give every node a `NodeId` (a `u32` you bump as you build). Side tables
(`HashMap<NodeId, Type>`) then layer semantics on without mutating the tree or fighting
the borrow checker.
:::

Ids handed out by a counter are dense, so a `Vec` works as well as a map:

```rust filename="analysis.rs"
pub struct Analysis {
    types: Vec<Option<Type>>, // indexed by NodeId
    slots: Vec<Option<Slot>>,
}

impl Analysis {
    pub fn type_of(&self, id: NodeId) -> Option<&Type> {
        self.types.get(id.0 as usize)?.as_ref()
    }
}
```

:::accordion 1 "Resolution" "which declaration does this name mean?" blue
:::decision Reads
The tree, walking scopes from the outside in.
:::
:::decision Writes
A table from the NodeId of each use to the NodeId of its declaration.
:::
:::

:::accordion 2 "Type checking" "what kind of value is this?" purple
:::decision Reads
The tree and the resolution table.
:::
:::decision Writes
A type per expression node, plus diagnostics that point at node spans.
:::
:::

:::accordion 3 "Lowering" "turn syntax into something simpler" green
:::decision Reads
Everything above. By now the program is known to be well formed.
:::
:::decision Writes
A new intermediate representation. The AST is still untouched.
:::
:::

:::section walking it
:::

## Visiting the tree

You'll walk this tree constantly. A hand-written `Visitor` trait beats macros early on —
it is explicit and debuggable.

The trick is to separate "what to do at this node" from "how to reach the children". It is
shown against the plain enum, and with the wrapper you would match on `expr.kind`:

```rust filename="visit.rs" highlight="2,9"
pub trait Visitor {
    fn visit_expr(&mut self, expr: &Expr) { walk_expr(self, expr) }
}

pub fn walk_expr<V: Visitor + ?Sized>(v: &mut V, expr: &Expr) {
    match expr {
        Expr::Literal(_) => {}
        Expr::Unary { rhs, .. } => v.visit_expr(rhs),
        Expr::Binary { lhs, rhs, .. } => { v.visit_expr(lhs); v.visit_expr(rhs); }
        Expr::Group(inner) => v.visit_expr(inner),
    }
}
```

A pass that only cares about literals overrides `visit_expr`, handles that one case and
calls `walk_expr` for the rest. An evaluator does its work after visiting the children:

:::diagram-sequence
:::step "The evaluator visits the root. It cannot add yet, so it visits the left child first."
<svg viewBox="0 0 640 290" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Visitor step 1">
<defs><marker id="cpa-w1-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="12" y="16" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">tree for 1 + 2 * 3</text>
<text x="424" y="16" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">results held by the evaluator</text>
<path d="M150 72 L70 111" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<path d="M150 72 L240 111" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<path d="M240 144 L180 193" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<path d="M240 144 L310 193" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<rect x="95" y="40" width="110" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="150" y="60" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Binary +</text>
<g opacity=".45">
<rect x="20" y="112" width="100" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="70" y="132" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Literal 1</text>
</g>
<g opacity=".45">
<rect x="185" y="112" width="110" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="240" y="132" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Binary *</text>
</g>
<g opacity=".45">
<rect x="130" y="194" width="100" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="180" y="214" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Literal 2</text>
</g>
<g opacity=".45">
<rect x="260" y="194" width="100" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="310" y="214" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Literal 3</text>
</g>
<g opacity=".45">
<rect x="440" y="182" width="150" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="515" y="206" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">empty</text>
</g>
<g opacity=".45">
<rect x="440" y="130" width="150" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="515" y="154" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">empty</text>
</g>
<g opacity=".45">
<rect x="440" y="78" width="150" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="515" y="102" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">empty</text>
</g>
<rect x="10" y="256" width="620" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="274" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">visit_expr(+) asks its children before doing any work</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 366" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Visitor step 1">
<defs><marker id="cpa-w1-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="16" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">tree for 1 + 2 * 3</text>
<text x="4" y="242" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">results held by the evaluator</text>
<path d="M146 64 L66 103" fill="none" stroke="var(--line)" stroke-width="1.3" />
<path d="M146 64 L236 103" fill="none" stroke="var(--line)" stroke-width="1.3" />
<path d="M236 136 L176 185" fill="none" stroke="var(--line)" stroke-width="1.3" />
<path d="M236 136 L306 185" fill="none" stroke="var(--line)" stroke-width="1.3" />
<rect x="91" y="32" width="110" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="146" y="52.7" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Binary +</text>
<g opacity=".45">
<rect x="16" y="104" width="100" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="66" y="124.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Literal 1</text>
</g>
<g opacity=".45">
<rect x="181" y="104" width="110" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="236" y="124.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Binary *</text>
</g>
<g opacity=".45">
<rect x="126" y="186" width="100" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="176" y="206.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Literal 2</text>
</g>
<g opacity=".45">
<rect x="256" y="186" width="100" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="306" y="206.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Literal 3</text>
</g>
<g opacity=".45">
<rect x="4" y="252" width="118" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="63" y="277" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">empty</text>
</g>
<g opacity=".45">
<rect x="127" y="252" width="118" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="277" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">empty</text>
</g>
<g opacity=".45">
<rect x="250" y="252" width="118" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="309" y="277" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">empty</text>
</g>
<rect x="4" y="312" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="329.7" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">visit_expr(+) asks its</text>
<text x="186" y="347.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">children before doing any work</text>
</svg>
:::
:::step "A literal has no children. Its value is pushed."
<svg viewBox="0 0 640 290" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Visitor step 2">
<defs><marker id="cpa-w2-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="12" y="16" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">tree for 1 + 2 * 3</text>
<text x="424" y="16" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">results held by the evaluator</text>
<path d="M150 72 L70 111" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<path d="M150 72 L240 111" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<path d="M240 144 L180 193" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<path d="M240 144 L310 193" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<rect x="95" y="40" width="110" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="150" y="60" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Binary +</text>
<rect x="20" y="112" width="100" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="70" y="132" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Literal 1</text>
<g opacity=".45">
<rect x="185" y="112" width="110" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="240" y="132" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Binary *</text>
</g>
<g opacity=".45">
<rect x="130" y="194" width="100" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="180" y="214" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Literal 2</text>
</g>
<g opacity=".45">
<rect x="260" y="194" width="100" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="310" y="214" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Literal 3</text>
</g>
<rect x="440" y="182" width="150" height="40" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="515" y="206" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">1</text>
<g opacity=".45">
<rect x="440" y="130" width="150" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="515" y="154" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">empty</text>
</g>
<g opacity=".45">
<rect x="440" y="78" width="150" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="515" y="102" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">empty</text>
</g>
<rect x="10" y="256" width="620" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="274" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">leaves produce values</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 366" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Visitor step 2">
<defs><marker id="cpa-w2-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="16" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">tree for 1 + 2 * 3</text>
<text x="4" y="242" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">results held by the evaluator</text>
<path d="M146 64 L66 103" fill="none" stroke="var(--line)" stroke-width="1.3" />
<path d="M146 64 L236 103" fill="none" stroke="var(--line)" stroke-width="1.3" />
<path d="M236 136 L176 185" fill="none" stroke="var(--line)" stroke-width="1.3" />
<path d="M236 136 L306 185" fill="none" stroke="var(--line)" stroke-width="1.3" />
<rect x="91" y="32" width="110" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="146" y="52.7" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Binary +</text>
<rect x="16" y="104" width="100" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="66" y="124.7" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Literal 1</text>
<g opacity=".45">
<rect x="181" y="104" width="110" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="236" y="124.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Binary *</text>
</g>
<g opacity=".45">
<rect x="126" y="186" width="100" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="176" y="206.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Literal 2</text>
</g>
<g opacity=".45">
<rect x="256" y="186" width="100" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="306" y="206.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Literal 3</text>
</g>
<rect x="4" y="252" width="118" height="40" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="63" y="277" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">1</text>
<g opacity=".45">
<rect x="127" y="252" width="118" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="277" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">empty</text>
</g>
<g opacity=".45">
<rect x="250" y="252" width="118" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="309" y="277" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">empty</text>
</g>
<rect x="4" y="312" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="338.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">leaves produce values</text>
</svg>
:::
:::step "The walk moves to the right child, a multiplication, which again waits for its own children."
<svg viewBox="0 0 640 290" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Visitor step 3">
<defs><marker id="cpa-w3-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="12" y="16" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">tree for 1 + 2 * 3</text>
<text x="424" y="16" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">results held by the evaluator</text>
<path d="M150 72 L70 111" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<path d="M150 72 L240 111" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<path d="M240 144 L180 193" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<path d="M240 144 L310 193" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<rect x="95" y="40" width="110" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="150" y="60" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Binary +</text>
<rect x="20" y="112" width="100" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="70" y="132" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Literal 1</text>
<rect x="185" y="112" width="110" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="240" y="132" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Binary *</text>
<g opacity=".45">
<rect x="130" y="194" width="100" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="180" y="214" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Literal 2</text>
</g>
<g opacity=".45">
<rect x="260" y="194" width="100" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="310" y="214" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Literal 3</text>
</g>
<rect x="440" y="182" width="150" height="40" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="515" y="206" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">1</text>
<g opacity=".45">
<rect x="440" y="130" width="150" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="515" y="154" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">empty</text>
</g>
<g opacity=".45">
<rect x="440" y="78" width="150" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="515" y="102" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">empty</text>
</g>
<rect x="10" y="256" width="620" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="274" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">the tree shape already encodes precedence</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 366" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Visitor step 3">
<defs><marker id="cpa-w3-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="16" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">tree for 1 + 2 * 3</text>
<text x="4" y="242" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">results held by the evaluator</text>
<path d="M146 64 L66 103" fill="none" stroke="var(--line)" stroke-width="1.3" />
<path d="M146 64 L236 103" fill="none" stroke="var(--line)" stroke-width="1.3" />
<path d="M236 136 L176 185" fill="none" stroke="var(--line)" stroke-width="1.3" />
<path d="M236 136 L306 185" fill="none" stroke="var(--line)" stroke-width="1.3" />
<rect x="91" y="32" width="110" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="146" y="52.7" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Binary +</text>
<rect x="16" y="104" width="100" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="66" y="124.7" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Literal 1</text>
<rect x="181" y="104" width="110" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="236" y="124.7" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Binary *</text>
<g opacity=".45">
<rect x="126" y="186" width="100" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="176" y="206.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Literal 2</text>
</g>
<g opacity=".45">
<rect x="256" y="186" width="100" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="306" y="206.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Literal 3</text>
</g>
<rect x="4" y="252" width="118" height="40" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="63" y="277" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">1</text>
<g opacity=".45">
<rect x="127" y="252" width="118" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="277" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">empty</text>
</g>
<g opacity=".45">
<rect x="250" y="252" width="118" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="309" y="277" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">empty</text>
</g>
<rect x="4" y="312" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="338.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">the tree shape already encodes precedence</text>
</svg>
:::
:::step "Both literals under the multiplication are visited, left to right."
<svg viewBox="0 0 640 290" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Visitor step 4">
<defs><marker id="cpa-w4-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="12" y="16" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">tree for 1 + 2 * 3</text>
<text x="424" y="16" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">results held by the evaluator</text>
<path d="M150 72 L70 111" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<path d="M150 72 L240 111" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<path d="M240 144 L180 193" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<path d="M240 144 L310 193" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<rect x="95" y="40" width="110" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="150" y="60" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Binary +</text>
<rect x="20" y="112" width="100" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="70" y="132" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Literal 1</text>
<rect x="185" y="112" width="110" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="240" y="132" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Binary *</text>
<rect x="130" y="194" width="100" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="180" y="214" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Literal 2</text>
<rect x="260" y="194" width="100" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="310" y="214" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Literal 3</text>
<rect x="440" y="182" width="150" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="515" y="206" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">1</text>
<rect x="440" y="130" width="150" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="515" y="154" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">2</text>
<rect x="440" y="78" width="150" height="40" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="515" y="102" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">3</text>
<rect x="10" y="256" width="620" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="274" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">evaluation order is the order of the visit calls</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 366" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Visitor step 4">
<defs><marker id="cpa-w4-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="16" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">tree for 1 + 2 * 3</text>
<text x="4" y="242" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">results held by the evaluator</text>
<path d="M146 64 L66 103" fill="none" stroke="var(--line)" stroke-width="1.3" />
<path d="M146 64 L236 103" fill="none" stroke="var(--line)" stroke-width="1.3" />
<path d="M236 136 L176 185" fill="none" stroke="var(--line)" stroke-width="1.3" />
<path d="M236 136 L306 185" fill="none" stroke="var(--line)" stroke-width="1.3" />
<rect x="91" y="32" width="110" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="146" y="52.7" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Binary +</text>
<rect x="16" y="104" width="100" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="66" y="124.7" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Literal 1</text>
<rect x="181" y="104" width="110" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="236" y="124.7" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Binary *</text>
<rect x="126" y="186" width="100" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="176" y="206.7" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Literal 2</text>
<rect x="256" y="186" width="100" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="306" y="206.7" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Literal 3</text>
<rect x="4" y="252" width="118" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="63" y="277" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">1</text>
<rect x="127" y="252" width="118" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="186" y="277" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">2</text>
<rect x="250" y="252" width="118" height="40" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="309" y="277" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">3</text>
<rect x="4" y="312" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="329.7" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">evaluation order is the</text>
<text x="186" y="347.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">order of the visit calls</text>
</svg>
:::
:::step "Back in the multiplication node, the two newest values are combined."
<svg viewBox="0 0 640 290" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Visitor step 5">
<defs><marker id="cpa-w5-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="12" y="16" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">tree for 1 + 2 * 3</text>
<text x="424" y="16" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">results held by the evaluator</text>
<path d="M150 72 L70 111" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<path d="M150 72 L240 111" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<path d="M240 144 L180 193" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<path d="M240 144 L310 193" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<rect x="95" y="40" width="110" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="150" y="60" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Binary +</text>
<rect x="20" y="112" width="100" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="70" y="132" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Literal 1</text>
<rect x="185" y="112" width="110" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="240" y="132" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Binary *</text>
<rect x="130" y="194" width="100" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="180" y="214" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Literal 2</text>
<rect x="260" y="194" width="100" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="310" y="214" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Literal 3</text>
<rect x="440" y="182" width="150" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="515" y="206" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">1</text>
<rect x="440" y="130" width="150" height="40" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="515" y="154" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">2 * 3 = 6</text>
<g opacity=".45">
<rect x="440" y="78" width="150" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="515" y="102" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">empty</text>
</g>
<rect x="10" y="256" width="620" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="274" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">post-order: children first, then the node itself</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 366" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Visitor step 5">
<defs><marker id="cpa-w5-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="16" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">tree for 1 + 2 * 3</text>
<text x="4" y="242" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">results held by the evaluator</text>
<path d="M146 64 L66 103" fill="none" stroke="var(--line)" stroke-width="1.3" />
<path d="M146 64 L236 103" fill="none" stroke="var(--line)" stroke-width="1.3" />
<path d="M236 136 L176 185" fill="none" stroke="var(--line)" stroke-width="1.3" />
<path d="M236 136 L306 185" fill="none" stroke="var(--line)" stroke-width="1.3" />
<rect x="91" y="32" width="110" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="146" y="52.7" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Binary +</text>
<rect x="16" y="104" width="100" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="66" y="124.7" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Literal 1</text>
<rect x="181" y="104" width="110" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="236" y="124.7" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Binary *</text>
<rect x="126" y="186" width="100" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="176" y="206.7" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Literal 2</text>
<rect x="256" y="186" width="100" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="306" y="206.7" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Literal 3</text>
<rect x="4" y="252" width="118" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="63" y="277" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">1</text>
<rect x="127" y="252" width="118" height="40" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="186" y="277" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">2 * 3 = 6</text>
<g opacity=".45">
<rect x="250" y="252" width="118" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="309" y="277" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">empty</text>
</g>
<rect x="4" y="312" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="329.7" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">post-order: children</text>
<text x="186" y="347.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">first, then the node itself</text>
</svg>
:::
:::step "Back at the root, the addition combines what is left. One walk, one answer."
<svg viewBox="0 0 640 290" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Visitor step 6">
<defs><marker id="cpa-w6-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="12" y="16" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">tree for 1 + 2 * 3</text>
<text x="424" y="16" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">results held by the evaluator</text>
<path d="M150 72 L70 111" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<path d="M150 72 L240 111" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<path d="M240 144 L180 193" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<path d="M240 144 L310 193" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<rect x="95" y="40" width="110" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="150" y="60" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Binary +</text>
<rect x="20" y="112" width="100" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="70" y="132" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Literal 1</text>
<rect x="185" y="112" width="110" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="240" y="132" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Binary *</text>
<rect x="130" y="194" width="100" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="180" y="214" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Literal 2</text>
<rect x="260" y="194" width="100" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="310" y="214" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Literal 3</text>
<rect x="440" y="182" width="150" height="40" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="515" y="206" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">1 + 6 = 7</text>
<g opacity=".45">
<rect x="440" y="130" width="150" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="515" y="154" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">empty</text>
</g>
<g opacity=".45">
<rect x="440" y="78" width="150" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="515" y="102" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">empty</text>
</g>
<rect x="10" y="256" width="620" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="274" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">no precedence logic anywhere in the evaluator</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 366" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Visitor step 6">
<defs><marker id="cpa-w6-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="16" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">tree for 1 + 2 * 3</text>
<text x="4" y="242" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">results held by the evaluator</text>
<path d="M146 64 L66 103" fill="none" stroke="var(--line)" stroke-width="1.3" />
<path d="M146 64 L236 103" fill="none" stroke="var(--line)" stroke-width="1.3" />
<path d="M236 136 L176 185" fill="none" stroke="var(--line)" stroke-width="1.3" />
<path d="M236 136 L306 185" fill="none" stroke="var(--line)" stroke-width="1.3" />
<rect x="91" y="32" width="110" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="146" y="52.7" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Binary +</text>
<rect x="16" y="104" width="100" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="66" y="124.7" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Literal 1</text>
<rect x="181" y="104" width="110" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="236" y="124.7" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Binary *</text>
<rect x="126" y="186" width="100" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="176" y="206.7" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Literal 2</text>
<rect x="256" y="186" width="100" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="306" y="206.7" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Literal 3</text>
<rect x="4" y="252" width="118" height="40" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="63" y="277" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">1 + 6 = 7</text>
<g opacity=".45">
<rect x="127" y="252" width="118" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="277" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">empty</text>
</g>
<g opacity=".45">
<rect x="250" y="252" width="118" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="309" y="277" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">empty</text>
</g>
<rect x="4" y="312" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="329.7" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">no precedence logic</text>
<text x="186" y="347.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">anywhere in the evaluator</text>
</svg>
:::
:::

For a pass that returns a value, a plain recursive function with a `match` is often
clearer than a trait. Use the visitor when many passes share the same traversal.

## Owned tree or arena

:::cards
:::card stack "Owned tree" "owns: simplicity"
- `Box<Expr>` children
- moved and consumed by passes
Best for a batch compiler that runs once.
:::
:::card heap "Arena + ids" "owns: cross-references"
- nodes in a `Vec`, referenced by index
- cheap to share, no borrow fights
Best when many passes revisit the same nodes.
:::
:::

```rust filename="arena.rs"
#[derive(Clone, Copy)]
pub struct ExprId(u32);

#[derive(Default)]
pub struct Ast { exprs: Vec<Expr> }

impl Ast {
    pub fn alloc(&mut self, expr: Expr) -> ExprId {
        self.exprs.push(expr);
        ExprId(self.exprs.len() as u32 - 1)
    }
}
```

In this version the variants hold an `ExprId` where they held a `Box<Expr>`.

:::diagram "The same tree stored as an arena"
<svg viewBox="0 0 640 214" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Nodes in a vector, children referred to by index">
<defs><marker id="cpa-arena-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="12" y="18" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">Ast.exprs : Vec&lt;Expr&gt;, filled as the parser finishes each node (1 + 2 * 3)</text>
<rect x="12" y="72" width="112" height="46" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="68" y="92" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Literal 1</text>
<text x="68" y="107" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">id 0</text>
<rect x="138" y="72" width="112" height="46" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="194" y="92" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Literal 2</text>
<text x="194" y="107" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">id 1</text>
<rect x="264" y="72" width="112" height="46" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="320" y="92" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Literal 3</text>
<text x="320" y="107" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">id 2</text>
<rect x="390" y="72" width="112" height="46" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="446" y="92" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Mul(1, 2)</text>
<text x="446" y="107" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">id 3</text>
<rect x="516" y="72" width="112" height="46" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="572" y="92" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Add(0, 3)</text>
<text x="572" y="107" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">id 4</text>
<path d="M446 72 Q320 28 194 72" fill="none" stroke="var(--fnc)" stroke-width="1.6" marker-end="url(#cpa-arena-a)"/>
<path d="M446 72 Q383 46 320 72" fill="none" stroke="var(--fnc)" stroke-width="1.6" marker-end="url(#cpa-arena-a)"/>
<path d="M572 118 Q320 208 68 118" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#cpa-arena-a)"/>
<path d="M572 118 Q509 148 446 118" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#cpa-arena-a)"/>
<rect x="10" y="180" width="620" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="198" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">Children always sit earlier in the vector, so one forward loop is bottom-up.</text>
</svg>
:::

:::tabs
:::tab "Memory"
:::concept perf "Owned"
One heap allocation per boxed child. Nodes can end up scattered across the heap.
:::
:::concept rust "Arena"
Nodes sit side by side in one growing buffer, and ids are half the size of a 64-bit pointer.
:::
:::
:::tab "Deep input"
:::concept perf "Owned"
Dropping a very deep Box chain recurses once per level and can overflow the stack.
:::
:::concept rust "Arena"
Dropping the vector frees the nodes one after another, however deep the logical tree is.
:::
:::
:::tab "Editing"
:::concept micro "Owned"
Rewrites are easy: swap a subtree with std::mem::replace and the old one is freed.
:::
:::concept dist "Arena"
Replaced nodes stay in the vector as garbage until the whole arena goes.
:::
:::
:::

:::grid
:::gitem Compiler, one shot
Start owned. It is the least code.
:::
:::gitem Language server
Arena or lossless tree, because many queries revisit the same nodes.
:::
:::gitem Optimiser
Do not optimise on the AST at all. Lower it first.
:::
:::

:::timeline
1994 | Visitor | Design Patterns by Gamma, Helm, Johnson and Vlissides names the traversal pattern. | layers
1962 | Abstract syntax | John McCarthy argues for describing a language by its structure rather than its spelling. | book
1960 | S-expressions | McCarthy's Lisp paper writes programs as the very trees the machine evaluates. | terminal
:::

:::quote
Put into the tree what the programmer wrote. Put into tables what the compiler found out.
:::

## Takeaways

- One enum variant per form; recurse through `Box`.
- Spans and a `NodeId` on every node; semantics live in side tables.
- Choose owned tree vs arena by how many passes touch it.

:::icon-cards accent
layers | Shape | Enums with one variant per form, checked exhaustively.
flag | Identity | A span for humans and a NodeId for the compiler on every node.
shield | Purity | Analysis results live beside the tree, never inside it.
:::

:::stack
ast.rs | node types and operators
visit.rs | shared traversal
analysis.rs | side tables keyed by NodeId
arena.rs | optional flat storage
:::

Next: [Pratt parsing and precedence](/writing/crafting-a-parser-pratt).
