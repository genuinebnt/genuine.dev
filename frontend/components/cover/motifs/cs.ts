import type { MotifDraw } from "./draw";
import * as algorithms from "./algorithms";
import * as compilers from "./compilers";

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
};
