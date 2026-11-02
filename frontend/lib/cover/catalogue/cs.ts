import type { CoverVariant } from "./types";
import { variant } from "./types";

const compilers = variant("sys", "Compilers");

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
];
