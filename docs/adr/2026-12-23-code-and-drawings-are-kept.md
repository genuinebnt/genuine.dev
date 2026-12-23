# The renderer keeps the code and drawings it made

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: nothing

## Context

Some 60% of a post's first render on the server goes to colouring its code; the editor leaves that to the browser, and spends its time on
drawings and checks. A post is rendered again at every save, at every pause in typing and for every reading of a feed with full texts, and
hardly any of its blocks have changed since the last time.

`MarkdownRenderer::new()` also unpacked every grammar, and it is called all over the code: previews, imports, the assistant's checks.

## Decision

- `render::kept::Kept` holds what was made from a text, by the text itself. There is one for code and one for drawings, for the whole
  process, each of at most 4 MB in two tables that take turns: when the newer is full, the older is dropped.
- The grammars are one `LazyLock` for the process. Making a renderer costs nothing.
- Lookups of names from our own source and of grammar scopes use `QuickHasher`, one multiplication for eight bytes. A table that holds
  what a stranger wrote keeps the standard hasher, which cannot be made to collide.

## Why

- A key that is the whole input cannot go stale and has no collisions, so no writer has to know about it.
- These are statics although the project avoids globals: they hold nothing but the results of pure functions, and a test cannot see
  whether one was used.
- Rejected after measuring, over the forty posts of the sandbox: mimalloc on the server (11% fewer cycles, but over the 256 MB limit, see
  ADR 2026-12-23-memory-goes-back); `talc` in the editor's WASM (no faster); WASM with SIMD (1% faster, 26 KB larger before compression); WASM optimised for
  speed (a tenth faster, at least 60 KB more to download).
- Rejected without measuring: memory-mapped files. The API reads no file to answer a page; uploads are streamed.
