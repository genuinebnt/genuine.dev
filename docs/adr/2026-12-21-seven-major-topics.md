# Seven major topics

- Date: 2026-12-21
- Status: ⛔ superseded by 2026-12-21-six-major-topics
- Supersedes: ADR 2026-12-21-five-major-topics

## Context
The owner wants the site to cover all of computer science and Rust. Five topics (Rust, Distributed, Systems, Performance, Security) left no home for networking, backend and web work, or AI and ML.

## Decision
The topics are Rust, Systems, Distributed, Networking, Web, Security and AI. Compilers, databases and performance are Systems; gossip and CRDTs are Distributed; web security stays in Security; ML posts sit in AI under an `ml` tag. A topic is a row the owner edits in Settings → Topics, so adding one (Go, say) needs no code, and a topic with no posts does not appear on Home or /topics until its first post is published. Security keeps its stored key `infosec`.

## Why
Seven is the smallest set that gives every area a home without a catch-all. The cards no longer assume a count: Home lists every topic, and the layout work for any count is board 48. Rejected: a "major" flag on topics (a second list to maintain) and keeping Performance (it overlaps every other topic).
