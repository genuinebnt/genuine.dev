import { variant, type CoverVariant } from "./types";

const exploit = variant("sec", "Binary exploitation");
const reversing = variant("sec", "Reversing");
const crypto = variant("sec", "Cryptography");
const web = variant("sec", "Web");
const forensics = variant("sec", "Forensics");
const other = variant("sec", "Recon and defence");

export const SEC_CATALOGUE: CoverVariant[] = [
  exploit("sec-stack-overflow", "Stack overflow", "writes running past a buffer over the saved return address", ["stack overflow", "buffer overflow", "stack smashing", "return address", "saved rip", "strcpy", "gets(", "bof"]),
  exploit("sec-heap-overflow", "Heap overflow", "a write crossing into the next heap chunk's header", ["heap overflow", "heap", "malloc", "chunk", "tcache", "fastbin", "unlink", "house of"]),
  exploit("sec-int-overflow", "Integer overflow", "a counter filling and wrapping back to zero", ["integer overflow", "integer underflow", "wraparound", "signedness", "truncation", "off-by-one", "size_t"]),
  exploit("sec-format-string", "Format string", "format tokens reading values off the stack", ["format string", "printf", "%n", "%x", "%s", "fmt string", "arbitrary read"]),
  exploit("sec-uaf", "Use after free", "a dangling pointer to a chunk that was freed and reused", ["use after free", "use-after-free", "uaf", "dangling pointer", "double free", "free()", "type confusion"]),
  exploit("sec-rop", "ROP chain", "returns hopping between code gadgets", ["rop", "return-oriented", "gadget", "ret2libc", "ret2plt", "ret2csu", "nx", "dep", "srop"]),
  exploit("sec-canary", "Stack canary", "an overflow tripping the canary before the return", ["canary", "stack protector", "stack cookie", "stack-protector", "__stack_chk_fail"]),

  reversing("sec-disasm", "Disassembly", "instruction rows walked top to bottom", ["disassembl", "objdump", "ghidra", "ida", "radare", "assembly", "opcode", "mnemonic", "x86 instruction"]),
  reversing("sec-cfg", "Control-flow graph", "basic blocks with a branch and a lit path", ["control flow graph", "cfg", "basic block", "decompil", "branch", "conditional jump", "reverse engineering"]),
  reversing("sec-arm-regs", "ARM registers", "arguments flowing through r0 to r3 and the link register", ["arm", "aarch64", "arm64", "thumb", "link register", "r0", "aapcs", "armv"]),
  reversing("sec-x86-regs", "x86-64 registers", "arguments flowing through rdi, rsi, rdx, rcx", ["x86-64", "x86_64", "rax", "rdi", "rsi", "system v", "calling convention", "amd64", "intel syntax"]),
  reversing("sec-debugger", "Debugger stepping", "a step cursor with breakpoints and changing registers", ["debugger", "gdb", "breakpoint", "single step", "lldb", "x64dbg", "pwndbg", "watchpoint", "ptrace"]),

  crypto("sec-symmetric", "Symmetric", "one shared key locking and unlocking", ["symmetric", "aes", "chacha", "shared key", "secret key", "stream cipher", "des"]),
  crypto("sec-asymmetric", "Asymmetric", "a public key locking, a private key unlocking", ["asymmetric", "public key", "private key", "rsa", "elliptic", "ecc", "ecdsa", "signature", "pki"]),
  crypto("sec-hash", "Hashing", "inputs of any size mapped to a fixed digest that flips on change", ["hash", "sha-256", "sha256", "md5", "digest", "collision", "preimage", "avalanche", "hmac", "bcrypt"]),

  web("sec-xss", "Cross-site scripting", "a script slipped into a page and running", ["xss", "cross-site scripting", "script injection", "dom xss", "innerhtml", "csp", "sanitiz", "reflected"]),
  web("sec-sqli", "SQL injection", "a quote breaking out of a query and returning every row", ["sql injection", "sqli", "union select", "or 1=1", "blind sql", "prepared statement", "parameteri"]),

  forensics("sec-pcap", "Packet capture", "a packet stream with one conversation picked out", ["pcap", "wireshark", "packet capture", "tcpdump", "tshark", "network forensics", "follow stream", "dns exfil"]),

  other("sec-scan", "Scanner", "a scanner sweeping a grid and flagging cells", ["vulnerab", "scanner", "recon", "audit", "pentest", "nmap", "enumerat", "bug bounty"]),
];
