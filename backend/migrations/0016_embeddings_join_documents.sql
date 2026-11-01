-- Similarity search now joins `documents` (infra::embeddings_repo::nearest_chunks)
-- instead of going through rig-postgres, whose fixed `(id, document, embedding)`
-- read shape forced a denormalized copy of each document's attribution onto every
-- chunk row. That copy is no longer read by anything.
alter table document_embeddings drop column document;
