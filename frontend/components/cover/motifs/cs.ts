import type { MotifDraw } from "./draw";
import * as algorithms from "./algorithms";
import * as crdt from "./crdt";
import * as compilers from "./compilers";
import * as dp from "./dp";
import * as hashing from "./hashing";
import * as structures from "./structures";

/** Motifs authored on the wide canvas (`WIDE` in `draw.tsx`) so they fill a card's cover frame; every other motif uses the narrow one. */
export const WIDE_CS_MOTIFS: ReadonlySet<string> = new Set(["cmp-lexer", "cmp-parser", "cmp-const-fold", "cmp-dead-code", "cmp-inline", "cmp-cfg", "cmp-regalloc", "cmp-isel", "cmp-mark-sweep", "cmp-copying-gc", "cmp-jit", "cmp-pipeline"]);

/** Drawings for the compilers, algorithms, data-structures and hashing groups (`catalogue/cs.ts`). */
export const CS_DRAWS: Record<string, MotifDraw> = {
  "cmp-lexer": compilers.cmpLexer,
  "cmp-parser": compilers.cmpParser,
  "cmp-const-fold": compilers.cmpConstFold,
  "cmp-dead-code": compilers.cmpDeadCode,
  "cmp-inline": compilers.cmpInline,
  "cmp-cfg": compilers.cmpIrCfg,
  "cmp-regalloc": compilers.cmpRegAlloc,
  "cmp-isel": compilers.cmpInstructionSelection,
  "cmp-mark-sweep": compilers.cmpMarkSweep,
  "cmp-copying-gc": compilers.cmpCopyingGc,
  "cmp-jit": compilers.cmpJit,
  "cmp-pipeline": compilers.cmpPipeline,

  "alg-bubble-sort": algorithms.algBubbleSort,
  "alg-insertion-sort": algorithms.algInsertionSort,
  "alg-quicksort": algorithms.algQuickSort,
  "alg-merge-sort": algorithms.algMergeSort,
  "alg-binary-search": algorithms.algBinarySearch,
  "alg-dp-table": algorithms.algDpTable,
  "alg-sliding-window": algorithms.algSlidingWindow,
  "alg-memoization": algorithms.algMemoization,
  "alg-bfs": algorithms.algBfs,
  "alg-dfs": algorithms.algDfs,
  "alg-dijkstra": algorithms.algDijkstra,
  "alg-toposort": algorithms.algTopologicalSort,
  "alg-backtracking": algorithms.algBacktracking,
  "alg-knapsack": dp.dpKnapsack,
  "alg-lcs": dp.dpLongestCommonSubsequence,
  "alg-edit-distance": dp.dpEditDistance,
  "crdt-g-counter": crdt.crdtGCounter,
  "crdt-lww-register": crdt.crdtLwwRegister,
  "crdt-or-set": crdt.crdtOrSet,
  "crdt-sequence": crdt.crdtSequence,
  "crdt-vector-clock": crdt.crdtVectorClocks,
  "alg-astar": algorithms.algAStar,
  "alg-mst": algorithms.algSpanningTree,
  "ds-segment-tree": algorithms.algSegmentTree,

  "ds-bst": structures.dsBst,
  "ds-avl-rotation": structures.dsAvlRotation,
  "ds-heap": structures.dsHeap,
  "ds-trie": structures.dsTrie,
  "ds-hash-table": structures.dsHashTable,
  "ds-skip-list": structures.dsSkipList,
  "ds-bloom-filter": structures.dsBloomFilter,
  "ds-union-find": structures.dsUnionFind,
  "ds-lru-cache": structures.dsLruCache,

  "hash-consistent-ring": hashing.hashConsistentRing,
  "hash-avalanche": hashing.hashAvalanche,
  "hash-linear-probing": hashing.hashLinearProbing,
  "hash-cuckoo": hashing.hashCuckoo,
  "hash-rendezvous": hashing.hashRendezvous,
  "hash-perfect": hashing.hashPerfect,
};
