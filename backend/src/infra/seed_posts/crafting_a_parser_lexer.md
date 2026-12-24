A parser is only as good as the tokens it is fed. Before any grammar rule runs, a
**lexer** (or scanner) turns a flat stream of characters into a stream of *tokens* —
the atoms the parser actually reasons about. Get the token shape right and the rest
of the front-end falls into place; get it wrong and every later stage pays interest.

This is part one of [Crafting a parser in Rust](/writing/crafting-a-parser-recursive-descent).

:::meta-pills
Series | Crafting a parser in Rust
Part | 1 of 8
Stage | lexing
Language | Rust
:::

:::diagram "Where this part sits in the front end"
<svg viewBox="0 0 640 170" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The front end pipeline with this part highlighted">
<defs><marker id="cpl-pipe-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<g opacity=".45">
<rect x="10" y="12" width="108" height="46" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="64" y="32" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">source</text>
<text x="64" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">characters</text>
</g>
<rect x="138" y="12" width="108" height="46" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="192" y="32" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">lexer</text>
<text x="192" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">part 1</text>
<path d="M118 35 L137 35" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#cpl-pipe-a)"/>
<rect x="266" y="12" width="108" height="46" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="320" y="32" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">parser</text>
<text x="320" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">parts 2 and 4</text>
<path d="M246 35 L265 35" fill="none" stroke="var(--line)" stroke-width="1.3" marker-end="url(#cpl-pipe-a)"/>
<rect x="394" y="12" width="108" height="46" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="448" y="32" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">AST</text>
<text x="448" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">part 3</text>
<path d="M374 35 L393 35" fill="none" stroke="var(--line)" stroke-width="1.3" marker-end="url(#cpl-pipe-a)"/>
<g opacity=".45">
<rect x="522" y="12" width="108" height="46" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="576" y="32" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">later passes</text>
<text x="576" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">names, types</text>
</g>
<path d="M502 35 L521 35" fill="none" stroke="var(--line)" stroke-width="1.3" marker-end="url(#cpl-pipe-a)"/>
<rect x="10" y="76" width="74" height="40" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="47" y="93" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">lexer</text>
<text x="47" y="108" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">part 1</text>
<g opacity=".45">
<rect x="88" y="76" width="74" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="125" y="93" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">descent</text>
<text x="125" y="108" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">part 2</text>
</g>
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
<text x="320" y="154" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">The lexer is the only stage that ever looks at raw characters.</text>
</svg>
:::

The question for this part is narrow: what should come out of the lexer so that the
parser, the error printer and, later, an editor can all work from it? Everything below
follows from the answer.

:::section the shape of a token
:::

## What a token is

A token is a small, classified slice of source: a kind plus the *span* it came from.
Keeping the span — not a copied string — is the single most important decision in the
whole series, because every diagnostic you ever print needs to point back at real source.

```rust filename="token.rs" highlight="4"
pub struct Token {
    pub kind: TokenKind,
    pub span: Span, // a byte range into the source, never an owned String
}

pub struct Span { pub start: u32, pub end: u32 }
```

The kind is a plain enum. It carries no text, which keeps it `Copy` and makes comparing
two kinds a cheap integer check in the parser's inner loop.

```rust filename="token.rs"
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum TokenKind {
    Let, Fn, If, While,                // keywords
    Ident, Number,                     // words and literals
    Plus, Minus, Star, Slash,          // operators
    Eq, EqEq, Semi, LParen, RParen,
    Unknown(char),                     // something we could not classify
    Eof,
}
```

When a later stage wants the name of an identifier, it asks the source:
`&source[span.start as usize..span.end as usize]`. No allocation happens until someone
decides they need an owned copy.

:::diagram "A span is a byte range into the original source"
<svg viewBox="0 0 640 208" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="A token points back into the source with a byte range">
<defs><marker id="cpl-span-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="190" y="10" width="260" height="40" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="320" y="34" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Token { Ident, span 4..9 }</text>
<rect x="51" y="76" width="34" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="68" y="97" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">l</text>
<text x="68" y="124" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">0</text>
<rect x="87" y="76" width="34" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="104" y="97" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">e</text>
<text x="104" y="124" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">1</text>
<rect x="123" y="76" width="34" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="140" y="97" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">t</text>
<text x="140" y="124" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">2</text>
<rect x="159" y="76" width="34" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="176" y="97" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">·</text>
<text x="176" y="124" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">3</text>
<rect x="195" y="76" width="34" height="34" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="212" y="97" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">t</text>
<text x="212" y="124" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">4</text>
<rect x="231" y="76" width="34" height="34" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="248" y="97" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">o</text>
<text x="248" y="124" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">5</text>
<rect x="267" y="76" width="34" height="34" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="284" y="97" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">t</text>
<text x="284" y="124" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">6</text>
<rect x="303" y="76" width="34" height="34" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="320" y="97" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">a</text>
<text x="320" y="124" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">7</text>
<rect x="339" y="76" width="34" height="34" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="356" y="97" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">l</text>
<text x="356" y="124" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">8</text>
<rect x="375" y="76" width="34" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="392" y="97" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">·</text>
<text x="392" y="124" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">9</text>
<rect x="411" y="76" width="34" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="428" y="97" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">=</text>
<text x="428" y="124" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">10</text>
<rect x="447" y="76" width="34" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="464" y="97" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">·</text>
<text x="464" y="124" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">11</text>
<rect x="483" y="76" width="34" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="500" y="97" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">4</text>
<text x="500" y="124" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">12</text>
<rect x="519" y="76" width="34" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="536" y="97" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">2</text>
<text x="536" y="124" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">13</text>
<rect x="555" y="76" width="34" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="572" y="97" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">;</text>
<text x="572" y="124" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">14</text>
<path d="M320 50 L284 74" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#cpl-span-a)"/>
<path d="M196 136 L372 136" fill="none" stroke="var(--acc)" stroke-width="2"/>
<text x="284" y="154" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="400" xml:space="preserve">&amp;src[4..9] == "total"</text>
<rect x="10" y="174" width="620" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="192" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">Two integers buy the text, the line, the column and the underline.</text>
</svg>
:::

Using `u32` for the two ends keeps a `Span` at eight bytes. The price is that a single
source file cannot exceed 4 GiB, a limit no hand-written program is going to notice.

:::callout tip "Kind answers what, span answers where"
If you catch yourself adding a field to Token, ask which question it answers. Text,
line number and column are all derivable from the span, so none of them needs to be stored.
:::

:::matrix
| Class | Examples | What the parser needs | Text kept in the token |
|---|---|---|---|
| Keyword | `let`, `fn`, `while` | the exact kind | none |
| Identifier | `x`, `total` | kind, then the text later | a span |
| Literal | `42` | kind, then the value later | a span |
| Operator | `+`, `==` | the exact kind | none |
| Trivia | spaces, comments | nothing at all | skipped |
| Unknown | `@` | something to report | the character |
:::

Here is the whole idea applied to one line. For `let x = 42;` the lexer hands out these
six tokens, and nothing for the spaces:

:::now-chips
*Let 0..3
Ident 4..5
Eq 6..7
Number 8..10
Semi 10..11
Eof 11..11
:::

:::section the loop
:::

## The scanning loop

The lexer holds the source and a cursor. Each call to `next_token` skips trivia
(whitespace, comments), looks at one character, and dispatches.

```rust filename="lexer.rs" highlight="4"
fn next_token(&mut self) -> Token {
    self.skip_trivia();
    let start = self.pos;
    let kind = match self.bump() {
        Some(c) if c.is_ascii_digit() => self.number(),
        Some(c) if is_ident_start(c) => self.ident_or_keyword(start),
        Some('+') => TokenKind::Plus,
        Some('(') => TokenKind::LParen,
        Some(other) => TokenKind::Unknown(other),
        None => TokenKind::Eof,
    };
    Token { kind, span: Span { start, end: self.pos } }
}
```

Three small helpers do all the movement. Keeping them this small matters, because every
bug in a lexer is a bug about where the cursor is.

```rust filename="lexer.rs"
fn peek_char(&self) -> Option<char> {
    self.src[self.pos as usize..].chars().next()
}

fn bump(&mut self) -> Option<char> {
    let c = self.peek_char()?;
    self.pos += c.len_utf8() as u32;   // bytes, not characters
    Some(c)
}

fn number(&mut self) -> TokenKind {
    while self.peek_char().is_some_and(|c| c.is_ascii_digit()) {
        self.bump();
    }
    TokenKind::Number
}
```

Step through one statement and watch the cursor. The only state that changes between
calls is `pos`.

:::diagram-sequence
:::step "The lexer reads l, sees an identifier start, and keeps going while the characters can continue a name. The slice is let, which the keyword table knows."
<svg viewBox="0 0 640 214" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Scanning step 1">
<defs><marker id="cpl-s1-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="34" y="28" width="44" height="38" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="56" y="51" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">l</text>
<text x="56" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">0</text>
<rect x="82" y="28" width="44" height="38" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="104" y="51" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">e</text>
<text x="104" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">1</text>
<rect x="130" y="28" width="44" height="38" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="152" y="51" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">t</text>
<text x="152" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">2</text>
<g opacity=".45">
<rect x="178" y="28" width="44" height="38" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="200" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">·</text>
</g>
<text x="200" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">3</text>
<g opacity=".45">
<rect x="226" y="28" width="44" height="38" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="248" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">x</text>
</g>
<text x="248" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">4</text>
<g opacity=".45">
<rect x="274" y="28" width="44" height="38" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="296" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">·</text>
</g>
<text x="296" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">5</text>
<g opacity=".45">
<rect x="322" y="28" width="44" height="38" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="344" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">=</text>
</g>
<text x="344" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">6</text>
<g opacity=".45">
<rect x="370" y="28" width="44" height="38" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="392" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">·</text>
</g>
<text x="392" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">7</text>
<g opacity=".45">
<rect x="418" y="28" width="44" height="38" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="440" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">4</text>
</g>
<text x="440" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">8</text>
<g opacity=".45">
<rect x="466" y="28" width="44" height="38" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="488" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">2</text>
</g>
<text x="488" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">9</text>
<g opacity=".45">
<rect x="514" y="28" width="44" height="38" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="536" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">;</text>
</g>
<text x="536" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">10</text>
<g opacity=".45">
<rect x="562" y="28" width="44" height="38" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="584" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">∅</text>
</g>
<text x="584" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">11</text>
<text x="56" y="14" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">pos</text>
<path d="M56 17 L56 27" fill="none" stroke="var(--acc)" stroke-width="2"/>
<text x="12" y="104" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">tokens so far</text>
<rect x="12" y="112" width="96" height="42" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="60" y="130" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Let</text>
<text x="60" y="145" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">0..3</text>
<g opacity=".45">
<rect x="116" y="112" width="96" height="42" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="164" y="137" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">…</text>
</g>
<g opacity=".45">
<rect x="220" y="112" width="96" height="42" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="268" y="137" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">…</text>
</g>
<g opacity=".45">
<rect x="324" y="112" width="96" height="42" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="372" y="137" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">…</text>
</g>
<g opacity=".45">
<rect x="428" y="112" width="96" height="42" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="476" y="137" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">…</text>
</g>
<g opacity=".45">
<rect x="532" y="112" width="96" height="42" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="580" y="137" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">…</text>
</g>
<rect x="10" y="180" width="620" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="198" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">bytes 0..3 form a word; the keyword table turns it into Let</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 282" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Scanning step 1">
<defs><marker id="cpl-s1-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="34" width="28.5" height="40" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="18.2" y="59" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">l</text>
<text x="18.2" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">0</text>
<rect x="34.5" y="34" width="28.5" height="40" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="48.8" y="59" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">e</text>
<text x="48.8" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">1</text>
<rect x="65" y="34" width="28.5" height="40" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="79.2" y="59" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">t</text>
<text x="79.2" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">2</text>
<g opacity=".45">
<rect x="95.5" y="34" width="28.5" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="109.8" y="59" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">·</text>
</g>
<text x="109.8" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">3</text>
<g opacity=".45">
<rect x="126" y="34" width="28.5" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="140.2" y="59" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">x</text>
</g>
<text x="140.2" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">4</text>
<g opacity=".45">
<rect x="156.5" y="34" width="28.5" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="170.8" y="59" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">·</text>
</g>
<text x="170.8" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">5</text>
<g opacity=".45">
<rect x="187" y="34" width="28.5" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="201.2" y="59" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">=</text>
</g>
<text x="201.2" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">6</text>
<g opacity=".45">
<rect x="217.5" y="34" width="28.5" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="231.8" y="59" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">·</text>
</g>
<text x="231.8" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">7</text>
<g opacity=".45">
<rect x="248" y="34" width="28.5" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="262.2" y="59" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">4</text>
</g>
<text x="262.2" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">8</text>
<g opacity=".45">
<rect x="278.5" y="34" width="28.5" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="292.8" y="59" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">2</text>
</g>
<text x="292.8" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">9</text>
<g opacity=".45">
<rect x="309" y="34" width="28.5" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="323.2" y="59" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">;</text>
</g>
<text x="323.2" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">10</text>
<g opacity=".45">
<rect x="339.5" y="34" width="28.5" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="353.8" y="59" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">∅</text>
</g>
<text x="353.8" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">11</text>
<text x="18.2" y="14" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">pos</text>
<path d="M18.2 20 L18.2 32" fill="none" stroke="var(--acc)" stroke-width="2" />
<text x="4" y="116" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">tokens so far</text>
<rect x="4" y="126" width="118" height="44" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="63" y="145" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Let</text>
<text x="63" y="162" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">0..3</text>
<g opacity=".45">
<rect x="127" y="126" width="118" height="44" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="153" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">…</text>
</g>
<g opacity=".45">
<rect x="250" y="126" width="118" height="44" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="309" y="153" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">…</text>
</g>
<g opacity=".45">
<rect x="4" y="176" width="118" height="44" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="63" y="203" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">…</text>
</g>
<g opacity=".45">
<rect x="127" y="176" width="118" height="44" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="203" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">…</text>
</g>
<g opacity=".45">
<rect x="250" y="176" width="118" height="44" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="309" y="203" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">…</text>
</g>
<rect x="4" y="228" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="245.7" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">bytes 0..3 form a word; the</text>
<text x="186" y="263.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">keyword table turns it into Let</text>
</svg>
:::
:::step "The space is trivia and is skipped. x starts an identifier one character long, and it is not a keyword."
<svg viewBox="0 0 640 214" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Scanning step 2">
<defs><marker id="cpl-s2-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="34" y="28" width="44" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="56" y="51" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">l</text>
<text x="56" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">0</text>
<rect x="82" y="28" width="44" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="104" y="51" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">e</text>
<text x="104" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">1</text>
<rect x="130" y="28" width="44" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="152" y="51" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">t</text>
<text x="152" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">2</text>
<rect x="178" y="28" width="44" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="200" y="51" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">·</text>
<text x="200" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">3</text>
<rect x="226" y="28" width="44" height="38" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="248" y="51" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">x</text>
<text x="248" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">4</text>
<g opacity=".45">
<rect x="274" y="28" width="44" height="38" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="296" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">·</text>
</g>
<text x="296" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">5</text>
<g opacity=".45">
<rect x="322" y="28" width="44" height="38" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="344" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">=</text>
</g>
<text x="344" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">6</text>
<g opacity=".45">
<rect x="370" y="28" width="44" height="38" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="392" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">·</text>
</g>
<text x="392" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">7</text>
<g opacity=".45">
<rect x="418" y="28" width="44" height="38" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="440" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">4</text>
</g>
<text x="440" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">8</text>
<g opacity=".45">
<rect x="466" y="28" width="44" height="38" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="488" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">2</text>
</g>
<text x="488" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">9</text>
<g opacity=".45">
<rect x="514" y="28" width="44" height="38" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="536" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">;</text>
</g>
<text x="536" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">10</text>
<g opacity=".45">
<rect x="562" y="28" width="44" height="38" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="584" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">∅</text>
</g>
<text x="584" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">11</text>
<text x="248" y="14" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">pos</text>
<path d="M248 17 L248 27" fill="none" stroke="var(--acc)" stroke-width="2"/>
<text x="12" y="104" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">tokens so far</text>
<rect x="12" y="112" width="96" height="42" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="60" y="130" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Let</text>
<text x="60" y="145" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">0..3</text>
<rect x="116" y="112" width="96" height="42" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="164" y="130" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Ident</text>
<text x="164" y="145" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">4..5</text>
<g opacity=".45">
<rect x="220" y="112" width="96" height="42" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="268" y="137" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">…</text>
</g>
<g opacity=".45">
<rect x="324" y="112" width="96" height="42" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="372" y="137" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">…</text>
</g>
<g opacity=".45">
<rect x="428" y="112" width="96" height="42" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="476" y="137" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">…</text>
</g>
<g opacity=".45">
<rect x="532" y="112" width="96" height="42" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="580" y="137" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">…</text>
</g>
<rect x="10" y="180" width="620" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="198" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">skip trivia, then scan: bytes 4..5 are an ordinary Ident</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 282" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Scanning step 2">
<defs><marker id="cpl-s2-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="34" width="28.5" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="18.2" y="59" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">l</text>
<text x="18.2" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">0</text>
<rect x="34.5" y="34" width="28.5" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="48.8" y="59" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">e</text>
<text x="48.8" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">1</text>
<rect x="65" y="34" width="28.5" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="79.2" y="59" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">t</text>
<text x="79.2" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">2</text>
<rect x="95.5" y="34" width="28.5" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="109.8" y="59" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">·</text>
<text x="109.8" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">3</text>
<rect x="126" y="34" width="28.5" height="40" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="140.2" y="59" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">x</text>
<text x="140.2" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">4</text>
<g opacity=".45">
<rect x="156.5" y="34" width="28.5" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="170.8" y="59" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">·</text>
</g>
<text x="170.8" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">5</text>
<g opacity=".45">
<rect x="187" y="34" width="28.5" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="201.2" y="59" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">=</text>
</g>
<text x="201.2" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">6</text>
<g opacity=".45">
<rect x="217.5" y="34" width="28.5" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="231.8" y="59" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">·</text>
</g>
<text x="231.8" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">7</text>
<g opacity=".45">
<rect x="248" y="34" width="28.5" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="262.2" y="59" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">4</text>
</g>
<text x="262.2" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">8</text>
<g opacity=".45">
<rect x="278.5" y="34" width="28.5" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="292.8" y="59" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">2</text>
</g>
<text x="292.8" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">9</text>
<g opacity=".45">
<rect x="309" y="34" width="28.5" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="323.2" y="59" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">;</text>
</g>
<text x="323.2" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">10</text>
<g opacity=".45">
<rect x="339.5" y="34" width="28.5" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="353.8" y="59" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">∅</text>
</g>
<text x="353.8" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">11</text>
<text x="140.2" y="14" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">pos</text>
<path d="M140.2 20 L140.2 32" fill="none" stroke="var(--acc)" stroke-width="2" />
<text x="4" y="116" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">tokens so far</text>
<rect x="4" y="126" width="118" height="44" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="63" y="145" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Let</text>
<text x="63" y="162" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">0..3</text>
<rect x="127" y="126" width="118" height="44" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="186" y="145" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Ident</text>
<text x="186" y="162" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">4..5</text>
<g opacity=".45">
<rect x="250" y="126" width="118" height="44" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="309" y="153" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">…</text>
</g>
<g opacity=".45">
<rect x="4" y="176" width="118" height="44" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="63" y="203" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">…</text>
</g>
<g opacity=".45">
<rect x="127" y="176" width="118" height="44" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="203" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">…</text>
</g>
<g opacity=".45">
<rect x="250" y="176" width="118" height="44" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="309" y="203" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">…</text>
</g>
<rect x="4" y="228" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="245.7" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">skip trivia, then scan: bytes</text>
<text x="186" y="263.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">4..5 are an ordinary Ident</text>
</svg>
:::
:::step "The equals sign is peeked: a second = would make EqEq. The next byte is a space, so it is a plain Eq."
<svg viewBox="0 0 640 214" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Scanning step 3">
<defs><marker id="cpl-s3-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="34" y="28" width="44" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="56" y="51" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">l</text>
<text x="56" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">0</text>
<rect x="82" y="28" width="44" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="104" y="51" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">e</text>
<text x="104" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">1</text>
<rect x="130" y="28" width="44" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="152" y="51" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">t</text>
<text x="152" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">2</text>
<rect x="178" y="28" width="44" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="200" y="51" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">·</text>
<text x="200" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">3</text>
<rect x="226" y="28" width="44" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="248" y="51" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">x</text>
<text x="248" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">4</text>
<rect x="274" y="28" width="44" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="296" y="51" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">·</text>
<text x="296" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">5</text>
<rect x="322" y="28" width="44" height="38" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="344" y="51" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">=</text>
<text x="344" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">6</text>
<g opacity=".45">
<rect x="370" y="28" width="44" height="38" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="392" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">·</text>
</g>
<text x="392" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">7</text>
<g opacity=".45">
<rect x="418" y="28" width="44" height="38" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="440" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">4</text>
</g>
<text x="440" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">8</text>
<g opacity=".45">
<rect x="466" y="28" width="44" height="38" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="488" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">2</text>
</g>
<text x="488" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">9</text>
<g opacity=".45">
<rect x="514" y="28" width="44" height="38" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="536" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">;</text>
</g>
<text x="536" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">10</text>
<g opacity=".45">
<rect x="562" y="28" width="44" height="38" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="584" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">∅</text>
</g>
<text x="584" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">11</text>
<text x="344" y="14" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">pos</text>
<path d="M344 17 L344 27" fill="none" stroke="var(--acc)" stroke-width="2"/>
<text x="12" y="104" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">tokens so far</text>
<rect x="12" y="112" width="96" height="42" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="60" y="130" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Let</text>
<text x="60" y="145" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">0..3</text>
<rect x="116" y="112" width="96" height="42" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="164" y="130" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Ident</text>
<text x="164" y="145" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">4..5</text>
<rect x="220" y="112" width="96" height="42" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="268" y="130" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Eq</text>
<text x="268" y="145" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">6..7</text>
<g opacity=".45">
<rect x="324" y="112" width="96" height="42" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="372" y="137" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">…</text>
</g>
<g opacity=".45">
<rect x="428" y="112" width="96" height="42" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="476" y="137" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">…</text>
</g>
<g opacity=".45">
<rect x="532" y="112" width="96" height="42" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="580" y="137" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">…</text>
</g>
<rect x="10" y="180" width="620" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="198" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">look one character ahead before deciding between = and ==</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 282" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Scanning step 3">
<defs><marker id="cpl-s3-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="34" width="28.5" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="18.2" y="59" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">l</text>
<text x="18.2" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">0</text>
<rect x="34.5" y="34" width="28.5" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="48.8" y="59" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">e</text>
<text x="48.8" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">1</text>
<rect x="65" y="34" width="28.5" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="79.2" y="59" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">t</text>
<text x="79.2" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">2</text>
<rect x="95.5" y="34" width="28.5" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="109.8" y="59" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">·</text>
<text x="109.8" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">3</text>
<rect x="126" y="34" width="28.5" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="140.2" y="59" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">x</text>
<text x="140.2" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">4</text>
<rect x="156.5" y="34" width="28.5" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="170.8" y="59" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">·</text>
<text x="170.8" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">5</text>
<rect x="187" y="34" width="28.5" height="40" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="201.2" y="59" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">=</text>
<text x="201.2" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">6</text>
<g opacity=".45">
<rect x="217.5" y="34" width="28.5" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="231.8" y="59" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">·</text>
</g>
<text x="231.8" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">7</text>
<g opacity=".45">
<rect x="248" y="34" width="28.5" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="262.2" y="59" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">4</text>
</g>
<text x="262.2" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">8</text>
<g opacity=".45">
<rect x="278.5" y="34" width="28.5" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="292.8" y="59" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">2</text>
</g>
<text x="292.8" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">9</text>
<g opacity=".45">
<rect x="309" y="34" width="28.5" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="323.2" y="59" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">;</text>
</g>
<text x="323.2" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">10</text>
<g opacity=".45">
<rect x="339.5" y="34" width="28.5" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="353.8" y="59" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">∅</text>
</g>
<text x="353.8" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">11</text>
<text x="201.2" y="14" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">pos</text>
<path d="M201.2 20 L201.2 32" fill="none" stroke="var(--acc)" stroke-width="2" />
<text x="4" y="116" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">tokens so far</text>
<rect x="4" y="126" width="118" height="44" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="63" y="145" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Let</text>
<text x="63" y="162" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">0..3</text>
<rect x="127" y="126" width="118" height="44" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="186" y="145" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Ident</text>
<text x="186" y="162" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">4..5</text>
<rect x="250" y="126" width="118" height="44" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="309" y="145" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Eq</text>
<text x="309" y="162" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">6..7</text>
<g opacity=".45">
<rect x="4" y="176" width="118" height="44" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="63" y="203" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">…</text>
</g>
<g opacity=".45">
<rect x="127" y="176" width="118" height="44" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="203" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">…</text>
</g>
<g opacity=".45">
<rect x="250" y="176" width="118" height="44" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="309" y="203" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">…</text>
</g>
<rect x="4" y="228" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="245.7" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">look one character ahead before</text>
<text x="186" y="263.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">deciding between = and ==</text>
</svg>
:::
:::step "A digit starts a number, and the lexer consumes digits until something else shows up."
<svg viewBox="0 0 640 214" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Scanning step 4">
<defs><marker id="cpl-s4-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="34" y="28" width="44" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="56" y="51" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">l</text>
<text x="56" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">0</text>
<rect x="82" y="28" width="44" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="104" y="51" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">e</text>
<text x="104" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">1</text>
<rect x="130" y="28" width="44" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="152" y="51" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">t</text>
<text x="152" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">2</text>
<rect x="178" y="28" width="44" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="200" y="51" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">·</text>
<text x="200" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">3</text>
<rect x="226" y="28" width="44" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="248" y="51" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">x</text>
<text x="248" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">4</text>
<rect x="274" y="28" width="44" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="296" y="51" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">·</text>
<text x="296" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">5</text>
<rect x="322" y="28" width="44" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="344" y="51" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">=</text>
<text x="344" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">6</text>
<rect x="370" y="28" width="44" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="392" y="51" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">·</text>
<text x="392" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">7</text>
<rect x="418" y="28" width="44" height="38" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="440" y="51" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">4</text>
<text x="440" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">8</text>
<rect x="466" y="28" width="44" height="38" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="488" y="51" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">2</text>
<text x="488" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">9</text>
<g opacity=".45">
<rect x="514" y="28" width="44" height="38" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="536" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">;</text>
</g>
<text x="536" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">10</text>
<g opacity=".45">
<rect x="562" y="28" width="44" height="38" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="584" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">∅</text>
</g>
<text x="584" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">11</text>
<text x="440" y="14" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">pos</text>
<path d="M440 17 L440 27" fill="none" stroke="var(--acc)" stroke-width="2"/>
<text x="12" y="104" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">tokens so far</text>
<rect x="12" y="112" width="96" height="42" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="60" y="130" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Let</text>
<text x="60" y="145" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">0..3</text>
<rect x="116" y="112" width="96" height="42" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="164" y="130" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Ident</text>
<text x="164" y="145" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">4..5</text>
<rect x="220" y="112" width="96" height="42" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="268" y="130" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Eq</text>
<text x="268" y="145" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">6..7</text>
<rect x="324" y="112" width="96" height="42" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="372" y="130" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Number</text>
<text x="372" y="145" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">8..10</text>
<g opacity=".45">
<rect x="428" y="112" width="96" height="42" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="476" y="137" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">…</text>
</g>
<g opacity=".45">
<rect x="532" y="112" width="96" height="42" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="580" y="137" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">…</text>
</g>
<rect x="10" y="180" width="620" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="198" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">one token, two bytes: the text stays in the source</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 282" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Scanning step 4">
<defs><marker id="cpl-s4-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="34" width="28.5" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="18.2" y="59" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">l</text>
<text x="18.2" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">0</text>
<rect x="34.5" y="34" width="28.5" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="48.8" y="59" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">e</text>
<text x="48.8" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">1</text>
<rect x="65" y="34" width="28.5" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="79.2" y="59" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">t</text>
<text x="79.2" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">2</text>
<rect x="95.5" y="34" width="28.5" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="109.8" y="59" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">·</text>
<text x="109.8" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">3</text>
<rect x="126" y="34" width="28.5" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="140.2" y="59" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">x</text>
<text x="140.2" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">4</text>
<rect x="156.5" y="34" width="28.5" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="170.8" y="59" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">·</text>
<text x="170.8" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">5</text>
<rect x="187" y="34" width="28.5" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="201.2" y="59" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">=</text>
<text x="201.2" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">6</text>
<rect x="217.5" y="34" width="28.5" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="231.8" y="59" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">·</text>
<text x="231.8" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">7</text>
<rect x="248" y="34" width="28.5" height="40" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="262.2" y="59" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">4</text>
<text x="262.2" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">8</text>
<rect x="278.5" y="34" width="28.5" height="40" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="292.8" y="59" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">2</text>
<text x="292.8" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">9</text>
<g opacity=".45">
<rect x="309" y="34" width="28.5" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="323.2" y="59" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">;</text>
</g>
<text x="323.2" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">10</text>
<g opacity=".45">
<rect x="339.5" y="34" width="28.5" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="353.8" y="59" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">∅</text>
</g>
<text x="353.8" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">11</text>
<text x="262.2" y="14" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">pos</text>
<path d="M262.2 20 L262.2 32" fill="none" stroke="var(--acc)" stroke-width="2" />
<text x="4" y="116" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">tokens so far</text>
<rect x="4" y="126" width="118" height="44" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="63" y="145" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Let</text>
<text x="63" y="162" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">0..3</text>
<rect x="127" y="126" width="118" height="44" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="186" y="145" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Ident</text>
<text x="186" y="162" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">4..5</text>
<rect x="250" y="126" width="118" height="44" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="309" y="145" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Eq</text>
<text x="309" y="162" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">6..7</text>
<rect x="4" y="176" width="118" height="44" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="63" y="195" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Number</text>
<text x="63" y="212" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">8..10</text>
<g opacity=".45">
<rect x="127" y="176" width="118" height="44" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="203" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">…</text>
</g>
<g opacity=".45">
<rect x="250" y="176" width="118" height="44" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="309" y="203" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">…</text>
</g>
<rect x="4" y="228" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="245.7" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">one token, two bytes: the</text>
<text x="186" y="263.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">text stays in the source</text>
</svg>
:::
:::step "The semicolon is a single-character token, the cheapest case there is."
<svg viewBox="0 0 640 214" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Scanning step 5">
<defs><marker id="cpl-s5-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="34" y="28" width="44" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="56" y="51" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">l</text>
<text x="56" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">0</text>
<rect x="82" y="28" width="44" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="104" y="51" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">e</text>
<text x="104" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">1</text>
<rect x="130" y="28" width="44" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="152" y="51" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">t</text>
<text x="152" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">2</text>
<rect x="178" y="28" width="44" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="200" y="51" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">·</text>
<text x="200" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">3</text>
<rect x="226" y="28" width="44" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="248" y="51" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">x</text>
<text x="248" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">4</text>
<rect x="274" y="28" width="44" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="296" y="51" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">·</text>
<text x="296" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">5</text>
<rect x="322" y="28" width="44" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="344" y="51" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">=</text>
<text x="344" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">6</text>
<rect x="370" y="28" width="44" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="392" y="51" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">·</text>
<text x="392" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">7</text>
<rect x="418" y="28" width="44" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="440" y="51" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">4</text>
<text x="440" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">8</text>
<rect x="466" y="28" width="44" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="488" y="51" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">2</text>
<text x="488" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">9</text>
<rect x="514" y="28" width="44" height="38" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="536" y="51" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">;</text>
<text x="536" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">10</text>
<g opacity=".45">
<rect x="562" y="28" width="44" height="38" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="584" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">∅</text>
</g>
<text x="584" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">11</text>
<text x="536" y="14" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">pos</text>
<path d="M536 17 L536 27" fill="none" stroke="var(--acc)" stroke-width="2"/>
<text x="12" y="104" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">tokens so far</text>
<rect x="12" y="112" width="96" height="42" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="60" y="130" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Let</text>
<text x="60" y="145" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">0..3</text>
<rect x="116" y="112" width="96" height="42" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="164" y="130" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Ident</text>
<text x="164" y="145" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">4..5</text>
<rect x="220" y="112" width="96" height="42" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="268" y="130" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Eq</text>
<text x="268" y="145" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">6..7</text>
<rect x="324" y="112" width="96" height="42" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="372" y="130" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Number</text>
<text x="372" y="145" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">8..10</text>
<rect x="428" y="112" width="96" height="42" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="476" y="130" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Semi</text>
<text x="476" y="145" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">10..11</text>
<g opacity=".45">
<rect x="532" y="112" width="96" height="42" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="580" y="137" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">…</text>
</g>
<rect x="10" y="180" width="620" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="198" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">punctuation is decided by one byte</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 282" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Scanning step 5">
<defs><marker id="cpl-s5-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="34" width="28.5" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="18.2" y="59" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">l</text>
<text x="18.2" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">0</text>
<rect x="34.5" y="34" width="28.5" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="48.8" y="59" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">e</text>
<text x="48.8" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">1</text>
<rect x="65" y="34" width="28.5" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="79.2" y="59" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">t</text>
<text x="79.2" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">2</text>
<rect x="95.5" y="34" width="28.5" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="109.8" y="59" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">·</text>
<text x="109.8" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">3</text>
<rect x="126" y="34" width="28.5" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="140.2" y="59" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">x</text>
<text x="140.2" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">4</text>
<rect x="156.5" y="34" width="28.5" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="170.8" y="59" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">·</text>
<text x="170.8" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">5</text>
<rect x="187" y="34" width="28.5" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="201.2" y="59" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">=</text>
<text x="201.2" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">6</text>
<rect x="217.5" y="34" width="28.5" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="231.8" y="59" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">·</text>
<text x="231.8" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">7</text>
<rect x="248" y="34" width="28.5" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="262.2" y="59" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">4</text>
<text x="262.2" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">8</text>
<rect x="278.5" y="34" width="28.5" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="292.8" y="59" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">2</text>
<text x="292.8" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">9</text>
<rect x="309" y="34" width="28.5" height="40" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="323.2" y="59" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">;</text>
<text x="323.2" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">10</text>
<g opacity=".45">
<rect x="339.5" y="34" width="28.5" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="353.8" y="59" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">∅</text>
</g>
<text x="353.8" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">11</text>
<text x="323.2" y="14" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">pos</text>
<path d="M323.2 20 L323.2 32" fill="none" stroke="var(--acc)" stroke-width="2" />
<text x="4" y="116" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">tokens so far</text>
<rect x="4" y="126" width="118" height="44" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="63" y="145" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Let</text>
<text x="63" y="162" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">0..3</text>
<rect x="127" y="126" width="118" height="44" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="186" y="145" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Ident</text>
<text x="186" y="162" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">4..5</text>
<rect x="250" y="126" width="118" height="44" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="309" y="145" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Eq</text>
<text x="309" y="162" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">6..7</text>
<rect x="4" y="176" width="118" height="44" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="63" y="195" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Number</text>
<text x="63" y="212" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">8..10</text>
<rect x="127" y="176" width="118" height="44" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="186" y="195" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Semi</text>
<text x="186" y="212" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">10..11</text>
<g opacity=".45">
<rect x="250" y="176" width="118" height="44" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="309" y="203" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">…</text>
</g>
<rect x="4" y="228" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="254.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">punctuation is decided by one byte</text>
</svg>
:::
:::step "No characters are left, so the lexer returns Eof with an empty span. It will keep returning Eof if asked again."
<svg viewBox="0 0 640 214" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Scanning step 6">
<defs><marker id="cpl-s6-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="34" y="28" width="44" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="56" y="51" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">l</text>
<text x="56" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">0</text>
<rect x="82" y="28" width="44" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="104" y="51" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">e</text>
<text x="104" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">1</text>
<rect x="130" y="28" width="44" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="152" y="51" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">t</text>
<text x="152" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">2</text>
<rect x="178" y="28" width="44" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="200" y="51" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">·</text>
<text x="200" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">3</text>
<rect x="226" y="28" width="44" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="248" y="51" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">x</text>
<text x="248" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">4</text>
<rect x="274" y="28" width="44" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="296" y="51" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">·</text>
<text x="296" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">5</text>
<rect x="322" y="28" width="44" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="344" y="51" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">=</text>
<text x="344" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">6</text>
<rect x="370" y="28" width="44" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="392" y="51" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">·</text>
<text x="392" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">7</text>
<rect x="418" y="28" width="44" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="440" y="51" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">4</text>
<text x="440" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">8</text>
<rect x="466" y="28" width="44" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="488" y="51" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">2</text>
<text x="488" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">9</text>
<rect x="514" y="28" width="44" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="536" y="51" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">;</text>
<text x="536" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">10</text>
<rect x="562" y="28" width="44" height="38" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="584" y="51" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">∅</text>
<text x="584" y="82" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400" xml:space="preserve">11</text>
<text x="584" y="14" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">pos</text>
<path d="M584 17 L584 27" fill="none" stroke="var(--acc)" stroke-width="2"/>
<text x="12" y="104" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">tokens so far</text>
<rect x="12" y="112" width="96" height="42" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="60" y="130" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Let</text>
<text x="60" y="145" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">0..3</text>
<rect x="116" y="112" width="96" height="42" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="164" y="130" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Ident</text>
<text x="164" y="145" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">4..5</text>
<rect x="220" y="112" width="96" height="42" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="268" y="130" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Eq</text>
<text x="268" y="145" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">6..7</text>
<rect x="324" y="112" width="96" height="42" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="372" y="130" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Number</text>
<text x="372" y="145" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">8..10</text>
<rect x="428" y="112" width="96" height="42" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="476" y="130" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Semi</text>
<text x="476" y="145" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">10..11</text>
<rect x="532" y="112" width="96" height="42" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="580" y="130" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600" xml:space="preserve">Eof</text>
<text x="580" y="145" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400" xml:space="preserve">11..11</text>
<rect x="10" y="180" width="620" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="198" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400" xml:space="preserve">Eof is a real token with a real position</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 282" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Scanning step 6">
<defs><marker id="cpl-s6-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="34" width="28.5" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="18.2" y="59" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">l</text>
<text x="18.2" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">0</text>
<rect x="34.5" y="34" width="28.5" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="48.8" y="59" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">e</text>
<text x="48.8" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">1</text>
<rect x="65" y="34" width="28.5" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="79.2" y="59" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">t</text>
<text x="79.2" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">2</text>
<rect x="95.5" y="34" width="28.5" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="109.8" y="59" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">·</text>
<text x="109.8" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">3</text>
<rect x="126" y="34" width="28.5" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="140.2" y="59" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">x</text>
<text x="140.2" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">4</text>
<rect x="156.5" y="34" width="28.5" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="170.8" y="59" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">·</text>
<text x="170.8" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">5</text>
<rect x="187" y="34" width="28.5" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="201.2" y="59" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">=</text>
<text x="201.2" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">6</text>
<rect x="217.5" y="34" width="28.5" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="231.8" y="59" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">·</text>
<text x="231.8" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">7</text>
<rect x="248" y="34" width="28.5" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="262.2" y="59" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">4</text>
<text x="262.2" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">8</text>
<rect x="278.5" y="34" width="28.5" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="292.8" y="59" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">2</text>
<text x="292.8" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">9</text>
<rect x="309" y="34" width="28.5" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="323.2" y="59" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">;</text>
<text x="323.2" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">10</text>
<rect x="339.5" y="34" width="28.5" height="40" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="353.8" y="59" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">∅</text>
<text x="353.8" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">11</text>
<text x="353.8" y="14" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">pos</text>
<path d="M353.8 20 L353.8 32" fill="none" stroke="var(--acc)" stroke-width="2" />
<text x="4" y="116" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">tokens so far</text>
<rect x="4" y="126" width="118" height="44" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="63" y="145" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Let</text>
<text x="63" y="162" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">0..3</text>
<rect x="127" y="126" width="118" height="44" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="186" y="145" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Ident</text>
<text x="186" y="162" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">4..5</text>
<rect x="250" y="126" width="118" height="44" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="309" y="145" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Eq</text>
<text x="309" y="162" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">6..7</text>
<rect x="4" y="176" width="118" height="44" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="63" y="195" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Number</text>
<text x="63" y="212" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">8..10</text>
<rect x="127" y="176" width="118" height="44" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="186" y="195" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Semi</text>
<text x="186" y="212" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">10..11</text>
<rect x="250" y="176" width="118" height="44" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="309" y="195" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600" xml:space="preserve">Eof</text>
<text x="309" y="212" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">11..11</text>
<rect x="4" y="228" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="254.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400" xml:space="preserve">Eof is a real token with a real position</text>
</svg>
:::
:::

:::callout info "Keywords are identifiers, until they aren't"
Scan an identifier first, then look it up in a keyword table. Special-casing
`if` / `while` / `fn` inside the character match is how lexers grow into
unmaintainable spaghetti. One `match ident { ... }` keeps it honest.
:::

```rust filename="lexer.rs"
fn ident_or_keyword(&mut self, start: u32) -> TokenKind {
    while self.peek_char().is_some_and(is_ident_continue) {
        self.bump();
    }
    match &self.src[start as usize..self.pos as usize] {
        "let" => TokenKind::Let,
        "fn" => TokenKind::Fn,
        "if" => TokenKind::If,
        "while" => TokenKind::While,
        _ => TokenKind::Ident,
    }
}
```

Scanning the whole word first also avoids a classic bug. A lexer that matches `if` as
soon as it sees those two letters will split `iffy` into a keyword and a stray name.

## Longest match wins

That rule has a name, **maximal munch**: at each position, take the longest sequence of
characters that forms a valid token. It is why `==` is one token and not two
assignments, and why `letter` is one identifier.

:::tabs
:::tab "One or two characters"
:::concept rust "Peek before you decide"
After consuming =, look at the next character. If it is another =, consume it and emit EqEq. If not, emit Eq and leave the cursor where it is.
:::
:::concept perf "Never back up"
With one character of lookahead the cursor only moves forward, so scanning stays linear in the size of the file.
:::
:::
:::tab "Where it bites"
:::concept dist "Closing generics"
A greedy lexer reads the end of Vec<Vec<u8>> as a shift operator. Rust's parser splits that token in two when it is closing generic lists. C++ needed a space there before C++11.
:::
:::concept micro "Minus and negative numbers"
Keep -1 as two tokens. If the lexer glues the sign to the digits, then a-1 turns into a name followed by a number, and subtraction disappears.
:::
:::
:::

:::details "The == arm, written out"
```rust
Some('=') => {
    if self.peek_char() == Some('=') {
        self.bump();
        TokenKind::EqEq
    } else {
        TokenKind::Eq
    }
}
```
:::

## Trivia: skipped, but not forgotten

Whitespace and comments separate tokens and otherwise mean nothing to the grammar, so
`skip_trivia` loops until it finds something that matters.

```rust filename="lexer.rs"
fn skip_trivia(&mut self) {
    loop {
        match self.peek_char() {
            Some(c) if c.is_whitespace() => { self.bump(); }
            Some('/') if self.src[self.pos as usize..].starts_with("//") => {
                while self.peek_char().is_some_and(|c| c != '\n') {
                    self.bump();
                }
            }
            _ => return,
        }
    }
}
```

A compiler can throw trivia away. A formatter cannot, because it has to print your
comments back. You choose this early or you pay for it later.

:::signals
:::signal Drop it
Simplest and fastest. Right for a batch compiler or an interpreter that never prints the source again.
:::
:::signal Attach it
Each token remembers the comments just before it. Workable, but every tool then needs a policy for which node owns a comment.
:::
:::signal Keep it as tokens
Whitespace and comments become ordinary tokens that the parser steps over. The token stream then rebuilds the file byte for byte, which part seven relies on.
:::
:::

:::callout warn "Block comments have a decision hiding in them"
C ends a block comment at the first closing marker. Rust lets them nest, which means
keeping a depth counter. Whichever you pick, an unterminated comment must produce a
diagnostic pointing at where it **started**, not at the end of the file.
:::

## Bytes, characters, lines

Spans are byte offsets, which is what Rust string slicing expects. Humans want a line
and a column. Do not track those while scanning; compute them only when you print.

:::accordion 1 "Positions for humans" "computed on demand" blue open
:::decision Record line starts once
Scan the source for newlines and store the offset after each one in a sorted vector.
:::
:::decision Binary search to find the line
The line of an offset is the number of line starts at or before it. partition_point does exactly that.
:::
:::decision Count characters for the column
Slice from the line start to the offset and count chars. It is slow only on the error path, where speed does not matter.
:::
:::decision Editors count differently
The Language Server Protocol counts UTF-16 code units by default, so convert at that boundary and keep bytes inside.
:::
:::

:::math
\text{line}(o) = \#\{\, s \in \text{starts} : s \le o \,\}
:::

:::section talking to the parser
:::

## Lookahead and peeking

Parsers need to *look* without *consuming*. The cheapest design is a lexer that can
peek one token ahead, caching it. Most languages parse with a single token of
lookahead — keep that as the default and only reach for more when a real ambiguity
forces it (we hit one in [part six](/writing/crafting-a-parser-ambiguity)).

```rust filename="lexer.rs"
pub fn peek(&mut self) -> Token {
    let token = match self.peeked {
        Some(token) => token,
        None => self.next_token(),
    };
    self.peeked = Some(token);
    token
}

pub fn advance(&mut self) -> Token {
    match self.peeked.take() {
        Some(token) => token,
        None => self.next_token(),
    }
}
```

Both work because `Token` is small enough to derive `Copy`. Had it owned a `String`,
every peek would either clone it or hand out a borrow that pins the lexer in place.

:::aside 🦀 "Ferris' hot tip"
Emit an explicit `Eof` token instead of returning `Option<Token>`. The parser becomes
a clean state machine that always has a current token, and you delete a pile of `None`
handling.
:::

## Don't throw on bad input

A lexer that panics on a stray `@` is useless in an editor. Emit an `Unknown` token
with its span and keep going — the parser turns it into a diagnostic later. This
never-stop-scanning rule is what makes [error recovery](/writing/crafting-a-parser-error-recovery)
possible at all.

:::grid
:::gitem Stray character
Emit Unknown with a span covering the whole character, all of its bytes, and move on.
:::
:::gitem Unterminated string
Consume to the end of the line, mark the token as broken, and resume on the next line.
:::
:::gitem Unterminated comment
Consume to the end of the file and report the opening position.
:::
:::gitem Digits then letters
Decide once whether 12abc is one bad literal or two tokens, and test that decision.
:::
:::

:::callout danger "Never slice in the middle of a character"
Indexing a Rust string at a byte offset inside a multi-byte character panics. Advancing
with `len_utf8`, as `bump` does above, keeps every span on a boundary.
:::

Two properties are worth testing from day one, because they hold for every input: the
lexer always reaches `Eof`, and every token before that consumes at least one byte.
[Part eight](/writing/crafting-a-parser-testing-fuzzing) turns both into fuzz targets.

## By hand or generated

You do not have to write this loop. Generators turn a list of patterns into a state
machine, and they are good at it.

:::cards
:::card teal "Hand-written" "owns: full control"
- easy to debug
- custom errors
A few hundred lines. Context-sensitive tricks are just code.
:::
:::card blue "Generated" "owns: patterns"
- logos, re2c, flex
- fast by default
You declare token patterns and get a scanner. Odd cases need escape hatches.
:::
:::

This series writes it by hand, because the loop is short and every decision in it is
one you want to have seen at least once.

:::timeline
1975 | Lex | Mike Lesk and Eric Schmidt describe a generator that turns regular expressions into scanners. | terminal
1968 | Thompson's construction | Ken Thompson publishes a method for compiling a regular expression into a matching program. | chip
1956 | Regular events | Stephen Kleene's paper on nerve nets introduces what became regular expressions. | book
:::

:::quote
A lexer is finished when no input at all can make it crash or loop.
:::

## Takeaways

- Tokens carry a **kind + span**, never owned strings.
- Scan identifiers generically, then classify against a keyword table.
- One token of lookahead is the default; an explicit `Eof` simplifies everything.
- The lexer never panics — bad characters become tokens, not crashes.

:::icon-cards accent
layers | Kind plus span | Small, Copy, and able to reconstruct any text on demand.
terminal | One forward pass | Maximal munch with a character of lookahead, no backing up.
shield | Total over all input | Unknown characters become data for the parser to report.
:::

:::stack
token.rs | Token, TokenKind, Span
lexer.rs | cursor, trivia, scanning, peek
line index | byte offset to line and column, built only for errors
:::

Next: [grammars and recursive descent](/writing/crafting-a-parser-recursive-descent).
