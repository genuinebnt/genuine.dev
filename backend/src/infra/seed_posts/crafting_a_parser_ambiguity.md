Real grammars have corners where one token of lookahead isn't enough — or where the
*same* token sequence has two legal readings. This post collects the classic ambiguities
and the honest tricks parsers use to resolve them.

:::meta-pills
Series | Crafting a parser in Rust
Part | 6 of 8
Builds on | recursive descent and Pratt parsing
You get | rules, lookahead and safe backtracking
:::

Two different problems hide under one word, and it pays to separate them before fixing
either.

:::cards
:::card blue "Ambiguity" "owns: the language"
- two valid trees
- no parser can tell which you meant
A property of the grammar. Only a rule or a syntax change removes it.
:::
:::card amber "Not enough lookahead" "owns: the parser"
- one valid tree
- visible only later
A property of the technique. Peeking further, or trying and rewinding, solves it.
:::
:::

:::math
C_n = \frac{1}{n+1}\binom{2n}{n}
:::

That is the Catalan number, and it counts the trees a naive grammar such as
`E → E op E | number` allows for an expression with *n* operators: 1, 2, 5, 14, 42 and
climbing. Precedence and associativity, which part 4 handled with binding powers, are
simply the rules that choose exactly one of them.

## The dangling else

`if a if b x else y` — whose `else` is it? The grammar is genuinely ambiguous; the fix is
a *rule*, not more parsing: bind `else` to the nearest `if`. In recursive descent you get
this for free by greedily consuming `else` in the inner call.

:::diagram "The dangling else: one token stream, two legal trees"
<svg viewBox="0 0 640 290" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Two parse trees for the dangling else: the else attached to the inner if, or to the outer if">
<defs><marker id="amf-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">NEAREST IF (CHOSEN)</text>
<rect x="118.0" y="40" width="64" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="150.0" y="58.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">if a</text>
<rect x="118.0" y="108" width="64" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="150.0" y="126.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">if b</text>
<line x1="150" y1="68" x2="150" y2="108" stroke="var(--line)" stroke-width="1.3"/>
<rect x="60.0" y="186" width="64" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="92.0" y="204.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">x</text>
<rect x="172.0" y="186" width="72" height="28" rx="6" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.3"/><text x="208.0" y="204.0" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="12" font-weight="600">else y</text>
<line x1="150" y1="136" x2="92" y2="186" stroke="var(--line)" stroke-width="1.3"/>
<line x1="150" y1="136" x2="208" y2="186" stroke="var(--grn)" stroke-width="1.3"/>
<line x1="320" y1="16" x2="320" y2="236" stroke="var(--dim)" stroke-width="1.3"/>
<text x="340" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">OUTER IF (REJECTED)</text>
<rect x="448.0" y="40" width="64" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="480.0" y="58.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">if a</text>
<rect x="388.0" y="108" width="64" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="420.0" y="126.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">if b</text>
<rect x="514.0" y="108" width="72" height="28" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.3"/><text x="550.0" y="126.0" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="600">else y</text>
<line x1="480" y1="68" x2="420" y2="108" stroke="var(--line)" stroke-width="1.3"/>
<line x1="480" y1="68" x2="550" y2="108" stroke="var(--warn)" stroke-width="1.3"/>
<rect x="388.0" y="186" width="64" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="420.0" y="204.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">x</text>
<line x1="420" y1="136" x2="420" y2="186" stroke="var(--line)" stroke-width="1.3"/>
<rect x="20" y="252" width="600" height="26" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320.0" y="269" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11.5">same five words, two trees: the language has to pick one</text>
</svg>
:::

Why does greed give the right answer? When the parser is inside the call for `if b`, that
call is the first to see the `else`. It takes it before returning, so by the time the call
for `if a` looks, the token is gone.

```rust filename="if_stmt.rs" highlight="5"
fn if_statement(&mut self) -> Stmt {
    self.expect(TokenKind::If);
    let condition = self.expression();
    let then = Box::new(self.statement());
    let otherwise = self.eat(TokenKind::Else).then(|| Box::new(self.statement()));
    Stmt::If { condition, then, otherwise }
}
```

:::callout ℹ "Disambiguate by convention"
Most ambiguities are resolved by a documented preference, not a cleverer grammar:
nearest-`else`, longest-match, max-munch. Write the rule down — it is part of the language
definition.
:::

:::tabs
:::tab "Nearest else"
:::concept rust "Bind inward"
An else attaches to the closest if that does not have one yet. C, Java and JavaScript all use this rule.
:::
:::
:::tab "Require braces"
:::concept micro "Remove the question"
Rust and Go require a block after the condition. The closing brace says exactly which if has ended, so the dangling else cannot be written.
:::
:::
:::tab "End keyword"
:::concept dist "Close it by name"
Ruby, Lua and shell languages close an if explicitly with end or fi. The nesting is spelled out in the source.
:::
:::
:::tab "Indentation"
:::concept perf "Layout decides"
Python reads the column the else sits in. The lexer turns indentation into indent and dedent tokens, so the grammar stays unambiguous.
:::
:::
:::

### Max-munch, the lexer's version

The same style of rule lives one layer down. The lexer takes the longest token it can, so
C reads `a+++b` as `a ++ + b`. It never goes back to ask whether `a + ++b` would have made
more sense.

:::details "Where max-munch bites"
In a language with generics, `Vec<Vec<u8>>` ends in what looks like the shift operator
`>>`. Older C++ required a space between the two brackets for that reason, and C++11
changed the rule. A hand-written Rust-style parser usually keeps the lexer greedy and lets
the parser split `>>` into two `>` tokens when it is closing a type argument list.
:::

## The less-than problem

In `a < b`, is `<` less-than, or the start of generics like `Vec<T>`? C++ famously needs
type information *during* parsing to decide — the original lexer hack. Modern languages
dodge it with syntax (Rust's turbofish) or with bounded lookahead that tries to scan a
type and backtracks.

The name "lexer hack" comes from C. There, the statement `T * x;` declares a pointer if
`T` was introduced by `typedef`, and multiplies two values if it was not. The parser has
to tell the lexer which names are types, so that the lexer can hand back a different token
for them. Information flows backwards through a pipeline that was meant to run one way.

:::mermaid
flowchart LR
  L[Lexer] -->|tokens| P[Parser]
  P -->|typedef names| S[(Symbol table)]
  S -.->|is this a type?| L
:::

:::matrix
| Source text | Reading one | Reading two | Who decides |
|---|---|---|---|
| `T * x;` in C | declare a pointer | multiply | the symbol table |
| `(A)(B)` in C | cast B to type A | call function A | the symbol table |
| `Widget w(Widget());` in C++ | declare a function | construct an object | a rule: it is a declaration |
| `x == Foo { }` after `if` in Rust | compare, then a block | compare with a struct literal | a rule: no struct literal there |
| `{` starting a JavaScript statement | a block | an object literal | a rule: it is a block |
:::

The third row has a nickname, the *most vexing parse*, popularised by Scott Meyers. The
fourth shows that even a language designed to avoid these traps keeps one or two, and
handles them with a flag that the parser carries down into the condition.

```rust filename="restrictions.rs" highlight="3"
fn condition(&mut self) -> Expr {
    let saved = self.allow_struct_literal;
    self.allow_struct_literal = false; // `{` now ends the condition
    let expr = self.expression();
    self.allow_struct_literal = saved;
    expr
}
```

Put parentheses around the literal and the flag is switched back on inside them, because a
closing `)` makes the intent clear.

:::callout tip "Flags are context, so keep them few"
A restriction flag is a small dose of context-sensitivity. One or two are manageable.
Every new one multiplies the states you have to test.
:::

```rust filename="ambiguity.rs" highlight="2,5"
fn parse_lt_or_generics(&mut self) -> Expr {
    let checkpoint = self.checkpoint();      // remember the position
    if let Some(args) = self.try_generic_args() {
        return self.path_with_generics(args);
    }
    self.rewind(checkpoint);                 // it was just less-than
    self.comparison()
}
```

Watch that function run on `size < limit;`, in a language that lets you write generic
arguments in an expression without any extra marker.

:::diagram-sequence
:::step "At the less-than sign, remember where you are"
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="&quot;&lt;&quot; could open generic arguments or compare two values">
<defs><marker id="am-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">TOKENS</text>
<rect x="20.0" y="34" width="105.5" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="72.75" y="52.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">size</text>
<rect x="131.5" y="34" width="105.5" height="28" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/><text x="184.25" y="52.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">&lt;</text>
<rect x="243.0" y="34" width="105.5" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="295.75" y="52.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">limit</text>
<rect x="354.5" y="34" width="105.5" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="407.25" y="52.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">;</text>
<line x1="184.2" y1="80" x2="184.2" y2="65" stroke="var(--acc)" stroke-width="1.4" marker-end="url(#am-a)"/>
<text x="184.2" y="92" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5">peek</text>
<rect x="480" y="34" width="140" height="28" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/><text x="550.0" y="52.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">checkpoint @ 1</text>
<text x="20" y="116" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">WHAT THE PARSER IS DOING</text>
<rect x="20" y="126" width="270" height="66" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/><text x="155.0" y="163.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">save a checkpoint</text>
<text x="350" y="116" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">CURRENT READING</text>
<rect x="350" y="126" width="270" height="66" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="485.0" y="156.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">size</text><text x="485.0" y="171.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">a path, so far</text>
<line x1="292" y1="159" x2="348" y2="159" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#am-a)"/>
<rect x="20" y="226" width="600" height="26" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320.0" y="243" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11.5">"&lt;" could open generic arguments or compare two values</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 342" xmlns="http://www.w3.org/2000/svg" role="img" aria-label='"&lt;" could open generic arguments or compare two values'>
<defs><marker id="am-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="22" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">TOKENS</text>
<rect x="4" y="38" width="88" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="48" y="59.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">size</text>
<rect x="96" y="38" width="88" height="34" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="140" y="59.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">&lt;</text>
<rect x="188" y="38" width="88" height="34" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="232" y="59.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">limit</text>
<rect x="280" y="38" width="88" height="34" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="324" y="59.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">;</text>
<line x1="140" y1="92" x2="140" y2="75" stroke="var(--acc)" stroke-width="1.4" marker-end="url(#am-a)" />
<text x="140" y="106" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">peek</text>
<rect x="228" y="4" width="140" height="28" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="298" y="22.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">checkpoint @ 1</text>
<text x="4" y="128" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">WHAT THE PARSER IS DOING</text>
<rect x="4" y="136" width="364" height="44" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="186" y="162.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">save a checkpoint</text>
<text x="4" y="208" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">CURRENT READING</text>
<rect x="4" y="216" width="364" height="56" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="186" y="240" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">size</text>
<text x="186" y="260" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">a path, so far</text>
<line x1="186" y1="182" x2="186" y2="213" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#am-a)" />
<rect x="4" y="286" width="364" height="46" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="304.7" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">"&lt;" could open generic</text>
<text x="186" y="322.3" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">arguments or compare two values</text>
</svg>
:::
:::step "Guess the harder reading first"
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="consume &quot;&lt;&quot; on a guess; nothing is committed yet">
<defs><marker id="am-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">TOKENS</text>
<rect x="20.0" y="34" width="105.5" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="72.75" y="52.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">size</text>
<rect x="131.5" y="34" width="105.5" height="28" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/><text x="184.25" y="52.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">&lt;</text>
<rect x="243.0" y="34" width="105.5" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="295.75" y="52.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">limit</text>
<rect x="354.5" y="34" width="105.5" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="407.25" y="52.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">;</text>
<line x1="295.8" y1="80" x2="295.8" y2="65" stroke="var(--acc)" stroke-width="1.4" marker-end="url(#am-a)"/>
<text x="295.8" y="92" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5">peek</text>
<rect x="480" y="34" width="140" height="28" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/><text x="550.0" y="52.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">checkpoint @ 1</text>
<text x="20" y="116" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">WHAT THE PARSER IS DOING</text>
<rect x="20" y="126" width="270" height="66" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/><text x="155.0" y="163.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">try: generic args</text>
<text x="350" y="116" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">CURRENT READING</text>
<rect x="350" y="126" width="270" height="66" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/><text x="485.0" y="156.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">size&lt; …</text><text x="485.0" y="171.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">speculating</text>
<line x1="292" y1="159" x2="348" y2="159" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#am-a)"/>
<rect x="20" y="226" width="600" height="26" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320.0" y="243" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11.5">consume "&lt;" on a guess; nothing is committed yet</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 342" xmlns="http://www.w3.org/2000/svg" role="img" aria-label='consume "&lt;" on a guess; nothing is committed yet'>
<defs><marker id="am-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="22" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">TOKENS</text>
<rect x="4" y="38" width="88" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="48" y="59.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">size</text>
<rect x="96" y="38" width="88" height="34" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="140" y="59.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">&lt;</text>
<rect x="188" y="38" width="88" height="34" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="232" y="59.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">limit</text>
<rect x="280" y="38" width="88" height="34" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="324" y="59.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">;</text>
<line x1="232" y1="92" x2="232" y2="75" stroke="var(--acc)" stroke-width="1.4" marker-end="url(#am-a)" />
<text x="232" y="106" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">peek</text>
<rect x="228" y="4" width="140" height="28" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="298" y="22.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">checkpoint @ 1</text>
<text x="4" y="128" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">WHAT THE PARSER IS DOING</text>
<rect x="4" y="136" width="364" height="44" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="186" y="162.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">try: generic args</text>
<text x="4" y="208" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">CURRENT READING</text>
<rect x="4" y="216" width="364" height="56" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="186" y="240" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">size&lt; …</text>
<text x="186" y="260" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">speculating</text>
<line x1="186" y1="182" x2="186" y2="213" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#am-a)" />
<rect x="4" y="286" width="364" height="46" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="304.7" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">consume "&lt;" on a guess;</text>
<text x="186" y="322.3" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">nothing is committed yet</text>
</svg>
:::
:::step "The guess survives one more token"
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="&quot;limit&quot; is a perfectly good type name, so keep going">
<defs><marker id="am-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">TOKENS</text>
<rect x="20.0" y="34" width="105.5" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="72.75" y="52.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">size</text>
<rect x="131.5" y="34" width="105.5" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="184.25" y="52.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">&lt;</text>
<rect x="243.0" y="34" width="105.5" height="28" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/><text x="295.75" y="52.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">limit</text>
<rect x="354.5" y="34" width="105.5" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="407.25" y="52.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">;</text>
<line x1="407.2" y1="80" x2="407.2" y2="65" stroke="var(--acc)" stroke-width="1.4" marker-end="url(#am-a)"/>
<text x="407.2" y="92" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5">peek</text>
<rect x="480" y="34" width="140" height="28" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/><text x="550.0" y="52.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">checkpoint @ 1</text>
<text x="20" y="116" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">WHAT THE PARSER IS DOING</text>
<rect x="20" y="126" width="270" height="66" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="155.0" y="163.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">parse a type: ok</text>
<text x="350" y="116" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">CURRENT READING</text>
<rect x="350" y="126" width="270" height="66" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/><text x="485.0" y="156.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">size&lt;limit …</text><text x="485.0" y="171.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">needs "," or "&gt;"</text>
<line x1="292" y1="159" x2="348" y2="159" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#am-a)"/>
<rect x="20" y="226" width="600" height="26" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1"/>
<text x="320.0" y="243" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5">"limit" is a perfectly good type name, so keep going</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 342" xmlns="http://www.w3.org/2000/svg" role="img" aria-label='"limit" is a perfectly good type name, so keep going'>
<defs><marker id="am-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="22" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">TOKENS</text>
<rect x="4" y="38" width="88" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="48" y="59.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">size</text>
<rect x="96" y="38" width="88" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="140" y="59.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">&lt;</text>
<rect x="188" y="38" width="88" height="34" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="232" y="59.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">limit</text>
<rect x="280" y="38" width="88" height="34" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="324" y="59.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">;</text>
<line x1="324" y1="92" x2="324" y2="75" stroke="var(--acc)" stroke-width="1.4" marker-end="url(#am-a)" />
<text x="324" y="106" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">peek</text>
<rect x="228" y="4" width="140" height="28" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="298" y="22.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">checkpoint @ 1</text>
<text x="4" y="128" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">WHAT THE PARSER IS DOING</text>
<rect x="4" y="136" width="364" height="44" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="186" y="162.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">parse a type: ok</text>
<text x="4" y="208" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">CURRENT READING</text>
<rect x="4" y="216" width="364" height="56" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="186" y="240" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">size&lt;limit …</text>
<text x="186" y="260" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">needs "," or "&gt;"</text>
<line x1="186" y1="182" x2="186" y2="213" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#am-a)" />
<rect x="4" y="286" width="364" height="46" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1" />
<text x="186" y="304.7" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">"limit" is a perfectly good</text>
<text x="186" y="322.3" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">type name, so keep going</text>
</svg>
:::
:::step "Then it hits a token it cannot explain"
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="expected &quot;,&quot; or &quot;&gt;&quot; but found &quot;;&quot;: this guess was wrong">
<defs><marker id="am-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">TOKENS</text>
<rect x="20.0" y="34" width="105.5" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="72.75" y="52.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">size</text>
<rect x="131.5" y="34" width="105.5" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="184.25" y="52.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">&lt;</text>
<rect x="243.0" y="34" width="105.5" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="295.75" y="52.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">limit</text>
<rect x="354.5" y="34" width="105.5" height="28" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.3"/><text x="407.25" y="52.0" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="600">;</text>
<line x1="407.2" y1="80" x2="407.2" y2="65" stroke="var(--acc)" stroke-width="1.4" marker-end="url(#am-a)"/>
<text x="407.2" y="92" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5">mismatch</text>
<rect x="480" y="34" width="140" height="28" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/><text x="550.0" y="52.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">checkpoint @ 1</text>
<text x="20" y="116" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">WHAT THE PARSER IS DOING</text>
<rect x="20" y="126" width="270" height="66" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.3"/><text x="155.0" y="163.0" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="600">attempt failed</text>
<text x="350" y="116" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">CURRENT READING</text>
<rect x="350" y="126" width="270" height="66" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.3"/><text x="485.0" y="156.0" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="600">not generics</text><text x="485.0" y="171.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">found ";"</text>
<line x1="292" y1="159" x2="348" y2="159" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#am-a)"/>
<rect x="20" y="226" width="600" height="26" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1"/>
<text x="320.0" y="243" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="11.5">expected "," or "&gt;" but found ";": this guess was wrong</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 342" xmlns="http://www.w3.org/2000/svg" role="img" aria-label='expected "," or "&gt;" but found ";": this guess was wrong'>
<defs><marker id="am-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="22" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">TOKENS</text>
<rect x="4" y="38" width="88" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="48" y="59.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">size</text>
<rect x="96" y="38" width="88" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="140" y="59.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">&lt;</text>
<rect x="188" y="38" width="88" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="232" y="59.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">limit</text>
<rect x="280" y="38" width="88" height="34" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.3" />
<text x="324" y="59.5" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="600">;</text>
<line x1="324" y1="92" x2="324" y2="75" stroke="var(--acc)" stroke-width="1.4" marker-end="url(#am-a)" />
<text x="324" y="106" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">mismatch</text>
<rect x="228" y="4" width="140" height="28" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="298" y="22.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">checkpoint @ 1</text>
<text x="4" y="128" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">WHAT THE PARSER IS DOING</text>
<rect x="4" y="136" width="364" height="44" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.3" />
<text x="186" y="162.5" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="600">attempt failed</text>
<text x="4" y="208" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">CURRENT READING</text>
<rect x="4" y="216" width="364" height="56" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.3" />
<text x="186" y="240" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="600">not generics</text>
<text x="186" y="260" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">found ";"</text>
<line x1="186" y1="182" x2="186" y2="213" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#am-a)" />
<rect x="4" y="286" width="364" height="46" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1" />
<text x="186" y="304.7" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13">expected "," or "&gt;" but found</text>
<text x="186" y="322.3" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13">";": this guess was wrong</text>
</svg>
:::
:::step "Rewind: as if the attempt never happened"
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="cursor back to &quot;&lt;&quot;, speculative diagnostics thrown away">
<defs><marker id="am-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">TOKENS</text>
<rect x="20.0" y="34" width="105.5" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="72.75" y="52.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">size</text>
<rect x="131.5" y="34" width="105.5" height="28" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/><text x="184.25" y="52.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">&lt;</text>
<rect x="243.0" y="34" width="105.5" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="295.75" y="52.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">limit</text>
<rect x="354.5" y="34" width="105.5" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="407.25" y="52.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">;</text>
<line x1="184.2" y1="80" x2="184.2" y2="65" stroke="var(--acc)" stroke-width="1.4" marker-end="url(#am-a)"/>
<text x="184.2" y="92" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5">rewound</text>
<rect x="480" y="34" width="140" height="28" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/><text x="550.0" y="52.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">checkpoint @ 1</text>
<text x="20" y="116" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">WHAT THE PARSER IS DOING</text>
<rect x="20" y="126" width="270" height="66" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/><text x="155.0" y="163.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">restore checkpoint</text>
<text x="350" y="116" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">CURRENT READING</text>
<rect x="350" y="126" width="270" height="66" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="485.0" y="156.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">size</text><text x="485.0" y="171.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">as before</text>
<line x1="292" y1="159" x2="348" y2="159" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#am-a)"/>
<rect x="20" y="226" width="600" height="26" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320.0" y="243" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11.5">cursor back to "&lt;", speculative diagnostics thrown away</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 342" xmlns="http://www.w3.org/2000/svg" role="img" aria-label='cursor back to "&lt;", speculative diagnostics thrown away'>
<defs><marker id="am-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="22" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">TOKENS</text>
<rect x="4" y="38" width="88" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="48" y="59.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">size</text>
<rect x="96" y="38" width="88" height="34" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="140" y="59.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">&lt;</text>
<rect x="188" y="38" width="88" height="34" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="232" y="59.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">limit</text>
<rect x="280" y="38" width="88" height="34" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="324" y="59.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">;</text>
<line x1="140" y1="92" x2="140" y2="75" stroke="var(--acc)" stroke-width="1.4" marker-end="url(#am-a)" />
<text x="140" y="106" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">rewound</text>
<rect x="228" y="4" width="140" height="28" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="298" y="22.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">checkpoint @ 1</text>
<text x="4" y="128" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">WHAT THE PARSER IS DOING</text>
<rect x="4" y="136" width="364" height="44" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="186" y="162.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">restore checkpoint</text>
<text x="4" y="208" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">CURRENT READING</text>
<rect x="4" y="216" width="364" height="56" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="186" y="240" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">size</text>
<text x="186" y="260" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">as before</text>
<line x1="186" y1="182" x2="186" y2="213" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#am-a)" />
<rect x="4" y="286" width="364" height="46" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="304.7" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">cursor back to "&lt;", speculative</text>
<text x="186" y="322.3" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">diagnostics thrown away</text>
</svg>
:::
:::step "Parse it as an ordinary comparison"
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="the second reading consumes the same tokens and succeeds">
<defs><marker id="am-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">TOKENS</text>
<rect x="20.0" y="34" width="105.5" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="72.75" y="52.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">size</text>
<rect x="131.5" y="34" width="105.5" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="184.25" y="52.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">&lt;</text>
<rect x="243.0" y="34" width="105.5" height="28" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="295.75" y="52.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">limit</text>
<rect x="354.5" y="34" width="105.5" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="407.25" y="52.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">;</text>
<line x1="407.2" y1="80" x2="407.2" y2="65" stroke="var(--acc)" stroke-width="1.4" marker-end="url(#am-a)"/>
<text x="407.2" y="92" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5">done</text>
<text x="20" y="116" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">WHAT THE PARSER IS DOING</text>
<rect x="20" y="126" width="270" height="66" rx="6" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.3"/><text x="155.0" y="163.0" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="12" font-weight="600">comparison()</text>
<text x="350" y="116" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">CURRENT READING</text>
<rect x="350" y="126" width="270" height="66" rx="6" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.3"/><text x="485.0" y="156.0" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="12" font-weight="600">size &lt; limit</text><text x="485.0" y="171.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">Binary(Lt)</text>
<line x1="292" y1="159" x2="348" y2="159" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#am-a)"/>
<rect x="20" y="226" width="600" height="26" rx="6" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1"/>
<text x="320.0" y="243" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="11.5">the second reading consumes the same tokens and succeeds</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 342" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="the second reading consumes the same tokens and succeeds">
<defs><marker id="am-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="22" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">TOKENS</text>
<rect x="4" y="38" width="88" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="48" y="59.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">size</text>
<rect x="96" y="38" width="88" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="140" y="59.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">&lt;</text>
<rect x="188" y="38" width="88" height="34" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="232" y="59.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">limit</text>
<rect x="280" y="38" width="88" height="34" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="324" y="59.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">;</text>
<line x1="324" y1="92" x2="324" y2="75" stroke="var(--acc)" stroke-width="1.4" marker-end="url(#am-a)" />
<text x="324" y="106" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">done</text>
<text x="4" y="128" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">WHAT THE PARSER IS DOING</text>
<rect x="4" y="136" width="364" height="44" rx="6" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.3" />
<text x="186" y="162.5" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="14" font-weight="600">comparison()</text>
<text x="4" y="208" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">CURRENT READING</text>
<rect x="4" y="216" width="364" height="56" rx="6" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.3" />
<text x="186" y="240" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="14" font-weight="600">size &lt; limit</text>
<text x="186" y="260" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">Binary(Lt)</text>
<line x1="186" y1="182" x2="186" y2="213" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#am-a)" />
<rect x="4" y="286" width="364" height="46" rx="6" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1" />
<text x="186" y="304.7" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="13">the second reading consumes</text>
<text x="186" y="322.3" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="13">the same tokens and succeeds</text>
</svg>
:::
:::

## Bounded backtracking

Pure LL(1) forbids backtracking; real parsers allow a *little*, behind a checkpoint and
rewind. The discipline: backtrack only across a bounded, local region, never the whole
input, or you reinvent exponential-time parsing.

A checkpoint has to capture *everything* a failed attempt could have changed. The cursor
is obvious. The diagnostics list is the one people forget, and then a successful parse
reports errors from a guess that was thrown away.

```rust filename="checkpoint.rs" highlight="3"
#[derive(Clone, Copy)]
struct Checkpoint {
    position: usize,
    diagnostics: usize,
}

fn checkpoint(&self) -> Checkpoint {
    Checkpoint { position: self.position, diagnostics: self.diagnostics.len() }
}

fn rewind(&mut self, to: Checkpoint) {
    self.position = to.position;
    self.diagnostics.truncate(to.diagnostics);
}
```

:::callout warn "Speculate without side effects"
Do not intern new symbols, allocate node ids you rely on, or print anything during an
attempt that may be rewound. If it cannot be undone, it does not belong in a guess.
:::

:::cards
:::card stack "Lookahead-k" "owns: local decisions"
- peek 2-3 tokens
- no state rollback
Cheap; handles most "which statement is this".
:::
:::card heap "Checkpoint + rewind" "owns: speculative parses"
- save/restore the cursor
- try, fail, retry
For genuine local ambiguity like type-vs-expression.
:::
:::

Plain lookahead goes further than people expect. Telling `name = value` from a bare
expression takes two tokens.

```rust filename="stmt.rs" highlight="2"
match (self.peek_kind(0), self.peek_kind(1)) {
    (TokenKind::Ident, TokenKind::Eq) => self.assignment(),
    _ => self.expression_statement(),
}
```

## Other parsing schools

Hand-written descent is not the only way to face ambiguity. Different algorithms make
different promises.

:::accordion 1 "PEG and packrat" "ordered choice" purple
:::decision First match wins
A parsing expression grammar tries alternatives in order, so it is never ambiguous by construction. The catch is that a badly ordered rule silently hides another one.
:::
:::decision Memoize
Packrat parsing caches each rule at each position, which buys linear time with memory. CPython moved to a PEG parser in version 3.9.
:::
:::

:::accordion 2 "GLR" "keep every possibility" green
:::decision Fork on conflict
A generalized LR parser follows all the readings at once and drops those that die. tree-sitter is built on this idea.
:::
:::decision Resolve at the end
If two readings survive, declared precedence picks one.
:::
:::

:::accordion 3 "LL(k) and LR(1) generators" "reject at build time" blue
:::decision Report conflicts
A generator tells you when the grammar needs more than it can give. That is a useful alarm, although it also flags some grammars that are perfectly unambiguous.
:::
:::

:::callout note "You cannot automate the check"
Whether an arbitrary context-free grammar is ambiguous is undecidable. No tool can certify
every grammar, so the habit of writing down your tie-breaking rules matters.
:::

:::aside 🦀 "Ferris' hot tip"
Before reaching for backtracking, ask whether the language *designer* can remove the
ambiguity. The turbofish exists precisely so the parser never has to guess.
:::

:::signals
:::signal Change the syntax
Turbofish, mandatory braces and keywords cost the user a few characters and remove the question for every reader, human or machine.
:::
:::signal State a rule
Nearest-else and max-munch cost nothing at run time. Document them.
:::
:::signal Look ahead
A fixed peek is predictable and cheap. Prefer it to guessing.
:::
:::signal Try and rewind
Keep the speculative region small, and make failure free of side effects.
:::
:::

:::details "Exercise: parse (a) and (a) => a"
Both start with `(`, `a`, `)`. A lambda is only certain at the arrow. You can scan forward
to the matching parenthesis and peek at the token after it, or parse the contents as an
expression and reinterpret it as a parameter list once you see `=>`. The first is easier to
reason about. The second reads each token once.
:::

:::quote "Tim Peters — The Zen of Python"
In the face of ambiguity, refuse the temptation to guess.
:::

A checkpointing parser does guess. What keeps it honest is that every guess is checked and
can be taken back completely.

## Takeaways

- Most ambiguity is resolved by a written rule (nearest-else, max-munch).
- The less-than problem is real; syntax or bounded lookahead beats type-directed parsing.
- Allow backtracking only locally, behind explicit checkpoints.

:::icon-cards accent
book | Write the rule | A tie-break is part of the language, so put it in the reference.
terminal | Peek first | Two tokens of lookahead settle most statements.
clock | Bound the guess | Backtrack over a few tokens, never the file.
star | Design it out | The cheapest ambiguity is the one that cannot be typed.
:::

Next: [resilient, incremental parsing](/writing/crafting-a-parser-resilient-incremental).
