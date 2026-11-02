import { variant, type CoverVariant } from "./types";

const ownership = variant("rust", "Ownership and types");
const concurrency = variant("rust", "Concurrency and async");
const compile = variant("rust", "Language machinery");

export const RUST_CATALOGUE: CoverVariant[] = [
  ownership("rust-borrow", "Ownership move", "a value handed between owners while a borrow arc blinks", ["ownership", "borrow", "move semantics", "borrow checker", "drop", "raii", "clone"]),
  ownership("rust-lifetimes", "Lifetimes", "nested scopes that end in order", ["lifetime", "scope", "'a", "dangling", "reference", "nll"]),
  ownership("rust-trait", "Trait dispatch", "a hub dispatching to implementations", ["trait", "generic", "dyn", "vtable", "dispatch", "monomorph", "impl", "polymorph"]),
  ownership("rust-unsafe", "Unsafe boundary", "a pointer crossing the safe region's border", ["unsafe", "ffi", "raw pointer", "undefined behavior", "miri", "transmute", "soundness"]),
  concurrency("rust-cas", "Compare-and-swap", "a linked list whose head is swapped forward", ["lock-free", "lockfree", "atomic", "compare_exchange", "cas", "aba", "hazard pointer", "epoch"]),
  concurrency("rust-future", "Poll states", "an async state machine stepping through states", ["async", "await", "future", "poll", "tokio", "waker", "executor", "pin"]),
  compile("rust-tape", "Tape head", "cells with a moving head: parsers, iterators, state machines", ["state machine", "automaton", "iterator", "cursor", "turing", "lexer"]),
  compile("rust-macro", "Macro expansion", "tokens fanning out into more tokens", ["macro", "derive", "proc macro", "expansion", "metaprogram", "codegen", "syn"]),
  compile("rust-branch", "Fork and merge", "lines that fork and merge", ["branch", "merge", "control flow", "fork", "rebase", "git", "cargo"]),
];
