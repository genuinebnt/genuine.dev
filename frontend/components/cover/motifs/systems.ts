import type { MotifDraw } from "./draw";
import * as extra from "./systems-extra";
import * as hardware from "./systems-hw";
import * as net from "./systems-net";
import * as os from "./systems-os";
import * as perf from "./systems-perf";

/** Drawing code for the systems batch: OS, architecture, hardware, graphics, performance, low-level and networking. */
export const SYSTEMS_DRAWS: Record<string, MotifDraw> = {
  "sys-inode": extra.sysInode,
  "sys-mipmap": extra.sysMipmap,
  "sys-double-buffer": extra.sysDoubleBuffer,
  "sys-clock-replacement": extra.sysClockReplacement,
  "sys-linker": extra.sysLinker,
  "sys-packet-loss": extra.sysPacketLoss,

  "sys-scheduler": os.sysScheduler,
  "sys-paging": os.sysPaging,
  "sys-page-walk": os.sysPageWalk,
  "sys-interrupt": os.sysInterrupt,
  "sys-syscall": os.sysSyscall,
  "sys-malloc": os.sysMalloc,
  "sys-fork": os.sysFork,
  "sys-deadlock": os.sysDeadlock,
  "sys-mutex": os.sysMutex,
  "sys-producer-consumer": os.sysProducerConsumer,

  "sys-pipeline": os.sysPipeline,
  "sys-cache-levels": os.sysCacheLevels,
  "sys-cache-sets": os.sysCacheSets,
  "sys-branch-predict": os.sysBranchPredict,
  "sys-out-of-order": os.sysOutOfOrder,
  "sys-simd": os.sysSimd,

  "sys-logic-gate": hardware.sysLogicGate,
  "sys-alu": hardware.sysAlu,
  "sys-ripple-carry": hardware.sysRippleCarry,
  "sys-sram": hardware.sysSram,
  "sys-dram": hardware.sysDram,
  "sys-bus": hardware.sysBus,
  "sys-cpu-gpu": hardware.sysCpuGpu,

  "sys-rasterize": hardware.sysRasterize,
  "sys-ray-trace": hardware.sysRayTrace,
  "sys-shader": hardware.sysShader,
  "sys-gpu-pipeline": hardware.sysGpuPipeline,

  "sys-flame-graph": perf.sysFlameGraph,
  "sys-cache-line": perf.sysCacheLine,
  "sys-false-sharing": perf.sysFalseSharing,
  "sys-traversal-order": perf.sysTraversalOrder,
  "sys-latency-ladder": perf.sysLatencyLadder,

  "sys-stack-frames": perf.sysStackFrames,
  "sys-endianness": perf.sysEndianness,
  "sys-address-space": perf.sysAddressSpace,

  "sys-tcp-handshake": net.sysTcpHandshake,
  "sys-congestion-control": net.sysCongestionControl,
  "sys-sliding-window": net.sysSlidingWindow,
  "sys-tls-handshake": net.sysTlsHandshake,
  "sys-dns-resolution": net.sysDnsResolution,
  "sys-http-multiplexing": net.sysHttpMultiplexing,
  "sys-routing": net.sysRouting,
};
