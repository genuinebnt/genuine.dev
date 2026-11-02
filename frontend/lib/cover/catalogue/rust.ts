import { variant, type CoverVariant } from "./types";

const ownership = variant("rust", "Ownership and types");
const concurrency = variant("rust", "Concurrency and async");
const compile = variant("rust", "Language machinery");
const memory = variant("rust", "Memory and layout");
const std = variant("rust", "Standard library and tooling");

export const RUST_CATALOGUE: CoverVariant[] = [
  ownership("rust-borrow", "Ownership move", "a value handed between owners while a borrow arc blinks", ["ownership", "borrow", "move semantics", "borrow checker", "drop", "raii", "clone"]),
  ownership("rust-lifetimes", "Lifetimes", "nested scopes that end in order", ["lifetime", "scope", "'a", "dangling", "reference", "nll"]),
  ownership("rust-trait", "Trait dispatch", "a hub dispatching to implementations", ["trait", "generic", "dyn", "vtable", "dispatch", "monomorph", "impl", "polymorph", "monad", "option<", "result<", "option and result", "error handling", "generics", "enum", "pattern matching"]),
  ownership("rust-unsafe", "Unsafe boundary", "a pointer crossing the safe region's border", ["unsafe", "ffi", "raw pointer", "undefined behavior", "miri", "transmute", "soundness"]),
  concurrency("rust-cas", "Compare-and-swap", "a linked list whose head is swapped forward", ["lock-free", "lockfree", "atomic", "compare_exchange", "cas", "aba", "hazard pointer", "epoch"]),
  concurrency("rust-future", "Poll states", "an async state machine stepping through states", ["async", "await", "future", "poll", "tokio", "waker", "executor", "pin"]),
  compile("rust-tape", "Tape head", "cells with a moving head: parsers, iterators, state machines", ["state machine", "automaton", "iterator", "cursor", "turing", "lexer"]),
  compile("rust-macro", "Macro expansion", "tokens fanning out into more tokens", ["macro", "derive", "proc macro", "expansion", "metaprogram", "codegen", "syn"]),

  ownership("rust-drop-order", "Drop order", "Locals are dropped in reverse order of declaration, the last one declared going first.", ["drop order", "destructor", "drop trait", "scope exit", "raii", "resource cleanup", "drop glue"]),
  ownership("rust-nll", "Borrow lasts to last use", "A borrow ends at its last use, not the end of the scope, so the value can be changed again afterwards.", ["non-lexical lifetimes", "nll", "borrow scope", "borrow ends", "two-phase borrow", "cannot borrow as mutable", "borrowck"]),
  ownership("rust-refcell", "RefCell borrow check", "A second mutable borrow collides with the first at run time and panics.", ["refcell", "interior mutability", "runtime borrow", "borrowmuterror", "already borrowed", "mutex vs refcell"]),
  ownership("rust-arc-count", "Arc reference count", "Each clone adds one to a shared count; the value is freed when the last handle drops.", ["arc", "rc", "reference counting", "reference count", "shared ownership", "strong count", "weak reference"]),
  ownership("rust-trait-bounds", "Trait bounds", "Only values whose type implements the trait pass the gate; the others are turned back.", ["trait bound", "where clause", "generic constraint", "impl trait", "blanket impl", "orphan rule", "marker trait"]),
  ownership("rust-enum-match", "Match arms", "The value is tried against each arm in turn and settles in the first pattern that fits.", ["match expression", "match arm", "exhaustive", "pattern match", "enum variant", "algebraic data type", "sum type", "if let"]),
  ownership("rust-try-operator", "The ? operator", "A failing step hands its error straight back to the caller; the later steps never run.", ["question mark operator", "? operator", "early return", "error propagation", "anyhow", "thiserror", "from trait", "result type"]),
  ownership("rust-pin", "Pin", "A value that points into itself cannot be moved once pinned; unpinned, a move leaves its pointer aimed at the old spot.", ["pin", "unpin", "self-referential", "pinned", "pin!", "pin<box", "movable"]),
  concurrency("rust-waker", "Waker", "A parked task is woken by its event; the waker tells the executor to poll it again, and it finishes.", ["waker", "executor", "reactor", "mio", "epoll", "async runtime", "polling"]),
  compile("rust-monomorph", "Monomorphization", "One generic function is compiled into a separate specialised copy for each concrete type.", ["monomorphization", "monomorphisation", "generic code", "code bloat", "zero-cost abstraction", "static dispatch", "turbofish"]),
  compile("rust-iterator-chain", "Iterator chain", "Items travel the whole map, filter and collect chain one at a time, lazily.", ["iterator adapter", "lazy iterator", "map filter", "into_iter", "iterator chain", "combinator"]),
  compile("rust-panic-unwind", "Panic unwinding", "A panic travels back through the callers, dropping what each holds, until a catch point stops it.", ["panic", "unwind", "unwinding", "catch_unwind", "abort", "panic handler", "resume_unwind", "poison"]),
  memory("rust-box-heap", "Box and the heap", "The Box keeps a pointer on the stack and the value on the heap; moving it copies only the pointer.", ["heap allocation", "box<dyn", "stack vs heap", "pointer indirection", "recursive type", "allocator"]),
  memory("rust-string-utf8", "String and UTF-8", "A character takes one to four bytes, so a slice may only start and end between characters.", ["utf-8", "utf8", "&str", "char boundary", "unicode", "byte slice", "grapheme"]),
  memory("rust-slice-view", "Slices are views", "Two slices are windows onto one array, and moving a window copies nothing.", ["slice", "&[t]", "array view", "split_at", "chunks", "windows", "borrowed slice", "subslice"]),
  memory("rust-repr-layout", "Struct layout and padding", "Field order decides the padding; reordering the fields squeezes the gaps out.", ["repr(c)", "struct layout", "padding", "alignment", "size_of", "field reordering", "memory layout", "niche optimization"]),
  memory("rust-call-stack", "Call stack frames", "Each call pushes a frame and each return pops it, growing to the deepest call and unwinding in order.", ["call stack", "stack frame", "recursion", "stack overflow", "stack depth", "tail recursion", "frame pointer"]),
  std("rust-cargo-features", "Cargo features", "Each flipped feature switch brings its optional modules into the build.", ["cargo feature", "feature flag", "cargo.toml", "optional dependency", "cfg", "conditional compilation", "cargo features"]),
  std("rust-crate-graph", "Dependency resolution", "Two crates that want compatible versions of one dependency end up sharing a single copy.", ["dependency resolution", "semver", "cargo.lock", "dependency tree", "crates.io", "diamond dependency"]),
];
