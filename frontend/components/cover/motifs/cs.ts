import type { MotifDraw } from "./draw";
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
};
