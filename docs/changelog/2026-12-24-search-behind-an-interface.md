## Looking things up in the site's pages sits behind an interface

- **`agent_ports::stores::PageIndex`** ranks pages by words and by meaning and hands back the pages, with who may see what (`PageScope`) in every question. It has a version in memory (`agent-testkit`) and this app's (`infra/page_index.rs`, over `documents` and `document_embeddings`), both held to `page_index_conformance`. `site.passages` and `docs.passages` answer as before (plan §71.1).
- **`agent_core::retrieval`** now holds the merging of rankings and the choice of a passage, moved from `domain/retrieval.rs`, so any host of the assistant ranks the same way.
