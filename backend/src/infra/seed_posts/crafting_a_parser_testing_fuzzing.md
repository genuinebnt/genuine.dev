A parser is a function from bytes to trees, which makes it one of the most *testable*
things you'll ever write — and one of the easiest to crash with input you didn't imagine.
This finale is about proving the parser works and that it never panics.

This wraps [Crafting a parser in Rust](/writing/crafting-a-parser-lexer).

:::meta-pills
Series | Crafting a parser in Rust
Part | 8 of 8
Tools | insta, proptest, cargo-fuzz
You get | confidence, and a crash-proof front end
:::

A parser is pure: no network, no clock, no database. The same bytes always give the same
tree. That removes most of the reasons tests are slow or flaky, and leaves only the
interesting problem: the input space is every string there is.

:::diagram "Four nets: the wider the input space, the weaker the question you can ask"
<svg viewBox="0 0 640 280" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Four layers of parser tests, from exact examples to random bytes, and what each one checks">
<defs><marker id="tff-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="140.0" y="34" width="180" height="44" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/><text x="230.0" y="53.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">snapshot tests</text><text x="230.0" y="68.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">is THIS tree right?</text>
<rect x="100.0" y="88" width="260" height="44" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="230.0" y="107.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">error-case tests</text><text x="230.0" y="122.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">is the message right?</text>
<rect x="60.0" y="142" width="340" height="44" rx="6" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.3"/><text x="230.0" y="161.0" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="12" font-weight="600">property tests</text><text x="230.0" y="176.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">does the rule always hold?</text>
<rect x="20.0" y="196" width="420" height="44" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.3"/><text x="230.0" y="215.0" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="600">fuzzing</text><text x="230.0" y="230.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">does it ever die?</text>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">FEW, EXACT INPUTS</text>
<text x="230" y="266" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">MANY, ARBITRARY INPUTS</text>
<line x1="465" y1="40" x2="465" y2="236" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tff-a)"/>
<text x="480" y="66" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">precise oracle</text>
<text x="480" y="82" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">you chose it</text>
<text x="480" y="214" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">weak oracle</text>
<text x="480" y="230" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">huge reach</text>
</svg>
:::

The word *oracle* in that figure means whatever tells a test that the output is right. A
hand-picked example has a sharp oracle and covers one input. "It does not crash" is a
blunt oracle that covers millions. You want both ends and the middle.

## Snapshot tests

Don't hand-write expected ASTs; that is how tests rot. Pretty-print the tree and
**snapshot** it. The first run records the output; later runs diff against it, and you
review changes deliberately.

```rust filename="tests.rs" highlight="3"
#[test]
fn parses_precedence() {
    insta::assert_debug_snapshot!(parse("1 + 2 * 3"));
    // recorded once; regressions show up as a diff
}
```

With `insta`, a changed result is written beside the old one as a pending snapshot, and
`cargo insta review` shows the difference and asks you to accept or reject it. The
accepted files live in the repository, so a reviewer sees how a change to the parser
changed its output.

A compact printed form makes those diffs readable. Debug output of a nested enum with
spans runs to dozens of lines for a tiny expression. An S-expression fits on one.

```rust filename="sexpr.rs" highlight="5"
fn sexpr(expr: &Expr) -> String {
    match expr {
        Expr::Number(n) => n.to_string(),
        Expr::Name(name) => name.clone(),
        Expr::Binary { op, lhs, rhs } => format!("({op} {} {})", sexpr(lhs), sexpr(rhs)),
        Expr::Error => "<error>".to_owned(),
    }
}
```

:::tabs
:::tab "Precedence"
:::concept rust "Shape of the tree"
One plus two times three must print with the multiplication nested inside the addition. One snapshot per operator pair that could go wrong.
:::
:::
:::tab "Errors"
:::concept perf "The message and the span"
Snapshot the rendered diagnostics for broken programs. A recovery change that doubles the number of messages shows up at once.
:::
:::
:::tab "Corpus"
:::concept dist "Whole files"
Keep a folder of real programs and snapshot each one. insta has a glob macro that runs one assertion for every file in a directory.
:::
:::
:::

:::callout warn "A snapshot records what happened, not what is right"
The first run accepts whatever the parser did, bugs included. Read a new snapshot as
carefully as you would read a hand-written expectation.
:::

:::signals
:::signal One behaviour each
A test named after a rule, such as parses else with nearest if, tells you what broke before you open the file.
:::
:::signal Test the rejects
For every construct, include the almost-right version and check that it produces a diagnostic.
:::
:::signal Skip the spans sometimes
If every snapshot carries offsets, one added space rewrites all of them. Keep a few span tests and print the rest without.
:::
:::

## Round-trip and property tests

Two invariants catch a huge class of bugs:

:::cards
:::card ring "Lossless round-trip" "owns: fidelity"
- print(parse(src)) equals src
- only for lossless trees
Proves no token was dropped.
:::
:::card stack "Idempotent reformat" "owns: stability"
- formatting twice equals formatting once
- works for ASTs too
Proves the printer and parser agree.
:::
:::

A property test states the rule once and lets the library invent the inputs. When one
fails, `proptest` shrinks it to a small example before showing it to you.

```rust filename="properties.rs" highlight="4,5"
proptest! {
    #[test]
    fn printing_is_lossless(src in "\\PC*") {
        let tree = parse(&src);
        prop_assert_eq!(tree.to_string(), src);
    }
}
```

That regular expression asks for strings of printable characters, which are almost never
valid programs. That is fine for a lossless tree, which has to reproduce garbage too. For
an AST printer, generate *trees* instead, print them, and check that parsing gives the same
tree back.

:::math
\text{parse}(\text{print}(t)) = t
:::

:::details "Generating random trees without blowing the stack"
Build the generator recursively with a depth limit. In `proptest` that is
`prop_recursive`: you give it the leaf cases, such as numbers and names, then a function
that wraps smaller expressions into bigger ones, along with limits on depth and size.

Watch the printer while you do this. It has to add parentheses whenever a child binds more
loosely than its parent, and this property is the quickest way to find the case you forgot.
:::

:::accordion 1 "Differential testing" "two implementations, one answer" teal open
:::decision Compare with a reference
If your language already has a parser, feed both the same input and compare. Any disagreement is a bug in one of them or a hole in the specification.
:::
:::decision Compare with yourself
An incremental parser must agree with a full parse. A rewritten Pratt loop must agree with the old precedence functions.
:::
:::

:::accordion 2 "Metamorphic testing" "change the input, predict the change" purple
:::decision Add trivia
Inserting spaces or comments between tokens must not change the AST.
:::
:::decision Add parentheses
Wrapping an expression in parentheses must not change its meaning.
:::
:::

## Fuzzing for panics

The contract from [part one](/writing/crafting-a-parser-lexer) was "never panic on bad
input." Prove it: throw random bytes at the parser and assert it always returns,
diagnostics and all.

```rust filename="fuzz_target.rs" highlight="2"
fuzz_target!(|data: &[u8]| {
    if let Ok(src) = std::str::from_utf8(data) {
        let _ = parse(src); // must return — any panic is a bug
    }
});
```

`cargo-fuzz` drives this with libFuzzer. It is not blind randomness: the build is
instrumented to report which branches each input reaches, and inputs that reach something
new are kept and mutated further. That is how it works its way from noise to nearly valid
programs.

:::diagram-sequence
:::step "Start from inputs that already make sense"
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="seed the corpus with snapshot inputs: valid, varied programs">
<defs><marker id="tf-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">THE COVERAGE-GUIDED LOOP</text>
<rect x="20" y="40" width="120" height="48" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/><text x="80.0" y="61.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">corpus</text><text x="80.0" y="76.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">real programs</text>
<rect x="180" y="40" width="120" height="48" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="240.0" y="61.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">mutate</text><text x="240.0" y="76.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">flip, splice</text>
<rect x="340" y="40" width="120" height="48" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="400.0" y="61.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">parse</text><text x="400.0" y="76.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">your code</text>
<rect x="500" y="40" width="120" height="48" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="560.0" y="61.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">coverage</text><text x="560.0" y="76.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">new edges?</text>
<line x1="142" y1="64" x2="178" y2="64" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)"/>
<line x1="302" y1="64" x2="338" y2="64" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)"/>
<line x1="462" y1="64" x2="498" y2="64" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)"/>
<line x1="560" y1="88" x2="560" y2="112" stroke="var(--dim)" stroke-width="1.3"/>
<line x1="560" y1="112" x2="80" y2="112" stroke="var(--dim)" stroke-width="1.3"/>
<line x1="80" y1="112" x2="80" y2="90" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)"/>
<text x="232" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">interesting inputs go back into the corpus</text>
<text x="20" y="154" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">WHEN THE PARSER DIES</text>
<rect x="20" y="162" width="440" height="44" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/><text x="240.0" y="188.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">no crash yet</text>
<rect x="20" y="226" width="600" height="26" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320.0" y="243" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11.5">seed the corpus with snapshot inputs: valid, varied programs</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 358" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="seed the corpus with snapshot inputs: valid, varied programs">
<defs><marker id="tf-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="16" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">THE COVERAGE-GUIDED LOOP</text>
<rect x="4" y="26" width="150" height="50" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="79" y="47" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">corpus</text>
<text x="79" y="65" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">real programs</text>
<rect x="218" y="26" width="150" height="50" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="293" y="47" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">mutate</text>
<text x="293" y="65" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">flip, splice</text>
<rect x="218" y="112" width="150" height="50" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="293" y="133" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">parse</text>
<text x="293" y="151" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">your code</text>
<rect x="4" y="112" width="150" height="50" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="79" y="133" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">coverage</text>
<text x="79" y="151" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">new edges?</text>
<line x1="154" y1="51" x2="215" y2="51" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)" />
<line x1="293" y1="76" x2="293" y2="109" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)" />
<line x1="218" y1="137" x2="157" y2="137" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)" />
<line x1="79" y1="112" x2="79" y2="79" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)" />
<text x="4" y="182" fill="var(--dim)" font-family="var(--mono)" font-size="13">interesting inputs go</text>
<text x="4" y="199.6" fill="var(--dim)" font-family="var(--mono)" font-size="13">back into the corpus</text>
<text x="4" y="230" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">WHEN THE PARSER DIES</text>
<rect x="4" y="238" width="364" height="50" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="186" y="267.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">no crash yet</text>
<rect x="4" y="302" width="364" height="46" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="320.7" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">seed the corpus with snapshot</text>
<text x="186" y="338.3" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">inputs: valid, varied programs</text>
</svg>
:::
:::step "Mutate"
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="take one input and damage it: cut, duplicate, flip a byte">
<defs><marker id="tf-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">THE COVERAGE-GUIDED LOOP</text>
<rect x="20" y="40" width="120" height="48" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="80.0" y="61.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">corpus</text><text x="80.0" y="76.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">real programs</text>
<rect x="180" y="40" width="120" height="48" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/><text x="240.0" y="61.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">mutate</text><text x="240.0" y="76.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">flip, splice</text>
<rect x="340" y="40" width="120" height="48" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="400.0" y="61.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">parse</text><text x="400.0" y="76.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">your code</text>
<rect x="500" y="40" width="120" height="48" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="560.0" y="61.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">coverage</text><text x="560.0" y="76.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">new edges?</text>
<line x1="142" y1="64" x2="178" y2="64" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)"/>
<line x1="302" y1="64" x2="338" y2="64" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)"/>
<line x1="462" y1="64" x2="498" y2="64" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)"/>
<line x1="560" y1="88" x2="560" y2="112" stroke="var(--dim)" stroke-width="1.3"/>
<line x1="560" y1="112" x2="80" y2="112" stroke="var(--dim)" stroke-width="1.3"/>
<line x1="80" y1="112" x2="80" y2="90" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)"/>
<text x="232" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">interesting inputs go back into the corpus</text>
<text x="20" y="154" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">WHEN THE PARSER DIES</text>
<rect x="20" y="162" width="440" height="44" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/><text x="240.0" y="188.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">no crash yet</text>
<rect x="20" y="226" width="600" height="26" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320.0" y="243" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11.5">take one input and damage it: cut, duplicate, flip a byte</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 358" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="take one input and damage it: cut, duplicate, flip a byte">
<defs><marker id="tf-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="16" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">THE COVERAGE-GUIDED LOOP</text>
<rect x="4" y="26" width="150" height="50" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="79" y="47" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">corpus</text>
<text x="79" y="65" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">real programs</text>
<rect x="218" y="26" width="150" height="50" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="293" y="47" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">mutate</text>
<text x="293" y="65" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">flip, splice</text>
<rect x="218" y="112" width="150" height="50" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="293" y="133" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">parse</text>
<text x="293" y="151" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">your code</text>
<rect x="4" y="112" width="150" height="50" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="79" y="133" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">coverage</text>
<text x="79" y="151" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">new edges?</text>
<line x1="154" y1="51" x2="215" y2="51" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)" />
<line x1="293" y1="76" x2="293" y2="109" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)" />
<line x1="218" y1="137" x2="157" y2="137" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)" />
<line x1="79" y1="112" x2="79" y2="79" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)" />
<text x="4" y="182" fill="var(--dim)" font-family="var(--mono)" font-size="13">interesting inputs go</text>
<text x="4" y="199.6" fill="var(--dim)" font-family="var(--mono)" font-size="13">back into the corpus</text>
<text x="4" y="230" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">WHEN THE PARSER DIES</text>
<rect x="4" y="238" width="364" height="50" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="186" y="267.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">no crash yet</text>
<rect x="4" y="302" width="364" height="46" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="320.7" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">take one input and damage it:</text>
<text x="186" y="338.3" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">cut, duplicate, flip a byte</text>
</svg>
:::
:::step "Run the parser on the mutant"
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="the only assertion: parse() returns">
<defs><marker id="tf-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">THE COVERAGE-GUIDED LOOP</text>
<rect x="20" y="40" width="120" height="48" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="80.0" y="61.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">corpus</text><text x="80.0" y="76.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">real programs</text>
<rect x="180" y="40" width="120" height="48" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="240.0" y="61.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">mutate</text><text x="240.0" y="76.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">flip, splice</text>
<rect x="340" y="40" width="120" height="48" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/><text x="400.0" y="61.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">parse</text><text x="400.0" y="76.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">your code</text>
<rect x="500" y="40" width="120" height="48" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="560.0" y="61.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">coverage</text><text x="560.0" y="76.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">new edges?</text>
<line x1="142" y1="64" x2="178" y2="64" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)"/>
<line x1="302" y1="64" x2="338" y2="64" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)"/>
<line x1="462" y1="64" x2="498" y2="64" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)"/>
<line x1="560" y1="88" x2="560" y2="112" stroke="var(--dim)" stroke-width="1.3"/>
<line x1="560" y1="112" x2="80" y2="112" stroke="var(--dim)" stroke-width="1.3"/>
<line x1="80" y1="112" x2="80" y2="90" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)"/>
<text x="232" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">interesting inputs go back into the corpus</text>
<text x="20" y="154" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">WHEN THE PARSER DIES</text>
<rect x="20" y="162" width="440" height="44" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/><text x="240.0" y="188.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">no crash yet</text>
<rect x="20" y="226" width="600" height="26" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320.0" y="243" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11.5">the only assertion: parse() returns</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 358" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="the only assertion: parse() returns">
<defs><marker id="tf-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="16" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">THE COVERAGE-GUIDED LOOP</text>
<rect x="4" y="26" width="150" height="50" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="79" y="47" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">corpus</text>
<text x="79" y="65" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">real programs</text>
<rect x="218" y="26" width="150" height="50" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="293" y="47" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">mutate</text>
<text x="293" y="65" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">flip, splice</text>
<rect x="218" y="112" width="150" height="50" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="293" y="133" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">parse</text>
<text x="293" y="151" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">your code</text>
<rect x="4" y="112" width="150" height="50" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="79" y="133" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">coverage</text>
<text x="79" y="151" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">new edges?</text>
<line x1="154" y1="51" x2="215" y2="51" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)" />
<line x1="293" y1="76" x2="293" y2="109" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)" />
<line x1="218" y1="137" x2="157" y2="137" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)" />
<line x1="79" y1="112" x2="79" y2="79" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)" />
<text x="4" y="182" fill="var(--dim)" font-family="var(--mono)" font-size="13">interesting inputs go</text>
<text x="4" y="199.6" fill="var(--dim)" font-family="var(--mono)" font-size="13">back into the corpus</text>
<text x="4" y="230" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">WHEN THE PARSER DIES</text>
<rect x="4" y="238" width="364" height="50" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="186" y="267.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">no crash yet</text>
<rect x="4" y="302" width="364" height="46" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="329.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">the only assertion: parse() returns</text>
</svg>
:::
:::step "Coverage decides what is worth keeping"
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="an input that reaches new code is saved and mutated further">
<defs><marker id="tf-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">THE COVERAGE-GUIDED LOOP</text>
<rect x="20" y="40" width="120" height="48" rx="6" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.3"/><text x="80.0" y="61.0" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="12" font-weight="600">corpus</text><text x="80.0" y="76.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">one more input</text>
<rect x="180" y="40" width="120" height="48" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="240.0" y="61.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">mutate</text><text x="240.0" y="76.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">flip, splice</text>
<rect x="340" y="40" width="120" height="48" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="400.0" y="61.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">parse</text><text x="400.0" y="76.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">your code</text>
<rect x="500" y="40" width="120" height="48" rx="6" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.3"/><text x="560.0" y="61.0" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="12" font-weight="600">coverage</text><text x="560.0" y="76.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">new edges?</text>
<line x1="142" y1="64" x2="178" y2="64" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)"/>
<line x1="302" y1="64" x2="338" y2="64" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)"/>
<line x1="462" y1="64" x2="498" y2="64" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)"/>
<line x1="560" y1="88" x2="560" y2="112" stroke="var(--dim)" stroke-width="1.3"/>
<line x1="560" y1="112" x2="80" y2="112" stroke="var(--dim)" stroke-width="1.3"/>
<line x1="80" y1="112" x2="80" y2="90" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)"/>
<text x="232" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">interesting inputs go back into the corpus</text>
<text x="20" y="154" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">WHEN THE PARSER DIES</text>
<rect x="20" y="162" width="440" height="44" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/><text x="240.0" y="188.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">no crash yet</text>
<rect x="20" y="226" width="600" height="26" rx="6" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1"/>
<text x="320.0" y="243" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="11.5">an input that reaches new code is saved and mutated further</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 358" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="an input that reaches new code is saved and mutated further">
<defs><marker id="tf-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="16" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">THE COVERAGE-GUIDED LOOP</text>
<rect x="4" y="26" width="150" height="50" rx="6" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.3" />
<text x="79" y="47" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="14" font-weight="600">corpus</text>
<text x="79" y="65" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">one more input</text>
<rect x="218" y="26" width="150" height="50" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="293" y="47" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">mutate</text>
<text x="293" y="65" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">flip, splice</text>
<rect x="218" y="112" width="150" height="50" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="293" y="133" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">parse</text>
<text x="293" y="151" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">your code</text>
<rect x="4" y="112" width="150" height="50" rx="6" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.3" />
<text x="79" y="133" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="14" font-weight="600">coverage</text>
<text x="79" y="151" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">new edges?</text>
<line x1="154" y1="51" x2="215" y2="51" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)" />
<line x1="293" y1="76" x2="293" y2="109" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)" />
<line x1="218" y1="137" x2="157" y2="137" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)" />
<line x1="79" y1="112" x2="79" y2="79" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)" />
<text x="4" y="182" fill="var(--dim)" font-family="var(--mono)" font-size="13">interesting inputs go</text>
<text x="4" y="199.6" fill="var(--dim)" font-family="var(--mono)" font-size="13">back into the corpus</text>
<text x="4" y="230" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">WHEN THE PARSER DIES</text>
<rect x="4" y="238" width="364" height="50" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="186" y="267.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">no crash yet</text>
<rect x="4" y="302" width="364" height="46" rx="6" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1" />
<text x="186" y="320.7" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="13">an input that reaches new code</text>
<text x="186" y="338.3" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="13">is saved and mutated further</text>
</svg>
:::
:::step "A crash becomes a file on disk"
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="a panic, abort or timeout stops the run and saves the input">
<defs><marker id="tf-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">THE COVERAGE-GUIDED LOOP</text>
<rect x="20" y="40" width="120" height="48" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="80.0" y="61.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">corpus</text><text x="80.0" y="76.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">growing</text>
<rect x="180" y="40" width="120" height="48" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="240.0" y="61.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">mutate</text><text x="240.0" y="76.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">flip, splice</text>
<rect x="340" y="40" width="120" height="48" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.3"/><text x="400.0" y="61.0" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="600">parse</text><text x="400.0" y="76.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">your code</text>
<rect x="500" y="40" width="120" height="48" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="560.0" y="61.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">coverage</text><text x="560.0" y="76.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">new edges?</text>
<line x1="142" y1="64" x2="178" y2="64" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)"/>
<line x1="302" y1="64" x2="338" y2="64" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)"/>
<line x1="462" y1="64" x2="498" y2="64" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)"/>
<line x1="560" y1="88" x2="560" y2="112" stroke="var(--dim)" stroke-width="1.3"/>
<line x1="560" y1="112" x2="80" y2="112" stroke="var(--dim)" stroke-width="1.3"/>
<line x1="80" y1="112" x2="80" y2="90" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)"/>
<text x="232" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">interesting inputs go back into the corpus</text>
<text x="20" y="154" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">WHEN THE PARSER DIES</text>
<rect x="340" y="162" width="120" height="44" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.3"/><text x="400.0" y="181.0" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="600">artifact</text><text x="400.0" y="196.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">the bad bytes</text>
<rect x="180" y="162" width="120" height="44" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="240.0" y="181.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">minimize</text><text x="240.0" y="196.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">cargo fuzz tmin</text>
<rect x="20" y="162" width="120" height="44" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/><text x="80.0" y="181.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">#[test]</text><text x="80.0" y="196.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">kept forever</text>
<line x1="400" y1="90" x2="400" y2="160" stroke="var(--warn)" stroke-width="1.4" stroke-dasharray="4 4" marker-end="url(#tf-a)"/>
<line x1="338" y1="184" x2="302" y2="184" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)"/>
<line x1="178" y1="184" x2="142" y2="184" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)"/>
<rect x="20" y="226" width="600" height="26" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1"/>
<text x="320.0" y="243" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="11.5">a panic, abort or timeout stops the run and saves the input</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 358" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="a panic, abort or timeout stops the run and saves the input">
<defs><marker id="tf-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="16" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">THE COVERAGE-GUIDED LOOP</text>
<rect x="4" y="26" width="150" height="50" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="79" y="47" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">corpus</text>
<text x="79" y="65" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">growing</text>
<rect x="218" y="26" width="150" height="50" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="293" y="47" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">mutate</text>
<text x="293" y="65" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">flip, splice</text>
<rect x="218" y="112" width="150" height="50" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.3" />
<text x="293" y="133" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="600">parse</text>
<text x="293" y="151" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">your code</text>
<rect x="4" y="112" width="150" height="50" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="79" y="133" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">coverage</text>
<text x="79" y="151" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">new edges?</text>
<line x1="154" y1="51" x2="215" y2="51" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)" />
<line x1="293" y1="76" x2="293" y2="109" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)" />
<line x1="218" y1="137" x2="157" y2="137" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)" />
<line x1="79" y1="112" x2="79" y2="79" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)" />
<text x="4" y="182" fill="var(--dim)" font-family="var(--mono)" font-size="13">interesting inputs go</text>
<text x="4" y="199.6" fill="var(--dim)" font-family="var(--mono)" font-size="13">back into the corpus</text>
<text x="4" y="230" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">WHEN THE PARSER DIES</text>
<rect x="262" y="238" width="106" height="50" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.3" />
<text x="315" y="259" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="600">artifact</text>
<text x="315" y="277" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">the bad bytes</text>
<rect x="125" y="238" width="122" height="50" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="186" y="259" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">minimize</text>
<text x="186" y="277" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">cargo fuzz tmin</text>
<rect x="4" y="238" width="106" height="50" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="57" y="259" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">#[test]</text>
<text x="57" y="277" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">kept forever</text>
<line x1="313" y1="162" x2="313" y2="235" stroke="var(--warn)" stroke-width="1.4" stroke-dasharray="4 4" marker-end="url(#tf-a)" />
<line x1="262" y1="263" x2="250" y2="263" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)" />
<line x1="125" y1="263" x2="113" y2="263" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)" />
<rect x="4" y="302" width="364" height="46" rx="6" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1" />
<text x="186" y="320.7" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13">a panic, abort or timeout stops</text>
<text x="186" y="338.3" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13">the run and saves the input</text>
</svg>
:::
:::step "Minimize, fix, and pin it with a regression test"
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="shrink it, fix the bug, keep the small input as a test">
<defs><marker id="tf-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">THE COVERAGE-GUIDED LOOP</text>
<rect x="20" y="40" width="120" height="48" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="80.0" y="61.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">corpus</text><text x="80.0" y="76.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">growing</text>
<rect x="180" y="40" width="120" height="48" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="240.0" y="61.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">mutate</text><text x="240.0" y="76.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">flip, splice</text>
<rect x="340" y="40" width="120" height="48" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="400.0" y="61.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">parse</text><text x="400.0" y="76.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">your code</text>
<rect x="500" y="40" width="120" height="48" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="560.0" y="61.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">coverage</text><text x="560.0" y="76.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">new edges?</text>
<line x1="142" y1="64" x2="178" y2="64" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)"/>
<line x1="302" y1="64" x2="338" y2="64" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)"/>
<line x1="462" y1="64" x2="498" y2="64" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)"/>
<line x1="560" y1="88" x2="560" y2="112" stroke="var(--dim)" stroke-width="1.3"/>
<line x1="560" y1="112" x2="80" y2="112" stroke="var(--dim)" stroke-width="1.3"/>
<line x1="80" y1="112" x2="80" y2="90" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)"/>
<text x="232" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">interesting inputs go back into the corpus</text>
<text x="20" y="154" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">WHEN THE PARSER DIES</text>
<rect x="340" y="162" width="120" height="44" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/><text x="400.0" y="181.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">artifact</text><text x="400.0" y="196.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">the bad bytes</text>
<rect x="180" y="162" width="120" height="44" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/><text x="240.0" y="181.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">minimize</text><text x="240.0" y="196.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">cargo fuzz tmin</text>
<rect x="20" y="162" width="120" height="44" rx="6" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.3"/><text x="80.0" y="181.0" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="12" font-weight="600">#[test]</text><text x="80.0" y="196.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">kept forever</text>
<line x1="400" y1="90" x2="400" y2="160" stroke="var(--warn)" stroke-width="1.4" stroke-dasharray="4 4" marker-end="url(#tf-a)"/>
<line x1="338" y1="184" x2="302" y2="184" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)"/>
<line x1="178" y1="184" x2="142" y2="184" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)"/>
<rect x="20" y="226" width="600" height="26" rx="6" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1"/>
<text x="320.0" y="243" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="11.5">shrink it, fix the bug, keep the small input as a test</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 358" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="shrink it, fix the bug, keep the small input as a test">
<defs><marker id="tf-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="16" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">THE COVERAGE-GUIDED LOOP</text>
<rect x="4" y="26" width="150" height="50" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="79" y="47" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">corpus</text>
<text x="79" y="65" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">growing</text>
<rect x="218" y="26" width="150" height="50" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="293" y="47" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">mutate</text>
<text x="293" y="65" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">flip, splice</text>
<rect x="218" y="112" width="150" height="50" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="293" y="133" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">parse</text>
<text x="293" y="151" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">your code</text>
<rect x="4" y="112" width="150" height="50" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="79" y="133" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">coverage</text>
<text x="79" y="151" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">new edges?</text>
<line x1="154" y1="51" x2="215" y2="51" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)" />
<line x1="293" y1="76" x2="293" y2="109" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)" />
<line x1="218" y1="137" x2="157" y2="137" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)" />
<line x1="79" y1="112" x2="79" y2="79" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)" />
<text x="4" y="182" fill="var(--dim)" font-family="var(--mono)" font-size="13">interesting inputs go</text>
<text x="4" y="199.6" fill="var(--dim)" font-family="var(--mono)" font-size="13">back into the corpus</text>
<text x="4" y="230" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600" letter-spacing="1.2">WHEN THE PARSER DIES</text>
<rect x="262" y="238" width="106" height="50" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="315" y="259" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">artifact</text>
<text x="315" y="277" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">the bad bytes</text>
<rect x="125" y="238" width="122" height="50" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="186" y="259" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">minimize</text>
<text x="186" y="277" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">cargo fuzz tmin</text>
<rect x="4" y="238" width="106" height="50" rx="6" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.3" />
<text x="57" y="259" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="14" font-weight="600">#[test]</text>
<text x="57" y="277" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">kept forever</text>
<line x1="313" y1="162" x2="313" y2="235" stroke="var(--warn)" stroke-width="1.4" stroke-dasharray="4 4" marker-end="url(#tf-a)" />
<line x1="262" y1="263" x2="250" y2="263" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)" />
<line x1="125" y1="263" x2="113" y2="263" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#tf-a)" />
<rect x="4" y="302" width="364" height="46" rx="6" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1" />
<text x="186" y="320.7" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="13">shrink it, fix the bug, keep</text>
<text x="186" y="338.3" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="13">the small input as a test</text>
</svg>
:::
:::

```bash filename="terminal"
cargo install cargo-fuzz
cargo fuzz init
cargo fuzz add parse
cargo +nightly fuzz run parse -- -max_len=4096 -timeout=5
```

:::callout ⚠ "Fuzzing finds what you didn't imagine"
Deeply nested parens that overflow the stack, multi-byte UTF-8 split across a span, a
lone bracket — fuzzers find these in seconds. Cap recursion depth and treat every panic
the fuzzer surfaces as a real bug.
:::

:::matrix
| What the fuzzer reports | Typical cause | Fix |
|---|---|---|
| index out of bounds | peeking past the last token | return an end-of-file token forever |
| byte index is not a char boundary | slicing inside a multi-byte character | build spans from `char_indices` |
| stack overflow | unbounded recursion | a depth limit |
| timeout | a loop that consumes nothing | a progress guard |
| subtract with overflow | span arithmetic on empty input | checked or saturating maths |
:::

A stack overflow deserves special care. In Rust it is not a panic you can catch with
`catch_unwind`: the process aborts. The only defence is to stop recursing first.

```rust filename="depth.rs" highlight="4,5,6"
const MAX_DEPTH: u32 = 256;

fn expression(&mut self) -> Expr {
    if self.depth >= MAX_DEPTH {
        return self.too_deep(); // reports, and consumes a token
    }
    self.depth += 1;
    let expr = self.expression_inner();
    self.depth -= 1;
    expr
}
```

:::callout danger "Recursion hides in other places"
Printing, dropping and visiting a deep tree recurse too. A limit in the parser protects
all of them, because no deeper tree can be built.
:::

:::callout tip "Stronger than not crashing"
Put your invariants inside the fuzz target. Assert that every span lies inside the source,
that children sit inside their parents, and that a lossless tree prints back the input.
The fuzzer then searches for violations of all of them.
:::

:::details "Structure-aware fuzzing"
Random bytes mostly exercise the lexer and the first few rules. The `arbitrary` crate lets
a fuzz target ask for a typed value, such as a list of tokens or a small syntax tree, built
from the fuzzer's bytes. Print that to text and parse it, and far more of the runs reach
the deep rules. A dictionary file of keywords and operators, passed with `-dict=`, is a
cheaper step in the same direction.
:::

:::aside 🦀 "Ferris' hot tip"
Seed the fuzzer's corpus with your snapshot-test inputs. It explores far faster when it
starts from real, structurally-valid programs.
:::

:::mermaid
flowchart LR
  P[Pull request] --> U[Snapshots and properties]
  U --> R[Replay the fuzz corpus]
  R --> M[Merge]
  M --> N[Long fuzz run on a schedule]
  N -->|new crash| T[Add a regression test]
  T --> P
:::

:::grid
:::gitem Every commit
Snapshots, error cases and a modest number of property cases.
:::
:::gitem Every pull request
Replay the saved corpus so old crashes cannot return.
:::
:::gitem On a schedule
Long fuzzing runs, with the corpus saved between them.
:::
:::gitem After each crash
Minimize, fix, and commit the input as a test.
:::
:::

:::quote "Edsger W. Dijkstra"
Program testing can be used to show the presence of bugs, but never to show their absence!
:::

Fuzzing does not escape that. A week without a crash is evidence, not proof. It is still
far more evidence than the inputs you would have thought of yourself.

## The series, one line each

:::timeline
1 The [lexer](/writing/crafting-a-parser-lexer) turns characters into spanned tokens.
2 [Recursive descent](/writing/crafting-a-parser-recursive-descent) maps grammar rules to functions.
3 The [AST](/writing/crafting-a-parser-ast) stays purely syntactic, with spans and ids.
4 [Pratt parsing](/writing/crafting-a-parser-pratt) handles precedence with one loop.
5 [Error recovery](/writing/crafting-a-parser-error-recovery) keeps parsing past mistakes.
6 [Ambiguity](/writing/crafting-a-parser-ambiguity) is resolved by rules and bounded lookahead.
7 [Resilient parsing](/writing/crafting-a-parser-resilient-incremental) survives every keystroke.
:::

## Takeaways

- Snapshot the tree; never hand-maintain expected ASTs.
- Round-trip and idempotence properties catch dropped tokens and printer drift.
- Fuzz to enforce never-panic — and cap recursion depth.

:::icon-cards accent
book | Examples | Snapshots pin down the trees you care about.
layers | Laws | Properties check rules across inputs you did not write.
shield | Attack | The fuzzer hunts for the input that kills the process.
flag | Memory | Every crash becomes a permanent test.
:::

That's a parser, end to end. Build the batch version first; everything else is an upgrade
you add when the use case demands it.
