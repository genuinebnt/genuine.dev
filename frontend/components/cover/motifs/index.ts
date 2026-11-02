import type { MotifDraw } from "./draw";
import * as dist from "./dist";
import * as rust from "./rust";
import * as sec from "./sec";

/** Drawing code by catalogue id. A catalogue row without an entry here fails `cover.test.ts`. */
export const MOTIF_DRAWS: Record<string, MotifDraw> = {
  "rust-tape": rust.rustTape,
  "rust-borrow": rust.rustBorrow,
  "rust-lifetimes": rust.rustLifetimes,
  "rust-cas": rust.rustCas,
  "rust-trait": rust.rustTrait,
  "rust-macro": rust.rustMacro,
  "rust-future": rust.rustFuture,
  "rust-unsafe": rust.rustUnsafe,
  "rust-branch": rust.rustBranch,

  "dist-orbit": dist.distOrbit,
  "dist-raft": dist.distRaft,
  "dist-shard": dist.distShard,
  "dist-partition": dist.distPartition,
  "dist-clocks": dist.distClocks,
  "dist-gossip": dist.distGossip,
  "dist-replica": dist.distReplica,
  "dist-quorum": dist.distQuorum,
  "dist-mesh": dist.distMesh,

  "sec-stack-overflow": sec.secStackOverflow,
  "sec-heap-overflow": sec.secHeapOverflow,
  "sec-int-overflow": sec.secIntOverflow,
  "sec-format-string": sec.secFormatString,
  "sec-uaf": sec.secUaf,
  "sec-rop": sec.secRop,
  "sec-canary": sec.secCanary,
  "sec-disasm": sec.secDisasm,
  "sec-cfg": sec.secCfg,
  "sec-arm-regs": sec.secArmRegs,
  "sec-x86-regs": sec.secX86Regs,
  "sec-debugger": sec.secDebugger,
  "sec-symmetric": sec.secSymmetric,
  "sec-asymmetric": sec.secAsymmetric,
  "sec-hash": sec.secHash,
  "sec-xss": sec.secXss,
  "sec-sqli": sec.secSqli,
  "sec-pcap": sec.secPcap,
  "sec-scan": sec.secScan,
};
