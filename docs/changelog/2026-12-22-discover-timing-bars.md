## Discover: search-time bars stay inside their card

- The HNSW index bar was measured against the exhaustive time, so it drew past the card whenever the index was the slower search (4.0 ms against 3.7 ms was 108%). Both bars are now measured against the slower of the two, and use the shared `Meter`.
- The embedding size no longer wraps its unit onto a line of its own.
