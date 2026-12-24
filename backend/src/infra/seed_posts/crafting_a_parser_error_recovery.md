A parser that gives up on the first syntax error is fine for a homework interpreter and
useless for everything else. Compilers and editors must report *many* errors per run and
keep producing a usable tree. This post is about parsing that bends instead of breaking.

:::meta-pills
Series | Crafting a parser in Rust
Part | 5 of 8
Builds on | recursive descent and the AST
You get | many errors per run, one tree
:::

The earlier parts quietly assumed the input was correct. Real input almost never is while
someone is working on it: a missing semicolon, a stray bracket, a keyword half typed. The
question is not whether your parser will meet broken text, but what it does next.

:::section the three jobs of a parser that meets bad input
:::

:::icon-cards
flag | Report | Say what is wrong, where, and if possible how to fix it.
shield | Survive | Never panic, never loop forever, never give up on the rest of the file.
layers | Deliver | Return a tree that later stages can still walk, with the damage marked.
:::

## Errors are data, not exceptions

Don't `panic!` or bail with the first surprise. Push a diagnostic into a list, insert an
**error node**, and keep parsing.

```rust filename="diag.rs" highlight="5"
fn expect(&mut self, kind: TokenKind) -> Token {
    if self.peek().kind == kind {
        self.bump()
    } else {
        self.error(Diagnostic::expected(kind, self.peek())); // record + continue
        Token::missing(self.peek().span)                     // synthetic node
    }
}
```

It is tempting to reach for `Result` and the `?` operator here, because that is how most
Rust code reports failure. The trouble is that `?` unwinds. One bad token deep inside an
expression travels up through `factor`, `term`, `expr`, `statement` and `program`, and
every half-built node on the way is dropped. You end up with an error and no tree.

So the signature of a recovering parser looks different. Each rule returns a node, always.
The failure is written down on the side, in a list the parser owns, and the node it returns
says "something is missing here".

```rust filename="output.rs"
pub struct Parse {
    pub tree: Ast,
    pub diagnostics: Vec<Diagnostic>,
}

pub struct Diagnostic {
    pub span: Span,
    pub message: String,
    pub help: Option<String>,
}
```

:::tabs
:::tab "Bail out"
:::concept perf "Result and ?"
The first mistake unwinds the whole call stack. Simple to write and fine for a config file or a calculator, where the user fixes one thing and reruns at once.
:::
:::
:::tab "Recover"
:::concept rust "Node plus diagnostic"
Every rule returns a node. Problems go into a list on the parser. The caller never has to ask whether parsing succeeded before looking at the tree.
:::
:::
:::tab "Hybrid"
:::concept dist "Result inside, recovery at the seams"
Inner rules return Result, and the statement loop catches it, records it and synchronizes. A good first step when you are retrofitting a parser that already uses the question mark everywhere.
:::
:::
:::

:::details "What does an error node look like in the AST?"
It is an ordinary variant next to the others: `Expr::Error(Span)` and `Stmt::Error(Span)`.
The span covers whatever was skipped or could not be understood.

Later passes treat it as "anything goes". A type checker gives it an unknown type that is
compatible with everything, so one syntax error does not become a second, confusing type
error. A code generator never sees it, because you do not generate code when the
diagnostics list is non-empty.
:::

## Four ways to repair a parse

Compiler textbooks, the Dragon Book among them, group recovery into a few families. You
will use more than one.

:::matrix
| Strategy | What the parser does | Good for | Risk |
|---|---|---|---|
| Insert | pretends a missing token was there | a forgotten `;` or `)` | inventing structure that is not there |
| Delete | skips one unexpected token | a doubled comma | throwing away something that mattered |
| Panic mode | skips to a safe boundary | anything badly mangled | losing a whole construct |
| Error production | has a grammar rule for the mistake | `=` typed where `==` was meant | the grammar grows with every case |
:::

Insertion is what `expect` does above: it hands back a token that was never in the file.
Deletion is its mirror image. If the current token is wrong but the *next* one is exactly
what you wanted, drop the current one and carry on.

```rust filename="expect.rs" highlight="2"
fn expect_with_deletion(&mut self, kind: TokenKind) -> Token {
    if self.peek().kind != kind && self.peek_nth(1).kind == kind {
        self.error(Diagnostic::unexpected(self.peek()));
        self.bump(); // drop the intruder
    }
    self.expect(kind)
}
```

## Panic-mode recovery

When a rule is hopelessly lost, **synchronize**: skip tokens until you reach a known
boundary — a `;`, a `}`, or the start of the next statement — then resume. You lose one
construct, not the rest of the file.

The name sounds dramatic, but the idea is calm and mechanical. Step through it once on a
two-statement program where the first statement is nonsense.

:::diagram-sequence
:::step "The parser has read let a = and meets a token it cannot use"
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="an expression is required here, and &quot;)&quot; cannot start one">
<defs><marker id="er-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">TOKENS</text>
<rect x="20.0" y="34" width="49.1" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="44.55" y="52.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">let</text>
<rect x="75.1" y="34" width="49.1" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="99.64999999999999" y="52.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">a</text>
<rect x="130.2" y="34" width="49.1" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="154.75" y="52.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">=</text>
<rect x="185.3" y="34" width="49.1" height="28" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.3"/><text x="209.85000000000002" y="52.0" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="600">)</text>
<rect x="240.4" y="34" width="49.1" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="264.95" y="52.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">+</text>
<rect x="295.5" y="34" width="49.1" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="320.05" y="52.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">;</text>
<rect x="350.5" y="34" width="49.1" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="375.05" y="52.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">let</text>
<rect x="405.6" y="34" width="49.1" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="430.15000000000003" y="52.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">b</text>
<rect x="460.7" y="34" width="49.1" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="485.25" y="52.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">=</text>
<rect x="515.8" y="34" width="49.1" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="540.3499999999999" y="52.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">2</text>
<rect x="570.9" y="34" width="49.1" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="595.4499999999999" y="52.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">;</text>
<line x1="209.8" y1="80" x2="209.8" y2="65" stroke="var(--acc)" stroke-width="1.4" marker-end="url(#er-a)"/>
<text x="209.8" y="92" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5">peek</text>
<text x="20" y="116" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">TREE SO FAR</text>
<rect x="20" y="126" width="90" height="30" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="65.0" y="145.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">Block</text>
<rect x="146" y="126" width="190" height="40" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/><text x="241.0" y="143.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Let a</text><text x="241.0" y="158.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">value: ?</text>
<line x1="110" y1="141" x2="144" y2="146" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#er-a)"/>
<text x="390" y="116" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">DIAGNOSTICS</text>
<rect x="390" y="126" width="230" height="40" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/><text x="505.0" y="150.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">empty</text>
<rect x="20" y="226" width="600" height="26" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320.0" y="243" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11.5">an expression is required here, and ")" cannot start one</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 376" xmlns="http://www.w3.org/2000/svg" role="img" aria-label='an expression is required here, and ")" cannot start one'>
<defs><marker id="er-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="16" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">TOKENS</text>
<rect x="4" y="26" width="31" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="19.5" y="47.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">let</text>
<rect x="37.3" y="26" width="31" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="52.8" y="47.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">a</text>
<rect x="70.6" y="26" width="31" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="86.1" y="47.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">=</text>
<rect x="103.9" y="26" width="31" height="34" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.3" />
<text x="119.4" y="47.5" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="600">)</text>
<rect x="137.2" y="26" width="31" height="34" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="152.7" y="47.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">+</text>
<rect x="170.5" y="26" width="31" height="34" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="186" y="47.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">;</text>
<rect x="203.8" y="26" width="31" height="34" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="219.3" y="47.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">let</text>
<rect x="237.1" y="26" width="31" height="34" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="252.6" y="47.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">b</text>
<rect x="270.4" y="26" width="31" height="34" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="285.9" y="47.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">=</text>
<rect x="303.7" y="26" width="31" height="34" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="319.2" y="47.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">2</text>
<rect x="337" y="26" width="31" height="34" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="352.5" y="47.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">;</text>
<line x1="119.4" y1="80" x2="119.4" y2="63" stroke="var(--acc)" stroke-width="1.4" marker-end="url(#er-a)" />
<text x="119.4" y="94" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">peek</text>
<text x="4" y="112" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">TREE SO FAR</text>
<rect x="4" y="120" width="76" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="42" y="141.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">Block</text>
<rect x="112" y="120" width="256" height="48" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="240" y="140" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">Let a</text>
<text x="240" y="158" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">value: ?</text>
<line x1="80" y1="137" x2="109" y2="137" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#er-a)" />
<text x="4" y="250" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">DIAGNOSTICS</text>
<rect x="4" y="258" width="364" height="48" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="186" y="286.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">empty</text>
<rect x="4" y="320" width="364" height="46" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="338.7" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">an expression is required</text>
<text x="186" y="356.3" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">here, and ")" cannot start one</text>
</svg>
:::
:::step "Record the problem as data and leave a placeholder node"
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="record one diagnostic, put an Error node where the value goes">
<defs><marker id="er-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">TOKENS</text>
<rect x="20.0" y="34" width="49.1" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="44.55" y="52.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">let</text>
<rect x="75.1" y="34" width="49.1" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="99.64999999999999" y="52.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">a</text>
<rect x="130.2" y="34" width="49.1" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="154.75" y="52.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">=</text>
<rect x="185.3" y="34" width="49.1" height="28" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.3"/><text x="209.85000000000002" y="52.0" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="600">)</text>
<rect x="240.4" y="34" width="49.1" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="264.95" y="52.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">+</text>
<rect x="295.5" y="34" width="49.1" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="320.05" y="52.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">;</text>
<rect x="350.5" y="34" width="49.1" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="375.05" y="52.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">let</text>
<rect x="405.6" y="34" width="49.1" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="430.15000000000003" y="52.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">b</text>
<rect x="460.7" y="34" width="49.1" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="485.25" y="52.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">=</text>
<rect x="515.8" y="34" width="49.1" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="540.3499999999999" y="52.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">2</text>
<rect x="570.9" y="34" width="49.1" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="595.4499999999999" y="52.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">;</text>
<line x1="209.8" y1="80" x2="209.8" y2="65" stroke="var(--warn)" stroke-width="1.4" marker-end="url(#er-a)"/>
<text x="209.8" y="92" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="10.5">error</text>
<text x="20" y="116" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">TREE SO FAR</text>
<rect x="20" y="126" width="90" height="30" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="65.0" y="145.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">Block</text>
<rect x="146" y="126" width="190" height="40" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.3"/><text x="241.0" y="143.0" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="600">Let a</text><text x="241.0" y="158.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">value: Error</text>
<line x1="110" y1="141" x2="144" y2="146" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#er-a)"/>
<text x="390" y="116" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">DIAGNOSTICS</text>
<rect x="390" y="126" width="230" height="40" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.3"/><text x="505.0" y="143.0" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="600">expected expression</text><text x="505.0" y="158.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">span: the ")" token</text>
<rect x="20" y="226" width="600" height="26" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1"/>
<text x="320.0" y="243" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="11.5">record one diagnostic, put an Error node where the value goes</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 376" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="record one diagnostic, put an Error node where the value goes">
<defs><marker id="er-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="16" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">TOKENS</text>
<rect x="4" y="26" width="31" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="19.5" y="47.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">let</text>
<rect x="37.3" y="26" width="31" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="52.8" y="47.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">a</text>
<rect x="70.6" y="26" width="31" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="86.1" y="47.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">=</text>
<rect x="103.9" y="26" width="31" height="34" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.3" />
<text x="119.4" y="47.5" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="600">)</text>
<rect x="137.2" y="26" width="31" height="34" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="152.7" y="47.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">+</text>
<rect x="170.5" y="26" width="31" height="34" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="186" y="47.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">;</text>
<rect x="203.8" y="26" width="31" height="34" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="219.3" y="47.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">let</text>
<rect x="237.1" y="26" width="31" height="34" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="252.6" y="47.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">b</text>
<rect x="270.4" y="26" width="31" height="34" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="285.9" y="47.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">=</text>
<rect x="303.7" y="26" width="31" height="34" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="319.2" y="47.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">2</text>
<rect x="337" y="26" width="31" height="34" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="352.5" y="47.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">;</text>
<line x1="119.4" y1="80" x2="119.4" y2="63" stroke="var(--warn)" stroke-width="1.4" marker-end="url(#er-a)" />
<text x="119.4" y="94" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13">error</text>
<text x="4" y="112" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">TREE SO FAR</text>
<rect x="4" y="120" width="76" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="42" y="141.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">Block</text>
<rect x="112" y="120" width="256" height="48" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.3" />
<text x="240" y="140" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="600">Let a</text>
<text x="240" y="158" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">value: Error</text>
<line x1="80" y1="137" x2="109" y2="137" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#er-a)" />
<text x="4" y="250" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">DIAGNOSTICS</text>
<rect x="4" y="258" width="364" height="48" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.3" />
<text x="186" y="278" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="600">expected expression</text>
<text x="186" y="296" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">span: the ")" token</text>
<rect x="4" y="320" width="364" height="46" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1" />
<text x="186" y="338.7" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13">record one diagnostic, put an</text>
<text x="186" y="356.3" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13">Error node where the value goes</text>
</svg>
:::
:::step "Synchronize: skip tokens until a statement boundary"
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="panic mode: discard &quot;)&quot; and &quot;+&quot; in silence until &quot;;&quot;">
<defs><marker id="er-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">TOKENS</text>
<rect x="20.0" y="34" width="49.1" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="44.55" y="52.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">let</text>
<rect x="75.1" y="34" width="49.1" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="99.64999999999999" y="52.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">a</text>
<rect x="130.2" y="34" width="49.1" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="154.75" y="52.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">=</text>
<rect x="185.3" y="34" width="49.1" height="28" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/><text x="209.85000000000002" y="52.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">)</text>
<rect x="240.4" y="34" width="49.1" height="28" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/><text x="264.95" y="52.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">+</text>
<rect x="295.5" y="34" width="49.1" height="28" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/><text x="320.05" y="52.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">;</text>
<rect x="350.5" y="34" width="49.1" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="375.05" y="52.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">let</text>
<rect x="405.6" y="34" width="49.1" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="430.15000000000003" y="52.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">b</text>
<rect x="460.7" y="34" width="49.1" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="485.25" y="52.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">=</text>
<rect x="515.8" y="34" width="49.1" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="540.3499999999999" y="52.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">2</text>
<rect x="570.9" y="34" width="49.1" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="595.4499999999999" y="52.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">;</text>
<line x1="320.0" y1="80" x2="320.0" y2="65" stroke="var(--acc)" stroke-width="1.4" marker-end="url(#er-a)"/>
<text x="320.0" y="92" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5">sync point</text>
<text x="20" y="116" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">TREE SO FAR</text>
<rect x="20" y="126" width="90" height="30" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="65.0" y="145.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">Block</text>
<rect x="146" y="126" width="190" height="40" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.3"/><text x="241.0" y="143.0" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="600">Let a</text><text x="241.0" y="158.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">value: Error</text>
<line x1="110" y1="141" x2="144" y2="146" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#er-a)"/>
<text x="390" y="116" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">DIAGNOSTICS</text>
<rect x="390" y="126" width="230" height="40" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.3"/><text x="505.0" y="143.0" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="600">expected expression</text><text x="505.0" y="158.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">span: the ")" token</text>
<rect x="20" y="226" width="600" height="26" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320.0" y="243" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11.5">panic mode: discard ")" and "+" in silence until ";"</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 376" xmlns="http://www.w3.org/2000/svg" role="img" aria-label='panic mode: discard ")" and "+" in silence until ";"'>
<defs><marker id="er-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="16" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">TOKENS</text>
<rect x="4" y="26" width="31" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="19.5" y="47.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">let</text>
<rect x="37.3" y="26" width="31" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="52.8" y="47.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">a</text>
<rect x="70.6" y="26" width="31" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="86.1" y="47.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">=</text>
<rect x="103.9" y="26" width="31" height="34" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="119.4" y="47.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">)</text>
<rect x="137.2" y="26" width="31" height="34" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="152.7" y="47.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">+</text>
<rect x="170.5" y="26" width="31" height="34" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="186" y="47.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">;</text>
<rect x="203.8" y="26" width="31" height="34" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="219.3" y="47.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">let</text>
<rect x="237.1" y="26" width="31" height="34" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="252.6" y="47.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">b</text>
<rect x="270.4" y="26" width="31" height="34" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="285.9" y="47.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">=</text>
<rect x="303.7" y="26" width="31" height="34" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="319.2" y="47.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">2</text>
<rect x="337" y="26" width="31" height="34" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="352.5" y="47.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">;</text>
<line x1="186" y1="80" x2="186" y2="63" stroke="var(--acc)" stroke-width="1.4" marker-end="url(#er-a)" />
<text x="186" y="94" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">sync point</text>
<text x="4" y="112" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">TREE SO FAR</text>
<rect x="4" y="120" width="76" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="42" y="141.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">Block</text>
<rect x="112" y="120" width="256" height="48" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.3" />
<text x="240" y="140" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="600">Let a</text>
<text x="240" y="158" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">value: Error</text>
<line x1="80" y1="137" x2="109" y2="137" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#er-a)" />
<text x="4" y="250" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">DIAGNOSTICS</text>
<rect x="4" y="258" width="364" height="48" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.3" />
<text x="186" y="278" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="600">expected expression</text>
<text x="186" y="296" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">span: the ")" token</text>
<rect x="4" y="320" width="364" height="46" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="338.7" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">panic mode: discard ")" and</text>
<text x="186" y="356.3" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">"+" in silence until ";"</text>
</svg>
:::
:::step "Cross the boundary and switch error reporting back on"
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="eat the &quot;;&quot; and leave panic mode: the next statement starts clean">
<defs><marker id="er-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">TOKENS</text>
<rect x="20.0" y="34" width="49.1" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="44.55" y="52.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">let</text>
<rect x="75.1" y="34" width="49.1" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="99.64999999999999" y="52.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">a</text>
<rect x="130.2" y="34" width="49.1" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="154.75" y="52.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">=</text>
<rect x="185.3" y="34" width="49.1" height="28" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/><text x="209.85000000000002" y="52.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">)</text>
<rect x="240.4" y="34" width="49.1" height="28" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/><text x="264.95" y="52.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">+</text>
<rect x="295.5" y="34" width="49.1" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="320.05" y="52.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">;</text>
<rect x="350.5" y="34" width="49.1" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="375.05" y="52.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">let</text>
<rect x="405.6" y="34" width="49.1" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="430.15000000000003" y="52.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">b</text>
<rect x="460.7" y="34" width="49.1" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="485.25" y="52.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">=</text>
<rect x="515.8" y="34" width="49.1" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="540.3499999999999" y="52.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">2</text>
<rect x="570.9" y="34" width="49.1" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="595.4499999999999" y="52.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">;</text>
<line x1="375.0" y1="80" x2="375.0" y2="65" stroke="var(--acc)" stroke-width="1.4" marker-end="url(#er-a)"/>
<text x="375.0" y="92" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5">resume</text>
<text x="20" y="116" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">TREE SO FAR</text>
<rect x="20" y="126" width="90" height="30" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="65.0" y="145.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">Block</text>
<rect x="146" y="126" width="190" height="40" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.3"/><text x="241.0" y="143.0" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="600">Let a</text><text x="241.0" y="158.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">value: Error</text>
<line x1="110" y1="141" x2="144" y2="146" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#er-a)"/>
<text x="390" y="116" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">DIAGNOSTICS</text>
<rect x="390" y="126" width="230" height="40" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.3"/><text x="505.0" y="143.0" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="600">expected expression</text><text x="505.0" y="158.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">span: the ")" token</text>
<rect x="20" y="226" width="600" height="26" rx="6" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1"/>
<text x="320.0" y="243" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="11.5">eat the ";" and leave panic mode: the next statement starts clean</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 376" xmlns="http://www.w3.org/2000/svg" role="img" aria-label='eat the ";" and leave panic mode: the next statement starts clean'>
<defs><marker id="er-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="16" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">TOKENS</text>
<rect x="4" y="26" width="31" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="19.5" y="47.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">let</text>
<rect x="37.3" y="26" width="31" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="52.8" y="47.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">a</text>
<rect x="70.6" y="26" width="31" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="86.1" y="47.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">=</text>
<rect x="103.9" y="26" width="31" height="34" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="119.4" y="47.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">)</text>
<rect x="137.2" y="26" width="31" height="34" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="152.7" y="47.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">+</text>
<rect x="170.5" y="26" width="31" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="186" y="47.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">;</text>
<rect x="203.8" y="26" width="31" height="34" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="219.3" y="47.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">let</text>
<rect x="237.1" y="26" width="31" height="34" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="252.6" y="47.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">b</text>
<rect x="270.4" y="26" width="31" height="34" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="285.9" y="47.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">=</text>
<rect x="303.7" y="26" width="31" height="34" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="319.2" y="47.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">2</text>
<rect x="337" y="26" width="31" height="34" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="352.5" y="47.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">;</text>
<line x1="219.3" y1="80" x2="219.3" y2="63" stroke="var(--acc)" stroke-width="1.4" marker-end="url(#er-a)" />
<text x="219.3" y="94" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">resume</text>
<text x="4" y="112" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">TREE SO FAR</text>
<rect x="4" y="120" width="76" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="42" y="141.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">Block</text>
<rect x="112" y="120" width="256" height="48" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.3" />
<text x="240" y="140" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="600">Let a</text>
<text x="240" y="158" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">value: Error</text>
<line x1="80" y1="137" x2="109" y2="137" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#er-a)" />
<text x="4" y="250" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">DIAGNOSTICS</text>
<rect x="4" y="258" width="364" height="48" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.3" />
<text x="186" y="278" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="600">expected expression</text>
<text x="186" y="296" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">span: the ")" token</text>
<rect x="4" y="320" width="364" height="46" rx="6" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1" />
<text x="186" y="338.7" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="13">eat the ";" and leave panic mode:</text>
<text x="186" y="356.3" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="13">the next statement starts clean</text>
</svg>
:::
:::step "Carry on: later code gets a normal parse"
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="the second statement parses as if nothing had happened">
<defs><marker id="er-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">TOKENS</text>
<rect x="20.0" y="34" width="49.1" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="44.55" y="52.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">let</text>
<rect x="75.1" y="34" width="49.1" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="99.64999999999999" y="52.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">a</text>
<rect x="130.2" y="34" width="49.1" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="154.75" y="52.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">=</text>
<rect x="185.3" y="34" width="49.1" height="28" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/><text x="209.85000000000002" y="52.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">)</text>
<rect x="240.4" y="34" width="49.1" height="28" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/><text x="264.95" y="52.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">+</text>
<rect x="295.5" y="34" width="49.1" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="320.05" y="52.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">;</text>
<rect x="350.5" y="34" width="49.1" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="375.05" y="52.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">let</text>
<rect x="405.6" y="34" width="49.1" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="430.15000000000003" y="52.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">b</text>
<rect x="460.7" y="34" width="49.1" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="485.25" y="52.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">=</text>
<rect x="515.8" y="34" width="49.1" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="540.3499999999999" y="52.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">2</text>
<rect x="570.9" y="34" width="49.1" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="595.4499999999999" y="52.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">;</text>
<text x="20" y="116" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">TREE SO FAR</text>
<rect x="20" y="126" width="90" height="30" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="65.0" y="145.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">Block</text>
<rect x="146" y="126" width="190" height="40" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.3"/><text x="241.0" y="143.0" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="600">Let a</text><text x="241.0" y="158.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">value: Error</text>
<line x1="110" y1="141" x2="144" y2="146" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#er-a)"/>
<rect x="146" y="174" width="190" height="40" rx="6" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.3"/><text x="241.0" y="191.0" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="12" font-weight="600">Let b</text><text x="241.0" y="206.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">value: 2</text>
<line x1="110" y1="141" x2="144" y2="194" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#er-a)"/>
<text x="390" y="116" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">DIAGNOSTICS</text>
<rect x="390" y="126" width="230" height="40" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.3"/><text x="505.0" y="143.0" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="600">expected expression</text><text x="505.0" y="158.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">span: the ")" token</text>
<rect x="20" y="226" width="600" height="26" rx="6" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1"/>
<text x="320.0" y="243" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="11.5">the second statement parses as if nothing had happened</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 376" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="the second statement parses as if nothing had happened">
<defs><marker id="er-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="16" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">TOKENS</text>
<rect x="4" y="26" width="31" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="19.5" y="47.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">let</text>
<rect x="37.3" y="26" width="31" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="52.8" y="47.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">a</text>
<rect x="70.6" y="26" width="31" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="86.1" y="47.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">=</text>
<rect x="103.9" y="26" width="31" height="34" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="119.4" y="47.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">)</text>
<rect x="137.2" y="26" width="31" height="34" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="152.7" y="47.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">+</text>
<rect x="170.5" y="26" width="31" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="186" y="47.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">;</text>
<rect x="203.8" y="26" width="31" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="219.3" y="47.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">let</text>
<rect x="237.1" y="26" width="31" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="252.6" y="47.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">b</text>
<rect x="270.4" y="26" width="31" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="285.9" y="47.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">=</text>
<rect x="303.7" y="26" width="31" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="319.2" y="47.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">2</text>
<rect x="337" y="26" width="31" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="352.5" y="47.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">;</text>
<text x="4" y="112" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">TREE SO FAR</text>
<rect x="4" y="120" width="76" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="42" y="141.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">Block</text>
<rect x="112" y="120" width="256" height="48" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.3" />
<text x="240" y="140" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="600">Let a</text>
<text x="240" y="158" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">value: Error</text>
<line x1="80" y1="137" x2="109" y2="137" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#er-a)" />
<rect x="112" y="176" width="256" height="48" rx="6" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.3" />
<text x="240" y="196" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="14" font-weight="600">Let b</text>
<text x="240" y="214" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">value: 2</text>
<path stroke="var(--dim)" stroke-width="1.4" marker-end="url(#er-a)" d="M58 154 L58 192 Q58 200 66 200 L109 200" fill="none" />
<text x="4" y="250" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">DIAGNOSTICS</text>
<rect x="4" y="258" width="364" height="48" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.3" />
<text x="186" y="278" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="600">expected expression</text>
<text x="186" y="296" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">span: the ")" token</text>
<rect x="4" y="320" width="364" height="46" rx="6" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1" />
<text x="186" y="338.7" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="13">the second statement parses</text>
<text x="186" y="356.3" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="13">as if nothing had happened</text>
</svg>
:::
:::step "One typo, one diagnostic, one usable tree"
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="result: a whole tree, two bindings, exactly one message">
<defs><marker id="er-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">TOKENS</text>
<rect x="20.0" y="34" width="49.1" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="44.55" y="52.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">let</text>
<rect x="75.1" y="34" width="49.1" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="99.64999999999999" y="52.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">a</text>
<rect x="130.2" y="34" width="49.1" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="154.75" y="52.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">=</text>
<rect x="185.3" y="34" width="49.1" height="28" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/><text x="209.85000000000002" y="52.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">)</text>
<rect x="240.4" y="34" width="49.1" height="28" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/><text x="264.95" y="52.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">+</text>
<rect x="295.5" y="34" width="49.1" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="320.05" y="52.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">;</text>
<rect x="350.5" y="34" width="49.1" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="375.05" y="52.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">let</text>
<rect x="405.6" y="34" width="49.1" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="430.15000000000003" y="52.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">b</text>
<rect x="460.7" y="34" width="49.1" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="485.25" y="52.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">=</text>
<rect x="515.8" y="34" width="49.1" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="540.3499999999999" y="52.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">2</text>
<rect x="570.9" y="34" width="49.1" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="595.4499999999999" y="52.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">;</text>
<text x="20" y="116" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">TREE SO FAR</text>
<rect x="20" y="126" width="90" height="30" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="65.0" y="145.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">Block</text>
<rect x="146" y="126" width="190" height="40" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.3"/><text x="241.0" y="143.0" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="600">Let a</text><text x="241.0" y="158.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">value: Error</text>
<line x1="110" y1="141" x2="144" y2="146" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#er-a)"/>
<rect x="146" y="174" width="190" height="40" rx="6" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.3"/><text x="241.0" y="191.0" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="12" font-weight="600">Let b</text><text x="241.0" y="206.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">value: 2</text>
<line x1="110" y1="141" x2="144" y2="194" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#er-a)"/>
<text x="390" y="116" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">DIAGNOSTICS</text>
<rect x="390" y="126" width="230" height="40" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.3"/><text x="505.0" y="143.0" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="600">expected expression</text><text x="505.0" y="158.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">span: the ")" token</text>
<rect x="20" y="226" width="600" height="26" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1"/>
<text x="320.0" y="243" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5">result: a whole tree, two bindings, exactly one message</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 376" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="result: a whole tree, two bindings, exactly one message">
<defs><marker id="er-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="16" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">TOKENS</text>
<rect x="4" y="26" width="31" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="19.5" y="47.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">let</text>
<rect x="37.3" y="26" width="31" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="52.8" y="47.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">a</text>
<rect x="70.6" y="26" width="31" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="86.1" y="47.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">=</text>
<rect x="103.9" y="26" width="31" height="34" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="119.4" y="47.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">)</text>
<rect x="137.2" y="26" width="31" height="34" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="152.7" y="47.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">+</text>
<rect x="170.5" y="26" width="31" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="186" y="47.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">;</text>
<rect x="203.8" y="26" width="31" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="219.3" y="47.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">let</text>
<rect x="237.1" y="26" width="31" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="252.6" y="47.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">b</text>
<rect x="270.4" y="26" width="31" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="285.9" y="47.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">=</text>
<rect x="303.7" y="26" width="31" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="319.2" y="47.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">2</text>
<rect x="337" y="26" width="31" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="352.5" y="47.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">;</text>
<text x="4" y="112" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">TREE SO FAR</text>
<rect x="4" y="120" width="76" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="42" y="141.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">Block</text>
<rect x="112" y="120" width="256" height="48" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.3" />
<text x="240" y="140" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="600">Let a</text>
<text x="240" y="158" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">value: Error</text>
<line x1="80" y1="137" x2="109" y2="137" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#er-a)" />
<rect x="112" y="176" width="256" height="48" rx="6" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.3" />
<text x="240" y="196" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="14" font-weight="600">Let b</text>
<text x="240" y="214" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">value: 2</text>
<path stroke="var(--dim)" stroke-width="1.4" marker-end="url(#er-a)" d="M58 154 L58 192 Q58 200 66 200 L109 200" fill="none" />
<text x="4" y="250" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">DIAGNOSTICS</text>
<rect x="4" y="258" width="364" height="48" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.3" />
<text x="186" y="278" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="600">expected expression</text>
<text x="186" y="296" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">span: the ")" token</text>
<rect x="4" y="320" width="364" height="46" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1" />
<text x="186" y="338.7" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">result: a whole tree, two</text>
<text x="186" y="356.3" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">bindings, exactly one message</text>
</svg>
:::
:::

The synchronizing function is short. The one subtlety is nesting: a `;` inside a braced
block that you are skipping over does not end the statement you are trying to leave.

```rust filename="sync.rs" highlight="5,6,7"
fn synchronize(&mut self) {
    let mut depth = 0u32;
    while !self.at_end() {
        match self.peek().kind {
            TokenKind::Semi if depth == 0 => { self.bump(); return; }
            TokenKind::RBrace if depth == 0 => return,
            kind if depth == 0 && kind.starts_statement() => return,
            TokenKind::LBrace => depth += 1,
            TokenKind::RBrace => depth -= 1,
            _ => {}
        }
        self.bump();
    }
}
```

:::callout ⚠ "Choose sync points deliberately"
Good synchronization tokens are statement and block boundaries. Synchronizing on, say,
every `+` makes a single typo cascade into dozens of nonsense errors. Sync rarely, at
structural seams.
:::

:::signals
:::signal Semicolons
The strongest boundary in a C-like language. Consume it, because it belongs to the broken statement.
:::
:::signal Closing braces
Stop before it, do not eat it. It belongs to the enclosing block, which still needs it.
:::
:::signal Statement keywords
let, fn, if, while and return almost always begin something new. Stop in front of them.
:::
:::signal End of file
The boundary that always exists. Every skipping loop must check for it.
:::
:::

### The infinite loop you will write once

Look again at the `synchronize` function. If the current token already starts a statement,
it returns without consuming anything. If the statement rule then rejects that same token,
the outer loop calls it again, at the same position, forever.

The cure is a progress guarantee in every loop that parses a list.

```rust filename="block.rs" highlight="4,5,6"
while !self.at_end() && self.peek().kind != TokenKind::RBrace {
    let before = self.pos;
    statements.push(self.statement());
    if self.pos == before {
        self.bump(); // whatever it was, move past it
    }
}
```

:::callout danger "Synthetic tokens consume nothing"
`expect` returns a made-up token without moving the cursor. That is right for one missing
`;`, and a hang waiting to happen inside a loop that only stops when it sees that `;`.
Every iteration must eat at least one token or leave the loop.
:::

Here is the whole decision, from the moment a rule is surprised.

:::mermaid
flowchart TD
  A[Unexpected token] --> B{Next token is what we wanted?}
  B -->|yes| C[Delete the intruder]
  B -->|no| D{Can we pretend the token was there?}
  D -->|yes| E[Insert a synthetic token]
  D -->|no| F[Return an error node]
  F --> G[Synchronize to a boundary]
  C --> H[Keep parsing]
  E --> H
  G --> H
:::

## Diagnostics that don't lie

The message is half the product. "expected `;`" with the span of the *previous* token
beats "syntax error" with no location. Carry the expected set and the found token; render
a caret under the source.

:::diagram "A diagnostic has parts, and each part answers one question"
<svg viewBox="0 0 640 230" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Anatomy of a diagnostic: severity and message, location, source line, caret and help">
<defs><marker id="erf-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="20" y="14" width="420" height="200" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="36" y="44" text-anchor="start" fill="var(--warn)" font-family="var(--mono)" font-size="13" font-weight="700">error: expected expression</text>
<text x="36" y="70" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="12">--&gt; prices.lang:3:21</text>
<text x="36" y="108" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="12">3 |</text>
<text x="72" y="108" fill="var(--fg)" font-family="var(--mono)" font-size="12" textLength="151.20000000000002" lengthAdjust="spacingAndGlyphs">let total = price * ;</text>
<text x="219.6" y="128" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="700">^</text>
<text x="225.6" y="148" text-anchor="end" fill="var(--warn)" font-family="var(--mono)" font-size="12">found ";"</text>
<text x="36" y="190" text-anchor="start" fill="var(--grn)" font-family="var(--mono)" font-size="12">help: add a value after "*"</text>
<line x1="464" y1="40" x2="330" y2="40" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#erf-a)"/>
<text x="470" y="44" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">what went wrong</text>
<line x1="464" y1="66" x2="260" y2="66" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#erf-a)"/>
<text x="470" y="70" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">where: file, line, column</text>
<line x1="464" y1="124" x2="250" y2="124" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#erf-a)"/>
<text x="470" y="128" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">caret on the exact span</text>
<line x1="464" y1="186" x2="260" y2="186" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#erf-a)"/>
<text x="470" y="190" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">the likely fix</text>
</svg>
:::

Why the previous token? Suppose a line ends without its semicolon. The parser only notices
when it reads the first word of the *next* line. Pointing there blames innocent code. A
zero-width span just after the last good token puts the caret where the fix goes.

:::cards
:::card delivery "Good diagnostic" "owns: trust"
- expected vs found
- precise span + caret
- one error per root cause
Points at the fix.
:::
:::card gateway "Bad diagnostic" "owns: confusion"
- "parse error near line 12"
- a cascade of follow-ons
- blames recovery, not the typo
Teaches users to distrust the tool.
:::
:::

:::accordion 1 "Say what you were doing" "context beats token names" blue open
:::decision Name the construct
"Expected an expression after the equals sign of this let" is far more useful than "unexpected token".
:::
:::decision Show the opener
For an unclosed bracket, label both places: where it was opened and where you gave up looking.
:::
:::

:::accordion 2 "Speak the user's language" "no internals in the message" teal
:::decision Spell the token
Print the character the user typed, not the name of the enum variant such as Semi or RBrace.
:::
:::decision Only suggest what you believe
A wrong suggestion costs more than none. Offer help text for mistakes you have recognized on purpose.
:::
:::

You do not have to draw carets yourself. A few crates already turn spans and labels into
readable reports.

:::stack
codespan-reporting | labelled source snippets in the terminal
ariadne | colourful reports with multiple labels
miette | a diagnostic trait that plays well with error types
annotate-snippets | snippet rendering from the Rust project
:::

:::aside 🦀 "Ferris' hot tip"
Deduplicate cascading errors: once you emit a diagnostic, suppress further ones until you
have successfully consumed a token. One typo should yield one message, not ten.
:::

That tip is a single boolean in practice.

```rust filename="report.rs" highlight="2"
fn error(&mut self, diagnostic: Diagnostic) {
    if !self.panicking {
        self.diagnostics.push(diagnostic);
    }
    self.panicking = true;
}

fn bump(&mut self) -> Token {
    self.panicking = false;
    self.advance()
}
```

:::callout tip "Test the bad inputs too"
Keep a folder of broken programs and snapshot their diagnostics. Recovery is easy to
degrade by accident: a new sync token fixes one case and quietly ruins three others.
:::

:::details "Exercise: what should fn f( { } report?"
The parameter list is never closed. A friendly parser says it expected `)` before `{`,
pretends the parenthesis was there, and then parses the body normally. It should produce
one diagnostic. If yours also complains about the braces, the recovery skipped too far.
:::

:::quote "Jon Postel — RFC 761, 1980"
Be conservative in what you do, be liberal in what you accept from others.
:::

For a parser, read that with care: be liberal in what you keep *parsing*, and stay strict
about what you accept as a valid program.

## Takeaways

- Record diagnostics and synthesize nodes; never stop at the first error.
- Panic-mode + structural sync points keep the rest of the file parseable.
- Spend effort on the message — expected/found with a real span.

:::grid
:::gitem Diagnostics list
The side channel for every problem found.
:::
:::gitem Error node
A placeholder that keeps the tree whole.
:::
:::gitem Synchronize
Skip to a boundary and start again.
:::
:::gitem Progress guard
The line that stops the parser hanging.
:::
:::

Next: [ambiguity, lookahead, and the lexer hack](/writing/crafting-a-parser-ambiguity).
