# B4: retrieval (AGENT-PLAN §8.6, §9)

Measured 2026-12-22 in a cloud sandbox (4 cores, 15 GB, PostgreSQL 16.16, **pgvector 0.6.0**; production runs `pgvector/pgvector:pg17`, whose pgvector version was not checked). Debug build; the time is almost all in Postgres. One run each on shared hardware, so read the milliseconds as sizes, not as figures to gate on.

```sh
cargo test --test retrieval_bench -- --ignored --nocapture                       # 1k and 10k chunks
BENCH_CHUNKS=100000 cargo test --test retrieval_bench -- --ignored --nocapture   # 100k
```

The vectors are random points around 64 topic centres, not real embeddings. Latency and what filtering does to an index scan carry over; **how much the index recalls on real text does not**. One page in five is a draft, and every page of four topics. 50 queries of 40 nearest chunks each, published pages only.

| Chunks | Query near | Exact p50 / p95 | HNSW p50 / p95 | HNSW recall@40 | HNSW rows of 40 (fewest) |
|---|---|---|---|---|---|
| 1,000 | public topics | 3.1 / 3.8 ms | 1.3 / 1.8 ms | 0.77 | 31.0 (18) |
| 1,000 | all-draft topics | 3.0 / 4.2 ms | 1.1 / 1.8 ms | 0.40 | 16.2 (11) |
| 10,000 | public topics | 29 / 42 ms | 2.1 / 3.0 ms | 0.80 | 31.8 (27) |
| 10,000 | all-draft topics | 35 / 47 ms | 1.9 / 5.4 ms | **0.00** | **0.0 (0)** |
| 100,000 | public topics | 240 / 284 ms | 6.2 / 8.8 ms | 0.75 | 31.3 (8) |
| 100,000 | all-draft topics | 238 / 275 ms | 5.6 / 11 ms | **0.00** | **0.8 (0)** |

The index was forced for the HNSW columns. Left to itself the planner did not use it at 1,000 chunks and did at 10,000 and above, which is where reader search would have come back empty.

The whole hybrid search (words, vectors, fusion, passages), without the embedding call: p50 6 ms / p95 8 ms at 1k, 52 / 67 ms at 10k, 281 / 312 ms at 100k.

**Decision:** exact scan (ADR 2026-12-22-hybrid-retrieval-exact-scan). Measure again before the site nears 100,000 chunks (about 10,000 posts).

## The word-only fallback on the sample articles

`cargo test --test retrieval_eval -- --nocapture`: 26 questions over the 12 sample articles (and the other sample pages as distractors), written by the assistant that built the search. **Not** the owner's questions, and **no embedding model ran**, so this says nothing about hybrid against vector-only.

| | Right article first | In the first five | Mean reciprocal rank |
|---|---|---|---|
| `site.passages`, words only | 25 / 26 | 26 / 26 | 0.98 |
| `site.search` (needs every word) | 21 / 26 | 21 / 26 | 0.81 |

- The passage came from a section that was expected to answer in **15 of 26** (11 before passages were scored by BM25 with stems; that change was made after seeing the first result, on these same questions). The misses are mostly the article's opening or a closing summary.
- **All 4 of 4 off-topic questions still got passages**: nothing sets a relevance floor. The tool tells the model a passage may not answer.
