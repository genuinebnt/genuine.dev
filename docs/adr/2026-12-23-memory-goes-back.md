# The server gives freed memory back

- Date: 2026-12-23
- Status: ✅ accepted

## Context
The API is held to 256 MB, and the writing checker's process shares that limit. A long session with the assistant (one long
draft, every check and reading tool, four chats at once at the end, pages read all the while) was run inside that limit. The
kernel ended the server in two of four such sessions, though the allocator reported 32 MB in use at the end of one: the rest
was memory the program had freed and glibc kept.

## Decision
- `heap::configure()` runs before any thread starts: a buffer of 128 KB or more is taken from the machine by itself and goes
  back when it is freed, and there are at most eight heaps.
- `heap::spawn_trimmer()` gives back what is free once a minute, off the threads that answer pages.
- The writing checker gives back what is free after every answer. Reading the dictionary leaves 30 of its 150 MB behind.

## Why
- The same session then peaks 29 to 46 MB under the limit and pages are as fast as before (docs/perf/agent-capacity.md).
- Two heaps held about 10 MB less at the peak and doubled the time of the slowest page: threads waited for each other's heap.
- mimalloc and jemalloc were tried in glibc's place. Both took the server over the limit under the same load.
- A bigger limit was rejected for the reason in ADR 2026-12-22-grammar-in-a-process: the memory was idle, not needed.
