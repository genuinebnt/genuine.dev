# The assistant searches pages by words and meaning, and the meaning search scans exactly

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none (it changes the query of ADR-042's `nearest_chunks` from an index scan to an exact one)

## Context
Plan §9 asks for hybrid retrieval the assistant calls as a tool, with the scope filter in the query, and §8.5 asks that index against exact scan be decided by measurement. The HNSW index applies `where` after it has picked its candidates: on 10,000 synthetic chunks, a reader's query near topics that are all drafts got **no rows at all** through the index, and about 32 of 40 near public topics ([perf/retrieval-b4.md](../perf/retrieval-b4.md)). Chunks are also written by a task that runs after a save, so a failed or slow embedding leaves an earlier draft's text under a page that is now public, and reader search quoted those chunks.

## Decision
- Two tools, `site.passages` (published pages; owner and visitors) and `docs.passages` (every page; owner only). The scope is fixed when the tool is built, so no argument can widen it.
- `infra::retrieval` runs the word query and the meaning query concurrently and merges the two page rankings by reciprocal rank fusion (`domain::retrieval::fuse`, which memory recall now shares). Words are full text with any word counting (trigram spelling when none matches). No reranker.
- One passage per page, cut at query time from the stored `body_html` at its headings, with the heading's anchor. No stored chunk is ever returned by these tools.
- The meaning side is best effort: no key, the `Passages` switch off, the monthly cap, an error or more than 4 s all leave the words to answer alone.
- `embeddings_repo::nearest_chunks` orders by `(embedding <=> $q) + 0`, which the HNSW index cannot serve, and for `PublishedOnly` drops a chunk that is no longer a chunk of the published text.

## Why
Exact search is complete and, at this site's size (hundreds to a few thousand chunks), takes single-digit to tens of milliseconds. pgvector 0.8 can scan an index iteratively, but the version here (0.6.0) cannot and the gain starts far above this corpus. At 100,000 chunks the exact scan takes about 280 ms, over the 100 ms target of §8.1: measure again before the corpus is near that. A partial index per scope was rejected as more schema for the same result. The HNSW index stays: `/discover` uses it. Passages are cut from the page rather than from chunks so that staleness can never leak, at the cost of parsing a few pages per query.
