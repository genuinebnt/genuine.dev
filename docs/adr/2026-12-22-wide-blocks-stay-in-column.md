# Wide tables and diagrams stay in the reading column

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: the wide-figure part of ADR 134 (M180)

## Context
M180 let a table that overflowed, a diagram drawn wider than the column and every `:::diagram-sequence wide` out to
the width of the page frame on a desktop. The outline and the Related card are sticky, so such a block slid over them
while the reader scrolled, and a stepped diagram got a wider card around a drawing that stayed the same size.

## Decision
No block leaves the reading column. What does not fit scrolls sideways inside its own box. Seeing a block larger is
something the reader asks for, on that block.

## Why
The owner reported the overlap. Rejected: hiding the side columns while a wide block passes (they would blink on every
such block), and breaking out only when nothing is beside the block (the rails are sticky, so something always is).
