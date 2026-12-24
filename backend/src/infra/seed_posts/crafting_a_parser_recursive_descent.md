With a [token stream](/writing/crafting-a-parser-lexer) in hand, we can talk about
*grammar*. A parser's job is to decide whether a sequence of tokens fits the
language's rules — and to build a tree while it does.

:::meta-pills
Series | Crafting a parser in Rust
Part | 2 of 8
Stage | parsing
Technique | recursive descent, LL(1)
:::

:::diagram "Where this part sits in the front end"
<svg viewBox="0 0 640 170" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The front end pipeline with this part highlighted">
<defs><marker id="cprd-pipe-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<g opacity=".45">
<rect x="10" y="12" width="108" height="46" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="64" y="32" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">source</text>
<text x="64" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">characters</text>
</g>
<rect x="138" y="12" width="108" height="46" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="192" y="32" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">lexer</text>
<text x="192" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">part 1</text>
<path d="M118 35 L137 35" fill="none" stroke="var(--line)" stroke-width="1.3" marker-end="url(#cprd-pipe-a)"/>
<rect x="266" y="12" width="108" height="46" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="320" y="32" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">parser</text>
<text x="320" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">parts 2 and 4</text>
<path d="M246 35 L265 35" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#cprd-pipe-a)"/>
<rect x="394" y="12" width="108" height="46" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="448" y="32" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">AST</text>
<text x="448" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">part 3</text>
<path d="M374 35 L393 35" fill="none" stroke="var(--line)" stroke-width="1.3" marker-end="url(#cprd-pipe-a)"/>
<g opacity=".45">
<rect x="522" y="12" width="108" height="46" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="576" y="32" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">later passes</text>
<text x="576" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">names, types</text>
</g>
<path d="M502 35 L521 35" fill="none" stroke="var(--line)" stroke-width="1.3" marker-end="url(#cprd-pipe-a)"/>
<rect x="10" y="76" width="74" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="47" y="93" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">lexer</text>
<text x="47" y="108" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">part 1</text>
<rect x="88" y="76" width="74" height="40" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="125" y="93" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">descent</text>
<text x="125" y="108" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">part 2</text>
<g opacity=".45">
<rect x="166" y="76" width="74" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="203" y="93" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">AST</text>
<text x="203" y="108" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">part 3</text>
</g>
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
<text x="320" y="154" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">The parser reads tokens, never characters, and hands on a tree.</text>
</svg>
:::

The concrete problem: given the tokens of `let x = 1 + 2;`, which functions should run,
in what order, and what should they return? Recursive descent answers all three by
reading them straight off the grammar.

:::section the rules
:::

## Grammars in one screen

A context-free grammar maps a nonterminal to sequences of terminals (tokens) and
other nonterminals. Written in EBNF, a slice of our toy language looks like this:

```text filename="grammar.ebnf"
program    = statement* EOF ;
statement  = letDecl | exprStmt ;
letDecl    = "let" IDENT "=" expression ";" ;
exprStmt   = expression ";" ;
```

The expression half takes three more rules. Each level of the grammar is one level of
precedence, so multiplication sits below addition:

```text filename="grammar.ebnf"
expression = term (("+" | "-") term)* ;
term       = factor (("*" | "/") factor)* ;
factor     = NUMBER | IDENT | "-" factor | "(" expression ")" ;
```

:::matrix
| EBNF | Meaning | In the parser |
|---|---|---|
| `a b` | a then b | two calls in a row |
| `a \| b` | a or b | a `match` on the next token |
| `a*` | zero or more | a `while` loop |
| `a?` | optional | an `if` |
| `"let"` | a terminal | `expect` |
| `term` | a nonterminal | a function call |
:::

That table is the whole technique. If you can write the grammar, the parser is a
mechanical translation of it.

:::callout info "Terminals and nonterminals"
A terminal is a token the lexer already made. A nonterminal is a name for a shape built
from other things. Only nonterminals become functions.
:::

## Why recursive descent

Each grammar rule becomes one function. `statement()` calls `let_decl()` or
`expr_stmt()`; those call `expression()`; the call stack *is* the parse tree. It is
the most readable parsing technique ever invented, and it is what GCC, Clang, and
rustc all use by hand.

```rust filename="parser.rs" highlight="2,3"
fn statement(&mut self) -> Stmt {
    match self.peek().kind {
        TokenKind::Let => self.let_decl(),
        _ => self.expr_stmt(),
    }
}
```

The call graph mirrors the grammar — each rule is a node, each call an edge:

:::mermaid
graph TD
  program --> statement
  statement --> letDecl
  statement --> exprStmt
  letDecl --> expression
  exprStmt --> expression
  expression --> term
  term --> factor
  factor -->|parentheses| expression
:::

Notice the edge that closes the loop. Parentheses send `factor` back to `expression`,
which is the "recursive" in the name: nesting in the source becomes nesting on the stack.

:::cards
:::card blue "Reads like the grammar" "owns: clarity"
- one rule, one function
A new syntax form is a new function and a new match arm.
:::
:::card purple "Errors in context" "owns: diagnostics"
- knows what it was doing
Inside let_decl, the parser can say it expected a name after let.
:::
:::card green "Ordinary debugging" "owns: tooling"
- breakpoints work
A backtrace shows exactly which rules are active.
:::
:::

## Running it on one statement

Here is `let x = 1 + 2;` from the first token to the finished node. Watch the stack
grow on the way down and the tree fill in on the way back up.

:::diagram-sequence
:::step "program loops over statements. statement peeks at the first token, sees let, and picks let_decl without consuming anything."
<svg viewBox="0 0 640 318" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Recursive descent step 1">
<defs><marker id="cprd-s1-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="10" width="72.25" height="28" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="46.125" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">let</text>
<g opacity=".45">
<rect x="88.25" y="10" width="72.25" height="28" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="124.375" y="28" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">x</text>
</g>
<g opacity=".45">
<rect x="166.5" y="10" width="72.25" height="28" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="202.625" y="28" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">=</text>
</g>
<g opacity=".45">
<rect x="244.75" y="10" width="72.25" height="28" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="280.875" y="28" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">1</text>
</g>
<g opacity=".45">
<rect x="323" y="10" width="72.25" height="28" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="359.125" y="28" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">+</text>
</g>
<g opacity=".45">
<rect x="401.25" y="10" width="72.25" height="28" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="437.375" y="28" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">2</text>
</g>
<g opacity=".45">
<rect x="479.5" y="10" width="72.25" height="28" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="515.625" y="28" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">;</text>
</g>
<g opacity=".45">
<rect x="557.75" y="10" width="72.25" height="28" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="593.875" y="28" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">eof</text>
</g>
<text x="12" y="58" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">call stack</text>
<text x="254" y="58" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">tree so far</text>
<rect x="12" y="68" width="160" height="30" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="92" y="87" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">program()</text>
<rect x="20" y="102" width="160" height="30" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="100" y="121" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">statement()</text>
<g opacity=".45">
<rect x="28" y="136" width="160" height="30" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="108" y="155" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">let_decl()</text>
</g>
<g opacity=".45">
<rect x="36" y="170" width="160" height="30" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="116" y="189" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">expression()</text>
</g>
<g opacity=".45">
<rect x="44" y="204" width="160" height="30" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="124" y="223" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">term()</text>
</g>
<g opacity=".45">
<rect x="52" y="238" width="160" height="30" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="132" y="257" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">factor()</text>
</g>
<path d="M435 106 L435 143" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4"/>
<path d="M435 176 L355 215" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4"/>
<path d="M435 176 L515 215" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4"/>
<g opacity=".45">
<rect x="375" y="74" width="120" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="435" y="94" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Let x</text>
</g>
<g opacity=".45">
<rect x="375" y="144" width="120" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="435" y="164" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Binary +</text>
</g>
<g opacity=".45">
<rect x="307" y="216" width="96" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="355" y="236" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Literal 1</text>
</g>
<g opacity=".45">
<rect x="467" y="216" width="96" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="515" y="236" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Literal 2</text>
</g>
<rect x="10" y="284" width="620" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="302" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">one token of lookahead chooses the function</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 344" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Recursive descent step 1">
<defs><marker id="cprd-s1-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="4" width="43" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="25.5" y="24.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">let</text>
<g opacity=".45">
<rect x="49.8" y="4" width="43" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="71.2" y="24.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">x</text>
</g>
<g opacity=".45">
<rect x="95.5" y="4" width="43" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="117" y="24.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">=</text>
</g>
<g opacity=".45">
<rect x="141.2" y="4" width="43" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="162.8" y="24.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">1</text>
</g>
<g opacity=".45">
<rect x="187" y="4" width="43" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="208.5" y="24.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">+</text>
</g>
<g opacity=".45">
<rect x="232.8" y="4" width="43" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="254.2" y="24.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">2</text>
</g>
<g opacity=".45">
<rect x="278.5" y="4" width="43" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="300" y="24.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">;</text>
</g>
<g opacity=".45">
<rect x="324.2" y="4" width="43" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="345.8" y="24.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">eof</text>
</g>
<text x="4" y="58" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">call stack</text>
<text x="172" y="58" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">tree so far</text>
<rect x="4" y="70" width="124" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="66" y="90.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">program()</text>
<rect x="10" y="105" width="124" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="72" y="125.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">statement()</text>
<g opacity=".45">
<rect x="16" y="140" width="124" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="78" y="160.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">let_decl()</text>
</g>
<g opacity=".45">
<rect x="22" y="175" width="124" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="84" y="195.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">expression()</text>
</g>
<g opacity=".45">
<rect x="28" y="210" width="124" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="90" y="230.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">term()</text>
</g>
<g opacity=".45">
<rect x="34" y="245" width="124" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="96" y="265.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">factor()</text>
</g>
<path d="M270 104 L270 146" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4" />
<path d="M256 180 L220 222" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4" />
<path d="M284 180 L322 222" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4" />
<g opacity=".45">
<rect x="218" y="70" width="104" height="34" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="270" y="91.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Let x</text>
</g>
<g opacity=".45">
<rect x="218" y="146" width="104" height="34" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="270" y="167.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Binary +</text>
</g>
<g opacity=".45">
<rect x="174" y="222" width="92" height="34" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="220" y="243.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Literal 1</text>
</g>
<g opacity=".45">
<rect x="276" y="222" width="92" height="34" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="322" y="243.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Literal 2</text>
</g>
<rect x="4" y="290" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="316.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">one token of lookahead chooses the function</text>
</svg>
:::
:::step "let_decl consumes let, the name x, and the equals sign. It now owes the tree a value."
<svg viewBox="0 0 640 318" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Recursive descent step 2">
<defs><marker id="cprd-s2-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="10" width="72.25" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="46.125" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">let</text>
<rect x="88.25" y="10" width="72.25" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="124.375" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">x</text>
<rect x="166.5" y="10" width="72.25" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="202.625" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">=</text>
<rect x="244.75" y="10" width="72.25" height="28" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="280.875" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">1</text>
<g opacity=".45">
<rect x="323" y="10" width="72.25" height="28" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="359.125" y="28" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">+</text>
</g>
<g opacity=".45">
<rect x="401.25" y="10" width="72.25" height="28" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="437.375" y="28" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">2</text>
</g>
<g opacity=".45">
<rect x="479.5" y="10" width="72.25" height="28" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="515.625" y="28" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">;</text>
</g>
<g opacity=".45">
<rect x="557.75" y="10" width="72.25" height="28" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="593.875" y="28" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">eof</text>
</g>
<text x="12" y="58" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">call stack</text>
<text x="254" y="58" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">tree so far</text>
<rect x="12" y="68" width="160" height="30" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="92" y="87" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">program()</text>
<rect x="20" y="102" width="160" height="30" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="100" y="121" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">statement()</text>
<rect x="28" y="136" width="160" height="30" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="108" y="155" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">let_decl()</text>
<g opacity=".45">
<rect x="36" y="170" width="160" height="30" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="116" y="189" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">expression()</text>
</g>
<g opacity=".45">
<rect x="44" y="204" width="160" height="30" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="124" y="223" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">term()</text>
</g>
<g opacity=".45">
<rect x="52" y="238" width="160" height="30" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="132" y="257" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">factor()</text>
</g>
<path d="M435 106 L435 143" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4"/>
<path d="M435 176 L355 215" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4"/>
<path d="M435 176 L515 215" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4"/>
<rect x="375" y="74" width="120" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="435" y="94" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Let x</text>
<g opacity=".45">
<rect x="375" y="144" width="120" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="435" y="164" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Binary +</text>
</g>
<g opacity=".45">
<rect x="307" y="216" width="96" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="355" y="236" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Literal 1</text>
</g>
<g opacity=".45">
<rect x="467" y="216" width="96" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="515" y="236" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Literal 2</text>
</g>
<rect x="10" y="284" width="620" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="302" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">expect(Let), expect(Ident), expect(Eq): terminals are consumed</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 344" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Recursive descent step 2">
<defs><marker id="cprd-s2-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="4" width="43" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="25.5" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">let</text>
<rect x="49.8" y="4" width="43" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="71.2" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">x</text>
<rect x="95.5" y="4" width="43" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="117" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">=</text>
<rect x="141.2" y="4" width="43" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="162.8" y="24.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">1</text>
<g opacity=".45">
<rect x="187" y="4" width="43" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="208.5" y="24.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">+</text>
</g>
<g opacity=".45">
<rect x="232.8" y="4" width="43" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="254.2" y="24.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">2</text>
</g>
<g opacity=".45">
<rect x="278.5" y="4" width="43" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="300" y="24.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">;</text>
</g>
<g opacity=".45">
<rect x="324.2" y="4" width="43" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="345.8" y="24.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">eof</text>
</g>
<text x="4" y="58" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">call stack</text>
<text x="172" y="58" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">tree so far</text>
<rect x="4" y="70" width="124" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="66" y="90.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">program()</text>
<rect x="10" y="105" width="124" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="72" y="125.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">statement()</text>
<rect x="16" y="140" width="124" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="78" y="160.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">let_decl()</text>
<g opacity=".45">
<rect x="22" y="175" width="124" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="84" y="195.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">expression()</text>
</g>
<g opacity=".45">
<rect x="28" y="210" width="124" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="90" y="230.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">term()</text>
</g>
<g opacity=".45">
<rect x="34" y="245" width="124" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="96" y="265.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">factor()</text>
</g>
<path d="M270 104 L270 146" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4" />
<path d="M256 180 L220 222" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4" />
<path d="M284 180 L322 222" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4" />
<rect x="218" y="70" width="104" height="34" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="270" y="91.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Let x</text>
<g opacity=".45">
<rect x="218" y="146" width="104" height="34" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="270" y="167.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Binary +</text>
</g>
<g opacity=".45">
<rect x="174" y="222" width="92" height="34" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="220" y="243.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Literal 1</text>
</g>
<g opacity=".45">
<rect x="276" y="222" width="92" height="34" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="322" y="243.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Literal 2</text>
</g>
<rect x="4" y="290" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="307.7" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">expect(Let), expect(Ident),</text>
<text x="186" y="325.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">expect(Eq): terminals are consumed</text>
</svg>
:::
:::step "expression calls term, term calls factor, and factor consumes the number 1."
<svg viewBox="0 0 640 318" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Recursive descent step 3">
<defs><marker id="cprd-s3-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="10" width="72.25" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="46.125" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">let</text>
<rect x="88.25" y="10" width="72.25" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="124.375" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">x</text>
<rect x="166.5" y="10" width="72.25" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="202.625" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">=</text>
<rect x="244.75" y="10" width="72.25" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="280.875" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">1</text>
<rect x="323" y="10" width="72.25" height="28" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="359.125" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">+</text>
<g opacity=".45">
<rect x="401.25" y="10" width="72.25" height="28" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="437.375" y="28" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">2</text>
</g>
<g opacity=".45">
<rect x="479.5" y="10" width="72.25" height="28" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="515.625" y="28" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">;</text>
</g>
<g opacity=".45">
<rect x="557.75" y="10" width="72.25" height="28" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="593.875" y="28" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">eof</text>
</g>
<text x="12" y="58" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">call stack</text>
<text x="254" y="58" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">tree so far</text>
<rect x="12" y="68" width="160" height="30" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="92" y="87" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">program()</text>
<rect x="20" y="102" width="160" height="30" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="100" y="121" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">statement()</text>
<rect x="28" y="136" width="160" height="30" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="108" y="155" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">let_decl()</text>
<rect x="36" y="170" width="160" height="30" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="116" y="189" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">expression()</text>
<rect x="44" y="204" width="160" height="30" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="124" y="223" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">term()</text>
<rect x="52" y="238" width="160" height="30" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="132" y="257" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">factor()</text>
<path d="M435 106 L435 143" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4"/>
<path d="M435 176 L355 215" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4"/>
<path d="M435 176 L515 215" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4"/>
<rect x="375" y="74" width="120" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="435" y="94" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Let x</text>
<g opacity=".45">
<rect x="375" y="144" width="120" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="435" y="164" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Binary +</text>
</g>
<rect x="307" y="216" width="96" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="355" y="236" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Literal 1</text>
<g opacity=".45">
<rect x="467" y="216" width="96" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="515" y="236" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Literal 2</text>
</g>
<rect x="10" y="284" width="620" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="302" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">each grammar rule is one stack frame</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 344" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Recursive descent step 3">
<defs><marker id="cprd-s3-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="4" width="43" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="25.5" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">let</text>
<rect x="49.8" y="4" width="43" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="71.2" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">x</text>
<rect x="95.5" y="4" width="43" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="117" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">=</text>
<rect x="141.2" y="4" width="43" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="162.8" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">1</text>
<rect x="187" y="4" width="43" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="208.5" y="24.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">+</text>
<g opacity=".45">
<rect x="232.8" y="4" width="43" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="254.2" y="24.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">2</text>
</g>
<g opacity=".45">
<rect x="278.5" y="4" width="43" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="300" y="24.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">;</text>
</g>
<g opacity=".45">
<rect x="324.2" y="4" width="43" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="345.8" y="24.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">eof</text>
</g>
<text x="4" y="58" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">call stack</text>
<text x="172" y="58" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">tree so far</text>
<rect x="4" y="70" width="124" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="66" y="90.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">program()</text>
<rect x="10" y="105" width="124" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="72" y="125.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">statement()</text>
<rect x="16" y="140" width="124" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="78" y="160.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">let_decl()</text>
<rect x="22" y="175" width="124" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="84" y="195.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">expression()</text>
<rect x="28" y="210" width="124" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="90" y="230.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">term()</text>
<rect x="34" y="245" width="124" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="96" y="265.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">factor()</text>
<path d="M270 104 L270 146" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4" />
<path d="M256 180 L220 222" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4" />
<path d="M284 180 L322 222" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4" />
<rect x="218" y="70" width="104" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="270" y="91.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Let x</text>
<g opacity=".45">
<rect x="218" y="146" width="104" height="34" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="270" y="167.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Binary +</text>
</g>
<rect x="174" y="222" width="92" height="34" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="220" y="243.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Literal 1</text>
<g opacity=".45">
<rect x="276" y="222" width="92" height="34" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="322" y="243.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Literal 2</text>
</g>
<rect x="4" y="290" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="316.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">each grammar rule is one stack frame</text>
</svg>
:::
:::step "factor and term return. Back in expression, the loop sees a plus and consumes it."
<svg viewBox="0 0 640 318" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Recursive descent step 4">
<defs><marker id="cprd-s4-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="10" width="72.25" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="46.125" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">let</text>
<rect x="88.25" y="10" width="72.25" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="124.375" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">x</text>
<rect x="166.5" y="10" width="72.25" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="202.625" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">=</text>
<rect x="244.75" y="10" width="72.25" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="280.875" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">1</text>
<rect x="323" y="10" width="72.25" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="359.125" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">+</text>
<rect x="401.25" y="10" width="72.25" height="28" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="437.375" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">2</text>
<g opacity=".45">
<rect x="479.5" y="10" width="72.25" height="28" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="515.625" y="28" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">;</text>
</g>
<g opacity=".45">
<rect x="557.75" y="10" width="72.25" height="28" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="593.875" y="28" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">eof</text>
</g>
<text x="12" y="58" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">call stack</text>
<text x="254" y="58" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">tree so far</text>
<rect x="12" y="68" width="160" height="30" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="92" y="87" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">program()</text>
<rect x="20" y="102" width="160" height="30" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="100" y="121" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">statement()</text>
<rect x="28" y="136" width="160" height="30" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="108" y="155" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">let_decl()</text>
<rect x="36" y="170" width="160" height="30" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="116" y="189" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">expression()</text>
<g opacity=".45">
<rect x="44" y="204" width="160" height="30" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="124" y="223" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">term()</text>
</g>
<g opacity=".45">
<rect x="52" y="238" width="160" height="30" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="132" y="257" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">factor()</text>
</g>
<path d="M435 106 L435 143" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4"/>
<path d="M435 176 L355 215" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4"/>
<path d="M435 176 L515 215" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4"/>
<rect x="375" y="74" width="120" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="435" y="94" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Let x</text>
<g opacity=".45">
<rect x="375" y="144" width="120" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="435" y="164" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Binary +</text>
</g>
<rect x="307" y="216" width="96" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="355" y="236" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Literal 1</text>
<g opacity=".45">
<rect x="467" y="216" width="96" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="515" y="236" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Literal 2</text>
</g>
<rect x="10" y="284" width="620" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="302" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">a while loop, not a left-recursive call</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 344" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Recursive descent step 4">
<defs><marker id="cprd-s4-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="4" width="43" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="25.5" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">let</text>
<rect x="49.8" y="4" width="43" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="71.2" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">x</text>
<rect x="95.5" y="4" width="43" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="117" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">=</text>
<rect x="141.2" y="4" width="43" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="162.8" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">1</text>
<rect x="187" y="4" width="43" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="208.5" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">+</text>
<rect x="232.8" y="4" width="43" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="254.2" y="24.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">2</text>
<g opacity=".45">
<rect x="278.5" y="4" width="43" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="300" y="24.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">;</text>
</g>
<g opacity=".45">
<rect x="324.2" y="4" width="43" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="345.8" y="24.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">eof</text>
</g>
<text x="4" y="58" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">call stack</text>
<text x="172" y="58" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">tree so far</text>
<rect x="4" y="70" width="124" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="66" y="90.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">program()</text>
<rect x="10" y="105" width="124" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="72" y="125.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">statement()</text>
<rect x="16" y="140" width="124" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="78" y="160.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">let_decl()</text>
<rect x="22" y="175" width="124" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="84" y="195.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">expression()</text>
<g opacity=".45">
<rect x="28" y="210" width="124" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="90" y="230.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">term()</text>
</g>
<g opacity=".45">
<rect x="34" y="245" width="124" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="96" y="265.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">factor()</text>
</g>
<path d="M270 104 L270 146" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4" />
<path d="M256 180 L220 222" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4" />
<path d="M284 180 L322 222" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4" />
<rect x="218" y="70" width="104" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="270" y="91.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Let x</text>
<g opacity=".45">
<rect x="218" y="146" width="104" height="34" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="270" y="167.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Binary +</text>
</g>
<rect x="174" y="222" width="92" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="220" y="243.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Literal 1</text>
<g opacity=".45">
<rect x="276" y="222" width="92" height="34" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="322" y="243.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Literal 2</text>
</g>
<rect x="4" y="290" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="316.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">a while loop, not a left-recursive call</text>
</svg>
:::
:::step "term and factor run again for the right-hand side and consume the 2."
<svg viewBox="0 0 640 318" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Recursive descent step 5">
<defs><marker id="cprd-s5-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="10" width="72.25" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="46.125" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">let</text>
<rect x="88.25" y="10" width="72.25" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="124.375" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">x</text>
<rect x="166.5" y="10" width="72.25" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="202.625" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">=</text>
<rect x="244.75" y="10" width="72.25" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="280.875" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">1</text>
<rect x="323" y="10" width="72.25" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="359.125" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">+</text>
<rect x="401.25" y="10" width="72.25" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="437.375" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">2</text>
<rect x="479.5" y="10" width="72.25" height="28" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="515.625" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">;</text>
<g opacity=".45">
<rect x="557.75" y="10" width="72.25" height="28" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="593.875" y="28" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">eof</text>
</g>
<text x="12" y="58" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">call stack</text>
<text x="254" y="58" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">tree so far</text>
<rect x="12" y="68" width="160" height="30" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="92" y="87" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">program()</text>
<rect x="20" y="102" width="160" height="30" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="100" y="121" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">statement()</text>
<rect x="28" y="136" width="160" height="30" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="108" y="155" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">let_decl()</text>
<rect x="36" y="170" width="160" height="30" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="116" y="189" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">expression()</text>
<rect x="44" y="204" width="160" height="30" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="124" y="223" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">term()</text>
<rect x="52" y="238" width="160" height="30" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="132" y="257" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">factor()</text>
<path d="M435 106 L435 143" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4"/>
<path d="M435 176 L355 215" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4"/>
<path d="M435 176 L515 215" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4"/>
<rect x="375" y="74" width="120" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="435" y="94" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Let x</text>
<g opacity=".45">
<rect x="375" y="144" width="120" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="435" y="164" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Binary +</text>
</g>
<rect x="307" y="216" width="96" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="355" y="236" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Literal 1</text>
<rect x="467" y="216" width="96" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="515" y="236" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Literal 2</text>
<rect x="10" y="284" width="620" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="302" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">the same two functions, a second visit</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 344" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Recursive descent step 5">
<defs><marker id="cprd-s5-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="4" width="43" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="25.5" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">let</text>
<rect x="49.8" y="4" width="43" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="71.2" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">x</text>
<rect x="95.5" y="4" width="43" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="117" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">=</text>
<rect x="141.2" y="4" width="43" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="162.8" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">1</text>
<rect x="187" y="4" width="43" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="208.5" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">+</text>
<rect x="232.8" y="4" width="43" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="254.2" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">2</text>
<rect x="278.5" y="4" width="43" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="300" y="24.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">;</text>
<g opacity=".45">
<rect x="324.2" y="4" width="43" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="345.8" y="24.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">eof</text>
</g>
<text x="4" y="58" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">call stack</text>
<text x="172" y="58" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">tree so far</text>
<rect x="4" y="70" width="124" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="66" y="90.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">program()</text>
<rect x="10" y="105" width="124" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="72" y="125.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">statement()</text>
<rect x="16" y="140" width="124" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="78" y="160.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">let_decl()</text>
<rect x="22" y="175" width="124" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="84" y="195.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">expression()</text>
<rect x="28" y="210" width="124" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="90" y="230.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">term()</text>
<rect x="34" y="245" width="124" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="96" y="265.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">factor()</text>
<path d="M270 104 L270 146" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4" />
<path d="M256 180 L220 222" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4" />
<path d="M284 180 L322 222" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4" />
<rect x="218" y="70" width="104" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="270" y="91.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Let x</text>
<g opacity=".45">
<rect x="218" y="146" width="104" height="34" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="270" y="167.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Binary +</text>
</g>
<rect x="174" y="222" width="92" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="220" y="243.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Literal 1</text>
<rect x="276" y="222" width="92" height="34" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="322" y="243.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Literal 2</text>
<rect x="4" y="290" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="316.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">the same two functions, a second visit</text>
</svg>
:::
:::step "expression joins the two sides, let_decl expects the semicolon, and the finished Let node goes back up."
<svg viewBox="0 0 640 318" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Recursive descent step 6">
<defs><marker id="cprd-s6-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="10" width="72.25" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="46.125" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">let</text>
<rect x="88.25" y="10" width="72.25" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="124.375" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">x</text>
<rect x="166.5" y="10" width="72.25" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="202.625" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">=</text>
<rect x="244.75" y="10" width="72.25" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="280.875" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">1</text>
<rect x="323" y="10" width="72.25" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="359.125" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">+</text>
<rect x="401.25" y="10" width="72.25" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="437.375" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">2</text>
<rect x="479.5" y="10" width="72.25" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="515.625" y="28" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">;</text>
<rect x="557.75" y="10" width="72.25" height="28" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="593.875" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">eof</text>
<text x="12" y="58" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">call stack</text>
<text x="254" y="58" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">tree so far</text>
<rect x="12" y="68" width="160" height="30" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="92" y="87" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">program()</text>
<rect x="20" y="102" width="160" height="30" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="100" y="121" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">statement()</text>
<rect x="28" y="136" width="160" height="30" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="108" y="155" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">let_decl()</text>
<g opacity=".45">
<rect x="36" y="170" width="160" height="30" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="116" y="189" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">expression()</text>
</g>
<g opacity=".45">
<rect x="44" y="204" width="160" height="30" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="124" y="223" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">term()</text>
</g>
<g opacity=".45">
<rect x="52" y="238" width="160" height="30" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="132" y="257" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">factor()</text>
</g>
<path d="M435 106 L435 143" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<path d="M435 176 L355 215" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<path d="M435 176 L515 215" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<rect x="375" y="74" width="120" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="435" y="94" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Let x</text>
<rect x="375" y="144" width="120" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="435" y="164" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Binary +</text>
<rect x="307" y="216" width="96" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="355" y="236" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Literal 1</text>
<rect x="467" y="216" width="96" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="515" y="236" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Literal 2</text>
<rect x="10" y="284" width="620" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="302" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">the returns assemble the tree from the leaves up</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 344" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Recursive descent step 6">
<defs><marker id="cprd-s6-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="4" width="43" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="25.5" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">let</text>
<rect x="49.8" y="4" width="43" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="71.2" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">x</text>
<rect x="95.5" y="4" width="43" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="117" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">=</text>
<rect x="141.2" y="4" width="43" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="162.8" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">1</text>
<rect x="187" y="4" width="43" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="208.5" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">+</text>
<rect x="232.8" y="4" width="43" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="254.2" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">2</text>
<rect x="278.5" y="4" width="43" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="300" y="24.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">;</text>
<rect x="324.2" y="4" width="43" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="345.8" y="24.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">eof</text>
<text x="4" y="58" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">call stack</text>
<text x="172" y="58" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">tree so far</text>
<rect x="4" y="70" width="124" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="66" y="90.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">program()</text>
<rect x="10" y="105" width="124" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="72" y="125.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">statement()</text>
<rect x="16" y="140" width="124" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="78" y="160.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">let_decl()</text>
<g opacity=".45">
<rect x="22" y="175" width="124" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="84" y="195.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">expression()</text>
</g>
<g opacity=".45">
<rect x="28" y="210" width="124" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="90" y="230.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">term()</text>
</g>
<g opacity=".45">
<rect x="34" y="245" width="124" height="32" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="96" y="265.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">factor()</text>
</g>
<path d="M270 104 L270 146" fill="none" stroke="var(--line)" stroke-width="1.3" />
<path d="M256 180 L220 222" fill="none" stroke="var(--line)" stroke-width="1.3" />
<path d="M284 180 L322 222" fill="none" stroke="var(--line)" stroke-width="1.3" />
<rect x="218" y="70" width="104" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="270" y="91.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Let x</text>
<rect x="218" y="146" width="104" height="34" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="270" y="167.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Binary +</text>
<rect x="174" y="222" width="92" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="220" y="243.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Literal 1</text>
<rect x="276" y="222" width="92" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="322" y="243.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Literal 2</text>
<rect x="4" y="290" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="307.7" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">the returns assemble the</text>
<text x="186" y="325.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">tree from the leaves up</text>
</svg>
:::
:::

The function for the statement is as plain as the rule it came from:

```rust filename="parser.rs"
fn let_decl(&mut self) -> Stmt {
    self.expect(TokenKind::Let);
    let name = self.expect(TokenKind::Ident);
    self.expect(TokenKind::Eq);
    let value = self.expression();
    self.expect(TokenKind::Semi);
    Stmt::Let { name: self.ident(name), value }
}
```

`expect` is the only place a missing token is noticed, so it is the only place that
has to produce the message:

```rust filename="parser.rs"
fn expect(&mut self, kind: TokenKind) -> Token {
    if self.current.kind == kind {
        return self.bump();
    }
    self.error(format!("expected {kind:?}"));
    let at = self.current.span.start;
    Token { kind, span: Span { start: at, end: at } } // empty stand-in
}
```

It does not consume the wrong token and it does not give up. It records the problem,
returns an empty stand-in and lets the rule carry on, so one missing `=` yields one
message. [Part five](/writing/crafting-a-parser-error-recovery) builds on this.

:::aside 🦀 "Ferris' hot tip"
Name each function after its grammar rule and put the rule in a doc comment above it.
When the grammar and the code disagree, you will see it in the same screenful.
:::

:::section the two traps
:::

:::callout warn "Left recursion is a trap"
A rule like `expr = expr "+" term` translates directly into a function that calls
itself with no progress — instant stack overflow. Recursive descent cannot handle
left recursion. Rewrite it as iteration, `term ("+" term)*`, which is exactly what
[Pratt parsing](/writing/crafting-a-parser-pratt) formalizes.
:::

:::diagram "The same rule as a runaway call and as a loop"
<svg viewBox="0 0 640 236" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Left recursion calls itself forever, a loop makes progress">
<defs><marker id="cprd-lr-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="150" y="18" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">expr = expr "+" term</text>
<rect x="40" y="32" width="140" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="110" y="50" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">expr()</text>
<rect x="62" y="66" width="140" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="132" y="84" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">expr()</text>
<rect x="84" y="100" width="140" height="28" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="154" y="118" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">expr()</text>
<rect x="106" y="134" width="140" height="28" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="176" y="152" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">expr()</text>
<text x="190" y="186" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">no token consumed, ever</text>
<path d="M320 14 L320 190" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="4 4"/>
<text x="480" y="18" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">term ("+" term)*</text>
<rect x="410" y="40" width="140" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="480" y="54" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">term()</text>
<text x="480" y="69" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">eats a token</text>
<rect x="410" y="112" width="140" height="34" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="480" y="133" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">next is + ?</text>
<path d="M480 74 L480 111" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#cprd-lr-a)"/>
<path d="M410 129 L380 129" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M380 129 L380 57" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M380 57 L409 57" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#cprd-lr-a)"/>
<text x="388" y="98" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">yes</text>
<path d="M480 146 L480 170" fill="none" stroke="var(--line)" stroke-width="1.3" marker-end="url(#cprd-lr-a)"/>
<text x="480" y="186" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">no: return the tree</text>
<rect x="10" y="202" width="620" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="220" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">Every trip round the loop consumes a token, so it has to end.</text>
</svg>
:::

The loop version keeps the left associativity you wanted, because each new operator
wraps everything built so far:

```rust filename="parser.rs" highlight="3,6"
fn expression(&mut self) -> Expr {
    let mut lhs = self.term();
    while matches!(self.peek().kind, TokenKind::Plus | TokenKind::Minus) {
        let op = self.bin_op(); // consumes the operator
        let rhs = self.term();
        lhs = Expr::Binary { lhs: Box::new(lhs), op, rhs: Box::new(rhs) };
    }
    lhs
}
```

So `1 - 2 - 3` becomes `(1 - 2) - 3`. A right-recursive rewrite would have been legal
too, and would quietly have produced `1 - (2 - 3)`.

:::details "Why not just use right recursion?"
The rule expr = term "-" expr terminates, because term consumes a token before the
recursive call. It also groups to the right, which is wrong for subtraction and
division. You could rotate the tree afterwards, but the loop is shorter and clearer.
:::

The second trap is depth. Each `(` costs a few stack frames, so ten thousand of them in
a row can overflow the stack even though the grammar is fine.

:::callout danger "Put a ceiling on recursion"
Keep a depth counter, increment it on entering expression, and report "expression
nested too deeply" past a limit you choose. Untrusted input will find this before you do.
:::

## Predictive parsing

The match above is *predictive*: one token of lookahead picks the rule, no
backtracking. A grammar where lookahead-1 always suffices is called LL(1), and it is
the sweet spot — fast, linear, and easy to reason about.

The test is whether the alternatives of a rule can start with the same token. The set of
tokens a rule can start with is its FIRST set.

:::math
\text{FIRST}(letDecl) \cap \text{FIRST}(exprStmt) = \varnothing
:::

:::matrix
| Rule | Can start with |
|---|---|
| `letDecl` | `let` |
| `exprStmt` | NUMBER, IDENT, `-`, `(` |
| `factor` | NUMBER, IDENT, `-`, `(` |
| `program` | anything a statement starts with, or EOF |
:::

The two statement forms never overlap, so `statement` can decide with a single look.

:::cards
:::card worker "consume / expect" "owns: terminals"
- `bump()` advances
- `expect(kind)` advances or records an error
The two primitives every rule is built from.
:::
:::card queue "peek" "owns: the decision"
- one token of lookahead
- never consumes
Drives every `match` that selects a production.
:::
:::

### When one token is not enough

Add assignment, `x = 1;`, and an expression statement and an assignment both start with
IDENT. You have three honest ways out.

:::tabs
:::tab "Left factor"
:::concept rust "Parse the common prefix first"
Parse an expression, then look at the next token. If it is =, check that what you parsed can be assigned to and continue as an assignment.
:::
:::
:::tab "Look further"
:::concept perf "Two tokens of lookahead"
Peek at the token after the identifier. Cheap, but it only works while the left-hand side is a single token, and x.y = 1 breaks it.
:::
:::
:::tab "Backtrack"
:::concept dist "Try, rewind, try again"
Save the position, attempt one rule, and rewind on failure. Easy to write, and careless use can make parsing exponential.
:::
:::
:::

Left factoring is the one to reach for first. [Part six](/writing/crafting-a-parser-ambiguity)
is about the cases where none of these is pleasant.

:::section the machinery
:::

## The parser struct

```rust filename="parser.rs"
pub struct Parser<'src> {
    tokens: Lexer<'src>,
    current: Token,
}
```

Holding the lexer (not a pre-collected `Vec<Token>`) keeps parsing streaming and lets
us build the IDE-friendly variant in [part seven](/writing/crafting-a-parser-resilient-incremental).

The top of the grammar is the loop that owns the whole file:

```rust filename="parser.rs"
pub fn program(&mut self) -> Vec<Stmt> {
    let mut statements = Vec::new();
    while self.current.kind != TokenKind::Eof {
        let before = self.current.span.start;
        statements.push(self.statement());
        if self.current.span.start == before {
            self.bump(); // no progress: skip a token rather than spin
        }
    }
    statements
}
```

:::signals
:::signal Progress
Every loop iteration must consume at least one token. This one rule prevents every infinite loop a parser can have.
:::
:::signal One token of state
current is always valid because the lexer returns Eof forever once the input ends.
:::
:::signal No global state
Everything the parser knows is in the struct or on the stack, so two files can be parsed at once.
:::
:::signal A tree even when broken
Rules return a node on every path, so later passes never have to handle a missing result.
:::
:::

:::timeline
2004 | Parsing expression grammars | Bryan Ford formalises grammars with ordered choice, the model behind packrat parsers. | layers
1965 | LR parsing | Donald Knuth describes left-to-right, bottom-up parsing with a rightmost derivation. | book
1961 | Recursive descent | Peter Lucas describes parsing ALGOL 60 with procedures that call each other. | terminal
1960 | ALGOL 60 report | The language is defined with the notation now called Backus-Naur form. | book
:::

:::quote
The grammar is the design document. The parser is that document with the punctuation changed.
:::

## Takeaways

- One function per nonterminal; the call stack mirrors the tree.
- Kill left recursion by rewriting to loops.
- LL(1) + predictive dispatch gives linear-time, readable parsing.

:::icon-cards accent
layers | Rules become functions | Sequence, choice and repetition map to calls, match and while.
shield | Always make progress | Consume something on every trip round a loop, and bound the depth.
flag | Decide early | One token picks the rule; factor the grammar until it can.
:::

:::stack
peek | decide which rule applies
expect | consume a required token or report it
bump | move to the next token
program | the outer loop and its progress guard
:::

Next: [designing the AST](/writing/crafting-a-parser-ast).
