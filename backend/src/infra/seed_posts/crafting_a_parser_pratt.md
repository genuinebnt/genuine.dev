Expressions are where naive recursive descent gets ugly. `1 + 2 * 3` must parse as
`1 + (2 * 3)`, and a forest of `add_expr` / `mul_expr` / `unary_expr` functions encodes
precedence by *accident of nesting*. **Pratt parsing** (a.k.a. precedence climbing)
replaces that whole forest with one loop and a table.

This is part four of [Crafting a parser in Rust](/writing/crafting-a-parser-lexer).

:::meta-pills
Series | Crafting a parser in Rust
Part | 4 of 8
Stage | expressions
Technique | Pratt parsing
:::

:::diagram "Where this part sits in the front end"
<svg viewBox="0 0 640 170" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The front end pipeline with this part highlighted">
<defs><marker id="cpp-pipe-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<g opacity=".45">
<rect x="10" y="12" width="108" height="46" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="64" y="32" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">source</text>
<text x="64" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">characters</text>
</g>
<rect x="138" y="12" width="108" height="46" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="192" y="32" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">lexer</text>
<text x="192" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">part 1</text>
<path d="M118 35 L137 35" fill="none" stroke="var(--line)" stroke-width="1.3" marker-end="url(#cpp-pipe-a)"/>
<rect x="266" y="12" width="108" height="46" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="320" y="32" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">parser</text>
<text x="320" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">parts 2 and 4</text>
<path d="M246 35 L265 35" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#cpp-pipe-a)"/>
<rect x="394" y="12" width="108" height="46" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="448" y="32" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">AST</text>
<text x="448" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">part 3</text>
<path d="M374 35 L393 35" fill="none" stroke="var(--line)" stroke-width="1.3" marker-end="url(#cpp-pipe-a)"/>
<g opacity=".45">
<rect x="522" y="12" width="108" height="46" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="576" y="32" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">later passes</text>
<text x="576" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">names, types</text>
</g>
<path d="M502 35 L521 35" fill="none" stroke="var(--line)" stroke-width="1.3" marker-end="url(#cpp-pipe-a)"/>
<rect x="10" y="76" width="74" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="47" y="93" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">lexer</text>
<text x="47" y="108" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">part 1</text>
<rect x="88" y="76" width="74" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="125" y="93" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">descent</text>
<text x="125" y="108" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">part 2</text>
<rect x="166" y="76" width="74" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="203" y="93" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">AST</text>
<text x="203" y="108" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">part 3</text>
<rect x="244" y="76" width="74" height="40" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="281" y="93" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Pratt</text>
<text x="281" y="108" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">part 4</text>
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
<text x="320" y="154" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">Pratt parsing is the parser's expression engine.</text>
</svg>
:::

:::section the problem
:::

With the grammar ladder from [part two](/writing/crafting-a-parser-recursive-descent),
every precedence level is its own function, and each one looks almost like the last:

```rust filename="ladder.rs"
fn add_expr(&mut self) -> Expr {
    let mut lhs = self.mul_expr();
    while matches!(self.peek().kind, TokenKind::Plus | TokenKind::Minus) {
        let op = self.bump();
        lhs = Expr::binary(lhs, op.kind, self.mul_expr());
    }
    lhs
}
// mul_expr is the same again with * and /, calling unary_expr
```

A language with a dozen levels needs a dozen of these, and parsing the single token `1`
still walks through every one of them.

:::tabs
:::tab "Grammar ladder"
:::concept micro "One function per level"
Easy to read with three levels, tedious with twelve. Precedence is hidden in who calls whom.
:::
:::
:::tab "Shunting yard"
:::concept dist "Explicit stacks"
Dijkstra's algorithm keeps an operator stack and an operand stack. No recursion, but prefix and postfix forms need extra state.
:::
:::
:::tab "Pratt"
:::concept rust "One loop, one table"
The call stack is the operator stack. Precedence and associativity are two numbers per operator.
:::
:::
:::

## Binding power

Give every operator a numeric **binding power**. Higher binds tighter. `*` binds tighter
than `+`; left-associativity falls out of making the right-hand power one notch higher
than the left.

Picture each operator pulling on the operands next to it, with a separate strength on
each side. An operand goes with whichever neighbour pulls harder.

:::diagram "Binding power as a tug of war over each operand"
<svg viewBox="0 0 640 190" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Each operand goes to the neighbour with the stronger binding power">
<defs><marker id="cpp-pow-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<g opacity=".45">
<rect x="36" y="24" width="64" height="34" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="68" y="45" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">1</text>
</g>
<rect x="120" y="24" width="64" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="152" y="45" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">+</text>
<text x="124" y="76" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">10</text>
<text x="180" y="76" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">11</text>
<g opacity=".45">
<rect x="204" y="24" width="64" height="34" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="236" y="45" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">2</text>
</g>
<rect x="288" y="24" width="64" height="34" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="320" y="45" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">*</text>
<text x="292" y="76" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">20</text>
<text x="348" y="76" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">21</text>
<g opacity=".45">
<rect x="372" y="24" width="64" height="34" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="404" y="45" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">3</text>
</g>
<rect x="456" y="24" width="64" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="488" y="45" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">+</text>
<text x="460" y="76" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">10</text>
<text x="516" y="76" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">11</text>
<g opacity=".45">
<rect x="540" y="24" width="64" height="34" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="572" y="45" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">4</text>
</g>
<path d="M220 92 L298 92" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#cpp-pow-a)"/>
<text x="246" y="112" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">2: 20 beats 11</text>
<path d="M388 92 L312 92" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#cpp-pow-a)"/>
<text x="400" y="130" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">3: 21 beats 10</text>
<rect x="10" y="156" width="620" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="174" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">So it reads (1 + (2 * 3)) + 4 without a single rule that says so.</text>
</svg>
:::

### Picking the numbers

Don't agonize over exact values — only their *order* matters. Space them out (10, 20, 30)
so you can slot a new operator between two existing ones later without renumbering.

:::matrix
| Operator | Left power | Right power | Groups |
|---|---|---|---|
| `=` | 2 | 1 | to the right |
| `==` | 5 | 6 | to the left |
| `+` `-` | 10 | 11 | to the left |
| `*` `/` | 20 | 21 | to the left |
| prefix `-` `!` | none | 30 | onto its operand |
| `^` | 41 | 40 | to the right |
| postfix `!` `()` `[]` | 50 | none | onto the left side |
:::

The `^` operator is new here and would need its own token kind from the lexer. In Rust the
table is one function. Returning `None` for anything that is not an infix
operator is what stops the loop at `)`, `;` and the end of input.

```rust filename="pratt.rs"
fn infix_binding_power(op: TokenKind) -> Option<(u8, u8)> {
    Some(match op {
        TokenKind::Eq => (2, 1),
        TokenKind::EqEq => (5, 6),
        TokenKind::Plus | TokenKind::Minus => (10, 11),
        TokenKind::Star | TokenKind::Slash => (20, 21),
        TokenKind::Caret => (41, 40),
        _ => return None,
    })
}
```

### Left versus right associativity

Associativity is encoded as the gap between an operator's left and right power. Equal-ish
with the right one higher means left-associative; the reverse means right-associative.

:::cards
:::card blue "Left: a - b - c" "right power higher"
- (10, 11)
- (a - b) - c
The recursive call refuses the second minus, so the outer loop takes it.
:::
:::card purple "Right: a = b = c" "left power higher"
- (2, 1)
- a = (b = c)
The recursive call accepts the second equals, so it nests inside.
:::
:::

:::details "What if both numbers are the same?"
The loop stops only when the left power is strictly below the minimum, so equal numbers
behave as right-associative. To make a == b == c an error instead, check for a second
comparison after building the first and report it there.
:::

:::section the loop
:::

```rust filename="pratt.rs" highlight="1,8"
fn expr_bp(&mut self, min_bp: u8) -> Expr {
    let mut lhs = self.prefix();             // literal, unary, or ( group )
    loop {
        let op = self.peek_infix_op();
        let (l_bp, r_bp) = infix_binding_power(op);
        if l_bp < min_bp { break; }          // operator binds too loosely: stop
        self.bump();
        let rhs = self.expr_bp(r_bp);        // recurse with the right power
        lhs = Expr::binary(lhs, op, rhs);
    }
    lhs
}
```

:::callout warn "The listing skips the exit"
It is condensed to show the idea. In real code the lookup returns an `Option`, as above,
and the loop breaks on `None` before comparing any numbers:
`let Some((l_bp, r_bp)) = infix_binding_power(op) else { break };`
:::

## Reading the loop

`expr_bp(0)` parses a full expression. Each iteration grabs an infix operator only if it
binds at least as tightly as `min_bp`; otherwise it returns and lets an outer call take
it. That single comparison is the entire precedence mechanism:

:::math
\text{keep consuming} \iff l_{bp} \ge \text{min\_bp}
:::

:::mermaid
graph TD
  A[parse a prefix term as lhs] --> B{next token is an operator?}
  B -- no --> R[return lhs]
  B -- yes --> C{left power at least min_bp?}
  C -- no --> R
  C -- yes --> D[consume it]
  D --> E[rhs = expr_bp with right power]
  E --> F[lhs = node of lhs, op, rhs]
  F --> B
:::

Follow `1 + 2 * 3` through it. Each recursive call carries a higher bar for the
operators it is willing to take.

:::diagram-sequence
:::step "expr_bp(0) starts. prefix reads the 1, which becomes the left-hand side."
<svg viewBox="0 0 640 318" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Pratt parsing step 1">
<defs><marker id="cpp-s1-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="77" y="10" width="76" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="115" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">1</text>
<rect x="159" y="10" width="76" height="28" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="197" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">+</text>
<g opacity=".45">
<rect x="241" y="10" width="76" height="28" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="279" y="28" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">2</text>
</g>
<g opacity=".45">
<rect x="323" y="10" width="76" height="28" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="361" y="28" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">*</text>
</g>
<g opacity=".45">
<rect x="405" y="10" width="76" height="28" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="443" y="28" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">3</text>
</g>
<g opacity=".45">
<rect x="487" y="10" width="76" height="28" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="525" y="28" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">eof</text>
</g>
<text x="12" y="58" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">call stack</text>
<text x="344" y="58" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">tree so far</text>
<rect x="12" y="72" width="240" height="48" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="132" y="93" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">expr_bp(0)</text>
<text x="132" y="108" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">lhs = 1</text>
<g opacity=".45">
<rect x="28" y="134" width="240" height="48" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="148" y="155" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">expr_bp(11)</text>
<text x="148" y="170" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">not running</text>
</g>
<g opacity=".45">
<rect x="44" y="196" width="240" height="48" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="164" y="217" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">expr_bp(21)</text>
<text x="164" y="232" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">not running</text>
</g>
<path d="M440 108 L390 145" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4"/>
<path d="M440 108 L530 145" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4"/>
<path d="M530 178 L470 219" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4"/>
<path d="M530 178 L590 219" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4"/>
<g opacity=".45">
<rect x="410" y="76" width="60" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="440" y="96" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">+</text>
</g>
<rect x="365" y="146" width="50" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="390" y="166" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">1</text>
<g opacity=".45">
<rect x="500" y="146" width="60" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="530" y="166" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">*</text>
</g>
<g opacity=".45">
<rect x="445" y="220" width="50" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="470" y="240" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">2</text>
</g>
<g opacity=".45">
<rect x="565" y="220" width="50" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="590" y="240" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">3</text>
</g>
<rect x="10" y="284" width="620" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="302" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">every call begins with one prefix term</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 326" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Pratt parsing step 1">
<defs><marker id="cpp-s1-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="4" width="57" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="32.5" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">1</text>
<rect x="65.2" y="4" width="57" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="93.7" y="24.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">+</text>
<g opacity=".45">
<rect x="126.4" y="4" width="57" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="154.9" y="24.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">2</text>
</g>
<g opacity=".45">
<rect x="187.6" y="4" width="57" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="216.1" y="24.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">*</text>
</g>
<g opacity=".45">
<rect x="248.8" y="4" width="57" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="277.3" y="24.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">3</text>
</g>
<g opacity=".45">
<rect x="310" y="4" width="57" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="338.5" y="24.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">eof</text>
</g>
<text x="4" y="58" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">call stack</text>
<text x="208" y="58" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">tree so far</text>
<rect x="4" y="70" width="178" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="93" y="92" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">expr_bp(0)</text>
<text x="93" y="111" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">lhs = 1</text>
<g opacity=".45">
<rect x="10" y="132" width="178" height="52" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="99" y="154" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">expr_bp(11)</text>
<text x="99" y="173" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">not running</text>
</g>
<g opacity=".45">
<rect x="16" y="194" width="178" height="52" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="105" y="216" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">expr_bp(21)</text>
<text x="105" y="235" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">not running</text>
</g>
<path d="M248 113 L226 141" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4" />
<path d="M264 113 L290 141" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4" />
<path d="M294 175 L272 203" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4" />
<path d="M306 175 L328 203" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4" />
<g opacity=".45">
<rect x="232" y="79" width="44" height="34" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="254" y="100.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">+</text>
</g>
<rect x="200" y="141" width="44" height="34" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="222" y="162.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">1</text>
<g opacity=".45">
<rect x="278" y="141" width="44" height="34" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="300" y="162.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">*</text>
</g>
<g opacity=".45">
<rect x="244" y="203" width="44" height="34" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="266" y="224.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">2</text>
</g>
<g opacity=".45">
<rect x="312" y="203" width="44" height="34" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="334" y="224.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">3</text>
</g>
<rect x="4" y="272" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="298.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">every call begins with one prefix term</text>
</svg>
:::
:::step "Plus has left power 10, which is not below 0. Consume it and recurse with its right power, 11. That call reads the 2."
<svg viewBox="0 0 640 318" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Pratt parsing step 2">
<defs><marker id="cpp-s2-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="77" y="10" width="76" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="115" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">1</text>
<rect x="159" y="10" width="76" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="197" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">+</text>
<rect x="241" y="10" width="76" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="279" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">2</text>
<rect x="323" y="10" width="76" height="28" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="361" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">*</text>
<g opacity=".45">
<rect x="405" y="10" width="76" height="28" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="443" y="28" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">3</text>
</g>
<g opacity=".45">
<rect x="487" y="10" width="76" height="28" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="525" y="28" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">eof</text>
</g>
<text x="12" y="58" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">call stack</text>
<text x="344" y="58" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">tree so far</text>
<rect x="12" y="72" width="240" height="48" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="132" y="93" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">expr_bp(0)</text>
<text x="132" y="108" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">lhs = 1, waiting on +</text>
<rect x="28" y="134" width="240" height="48" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="148" y="155" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">expr_bp(11)</text>
<text x="148" y="170" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">lhs = 2</text>
<g opacity=".45">
<rect x="44" y="196" width="240" height="48" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="164" y="217" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">expr_bp(21)</text>
<text x="164" y="232" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">not running</text>
</g>
<path d="M440 108 L390 145" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4"/>
<path d="M440 108 L530 145" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4"/>
<path d="M530 178 L470 219" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4"/>
<path d="M530 178 L590 219" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4"/>
<g opacity=".45">
<rect x="410" y="76" width="60" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="440" y="96" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">+</text>
</g>
<rect x="365" y="146" width="50" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="390" y="166" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">1</text>
<g opacity=".45">
<rect x="500" y="146" width="60" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="530" y="166" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">*</text>
</g>
<rect x="445" y="220" width="50" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="470" y="240" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">2</text>
<g opacity=".45">
<rect x="565" y="220" width="50" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="590" y="240" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">3</text>
</g>
<rect x="10" y="284" width="620" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="302" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">10 &lt; 0 is false, so keep going</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 326" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Pratt parsing step 2">
<defs><marker id="cpp-s2-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="4" width="57" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="32.5" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">1</text>
<rect x="65.2" y="4" width="57" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="93.7" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">+</text>
<rect x="126.4" y="4" width="57" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="154.9" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">2</text>
<rect x="187.6" y="4" width="57" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="216.1" y="24.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">*</text>
<g opacity=".45">
<rect x="248.8" y="4" width="57" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="277.3" y="24.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">3</text>
</g>
<g opacity=".45">
<rect x="310" y="4" width="57" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="338.5" y="24.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">eof</text>
</g>
<text x="4" y="58" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">call stack</text>
<text x="208" y="58" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">tree so far</text>
<rect x="4" y="70" width="178" height="52" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="93" y="92" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">expr_bp(0)</text>
<text x="93" y="111" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">lhs = 1, waiting on +</text>
<rect x="10" y="132" width="178" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="99" y="154" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">expr_bp(11)</text>
<text x="99" y="173" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">lhs = 2</text>
<g opacity=".45">
<rect x="16" y="194" width="178" height="52" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="105" y="216" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">expr_bp(21)</text>
<text x="105" y="235" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">not running</text>
</g>
<path d="M248 113 L226 141" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4" />
<path d="M264 113 L290 141" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4" />
<path d="M294 175 L272 203" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4" />
<path d="M306 175 L328 203" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4" />
<g opacity=".45">
<rect x="232" y="79" width="44" height="34" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="254" y="100.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">+</text>
</g>
<rect x="200" y="141" width="44" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="222" y="162.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">1</text>
<g opacity=".45">
<rect x="278" y="141" width="44" height="34" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="300" y="162.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">*</text>
</g>
<rect x="244" y="203" width="44" height="34" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="266" y="224.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">2</text>
<g opacity=".45">
<rect x="312" y="203" width="44" height="34" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="334" y="224.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">3</text>
</g>
<rect x="4" y="272" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="298.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">10 &lt; 0 is false, so keep going</text>
</svg>
:::
:::step "Times has left power 20, not below 11. Consume it and recurse with 21. That call reads the 3."
<svg viewBox="0 0 640 318" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Pratt parsing step 3">
<defs><marker id="cpp-s3-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="77" y="10" width="76" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="115" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">1</text>
<rect x="159" y="10" width="76" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="197" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">+</text>
<rect x="241" y="10" width="76" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="279" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">2</text>
<rect x="323" y="10" width="76" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="361" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">*</text>
<rect x="405" y="10" width="76" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="443" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">3</text>
<rect x="487" y="10" width="76" height="28" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="525" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">eof</text>
<text x="12" y="58" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">call stack</text>
<text x="344" y="58" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">tree so far</text>
<rect x="12" y="72" width="240" height="48" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="132" y="93" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">expr_bp(0)</text>
<text x="132" y="108" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">lhs = 1, waiting on +</text>
<rect x="28" y="134" width="240" height="48" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="148" y="155" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">expr_bp(11)</text>
<text x="148" y="170" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">lhs = 2, waiting on *</text>
<rect x="44" y="196" width="240" height="48" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="164" y="217" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">expr_bp(21)</text>
<text x="164" y="232" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">lhs = 3</text>
<path d="M440 108 L390 145" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4"/>
<path d="M440 108 L530 145" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4"/>
<path d="M530 178 L470 219" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4"/>
<path d="M530 178 L590 219" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4"/>
<g opacity=".45">
<rect x="410" y="76" width="60" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="440" y="96" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">+</text>
</g>
<rect x="365" y="146" width="50" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="390" y="166" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">1</text>
<g opacity=".45">
<rect x="500" y="146" width="60" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="530" y="166" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">*</text>
</g>
<rect x="445" y="220" width="50" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="470" y="240" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">2</text>
<rect x="565" y="220" width="50" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="590" y="240" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">3</text>
<rect x="10" y="284" width="620" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="302" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">20 &lt; 11 is false: * steals the 2 from +</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 326" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Pratt parsing step 3">
<defs><marker id="cpp-s3-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="4" width="57" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="32.5" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">1</text>
<rect x="65.2" y="4" width="57" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="93.7" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">+</text>
<rect x="126.4" y="4" width="57" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="154.9" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">2</text>
<rect x="187.6" y="4" width="57" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="216.1" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">*</text>
<rect x="248.8" y="4" width="57" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="277.3" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">3</text>
<rect x="310" y="4" width="57" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="338.5" y="24.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">eof</text>
<text x="4" y="58" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">call stack</text>
<text x="208" y="58" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">tree so far</text>
<rect x="4" y="70" width="178" height="52" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="93" y="92" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">expr_bp(0)</text>
<text x="93" y="111" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">lhs = 1, waiting on +</text>
<rect x="10" y="132" width="178" height="52" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="99" y="154" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">expr_bp(11)</text>
<text x="99" y="173" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">lhs = 2, waiting on *</text>
<rect x="16" y="194" width="178" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="105" y="216" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">expr_bp(21)</text>
<text x="105" y="235" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">lhs = 3</text>
<path d="M248 113 L226 141" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4" />
<path d="M264 113 L290 141" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4" />
<path d="M294 175 L272 203" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4" />
<path d="M306 175 L328 203" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4" />
<g opacity=".45">
<rect x="232" y="79" width="44" height="34" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="254" y="100.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">+</text>
</g>
<rect x="200" y="141" width="44" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="222" y="162.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">1</text>
<g opacity=".45">
<rect x="278" y="141" width="44" height="34" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="300" y="162.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">*</text>
</g>
<rect x="244" y="203" width="44" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="266" y="224.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">2</text>
<rect x="312" y="203" width="44" height="34" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="334" y="224.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">3</text>
<rect x="4" y="272" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="298.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">20 &lt; 11 is false: * steals the 2 from +</text>
</svg>
:::
:::step "Nothing is left to consume, so the innermost call returns 3."
<svg viewBox="0 0 640 318" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Pratt parsing step 4">
<defs><marker id="cpp-s4-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="77" y="10" width="76" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="115" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">1</text>
<rect x="159" y="10" width="76" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="197" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">+</text>
<rect x="241" y="10" width="76" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="279" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">2</text>
<rect x="323" y="10" width="76" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="361" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">*</text>
<rect x="405" y="10" width="76" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="443" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">3</text>
<rect x="487" y="10" width="76" height="28" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="525" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">eof</text>
<text x="12" y="58" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">call stack</text>
<text x="344" y="58" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">tree so far</text>
<rect x="12" y="72" width="240" height="48" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="132" y="93" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">expr_bp(0)</text>
<text x="132" y="108" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">lhs = 1, waiting on +</text>
<rect x="28" y="134" width="240" height="48" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="148" y="155" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">expr_bp(11)</text>
<text x="148" y="170" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">got rhs = 3</text>
<g opacity=".45">
<rect x="44" y="196" width="240" height="48" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="164" y="217" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">expr_bp(21)</text>
<text x="164" y="232" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">not running</text>
</g>
<path d="M440 108 L390 145" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4"/>
<path d="M440 108 L530 145" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4"/>
<path d="M530 178 L470 219" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4"/>
<path d="M530 178 L590 219" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4"/>
<g opacity=".45">
<rect x="410" y="76" width="60" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="440" y="96" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">+</text>
</g>
<rect x="365" y="146" width="50" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="390" y="166" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">1</text>
<g opacity=".45">
<rect x="500" y="146" width="60" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="530" y="166" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">*</text>
</g>
<rect x="445" y="220" width="50" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="470" y="240" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">2</text>
<rect x="565" y="220" width="50" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="590" y="240" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">3</text>
<rect x="10" y="284" width="620" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="302" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">end of input stops the loop and returns lhs</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 326" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Pratt parsing step 4">
<defs><marker id="cpp-s4-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="4" width="57" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="32.5" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">1</text>
<rect x="65.2" y="4" width="57" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="93.7" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">+</text>
<rect x="126.4" y="4" width="57" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="154.9" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">2</text>
<rect x="187.6" y="4" width="57" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="216.1" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">*</text>
<rect x="248.8" y="4" width="57" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="277.3" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">3</text>
<rect x="310" y="4" width="57" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="338.5" y="24.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">eof</text>
<text x="4" y="58" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">call stack</text>
<text x="208" y="58" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">tree so far</text>
<rect x="4" y="70" width="178" height="52" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="93" y="92" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">expr_bp(0)</text>
<text x="93" y="111" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">lhs = 1, waiting on +</text>
<rect x="10" y="132" width="178" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="99" y="154" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">expr_bp(11)</text>
<text x="99" y="173" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">got rhs = 3</text>
<g opacity=".45">
<rect x="16" y="194" width="178" height="52" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="105" y="216" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">expr_bp(21)</text>
<text x="105" y="235" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">not running</text>
</g>
<path d="M248 113 L226 141" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4" />
<path d="M264 113 L290 141" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4" />
<path d="M294 175 L272 203" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4" />
<path d="M306 175 L328 203" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4" />
<g opacity=".45">
<rect x="232" y="79" width="44" height="34" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="254" y="100.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">+</text>
</g>
<rect x="200" y="141" width="44" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="222" y="162.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">1</text>
<g opacity=".45">
<rect x="278" y="141" width="44" height="34" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="300" y="162.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">*</text>
</g>
<rect x="244" y="203" width="44" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="266" y="224.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">2</text>
<rect x="312" y="203" width="44" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="334" y="224.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">3</text>
<rect x="4" y="272" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="298.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">end of input stops the loop and returns lhs</text>
</svg>
:::
:::step "The middle call builds 2 * 3, loops, finds no operator, and returns that node."
<svg viewBox="0 0 640 318" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Pratt parsing step 5">
<defs><marker id="cpp-s5-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="77" y="10" width="76" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="115" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">1</text>
<rect x="159" y="10" width="76" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="197" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">+</text>
<rect x="241" y="10" width="76" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="279" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">2</text>
<rect x="323" y="10" width="76" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="361" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">*</text>
<rect x="405" y="10" width="76" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="443" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">3</text>
<rect x="487" y="10" width="76" height="28" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="525" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">eof</text>
<text x="12" y="58" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">call stack</text>
<text x="344" y="58" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">tree so far</text>
<rect x="12" y="72" width="240" height="48" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="132" y="93" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">expr_bp(0)</text>
<text x="132" y="108" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">lhs = 1, waiting on +</text>
<rect x="28" y="134" width="240" height="48" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="148" y="155" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">expr_bp(11)</text>
<text x="148" y="170" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">lhs = 2 * 3</text>
<g opacity=".45">
<rect x="44" y="196" width="240" height="48" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="164" y="217" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">expr_bp(21)</text>
<text x="164" y="232" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">not running</text>
</g>
<path d="M440 108 L390 145" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4"/>
<path d="M440 108 L530 145" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4"/>
<path d="M530 178 L470 219" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<path d="M530 178 L590 219" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<g opacity=".45">
<rect x="410" y="76" width="60" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="440" y="96" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">+</text>
</g>
<rect x="365" y="146" width="50" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="390" y="166" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">1</text>
<rect x="500" y="146" width="60" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="530" y="166" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">*</text>
<rect x="445" y="220" width="50" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="470" y="240" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">2</text>
<rect x="565" y="220" width="50" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="590" y="240" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">3</text>
<rect x="10" y="284" width="620" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="302" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">the multiplication exists before the addition</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 326" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Pratt parsing step 5">
<defs><marker id="cpp-s5-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="4" width="57" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="32.5" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">1</text>
<rect x="65.2" y="4" width="57" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="93.7" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">+</text>
<rect x="126.4" y="4" width="57" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="154.9" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">2</text>
<rect x="187.6" y="4" width="57" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="216.1" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">*</text>
<rect x="248.8" y="4" width="57" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="277.3" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">3</text>
<rect x="310" y="4" width="57" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="338.5" y="24.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">eof</text>
<text x="4" y="58" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">call stack</text>
<text x="208" y="58" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">tree so far</text>
<rect x="4" y="70" width="178" height="52" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="93" y="92" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">expr_bp(0)</text>
<text x="93" y="111" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">lhs = 1, waiting on +</text>
<rect x="10" y="132" width="178" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="99" y="154" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">expr_bp(11)</text>
<text x="99" y="173" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">lhs = 2 * 3</text>
<g opacity=".45">
<rect x="16" y="194" width="178" height="52" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="105" y="216" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">expr_bp(21)</text>
<text x="105" y="235" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">not running</text>
</g>
<path d="M248 113 L226 141" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4" />
<path d="M264 113 L290 141" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4" />
<path d="M294 175 L272 203" fill="none" stroke="var(--line)" stroke-width="1.3" />
<path d="M306 175 L328 203" fill="none" stroke="var(--line)" stroke-width="1.3" />
<g opacity=".45">
<rect x="232" y="79" width="44" height="34" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="254" y="100.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">+</text>
</g>
<rect x="200" y="141" width="44" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="222" y="162.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">1</text>
<rect x="278" y="141" width="44" height="34" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="300" y="162.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">*</text>
<rect x="244" y="203" width="44" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="266" y="224.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">2</text>
<rect x="312" y="203" width="44" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="334" y="224.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">3</text>
<rect x="4" y="272" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="289.7" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">the multiplication exists</text>
<text x="186" y="307.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">before the addition</text>
</svg>
:::
:::step "The outer call builds 1 + (2 * 3). Precedence fell out of two comparisons."
<svg viewBox="0 0 640 318" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Pratt parsing step 6">
<defs><marker id="cpp-s6-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="77" y="10" width="76" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="115" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">1</text>
<rect x="159" y="10" width="76" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="197" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">+</text>
<rect x="241" y="10" width="76" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="279" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">2</text>
<rect x="323" y="10" width="76" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="361" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">*</text>
<rect x="405" y="10" width="76" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="443" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">3</text>
<rect x="487" y="10" width="76" height="28" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="525" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">eof</text>
<text x="12" y="58" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">call stack</text>
<text x="344" y="58" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">tree so far</text>
<rect x="12" y="72" width="240" height="48" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="132" y="93" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">expr_bp(0)</text>
<text x="132" y="108" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">lhs = 1 + (2 * 3)</text>
<g opacity=".45">
<rect x="28" y="134" width="240" height="48" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="148" y="155" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">expr_bp(11)</text>
<text x="148" y="170" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">not running</text>
</g>
<g opacity=".45">
<rect x="44" y="196" width="240" height="48" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="164" y="217" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">expr_bp(21)</text>
<text x="164" y="232" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">not running</text>
</g>
<path d="M440 108 L390 145" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<path d="M440 108 L530 145" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<path d="M530 178 L470 219" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<path d="M530 178 L590 219" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<rect x="410" y="76" width="60" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="440" y="96" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">+</text>
<rect x="365" y="146" width="50" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="390" y="166" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">1</text>
<rect x="500" y="146" width="60" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="530" y="166" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">*</text>
<rect x="445" y="220" width="50" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="470" y="240" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">2</text>
<rect x="565" y="220" width="50" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="590" y="240" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">3</text>
<rect x="10" y="284" width="620" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="302" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">done: one loop, three frames, correct tree</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 326" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Pratt parsing step 6">
<defs><marker id="cpp-s6-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="4" width="57" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="32.5" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">1</text>
<rect x="65.2" y="4" width="57" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="93.7" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">+</text>
<rect x="126.4" y="4" width="57" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="154.9" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">2</text>
<rect x="187.6" y="4" width="57" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="216.1" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">*</text>
<rect x="248.8" y="4" width="57" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="277.3" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">3</text>
<rect x="310" y="4" width="57" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="338.5" y="24.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">eof</text>
<text x="4" y="58" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">call stack</text>
<text x="208" y="58" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">tree so far</text>
<rect x="4" y="70" width="178" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="93" y="92" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">expr_bp(0)</text>
<text x="93" y="111" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">lhs = 1 + (2 * 3)</text>
<g opacity=".45">
<rect x="10" y="132" width="178" height="52" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="99" y="154" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">expr_bp(11)</text>
<text x="99" y="173" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">not running</text>
</g>
<g opacity=".45">
<rect x="16" y="194" width="178" height="52" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="105" y="216" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">expr_bp(21)</text>
<text x="105" y="235" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">not running</text>
</g>
<path d="M248 113 L226 141" fill="none" stroke="var(--line)" stroke-width="1.3" />
<path d="M264 113 L290 141" fill="none" stroke="var(--line)" stroke-width="1.3" />
<path d="M294 175 L272 203" fill="none" stroke="var(--line)" stroke-width="1.3" />
<path d="M306 175 L328 203" fill="none" stroke="var(--line)" stroke-width="1.3" />
<rect x="232" y="79" width="44" height="34" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="254" y="100.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">+</text>
<rect x="200" y="141" width="44" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="222" y="162.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">1</text>
<rect x="278" y="141" width="44" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="300" y="162.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">*</text>
<rect x="244" y="203" width="44" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="266" y="224.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">2</text>
<rect x="312" y="203" width="44" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="334" y="224.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">3</text>
<rect x="4" y="272" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="298.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">done: one loop, three frames, correct tree</text>
</svg>
:::
:::

:::callout info "Associativity in one line"
Left-assoc `+`: binding power `(1, 2)` — the right side demands a *higher* power, so a
second `+` at the same level stops and nests left. Right-assoc `=`: `(2, 1)`, and
assignment chains to the right. No grammar rewrite, just two numbers.
:::

Those small pairs show each operator on its own. In a table holding both, they need
different levels, which is why the table above puts `=` far below `+`.

:::section beyond infix
:::

## Prefix and postfix fit the same frame

Unary minus is a prefix op with its own binding power. Postfix `!`, call `()`, and index
`[]` slot into the same loop. Pratt handles prefix, infix, and postfix uniformly — the
reason it scales to real languages.

```rust filename="pratt.rs" highlight="5,8"
fn prefix(&mut self) -> Expr {
    let token = self.bump();
    match token.kind {
        TokenKind::Number => self.literal(token),
        TokenKind::Minus => Expr::unary(UnOp::Neg, self.expr_bp(30)),
        TokenKind::LParen => {
            let inner = self.expr_bp(0); // parentheses reset the bar
            self.expect(TokenKind::RParen);
            Expr::group(inner)
        }
        other => self.error_expr(other),
    }
}
```

A postfix operator has nothing to its right, so it needs no recursive call. It wraps
`lhs` and goes round again:

```rust filename="pratt.rs"
// inside the loop, before the infix lookup
if let Some(l_bp) = postfix_binding_power(op) {
    if l_bp < min_bp { break; }
    lhs = self.postfix(lhs); // consumes !, (args) or [index]
    continue;
}
```

:::accordion 1 "Negation against power" "why prefix minus is 30 and ^ is 41" blue open
:::decision -2 ^ 2
The minus calls expr_bp(30). The ^ has left power 41, so it is taken inside the call: -(2 ^ 2).
:::
:::decision -a * b
The star has left power 20, which is below 30, so the call returns after a: (-a) * b.
:::
:::decision -a!
Postfix 50 is above 30, so the factorial applies first: -(a!).
:::
:::

:::grid
:::gitem Ternary
After the question mark, parse with power 0, expect a colon, then parse the last branch.
:::
:::gitem Field access
A very high infix power, with a name required on the right.
:::
:::gitem Casts
An infix form whose right side is a type, so parse a type there, not an expression.
:::
:::gitem Calls
A postfix form that parses a comma-separated list, each item starting again at 0.
:::
:::

:::cards
:::card worker "prefix()" "owns: atoms + unary"
- literals, identifiers
- `-x`, `!x`, `( expr )`
Returns the left operand the loop starts from.
:::
:::card ring "infix loop" "owns: precedence"
- table lookup per operator
- the `min_bp` gate
Where associativity and precedence actually live.
:::
:::

:::aside 🦀 "Ferris' hot tip"
Keep the binding-power table next to the operator enum, not scattered through the parser.
When you add a new operator later, you touch exactly one function.
:::

:::callout tip "Test with parentheses in the output"
Print every binary node wrapped in parentheses and compare strings. One line of expected
output then pins down both precedence and associativity.
:::

:::signals
:::signal Depth still matters
The recursion is now in expr_bp, so the nesting limit from part two belongs there.
:::
:::signal Errors stay local
A missing operand produces an error node from prefix, and the loop carries on around it.
:::
:::signal Cost
Each token is consumed once, so the work grows linearly with the length of the expression.
:::
:::

:::timeline
1979 | Precedence climbing | Richards and Whitby-Strevens describe the technique in their book on BCPL. | layers
1973 | Top down operator precedence | Vaughan Pratt presents the paper that gives the method its name. | star
1961 | Shunting yard | Edsger Dijkstra describes turning infix into postfix with a stack, while working on ALGOL 60. | book
:::

:::quote
Precedence is not a property of the grammar's shape. It is a number you can look up.
:::

## Takeaways

- One loop + a binding-power table replaces N precedence levels.
- Associativity is the asymmetry between left and right binding power.
- Prefix, infix, and postfix all ride the same loop.

:::icon-cards accent
layers | One table | Every operator's precedence and associativity in a single function.
chip | One loop | Recursion with a minimum binding power does the rest.
flag | One test style | Fully parenthesised output makes mistakes visible at a glance.
:::

:::stack
infix_binding_power | the table
prefix | atoms, unary operators, groups
expr_bp | the loop and its gate
postfix | calls, indexing, factorial
:::

Next: [error recovery and diagnostics](/writing/crafting-a-parser-error-recovery).
