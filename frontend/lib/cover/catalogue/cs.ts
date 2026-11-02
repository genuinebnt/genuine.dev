import type { CoverVariant } from "./types";
import { variant } from "./types";

const compilers = variant("sys", "Compilers");
const algorithms = variant("sys", "Algorithms");
const structures = variant("sys", "Data structures");
const hashing = variant("sys", "Hashing");

/** Compilers, algorithms, data structures and hashing; drawn in `components/cover/motifs/cs.ts`. */
export const CS_CATALOGUE: CoverVariant[] = [
  compilers("cmp-lexer", "Lexer", "A cursor scans source characters and each finished token drops into a typed chip below.", ["lexer", "lexing", "tokenizer", "tokenization", "scanner", "tokens"]),
  compilers("cmp-parser", "Parser", "A parse head walks the input while the syntax tree grows node by node.", ["parser", "parsing", "recursive descent", "ast", "abstract syntax tree", "grammar", "pratt"]),
  compilers("cmp-const-fold", "Constant folding", "Leaves of an expression collapse into their operator, which becomes one computed value.", ["constant folding", "constant propagation", "peephole", "optimisation pass", "optimization pass", "compiler optimization"]),
  compilers("cmp-dead-code", "Dead-code elimination", "Instructions nobody reads are struck out and the rest close up.", ["dead code", "dead-code elimination", "unused code", "liveness", "tree shaking"]),
  compilers("cmp-inline", "Inlining", "A call is replaced by a copy of the callee's body, pushing the caller's code down.", ["inlining", "inline function", "function inlining", "call overhead", "monomorphization"]),
  compilers("cmp-cfg", "Control-flow graph", "A value flows through basic blocks, taking one branch of an if or going round a loop.", ["control flow graph", "basic block", "cfg", "ssa", "intermediate representation", "llvm ir", "mir", "ir"]),
  compilers("cmp-regalloc", "Register allocation", "Registers are handed out like graph colours so no two live values share one.", ["register allocation", "graph colouring", "graph coloring", "spilling", "interference graph", "linear scan"]),
  compilers("cmp-isel", "Instruction selection", "The tree is walked bottom-up and each node emits the machine instruction implementing it.", ["instruction selection", "code generation", "codegen", "backend", "assembly", "machine code", "tree tiling"]),
  compilers("cmp-mark-sweep", "Mark and sweep", "The mark phase lights everything reachable from the roots; the sweep frees what stayed dark.", ["mark and sweep", "mark-sweep", "garbage collection", "garbage collector", "gc roots", "reachability", "tracing gc"]),
  compilers("cmp-copying-gc", "Copying collector", "Live objects are copied into a fresh half of the heap, packed together; the old half is dropped whole.", ["copying collector", "semispace", "compacting gc", "generational gc", "cheney", "heap compaction"]),
  compilers("cmp-jit", "JIT compilation", "An interpreter crawls a loop; once the counter marks it hot the loop is compiled and the pointer races.", ["jit", "just-in-time", "hot loop", "tracing jit", "interpreter", "bytecode", "virtual machine"]),
  compilers("cmp-pipeline", "Compiler pipeline", "Source becomes tokens, a tree, blocks and machine code, one stage lighting after another.", ["compiler", "compilation pipeline", "compiler stages", "front end", "back end", "how compilers work"]),

  algorithms("alg-bubble-sort", "Bubble sort", "Neighbours that are out of order swap, so the largest bar bubbles to the end each pass.", ["bubble sort", "sorting algorithm", "sorting algorithms", "comparison sort", "swap adjacent"]),
  algorithms("alg-insertion-sort", "Insertion sort", "Each new bar slides left past larger ones into its place in the sorted prefix.", ["insertion sort", "sorted prefix", "adaptive sort", "timsort"]),
  algorithms("alg-quicksort", "Quicksort", "Everything smaller than the pivot is swapped to its left, then each side is sorted the same way.", ["quicksort", "quick sort", "pivot", "partition", "lomuto", "hoare"]),
  algorithms("alg-merge-sort", "Merge sort", "Sorted runs are merged pairwise, doubling in length until one run is left.", ["merge sort", "mergesort", "divide and conquer", "stable sort", "external sort"]),
  algorithms("alg-binary-search", "Binary search", "The search range halves around the midpoint each step until the target is found.", ["binary search", "bisect", "logarithmic search", "sorted array", "lower bound"]),
  algorithms("alg-dp-table", "Dynamic programming table", "A table fills cell by cell, each answer built from the neighbours above and to the left.", ["dynamic programming", "dp table", "knapsack", "longest common subsequence", "edit distance", "tabulation", "bottom-up"]),
  algorithms("alg-sliding-window", "Sliding window", "A window over an array widens until its sum is large enough, then narrows from the left.", ["sliding window", "two pointers", "two-pointer", "subarray", "window size"]),
  algorithms("alg-memoization", "Memoization", "Fibonacci's call tree with a memo: each value is computed once and every repeat is a cache hit.", ["memoization", "memoisation", "memo table", "overlapping subproblems", "fibonacci", "top-down dp"]),
  algorithms("alg-bfs", "Breadth-first search", "The search spreads outward from the start one layer at a time.", ["breadth-first", "breadth first", "bfs", "level order", "shortest path unweighted", "queue traversal"]),
  algorithms("alg-dfs", "Depth-first search", "One walker dives down a path as far as it goes, then backs up to the last junction with somewhere new to go.", ["depth-first", "depth first", "dfs", "graph traversal", "connected components", "cycle detection"]),
  algorithms("alg-dijkstra", "Dijkstra's shortest path", "Nodes are settled cheapest-first and the final route is traced back through predecessors.", ["dijkstra", "shortest path", "shortest paths", "weighted graph", "priority queue", "a*", "routing algorithm"]),
  algorithms("alg-toposort", "Topological sort", "Whatever has no prerequisite left is taken out, freeing the tasks that depended on it.", ["topological sort", "topological order", "dag", "dependency graph", "kahn's algorithm", "build order", "task scheduling"]),
  algorithms("alg-backtracking", "Backtracking", "Queens go down the board row by row; when a row has no safe square the search steps back and retries.", ["backtracking", "n-queens", "n queens", "constraint satisfaction", "sudoku", "search tree", "pruning"]),

  algorithms("alg-astar", "A* search", "Dijkstra steered by the straight-line distance to the goal, expanding far fewer nodes.", ["a*", "a-star", "a star", "heuristic search", "pathfinding", "admissible heuristic", "best-first"]),
  algorithms("alg-mst", "Minimum spanning tree", "Kruskal tries edges cheapest first and keeps only those joining two separate groups.", ["minimum spanning tree", "spanning tree", "kruskal", "prim's algorithm", "mst", "greedy algorithm"]),
  structures("ds-segment-tree", "Segment tree", "A range query is answered by the few nodes whose ranges exactly tile it.", ["segment tree", "range query", "range sum", "fenwick", "binary indexed tree", "interval tree", "lazy propagation"]),
  structures("ds-bst", "Binary search tree", "Values are inserted one by one, each walking left or right from the root to where it attaches.", ["binary search tree", "bst", "binary tree", "tree insertion", "inorder traversal", "red-black tree", "balanced tree"]),
  structures("ds-avl-rotation", "AVL rotation", "A right-heavy chain is rotated left: the middle node becomes the root and subtrees re-hang.", ["avl", "avl tree", "tree rotation", "rotation", "self-balancing", "red-black", "rebalancing"]),
  structures("ds-heap", "Binary heap", "A new value enters at the bottom and swaps upward with larger parents until the smallest is at the root.", ["heap", "binary heap", "priority queue", "min-heap", "max-heap", "heapify", "sift up", "heapsort", "heap sort"]),
  structures("ds-trie", "Trie", "Words walk down from the root, sharing the branches their prefix already has and growing new ones.", ["trie", "prefix tree", "autocomplete", "radix tree", "prefix search", "dictionary lookup"]),
  structures("ds-hash-table", "Hash table", "Every key is hashed to a bucket and appended to its chain, so colliding keys queue up.", ["hash table", "hash map", "hashmap", "hash collision", "chaining", "separate chaining", "dictionary", "load factor"]),
  structures("ds-skip-list", "Skip list", "The search runs along the sparse top level and drops down whenever the next stop would overshoot.", ["skip list", "skiplist", "express lane", "probabilistic data structure", "ordered map"]),
  structures("ds-bloom-filter", "Bloom filter", "Items set several bits each; any clear bit means certainly absent, all set means probably present.", ["bloom filter", "bloom", "false positive", "probabilistic membership", "membership test", "bit array"]),
  structures("ds-union-find", "Union-find", "Each union points one set's root at the other's, merging whole groups with one link.", ["union-find", "union find", "disjoint set", "disjoint-set", "path compression", "union by rank", "connected components"]),
  structures("ds-lru-cache", "LRU list", "Each access moves its item to the front; something new evicts the item at the back.", ["lru", "least recently used", "linked list", "doubly linked list", "eviction", "cache eviction policy"]),
  hashing("hash-consistent-ring", "Consistent hashing", "A new server on the ring takes over only the keys just before it.", ["consistent hashing", "hash ring", "virtual nodes", "vnodes", "sharding", "dynamo", "key redistribution"]),
  hashing("hash-avalanche", "Avalanche effect", "Flip one input bit and about half of the output bits change.", ["avalanche effect", "avalanche", "hash function", "diffusion", "murmur", "sha-256", "non-cryptographic hash"]),
  hashing("hash-linear-probing", "Linear probing", "A key whose slot is taken steps along to the next free one; runs of full slots lengthen later probes.", ["linear probing", "open addressing", "probing", "primary clustering", "robin hood hashing", "tombstone"]),
  hashing("hash-cuckoo", "Cuckoo hashing", "An insert may evict the resident key, which hops to its other table, until one lands on an empty slot.", ["cuckoo hashing", "cuckoo filter", "two-choice hashing", "eviction chain", "worst-case lookup"]),
  hashing("hash-rendezvous", "Rendezvous hashing", "Every node scores the key; the highest wins, and when it leaves only its keys move to the runner-up.", ["rendezvous hashing", "highest random weight", "hrw", "weighted hashing", "load balancing hash"]),
  hashing("hash-perfect", "Perfect hashing", "Keys colliding in one bucket get a private second-level table where every key lands alone.", ["perfect hashing", "minimal perfect hash", "collision-free", "static dictionary", "fks", "gperf"]),
];
