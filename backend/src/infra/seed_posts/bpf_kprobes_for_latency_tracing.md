:::meta-pills
Subsystem | Linux kernel
Hook | kprobe and kretprobe
Output | latency histogram
Risk | observer overhead
:::

eBPF started as "run tiny programs in the kernel safely." For observability, **kprobes**
let you attach at function entry/return and export histograms without a custom kernel
module — until you overdo it and measure the observer more than the system.

The appeal is easy to state. A service is slow now and then, the application metrics say
the time goes "somewhere in the send", and you would like to look inside the kernel
without rebuilding it, rebooting it, or stopping the process. A BPF program is a small
piece of bytecode that you load at run time, that the kernel checks before accepting,
and that runs each time a chosen event happens.

:::callout info "Three words that matter"
The **hook** is where your program runs, the **map** is where it keeps state, and the **verifier** is what decides whether it may run at all.
:::

:::section the hook
:::

## What a kprobe gives you

Attach to `tcp_sendmsg`, record timestamp delta to userspace, aggregate p99 latency.
No recompile, no `printk` spam — verifier-checked bytecode instead.

A kprobe can be placed on nearly any kernel function. When execution reaches it, the
kernel runs your program with access to the registers, and therefore to the function's
arguments, then carries on. A kretprobe does the same when the function returns. Timing
a function means using both: note the clock on the way in, subtract on the way out.

```c filename="latency.bpf.c" highlight="1"
SEC("kprobe/tcp_sendmsg")
int BPF_KPROBE(tcp_sendmsg_entry) {
    // store start ts keyed by pid/tid
    return 0;
}
```

:::grid
:::gitem kprobe
Runs at function entry. Can read the arguments.
:::
:::gitem kretprobe
Runs at return. Can read the return value.
:::
:::gitem tracepoint
A hook the kernel developers placed on purpose, with a much more stable format.
:::
:::gitem fentry and fexit
Newer, cheaper function hooks built on BPF trampolines. Need kernel type information (BTF).
:::
:::gitem perf event
Fires on a timer or hardware counter. The basis of sampling profilers.
:::
:::gitem uprobe
The same idea as a kprobe, for a function in a userspace program.
:::
:::

:::callout warn "Kernel functions are not an API"
A kprobe names an internal symbol. It can be renamed, change its arguments or be inlined away in the next kernel, so check that the symbol exists on the machine you are tracing.
:::

:::section load, attach, measure
:::

## The life of one probe

From a source file to a number on your screen.

:::diagram-sequence
:::step "Load. The loader hands the bytecode and map definitions to the kernel, and the verifier walks the program before accepting it."
<svg viewBox="0 0 640 254" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Life of a latency probe, step 1">
<defs><marker id="bkl-s1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="16" width="150" height="40" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="85.0" y="40.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">application</text>
<rect x="230" y="10" width="180" height="180" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="320" y="30" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">tcp_sendmsg</text>
<rect x="245" y="44" width="150" height="30" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="320.0" y="63.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">entry probe</text>
<rect x="245" y="94" width="150" height="30" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="320.0" y="113.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">function body</text>
<rect x="245" y="146" width="150" height="30" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="320.0" y="165.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">return probe</text>
<rect x="460" y="40" width="170" height="40" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="545.0" y="64.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">start map</text>
<rect x="460" y="138" width="170" height="40" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="545.0" y="162.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">hist map</text>
<rect x="10" y="138" width="150" height="40" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="85.0" y="162.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">loader / reader</text>
<rect x="10" y="214" width="620" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="320" y="233" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">nothing runs until the verifier says yes</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 380" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Life of a latency probe, step 1">
<defs><marker id="bkl-s1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="30" y="4" width="150" height="36" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="105" y="26.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">application</text>
<rect x="30" y="66" width="150" height="180" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="105" y="87" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">tcp_sendmsg</text>
<rect x="36" y="98" width="138" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="105" y="119.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">entry probe</text>
<rect x="36" y="148" width="138" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="105" y="169.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">function body</text>
<rect x="36" y="198" width="138" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="105" y="219.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">return probe</text>
<rect x="224" y="94" width="144" height="42" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="296" y="119.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">start map</text>
<rect x="224" y="194" width="144" height="42" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="296" y="219.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">hist map</text>
<rect x="30" y="274" width="150" height="36" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="105" y="296.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">loader / reader</text>
<rect x="4" y="326" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="186" y="352.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">nothing runs until the verifier says yes</text>
</svg>
:::
:::step "Attach. One program is hooked to the entry of tcp_sendmsg and another to its return."
<svg viewBox="0 0 640 254" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Life of a latency probe, step 2">
<defs><marker id="bkl-s2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="16" width="150" height="40" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="85.0" y="40.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">application</text>
<rect x="230" y="10" width="180" height="180" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="320" y="30" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">tcp_sendmsg</text>
<rect x="245" y="44" width="150" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="320.0" y="63.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">entry probe</text>
<rect x="245" y="94" width="150" height="30" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="320.0" y="113.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">function body</text>
<rect x="245" y="146" width="150" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="320.0" y="165.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">return probe</text>
<rect x="460" y="40" width="170" height="40" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="545.0" y="64.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">start map</text>
<rect x="460" y="138" width="170" height="40" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="545.0" y="162.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">hist map</text>
<rect x="10" y="138" width="150" height="40" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="85.0" y="162.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">loader / reader</text>
<path d="M160 150 L241 66" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#bkl-s2)"/>
<path d="M160 162 L241 162" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#bkl-s2)"/>
<rect x="10" y="214" width="620" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="320" y="233" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">from now on every caller passes through both</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 380" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Life of a latency probe, step 2">
<defs><marker id="bkl-s2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="30" y="4" width="150" height="36" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="105" y="26.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">application</text>
<rect x="30" y="66" width="150" height="180" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="105" y="87" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">tcp_sendmsg</text>
<rect x="36" y="98" width="138" height="34" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="105" y="119.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">entry probe</text>
<rect x="36" y="148" width="138" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="105" y="169.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">function body</text>
<rect x="36" y="198" width="138" height="34" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="105" y="219.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">return probe</text>
<rect x="224" y="94" width="144" height="42" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="296" y="119.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">start map</text>
<rect x="224" y="194" width="144" height="42" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="296" y="219.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">hist map</text>
<rect x="30" y="274" width="150" height="36" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="105" y="296.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">loader / reader</text>
<path d="M30 286 L22 286 Q14 286 14 278 L14 123 Q14 115 22 115 L33 115" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#bkl-s2)" />
<path d="M30 286 L22 286 Q14 286 14 278 L14 223 Q14 215 22 215 L33 215" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#bkl-s2)" />
<rect x="4" y="326" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="186" y="352.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">from now on every caller passes through both</text>
</svg>
:::
:::step "A thread sends. The entry probe reads the monotonic clock and stores it under the thread id."
<svg viewBox="0 0 640 254" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Life of a latency probe, step 3">
<defs><marker id="bkl-s3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="16" width="150" height="40" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="85.0" y="40.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">application</text>
<rect x="230" y="10" width="180" height="180" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="320" y="30" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">tcp_sendmsg</text>
<rect x="245" y="44" width="150" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="320.0" y="63.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">entry probe</text>
<rect x="245" y="94" width="150" height="30" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="320.0" y="113.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">function body</text>
<rect x="245" y="146" width="150" height="30" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="320.0" y="165.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">return probe</text>
<rect x="460" y="40" width="170" height="40" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="545.0" y="64.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">start[tid] = t0</text>
<rect x="460" y="138" width="170" height="40" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="545.0" y="162.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">hist map</text>
<rect x="10" y="138" width="150" height="40" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="85.0" y="162.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">loader / reader</text>
<path d="M160 36 L226 36" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#bkl-s3)"/>
<path d="M395 59 L456 59" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#bkl-s3)"/>
<rect x="10" y="214" width="620" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="320" y="233" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">state lives in a map, keyed by thread</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 380" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Life of a latency probe, step 3">
<defs><marker id="bkl-s3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="30" y="4" width="150" height="36" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="105" y="26.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">application</text>
<rect x="30" y="66" width="150" height="180" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="105" y="87" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">tcp_sendmsg</text>
<rect x="36" y="98" width="138" height="34" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="105" y="119.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">entry probe</text>
<rect x="36" y="148" width="138" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="105" y="169.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">function body</text>
<rect x="36" y="198" width="138" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="105" y="219.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">return probe</text>
<rect x="224" y="94" width="144" height="42" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="296" y="119.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">start[tid] = t0</text>
<rect x="224" y="194" width="144" height="42" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="296" y="219.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">hist map</text>
<rect x="30" y="274" width="150" height="36" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="105" y="296.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">loader / reader</text>
<path d="M105 40 L105 63" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#bkl-s3)" />
<path d="M174 115 L221 115" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#bkl-s3)" />
<rect x="4" y="326" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="186" y="352.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">state lives in a map, keyed by thread</text>
</svg>
:::
:::step "The kernel function does its real work. It may wait for buffer space, and the clock keeps running."
<svg viewBox="0 0 640 254" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Life of a latency probe, step 4">
<defs><marker id="bkl-s4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="16" width="150" height="40" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="85.0" y="40.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">application</text>
<rect x="230" y="10" width="180" height="180" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="320" y="30" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">tcp_sendmsg</text>
<rect x="245" y="44" width="150" height="30" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="320.0" y="63.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">entry probe</text>
<rect x="245" y="94" width="150" height="30" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="320.0" y="113.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">copy, maybe wait</text>
<rect x="245" y="146" width="150" height="30" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="320.0" y="165.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">return probe</text>
<rect x="460" y="40" width="170" height="40" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="545.0" y="64.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">start[tid] = t0</text>
<rect x="460" y="138" width="170" height="40" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="545.0" y="162.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">hist map</text>
<rect x="10" y="138" width="150" height="40" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="85.0" y="162.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">loader / reader</text>
<rect x="10" y="214" width="620" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="320" y="233" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">the probes add nothing here</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 380" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Life of a latency probe, step 4">
<defs><marker id="bkl-s4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="30" y="4" width="150" height="36" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="105" y="26.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">application</text>
<rect x="30" y="66" width="150" height="180" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="105" y="87" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">tcp_sendmsg</text>
<rect x="36" y="98" width="138" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="105" y="119.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">entry probe</text>
<rect x="36" y="148" width="138" height="34" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="105" y="169.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">copy, maybe wait</text>
<rect x="36" y="198" width="138" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="105" y="219.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">return probe</text>
<rect x="224" y="94" width="144" height="42" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="296" y="119.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">start[tid] = t0</text>
<rect x="224" y="194" width="144" height="42" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="296" y="219.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">hist map</text>
<rect x="30" y="274" width="150" height="36" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="105" y="296.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">loader / reader</text>
<rect x="4" y="326" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="186" y="352.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">the probes add nothing here</text>
</svg>
:::
:::step "Return. The second probe subtracts, picks a bucket, increments it and deletes the start entry."
<svg viewBox="0 0 640 254" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Life of a latency probe, step 5">
<defs><marker id="bkl-s5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="16" width="150" height="40" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="85.0" y="40.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">application</text>
<rect x="230" y="10" width="180" height="180" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="320" y="30" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">tcp_sendmsg</text>
<rect x="245" y="44" width="150" height="30" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="320.0" y="63.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">entry probe</text>
<rect x="245" y="94" width="150" height="30" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="320.0" y="113.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">function body</text>
<rect x="245" y="146" width="150" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="320.0" y="165.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">return probe</text>
<rect x="460" y="40" width="170" height="40" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="545.0" y="64.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">tid removed</text>
<rect x="460" y="138" width="170" height="40" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="545.0" y="162.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">hist[slot] += 1</text>
<rect x="10" y="138" width="150" height="40" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="85.0" y="162.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">loader / reader</text>
<path d="M456 70 L399 150" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#bkl-s5)"/>
<path d="M395 161 L456 161" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#bkl-s5)"/>
<rect x="10" y="214" width="620" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="320" y="233" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">one counter changes, no event leaves the kernel</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 380" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Life of a latency probe, step 5">
<defs><marker id="bkl-s5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="30" y="4" width="150" height="36" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="105" y="26.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">application</text>
<rect x="30" y="66" width="150" height="180" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="105" y="87" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">tcp_sendmsg</text>
<rect x="36" y="98" width="138" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="105" y="119.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">entry probe</text>
<rect x="36" y="148" width="138" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="105" y="169.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">function body</text>
<rect x="36" y="198" width="138" height="34" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="105" y="219.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">return probe</text>
<rect x="224" y="94" width="144" height="42" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="296" y="119.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">tid removed</text>
<rect x="224" y="194" width="144" height="42" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="296" y="219.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">hist[slot] += 1</text>
<rect x="30" y="274" width="150" height="36" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="105" y="296.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">loader / reader</text>
<path d="M296 136 L296 157 Q296 165 288 165 L210 165 Q202 165 202 173 L202 199 Q202 207 194 207 L177 207" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#bkl-s5)" />
<path d="M174 220 L221 220" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#bkl-s5)" />
<rect x="4" y="326" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="186" y="343.7" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">one counter changes, no</text>
<text x="186" y="361.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">event leaves the kernel</text>
</svg>
:::
:::step "Read. Userspace polls the histogram map, sums the per-CPU values and draws the buckets."
<svg viewBox="0 0 640 254" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Life of a latency probe, step 6">
<defs><marker id="bkl-s6" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="16" width="150" height="40" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="85.0" y="40.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">application</text>
<rect x="230" y="10" width="180" height="180" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="320" y="30" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">tcp_sendmsg</text>
<rect x="245" y="44" width="150" height="30" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="320.0" y="63.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">entry probe</text>
<rect x="245" y="94" width="150" height="30" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="320.0" y="113.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">function body</text>
<rect x="245" y="146" width="150" height="30" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="320.0" y="165.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">return probe</text>
<rect x="460" y="40" width="170" height="40" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="545.0" y="64.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">start map</text>
<rect x="460" y="138" width="170" height="40" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="545.0" y="162.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">bucket counts</text>
<rect x="10" y="138" width="150" height="40" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="85.0" y="162.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">loader / reader</text>
<path d="M545 180 C545 204 85 204 85 182" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#bkl-s6)"/>
<rect x="10" y="214" width="620" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="320" y="233" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">userspace pays only when it reads</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 380" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Life of a latency probe, step 6">
<defs><marker id="bkl-s6" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="30" y="4" width="150" height="36" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="105" y="26.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">application</text>
<rect x="30" y="66" width="150" height="180" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="105" y="87" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">tcp_sendmsg</text>
<rect x="36" y="98" width="138" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="105" y="119.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">entry probe</text>
<rect x="36" y="148" width="138" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="105" y="169.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">function body</text>
<rect x="36" y="198" width="138" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="105" y="219.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">return probe</text>
<rect x="224" y="94" width="144" height="42" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="296" y="119.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">start map</text>
<rect x="224" y="194" width="144" height="42" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="296" y="219.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">bucket counts</text>
<rect x="30" y="274" width="150" height="36" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="105" y="296.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">loader / reader</text>
<path d="M296 236 L296 284 Q296 292 288 292 L183 292" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#bkl-s6)" />
<rect x="4" y="326" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="186" y="352.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">userspace pays only when it reads</text>
</svg>
:::
:::

:::mermaid
sequenceDiagram
  participant L as Loader
  participant K as Kernel
  participant A as Application
  L->>K: load bytecode and maps
  K-->>L: verified, or rejected with a log
  L->>K: attach entry and return probes
  A->>K: send data
  K->>K: entry probe stores a timestamp
  K->>K: return probe adds delta to histogram
  L->>K: read histogram map
:::

:::section the program
:::

## The rest of the program

The stub above shows the shape. This is the whole idea filled in: one map to remember
when each thread entered, one to count latencies in power-of-two buckets.

```c filename="latency_full.bpf.c" highlight="27-41"
#include "vmlinux.h"
#include <bpf/bpf_helpers.h>
#include <bpf/bpf_tracing.h>

struct {
    __uint(type, BPF_MAP_TYPE_HASH);
    __uint(max_entries, 10240);
    __type(key, u32);
    __type(value, u64);
} start SEC(".maps");

struct {
    __uint(type, BPF_MAP_TYPE_PERCPU_ARRAY);
    __uint(max_entries, 32);
    __type(key, u32);
    __type(value, u64);
} hist SEC(".maps");

SEC("kprobe/tcp_sendmsg")
int BPF_KPROBE(tcp_sendmsg_entry) {
    u32 tid = bpf_get_current_pid_tgid();
    u64 now = bpf_ktime_get_ns();
    bpf_map_update_elem(&start, &tid, &now, BPF_ANY);
    return 0;
}

SEC("kretprobe/tcp_sendmsg")
int BPF_KRETPROBE(tcp_sendmsg_exit) {
    u32 tid = bpf_get_current_pid_tgid();
    u64 *began = bpf_map_lookup_elem(&start, &tid);
    if (!began)
        return 0;
    u64 delta = bpf_ktime_get_ns() - *began;
    u32 slot = 0;
    while (slot < 31 && (delta >> (slot + 1)))
        slot++;
    u64 *count = bpf_map_lookup_elem(&hist, &slot);
    if (count)
        *count += 1;
    bpf_map_delete_elem(&start, &tid);
    return 0;
}

char LICENSE[] SEC("license") = "GPL";
```

:::signals
:::signal Key by thread
The low 32 bits of the pid and tgid helper are the thread id, so two threads in one process do not overwrite each other.
:::
:::signal Check every lookup
A map lookup can return null. The verifier rejects a program that dereferences the result without testing it.
:::
:::signal Count per CPU
A per-CPU array lets each core bump its own slot, with no contention between them. Userspace adds them up.
:::
:::signal Delete what you insert
Forgotten entries fill the hash map, and once it is full new calls go unmeasured.
:::
:::

:::details "Why power-of-two buckets?"
Storing every sample means sending every event to userspace. A histogram with exponential buckets needs a handful of counters, covers nanoseconds to seconds, and is cheap to update in place. The price is resolution: slot n holds values from 2 to the n up to just under 2 to the n plus 1, so a percentile read from it is only good to about a factor of two.
:::

:::math
\text{slot}(\Delta) = \lfloor \log_2 \Delta \rfloor, \qquad 2^{\text{slot}} \le \Delta < 2^{\text{slot}+1}
:::

:::section reading it honestly
:::

## What the number means

:::callout ⚠ "Gotcha"
Probes run in kernel context on hot paths. Heavy maps, string formatting, or unbounded
loops fail verification or cost more than the syscall you're measuring.
:::

The second trap is quieter. `tcp_sendmsg` returns once the data has been accepted into
the socket's send buffer. It does not wait for the bytes to reach the peer. The delta
is time spent in the kernel's send path, including any wait for buffer space or for the
socket lock. It is not network latency and not request latency.

:::diagram "What a kretprobe delta on tcp_sendmsg covers"
<svg viewBox="0 0 640 178" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The probe brackets only the hand-off to the send buffer, not transmission to the peer">
<defs><marker id="bkl-f" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="20" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">one send, from the application to the peer</text>
<rect x="16" y="40" width="104" height="40" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="68.0" y="64.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">write()</text>
<path d="M120 60 L138 60" fill="none" stroke="var(--dim)" stroke-width="1.6" marker-end="url(#bkl-f)"/>
<rect x="142" y="40" width="104" height="40" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="194.0" y="64.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">tcp_sendmsg</text>
<path d="M246 60 L264 60" fill="none" stroke="var(--dim)" stroke-width="1.6" marker-end="url(#bkl-f)"/>
<rect x="268" y="40" width="104" height="40" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="320.0" y="64.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">send buffer</text>
<path d="M372 60 L390 60" fill="none" stroke="var(--dim)" stroke-width="1.6" marker-end="url(#bkl-f)"/>
<rect x="394" y="40" width="104" height="40" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="446.0" y="64.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">IP and NIC</text>
<path d="M498 60 L516 60" fill="none" stroke="var(--dim)" stroke-width="1.6" marker-end="url(#bkl-f)"/>
<rect x="520" y="40" width="104" height="40" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="572.0" y="64.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">peer</text>
<path d="M142 94 L142 102 L246 102 L246 94" fill="none" stroke="var(--acc)" stroke-width="1.6"/>
<text x="194" y="120" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">what the probe times</text>
<path d="M268 140 L268 148 L624 148 L624 140" fill="none" stroke="var(--dim)" stroke-width="1.6" stroke-dasharray="4 4"/>
<text x="446" y="166" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">happens later, not in the delta</text>
</svg>
:::

:::matrix
| Question | This probe answers it? | Better place to look |
|---|---|---|
| Is the send path blocking on a full buffer? | Yes, it shows up as a long tail | Socket statistics to confirm |
| How long is the network round trip? | No | TCP's own RTT estimate, via `ss -ti` |
| How slow is the whole request? | No | Application tracing |
| Which caller spends the time? | Not by itself | Add the stack or process name as a key |
:::

:::accordion 1 "The verifier" "why your program was rejected" amber open
:::decision Termination
Loops must be provably bounded. Older kernels refused backward jumps altogether.
:::
:::decision Memory safety
Every pointer access must be shown to be in bounds. Kernel memory is read through helpers or typed accesses.
:::
:::decision Small stack
A program has 512 bytes of stack. Large structures go in a map.
:::
:::
:::accordion 2 "Running it" "privileges and portability" blue
:::decision Privilege
Loading tracing programs needs elevated rights: root, or the BPF and performance monitoring capabilities on newer kernels.
:::
:::decision Portability
With BTF and CO-RE, one compiled object can adjust its field offsets to the kernel it lands on.
:::
:::

:::section overhead
:::

## Keeping the observer small

Every probe hit costs something: entering the program, reading the clock, touching a
map. On a function called rarely this vanishes into the noise. On one called millions of
times a second it can be a visible share of a core. Return probes cost more than entry
probes, and each kretprobe has a limited number of concurrent instances, so very busy or
long-sleeping functions can have returns that are missed.

:::math
\text{CPU cost} \approx \text{calls per second} \times \text{cost per probe hit} \times \text{probes per call}
:::

Measure that rather than assume it. Run the workload with and without the probe
attached and compare throughput and tail latency. If the difference matters, filter
early, aggregate in the kernel, sample, or move to a cheaper hook.

:::tabs
:::tab "Filter"
:::concept perf "Return early"
Compare the process id or cgroup first and leave before doing any map work for traffic you do not care about.
:::
:::
:::tab "Aggregate"
:::concept perf "Stay in the kernel"
Update a counter rather than emitting an event per call. Crossing to userspace is the expensive part.
:::
:::
:::tab "Stream"
:::concept perf "Ring buffer"
When you truly need individual events, send only the slow ones through a BPF ring buffer and drop the rest at the source.
:::
:::
:::

:::section choosing tools
:::

## When BPF beats strace

- Production-safe sampling at high QPS.
- Aggregated metrics in-kernel (histograms, per-cgroup counts).
- No stop-the-world attach to every process.

When you need full argument capture or userspace stacks only, `perf` / `eBPF` stack
walkers / `tokio-console` may be simpler starting points.

`strace` uses ptrace, which stops the traced thread around every system call so that
another process can look. That is fine for debugging one misbehaving program and painful
for a busy server. A BPF program runs inline in the thread that triggered it.

:::cards
:::card blue "bpftrace" "owns: one-liners"
- ad hoc
- histograms
A small language for asking a question right now. Ideal for the first ten minutes.
:::
:::card teal "bcc tools" "owns: ready-made answers"
- funclatency
- tcplife
A collection of finished tracing tools. Often the question has already been written.
:::
:::card purple "libbpf" "owns: long-lived agents"
- C
- CO-RE
Compile once, ship a small binary. Worth it when the probe becomes part of the system.
:::
:::

The same measurement in `bpftrace` fits in a few lines:

```bash filename="latency.sh"
sudo bpftrace -e '
kprobe:tcp_sendmsg { @start[tid] = nsecs; }
kretprobe:tcp_sendmsg /@start[tid]/ {
    @ns = hist(nsecs - @start[tid]);
    delete(@start[tid]);
}'
```

:::stack
bpftool | list loaded programs and dump maps
bpftrace | ad hoc scripts
bcc | finished tools such as funclatency
libbpf | the C library for your own loader
perf | sampling profiles and stack traces
:::

:::aside 🦀 "Ferris' hot tip"
Start with off-the-shelf tools (`bpftrace`, `bcc`) before writing C. Custom probes
shine when you have a specific kernel boundary and a SLO to defend — not for hello world.
:::

:::timeline
2020 BPF ring buffer — Linux 5.8 adds an efficient shared channel for events.
2019 Bounded loops — Linux 5.3 lets the verifier accept loops it can prove will end.
2015 BPF meets kprobes — Linux 4.1 allows BPF programs to attach to them.
2014 eBPF — the bpf system call arrives in Linux 3.18.
2004 kprobes — merged in Linux 2.6.9, years before BPF could use them.
:::

:::quote
If the probe changes the answer, you are measuring the probe.
:::

:::icon-cards accent
terminal | Start with tools | Ask with bpftrace or bcc before writing a loader.
layers | Aggregate in place | Histograms in maps beat a stream of events.
clock | Name what you timed | A function's duration is not a request's latency.
shield | Trust, then verify | The verifier guards safety, not your overhead budget.
:::

Pair latency tracing with [reading EXPLAIN](/writing/reading-postgres-explain-analyze) on
the database side — most "mystery slowness" is two hops, not one.
