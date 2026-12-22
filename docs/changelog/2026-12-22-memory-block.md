## A memory layout block

- `:::memory` draws where a struct's fields sit, eight bytes to a row, from the struct itself: pasted Rust or `struct Name repr=C` and its fields, with `compare repr=Rust` to set two layouts side by side. Offsets, padding and size are worked out, checked in tests against the compiler's own; a type whose size its name does not give is refused until the author writes it.
- A long field is one row that says how long it is, each cache line is marked, a name that does not fit a phone becomes a number with a key, and "Show the offsets" has the same numbers as a table. The assistant adds it with `docs.insert_block`.
