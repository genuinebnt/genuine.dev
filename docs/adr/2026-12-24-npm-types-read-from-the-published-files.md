# An npm function is looked up in the type files its package publishes

- Date: 2026-12-24
- Status: ✅ accepted
- Supersedes: none

## Context
`lookup.docs` answered for Rust only, where docs.rs has one page per item. npm has no such place: how a function is declared is in the `.d.ts` files of the package, or of `@types/<package>`, and it is often several re-exports away from the entry point.

## Decision
`lookup.docs` takes `package`, `path` and `version`. The files are read from cdn.jsdelivr.net, a fixed host, through the same hardened client and day's cache as the other lookups. `infra::agent::npm_types` finds the entry in `package.json`, follows imports, re-exports, `export =`, namespaces, `extends` and reference paths to the declaration, and returns it as written with `@deprecated`, `@since` and the release it came from. Node's own modules are read from `@types/node`. One question reads at most 60 files.

An item is said to be missing only when every file that could declare it was read. When a file was out of reach, or the limit was met, the answer says the types could not all be read.

## Why
A small reader of declarations is enough: it needs names, not types. Rejected: running the TypeScript compiler (a Node process and hundreds of megabytes for one signature), and documentation sites (one per package, each different, and often behind the release).
