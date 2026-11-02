import { variant, type CoverVariant } from "./types";

const storage = variant("db", "Storage engines");
const query = variant("db", "Queries and transactions");
const cache = variant("db", "Caching");

export const DB_CATALOGUE: CoverVariant[] = [
  storage("db-btree", "B-tree lookup", "A search descends a B-tree from the root through one inner node to a leaf, lighting each node in turn.", ["b-tree", "btree", "b+tree", "index lookup", "page", "node fanout"]),
  storage("db-btree-split", "B-tree node split", "A full B-tree node splits in two and pushes its middle key up into a new parent.", ["node split", "page split", "b-tree insert", "rebalancing", "fanout"]),
  storage("db-lsm", "LSM compaction", "Writes fill a memtable, flush to level 0 and cascade into ever larger sorted files.", ["lsm", "log-structured merge", "memtable", "sstable", "compaction", "rocksdb", "leveldb", "write amplification"]),
  storage("db-wal", "Write-ahead log", "Each change is appended to the log first; the table pages are updated afterwards.", ["write-ahead log", "wal", "fsync", "durability", "redo log", "journal"]),
  storage("db-mvcc", "MVCC versions", "A row's versions form a chain; one reader keeps its old snapshot while another moves to the newest.", ["mvcc", "multi-version", "snapshot", "row version", "vacuum", "read consistency"]),
  storage("db-slotted-page", "Slotted page", "Slot entries grow from the front of a page and tuples from the back, until the free space between them runs out.", ["slotted page", "page layout", "tuple", "heap file", "free space", "storage engine"]),
  storage("db-buffer-pool", "Buffer pool clock", "A clock hand sweeps the page frames, evicting the first one not used since its last pass.", ["buffer pool", "buffer manager", "clock sweep", "page eviction", "page cache", "shared buffers"]),
  storage("db-columnar", "Row vs column store", "A row store reads a whole record; a column store reads only the column an aggregate needs.", ["columnar", "column store", "row store", "olap", "oltp", "parquet", "analytics", "clickhouse"]),
  storage("db-index-vs-scan", "Index vs full scan", "A sequential scan sweeps every row while an index lookup walks three nodes to the one it wants.", ["index scan", "full table scan", "seq scan", "sequential scan", "indexing", "explain", "missing index"]),
  query("db-planner", "Query planner", "Two candidate plans are costed and the cheaper one is chosen.", ["query planner", "query optimizer", "cost-based", "explain analyze", "execution plan", "statistics", "cardinality"]),
  query("db-hash-join", "Hash join", "The small side builds a hash table; each row of the large side probes one bucket.", ["hash join", "join", "build side", "probe", "hash table", "sql join"]),
  query("db-nested-loop", "Nested-loop join", "For every outer row, the inner side is scanned end to end.", ["nested loop", "nested-loop join", "join order", "n+1", "sql join"]),
  query("db-merge-join", "Sort-merge join", "Two sorted inputs advance a pointer each; equal keys line up and join.", ["merge join", "sort-merge", "sorted input", "sql join", "external sort"]),
  query("db-isolation", "Isolation levels", "A second transaction reads data the first has not yet committed, then the first commits.", ["isolation level", "dirty read", "read committed", "repeatable read", "serializable", "transaction", "phantom read", "anomaly"]),
  query("db-deadlock", "Deadlock", "Two transactions each hold a lock and wait for the other's, forming a cycle.", ["deadlock", "lock", "two-phase locking", "wait-for graph", "lock contention", "row lock"]),
  query("db-replication-stream", "Replication stream", "The primary streams its log entries to replicas, each applying them a little later.", ["replication", "replica", "replication lag", "read replica", "binlog", "streaming replication", "primary"]),
  cache("cache-lru", "LRU cache", "A used entry jumps to the front of the list while the entry at the back is evicted.", ["lru", "least recently used", "eviction", "cache eviction", "linked list", "cache"]),
  cache("cache-lfu", "LFU cache", "Entries carry hit counts and the one with the fewest is evicted.", ["lfu", "least frequently used", "frequency", "eviction", "hit count", "cache"]),
  cache("cache-aside", "Cache-aside", "A hit answers from the cache; a miss reads the database and fills the cache on the way back.", ["cache-aside", "lazy loading", "cache miss", "cache hit", "redis", "memcached", "read-through"]),
  cache("cache-write-through", "Write-through", "Every write is stored in the cache and the database before it is acknowledged.", ["write-through", "write policy", "cache consistency", "synchronous write"]),
  cache("cache-write-back", "Write-back", "The cache absorbs writes and flushes the dirty entries to the database later, in a batch.", ["write-back", "write-behind", "dirty", "flush", "batch write", "write policy"]),
  cache("cache-invalidation", "Cache invalidation", "When the source changes a ripple marks every cached copy stale, and each is refilled on its next read.", ["cache invalidation", "stale", "invalidate", "purge", "cache coherence", "two hard things"]),
  cache("cache-cdn", "CDN edge cache", "Users are served from the nearest edge; only a miss travels to the origin.", ["cdn", "edge", "origin", "edge cache", "cloudflare", "cache-control", "content delivery"]),
  cache("cache-stampede", "Cache stampede", "A hot key expires and every waiting request hits the database at once.", ["cache stampede", "thundering herd", "dogpile", "hot key", "request coalescing", "singleflight"]),
  cache("cache-ttl", "Time to live", "Each entry's remaining lifetime drains; at zero it is dropped and loaded again.", ["ttl", "time to live", "expiry", "expiration", "cache expiry", "max-age"]),
];
