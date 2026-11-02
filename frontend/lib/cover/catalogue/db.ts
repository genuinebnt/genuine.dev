import { variant, type CoverVariant } from "./types";

const storage = variant("db", "Storage engines");
const query = variant("db", "Queries and transactions");
const cache = variant("db", "Caching");
const search = variant("db", "Indexing and search");
const vector = variant("db", "Vectors and ANN");

export const DB_CATALOGUE: CoverVariant[] = [
  storage("db-btree", "B-tree lookup", "A search descends a B-tree from the root through one inner node to a leaf, lighting each node in turn.", ["b-tree", "btree", "b+tree", "index lookup", "page", "node fanout", "postgres index", "database index"]),
  storage("db-btree-split", "B-tree node split", "A full B-tree node splits in two and pushes its middle key up into a new parent.", ["node split", "page split", "b-tree insert", "rebalancing", "fanout"]),
  storage("db-lsm", "LSM compaction", "Writes fill a memtable, flush to level 0 and cascade into ever larger sorted files.", ["lsm", "log-structured merge", "memtable", "sstable", "compaction", "rocksdb", "leveldb", "write amplification"]),
  storage("db-wal", "Write-ahead log", "Each change is appended to the log first; the table pages are updated afterwards.", ["write-ahead log", "wal", "fsync", "durability", "redo log", "journal", "postgres wal"]),
  storage("db-mvcc", "MVCC versions", "A row's versions form a chain; one reader keeps its old snapshot while another moves to the newest.", ["mvcc", "multi-version", "snapshot", "row version", "vacuum", "read consistency", "postgres", "postgresql"]),
  storage("db-slotted-page", "Slotted page", "Slot entries grow from the front of a page and tuples from the back, until the free space between them runs out.", ["slotted page", "page layout", "tuple", "heap file", "free space", "storage engine"]),
  storage("db-buffer-pool", "Buffer pool clock", "A clock hand sweeps the page frames, evicting the first one not used since its last pass.", ["buffer pool", "buffer manager", "clock sweep", "page eviction", "page cache", "shared buffers"]),
  storage("db-columnar", "Row vs column store", "A row store reads a whole record; a column store reads only the column an aggregate needs.", ["columnar", "column store", "row store", "olap", "oltp", "parquet", "analytics", "clickhouse"]),
  storage("db-index-vs-scan", "Index vs full scan", "A sequential scan sweeps every row while an index lookup walks three nodes to the one it wants.", ["index scan", "full table scan", "seq scan", "sequential scan", "indexing", "missing index", "explain analyze", "query plan"]),
  query("db-planner", "Query planner", "Two candidate plans are costed and the cheaper one is chosen.", ["query planner", "query optimizer", "cost-based", "explain analyze", "execution plan", "statistics", "cardinality", "postgres", "postgresql", "mysql", "sqlite"]),
  query("db-hash-join", "Hash join", "The small side builds a hash table; each row of the large side probes one bucket.", ["hash join", "join", "build side", "probe", "hash table", "sql join"]),
  query("db-nested-loop", "Nested-loop join", "For every outer row, the inner side is scanned end to end.", ["nested loop", "nested-loop join", "join order", "n+1", "sql join"]),
  query("db-merge-join", "Sort-merge join", "Two sorted inputs advance a pointer each; equal keys line up and join.", ["merge join", "sort-merge", "sorted input", "sql join", "external sort"]),
  query("db-isolation", "Isolation levels", "A second transaction reads data the first has not yet committed, then the first commits.", ["isolation level", "dirty read", "read committed", "repeatable read", "serializable", "transaction", "phantom read", "anomaly"]),
  query("db-deadlock", "Deadlock", "Two transactions each hold a lock and wait for the other's, forming a cycle.", ["deadlock", "two-phase locking", "wait-for graph", "lock contention", "row lock", "locks", "locking"]),
  query("db-replication-stream", "Replication stream", "The primary streams its log entries to replicas, each applying them a little later.", ["replication", "replica", "replication lag", "read replica", "binlog", "streaming replication", "primary"]),
  cache("cache-lru", "LRU cache", "A used entry jumps to the front of the list while the entry at the back is evicted.", ["lru", "least recently used", "eviction", "cache eviction", "linked list", "cache"]),
  cache("cache-lfu", "LFU cache", "Entries carry hit counts and the one with the fewest is evicted.", ["lfu", "least frequently used", "frequency", "eviction", "hit count", "cache"]),
  cache("cache-aside", "Cache-aside", "A hit answers from the cache; a miss reads the database and fills the cache on the way back.", ["cache-aside", "lazy loading", "cache miss", "cache hit", "redis", "memcached", "read-through"]),
  cache("cache-write-through", "Write-through", "Every write is stored in the cache and the database before it is acknowledged.", ["write-through", "write policy", "cache consistency", "synchronous write"]),
  cache("cache-write-back", "Write-back", "The cache absorbs writes and flushes the dirty entries to the database later, in a batch.", ["write-back", "write-behind", "dirty", "flush", "batch write", "write policy"]),
  cache("cache-invalidation", "Cache invalidation", "When the source changes a ripple marks every cached copy stale, and each is refilled on its next read.", ["cache invalidation", "stale", "invalidate", "purge", "cache coherence", "two hard things"]),
  cache("cache-cdn", "CDN edge cache", "Users are served from the nearest edge; only a miss travels to the origin.", ["cdn", "edge", "origin", "edge cache", "cloudflare", "cache-control", "content delivery", "cloudfront", "point of presence", "cache miss"]),
  cache("cache-stampede", "Cache stampede", "A hot key expires and every waiting request hits the database at once.", ["cache stampede", "thundering herd", "dogpile", "hot key", "request coalescing", "singleflight"]),
  cache("cache-ttl", "Time to live", "Each entry's remaining lifetime drains; at zero it is dropped and loaded again.", ["ttl", "time to live", "expiry", "expiration", "cache expiry", "max-age"]),
  search("search-inverted", "Inverted index", "Terms point at the documents containing them; a query reads only its terms' posting lists.", ["inverted index", "posting list", "full-text search", "elasticsearch", "lucene", "term dictionary", "tantivy"]),
  search("search-bm25", "BM25 ranking", "Term frequency saturates, and the best-scored documents are ranked first.", ["bm25", "tf-idf", "relevance", "ranking", "scoring", "term frequency"]),
  search("search-trie", "Trie autocomplete", "A prefix walks down shared letters and the words below it are the completions.", ["trie", "prefix tree", "autocomplete", "typeahead", "prefix search"]),
  search("search-tokenize", "Analysis pipeline", "Text is split into tokens, normalised and stripped of stop words before indexing.", ["tokenizer", "tokenization", "stop words", "stemming", "analyzer", "normalization"]),
  search("search-scatter-gather", "Scatter-gather query", "A coordinator fans a query out to every shard and merges their best hits.", ["scatter-gather", "scatter gather", "distributed search", "shard", "coordinator", "top-k merge"]),
  search("search-fuzzy", "Edit distance", "Edit distance fills a grid diagonally and the cheapest path through it is the best match.", ["edit distance", "levenshtein", "fuzzy search", "fuzzy matching", "typo"]),
  search("search-btree-vs-lsm", "B-tree vs LSM", "A B-tree rewrites pages in place while an LSM tree appends and merges in the background.", ["b-tree vs lsm", "lsm vs b-tree", "write amplification", "read amplification", "storage engine", "append-only"]),
  vector("vec-embedding", "Embedding space", "Similar meanings land close together; the nearest points to a query are its results.", ["embedding", "embeddings", "semantic search", "vector search", "nearest neighbor", "knn", "similarity search", "vector database"]),
  vector("vec-hnsw", "HNSW search", "A search enters at the sparse top layer and drops a layer each time it stops improving.", ["hnsw", "navigable small world", "approximate nearest neighbor", "ann", "proximity graph", "vector index"]),
  vector("vec-ivf", "IVF buckets", "Vectors are bucketed by nearest centroid and a query searches only the closest few buckets.", ["ivf", "inverted file", "centroid", "k-means", "nprobe", "faiss", "voronoi"]),
  vector("vec-lsh", "Locality-sensitive hashing", "Random hyperplanes cut the space; points on the same side of all of them share a bucket.", ["lsh", "locality-sensitive hashing", "hyperplane", "random projection", "minhash", "hash bucket"]),
  vector("vec-pq", "Product quantization", "A long vector is cut into chunks and each is replaced by the index of its nearest codebook entry.", ["product quantization", "quantization", "codebook", "vector compression", "scalar quantization"]),
  vector("vec-cosine", "Cosine similarity", "Similarity is the angle between two vectors rather than the distance between their tips.", ["cosine similarity", "dot product", "angle", "embedding similarity", "unit vector", "distance metric"]),
];
