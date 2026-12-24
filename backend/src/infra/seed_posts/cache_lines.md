Here are two functions that add up the same 67 million numbers. They do the same arithmetic the same number of times. The only difference is the order of two `for` lines. On the machine I ran them on, one takes 165 ms and the other 823 ms.

```rust filename="order.rs"
// across each row, then down
for r in 0..n {
    for c in 0..n {
        acc = mix(acc, m[r * n + c]);
    }
}

// down each column, then across
for c in 0..n {
    for r in 0..n {
        acc = mix(acc, m[r * n + c]);
    }
}
```

Big-O calls these identical. The hardware does not. This article takes that gap apart, then does the same for its nastier multi-threaded cousin, where two threads that never touch each other's data still slow each other down by a factor of ten or more.

:::meta-pills
Topic | Performance
Language | Rust 1.100.1, no crates
Machine | 4 vCPU KVM cloud VM
Cache line | 64 bytes
Level | you can read a loop
:::

:::now-chips
*cache lines
*false sharing
spatial locality
stride
prefetching
random access
struct of arrays
:::

:::callout warn "Read the numbers as shapes"
Every timing here comes from a shared cloud VM with other work running on it (load average 1 to 3.5 during the runs I kept). The pointer-chase figures are from two full rounds, everything else from three, and each round is itself a median of 5 or 7 timings. Where the spread matters I print it. Your machine will give different numbers. The ratios are what travel.
:::

:::eyebrow part one: the machine you actually have
:::

## Memory is not flat

The model in most of our heads is an array of bytes where any address costs the same to read. It is a useful model and it is wrong by two orders of magnitude.

Between the core and main memory sit several small, fast copies of recently used data. A read that hits the nearest one costs a few cycles. A read that goes all the way out costs hundreds.

:::diagram "What one load costs on the test machine"
<svg viewBox="0 0 640 246" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Memory hierarchy with measured latencies">
<rect x="185.0" y="10" width="270" height="38" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6"/>
<text x="320" y="26" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">registers: inside the instruction</text>
<text x="320" y="41" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">a few hundred bytes</text>
<rect x="150.0" y="56" width="340" height="38" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6"/>
<text x="320" y="72" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">L1 data: 1.6 ns</text>
<text x="320" y="87" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">48 KiB per vCPU</text>
<rect x="110.0" y="102" width="420" height="38" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6"/>
<text x="320" y="118" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">L2: 5.0 ns</text>
<text x="320" y="133" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">2 MiB per vCPU</text>
<rect x="70.0" y="148" width="500" height="38" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6"/>
<text x="320" y="164" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">L3 (shared): tens of ns</text>
<text x="320" y="179" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">size not trustworthy here</text>
<rect x="20.0" y="194" width="600" height="38" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.6"/>
<text x="320" y="210" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">DRAM: 150 to 230 ns</text>
<text x="320" y="225" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">15 GiB</text>
</svg>
:::

The figures in that picture are measured, not copied from a datasheet. The method is further down, and it is short enough to run yourself.

### The unit is the line, not the byte

Caches do not move bytes around. They move **lines**, 64 bytes each on this machine. Ask for one `u32` and the sixteen `u32`s of its line arrive together.

That single fact produces almost everything else in this article.

:::grid
:::gitem Spatial locality
You read a byte, so its 63 neighbours are now free. Code that uses them next is fast.
:::
:::gitem Temporal locality
You read a line, so it stays for a while. Code that returns soon is fast.
:::
:::gitem Prefetching
The hardware watches your addresses, guesses the next ones and fetches them early.
:::
:::gitem Coherence
Each core has private caches, so the hardware keeps them agreeing. It does that one line at a time.
:::
:::

:::aside 📦 "The 64-byte courier"
I do not deliver single bytes. You want four of my sixty-four? Fine, you are still getting the whole parcel, and you are paying for the whole trip.
:::

A useful way to write the cost of one memory access is the average over where it lands:

:::math
T_{avg} = T_{L1} + p_{L1} \cdot \left( T_{L2} + p_{L2} \cdot \left( T_{L3} + p_{L3} \cdot T_{DRAM} \right) \right)
:::

Here each `p` is the fraction of accesses that miss at that level and each `T` is the extra time spent looking there. You rarely compute it. It earns its place by showing that a small change in the last miss rate swamps everything else, because it multiplies the biggest number.

:::section the machine
:::

## What I measured on

:::signals
:::signal CPU
The guest reports "Intel Xeon Processor @ 2.30GHz", 4 vCPUs, one thread per core, under KVM.
:::
:::signal Private caches
48 KiB L1 data and 2 MiB L2 per vCPU, 64-byte lines, L1 is 12-way and L2 is 16-way.
:::
:::signal The suspicious one
The guest claims a 504 MiB shared L3. The latency curve below says you get nothing like that.
:::
:::signal Software
Linux 6.18, 15 GiB RAM, transparent huge pages set to madvise, rustc 1.100.1 with -O.
:::
:::

:::callout info "Why a VM makes this harder"
A guest kernel shows you the topology the hypervisor chose to describe. Your four vCPUs can share physical cores with each other or with strangers, and the host can move them. None of that is visible from inside.
:::

:::eyebrow part two: latency
:::

## Finding the cache sizes with a pointer chase

To measure latency you have to stop the CPU from being clever. A modern core will happily start dozens of loads at once, which measures how much it can overlap and not how long one load takes.

The classic trick is a **pointer chase**: each element holds the index of the next one. The core cannot know the next address until the current load returns, so loads happen strictly one after another.

```rust filename="chase.rs" highlight="3"
let mut at = 0;
for _ in 0..steps {
    at = nodes[at].next;   // the next address is the data being loaded
}
```

Each node is padded to 64 bytes, so every step touches a different line. Then I vary how much memory the chase covers, and visit the nodes either in address order or in a shuffled single cycle.

| Working set | In address order | Shuffled | Shuffled, 2 MiB pages |
|---|---|---|---|
| 16 to 48 KiB | 1.6 ns | 1.6 ns | 1.6 ns |
| 64 to 512 KiB | 3.4 ns | 5.0 ns | 5.0 ns |
| 2 MiB | 4.7 ns | 32 to 44 ns | 13 to 45 ns |
| 8 MiB | 4.3 to 6.4 ns | 38 to 84 ns | 35 to 80 ns |
| 32 MiB | 4.2 to 4.4 ns | 109 to 132 ns | 104 to 148 ns |
| 128 MiB | 11 to 15 ns | 156 to 204 ns | 140 to 165 ns |
| 512 MiB | 13 to 15 ns | 199 to 234 ns | 143 to 168 ns |

Read the shuffled column from the top. It is flat, then it steps.

:::timeline
16 to 48 KiB | Inside L1 | 1.6 ns. The step comes right after 48 KiB, exactly the reported L1 size. | chip
64 KiB to 1 MiB | Inside L2 | About 5 ns, rising a little near the 2 MiB edge. | layers
2 to 16 MiB | Past L2 | Tens of ns, and very noisy between rounds. Whatever L3 share this guest gets is being fought over. | network
32 MiB and up | Effectively DRAM | Over 100 ns, climbing past 200. A 504 MiB cache would not do this. | clock | current
:::

Now read the first column. In address order, even 512 MiB costs about 14 ns per line, although every single load still depends on the one before it. Nothing can overlap. The only explanation is that the next line was already on its way: that is the **hardware prefetcher**, and it is worth a factor of fifteen here.

:::callout note "What about page tables?"
A shuffled walk over hundreds of megabytes also misses the TLB, the cache of address translations, and in a VM each page walk has two levels of translation to go through. Asking for 2 MiB pages with `madvise` helped clearly only at 512 MiB (143 to 168 ns against 199 to 234). Below that the difference is inside the noise.
:::

:::details "The full chase.rs program"
It allocates aligned to 2 MiB and gives the page-size advice *before* the first write. My first version used `alloc_zeroed`, which for large alignments writes the zeros itself, so the advice arrived too late and the two columns silently measured the same thing.

```rust filename="chase.rs"
use std::alloc::{Layout, alloc, dealloc};
use std::hint::black_box;
use std::time::Instant;

/// One node per cache line: the first word says which node to visit next.
#[repr(C, align(64))]
struct Node {
    next: usize,
}

const HUGE: usize = 2 * 1024 * 1024;
const MADV_HUGEPAGE: i32 = 14;
const MADV_NOHUGEPAGE: i32 = 15;

unsafe extern "C" {
    fn madvise(addr: *mut u8, len: usize, advice: i32) -> i32;
}

fn random(state: &mut u64) -> u64 {
    // xorshift64: not good randomness, plenty for shuffling.
    *state ^= *state << 13;
    *state ^= *state >> 7;
    *state ^= *state << 17;
    *state
}

fn chase(nodes: &[Node], steps: usize) -> f64 {
    let mut at = 0;
    // One untimed lap (or `steps`, whichever is shorter) to warm the caches.
    for _ in 0..nodes.len().min(steps) {
        at = nodes[at].next;
    }
    let start = Instant::now();
    for _ in 0..steps {
        at = nodes[at].next;
    }
    black_box(at);
    start.elapsed().as_nanos() as f64 / steps as f64
}

fn run(bytes: usize, shuffled: bool, huge: bool) -> f64 {
    let len = bytes / size_of::<Node>();
    let layout = Layout::from_size_align(bytes.next_multiple_of(HUGE), HUGE).unwrap();
    unsafe {
        let ptr = alloc(layout);
        assert!(!ptr.is_null());
        // The advice has to arrive before the pages are first touched.
        let advice = if huge { MADV_HUGEPAGE } else { MADV_NOHUGEPAGE };
        assert_eq!(madvise(ptr, layout.size(), advice), 0);
        ptr.write_bytes(0, layout.size());
        let nodes = std::slice::from_raw_parts_mut(ptr.cast::<Node>(), len);

        let mut order: Vec<usize> = (0..len).collect();
        if shuffled {
            let mut seed = 0x9E37_79B9_7F4A_7C15;
            for i in (1..len).rev() {
                order.swap(i, (random(&mut seed) % (i as u64 + 1)) as usize);
            }
        }
        // Link the nodes into a single cycle that visits every one once.
        for i in 0..len {
            nodes[order[i]].next = order[(i + 1) % len];
        }

        let mut times: Vec<f64> = (0..5).map(|_| chase(nodes, 5_000_000)).collect();
        times.sort_by(f64::total_cmp);
        if bytes == 256 << 20 {
            eprint!("huge={huge} {}", huge_kib());
        }
        dealloc(ptr, layout);
        times[2]
    }
}

fn huge_kib() -> String {
    std::fs::read_to_string("/proc/self/smaps_rollup")
        .unwrap()
        .lines()
        .filter(|l| l.starts_with("AnonHugePages"))
        .map(|l| format!("{l}\n"))
        .collect()
}

fn main() {
    for kib in [16, 32, 48, 64, 128, 256, 512, 1024, 2048, 4096, 8192, 16384, 32768, 65536, 131072, 262144, 524288] {
        let bytes = kib * 1024;
        let sequential = run(bytes, false, false);
        let random = run(bytes, true, false);
        let random_huge = run(bytes, true, true);
        println!("{kib} {sequential:.2} {random:.2} {random_huge:.2}");
    }
}
```

Build and run with `rustc --edition 2024 -O chase.rs && ./chase`. It takes a few minutes and uses a bit over 512 MiB.
:::

## Random is not one thing

"Random access is slow" hides a distinction that matters more than the randomness itself. I summed 32 million `u64`s (256 MiB) through an index array, four ways.

| Loop | ns per element | What the core can do |
|---|---|---|
| Indices in order | 1.07 (0.85 to 1.13) | prefetch and overlap |
| Indices shuffled | 14.3 (12.6 to 14.3) | overlap only |
| Shuffled, software prefetch 8 ahead | 13.5 (12.5 to 14.3) | overlap, plus a hint |
| Shuffled, software prefetch 32 ahead | 13.3 (12.3 to 13.8) | overlap, plus a hint |
| Shuffled, each address depends on the last value | 171 (168 to 195) | nothing |

:::tabs
:::tab "Predictable"
:::concept perf "The prefetcher wins"
Addresses climb steadily. The hardware runs ahead of the loop, so most loads find their line already close.
:::
:::
:::tab "Independent random"
:::concept perf "Overlap wins"
The addresses are unguessable but known early, because they come from the index array. The core has many misses in flight at once, so 14 ns each is a throughput figure, not a latency.
:::
:::
:::tab "Dependent random"
:::concept perf "Nothing wins"
Linked lists, trees and hash chains. The next address is inside the line you are waiting for, so you pay the full round trip every single step.
:::
:::
:::

:::callout tip "The software prefetch result, honestly"
I expected `_mm_prefetch` to do something visible. It bought about 5%, which is inside the spread between rounds. The out-of-order core was already issuing those loads early by itself. Measure before you sprinkle hints through your code.
:::

:::details "The full gather.rs program"
```rust filename="gather.rs"
use std::arch::x86_64::{_MM_HINT_T0, _mm_prefetch};
use std::hint::black_box;
use std::time::Instant;

/// Median of 7 timings of `f`, in nanoseconds per element.
fn ns_per(elements: usize, mut f: impl FnMut() -> u64) -> f64 {
    let mut times: Vec<f64> = (0..7)
        .map(|_| {
            let start = Instant::now();
            black_box(f());
            start.elapsed().as_nanos() as f64 / elements as f64
        })
        .collect();
    times.sort_by(f64::total_cmp);
    times[3]
}

fn gather(data: &[u64], index: &[u32]) -> u64 {
    index.iter().fold(0, |sum, &i| sum.wrapping_add(data[i as usize]))
}

/// The same loop, asking for the element `AHEAD` iterations before it is needed.
fn gather_prefetch<const AHEAD: usize>(data: &[u64], index: &[u32]) -> u64 {
    let mut sum = 0u64;
    for (k, &i) in index.iter().enumerate() {
        if let Some(&later) = index.get(k + AHEAD) {
            // Only a hint: it cannot fault and it returns nothing.
            unsafe { _mm_prefetch::<_MM_HINT_T0>(data.as_ptr().wrapping_add(later as usize).cast()) };
        }
        sum = sum.wrapping_add(data[i as usize]);
    }
    sum
}

/// Each address depends on the value just loaded, so loads cannot overlap.
fn dependent(data: &[u64], index: &[u32]) -> u64 {
    let mask = data.len() - 1;
    let mut sum = 0u64;
    for &i in index {
        // `data` holds small numbers, so `sum >> 63` is 0, but the CPU has to
        // wait for the previous load to find that out.
        let at = (i as usize + (sum >> 63) as usize) & mask;
        sum = sum.wrapping_add(data[at]);
    }
    sum
}

fn main() {
    const N: usize = 1 << 25; // 32M u64 = 256 MiB
    let data: Vec<u64> = (0..N as u64).collect();
    let mut index: Vec<u32> = (0..N as u32).collect();

    let data = black_box(data.as_slice());
    println!("in-order {:.2}", ns_per(N, || gather(data, &index)));

    let mut x = 0x9E37_79B9_7F4A_7C15u64;
    for i in (1..N).rev() {
        x ^= x << 13;
        x ^= x >> 7;
        x ^= x << 17;
        index.swap(i, (x % (i as u64 + 1)) as usize);
    }

    println!("shuffled {:.2}", ns_per(N, || gather(data, &index)));
    println!("shuffled-prefetch8 {:.2}", ns_per(N, || gather_prefetch::<8>(data, &index)));
    println!("shuffled-prefetch32 {:.2}", ns_per(N, || gather_prefetch::<32>(data, &index)));
    println!("shuffled-dependent {:.2}", ns_per(N, || dependent(data, &index)));
}
```

The dependent variant adds `sum >> 63` to the index. That is always zero for this data, but the CPU cannot know it until the previous load has arrived.
:::

:::quote "Jim Gray — title of a 2006 talk"
RAM locality is king.
:::

:::eyebrow part three: stride
:::

## Stride: paying for bytes you skip

Walk a 256 MiB array of `u32`, but only touch every `s`-th element. The textbook picture says total time stays flat for strides 1 to 16, because all of them pull in every line, and then halves each time the stride doubles.

Here is what happened.

| Stride | Bytes between reads | Total time | Time per read |
|---|---|---|---|
| 1 | 4 | 127 ms | 1.9 ns |
| 2 | 8 | 60 ms | 1.8 ns |
| 4 | 16 | 32 ms | 1.9 ns |
| 8 | 32 | 25 ms | 3.0 ns |
| 16 | 64 | 22 ms | 5.2 ns |
| 32 | 128 | 20 ms | 9.4 ns |
| 64 | 256 | 16 ms | 15 ns |
| 128 | 512 | 9.2 ms | 18 ns |
| 256 | 1024 | 4.8 ms | 18 ns |

:::callout danger "The textbook effect did not show up cleanly"
Strides 1, 2 and 4 touch exactly the same lines, yet stride 1 takes four times as long as stride 4. The flat part only appears roughly from stride 8 to stride 64.
:::

The loop mixes values with a rotate and an XOR so the compiler cannot use SIMD, which means each element depends on the one before. A separate quick probe put that loop body at about 0.5 ns per element inside L1 and 2.1 ns over 256 MiB. So at small strides the loop is neither purely compute-bound nor keeping the memory system busy. It seems to consume too slowly, with too few future lines in view, but I have no hardware counters in this VM to prove that, so treat it as a guess.

What the table does show clearly:

:::matrix
| Observation | What it tells you |
|---|---|
| Stride 16 is 16 times fewer reads but only 6 times faster | you pay per line, not per element |
| Per-read cost climbs until stride 128 | each read is a bigger share of a line, then a line of its own |
| It levels off near 18 ns | far below the 200 ns latency, so misses are overlapping |
| Stride 1 is slower than the line count predicts | real loops have more than one bottleneck |
:::

:::accordion 1 "Where did the flat line go?" "three suspects, none convicted" warn
:::decision The dependency chain
Every element waits for the previous result, which limits how far ahead the core can look in instructions, and so in memory.
:::
:::decision Prefetcher reach
Intel's manual says these prefetchers do not cross a 4 KiB page. A stream has to start over at every page.
:::
:::decision The virtual machine
Nested page tables and unknown neighbours add costs a bare-metal textbook figure does not have.
:::
:::

:::eyebrow part four: the two loops from the top
:::

## Rows, columns and the unlucky power of two

Back to the matrix, 8192 by 8192 `u32`s. I also timed a plain sum along rows that the compiler is free to vectorise, and then repeated everything with a matrix one element wider.

| Loop | n = 8192 | n = 8193 |
|---|---|---|
| Rows, SIMD allowed | 31 ms (20 to 32) | 23 ms (21 to 31) |
| Rows, one element at a time | 165 ms (129 to 178) | 127 ms (126 to 142) |
| Columns, one element at a time | 823 ms (506 to 1068) | 442 ms (427 to 442) |

:::now-progress
# Time for n = 8192, columns = 100%
Columns | 100 | warn
Rows, same work | 20 | blue
Rows with SIMD | 4 | acc
:::

The gap between rows and columns, with identical work, is 5 times. Against the vectorised row sum it is 26 times.

The strange part is the right-hand column. Making the matrix **one element wider**, which is more data, makes the column walk almost twice as fast.

### Why one extra column helps

A cache is not one big bucket. It is split into **sets**, and an address chooses its set using some of its own bits.

:::diagram "Which set an address belongs to"
<svg viewBox="0 0 640 114" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="An address split into tag, set index and offset">
<rect x="20" y="20" width="360" height="42" rx="4" fill="none" stroke="var(--dim)" stroke-width="1.8"/>
<text x="200.0" y="46" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">tag</text>
<text x="200.0" y="80" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">which line is this? bits 12 and up</text>
<rect x="380" y="20" width="140" height="42" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="450.0" y="46" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">set index</text>
<text x="450.0" y="80" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">bits 6-11</text>
<rect x="520" y="20" width="100" height="42" rx="4" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="570.0" y="46" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">offset</text>
<text x="570.0" y="80" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">bits 0-5</text>
<text x="320" y="104" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">how this L1 (64 sets, 64-byte lines) reads an address</text>
</svg>
:::

A line can only be stored in its set. This L1 has 64 sets of 12 lines. Press Next and watch a column walk fold the whole cache into a single row of it.

:::diagram-sequence
:::step "An address picks its set from bits 6 to 11. A line can live in any of 12 ways of that one set, and nowhere else."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 1">
<text x="20" y="20" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11.5" font-weight="400">L1 data cache: 64 sets x 12 ways x 64 bytes = 48 KiB</text>
<text x="20" y="49" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">set 0</text>
<rect x="80" y="32" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="125" y="32" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="170" y="32" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="215" y="32" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="260" y="32" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="305" y="32" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="350" y="32" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="395" y="32" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="440" y="32" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="485" y="32" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="530" y="32" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="575" y="32" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="20" y="79" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">set 1</text>
<rect x="80" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="125" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="170" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="215" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="260" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="305" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="350" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="395" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="440" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="485" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="530" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="575" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="20" y="109" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">set 2</text>
<rect x="80" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="125" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="170" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="215" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="260" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="305" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="350" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="395" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="440" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="485" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="530" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="575" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="20" y="139" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">set 3</text>
<rect x="80" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="125" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="170" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="215" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="260" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="305" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="350" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="395" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="440" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="485" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="530" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="575" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="20" y="169" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">...</text>
<text x="336" y="169" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">...</text>
<text x="20" y="199" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">set 63</text>
<rect x="80" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="125" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="170" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="215" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="260" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="305" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="350" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="395" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="440" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="485" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="530" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="575" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="320" y="232" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">set = (address / 64) mod 64</text>
<text x="320" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">the hardware never gets to choose a different set</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 452" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 1">
<text x="8" y="16" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">L1 data cache: 64 sets x</text>
<text x="8" y="33.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">12 ways x 64 bytes = 48 KiB</text>
<text x="37" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">set 0</text>
<rect x="8" y="66" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="8" y="90" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="8" y="114" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="8" y="138" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="8" y="162" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="8" y="186" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="8" y="210" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="8" y="234" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="8" y="258" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="8" y="282" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="8" y="306" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="8" y="330" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="99" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">set 1</text>
<rect x="70" y="66" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="90" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="114" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="138" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="162" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="186" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="210" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="234" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="258" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="282" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="306" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="330" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="161" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">set 2</text>
<rect x="132" y="66" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="90" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="114" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="138" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="162" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="186" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="210" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="234" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="258" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="282" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="306" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="330" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="223" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">set 3</text>
<rect x="194" y="66" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="90" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="114" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="138" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="162" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="186" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="210" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="234" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="258" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="282" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="306" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="330" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="279" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">...</text>
<text x="279" y="200" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="400">...</text>
<text x="335" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">set 63</text>
<rect x="306" y="66" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="90" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="114" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="138" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="162" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="186" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="210" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="234" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="258" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="282" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="306" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="330" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="186" y="378" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">set = (address / 64) mod 64</text>
<text x="186" y="420" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">the hardware never gets</text>
<text x="186" y="437.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">to choose a different set</text>
</svg>
:::
:::step "Walk along a row: consecutive lines go to consecutive sets, so the whole cache fills evenly."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 2">
<text x="20" y="20" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11.5" font-weight="400">L1 data cache: 64 sets x 12 ways x 64 bytes = 48 KiB</text>
<text x="20" y="49" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">set 0</text>
<rect x="80" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="100.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">L0</text>
<rect x="125" y="32" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="170" y="32" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="215" y="32" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="260" y="32" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="305" y="32" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="350" y="32" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="395" y="32" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="440" y="32" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="485" y="32" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="530" y="32" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="575" y="32" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="20" y="79" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">set 1</text>
<rect x="80" y="62" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="100.5" y="78" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">L1</text>
<rect x="125" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="170" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="215" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="260" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="305" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="350" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="395" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="440" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="485" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="530" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="575" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="20" y="109" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">set 2</text>
<rect x="80" y="92" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="100.5" y="108" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">L2</text>
<rect x="125" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="170" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="215" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="260" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="305" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="350" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="395" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="440" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="485" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="530" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="575" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="20" y="139" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">set 3</text>
<rect x="80" y="122" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="100.5" y="138" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">L3</text>
<rect x="125" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="170" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="215" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="260" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="305" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="350" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="395" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="440" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="485" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="530" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="575" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="20" y="169" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">...</text>
<text x="336" y="169" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">...</text>
<text x="20" y="199" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">set 63</text>
<rect x="80" y="182" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="100.5" y="198" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">L63</text>
<rect x="125" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="170" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="215" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="260" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="305" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="350" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="395" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="440" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="485" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="530" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="575" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="320" y="232" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">64 neighbouring lines, 64 different sets</text>
<text x="320" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">a row walk can use all 768 line slots</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 452" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 2">
<text x="8" y="16" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">L1 data cache: 64 sets x</text>
<text x="8" y="33.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">12 ways x 64 bytes = 48 KiB</text>
<text x="37" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">set 0</text>
<rect x="8" y="66" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="81" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">L0</text>
<rect x="8" y="90" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="8" y="114" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="8" y="138" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="8" y="162" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="8" y="186" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="8" y="210" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="8" y="234" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="8" y="258" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="8" y="282" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="8" y="306" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="8" y="330" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="99" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">set 1</text>
<rect x="70" y="66" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="99" y="81" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">L1</text>
<rect x="70" y="90" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="114" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="138" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="162" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="186" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="210" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="234" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="258" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="282" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="306" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="330" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="161" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">set 2</text>
<rect x="132" y="66" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="161" y="81" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">L2</text>
<rect x="132" y="90" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="114" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="138" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="162" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="186" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="210" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="234" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="258" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="282" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="306" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="330" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="223" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">set 3</text>
<rect x="194" y="66" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="223" y="81" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">L3</text>
<rect x="194" y="90" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="114" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="138" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="162" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="186" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="210" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="234" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="258" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="282" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="306" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="330" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="279" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">...</text>
<text x="279" y="200" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="400">...</text>
<text x="335" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">set 63</text>
<rect x="306" y="66" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="335" y="81" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">L63</text>
<rect x="306" y="90" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="114" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="138" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="162" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="186" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="210" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="234" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="258" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="282" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="306" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="330" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="186" y="378" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">64 neighbouring lines, 64 different sets</text>
<text x="186" y="420" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">a row walk can use all 768 line slots</text>
</svg>
:::
:::step "Walk down a column with n = 8192: each step jumps 32,768 bytes, exactly 512 lines. 512 mod 64 is 0, so every row lands in set 0."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 3">
<text x="20" y="20" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11.5" font-weight="400">L1 data cache: 64 sets x 12 ways x 64 bytes = 48 KiB</text>
<text x="20" y="49" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">set 0</text>
<rect x="80" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="100.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r0</text>
<rect x="125" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="145.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r1</text>
<rect x="170" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="190.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r2</text>
<rect x="215" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="235.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r3</text>
<rect x="260" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="280.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r4</text>
<rect x="305" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="325.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r5</text>
<rect x="350" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="370.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r6</text>
<rect x="395" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="415.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r7</text>
<rect x="440" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="460.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r8</text>
<rect x="485" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="505.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r9</text>
<rect x="530" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="550.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r10</text>
<rect x="575" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="595.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r11</text>
<text x="20" y="79" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">set 1</text>
<rect x="80" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="125" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="170" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="215" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="260" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="305" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="350" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="395" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="440" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="485" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="530" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="575" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="20" y="109" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">set 2</text>
<rect x="80" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="125" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="170" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="215" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="260" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="305" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="350" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="395" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="440" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="485" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="530" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="575" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="20" y="139" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">set 3</text>
<rect x="80" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="125" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="170" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="215" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="260" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="305" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="350" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="395" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="440" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="485" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="530" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="575" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="20" y="169" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">...</text>
<text x="336" y="169" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">...</text>
<text x="20" y="199" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">set 63</text>
<rect x="80" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="125" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="170" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="215" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="260" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="305" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="350" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="395" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="440" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="485" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="530" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="575" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="320" y="232" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">rows 0 to 11 fill the 12 ways of set 0</text>
<text x="320" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">the other 63 sets sit empty</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 452" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 3">
<text x="8" y="16" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">L1 data cache: 64 sets x</text>
<text x="8" y="33.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">12 ways x 64 bytes = 48 KiB</text>
<text x="37" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">set 0</text>
<rect x="8" y="66" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="81" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r0</text>
<rect x="8" y="90" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="105" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r1</text>
<rect x="8" y="114" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="129" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r2</text>
<rect x="8" y="138" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="153" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r3</text>
<rect x="8" y="162" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="177" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r4</text>
<rect x="8" y="186" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="201" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r5</text>
<rect x="8" y="210" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="225" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r6</text>
<rect x="8" y="234" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="249" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r7</text>
<rect x="8" y="258" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="273" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r8</text>
<rect x="8" y="282" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="297" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r9</text>
<rect x="8" y="306" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="321" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r10</text>
<rect x="8" y="330" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="345" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r11</text>
<text x="99" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">set 1</text>
<rect x="70" y="66" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="90" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="114" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="138" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="162" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="186" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="210" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="234" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="258" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="282" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="306" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="330" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="161" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">set 2</text>
<rect x="132" y="66" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="90" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="114" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="138" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="162" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="186" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="210" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="234" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="258" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="282" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="306" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="330" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="223" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">set 3</text>
<rect x="194" y="66" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="90" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="114" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="138" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="162" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="186" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="210" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="234" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="258" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="282" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="306" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="330" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="279" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">...</text>
<text x="279" y="200" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="400">...</text>
<text x="335" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">set 63</text>
<rect x="306" y="66" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="90" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="114" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="138" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="162" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="186" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="210" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="234" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="258" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="282" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="306" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="330" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="186" y="378" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">rows 0 to 11 fill the 12 ways of set 0</text>
<text x="186" y="420" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">the other 63 sets sit empty</text>
</svg>
:::
:::step "Row 12 arrives. Set 0 is full, so something has to go, even though 756 slots elsewhere are free."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 4">
<text x="20" y="20" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11.5" font-weight="400">L1 data cache: 64 sets x 12 ways x 64 bytes = 48 KiB</text>
<text x="20" y="49" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">set 0</text>
<rect x="80" y="32" width="41" height="24" rx="4" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="100.5" y="48" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r12</text>
<rect x="125" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="145.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r1</text>
<rect x="170" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="190.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r2</text>
<rect x="215" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="235.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r3</text>
<rect x="260" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="280.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r4</text>
<rect x="305" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="325.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r5</text>
<rect x="350" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="370.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r6</text>
<rect x="395" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="415.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r7</text>
<rect x="440" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="460.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r8</text>
<rect x="485" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="505.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r9</text>
<rect x="530" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="550.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r10</text>
<rect x="575" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="595.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r11</text>
<text x="20" y="79" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">set 1</text>
<rect x="80" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="125" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="170" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="215" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="260" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="305" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="350" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="395" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="440" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="485" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="530" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="575" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="20" y="109" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">set 2</text>
<rect x="80" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="125" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="170" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="215" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="260" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="305" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="350" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="395" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="440" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="485" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="530" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="575" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="20" y="139" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">set 3</text>
<rect x="80" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="125" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="170" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="215" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="260" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="305" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="350" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="395" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="440" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="485" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="530" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="575" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="20" y="169" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">...</text>
<text x="336" y="169" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">...</text>
<text x="20" y="199" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">set 63</text>
<rect x="80" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="125" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="170" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="215" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="260" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="305" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="350" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="395" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="440" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="485" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="530" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="575" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="320" y="232" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">row 12 throws out row 0 (roughly least recently used)</text>
<text x="320" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">this is a conflict miss, not a capacity miss</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 452" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 4">
<text x="8" y="16" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">L1 data cache: 64 sets x</text>
<text x="8" y="33.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">12 ways x 64 bytes = 48 KiB</text>
<text x="37" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">set 0</text>
<rect x="8" y="66" width="58" height="21" rx="4" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="37" y="81" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">r12</text>
<rect x="8" y="90" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="105" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r1</text>
<rect x="8" y="114" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="129" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r2</text>
<rect x="8" y="138" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="153" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r3</text>
<rect x="8" y="162" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="177" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r4</text>
<rect x="8" y="186" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="201" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r5</text>
<rect x="8" y="210" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="225" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r6</text>
<rect x="8" y="234" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="249" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r7</text>
<rect x="8" y="258" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="273" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r8</text>
<rect x="8" y="282" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="297" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r9</text>
<rect x="8" y="306" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="321" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r10</text>
<rect x="8" y="330" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="345" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r11</text>
<text x="99" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">set 1</text>
<rect x="70" y="66" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="90" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="114" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="138" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="162" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="186" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="210" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="234" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="258" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="282" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="306" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="330" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="161" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">set 2</text>
<rect x="132" y="66" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="90" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="114" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="138" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="162" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="186" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="210" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="234" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="258" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="282" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="306" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="330" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="223" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">set 3</text>
<rect x="194" y="66" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="90" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="114" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="138" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="162" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="186" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="210" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="234" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="258" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="282" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="306" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="330" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="279" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">...</text>
<text x="279" y="200" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="400">...</text>
<text x="335" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">set 63</text>
<rect x="306" y="66" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="90" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="114" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="138" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="162" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="186" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="210" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="234" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="258" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="282" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="306" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="330" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="186" y="378" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">row 12 throws out row 0</text>
<text x="186" y="396.9" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">(roughly least recently used)</text>
<text x="186" y="420" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">this is a conflict miss, not a capacity miss</text>
</svg>
:::
:::step "The next column starts again at row 0, which has just been thrown out. Nothing gets reused."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 5">
<text x="20" y="20" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11.5" font-weight="400">L1 data cache: 64 sets x 12 ways x 64 bytes = 48 KiB</text>
<text x="20" y="49" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">set 0</text>
<rect x="80" y="32" width="41" height="24" rx="4" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="100.5" y="48" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r12</text>
<rect x="125" y="32" width="41" height="24" rx="4" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="145.5" y="48" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r0</text>
<rect x="170" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="190.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r2</text>
<rect x="215" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="235.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r3</text>
<rect x="260" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="280.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r4</text>
<rect x="305" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="325.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r5</text>
<rect x="350" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="370.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r6</text>
<rect x="395" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="415.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r7</text>
<rect x="440" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="460.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r8</text>
<rect x="485" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="505.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r9</text>
<rect x="530" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="550.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r10</text>
<rect x="575" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="595.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r11</text>
<text x="20" y="79" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">set 1</text>
<rect x="80" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="125" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="170" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="215" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="260" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="305" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="350" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="395" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="440" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="485" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="530" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="575" y="62" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="20" y="109" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">set 2</text>
<rect x="80" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="125" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="170" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="215" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="260" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="305" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="350" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="395" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="440" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="485" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="530" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="575" y="92" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="20" y="139" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">set 3</text>
<rect x="80" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="125" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="170" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="215" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="260" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="305" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="350" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="395" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="440" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="485" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="530" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="575" y="122" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="20" y="169" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">...</text>
<text x="336" y="169" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">...</text>
<text x="20" y="199" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">set 63</text>
<rect x="80" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="125" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="170" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="215" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="260" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="305" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="350" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="395" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="440" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="485" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="530" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="575" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="320" y="232" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">row 0 misses again and evicts someone else</text>
<text x="320" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">with 8192 rows, every load leaves L1; L2 suffers a milder version</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 452" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 5">
<text x="8" y="16" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">L1 data cache: 64 sets x</text>
<text x="8" y="33.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">12 ways x 64 bytes = 48 KiB</text>
<text x="37" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">set 0</text>
<rect x="8" y="66" width="58" height="21" rx="4" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="37" y="81" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">r12</text>
<rect x="8" y="90" width="58" height="21" rx="4" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="37" y="105" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">r0</text>
<rect x="8" y="114" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="129" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r2</text>
<rect x="8" y="138" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="153" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r3</text>
<rect x="8" y="162" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="177" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r4</text>
<rect x="8" y="186" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="201" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r5</text>
<rect x="8" y="210" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="225" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r6</text>
<rect x="8" y="234" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="249" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r7</text>
<rect x="8" y="258" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="273" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r8</text>
<rect x="8" y="282" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="297" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r9</text>
<rect x="8" y="306" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="321" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r10</text>
<rect x="8" y="330" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="345" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r11</text>
<text x="99" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">set 1</text>
<rect x="70" y="66" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="90" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="114" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="138" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="162" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="186" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="210" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="234" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="258" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="282" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="306" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="70" y="330" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="161" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">set 2</text>
<rect x="132" y="66" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="90" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="114" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="138" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="162" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="186" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="210" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="234" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="258" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="282" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="306" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="132" y="330" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="223" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">set 3</text>
<rect x="194" y="66" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="90" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="114" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="138" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="162" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="186" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="210" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="234" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="258" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="282" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="306" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="194" y="330" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="279" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">...</text>
<text x="279" y="200" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="400">...</text>
<text x="335" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">set 63</text>
<rect x="306" y="66" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="90" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="114" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="138" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="162" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="186" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="210" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="234" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="258" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="282" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="306" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="330" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="186" y="378" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">row 0 misses again and evicts someone else</text>
<text x="186" y="420" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">with 8192 rows, every load leaves</text>
<text x="186" y="437.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">L1; L2 suffers a milder version</text>
</svg>
:::
:::step "Add one column (n = 8193). The stride is 4 bytes longer, so every 16 rows the start moves on to the next set."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 6">
<text x="20" y="20" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11.5" font-weight="400">L1 data cache: 64 sets x 12 ways x 64 bytes = 48 KiB</text>
<text x="20" y="49" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">set 0</text>
<rect x="80" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="100.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r0</text>
<rect x="125" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="145.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r1</text>
<rect x="170" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="190.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r2</text>
<rect x="215" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="235.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r3</text>
<rect x="260" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="280.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r4</text>
<rect x="305" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="325.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r5</text>
<rect x="350" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="370.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r6</text>
<rect x="395" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="415.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r7</text>
<rect x="440" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="460.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r8</text>
<rect x="485" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="505.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r9</text>
<rect x="530" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="550.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r10</text>
<rect x="575" y="32" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="595.5" y="48" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r11</text>
<text x="20" y="79" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">set 1</text>
<rect x="80" y="62" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="100.5" y="78" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r16</text>
<rect x="125" y="62" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="145.5" y="78" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r17</text>
<rect x="170" y="62" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="190.5" y="78" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r18</text>
<rect x="215" y="62" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="235.5" y="78" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r19</text>
<rect x="260" y="62" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="280.5" y="78" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r20</text>
<rect x="305" y="62" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="325.5" y="78" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r21</text>
<rect x="350" y="62" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="370.5" y="78" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r22</text>
<rect x="395" y="62" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="415.5" y="78" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r23</text>
<rect x="440" y="62" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="460.5" y="78" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r24</text>
<rect x="485" y="62" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="505.5" y="78" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r25</text>
<rect x="530" y="62" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="550.5" y="78" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r26</text>
<rect x="575" y="62" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="595.5" y="78" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r27</text>
<text x="20" y="109" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">set 2</text>
<rect x="80" y="92" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="100.5" y="108" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r32</text>
<rect x="125" y="92" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="145.5" y="108" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r33</text>
<rect x="170" y="92" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="190.5" y="108" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r34</text>
<rect x="215" y="92" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="235.5" y="108" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r35</text>
<rect x="260" y="92" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="280.5" y="108" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r36</text>
<rect x="305" y="92" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="325.5" y="108" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r37</text>
<rect x="350" y="92" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="370.5" y="108" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r38</text>
<rect x="395" y="92" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="415.5" y="108" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r39</text>
<rect x="440" y="92" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="460.5" y="108" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r40</text>
<rect x="485" y="92" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="505.5" y="108" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r41</text>
<rect x="530" y="92" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="550.5" y="108" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r42</text>
<rect x="575" y="92" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="595.5" y="108" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r43</text>
<text x="20" y="139" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">set 3</text>
<rect x="80" y="122" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="100.5" y="138" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r48</text>
<rect x="125" y="122" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="145.5" y="138" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r49</text>
<rect x="170" y="122" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="190.5" y="138" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r50</text>
<rect x="215" y="122" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="235.5" y="138" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r51</text>
<rect x="260" y="122" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="280.5" y="138" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r52</text>
<rect x="305" y="122" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="325.5" y="138" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r53</text>
<rect x="350" y="122" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="370.5" y="138" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r54</text>
<rect x="395" y="122" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="415.5" y="138" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r55</text>
<rect x="440" y="122" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="460.5" y="138" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r56</text>
<rect x="485" y="122" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="505.5" y="138" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r57</text>
<rect x="530" y="122" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="550.5" y="138" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r58</text>
<rect x="575" y="122" width="41" height="24" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="595.5" y="138" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">r59</text>
<text x="20" y="169" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">...</text>
<text x="336" y="169" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">...</text>
<text x="20" y="199" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">set 63</text>
<rect x="80" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="125" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="170" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="215" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="260" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="305" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="350" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="395" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="440" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="485" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="530" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="575" y="182" width="41" height="24" rx="4" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="320" y="232" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">rows 0-15 share set 0, rows 16-31 set 1, and so on</text>
<text x="320" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">the column spreads over all sets (first 12 of each group drawn)</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 452" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 6">
<text x="8" y="16" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">L1 data cache: 64 sets x</text>
<text x="8" y="33.5" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">12 ways x 64 bytes = 48 KiB</text>
<text x="37" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">set 0</text>
<rect x="8" y="66" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="81" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r0</text>
<rect x="8" y="90" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="105" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r1</text>
<rect x="8" y="114" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="129" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r2</text>
<rect x="8" y="138" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="153" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r3</text>
<rect x="8" y="162" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="177" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r4</text>
<rect x="8" y="186" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="201" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r5</text>
<rect x="8" y="210" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="225" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r6</text>
<rect x="8" y="234" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="249" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r7</text>
<rect x="8" y="258" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="273" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r8</text>
<rect x="8" y="282" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="297" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r9</text>
<rect x="8" y="306" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="321" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r10</text>
<rect x="8" y="330" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="37" y="345" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r11</text>
<text x="99" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">set 1</text>
<rect x="70" y="66" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="99" y="81" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r16</text>
<rect x="70" y="90" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="99" y="105" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r17</text>
<rect x="70" y="114" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="99" y="129" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r18</text>
<rect x="70" y="138" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="99" y="153" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r19</text>
<rect x="70" y="162" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="99" y="177" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r20</text>
<rect x="70" y="186" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="99" y="201" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r21</text>
<rect x="70" y="210" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="99" y="225" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r22</text>
<rect x="70" y="234" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="99" y="249" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r23</text>
<rect x="70" y="258" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="99" y="273" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r24</text>
<rect x="70" y="282" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="99" y="297" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r25</text>
<rect x="70" y="306" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="99" y="321" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r26</text>
<rect x="70" y="330" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="99" y="345" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r27</text>
<text x="161" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">set 2</text>
<rect x="132" y="66" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="161" y="81" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r32</text>
<rect x="132" y="90" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="161" y="105" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r33</text>
<rect x="132" y="114" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="161" y="129" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r34</text>
<rect x="132" y="138" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="161" y="153" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r35</text>
<rect x="132" y="162" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="161" y="177" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r36</text>
<rect x="132" y="186" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="161" y="201" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r37</text>
<rect x="132" y="210" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="161" y="225" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r38</text>
<rect x="132" y="234" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="161" y="249" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r39</text>
<rect x="132" y="258" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="161" y="273" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r40</text>
<rect x="132" y="282" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="161" y="297" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r41</text>
<rect x="132" y="306" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="161" y="321" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r42</text>
<rect x="132" y="330" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="161" y="345" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r43</text>
<text x="223" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">set 3</text>
<rect x="194" y="66" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="223" y="81" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r48</text>
<rect x="194" y="90" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="223" y="105" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r49</text>
<rect x="194" y="114" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="223" y="129" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r50</text>
<rect x="194" y="138" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="223" y="153" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r51</text>
<rect x="194" y="162" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="223" y="177" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r52</text>
<rect x="194" y="186" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="223" y="201" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r53</text>
<rect x="194" y="210" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="223" y="225" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r54</text>
<rect x="194" y="234" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="223" y="249" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r55</text>
<rect x="194" y="258" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="223" y="273" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r56</text>
<rect x="194" y="282" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="223" y="297" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r57</text>
<rect x="194" y="306" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="223" y="321" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r58</text>
<rect x="194" y="330" width="58" height="21" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="223" y="345" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">r59</text>
<text x="279" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">...</text>
<text x="279" y="200" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="400">...</text>
<text x="335" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">set 63</text>
<rect x="306" y="66" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="90" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="114" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="138" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="162" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="186" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="210" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="234" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="258" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="282" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="306" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="306" y="330" width="58" height="21" rx="4" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="186" y="378" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">rows 0-15 share set 0,</text>
<text x="186" y="396.9" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">rows 16-31 set 1, and so on</text>
<text x="186" y="420" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">the column spreads over all sets</text>
<text x="186" y="437.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">(first 12 of each group drawn)</text>
</svg>
:::
:::

The size that triggers this has a name, the **critical stride**: the number of sets times the line size. Addresses that differ by a multiple of it compete for the same set.

:::math
\text{critical stride} = \text{sets} \times \text{line size} = \frac{\text{cache size}}{\text{ways}}
:::

For this L1 that is 48 KiB / 12 = 4 KiB. A row of 8192 `u32`s is 32 KiB, a multiple of it.

L2 has the same problem in a milder form. A column of 8192 rows is 8192 lines, or 512 KiB, which would fit in a 2 MiB L2 with room to spare. Then the next column could reuse them, because it sits in the very same lines. But with a 32 KiB stride every one of those addresses has the same offset inside its 4 KiB page. L2 picks sets using physical address bits 6 to 16, and only bits 12 to 16 can differ. That leaves at most 32 of 2048 sets, or 512 lines, for a job that needs 8192.

:::callout success "The fix for matrices"
Walk in memory order when you can. When you cannot, as in a transpose or a matrix multiply, work in small square blocks that fit in cache, and avoid row lengths that are large powers of two.
:::

:::details "The full traversal.rs program"
```rust filename="traversal.rs"
use std::hint::black_box;
use std::time::Instant;

/// Median of `runs` timings of `f`, in milliseconds.
fn median_ms(runs: usize, mut f: impl FnMut() -> u32) -> f64 {
    let mut times: Vec<f64> = (0..runs)
        .map(|_| {
            let start = Instant::now();
            black_box(f());
            start.elapsed().as_secs_f64() * 1e3
        })
        .collect();
    times.sort_by(f64::total_cmp);
    times[runs / 2]
}

// The rotate makes the result depend on the order of the elements, so the
// compiler cannot add them several at a time with SIMD instructions.
#[inline(always)]
fn mix(acc: u32, x: u32) -> u32 {
    acc.rotate_left(1) ^ x
}

fn by_rows(m: &[u32], n: usize) -> u32 {
    let mut acc = 0;
    for r in 0..n {
        for c in 0..n {
            acc = mix(acc, m[r * n + c]);
        }
    }
    acc
}

fn by_columns(m: &[u32], n: usize) -> u32 {
    let mut acc = 0;
    for c in 0..n {
        for r in 0..n {
            acc = mix(acc, m[r * n + c]);
        }
    }
    acc
}

fn sum_by_rows(m: &[u32], n: usize) -> u32 {
    let mut sum = 0u32;
    for r in 0..n {
        for c in 0..n {
            sum = sum.wrapping_add(m[r * n + c]);
        }
    }
    sum
}

fn main() {
    for n in [8192usize, 8193] {
        let m: Vec<u32> = (0..n * n).map(|i| i as u32).collect();
        let m = black_box(m.as_slice());
        println!("matrix {n} rows-simd {:.1}", median_ms(7, || sum_by_rows(m, black_box(n))));
        println!("matrix {n} rows {:.1}", median_ms(7, || by_rows(m, black_box(n))));
        println!("matrix {n} columns {:.1}", median_ms(5, || by_columns(m, black_box(n))));
    }

    let data: Vec<u32> = (0..1u32 << 26).collect(); // 256 MiB
    let data = black_box(data.as_slice());
    for stride in [1usize, 2, 4, 8, 16, 32, 64, 128, 256] {
        let ms = median_ms(7, || {
            let mut acc = 0;
            for &x in data.iter().step_by(black_box(stride)) {
                acc = mix(acc, x);
            }
            acc
        });
        let accesses = data.len() / stride;
        println!("stride {stride} ms {ms:.2} ns {:.3}", ms * 1e6 / accesses as f64);
    }
}
```

The `mix` function is the important trick. A plain sum along a row gets vectorised and a sum down a column does not, so comparing them measures SIMD and caching at once. The `rows-simd` line keeps the plain sum so you can see both effects.
:::

:::eyebrow part five: layout
:::

## Struct of arrays

Stride is not only something loops do. Your data types choose it for you.

Take an order with eight `u64` fields, 64 bytes, exactly one line. Summing only the prices of an array of them is a stride-64 walk: one useful number per line.

:::diagram "The same orders, packed two ways"
<svg viewBox="0 0 640 178" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Array of structs versus struct of arrays">
<text x="20" y="18" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">array of structs: one 64-byte line holds one order</text>
<rect x="20" y="28" width="35" height="30" rx="3" fill="none" stroke="var(--dim)" stroke-width="1"/>
<text x="37.5" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="9.5" font-weight="400">id</text>
<rect x="57" y="28" width="35" height="30" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="74.5" y="47" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="9.5" font-weight="400">price</text>
<rect x="94" y="28" width="35" height="30" rx="3" fill="none" stroke="var(--dim)" stroke-width="1"/>
<text x="111.5" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="9.5" font-weight="400">qty</text>
<rect x="131" y="28" width="35" height="30" rx="3" fill="none" stroke="var(--dim)" stroke-width="1"/>
<text x="148.5" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="9.5" font-weight="400">fee</text>
<rect x="168" y="28" width="35" height="30" rx="3" fill="none" stroke="var(--dim)" stroke-width="1"/>
<text x="185.5" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="9.5" font-weight="400">cust</text>
<rect x="205" y="28" width="35" height="30" rx="3" fill="none" stroke="var(--dim)" stroke-width="1"/>
<text x="222.5" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="9.5" font-weight="400">made</text>
<rect x="242" y="28" width="35" height="30" rx="3" fill="none" stroke="var(--dim)" stroke-width="1"/>
<text x="259.5" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="9.5" font-weight="400">upd</text>
<rect x="279" y="28" width="35" height="30" rx="3" fill="none" stroke="var(--dim)" stroke-width="1"/>
<text x="296.5" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="9.5" font-weight="400">stat</text>
<text x="167" y="74" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">line 0: 8 of 64 bytes wanted</text>
<rect x="324" y="28" width="35" height="30" rx="3" fill="none" stroke="var(--dim)" stroke-width="1"/>
<text x="341.5" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="9.5" font-weight="400">id</text>
<rect x="361" y="28" width="35" height="30" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="378.5" y="47" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="9.5" font-weight="400">price</text>
<rect x="398" y="28" width="35" height="30" rx="3" fill="none" stroke="var(--dim)" stroke-width="1"/>
<text x="415.5" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="9.5" font-weight="400">qty</text>
<rect x="435" y="28" width="35" height="30" rx="3" fill="none" stroke="var(--dim)" stroke-width="1"/>
<text x="452.5" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="9.5" font-weight="400">fee</text>
<rect x="472" y="28" width="35" height="30" rx="3" fill="none" stroke="var(--dim)" stroke-width="1"/>
<text x="489.5" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="9.5" font-weight="400">cust</text>
<rect x="509" y="28" width="35" height="30" rx="3" fill="none" stroke="var(--dim)" stroke-width="1"/>
<text x="526.5" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="9.5" font-weight="400">made</text>
<rect x="546" y="28" width="35" height="30" rx="3" fill="none" stroke="var(--dim)" stroke-width="1"/>
<text x="563.5" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="9.5" font-weight="400">upd</text>
<rect x="583" y="28" width="35" height="30" rx="3" fill="none" stroke="var(--dim)" stroke-width="1"/>
<text x="600.5" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="9.5" font-weight="400">stat</text>
<text x="471" y="74" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">line 1: 8 of 64 bytes wanted</text>
<text x="20" y="112" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">struct of arrays: one 64-byte line holds eight prices</text>
<rect x="20" y="122" width="35" height="30" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="37.5" y="141" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">p0</text>
<rect x="57" y="122" width="35" height="30" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="74.5" y="141" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">p1</text>
<rect x="94" y="122" width="35" height="30" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="111.5" y="141" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">p2</text>
<rect x="131" y="122" width="35" height="30" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="148.5" y="141" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">p3</text>
<rect x="168" y="122" width="35" height="30" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="185.5" y="141" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">p4</text>
<rect x="205" y="122" width="35" height="30" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="222.5" y="141" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">p5</text>
<rect x="242" y="122" width="35" height="30" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="259.5" y="141" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">p6</text>
<rect x="279" y="122" width="35" height="30" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="296.5" y="141" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">p7</text>
<text x="167" y="168" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">line 0: 64 of 64 bytes wanted</text>
<rect x="324" y="122" width="35" height="30" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="341.5" y="141" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">p8</text>
<rect x="361" y="122" width="35" height="30" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="378.5" y="141" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">p9</text>
<rect x="398" y="122" width="35" height="30" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="415.5" y="141" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">p10</text>
<rect x="435" y="122" width="35" height="30" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="452.5" y="141" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">p11</text>
<rect x="472" y="122" width="35" height="30" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="489.5" y="141" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">p12</text>
<rect x="509" y="122" width="35" height="30" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="526.5" y="141" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">p13</text>
<rect x="546" y="122" width="35" height="30" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="563.5" y="141" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">p14</text>
<rect x="583" y="122" width="35" height="30" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="600.5" y="141" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">p15</text>
<text x="471" y="168" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">line 1: 64 of 64 bytes wanted</text>
</svg>
:::

The alternative is to turn the table on its side, one `Vec` per field.

:::cards
:::card blue "Array of structs" "keeps: one record together"
- Vec<Order>
- row store
Best when you fetch or change most fields of a record at once, or jump to one record by index.
:::
:::card green "Struct of arrays" "keeps: one field together"
- Vec<u64> per field
- column store
Best when a loop reads one or two fields of very many records. Friendly to SIMD.
:::
:::

I ran both at three sizes: 512 orders (32 KiB, fits L1), 16K orders (1 MiB, fits L2) and 4M orders (256 MiB, fits nothing). Numbers are nanoseconds per order.

:::matrix
| Task | 512 AoS / SoA | 16K AoS / SoA | 4M AoS / SoA |
|---|---|---|---|
| Sum one field | 0.24 / 0.09 | 0.32 / 0.09 | 4.9 / 0.29 |
| Read all eight | 0.54 / 0.39 | 0.74 / 0.68 | 5.4 / 4.2 |
| Update all eight | 0.64 / 0.86 | 1.02 / 1.00 | 6.3 / 8.0 |
:::

Three different stories sit in that table.

:::accordion 2 "Reading one field" "the famous case" green open
:::decision Big data
At 4M orders, struct of arrays is about 17 times faster. It moves one eighth of the bytes.
:::
:::decision Small data
At 512 orders everything is in L1 and it is still 2.8 times faster, so this part is not cache misses. My reading is that a contiguous column is far easier to vectorise.
:::
:::
:::accordion 3 "Reading everything" "a near draw" blue
:::decision Same bytes
Both layouts must move all 256 MiB, so the large-size gap is modest.
:::
:::
:::accordion 4 "Updating everything" "struct of arrays is not free" purple
:::decision In L1
Array of structs wins, 0.64 against 0.86 ns. Eight separate passes cost something.
:::
:::decision In DRAM
The ranges overlap heavily between rounds (5.1 to 7.8 against 4.6 to 8.2). I call it no winner.
:::
:::

:::details "The full layout.rs program"
```rust filename="layout.rs"
use std::hint::black_box;
use std::time::Instant;

/// Array of structs: 64 bytes each, one cache line.
#[derive(Clone, Copy)]
#[repr(C, align(64))]
struct Order {
    id: u64,
    price: u64,
    quantity: u64,
    fee: u64,
    customer: u64,
    created: u64,
    updated: u64,
    status: u64,
}

/// Struct of arrays: the same data, one `Vec` per field.
struct Orders {
    id: Vec<u64>,
    price: Vec<u64>,
    quantity: Vec<u64>,
    fee: Vec<u64>,
    customer: Vec<u64>,
    created: Vec<u64>,
    updated: Vec<u64>,
    status: Vec<u64>,
}

/// Median of 7 timings, in nanoseconds per order. Small inputs are repeated so
/// that each timing covers about 32 million orders.
fn ns_per_order(n: usize, mut f: impl FnMut() -> u64) -> f64 {
    let repeats = ((1 << 25) / n).max(1);
    let mut times: Vec<f64> = (0..7)
        .map(|_| {
            let start = Instant::now();
            for _ in 0..repeats {
                black_box(f());
            }
            start.elapsed().as_nanos() as f64 / (n * repeats) as f64
        })
        .collect();
    times.sort_by(f64::total_cmp);
    times[3]
}

fn main() {
    for n in [512usize, 16 * 1024, 4 * 1024 * 1024] {
        let mut aos: Vec<Order> = (0..n as u64)
            .map(|i| Order { id: i, price: i, quantity: i, fee: i, customer: i, created: i, updated: i, status: i })
            .collect();
        let column = || (0..n as u64).collect::<Vec<u64>>();
        let mut soa = Orders {
            id: column(), price: column(), quantity: column(), fee: column(),
            customer: column(), created: column(), updated: column(), status: column(),
        };

        // Read one field of every order.
        let one_aos = ns_per_order(n, || black_box(&aos).iter().fold(0, |s, o| s.wrapping_add(o.price)));
        let one_soa = ns_per_order(n, || black_box(&soa).price.iter().fold(0, |s, &p| s.wrapping_add(p)));

        // Read all eight fields of every order.
        let all_aos = ns_per_order(n, || {
            black_box(&aos).iter().fold(0, |s, o| {
                s ^ (o.id + o.price + o.quantity + o.fee + o.customer + o.created + o.updated + o.status)
            })
        });
        let all_soa = ns_per_order(n, || {
            let t = black_box(&soa);
            (0..n).fold(0, |s, i| {
                s ^ (t.id[i] + t.price[i] + t.quantity[i] + t.fee[i]
                    + t.customer[i] + t.created[i] + t.updated[i] + t.status[i])
            })
        });

        // Write all eight fields of every order.
        let write_aos = ns_per_order(n, || {
            for o in black_box(&mut aos).iter_mut() {
                o.id += 1; o.price += 1; o.quantity += 1; o.fee += 1;
                o.customer += 1; o.created += 1; o.updated += 1; o.status += 1;
            }
            0
        });
        let write_soa = ns_per_order(n, || {
            let t = black_box(&mut soa);
            let columns = [&mut t.id, &mut t.price, &mut t.quantity, &mut t.fee,
                           &mut t.customer, &mut t.created, &mut t.updated, &mut t.status];
            for column in columns {
                for value in column.iter_mut() {
                    *value += 1;
                }
            }
            0
        });

        println!("{n} read-one {one_aos:.3} {one_soa:.3}");
        println!("{n} read-all {all_aos:.3} {all_soa:.3}");
        println!("{n} write-all {write_aos:.3} {write_soa:.3}");
    }
}
```
:::

:::callout tip "A middle road"
You do not have to choose for the whole struct. Split it into hot fields that loops scan and cold fields that are only read now and then, and keep two parallel `Vec`s.
:::

:::eyebrow part six: more than one core
:::

## False sharing

So far one core paid for its own habits. With several cores, you can pay for your neighbour's.

Each core has its own L1 and L2. If two cores hold copies of a line and one writes to it, the other copy must be thrown away first. The hardware tracks this per **line**. It has no idea that you meant two separate variables.

:::diagram-sequence
:::step "Two counters, 8 bytes apart, so they share one 64-byte line. No core has it yet. M means modified and owned here, E means the only clean copy, I means invalid."
<svg viewBox="0 0 640 246" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 1">
<defs><marker id="cl-pp1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="40" y="10" width="240" height="38" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="160" y="34" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">core 0 runs thread 0</text>
<text x="48" y="68" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">core 0's L1</text>
<rect x="360" y="10" width="240" height="38" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="480" y="34" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">core 1 runs thread 1</text>
<text x="368" y="68" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">core 1's L1</text>
<rect x="50" y="76" width="220" height="44" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="160" y="103" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">(line not here)</text>
<rect x="370" y="76" width="220" height="44" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="480" y="103" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">(line not here)</text>
<rect x="40" y="166" width="560" height="34" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="320" y="188" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">shared L3 and memory</text>
<text x="320" y="232" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">one line, two unrelated variables</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 303" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 1">
<defs><marker id="cl-pp1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="6" y="8" width="158" height="38" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="85" y="32" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">core 0 · thread 0</text>
<text x="8" y="66" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">core 0's L1</text>
<rect x="208" y="8" width="158" height="38" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="287" y="32" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">core 1 · thread 1</text>
<text x="210" y="66" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">core 1's L1</text>
<rect x="6" y="76" width="158" height="86" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="85" y="123" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">(line not here)</text>
<rect x="208" y="76" width="158" height="86" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="287" y="123" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">(line not here)</text>
<rect x="6" y="206" width="360" height="36" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="229" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="400">shared L3 and memory</text>
<text x="186" y="270" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">one line, two unrelated variables</text>
</svg>
:::
:::step "Thread 0 increments counter 0. Its core fetches the whole line, including the neighbour it never asked for."
<svg viewBox="0 0 640 246" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 2">
<defs><marker id="cl-pp2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="40" y="10" width="240" height="38" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="160" y="34" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">core 0 runs thread 0</text>
<text x="48" y="68" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">core 0's L1</text>
<rect x="360" y="10" width="240" height="38" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="480" y="34" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">core 1 runs thread 1</text>
<text x="368" y="68" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">core 1's L1</text>
<rect x="50" y="76" width="220" height="44" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<rect x="58" y="85" width="86" height="26" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="101" y="102" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">counter 0</text>
<rect x="150" y="85" width="86" height="26" rx="4" fill="none" stroke="var(--dim)" stroke-width="1"/>
<text x="193" y="102" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">counter 1</text>
<text x="256" y="103" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="700">E</text>
<rect x="370" y="76" width="220" height="44" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="480" y="103" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">(line not here)</text>
<path d="M160 164 L160 124" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#cl-pp2)"/>
<rect x="40" y="166" width="560" height="34" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="320" y="188" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">shared L3 and memory</text>
<text x="320" y="232" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">core 0 now holds both counters</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 303" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 2">
<defs><marker id="cl-pp2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="6" y="8" width="158" height="38" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="85" y="32" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">core 0 · thread 0</text>
<text x="8" y="66" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">core 0's L1</text>
<rect x="208" y="8" width="158" height="38" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="287" y="32" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">core 1 · thread 1</text>
<text x="210" y="66" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">core 1's L1</text>
<rect x="6" y="76" width="158" height="86" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<rect x="15" y="85" width="108" height="31" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="69" y="105" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">counter 0</text>
<rect x="15" y="122" width="108" height="31" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" />
<text x="69" y="142" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">counter 1</text>
<text x="144" y="124" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="700">E</text>
<rect x="208" y="76" width="158" height="86" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="287" y="123" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">(line not here)</text>
<path d="M85 204 L85 166" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#cl-pp2)" />
<rect x="6" y="206" width="360" height="36" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="229" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="400">shared L3 and memory</text>
<text x="186" y="270" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">core 0 now holds both counters</text>
</svg>
:::
:::step "Thread 0 writes. The line is now Modified in core 0: the only valid copy in the machine."
<svg viewBox="0 0 640 246" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 3">
<defs><marker id="cl-pp3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="40" y="10" width="240" height="38" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="160" y="34" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">core 0 runs thread 0</text>
<text x="48" y="68" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">core 0's L1</text>
<rect x="360" y="10" width="240" height="38" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="480" y="34" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">core 1 runs thread 1</text>
<text x="368" y="68" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">core 1's L1</text>
<rect x="50" y="76" width="220" height="44" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="58" y="85" width="86" height="26" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="101" y="102" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">counter 0</text>
<rect x="150" y="85" width="86" height="26" rx="4" fill="none" stroke="var(--dim)" stroke-width="1"/>
<text x="193" y="102" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">counter 1</text>
<text x="256" y="103" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">M</text>
<rect x="370" y="76" width="220" height="44" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="480" y="103" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">(line not here)</text>
<rect x="40" y="166" width="560" height="34" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="320" y="188" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">shared L3 and memory</text>
<text x="320" y="232" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">writing needs exclusive ownership</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 303" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 3">
<defs><marker id="cl-pp3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="6" y="8" width="158" height="38" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="85" y="32" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">core 0 · thread 0</text>
<text x="8" y="66" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">core 0's L1</text>
<rect x="208" y="8" width="158" height="38" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="287" y="32" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">core 1 · thread 1</text>
<text x="210" y="66" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">core 1's L1</text>
<rect x="6" y="76" width="158" height="86" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<rect x="15" y="85" width="108" height="31" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="69" y="105" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">counter 0</text>
<rect x="15" y="122" width="108" height="31" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" />
<text x="69" y="142" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">counter 1</text>
<text x="144" y="124" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="700">M</text>
<rect x="208" y="76" width="158" height="86" rx="6" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="287" y="123" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">(line not here)</text>
<rect x="6" y="206" width="360" height="36" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="229" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="400">shared L3 and memory</text>
<text x="186" y="270" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">writing needs exclusive ownership</text>
</svg>
:::
:::step "Thread 1 increments counter 1. To write it, core 1 must own the line, so core 0's copy is invalidated and the data crosses over."
<svg viewBox="0 0 640 246" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 4">
<defs><marker id="cl-pp4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="40" y="10" width="240" height="38" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="160" y="34" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">core 0 runs thread 0</text>
<text x="48" y="68" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">core 0's L1</text>
<rect x="360" y="10" width="240" height="38" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="480" y="34" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">core 1 runs thread 1</text>
<text x="368" y="68" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">core 1's L1</text>
<rect x="50" y="76" width="220" height="44" rx="6" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<rect x="58" y="85" width="86" height="26" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" opacity=".35"/>
<text x="101" y="102" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">counter 0</text>
<rect x="150" y="85" width="86" height="26" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" opacity=".35"/>
<text x="193" y="102" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">counter 1</text>
<text x="256" y="103" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="700">I</text>
<rect x="370" y="76" width="220" height="44" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="378" y="85" width="86" height="26" rx="4" fill="none" stroke="var(--dim)" stroke-width="1"/>
<text x="421" y="102" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">counter 0</text>
<rect x="470" y="85" width="86" height="26" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="513" y="102" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">counter 1</text>
<text x="576" y="103" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">M</text>
<path d="M272 98 L366 98" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#cl-pp4)"/>
<rect x="40" y="166" width="560" height="34" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="320" y="188" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">shared L3 and memory</text>
<text x="320" y="232" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">core 0 lost a line it was about to reuse</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 303" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 4">
<defs><marker id="cl-pp4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="6" y="8" width="158" height="38" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="85" y="32" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">core 0 · thread 0</text>
<text x="8" y="66" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">core 0's L1</text>
<rect x="208" y="8" width="158" height="38" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="287" y="32" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">core 1 · thread 1</text>
<text x="210" y="66" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">core 1's L1</text>
<rect x="6" y="76" width="158" height="86" rx="6" fill="none" stroke="var(--line)" stroke-width="1.2" />
<rect x="15" y="85" width="108" height="31" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" opacity=".35" />
<text x="69" y="105" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">counter 0</text>
<rect x="15" y="122" width="108" height="31" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" opacity=".35" />
<text x="69" y="142" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">counter 1</text>
<text x="144" y="124" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="700">I</text>
<rect x="208" y="76" width="158" height="86" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<rect x="217" y="85" width="108" height="31" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" />
<text x="271" y="105" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">counter 0</text>
<rect x="217" y="122" width="108" height="31" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="271" y="142" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">counter 1</text>
<text x="346" y="124" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="700">M</text>
<path d="M168 119 L204 119" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#cl-pp4)" />
<rect x="6" y="206" width="360" height="36" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="229" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="400">shared L3 and memory</text>
<text x="186" y="270" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">core 0 lost a line it was about to reuse</text>
</svg>
:::
:::step "Thread 0 comes back for its next increment and misses. The line crosses again. Neither thread ever read the other's counter."
<svg viewBox="0 0 640 246" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 5">
<defs><marker id="cl-pp5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="40" y="10" width="240" height="38" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="160" y="34" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">core 0 runs thread 0</text>
<text x="48" y="68" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">core 0's L1</text>
<rect x="360" y="10" width="240" height="38" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="480" y="34" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">core 1 runs thread 1</text>
<text x="368" y="68" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">core 1's L1</text>
<rect x="50" y="76" width="220" height="44" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="58" y="85" width="86" height="26" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="101" y="102" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">counter 0</text>
<rect x="150" y="85" width="86" height="26" rx="4" fill="none" stroke="var(--dim)" stroke-width="1"/>
<text x="193" y="102" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">counter 1</text>
<text x="256" y="103" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">M</text>
<rect x="370" y="76" width="220" height="44" rx="6" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<rect x="378" y="85" width="86" height="26" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" opacity=".35"/>
<text x="421" y="102" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">counter 0</text>
<rect x="470" y="85" width="86" height="26" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" opacity=".35"/>
<text x="513" y="102" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">counter 1</text>
<text x="576" y="103" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="700">I</text>
<path d="M368 98 L274 98" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#cl-pp5)"/>
<rect x="40" y="166" width="560" height="34" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="320" y="188" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">shared L3 and memory</text>
<text x="320" y="232" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">a miss on data nobody else touched</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 303" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 5">
<defs><marker id="cl-pp5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="6" y="8" width="158" height="38" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="85" y="32" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">core 0 · thread 0</text>
<text x="8" y="66" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">core 0's L1</text>
<rect x="208" y="8" width="158" height="38" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="287" y="32" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">core 1 · thread 1</text>
<text x="210" y="66" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">core 1's L1</text>
<rect x="6" y="76" width="158" height="86" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<rect x="15" y="85" width="108" height="31" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="69" y="105" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">counter 0</text>
<rect x="15" y="122" width="108" height="31" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" />
<text x="69" y="142" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">counter 1</text>
<text x="144" y="124" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="700">M</text>
<rect x="208" y="76" width="158" height="86" rx="6" fill="none" stroke="var(--line)" stroke-width="1.2" />
<rect x="217" y="85" width="108" height="31" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" opacity=".35" />
<text x="271" y="105" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">counter 0</text>
<rect x="217" y="122" width="108" height="31" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" opacity=".35" />
<text x="271" y="142" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">counter 1</text>
<text x="346" y="124" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="700">I</text>
<path d="M204 119 L168 119" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#cl-pp5)" />
<rect x="6" y="206" width="360" height="36" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="229" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="400">shared L3 and memory</text>
<text x="186" y="270" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">a miss on data nobody else touched</text>
</svg>
:::
:::step "Repeat millions of times. The line ping-pongs, and every locked increment waits for it to arrive."
<svg viewBox="0 0 640 246" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 6">
<defs><marker id="cl-pp6" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="40" y="10" width="240" height="38" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="160" y="34" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">core 0 runs thread 0</text>
<text x="48" y="68" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">core 0's L1</text>
<rect x="360" y="10" width="240" height="38" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="480" y="34" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">core 1 runs thread 1</text>
<text x="368" y="68" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">core 1's L1</text>
<rect x="50" y="76" width="220" height="44" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="58" y="85" width="86" height="26" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="101" y="102" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">counter 0</text>
<rect x="150" y="85" width="86" height="26" rx="4" fill="none" stroke="var(--dim)" stroke-width="1"/>
<text x="193" y="102" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">counter 1</text>
<text x="256" y="103" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">M</text>
<rect x="370" y="76" width="220" height="44" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="378" y="85" width="86" height="26" rx="4" fill="none" stroke="var(--dim)" stroke-width="1"/>
<text x="421" y="102" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">counter 0</text>
<rect x="470" y="85" width="86" height="26" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="513" y="102" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">counter 1</text>
<text x="576" y="103" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">M</text>
<path d="M274 98 L366 98" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#cl-pp6)" marker-start="url(#cl-pp6)"/>
<rect x="40" y="166" width="560" height="34" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="320" y="188" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">shared L3 and memory</text>
<text x="320" y="232" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">(drawn with both owners: in reality they alternate)</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 303" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 6">
<defs><marker id="cl-pp6" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="6" y="8" width="158" height="38" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="85" y="32" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">core 0 · thread 0</text>
<text x="8" y="66" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">core 0's L1</text>
<rect x="208" y="8" width="158" height="38" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="287" y="32" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">core 1 · thread 1</text>
<text x="210" y="66" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">core 1's L1</text>
<rect x="6" y="76" width="158" height="86" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<rect x="15" y="85" width="108" height="31" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="69" y="105" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">counter 0</text>
<rect x="15" y="122" width="108" height="31" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" />
<text x="69" y="142" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">counter 1</text>
<text x="144" y="124" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="700">M</text>
<rect x="208" y="76" width="158" height="86" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<rect x="217" y="85" width="108" height="31" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" />
<text x="271" y="105" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">counter 0</text>
<rect x="217" y="122" width="108" height="31" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="271" y="142" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">counter 1</text>
<text x="346" y="124" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="700">M</text>
<path d="M168 119 L204 119" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#cl-pp6)" marker-start="url(#cl-pp6)" />
<rect x="6" y="206" width="360" height="36" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="229" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="400">shared L3 and memory</text>
<text x="186" y="270" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">(drawn with both owners:</text>
<text x="186" y="288.9" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">in reality they alternate)</text>
</svg>
:::
:::step "Pad each counter to its own line. Each core takes ownership once and keeps it. Same code, same counts, different addresses."
<svg viewBox="0 0 640 246" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 7">
<defs><marker id="cl-pp7" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="40" y="10" width="240" height="38" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="160" y="34" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">core 0 runs thread 0</text>
<text x="48" y="68" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">core 0's L1</text>
<rect x="50" y="76" width="220" height="44" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="58" y="85" width="86" height="26" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="101" y="102" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">counter 0</text>
<text x="196" y="102" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">padding</text>
<text x="256" y="103" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">M</text>
<rect x="360" y="10" width="240" height="38" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="480" y="34" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">core 1 runs thread 1</text>
<text x="368" y="68" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">core 1's L1</text>
<rect x="370" y="76" width="220" height="44" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="378" y="85" width="86" height="26" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="421" y="102" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">counter 1</text>
<text x="516" y="102" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">padding</text>
<text x="576" y="103" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">M</text>
<rect x="40" y="166" width="560" height="34" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="320" y="188" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">shared L3 and memory</text>
<text x="320" y="232" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">two lines, two owners, no traffic between the cores</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 303" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 7">
<defs><marker id="cl-pp7" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="6" y="8" width="158" height="38" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="85" y="32" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">core 0 · thread 0</text>
<text x="8" y="66" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">core 0's L1</text>
<rect x="6" y="76" width="158" height="86" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<rect x="15" y="85" width="108" height="31" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="69" y="105" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">counter 0</text>
<text x="69" y="142" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">padding</text>
<text x="144" y="124" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="700">M</text>
<rect x="208" y="8" width="158" height="38" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="287" y="32" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">core 1 · thread 1</text>
<text x="210" y="66" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">core 1's L1</text>
<rect x="208" y="76" width="158" height="86" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<rect x="217" y="85" width="108" height="31" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="271" y="105" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">counter 1</text>
<text x="271" y="142" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">padding</text>
<text x="346" y="124" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="700">M</text>
<rect x="6" y="206" width="360" height="36" rx="6" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="229" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="400">shared L3 and memory</text>
<text x="186" y="270" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">two lines, two owners, no</text>
<text x="186" y="288.9" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">traffic between the cores</text>
</svg>
:::
:::

Here is the same thing as a conversation.

:::mermaid
sequenceDiagram
    participant A as Core 0
    participant L as The shared line
    participant B as Core 1
    A->>L: I want to write bytes 0 to 7
    L-->>A: yours alone
    B->>L: I want to write bytes 8 to 15
    L->>A: give it up, your copy is now invalid
    L-->>B: yours alone
    A->>L: I want to write bytes 0 to 7 again
    L->>B: give it up
    L-->>A: yours alone, after a long wait
:::

### Measuring it

Each thread increments its own counter and nothing else. No thread ever reads another's. I run it with the counters packed 8 bytes apart, then padded to 64 bytes, then to 128. Threads are pinned to separate vCPUs.

```rust filename="layouts.rs" highlight="3,6,9"
/// Eight counters side by side: 8 bytes apart.
#[repr(C, align(128))]
struct Packed([AtomicU64; 8]);

/// One counter per cache line.
#[repr(align(64))]
struct Pad64(AtomicU64);

/// One counter per pair of lines.
#[repr(align(128))]
struct Pad128(AtomicU64);
```

With `fetch_add`, in nanoseconds per increment per thread:

| Threads | Packed | 64-byte padding | 128-byte padding |
|---|---|---|---|
| 1 | 4.7 | 4.7 | 4.7 |
| 2 | 47 (26 to 49) | 4.7 | 4.7 |
| 4 | 108 (96 to 116) | 9.0 | 8.9 |

:::now-progress
# Cost of one increment, packed with 4 threads = 100%
4 threads, packed | 100 | warn
2 threads, packed | 44 | purple
4 threads, padded | 8 | blue
1 thread | 4 | acc
:::

There it is. Two threads doing independent work on neighbouring words are ten times slower than the same two threads 64 bytes apart. Four are twelve times slower. Adding threads made the packed version dramatically *worse* in total: one thread manages about 210 million increments a second, four packed threads about 37 million between them.

:::callout warn "The 4-thread oddity"
Even fully padded, four threads run each increment at half the speed of one or two. One explanation is that these 4 vCPUs are really 2 physical cores with two hardware threads each, which the hypervisor hides. Another is plain contention on the host. From inside the guest I cannot tell which.
:::

### The result that surprised me

Now replace the locked `fetch_add` with a load followed by a store. That is perfectly correct when each counter has one writer, and it compiles to an ordinary increment in memory with no `lock` prefix.

| Threads | Packed | 64-byte padding | 128-byte padding |
|---|---|---|---|
| 1 | 0.26 | 0.26 | 0.26 |
| 2 | 0.28 | 0.26 | 0.26 |
| 4 | 0.50 | 0.49 | 0.49 |

Almost no false sharing at all. The lines are still shared, but the penalty barely reaches the program. My reading: a core can forward its own buffered store to its next load without owning the line, and several buffered writes can drain together when the line does arrive. A locked instruction cannot take that shortcut, because it must own the line at that moment.

:::callout danger "Do not conclude that plain stores are safe"
This is one microbenchmark with nothing else going on. Real loops mix loads, stores and reads of neighbouring fields, and the buffering that hid the cost here can run out. Padding a genuinely hot, genuinely shared-line variable is still the right call.
:::

:::details "The full sharing.rs program"
```rust filename="sharing.rs"
use std::hint::black_box;
use std::sync::Barrier;
use std::sync::atomic::{AtomicU64, Ordering::Relaxed};
use std::time::Instant;

// Linux only. Pinning keeps the scheduler from stacking two threads on one CPU,
// which would hide the effect being measured.
unsafe extern "C" {
    fn sched_setaffinity(pid: i32, size: usize, mask: *const u64) -> i32;
}

fn pin_to(cpu: usize) {
    let mask = [1u64 << cpu];
    assert_eq!(unsafe { sched_setaffinity(0, size_of_val(&mask), mask.as_ptr()) }, 0);
}

/// Eight counters side by side: 8 bytes apart.
#[repr(C, align(128))]
struct Packed([AtomicU64; 8]);

#[repr(align(64))]
#[derive(Default)]
struct Pad64(AtomicU64);

#[repr(align(128))]
#[derive(Default)]
struct Pad128(AtomicU64);

/// Aligning the array too makes elements 0 and 1 of `Pad64` a 128-byte pair.
#[repr(align(128))]
struct Aligned<T>(T);

#[derive(Clone, Copy)]
enum Op {
    /// A locked read-modify-write.
    FetchAdd,
    /// A plain load then a plain store: enough when one thread owns the counter.
    LoadStore,
    /// Count in a register, publish once at the end.
    Local,
}

/// Runs one thread per counter and returns nanoseconds per increment per thread.
fn run(counters: &[&AtomicU64], op: Op) -> f64 {
    // Long enough in every case that thread start-up does not matter.
    let per_thread: u64 = match op {
        Op::FetchAdd => 20_000_000,
        Op::LoadStore | Op::Local => 400_000_000,
    };
    let barrier = Barrier::new(counters.len());
    let spans: Vec<(Instant, Instant)> = std::thread::scope(|s| {
        let handles: Vec<_> = counters
            .iter()
            .enumerate()
            .map(|(cpu, &counter)| {
                let barrier = &barrier;
                s.spawn(move || {
                    pin_to(cpu);
                    barrier.wait();
                    let start = Instant::now();
                    match op {
                        Op::FetchAdd => {
                            for _ in 0..per_thread {
                                counter.fetch_add(1, Relaxed);
                            }
                        }
                        Op::LoadStore => {
                            for _ in 0..per_thread {
                                counter.store(counter.load(Relaxed) + 1, Relaxed);
                            }
                        }
                        Op::Local => {
                            let mut n = 0u64;
                            for _ in 0..per_thread {
                                n = black_box(n + 1);
                            }
                            counter.fetch_add(n, Relaxed);
                        }
                    }
                    (start, Instant::now())
                })
            })
            .collect();
        handles.into_iter().map(|h| h.join().unwrap()).collect()
    });
    let first = spans.iter().map(|s| s.0).min().unwrap();
    let last = spans.iter().map(|s| s.1).max().unwrap();
    (last - first).as_nanos() as f64 / per_thread as f64
}

fn median(mut f: impl FnMut() -> f64) -> f64 {
    let mut times: Vec<f64> = (0..5).map(|_| f()).collect();
    times.sort_by(f64::total_cmp);
    times[2]
}

fn main() {
    let packed = Packed(Default::default());
    let pad64: Aligned<[Pad64; 8]> = Aligned(Default::default());
    let pad128: [Pad128; 8] = Default::default();

    for (name, op) in [("fetch_add", Op::FetchAdd), ("load_store", Op::LoadStore), ("local", Op::Local)] {
        for threads in [1, 2, 4] {
            let a: Vec<&AtomicU64> = packed.0[..threads].iter().collect();
            let b: Vec<&AtomicU64> = pad64.0[..threads].iter().map(|p| &p.0).collect();
            let c: Vec<&AtomicU64> = pad128[..threads].iter().map(|p| &p.0).collect();
            println!("{name} {threads} packed {:.2}", median(|| run(&a, op)));
            println!("{name} {threads} pad64 {:.2}", median(|| run(&b, op)));
            println!("{name} {threads} pad128 {:.2}", median(|| run(&c, op)));
        }
    }
}
```

The `local` rows it prints also go through memory on every iteration, because `black_box` forces that, so they match `load_store`. A real local variable with one publish at the end would cost next to nothing per item, which is the best fix of all.
:::

### 64 or 128?

I measured no difference between 64 and 128 bytes. Libraries still often choose 128, and there is a reason.

:::quote "Intel 64 and IA-32 Architectures Optimization Reference Manual, volume 2"
Spatial Prefetcher: This prefetcher strives to complete every cache line fetched to the L2 cache with the pair line that completes it to a 128-byte aligned chunk.
:::

`CachePadded` in `crossbeam-utils` 0.8.23 aligns to 128 bytes on x86-64 for this reason, and calls its own figure "just a reasonable guess". Padding costs memory, so reach for it on a handful of hot variables, not on every element of a large array.

### Where it hides in real code

:::icon-cards accent
chip | Per-thread counters | A stats array indexed by thread id is the classic case.
network | Queue ends | The head is written by consumers, the tail by producers. Keep them on different lines.
shield | Lock next to its data | Waiters hammering the lock word can disturb the owner who is writing the data.
flag | A hot field beside config | Readers of a value that never changes still miss if something else in its line keeps changing.
work | Sharded anything | Shards meant to remove contention bring it back if they sit side by side.
:::

:::callout info "Writes are what hurt"
Many cores can hold the same line while everyone only reads it. Trouble starts when somebody writes. The Linux kernel's documentation makes the same point: you need shared data with at least one writer.
:::

:::eyebrow part seven: what to do about it
:::

## Diagnosing a slow loop

:::mermaid
flowchart TD
    A["A loop is slower than the arithmetic explains"] --> B{"Does it get worse with more threads?"}
    B -->|yes| C{"Do threads write nearby data?"}
    C -->|yes| D["Suspect sharing: pad or keep local"]
    C -->|no| E["Look at locks, allocator, memory bandwidth"]
    B -->|no| F{"Is the data bigger than L2?"}
    F -->|no| G["Probably compute bound: check SIMD and branches"]
    F -->|yes| H{"Is the next address known early?"}
    H -->|no| I["Pointer chasing: change the structure"]
    H -->|yes| J["Improve order, stride or layout"]
:::

On bare metal you can go further than timing. The kernel's false-sharing guide uses `perf c2c`, which finds lines that bounce between cores:

```bash
perf c2c record -ag sleep 3
perf c2c report --call-graph none -k vmlinux
```

I did **not** run these here: `perf` is not installed on this VM, and `perf c2c` depends on hardware sampling support that a guest may not expose.

:::matrix
| Symptom | Likely cause | First thing to try |
|---|---|---|
| Fast for small inputs, falls off a step | working set left a cache level | shrink the data, block the loop |
| One input size is mysteriously slow | power-of-two stride, set conflicts | pad the row by a few elements |
| Loop reads one field of a big struct | wasted line bandwidth | split hot fields or use columns |
| Linked structure is slow | dependent misses | arrays and indices instead of pointers |
| More threads, less throughput | shared lines | per-thread locals, then padding |
:::

:::accordion 5 "What I would do, in order" "cheapest first" acc open
:::decision Measure the real thing
Time the actual workload at the actual size. A benchmark that fits in L1 tells you nothing about production data.
:::
:::decision Fix the order
Swapping two loops or sorting the indices first costs a few lines and no design change.
:::
:::decision Shrink the data
Smaller types and fewer fields mean more useful bytes per line everywhere at once.
:::
:::decision Change the layout
Columns or a hot and cold split. This touches many call sites, so do it where a profile points.
:::
:::decision Pad, last and narrowly
Only the few variables that several cores write. Padding everything just wastes the cache you were trying to save.
:::
:::

### Where these ideas come from

:::timeline
2006 | RAM locality is king | Jim Gray's talk puts it in the title. | book
2007 | What every programmer should know about memory | Ulrich Drepper's long series appears on LWN. | book
2011 | 128-byte pairs | Sandy Bridge, whose manual section describes the spatial prefetcher. | chip
2017 | C++17 names the problem | The standard adds hardware_destructive_interference_size. | flag
2026 | Your turn | Run the five programs on your own machine and compare. | terminal | current
:::

## Takeaways

:::stack
The line | 64 bytes is the unit you pay in
Order | walk memory the way it is laid out
Dependence | random is tolerable, dependent random is not
Powers of two | huge aligned strides collapse the cache into a few sets
Layout | columns for scans, records for whole-record work
Sharing | independent threads need independent lines
Humility | a VM hides things, so report the spread
:::

- The same loop in a different order ran 5 times slower, with identical arithmetic.
- A dependent random load cost about 170 ns against about 1 ns for an in-order one.
- Summing one field from columns was about 17 times faster at 256 MiB.
- Packed atomic counters were 10 to 12 times slower than padded ones.
- Software prefetch and 128-byte padding showed no clear gain on this machine. Not every textbook effect appears on every box.

:::callout success "One sentence to keep"
The computer does not read variables, it reads lines, so arrange your data as if you were packing the lines yourself.
:::

## Further reading

- Ulrich Drepper, [What every programmer should know about memory, part 1](https://lwn.net/Articles/250967/) and [part 2, CPU caches](https://lwn.net/Articles/252125/)
- Intel, [64 and IA-32 Architectures Optimization Reference Manual, volume 2](https://cdrdv2-public.intel.com/930022/356477-051-optimization-reference-manual-vol2.pdf)
- Linux kernel documentation, [False Sharing](https://kernel.org/doc/html/latest/kernel-hacking/false-sharing.html)
- [perf-c2c(1) manual page](https://man7.org/linux/man-pages/man1/perf-c2c.1.html)
- The source of `CachePadded`, `src/cache_padded.rs` in the `crossbeam-utils` crate
