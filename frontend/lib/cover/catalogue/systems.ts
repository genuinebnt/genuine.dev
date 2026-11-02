import { variant, type CoverVariant } from "./types";

const os = variant("sys", "Operating systems");
const architecture = variant("sys", "Computer architecture");
const hardware = variant("sys", "Hardware");
const graphics = variant("sys", "Graphics");
const performance = variant("sys", "Performance");
const lowLevel = variant("sys", "Low-level programming");
const networking = variant("sys", "Networking");

/** Terms are substrings matched against an article, so each is long enough not to hit unrelated words. */
export const SYSTEMS_CATALOGUE: CoverVariant[] = [
  os("sys-inode", "Inode", "a directory entry leading to an inode whose pointers reach data blocks, one through an indirect block", ["inode", "filesystem", "file system", "ext4", "directory entry", "block pointer", "indirect block", "vfs", "hard link", "superblock"]),
  os("sys-clock-replacement", "Clock page replacement", "a clock hand sweeping a ring of frames, clearing reference bits until it finds a victim", ["clock algorithm", "second chance", "page replacement", "reference bit", "clock hand", "eviction policy", "working set"]),
  graphics("sys-mipmap", "Mipmaps", "a texture's half-size levels, the level in use changing as the surface recedes", ["mipmap", "mip level", "texture filtering", "trilinear", "anisotropic", "texture sampling", "level of detail"]),
  graphics("sys-double-buffer", "Double buffering", "one frame buffer shown while the other is drawn, then they swap", ["double buffering", "frame buffer", "framebuffer", "vsync", "page flip", "tearing", "swap chain", "back buffer"]),
  lowLevel("sys-linker", "Linker", "object files with unresolved symbols merging into one executable", ["linker", "linking", "symbol resolution", "relocation", "object file", "static library", "dynamic linking", "undefined reference"]),
  networking("sys-packet-loss", "Packet loss", "a packet dropped in transit, a gap at the receiver, then a retransmit", ["packet loss", "retransmit", "retransmission", "dropped packet", "lossy network", "selective ack", "forward error correction"]),

  os("sys-scheduler", "Scheduler", "ready processes taking turns on the CPU in time slices", ["scheduler", "scheduling", "round robin", "time slice", "context switch", "preempt", "cfs", "run queue"]),
  os("sys-paging", "Paging", "virtual pages mapped onto scattered physical frames, one page absent", ["paging", "virtual memory", "page table", "page fault", "address translation", "swap", "mmu"]),
  os("sys-page-walk", "Page-table walk", "a virtual address resolved through levels of page tables", ["page walk", "multi-level page", "radix tree", "tlb", "translation lookaside", "page directory"]),
  os("sys-interrupt", "Interrupt", "a device signal pausing the running code for a handler", ["interrupt", "irq", "isr", "handler", "exception", "trap", "polling", "dma"]),
  os("sys-syscall", "System call", "a request crossing the user and kernel boundary and back", ["syscall", "system call", "kernel mode", "user space", "kernel space", "ring 0", "ioctl", "vdso"]),
  os("sys-malloc", "Memory allocator", "a search over free and used blocks for a gap that fits", ["allocator", "malloc", "free list", "fragmentation", "first fit", "jemalloc", "slab", "arena", "heap allocation"]),
  os("sys-fork", "Process tree", "a process forking into children that fork again", ["fork", "process tree", "child process", "exec", "process creation", "init system", "zombie"]),
  os("sys-deadlock", "Deadlock", "threads and locks waiting on each other in a cycle", ["deadlock", "circular wait", "lock ordering", "livelock", "starvation", "dining philosophers", "wait-for"]),
  os("sys-mutex", "Mutex", "threads queuing for one lock into a critical section", ["mutex", "critical section", "lock contention", "spinlock", "semaphore", "mutual exclusion", "thread safe"]),
  os("sys-producer-consumer", "Producer and consumer", "a bounded queue filling and draining between two threads", ["producer", "consumer", "bounded buffer", "ring buffer", "channel", "backpressure", "message queue", "condition variable"]),

  architecture("sys-pipeline", "CPU pipeline", "instructions advancing through stages as a diagonal wave", ["pipeline", "pipelining", "instruction fetch", "pipeline stall", "hazard", "fetch decode", "superscalar"]),
  architecture("sys-cache-levels", "Memory hierarchy", "requests reaching L1, L2, L3 or main memory", ["cache hierarchy", "memory hierarchy", "l1 cache", "l2 cache", "l3 cache", "cache hit", "cache miss", "locality"]),
  architecture("sys-cache-sets", "Set-associative cache", "addresses landing in the sets and ways of a cache", ["associativity", "set-associative", "direct-mapped", "cache eviction", "lru", "cache replacement", "cache coherence"]),
  architecture("sys-branch-predict", "Branch prediction", "a saturating counter stepping between predict-taken states", ["branch predict", "misprediction", "speculative", "speculation", "saturating counter", "branchless", "likely"]),
  architecture("sys-out-of-order", "Out-of-order execution", "instructions executing in any order and retiring in program order", ["out-of-order", "reorder buffer", "tomasulo", "register renaming", "instruction-level", "retire", "reservation station"]),
  architecture("sys-simd", "SIMD", "one instruction acting on every lane of a vector at once", ["simd", "vectorization", "vectorize", "avx", "sse", "neon", "auto-vectoriz", "intrinsics"]),

  hardware("sys-logic-gate", "Logic gate", "two input signals combined into one output", ["logic gate", "boolean logic", "nand", "xor", "truth table", "combinational", "transistor"]),
  hardware("sys-alu", "Arithmetic logic unit", "two operand registers feeding an ALU and a result", ["arithmetic logic unit", "datapath", "operand", "cpu design", "register file", "instruction set", "microarchitecture"]),
  hardware("sys-ripple-carry", "Ripple-carry adder", "a carry bit passing from one full adder to the next", ["adder", "carry", "half adder", "full adder", "carry-lookahead", "binary addition", "two's complement"]),
  hardware("sys-sram", "Memory cell", "a bit held by two cross-coupled inverters in a loop", ["sram", "flip-flop", "latch", "memory cell", "register", "static ram", "bistable"]),
  hardware("sys-dram", "DRAM refresh", "leaking capacitor cells topped up by a refresh sweep", ["dram", "refresh", "capacitor", "rowhammer", "row buffer", "memory chip", "ddr"]),
  hardware("sys-bus", "Shared bus", "a message passing between devices over one shared wire", ["system bus", "data bus", "address bus", "pci", "pcie", "i2c", "spi bus", "bus arbitration", "memory-mapped"]),
  hardware("sys-cpu-gpu", "CPU and GPU", "a few strong cores beside a field of tiny parallel ones", ["gpu", "cpu vs", "parallel computing", "cuda", "compute shader", "throughput", "many-core", "opencl"]),

  graphics("sys-rasterize", "Rasterisation", "a triangle covering pixels row by row", ["rasteri", "pixel", "triangle", "scanline", "framebuffer", "anti-aliasing", "software renderer"]),
  graphics("sys-ray-trace", "Ray tracing", "rays leaving a camera, hitting a sphere and bouncing", ["ray trac", "path trac", "reflection", "global illumination", "ray casting", "bounding volume", "bvh"]),
  graphics("sys-shader", "Fragment shader", "every pixel shaded in parallel by the same program", ["shader", "fragment", "glsl", "hlsl", "wgsl", "webgl", "pixel shader", "fragment shader"]),
  graphics("sys-gpu-pipeline", "Graphics pipeline", "vertices flowing through assembly, rasteriser and fragments", ["graphics pipeline", "vertex", "vulkan", "opengl", "directx", "metal api", "draw call", "wgpu"]),

  performance("sys-flame-graph", "Flame graph", "stacked call frames sampled by a sweeping profiler", ["flame graph", "flamegraph", "profiler", "profiling", "perf record", "sampling", "hot path", "call stack"]),
  performance("sys-cache-line", "Cache lines", "neighbouring slots loaded together, the first access missing", ["cache line", "spatial locality", "prefetch", "64 byte", "data-oriented", "struct of arrays", "memory layout"]),
  performance("sys-false-sharing", "False sharing", "two cores fighting over one cache line", ["false sharing", "cache line bounce", "padding", "cache invalidation", "mesi", "contended", "cacheline"]),
  performance("sys-traversal-order", "Traversal order", "row-major against column-major walks through the same grid", ["row-major", "column-major", "loop order", "stride", "matrix traversal", "tiling", "loop interchange", "blocking"]),
  performance("sys-latency-ladder", "Latency ladder", "bars growing by orders of magnitude from cache to network", ["latency numbers", "order of magnitude", "nanosecond", "memory latency", "disk latency", "tail latency", "benchmark"]),

  lowLevel("sys-stack-frames", "Call stack", "frames pushed one by one and popped on return", ["stack frame", "call stack", "stack pointer", "calling convention", "return address", "recursion", "stack overflow"]),
  lowLevel("sys-endianness", "Byte order", "the bytes of a word reversed between big and little endian", ["endian", "byte order", "network byte order", "bit order", "serialization", "bswap", "struct layout"]),
  lowLevel("sys-address-space", "Address space", "heap growing up and stack growing down toward each other", ["address space", "memory layout", "heap and stack", "data segment", "text segment", "linker", "elf", "mmap"]),

  networking("sys-tcp-handshake", "TCP handshake", "SYN, SYN-ACK and ACK crossing between client and server", ["tcp", "handshake", "three-way", "syn", "socket", "connection setup", "listen backlog"]),
  networking("sys-congestion-control", "Congestion control", "a sawtooth window growing and halving on loss", ["congestion", "aimd", "slow start", "cwnd", "bbr", "bufferbloat", "packet loss", "retransmit"]),
  networking("sys-sliding-window", "Sliding window", "a window of in-flight packets moving as acknowledgements return", ["sliding window", "flow control", "acknowledg", "selective ack", "window size", "in-flight", "throughput delay"]),
  networking("sys-tls-handshake", "TLS handshake", "hello messages, a key exchange, then an encrypted channel", ["tls", "https", "certificate", "ssl", "key exchange", "cipher suite", "mtls", "x.509"]),
  networking("sys-dns-resolution", "DNS resolution", "a resolver asking root, TLD and authoritative servers", ["dns", "resolver", "nameserver", "domain name", "dnssec", "record type", "ttl", "cname"]),
  networking("sys-http-multiplexing", "HTTP multiplexing", "frames of several streams interleaved on one connection", ["http/2", "http/3", "multiplex", "quic", "head-of-line", "grpc", "server push", "websocket"]),
  networking("sys-routing", "Routing", "a packet choosing a path across a mesh of routers", ["routing", "router", "bgp", "ospf", "shortest path", "hop", "packet switching", "internet protocol", "ip address"]),
];
