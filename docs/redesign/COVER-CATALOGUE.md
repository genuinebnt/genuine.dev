# Cover animation catalogue

How a cover works: `metadata.cover = {motif, seed}`; `motif` is an id in the catalogue, `seed` fixes the arrangement, speed, density and secondary tint. No choice means the site picks a drawing no other post is using (`lib/cover/defaults.ts`; ADR 2026-12-22-distinct-default-covers). Board: `CoverArt.dc.html`. ADR-093.

## Adding animations (one group = two files, so threads don't collide)

1. `frontend/lib/cover/catalogue/<family>.ts`: add rows with `variant(family, "Group")(id, label, idea, [concept keywords])`. Keywords are lower-case phrases; any one appearing in an article's title, headings, tags, summary or body makes the animation a suggestion.
2. `frontend/components/cover/motifs/<family>.tsx`: export a `MotifDraw` (`({int, float, pick, secs}) => svg`) in a 240×126 frame (y 12 to 138 is visible); register it in `motifs/index.ts` under the same id. Use the helpers `row`, `grid`, `staggered`, `cycle` and the classes in `_cover-art.scss` (`fl`, `lit`, `hot`, `ln`, `trace`, `band`, `a-*`); add a keyframe there only if none fits.
3. `cover.test.ts` fails if an id has no drawing, and draws every animation for several seeds. Keep animations time-based (CSS keyframes only), cheap (a few dozen elements) and meaningful: show the concept, not a generic shape.
4. Families other than `rust dist sec db sys` don't exist; put a new area under the closest family as a new sub-group. Compilers, algorithms, data structures, OS, architecture, graphics, cloud, DevOps: see the batch plan.

## Batch plan

| Batch | Groups | Owner |
|---|---|---|
| 1 (merged) | Infrastructure, Rust 9, Distributed 9, Security 19 | cover thread |
| 2 | Security rest: crypto modes/RSA/DH/padding oracle, web (CSRF, SSRF, JWT, auth), forensics, reversing (unpacking, hex dump), pentesting (recon, port scan, privilege escalation, pivoting, MITM, cracking) | cover thread |
| 3 | Rust topics, atomics and memory ordering (acquire/release, seq-cst, ABA, false sharing, fences), Distributed (CAP, consistency models, 2PC, CRDTs, scaling, system design) | cover thread |
| 4 | Databases and caching, indexing, ANN, search (inverted index, BM25, HNSW, IVF, LSH) | parallel thread |
| 5 (merged) | Compilers 12, algorithms 15, data structures 10, hashing 6 (`catalogue/cs.ts`, `motifs/compilers|algorithms|structures|hashing.tsx`; scripted motion helper `motifs/script.tsx`) | parallel thread |
| 6 | Systems: OS, architecture, hardware, graphics, performance, low-level, concurrency primitives, networking | parallel thread |
| 7 (merged) | Cloud, DevOps, microservices (34, `catalogue/cloud.ts`) | parallel thread |
| 8 (merged) | Web applications, design patterns, idiomatic patterns, tips and tricks: 37 rows in `catalogue/web.ts` under Systems | parallel thread |

## Drafted for batch 2 (security rows removed from batch 1 until drawn)

Stack canary and the rest of batch 1 are done. Not yet drawn: ASLR, GOT overwrite, NOP sled, integer/heap variants, TOCTOU, unpacking, hex dump, key exchange, block cipher modes, padding oracle, RSA modulus, bit flips, CSRF, SSRF, JWT tampering, file carving, memory forensics, event timeline, sandbox escape, side channel. Keywords for these were drafted with the ideas; rewrite them when drawing.

## Sequenced animations (six slots)

For a story with order (request → hop → response) give every element the same cycle (`at(kind, slot, seconds)` / `leg` / `over` in `motifs/slots.tsx`). The cycle is six equal slots: `leg` moves a packet by `--dx/--dy` in its slot, `on` lights an element only then, `from`/`until` keep it shown after/before, `a-half-a/b` swap before/after. Reduced motion shows the finished state.
