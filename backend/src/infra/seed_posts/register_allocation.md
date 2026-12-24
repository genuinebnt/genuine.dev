A compiler's intermediate code pretends there are unlimited variables. The machine has a small fixed set: plain x86-64 gives you 16 general-purpose registers, one of which is the stack pointer. When a loop keeps more values alive than there are registers, something has to live in memory, and choosing the wrong something means a load on every iteration. How should a compiler choose, and why do two good compilers answer differently?

:::meta-pills
Topic | Compiler backends
Language | Rust, edition 2024
Code | a runnable allocator
Contenders | graph colouring vs linear scan
Referee | an interpreter
:::

I will follow one small loop through both classic answers, graph colouring and linear scan, with a Rust allocator you can run. Then I will measure where the two differ, and the answer turned out to be less about the algorithm than I assumed.

:::callout tip "The one-sentence version"
Work out which values are alive together, hand out registers so that no two of them collide, and when you run out, be very careful about who goes to memory.
:::

:::icon-cards accent
layers | Liveness | Which values exist at the same time.
network | Interference | Which pairs can never share a register.
chip | Colouring and scanning | Two ways to hand the registers out.
flag | Spilling | What happens to the value that loses.
:::

:::eyebrow part one · the program
:::

## The program

Here is the input, in a three-address code where every name is a virtual register. `B1` is a loop header and `B2` is its body.

```text
B0:  n = 1000
     i = 0
     sum = 0
     k = 3
     bias = 7
     jmp B1
B1:  c = i < n
     br c, B2, B3
B2:  t = i * k
     sum2 = sum + t
     sum = sum2          (a move)
     i2 = i + 1
     i = i2              (a move)
     jmp B1
B3:  r = sum + bias
     r = r * k
     ret r
```

The two moves are the kind of thing a compiler produces when it lowers SSA phi nodes. A good allocator makes them disappear.

:::diagram "The example program as a control flow graph"
<svg viewBox="0 0 600 262" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Control flow graph of the loop">
<defs><marker id="ra-cfg" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="20" y="80" width="130" height="112" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.4"/>
<text x="85" y="98" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="700">B0 · entry</text>
<text x="85" y="116" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">n = 1000</text>
<text x="85" y="131" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">i = 0, sum = 0</text>
<text x="85" y="146" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">k = 3</text>
<text x="85" y="161" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">bias = 7</text>
<rect x="190" y="104" width="130" height="64" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/>
<text x="255" y="122" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">B1 · header</text>
<text x="255" y="140" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">c = i &lt; n</text>
<text x="255" y="155" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">br c, B2, B3</text>
<rect x="396" y="20" width="180" height="112" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4"/>
<text x="486" y="38" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="700">B2 · body</text>
<text x="486" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">t = i * k</text>
<text x="486" y="71" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">sum2 = sum + t</text>
<text x="486" y="86" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">sum = sum2</text>
<text x="486" y="101" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">i2 = i + 1, i = i2</text>
<rect x="396" y="170" width="180" height="80" rx="8" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.4"/>
<text x="486" y="188" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="12" font-weight="700">B3 · exit</text>
<text x="486" y="206" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">r = sum + bias</text>
<text x="486" y="221" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">r = r * k</text>
<text x="486" y="236" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">ret r</text>
<path d="M150 136 L190 136" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#ra-cfg)"/>
<path d="M320 118 L396 74" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#ra-cfg)"/>
<path d="M320 156 L396 205" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#ra-cfg)"/>
<path d="M396 40 C 320 40, 255 50, 255 104" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#ra-cfg)" stroke-dasharray="5 4"/>
<text x="344" y="90" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">true</text>
<text x="344" y="196" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">false</text>
<text x="318" y="34" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">back edge</text>
</svg>
:::

Two values deserve attention.

:::cards
:::card blue "k" "owns: the multiplier"
- hot
- read every iteration
Read on every trip round the loop and once more at the very end. Sending it to memory would be expensive.
:::
:::card amber "bias" "owns: the final offset"
- cold
- read once
Sits untouched through the whole loop and is read exactly once, after it. The obvious value to evict.
:::
:::

:::callout warn "Remember these two"
If one of the five long-lived values has to go to memory, it is obviously `bias`. Keep that in mind, because one of the textbook algorithms gets it wrong.
:::

:::section liveness and interference
:::

## Liveness: which values exist at the same time

A value is **live** at a point if some path from that point reads it before overwriting it. Two values that are never live together can share a register. Everything else follows from that.

:::aside 🔍 "The liveness detective"
I only ask one question, over and over: will anybody read this value again before it is overwritten? If yes, it needs somewhere to live.
:::

Liveness flows backwards, from uses towards definitions. For each block, let `use` be the variables read before any write inside the block, and `def` the variables written in it. Then:

:::math
\text{in}(B) = \text{use}(B) \cup (\text{out}(B) \setminus \text{def}(B)) \qquad \text{out}(B) = \bigcup_{S \in \text{succ}(B)} \text{in}(S)
:::

Loops make this circular: `out(B2)` depends on `in(B1)`, which depends on `in(B2)`. The fix is to start with empty sets and repeat until nothing changes. The sets only grow and are bounded by the number of variables, so it terminates. Visiting blocks in reverse order converges quickly.

:::matrix
| Block | use | def | in, pass 1 | in, pass 2 |
|---|---|---|---|---|
| B3 | sum, k, bias | r | sum, k, bias | same |
| B2 | i, k, sum | t, sum2, sum, i2, i | i, k, sum | n, i, sum, k, bias |
| B1 | i, n | c | n, i, sum, k, bias | same |
| B0 | none | n, i, sum, k, bias | none | same |
:::

:::callout danger "The loop trap"
Look at `n` in `B2`. The body never mentions it, and pass 1 misses it. It is live there anyway, because control goes back to the header which reads it. This is why you cannot compute liveness with one textual sweep, and why a bug here only shows up in loops.
:::

A third pass changes nothing. At the busiest point, just after `t = i * k`, six values are live: `n`, `i`, `sum`, `k`, `bias` and `t`. So six registers need no memory at all, and five force a decision.

:::now-chips
*6 values live at the peak
*6 registers: no memory needed
5 registers: something must give
:::

The allocator starts with an instruction set, a function type and an interpreter. The interpreter matters more than it looks. I run the program before allocation, with one slot per variable, and after allocation, with only `k` registers. If two values that were live together were given the same register, one overwrites the other and the results usually differ.

```rust filename="regalloc.rs"
use std::collections::BTreeSet;

type V = usize; // a virtual register, or a physical one after allocation
type Set = BTreeSet<V>;

#[derive(Clone, Copy)]
enum Op {
    Const(i64),
    Mov,
    Add,
    Mul,
    AddImm(i64),
    Less,
    Load(usize),  // from a spill slot
    Store(usize), // to a spill slot
}

#[derive(Clone)]
struct Inst { op: Op, dst: Option<V>, src: Vec<V> }

#[derive(Clone)]
enum Term { Jump(usize), Branch(V, usize, usize), Ret(V) }

#[derive(Clone)]
struct Block { insts: Vec<Inst>, term: Term, depth: u32 }

#[derive(Clone)]
struct Func { blocks: Vec<Block>, vregs: usize, slots: usize, temps: Set }

impl Term {
    fn successors(&self) -> Vec<usize> {
        match *self {
            Term::Jump(b) => vec![b],
            Term::Branch(_, yes, no) => vec![yes, no],
            Term::Ret(_) => vec![],
        }
    }
    fn uses(&self) -> Option<V> {
        match *self {
            Term::Jump(_) => None,
            Term::Branch(v, ..) | Term::Ret(v) => Some(v),
        }
    }
}

// ---------- interpreter: the referee ----------

/// Runs `f` with `regs` registers. Returns the result and the number of spill loads and stores.
fn run(f: &Func, regs: usize) -> (i64, u64) {
    let (mut r, mut mem, mut traffic) = (vec![0i64; regs], vec![0i64; f.slots], 0);
    let mut b = 0;
    loop {
        for i in &f.blocks[b].insts {
            let s = |n: usize| r[i.src[n]];
            let value = match i.op {
                Op::Const(c) => c,
                Op::Mov => s(0),
                Op::Add => s(0).wrapping_add(s(1)),
                Op::Mul => s(0).wrapping_mul(s(1)),
                Op::AddImm(c) => s(0).wrapping_add(c),
                Op::Less => (s(0) < s(1)) as i64,
                Op::Load(slot) => { traffic += 1; mem[slot] }
                Op::Store(slot) => { traffic += 1; mem[slot] = s(0); 0 }
            };
            if let Some(d) = i.dst { r[d] = value; }
        }
        match f.blocks[b].term {
            Term::Jump(next) => b = next,
            Term::Branch(c, yes, no) => b = if r[c] != 0 { yes } else { no },
            Term::Ret(v) => return (r[v], traffic),
        }
    }
}
```

```rust filename="regalloc.rs"
// ---------- liveness and interference ----------

/// For every block, the values live on exit from it.
fn live_out(f: &Func) -> Vec<Set> {
    let n = f.blocks.len();
    let (mut live_in, mut out) = (vec![Set::new(); n], vec![Set::new(); n]);
    let mut changed = true;
    while changed {
        changed = false;
        for b in (0..n).rev() {
            let block = &f.blocks[b];
            for s in block.term.successors() {
                out[b].extend(live_in[s].iter().copied());
            }
            let mut live = out[b].clone();
            live.extend(block.term.uses());
            for i in block.insts.iter().rev() {
                if let Some(d) = i.dst { live.remove(&d); }
                live.extend(i.src.iter().copied());
            }
            if live != live_in[b] {
                live_in[b] = live;
                changed = true;
            }
        }
    }
    out
}
```

## Interference: turning liveness into a graph

Build a graph with one node per variable and an edge between two variables that cannot share a register. The rule is applied at each definition: the thing being defined conflicts with everything live just after that instruction.

There is one exception. After `d = mov s`, both hold the same value, so sharing a register is harmless even if `s` stays live. We therefore do not add an edge between the two ends of a move at that move. If `d` or `s` is redefined later while the other is still live, that later definition adds the edge.

Walk `B2` backwards, starting from its live-out set `{n, i, sum, k, bias}`. Step through it: the highlighted edges are the ones each instruction adds.

:::diagram-sequence
:::step "Start at the bottom of B2 with its live-out set: n, i, sum, k and bias. No edges have been added yet."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Interference walk, step 1">
<defs><marker id="ra-w0" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="18" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">B2, walked upwards</text>
<rect x="14" y="30" width="200" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="26" y="47" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">t = i * k</text>
<rect x="14" y="62" width="200" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="26" y="79" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">sum2 = sum + t</text>
<rect x="14" y="94" width="200" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="26" y="111" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">sum = sum2</text>
<rect x="14" y="126" width="200" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="26" y="143" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">i2 = i + 1</text>
<rect x="14" y="158" width="200" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="26" y="175" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">i = i2</text>
<path d="M234 182 L234 36" fill="none" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#ra-w0)"/>
<circle cx="450" cy="40" r="19" fill="var(--bg)"/>
<circle cx="450" cy="40" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="450" y="44" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">n</text>
<circle cx="521" cy="91" r="19" fill="var(--bg)"/>
<circle cx="521" cy="91" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="521" y="95" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">i</text>
<circle cx="494" cy="174" r="19" fill="var(--bg)"/>
<circle cx="494" cy="174" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="494" y="178" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">sum</text>
<circle cx="406" cy="174" r="19" fill="var(--bg)"/>
<circle cx="406" cy="174" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="406" y="178" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">bias</text>
<circle cx="379" cy="91" r="19" fill="var(--bg)"/>
<circle cx="379" cy="91" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="379" y="95" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">k</text>
<rect x="14" y="224" width="612" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="242" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">live out of B2: { n, i, sum, k, bias }</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 444" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Interference walk, step 1">
<defs><marker id="ra-w0" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="23.7" y="22.7" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">B2, walked upwards</text>
<rect x="14" y="34" width="322" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="33.3" y="51.7" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">t = i * k</text>
<rect x="14" y="66" width="322" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="33.3" y="83.7" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">sum2 = sum + t</text>
<rect x="14" y="98" width="322" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="33.3" y="115.7" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">sum = sum2</text>
<rect x="14" y="130" width="322" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="33.3" y="147.7" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">i2 = i + 1</text>
<rect x="14" y="162" width="322" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="33.3" y="179.7" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">i = i2</text>
<path d="M352 182 L352 36" fill="none" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#ra-w0)" />
<circle cx="186" cy="216" r="19" fill="var(--bg)" />
<circle cx="186" cy="216" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="186" y="220.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">n</text>
<circle cx="257" cy="267" r="19" fill="var(--bg)" />
<circle cx="257" cy="267" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="257" y="271.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">i</text>
<circle cx="230" cy="350" r="19" fill="var(--bg)" />
<circle cx="230" cy="350" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="230" y="354.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">sum</text>
<circle cx="142" cy="350" r="19" fill="var(--bg)" />
<circle cx="142" cy="350" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="142" y="354.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">bias</text>
<circle cx="115" cy="267" r="19" fill="var(--bg)" />
<circle cx="115" cy="267" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="115" y="271.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">k</text>
<rect x="8" y="404" width="356" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="423.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">live out of B2: { n, i, sum, k, bias }</text>
</svg>
:::
:::step "i = i2 defines i, so i conflicts with everything live after it: n, sum, k, bias. It is a move, so there is no edge to i2."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Interference walk, step 2">
<defs><marker id="ra-w1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="18" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">B2, walked upwards</text>
<rect x="14" y="30" width="200" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="26" y="47" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">t = i * k</text>
<rect x="14" y="62" width="200" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="26" y="79" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">sum2 = sum + t</text>
<rect x="14" y="94" width="200" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="26" y="111" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">sum = sum2</text>
<rect x="14" y="126" width="200" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="26" y="143" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">i2 = i + 1</text>
<rect x="14" y="158" width="200" height="26" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="26" y="175" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">i = i2</text>
<path d="M234 182 L234 36" fill="none" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#ra-w1)"/>
<path d="M521 91 L450 40" fill="none" stroke="var(--acc)" stroke-width="2.4"/>
<path d="M521 91 L494 174" fill="none" stroke="var(--acc)" stroke-width="2.4"/>
<path d="M521 91 L379 91" fill="none" stroke="var(--acc)" stroke-width="2.4"/>
<path d="M521 91 L406 174" fill="none" stroke="var(--acc)" stroke-width="2.4"/>
<circle cx="450" cy="40" r="19" fill="var(--bg)"/>
<circle cx="450" cy="40" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="450" y="44" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">n</text>
<circle cx="521" cy="91" r="19" fill="var(--bg)"/>
<circle cx="521" cy="91" r="19" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4"/>
<text x="521" y="95" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11.5" font-weight="600">i</text>
<circle cx="494" cy="174" r="19" fill="var(--bg)"/>
<circle cx="494" cy="174" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="494" y="178" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">sum</text>
<circle cx="406" cy="174" r="19" fill="var(--bg)"/>
<circle cx="406" cy="174" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="406" y="178" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">bias</text>
<circle cx="379" cy="91" r="19" fill="var(--bg)"/>
<circle cx="379" cy="91" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="379" y="95" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">k</text>
<rect x="14" y="224" width="612" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="242" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">live above this line: { n, sum, k, bias, i2 }</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 444" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Interference walk, step 2">
<defs><marker id="ra-w1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="23.7" y="22.7" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">B2, walked upwards</text>
<rect x="14" y="34" width="322" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="33.3" y="51.7" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">t = i * k</text>
<rect x="14" y="66" width="322" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="33.3" y="83.7" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">sum2 = sum + t</text>
<rect x="14" y="98" width="322" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="33.3" y="115.7" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">sum = sum2</text>
<rect x="14" y="130" width="322" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="33.3" y="147.7" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">i2 = i + 1</text>
<rect x="14" y="162" width="322" height="26" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="33.3" y="179.7" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">i = i2</text>
<path d="M352 182 L352 36" fill="none" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#ra-w1)" />
<path d="M257 267 L186 216" fill="none" stroke="var(--acc)" stroke-width="2.4" />
<path d="M257 267 L230 350" fill="none" stroke="var(--acc)" stroke-width="2.4" />
<path d="M257 267 L115 267" fill="none" stroke="var(--acc)" stroke-width="2.4" />
<path d="M257 267 L142 350" fill="none" stroke="var(--acc)" stroke-width="2.4" />
<circle cx="186" cy="216" r="19" fill="var(--bg)" />
<circle cx="186" cy="216" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="186" y="220.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">n</text>
<circle cx="257" cy="267" r="19" fill="var(--bg)" />
<circle cx="257" cy="267" r="19" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4" />
<text x="257" y="271.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">i</text>
<circle cx="230" cy="350" r="19" fill="var(--bg)" />
<circle cx="230" cy="350" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="230" y="354.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">sum</text>
<circle cx="142" cy="350" r="19" fill="var(--bg)" />
<circle cx="142" cy="350" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="142" y="354.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">bias</text>
<circle cx="115" cy="267" r="19" fill="var(--bg)" />
<circle cx="115" cy="267" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="115" y="271.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">k</text>
<rect x="8" y="404" width="356" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="423.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">live above: { n, sum, k, bias, i2 }</text>
</svg>
:::
:::step "i2 = i + 1 defines i2. It conflicts with n, sum, k and bias. i2 leaves the live set and i comes back."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Interference walk, step 3">
<defs><marker id="ra-w2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="18" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">B2, walked upwards</text>
<rect x="14" y="30" width="200" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="26" y="47" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">t = i * k</text>
<rect x="14" y="62" width="200" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="26" y="79" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">sum2 = sum + t</text>
<rect x="14" y="94" width="200" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="26" y="111" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">sum = sum2</text>
<rect x="14" y="126" width="200" height="26" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="26" y="143" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">i2 = i + 1</text>
<rect x="14" y="158" width="200" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="26" y="175" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">i = i2</text>
<path d="M234 182 L234 36" fill="none" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#ra-w2)"/>
<path d="M521 91 L450 40" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M521 91 L494 174" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M521 91 L379 91" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M521 91 L406 174" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M600 196 L450 40" fill="none" stroke="var(--acc)" stroke-width="2.4"/>
<path d="M600 196 L494 174" fill="none" stroke="var(--acc)" stroke-width="2.4"/>
<path d="M600 196 L379 91" fill="none" stroke="var(--acc)" stroke-width="2.4"/>
<path d="M600 196 L406 174" fill="none" stroke="var(--acc)" stroke-width="2.4"/>
<circle cx="450" cy="40" r="19" fill="var(--bg)"/>
<circle cx="450" cy="40" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="450" y="44" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">n</text>
<circle cx="521" cy="91" r="19" fill="var(--bg)"/>
<circle cx="521" cy="91" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="521" y="95" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">i</text>
<circle cx="494" cy="174" r="19" fill="var(--bg)"/>
<circle cx="494" cy="174" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="494" y="178" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">sum</text>
<circle cx="406" cy="174" r="19" fill="var(--bg)"/>
<circle cx="406" cy="174" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="406" y="178" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">bias</text>
<circle cx="379" cy="91" r="19" fill="var(--bg)"/>
<circle cx="379" cy="91" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="379" y="95" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">k</text>
<circle cx="600" cy="196" r="19" fill="var(--bg)"/>
<circle cx="600" cy="196" r="19" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4"/>
<text x="600" y="200" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11.5" font-weight="600">i2</text>
<rect x="14" y="224" width="612" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="242" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">live above this line: { n, sum, k, bias, i }</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 444" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Interference walk, step 3">
<defs><marker id="ra-w2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="23.7" y="22.7" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">B2, walked upwards</text>
<rect x="14" y="34" width="322" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="33.3" y="51.7" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">t = i * k</text>
<rect x="14" y="66" width="322" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="33.3" y="83.7" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">sum2 = sum + t</text>
<rect x="14" y="98" width="322" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="33.3" y="115.7" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">sum = sum2</text>
<rect x="14" y="130" width="322" height="26" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="33.3" y="147.7" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">i2 = i + 1</text>
<rect x="14" y="162" width="322" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="33.3" y="179.7" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">i = i2</text>
<path d="M352 182 L352 36" fill="none" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#ra-w2)" />
<path d="M257 267 L186 216" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M257 267 L230 350" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M257 267 L115 267" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M257 267 L142 350" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M336 372 L186 216" fill="none" stroke="var(--acc)" stroke-width="2.4" />
<path d="M336 372 L230 350" fill="none" stroke="var(--acc)" stroke-width="2.4" />
<path d="M336 372 L115 267" fill="none" stroke="var(--acc)" stroke-width="2.4" />
<path d="M336 372 L142 350" fill="none" stroke="var(--acc)" stroke-width="2.4" />
<circle cx="186" cy="216" r="19" fill="var(--bg)" />
<circle cx="186" cy="216" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="186" y="220.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">n</text>
<circle cx="257" cy="267" r="19" fill="var(--bg)" />
<circle cx="257" cy="267" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="257" y="271.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">i</text>
<circle cx="230" cy="350" r="19" fill="var(--bg)" />
<circle cx="230" cy="350" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="230" y="354.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">sum</text>
<circle cx="142" cy="350" r="19" fill="var(--bg)" />
<circle cx="142" cy="350" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="142" y="354.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">bias</text>
<circle cx="115" cy="267" r="19" fill="var(--bg)" />
<circle cx="115" cy="267" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="115" y="271.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">k</text>
<circle cx="336" cy="372" r="19" fill="var(--bg)" />
<circle cx="336" cy="372" r="19" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4" />
<text x="336" y="376.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">i2</text>
<rect x="8" y="404" width="356" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="423.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">live above: { n, sum, k, bias, i }</text>
</svg>
:::
:::step "sum = sum2 is the other move. sum conflicts with n, i, k and bias, and not with sum2."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Interference walk, step 4">
<defs><marker id="ra-w3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="18" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">B2, walked upwards</text>
<rect x="14" y="30" width="200" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="26" y="47" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">t = i * k</text>
<rect x="14" y="62" width="200" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="26" y="79" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">sum2 = sum + t</text>
<rect x="14" y="94" width="200" height="26" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="26" y="111" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">sum = sum2</text>
<rect x="14" y="126" width="200" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="26" y="143" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">i2 = i + 1</text>
<rect x="14" y="158" width="200" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="26" y="175" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">i = i2</text>
<path d="M234 182 L234 36" fill="none" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#ra-w3)"/>
<path d="M521 91 L450 40" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M521 91 L494 174" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M521 91 L379 91" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M521 91 L406 174" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M600 196 L450 40" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M600 196 L494 174" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M600 196 L379 91" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M600 196 L406 174" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M494 174 L450 40" fill="none" stroke="var(--acc)" stroke-width="2.4"/>
<path d="M494 174 L521 91" fill="none" stroke="var(--acc)" stroke-width="2.4"/>
<path d="M494 174 L379 91" fill="none" stroke="var(--acc)" stroke-width="2.4"/>
<path d="M494 174 L406 174" fill="none" stroke="var(--acc)" stroke-width="2.4"/>
<circle cx="450" cy="40" r="19" fill="var(--bg)"/>
<circle cx="450" cy="40" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="450" y="44" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">n</text>
<circle cx="521" cy="91" r="19" fill="var(--bg)"/>
<circle cx="521" cy="91" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="521" y="95" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">i</text>
<circle cx="494" cy="174" r="19" fill="var(--bg)"/>
<circle cx="494" cy="174" r="19" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4"/>
<text x="494" y="178" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11.5" font-weight="600">sum</text>
<circle cx="406" cy="174" r="19" fill="var(--bg)"/>
<circle cx="406" cy="174" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="406" y="178" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">bias</text>
<circle cx="379" cy="91" r="19" fill="var(--bg)"/>
<circle cx="379" cy="91" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="379" y="95" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">k</text>
<circle cx="600" cy="196" r="19" fill="var(--bg)"/>
<circle cx="600" cy="196" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="600" y="200" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">i2</text>
<rect x="14" y="224" width="612" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="242" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">live above this line: { n, i, k, bias, sum2 }</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 444" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Interference walk, step 4">
<defs><marker id="ra-w3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="23.7" y="22.7" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">B2, walked upwards</text>
<rect x="14" y="34" width="322" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="33.3" y="51.7" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">t = i * k</text>
<rect x="14" y="66" width="322" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="33.3" y="83.7" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">sum2 = sum + t</text>
<rect x="14" y="98" width="322" height="26" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="33.3" y="115.7" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">sum = sum2</text>
<rect x="14" y="130" width="322" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="33.3" y="147.7" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">i2 = i + 1</text>
<rect x="14" y="162" width="322" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="33.3" y="179.7" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">i = i2</text>
<path d="M352 182 L352 36" fill="none" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#ra-w3)" />
<path d="M257 267 L186 216" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M257 267 L230 350" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M257 267 L115 267" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M257 267 L142 350" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M336 372 L186 216" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M336 372 L230 350" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M336 372 L115 267" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M336 372 L142 350" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M230 350 L186 216" fill="none" stroke="var(--acc)" stroke-width="2.4" />
<path d="M230 350 L257 267" fill="none" stroke="var(--acc)" stroke-width="2.4" />
<path d="M230 350 L115 267" fill="none" stroke="var(--acc)" stroke-width="2.4" />
<path d="M230 350 L142 350" fill="none" stroke="var(--acc)" stroke-width="2.4" />
<circle cx="186" cy="216" r="19" fill="var(--bg)" />
<circle cx="186" cy="216" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="186" y="220.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">n</text>
<circle cx="257" cy="267" r="19" fill="var(--bg)" />
<circle cx="257" cy="267" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="257" y="271.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">i</text>
<circle cx="230" cy="350" r="19" fill="var(--bg)" />
<circle cx="230" cy="350" r="19" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4" />
<text x="230" y="354.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">sum</text>
<circle cx="142" cy="350" r="19" fill="var(--bg)" />
<circle cx="142" cy="350" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="142" y="354.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">bias</text>
<circle cx="115" cy="267" r="19" fill="var(--bg)" />
<circle cx="115" cy="267" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="115" y="271.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">k</text>
<circle cx="336" cy="372" r="19" fill="var(--bg)" />
<circle cx="336" cy="372" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="336" y="376.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">i2</text>
<rect x="8" y="404" width="356" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="423.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">live above: { n, i, k, bias, sum2 }</text>
</svg>
:::
:::step "sum2 = sum + t: sum2 conflicts with n, i, k and bias. Its two operands, sum and t, become live."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Interference walk, step 5">
<defs><marker id="ra-w4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="18" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">B2, walked upwards</text>
<rect x="14" y="30" width="200" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="26" y="47" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">t = i * k</text>
<rect x="14" y="62" width="200" height="26" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="26" y="79" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">sum2 = sum + t</text>
<rect x="14" y="94" width="200" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="26" y="111" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">sum = sum2</text>
<rect x="14" y="126" width="200" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="26" y="143" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">i2 = i + 1</text>
<rect x="14" y="158" width="200" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="26" y="175" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">i = i2</text>
<path d="M234 182 L234 36" fill="none" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#ra-w4)"/>
<path d="M521 91 L450 40" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M521 91 L494 174" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M521 91 L379 91" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M521 91 L406 174" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M600 196 L450 40" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M600 196 L494 174" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M600 196 L379 91" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M600 196 L406 174" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M494 174 L450 40" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M494 174 L521 91" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M494 174 L379 91" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M494 174 L406 174" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M306 196 L450 40" fill="none" stroke="var(--acc)" stroke-width="2.4"/>
<path d="M306 196 L521 91" fill="none" stroke="var(--acc)" stroke-width="2.4"/>
<path d="M306 196 L379 91" fill="none" stroke="var(--acc)" stroke-width="2.4"/>
<path d="M306 196 L406 174" fill="none" stroke="var(--acc)" stroke-width="2.4"/>
<circle cx="450" cy="40" r="19" fill="var(--bg)"/>
<circle cx="450" cy="40" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="450" y="44" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">n</text>
<circle cx="521" cy="91" r="19" fill="var(--bg)"/>
<circle cx="521" cy="91" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="521" y="95" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">i</text>
<circle cx="494" cy="174" r="19" fill="var(--bg)"/>
<circle cx="494" cy="174" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="494" y="178" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">sum</text>
<circle cx="406" cy="174" r="19" fill="var(--bg)"/>
<circle cx="406" cy="174" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="406" y="178" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">bias</text>
<circle cx="379" cy="91" r="19" fill="var(--bg)"/>
<circle cx="379" cy="91" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="379" y="95" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">k</text>
<circle cx="306" cy="196" r="19" fill="var(--bg)"/>
<circle cx="306" cy="196" r="19" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4"/>
<text x="306" y="200" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11.5" font-weight="600">sum2</text>
<circle cx="600" cy="196" r="19" fill="var(--bg)"/>
<circle cx="600" cy="196" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="600" y="200" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">i2</text>
<rect x="14" y="224" width="612" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="242" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">live above this line: { n, i, k, bias, sum, t }</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 444" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Interference walk, step 5">
<defs><marker id="ra-w4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="23.7" y="22.7" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">B2, walked upwards</text>
<rect x="14" y="34" width="322" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="33.3" y="51.7" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">t = i * k</text>
<rect x="14" y="66" width="322" height="26" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="33.3" y="83.7" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">sum2 = sum + t</text>
<rect x="14" y="98" width="322" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="33.3" y="115.7" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">sum = sum2</text>
<rect x="14" y="130" width="322" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="33.3" y="147.7" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">i2 = i + 1</text>
<rect x="14" y="162" width="322" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="33.3" y="179.7" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">i = i2</text>
<path d="M352 182 L352 36" fill="none" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#ra-w4)" />
<path d="M257 267 L186 216" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M257 267 L230 350" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M257 267 L115 267" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M257 267 L142 350" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M336 372 L186 216" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M336 372 L230 350" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M336 372 L115 267" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M336 372 L142 350" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M230 350 L186 216" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M230 350 L257 267" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M230 350 L115 267" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M230 350 L142 350" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M42 372 L186 216" fill="none" stroke="var(--acc)" stroke-width="2.4" />
<path d="M42 372 L257 267" fill="none" stroke="var(--acc)" stroke-width="2.4" />
<path d="M42 372 L115 267" fill="none" stroke="var(--acc)" stroke-width="2.4" />
<path d="M42 372 L142 350" fill="none" stroke="var(--acc)" stroke-width="2.4" />
<circle cx="186" cy="216" r="19" fill="var(--bg)" />
<circle cx="186" cy="216" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="186" y="220.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">n</text>
<circle cx="257" cy="267" r="19" fill="var(--bg)" />
<circle cx="257" cy="267" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="257" y="271.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">i</text>
<circle cx="230" cy="350" r="19" fill="var(--bg)" />
<circle cx="230" cy="350" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="230" y="354.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">sum</text>
<circle cx="142" cy="350" r="19" fill="var(--bg)" />
<circle cx="142" cy="350" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="142" y="354.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">bias</text>
<circle cx="115" cy="267" r="19" fill="var(--bg)" />
<circle cx="115" cy="267" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="115" y="271.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">k</text>
<circle cx="42" cy="372" r="19" fill="var(--bg)" />
<circle cx="42" cy="372" r="19" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4" />
<text x="42" y="376.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">sum2</text>
<circle cx="336" cy="372" r="19" fill="var(--bg)" />
<circle cx="336" cy="372" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="336" y="376.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">i2</text>
<rect x="8" y="404" width="356" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="423.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">live above: { n, i, k, bias, sum, t }</text>
</svg>
:::
:::step "t = i * k: t conflicts with all five long-lived values. Six values are live here, the busiest point of the program."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Interference walk, step 6">
<defs><marker id="ra-w5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="18" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">B2, walked upwards</text>
<rect x="14" y="30" width="200" height="26" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="26" y="47" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">t = i * k</text>
<rect x="14" y="62" width="200" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="26" y="79" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">sum2 = sum + t</text>
<rect x="14" y="94" width="200" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="26" y="111" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">sum = sum2</text>
<rect x="14" y="126" width="200" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="26" y="143" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">i2 = i + 1</text>
<rect x="14" y="158" width="200" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="26" y="175" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">i = i2</text>
<path d="M234 182 L234 36" fill="none" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#ra-w5)"/>
<path d="M521 91 L450 40" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M521 91 L494 174" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M521 91 L379 91" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M521 91 L406 174" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M600 196 L450 40" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M600 196 L494 174" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M600 196 L379 91" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M600 196 L406 174" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M494 174 L450 40" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M494 174 L521 91" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M494 174 L379 91" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M494 174 L406 174" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M306 196 L450 40" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M306 196 L521 91" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M306 196 L379 91" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M306 196 L406 174" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M600 40 L450 40" fill="none" stroke="var(--acc)" stroke-width="2.4"/>
<path d="M600 40 L521 91" fill="none" stroke="var(--acc)" stroke-width="2.4"/>
<path d="M600 40 L494 174" fill="none" stroke="var(--acc)" stroke-width="2.4"/>
<path d="M600 40 L379 91" fill="none" stroke="var(--acc)" stroke-width="2.4"/>
<path d="M600 40 L406 174" fill="none" stroke="var(--acc)" stroke-width="2.4"/>
<circle cx="450" cy="40" r="19" fill="var(--bg)"/>
<circle cx="450" cy="40" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="450" y="44" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">n</text>
<circle cx="521" cy="91" r="19" fill="var(--bg)"/>
<circle cx="521" cy="91" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="521" y="95" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">i</text>
<circle cx="494" cy="174" r="19" fill="var(--bg)"/>
<circle cx="494" cy="174" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="494" y="178" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">sum</text>
<circle cx="406" cy="174" r="19" fill="var(--bg)"/>
<circle cx="406" cy="174" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="406" y="178" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">bias</text>
<circle cx="379" cy="91" r="19" fill="var(--bg)"/>
<circle cx="379" cy="91" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="379" y="95" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">k</text>
<circle cx="600" cy="40" r="19" fill="var(--bg)"/>
<circle cx="600" cy="40" r="19" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4"/>
<text x="600" y="44" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11.5" font-weight="600">t</text>
<circle cx="306" cy="196" r="19" fill="var(--bg)"/>
<circle cx="306" cy="196" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="306" y="200" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">sum2</text>
<circle cx="600" cy="196" r="19" fill="var(--bg)"/>
<circle cx="600" cy="196" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="600" y="200" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">i2</text>
<rect x="14" y="224" width="612" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="242" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">live above this line: { n, i, sum, k, bias }</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 444" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Interference walk, step 6">
<defs><marker id="ra-w5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="23.7" y="22.7" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">B2, walked upwards</text>
<rect x="14" y="34" width="322" height="26" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="33.3" y="51.7" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">t = i * k</text>
<rect x="14" y="66" width="322" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="33.3" y="83.7" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">sum2 = sum + t</text>
<rect x="14" y="98" width="322" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="33.3" y="115.7" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">sum = sum2</text>
<rect x="14" y="130" width="322" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="33.3" y="147.7" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">i2 = i + 1</text>
<rect x="14" y="162" width="322" height="26" rx="6" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="33.3" y="179.7" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">i = i2</text>
<path d="M352 182 L352 36" fill="none" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#ra-w5)" />
<path d="M257 267 L186 216" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M257 267 L230 350" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M257 267 L115 267" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M257 267 L142 350" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M336 372 L186 216" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M336 372 L230 350" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M336 372 L115 267" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M336 372 L142 350" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M230 350 L186 216" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M230 350 L257 267" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M230 350 L115 267" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M230 350 L142 350" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M42 372 L186 216" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M42 372 L257 267" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M42 372 L115 267" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M42 372 L142 350" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M336 216 L186 216" fill="none" stroke="var(--acc)" stroke-width="2.4" />
<path d="M336 216 L257 267" fill="none" stroke="var(--acc)" stroke-width="2.4" />
<path d="M336 216 L230 350" fill="none" stroke="var(--acc)" stroke-width="2.4" />
<path d="M336 216 L115 267" fill="none" stroke="var(--acc)" stroke-width="2.4" />
<path d="M336 216 L142 350" fill="none" stroke="var(--acc)" stroke-width="2.4" />
<circle cx="186" cy="216" r="19" fill="var(--bg)" />
<circle cx="186" cy="216" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="186" y="220.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">n</text>
<circle cx="257" cy="267" r="19" fill="var(--bg)" />
<circle cx="257" cy="267" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="257" y="271.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">i</text>
<circle cx="230" cy="350" r="19" fill="var(--bg)" />
<circle cx="230" cy="350" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="230" y="354.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">sum</text>
<circle cx="142" cy="350" r="19" fill="var(--bg)" />
<circle cx="142" cy="350" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="142" y="354.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">bias</text>
<circle cx="115" cy="267" r="19" fill="var(--bg)" />
<circle cx="115" cy="267" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="115" y="271.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">k</text>
<circle cx="336" cy="216" r="19" fill="var(--bg)" />
<circle cx="336" cy="216" r="19" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4" />
<text x="336" y="220.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">t</text>
<circle cx="42" cy="372" r="19" fill="var(--bg)" />
<circle cx="42" cy="372" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="42" y="376.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">sum2</text>
<circle cx="336" cy="372" r="19" fill="var(--bg)" />
<circle cx="336" cy="372" r="19" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="336" y="376.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">i2</text>
<rect x="8" y="404" width="356" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="423.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">live above: { n, i, sum, k, bias }</text>
</svg>
:::
:::

The edges among `n`, `k` and `bias` do not show up in this walk. They come from the definitions in `B0`.

Doing the same for every block gives this graph.

:::matrix
| Node | Neighbours | Degree |
|---|---|---|
| n | i, sum, k, bias, c, t, sum2, i2 | 8 |
| i | n, sum, k, bias, c, t, sum2 | 7 |
| sum | n, i, k, bias, c, t, i2 | 7 |
| k | n, i, sum, bias, c, t, sum2, i2, r | 9 |
| bias | n, i, sum, k, c, t, sum2, i2 | 8 |
| c | n, i, sum, k, bias | 5 |
| t | n, i, sum, k, bias | 5 |
| sum2 | n, i, k, bias | 4 |
| i2 | n, sum, k, bias | 4 |
| r | k | 1 |

:::

```rust filename="regalloc.rs"
fn interference(f: &Func) -> Vec<Set> {
    let mut g = vec![Set::new(); f.vregs];
    for (block, out) in f.blocks.iter().zip(live_out(f)) {
        let mut live = out;
        live.extend(block.term.uses());
        for i in block.insts.iter().rev() {
            if let Some(d) = i.dst {
                // After `d = mov s` both hold the same value, so this is not a conflict.
                if matches!(i.op, Op::Mov) { live.remove(&i.src[0]); }
                for &l in live.iter().filter(|&&l| l != d) {
                    g[d].insert(l);
                    g[l].insert(d);
                }
                live.remove(&d);
            }
            live.extend(i.src.iter().copied());
        }
    }
    g
}
```

:::eyebrow part two · graph colouring
:::

Assigning registers is now graph colouring: give each node one of `k` colours so that no edge joins two nodes of the same colour. Deciding whether that is possible is NP-complete for three or more colours, and Chaitin's group showed that any graph can arise from some program. So we need a heuristic.

## Colouring: Chaitin, then Briggs

:::callout note "The rule that makes it work"
A node with fewer than k neighbours can never get stuck. Take it out, solve the smaller problem, put it back.
:::

The observation behind the heuristic is small and lovely. If a node has fewer than `k` neighbours, it can always be coloured: whatever colours the neighbours take, at least one is left over. So remove that node, colour the rest, and put it back at the end.

Removing a node lowers its neighbours' degrees, which often makes more nodes removable. This is **simplify**: push easy nodes on a stack until the graph is empty. **Select** then pops them and gives each the first colour its neighbours are not using.

The interesting case is when every remaining node has `k` or more neighbours. Chaitin, working on an experimental IBM compiler, picked one to spill on the spot, choosing the smallest cost divided by current degree. Cost estimates how much slower the program gets; degree estimates how much pressure removing it relieves. My cost is the usual crude one: every read or write counts 1, multiplied by 10 for each level of loop nesting.

Briggs, Cooper and Torczon changed one thing. Do not spill yet. Push the candidate on the stack like any other node and see what happens in select. Its neighbours may not all get different colours.

:::tabs
:::tab "Chaitin"
:::concept rust "Spill at once"
When every node has k or more neighbours, pick the one with the smallest cost divided by degree and spill it on the spot.
:::
:::
:::tab "Briggs"
:::concept perf "Spill later, maybe never"
Push the same candidate on the stack and wait. If its neighbours end up sharing colours, one is left over and nothing is spilled.
:::
:::
:::

The smallest example is a four-cycle with two colours, drawn here as `a - b - c - d - a`.

:::mermaid
graph LR
  A((a)) --- B((b))
  B --- C((c))
  C --- D((d))
  D --- A
:::

Every node has degree 2, so with `k = 2` nothing is easy and Chaitin spills. But colour `a` and `c` red and `b` and `d` blue and it is fine. Briggs' optimistic version finds that colouring. It can never spill more than Chaitin's on the same graph, because the only nodes it spills are ones Chaitin would also have had to give up on.

On our program with `k = 5`, after the moves have been merged (next section), the degrees are: `n`, `i`, `sum`, `bias` 6, `k` 7, `c` and `t` 5, `r` 1.

:::diagram-sequence
:::step "The merged graph with k = 5. The number beside each node is its degree. Only r has fewer than 5 neighbours."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Colouring, step 1">
<path d="M190 40 L266 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M190 40 L237 186" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M190 40 L114 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M190 40 L143 186" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M266 96 L237 186" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M266 96 L114 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M266 96 L143 186" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M237 186 L114 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M237 186 L143 186" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M114 96 L143 186" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 48 L190 40" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 48 L266 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 48 L237 186" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 48 L114 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 48 L143 186" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 210 L190 40" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 210 L266 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 210 L237 186" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 210 L114 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 210 L143 186" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M36 48 L114 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<circle cx="190" cy="40" r="20" fill="var(--bg)"/>
<circle cx="190" cy="40" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="190" y="44" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">n</text>
<text x="216" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">6</text>
<circle cx="266" cy="96" r="20" fill="var(--bg)"/>
<circle cx="266" cy="96" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="266" y="100" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">i</text>
<text x="292" y="84" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">6</text>
<circle cx="237" cy="186" r="20" fill="var(--bg)"/>
<circle cx="237" cy="186" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="237" y="190" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">sum</text>
<text x="263" y="174" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">6</text>
<circle cx="143" cy="186" r="20" fill="var(--bg)"/>
<circle cx="143" cy="186" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="143" y="190" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">bias</text>
<text x="169" y="174" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">6</text>
<circle cx="114" cy="96" r="20" fill="var(--bg)"/>
<circle cx="114" cy="96" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="114" y="100" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">k</text>
<text x="140" y="84" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">7</text>
<circle cx="360" cy="48" r="20" fill="var(--bg)"/>
<circle cx="360" cy="48" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="360" y="52" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">c</text>
<text x="386" y="36" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">5</text>
<circle cx="360" cy="210" r="20" fill="var(--bg)"/>
<circle cx="360" cy="210" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="360" y="214" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">t</text>
<text x="386" y="198" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">5</text>
<circle cx="36" cy="48" r="20" fill="var(--bg)"/>
<circle cx="36" cy="48" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="36" y="52" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">r</text>
<text x="62" y="36" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">1</text>
<text x="540" y="18" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">stack (top first)</text>
<rect x="478" y="26" width="124" height="212" rx="8" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="20" y="250" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="700">simplify</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 326" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Colouring, step 1">
<path d="M168.8 42.1 L240.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M168.8 42.1 L213.4 203.2" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M168.8 42.1 L96.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M168.8 42.1 L124.3 203.2" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M240.8 103.9 L213.4 203.2" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M240.8 103.9 L96.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M240.8 103.9 L124.3 203.2" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M213.4 203.2 L96.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M213.4 203.2 L124.3 203.2" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M96.8 103.9 L124.3 203.2" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 50.9 L168.8 42.1" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 50.9 L240.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 50.9 L213.4 203.2" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 50.9 L96.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 50.9 L124.3 203.2" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 229.7 L168.8 42.1" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 229.7 L240.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 229.7 L213.4 203.2" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 229.7 L96.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 229.7 L124.3 203.2" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M22.9 50.9 L96.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<circle cx="168.8" cy="42.1" r="20" fill="var(--bg)" />
<circle cx="168.8" cy="42.1" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="168.8" y="46.4" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">n</text>
<text x="193.5" y="28.7" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700" stroke="var(--bg)" stroke-width="5" stroke-linejoin="round" paint-order="stroke">6</text>
<circle cx="240.8" cy="103.9" r="20" fill="var(--bg)" />
<circle cx="240.8" cy="103.9" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="240.8" y="108.2" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">i</text>
<text x="265.5" y="90.6" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700" stroke="var(--bg)" stroke-width="5" stroke-linejoin="round" paint-order="stroke">6</text>
<circle cx="213.4" cy="203.2" r="20" fill="var(--bg)" />
<circle cx="213.4" cy="203.2" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="213.4" y="207.6" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">sum</text>
<text x="238" y="189.9" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700" stroke="var(--bg)" stroke-width="5" stroke-linejoin="round" paint-order="stroke">6</text>
<circle cx="124.3" cy="203.2" r="20" fill="var(--bg)" />
<circle cx="124.3" cy="203.2" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="124.3" y="207.6" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">bias</text>
<text x="148.9" y="189.9" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700" stroke="var(--bg)" stroke-width="5" stroke-linejoin="round" paint-order="stroke">6</text>
<circle cx="96.8" cy="103.9" r="20" fill="var(--bg)" />
<circle cx="96.8" cy="103.9" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="96.8" y="108.2" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">k</text>
<text x="121.5" y="90.6" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700" stroke="var(--bg)" stroke-width="5" stroke-linejoin="round" paint-order="stroke">7</text>
<circle cx="329.9" cy="50.9" r="20" fill="var(--bg)" />
<circle cx="329.9" cy="50.9" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="329.9" y="55.2" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">c</text>
<text x="354.5" y="37.6" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700" stroke="var(--bg)" stroke-width="5" stroke-linejoin="round" paint-order="stroke">5</text>
<circle cx="329.9" cy="229.7" r="20" fill="var(--bg)" />
<circle cx="329.9" cy="229.7" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="329.9" y="234" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">t</text>
<text x="354.5" y="216.4" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700" stroke="var(--bg)" stroke-width="5" stroke-linejoin="round" paint-order="stroke">5</text>
<circle cx="22.9" cy="50.9" r="20" fill="var(--bg)" />
<circle cx="22.9" cy="50.9" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="22.9" y="55.2" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">r</text>
<text x="47.6" y="37.6" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700" stroke="var(--bg)" stroke-width="5" stroke-linejoin="round" paint-order="stroke">1</text>
<text x="8" y="270" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">stack (top at the right)</text>
<rect x="4" y="280" width="364" height="36" rx="8" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="364" y="270" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="700">simplify</text>
</svg>
:::
:::step "Simplify: r is easy (degree 1). Push it and remove it. k drops from 7 to 6."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Colouring, step 2">
<path d="M190 40 L266 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M190 40 L237 186" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M190 40 L114 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M190 40 L143 186" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M266 96 L237 186" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M266 96 L114 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M266 96 L143 186" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M237 186 L114 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M237 186 L143 186" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M114 96 L143 186" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 48 L190 40" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 48 L266 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 48 L237 186" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 48 L114 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 48 L143 186" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 210 L190 40" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 210 L266 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 210 L237 186" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 210 L114 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 210 L143 186" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M36 48 L114 96" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<circle cx="190" cy="40" r="20" fill="var(--bg)"/>
<circle cx="190" cy="40" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="190" y="44" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">n</text>
<text x="216" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">6</text>
<circle cx="266" cy="96" r="20" fill="var(--bg)"/>
<circle cx="266" cy="96" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="266" y="100" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">i</text>
<text x="292" y="84" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">6</text>
<circle cx="237" cy="186" r="20" fill="var(--bg)"/>
<circle cx="237" cy="186" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="237" y="190" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">sum</text>
<text x="263" y="174" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">6</text>
<circle cx="143" cy="186" r="20" fill="var(--bg)"/>
<circle cx="143" cy="186" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="143" y="190" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">bias</text>
<text x="169" y="174" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">6</text>
<circle cx="114" cy="96" r="20" fill="var(--bg)"/>
<circle cx="114" cy="96" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="114" y="100" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">k</text>
<text x="140" y="84" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">6</text>
<circle cx="360" cy="48" r="20" fill="var(--bg)"/>
<circle cx="360" cy="48" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="360" y="52" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">c</text>
<text x="386" y="36" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">5</text>
<circle cx="360" cy="210" r="20" fill="var(--bg)"/>
<circle cx="360" cy="210" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="360" y="214" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">t</text>
<text x="386" y="198" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">5</text>
<circle cx="36" cy="48" r="20" fill="var(--bg)" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="3 3"/>
<text x="36" y="52" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">r</text>
<text x="540" y="18" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">stack (top first)</text>
<rect x="478" y="26" width="124" height="212" rx="8" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="486" y="211" width="108" height="22" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.2"/>
<text x="540" y="226" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">r</text>
<text x="20" y="250" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="700">simplify</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 326" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Colouring, step 2">
<path d="M168.8 42.1 L240.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M168.8 42.1 L213.4 203.2" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M168.8 42.1 L96.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M168.8 42.1 L124.3 203.2" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M240.8 103.9 L213.4 203.2" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M240.8 103.9 L96.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M240.8 103.9 L124.3 203.2" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M213.4 203.2 L96.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M213.4 203.2 L124.3 203.2" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M96.8 103.9 L124.3 203.2" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 50.9 L168.8 42.1" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 50.9 L240.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 50.9 L213.4 203.2" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 50.9 L96.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 50.9 L124.3 203.2" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 229.7 L168.8 42.1" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 229.7 L240.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 229.7 L213.4 203.2" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 229.7 L96.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 229.7 L124.3 203.2" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M22.9 50.9 L96.8 103.9" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<circle cx="168.8" cy="42.1" r="20" fill="var(--bg)" />
<circle cx="168.8" cy="42.1" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="168.8" y="46.4" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">n</text>
<text x="193.5" y="28.7" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700" stroke="var(--bg)" stroke-width="5" stroke-linejoin="round" paint-order="stroke">6</text>
<circle cx="240.8" cy="103.9" r="20" fill="var(--bg)" />
<circle cx="240.8" cy="103.9" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="240.8" y="108.2" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">i</text>
<text x="265.5" y="90.6" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700" stroke="var(--bg)" stroke-width="5" stroke-linejoin="round" paint-order="stroke">6</text>
<circle cx="213.4" cy="203.2" r="20" fill="var(--bg)" />
<circle cx="213.4" cy="203.2" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="213.4" y="207.6" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">sum</text>
<text x="238" y="189.9" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700" stroke="var(--bg)" stroke-width="5" stroke-linejoin="round" paint-order="stroke">6</text>
<circle cx="124.3" cy="203.2" r="20" fill="var(--bg)" />
<circle cx="124.3" cy="203.2" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="124.3" y="207.6" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">bias</text>
<text x="148.9" y="189.9" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700" stroke="var(--bg)" stroke-width="5" stroke-linejoin="round" paint-order="stroke">6</text>
<circle cx="96.8" cy="103.9" r="20" fill="var(--bg)" />
<circle cx="96.8" cy="103.9" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="96.8" y="108.2" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">k</text>
<text x="121.5" y="90.6" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700" stroke="var(--bg)" stroke-width="5" stroke-linejoin="round" paint-order="stroke">6</text>
<circle cx="329.9" cy="50.9" r="20" fill="var(--bg)" />
<circle cx="329.9" cy="50.9" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="329.9" y="55.2" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">c</text>
<text x="354.5" y="37.6" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700" stroke="var(--bg)" stroke-width="5" stroke-linejoin="round" paint-order="stroke">5</text>
<circle cx="329.9" cy="229.7" r="20" fill="var(--bg)" />
<circle cx="329.9" cy="229.7" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="329.9" y="234" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">t</text>
<text x="354.5" y="216.4" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700" stroke="var(--bg)" stroke-width="5" stroke-linejoin="round" paint-order="stroke">5</text>
<circle cx="22.9" cy="50.9" r="20" fill="var(--bg)" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="3 3" />
<text x="22.9" y="55.2" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">r</text>
<text x="8" y="270" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">stack (top at the right)</text>
<rect x="4" y="280" width="364" height="36" rx="8" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="8" y="284" width="43" height="28" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.2" />
<text x="29.5" y="302.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">r</text>
<text x="364" y="270" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="700">simplify</text>
</svg>
:::
:::step "Nothing is easy now. bias has the lowest cost over degree (0.33), so push it as a spill candidate. Do not spill yet."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Colouring, step 3">
<path d="M190 40 L266 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M190 40 L237 186" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M190 40 L114 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M190 40 L143 186" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M266 96 L237 186" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M266 96 L114 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M266 96 L143 186" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M237 186 L114 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M237 186 L143 186" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M114 96 L143 186" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M360 48 L190 40" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 48 L266 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 48 L237 186" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 48 L114 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 48 L143 186" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M360 210 L190 40" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 210 L266 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 210 L237 186" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 210 L114 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 210 L143 186" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M36 48 L114 96" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<circle cx="190" cy="40" r="20" fill="var(--bg)"/>
<circle cx="190" cy="40" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="190" y="44" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">n</text>
<text x="216" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">5</text>
<circle cx="266" cy="96" r="20" fill="var(--bg)"/>
<circle cx="266" cy="96" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="266" y="100" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">i</text>
<text x="292" y="84" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">5</text>
<circle cx="237" cy="186" r="20" fill="var(--bg)"/>
<circle cx="237" cy="186" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="237" y="190" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">sum</text>
<text x="263" y="174" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">5</text>
<circle cx="143" cy="186" r="20" fill="var(--bg)" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="3 3"/>
<text x="143" y="190" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">bias</text>
<circle cx="114" cy="96" r="20" fill="var(--bg)"/>
<circle cx="114" cy="96" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="114" y="100" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">k</text>
<text x="140" y="84" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">5</text>
<circle cx="360" cy="48" r="20" fill="var(--bg)"/>
<circle cx="360" cy="48" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="360" y="52" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">c</text>
<text x="386" y="36" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">4</text>
<circle cx="360" cy="210" r="20" fill="var(--bg)"/>
<circle cx="360" cy="210" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="360" y="214" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">t</text>
<text x="386" y="198" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">4</text>
<circle cx="36" cy="48" r="20" fill="var(--bg)" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="3 3"/>
<text x="36" y="52" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">r</text>
<text x="540" y="18" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">stack (top first)</text>
<rect x="478" y="26" width="124" height="212" rx="8" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="486" y="211" width="108" height="22" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="540" y="226" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">r</text>
<rect x="486" y="185" width="108" height="22" rx="5" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="2.2"/>
<text x="540" y="200" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="10.5" font-weight="600">bias (candidate)</text>
<text x="20" y="250" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="700">simplify</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 326" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Colouring, step 3">
<path d="M168.8 42.1 L240.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M168.8 42.1 L213.4 203.2" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M168.8 42.1 L96.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M168.8 42.1 L124.3 203.2" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M240.8 103.9 L213.4 203.2" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M240.8 103.9 L96.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M240.8 103.9 L124.3 203.2" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M213.4 203.2 L96.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M213.4 203.2 L124.3 203.2" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M96.8 103.9 L124.3 203.2" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M329.9 50.9 L168.8 42.1" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 50.9 L240.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 50.9 L213.4 203.2" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 50.9 L96.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 50.9 L124.3 203.2" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M329.9 229.7 L168.8 42.1" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 229.7 L240.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 229.7 L213.4 203.2" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 229.7 L96.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 229.7 L124.3 203.2" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M22.9 50.9 L96.8 103.9" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<circle cx="168.8" cy="42.1" r="20" fill="var(--bg)" />
<circle cx="168.8" cy="42.1" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="168.8" y="46.4" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">n</text>
<text x="193.5" y="28.7" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700" stroke="var(--bg)" stroke-width="5" stroke-linejoin="round" paint-order="stroke">5</text>
<circle cx="240.8" cy="103.9" r="20" fill="var(--bg)" />
<circle cx="240.8" cy="103.9" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="240.8" y="108.2" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">i</text>
<text x="265.5" y="90.6" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700" stroke="var(--bg)" stroke-width="5" stroke-linejoin="round" paint-order="stroke">5</text>
<circle cx="213.4" cy="203.2" r="20" fill="var(--bg)" />
<circle cx="213.4" cy="203.2" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="213.4" y="207.6" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">sum</text>
<text x="238" y="189.9" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700" stroke="var(--bg)" stroke-width="5" stroke-linejoin="round" paint-order="stroke">5</text>
<circle cx="124.3" cy="203.2" r="20" fill="var(--bg)" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="3 3" />
<text x="124.3" y="207.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">bias</text>
<circle cx="96.8" cy="103.9" r="20" fill="var(--bg)" />
<circle cx="96.8" cy="103.9" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="96.8" y="108.2" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">k</text>
<text x="121.5" y="90.6" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700" stroke="var(--bg)" stroke-width="5" stroke-linejoin="round" paint-order="stroke">5</text>
<circle cx="329.9" cy="50.9" r="20" fill="var(--bg)" />
<circle cx="329.9" cy="50.9" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="329.9" y="55.2" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">c</text>
<text x="354.5" y="37.6" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700" stroke="var(--bg)" stroke-width="5" stroke-linejoin="round" paint-order="stroke">4</text>
<circle cx="329.9" cy="229.7" r="20" fill="var(--bg)" />
<circle cx="329.9" cy="229.7" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="329.9" y="234" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">t</text>
<text x="354.5" y="216.4" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700" stroke="var(--bg)" stroke-width="5" stroke-linejoin="round" paint-order="stroke">4</text>
<circle cx="22.9" cy="50.9" r="20" fill="var(--bg)" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="3 3" />
<text x="22.9" y="55.2" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">r</text>
<text x="8" y="270" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">stack (top at the right)</text>
<rect x="4" y="280" width="364" height="36" rx="8" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="8" y="284" width="43" height="28" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="29.5" y="302.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">r</text>
<rect x="52.6" y="284" width="43" height="28" rx="5" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="2.2" />
<text x="74.1" y="302.5" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13" font-weight="600">bias</text>
<text x="364" y="270" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="700">simplify</text>
</svg>
:::
:::step "Removing bias left c with degree 4, so c is easy. Push it."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Colouring, step 4">
<path d="M190 40 L266 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M190 40 L237 186" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M190 40 L114 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M190 40 L143 186" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M266 96 L237 186" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M266 96 L114 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M266 96 L143 186" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M237 186 L114 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M237 186 L143 186" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M114 96 L143 186" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M360 48 L190 40" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M360 48 L266 96" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M360 48 L237 186" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M360 48 L114 96" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M360 48 L143 186" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M360 210 L190 40" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 210 L266 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 210 L237 186" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 210 L114 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 210 L143 186" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M36 48 L114 96" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<circle cx="190" cy="40" r="20" fill="var(--bg)"/>
<circle cx="190" cy="40" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="190" y="44" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">n</text>
<text x="216" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">4</text>
<circle cx="266" cy="96" r="20" fill="var(--bg)"/>
<circle cx="266" cy="96" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="266" y="100" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">i</text>
<text x="292" y="84" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">4</text>
<circle cx="237" cy="186" r="20" fill="var(--bg)"/>
<circle cx="237" cy="186" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="237" y="190" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">sum</text>
<text x="263" y="174" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">4</text>
<circle cx="143" cy="186" r="20" fill="var(--bg)" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="3 3"/>
<text x="143" y="190" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">bias</text>
<circle cx="114" cy="96" r="20" fill="var(--bg)"/>
<circle cx="114" cy="96" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="114" y="100" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">k</text>
<text x="140" y="84" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">4</text>
<circle cx="360" cy="48" r="20" fill="var(--bg)" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="3 3"/>
<text x="360" y="52" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">c</text>
<circle cx="360" cy="210" r="20" fill="var(--bg)"/>
<circle cx="360" cy="210" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="360" y="214" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">t</text>
<text x="386" y="198" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">4</text>
<circle cx="36" cy="48" r="20" fill="var(--bg)" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="3 3"/>
<text x="36" y="52" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">r</text>
<text x="540" y="18" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">stack (top first)</text>
<rect x="478" y="26" width="124" height="212" rx="8" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="486" y="211" width="108" height="22" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="540" y="226" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">r</text>
<rect x="486" y="185" width="108" height="22" rx="5" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1"/>
<text x="540" y="200" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="10.5" font-weight="600">bias (candidate)</text>
<rect x="486" y="159" width="108" height="22" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.2"/>
<text x="540" y="174" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">c</text>
<text x="20" y="250" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="700">simplify</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 326" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Colouring, step 4">
<path d="M168.8 42.1 L240.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M168.8 42.1 L213.4 203.2" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M168.8 42.1 L96.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M168.8 42.1 L124.3 203.2" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M240.8 103.9 L213.4 203.2" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M240.8 103.9 L96.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M240.8 103.9 L124.3 203.2" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M213.4 203.2 L96.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M213.4 203.2 L124.3 203.2" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M96.8 103.9 L124.3 203.2" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M329.9 50.9 L168.8 42.1" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M329.9 50.9 L240.8 103.9" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M329.9 50.9 L213.4 203.2" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M329.9 50.9 L96.8 103.9" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M329.9 50.9 L124.3 203.2" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M329.9 229.7 L168.8 42.1" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 229.7 L240.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 229.7 L213.4 203.2" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 229.7 L96.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 229.7 L124.3 203.2" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M22.9 50.9 L96.8 103.9" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<circle cx="168.8" cy="42.1" r="20" fill="var(--bg)" />
<circle cx="168.8" cy="42.1" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="168.8" y="46.4" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">n</text>
<text x="193.5" y="28.7" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700" stroke="var(--bg)" stroke-width="5" stroke-linejoin="round" paint-order="stroke">4</text>
<circle cx="240.8" cy="103.9" r="20" fill="var(--bg)" />
<circle cx="240.8" cy="103.9" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="240.8" y="108.2" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">i</text>
<text x="265.5" y="90.6" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700" stroke="var(--bg)" stroke-width="5" stroke-linejoin="round" paint-order="stroke">4</text>
<circle cx="213.4" cy="203.2" r="20" fill="var(--bg)" />
<circle cx="213.4" cy="203.2" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="213.4" y="207.6" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">sum</text>
<text x="238" y="189.9" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700" stroke="var(--bg)" stroke-width="5" stroke-linejoin="round" paint-order="stroke">4</text>
<circle cx="124.3" cy="203.2" r="20" fill="var(--bg)" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="3 3" />
<text x="124.3" y="207.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">bias</text>
<circle cx="96.8" cy="103.9" r="20" fill="var(--bg)" />
<circle cx="96.8" cy="103.9" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="96.8" y="108.2" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">k</text>
<text x="121.5" y="90.6" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700" stroke="var(--bg)" stroke-width="5" stroke-linejoin="round" paint-order="stroke">4</text>
<circle cx="329.9" cy="50.9" r="20" fill="var(--bg)" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="3 3" />
<text x="329.9" y="55.2" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">c</text>
<circle cx="329.9" cy="229.7" r="20" fill="var(--bg)" />
<circle cx="329.9" cy="229.7" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="329.9" y="234" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">t</text>
<text x="354.5" y="216.4" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700" stroke="var(--bg)" stroke-width="5" stroke-linejoin="round" paint-order="stroke">4</text>
<circle cx="22.9" cy="50.9" r="20" fill="var(--bg)" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="3 3" />
<text x="22.9" y="55.2" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">r</text>
<text x="8" y="270" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">stack (top at the right)</text>
<rect x="4" y="280" width="364" height="36" rx="8" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="8" y="284" width="43" height="28" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="29.5" y="302.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">r</text>
<rect x="52.6" y="284" width="43" height="28" rx="5" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1" />
<text x="74.1" y="302.5" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13" font-weight="600">bias</text>
<rect x="97.2" y="284" width="43" height="28" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.2" />
<text x="118.7" y="302.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">c</text>
<text x="364" y="270" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="700">simplify</text>
</svg>
:::
:::step "Every other node is now easy. n, i, sum, k and t go on the stack. The graph is empty."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Colouring, step 5">
<path d="M190 40 L266 96" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M190 40 L237 186" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M190 40 L114 96" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M190 40 L143 186" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M266 96 L237 186" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M266 96 L114 96" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M266 96 L143 186" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M237 186 L114 96" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M237 186 L143 186" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M114 96 L143 186" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M360 48 L190 40" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M360 48 L266 96" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M360 48 L237 186" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M360 48 L114 96" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M360 48 L143 186" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M360 210 L190 40" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M360 210 L266 96" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M360 210 L237 186" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M360 210 L114 96" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M360 210 L143 186" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M36 48 L114 96" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<circle cx="190" cy="40" r="20" fill="var(--bg)" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="3 3"/>
<text x="190" y="44" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">n</text>
<circle cx="266" cy="96" r="20" fill="var(--bg)" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="3 3"/>
<text x="266" y="100" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">i</text>
<circle cx="237" cy="186" r="20" fill="var(--bg)" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="3 3"/>
<text x="237" y="190" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">sum</text>
<circle cx="143" cy="186" r="20" fill="var(--bg)" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="3 3"/>
<text x="143" y="190" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">bias</text>
<circle cx="114" cy="96" r="20" fill="var(--bg)" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="3 3"/>
<text x="114" y="100" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">k</text>
<circle cx="360" cy="48" r="20" fill="var(--bg)" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="3 3"/>
<text x="360" y="52" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">c</text>
<circle cx="360" cy="210" r="20" fill="var(--bg)" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="3 3"/>
<text x="360" y="214" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">t</text>
<circle cx="36" cy="48" r="20" fill="var(--bg)" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="3 3"/>
<text x="36" y="52" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">r</text>
<text x="540" y="18" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">stack (top first)</text>
<rect x="478" y="26" width="124" height="212" rx="8" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="486" y="211" width="108" height="22" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="540" y="226" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">r</text>
<rect x="486" y="185" width="108" height="22" rx="5" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1"/>
<text x="540" y="200" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="10.5" font-weight="600">bias (candidate)</text>
<rect x="486" y="159" width="108" height="22" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="540" y="174" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">c</text>
<rect x="486" y="133" width="108" height="22" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.2"/>
<text x="540" y="148" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">n</text>
<rect x="486" y="107" width="108" height="22" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.2"/>
<text x="540" y="122" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">i</text>
<rect x="486" y="81" width="108" height="22" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.2"/>
<text x="540" y="96" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">sum</text>
<rect x="486" y="55" width="108" height="22" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.2"/>
<text x="540" y="70" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">k</text>
<rect x="486" y="29" width="108" height="22" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.2"/>
<text x="540" y="44" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">t</text>
<text x="20" y="250" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="700">simplify</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 326" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Colouring, step 5">
<path d="M168.8 42.1 L240.8 103.9" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M168.8 42.1 L213.4 203.2" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M168.8 42.1 L96.8 103.9" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M168.8 42.1 L124.3 203.2" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M240.8 103.9 L213.4 203.2" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M240.8 103.9 L96.8 103.9" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M240.8 103.9 L124.3 203.2" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M213.4 203.2 L96.8 103.9" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M213.4 203.2 L124.3 203.2" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M96.8 103.9 L124.3 203.2" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M329.9 50.9 L168.8 42.1" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M329.9 50.9 L240.8 103.9" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M329.9 50.9 L213.4 203.2" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M329.9 50.9 L96.8 103.9" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M329.9 50.9 L124.3 203.2" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M329.9 229.7 L168.8 42.1" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M329.9 229.7 L240.8 103.9" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M329.9 229.7 L213.4 203.2" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M329.9 229.7 L96.8 103.9" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M329.9 229.7 L124.3 203.2" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M22.9 50.9 L96.8 103.9" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<circle cx="168.8" cy="42.1" r="20" fill="var(--bg)" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="3 3" />
<text x="168.8" y="46.4" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">n</text>
<circle cx="240.8" cy="103.9" r="20" fill="var(--bg)" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="3 3" />
<text x="240.8" y="108.2" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">i</text>
<circle cx="213.4" cy="203.2" r="20" fill="var(--bg)" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="3 3" />
<text x="213.4" y="207.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">sum</text>
<circle cx="124.3" cy="203.2" r="20" fill="var(--bg)" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="3 3" />
<text x="124.3" y="207.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">bias</text>
<circle cx="96.8" cy="103.9" r="20" fill="var(--bg)" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="3 3" />
<text x="96.8" y="108.2" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">k</text>
<circle cx="329.9" cy="50.9" r="20" fill="var(--bg)" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="3 3" />
<text x="329.9" y="55.2" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">c</text>
<circle cx="329.9" cy="229.7" r="20" fill="var(--bg)" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="3 3" />
<text x="329.9" y="234" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">t</text>
<circle cx="22.9" cy="50.9" r="20" fill="var(--bg)" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="3 3" />
<text x="22.9" y="55.2" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">r</text>
<text x="8" y="270" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">stack (top at the right)</text>
<rect x="4" y="280" width="364" height="36" rx="8" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="8" y="284" width="43" height="28" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="29.5" y="302.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">r</text>
<rect x="52.6" y="284" width="43" height="28" rx="5" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1" />
<text x="74.1" y="302.5" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13" font-weight="600">bias</text>
<rect x="97.2" y="284" width="43" height="28" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="118.7" y="302.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">c</text>
<rect x="141.8" y="284" width="43" height="28" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.2" />
<text x="163.3" y="302.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">n</text>
<rect x="186.4" y="284" width="43" height="28" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.2" />
<text x="207.9" y="302.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">i</text>
<rect x="231" y="284" width="43" height="28" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.2" />
<text x="252.5" y="302.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">sum</text>
<rect x="275.6" y="284" width="43" height="28" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.2" />
<text x="297.1" y="302.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">k</text>
<rect x="320.2" y="284" width="43" height="28" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.2" />
<text x="341.7" y="302.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">t</text>
<text x="364" y="270" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="700">simplify</text>
</svg>
:::
:::step "Select: pop in reverse and take the first free colour. t, k, sum, i and n use all five registers."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Colouring, step 6">
<path d="M190 40 L266 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M190 40 L237 186" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M190 40 L114 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M190 40 L143 186" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M266 96 L237 186" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M266 96 L114 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M266 96 L143 186" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M237 186 L114 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M237 186 L143 186" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M114 96 L143 186" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M360 48 L190 40" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M360 48 L266 96" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M360 48 L237 186" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M360 48 L114 96" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M360 48 L143 186" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M360 210 L190 40" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 210 L266 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 210 L237 186" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 210 L114 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 210 L143 186" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<path d="M36 48 L114 96" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<circle cx="190" cy="40" r="20" fill="var(--bg)"/>
<circle cx="190" cy="40" r="20" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="2.6"/>
<text x="190" y="41" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="11.5" font-weight="700">n</text>
<text x="190" y="53" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="9" font-weight="600">R5</text>
<circle cx="266" cy="96" r="20" fill="var(--bg)"/>
<circle cx="266" cy="96" r="20" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="2.6"/>
<text x="266" y="97" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="11.5" font-weight="700">i</text>
<text x="266" y="109" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="9" font-weight="600">R4</text>
<circle cx="237" cy="186" r="20" fill="var(--bg)"/>
<circle cx="237" cy="186" r="20" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="2.6"/>
<text x="237" y="187" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="11.5" font-weight="700">sum</text>
<text x="237" y="199" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="9" font-weight="600">R3</text>
<circle cx="143" cy="186" r="20" fill="var(--bg)" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="3 3"/>
<text x="143" y="190" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">bias</text>
<circle cx="114" cy="96" r="20" fill="var(--bg)"/>
<circle cx="114" cy="96" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2.6"/>
<text x="114" y="97" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="700">k</text>
<text x="114" y="109" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="9" font-weight="600">R2</text>
<circle cx="360" cy="48" r="20" fill="var(--bg)" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="3 3"/>
<text x="360" y="52" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">c</text>
<circle cx="360" cy="210" r="20" fill="var(--bg)"/>
<circle cx="360" cy="210" r="20" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.6"/>
<text x="360" y="211" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11.5" font-weight="700">t</text>
<text x="360" y="223" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="9" font-weight="600">R1</text>
<circle cx="36" cy="48" r="20" fill="var(--bg)" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="3 3"/>
<text x="36" y="52" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">r</text>
<text x="540" y="18" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">stack (top first)</text>
<rect x="478" y="26" width="124" height="212" rx="8" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="486" y="211" width="108" height="22" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="540" y="226" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">r</text>
<rect x="486" y="185" width="108" height="22" rx="5" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1"/>
<text x="540" y="200" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="10.5" font-weight="600">bias (candidate)</text>
<rect x="486" y="159" width="108" height="22" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="540" y="174" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">c</text>
<text x="20" y="250" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="700">select</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 326" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Colouring, step 6">
<path d="M168.8 42.1 L240.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M168.8 42.1 L213.4 203.2" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M168.8 42.1 L96.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M168.8 42.1 L124.3 203.2" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M240.8 103.9 L213.4 203.2" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M240.8 103.9 L96.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M240.8 103.9 L124.3 203.2" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M213.4 203.2 L96.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M213.4 203.2 L124.3 203.2" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M96.8 103.9 L124.3 203.2" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M329.9 50.9 L168.8 42.1" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M329.9 50.9 L240.8 103.9" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M329.9 50.9 L213.4 203.2" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M329.9 50.9 L96.8 103.9" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M329.9 50.9 L124.3 203.2" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M329.9 229.7 L168.8 42.1" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 229.7 L240.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 229.7 L213.4 203.2" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 229.7 L96.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 229.7 L124.3 203.2" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<path d="M22.9 50.9 L96.8 103.9" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<circle cx="168.8" cy="42.1" r="20" fill="var(--bg)" />
<circle cx="168.8" cy="42.1" r="20" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="2.6" />
<text x="168.8" y="43.3" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13" font-weight="700">n</text>
<text x="168.8" y="57.5" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13" font-weight="600">R5</text>
<circle cx="240.8" cy="103.9" r="20" fill="var(--bg)" />
<circle cx="240.8" cy="103.9" r="20" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="2.6" />
<text x="240.8" y="105.1" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="13" font-weight="700">i</text>
<text x="240.8" y="119.3" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="13" font-weight="600">R4</text>
<circle cx="213.4" cy="203.2" r="20" fill="var(--bg)" />
<circle cx="213.4" cy="203.2" r="20" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="2.6" />
<text x="213.4" y="204.4" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="13" font-weight="700">sum</text>
<text x="213.4" y="218.6" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="13" font-weight="600">R3</text>
<circle cx="124.3" cy="203.2" r="20" fill="var(--bg)" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="3 3" />
<text x="124.3" y="207.6" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">bias</text>
<circle cx="96.8" cy="103.9" r="20" fill="var(--bg)" />
<circle cx="96.8" cy="103.9" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2.6" />
<text x="96.8" y="105.1" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">k</text>
<text x="96.8" y="119.3" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">R2</text>
<circle cx="329.9" cy="50.9" r="20" fill="var(--bg)" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="3 3" />
<text x="329.9" y="55.2" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">c</text>
<circle cx="329.9" cy="229.7" r="20" fill="var(--bg)" />
<circle cx="329.9" cy="229.7" r="20" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.6" />
<text x="329.9" y="230.9" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">t</text>
<text x="329.9" y="245.1" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">R1</text>
<circle cx="22.9" cy="50.9" r="20" fill="var(--bg)" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="3 3" />
<text x="22.9" y="55.2" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">r</text>
<text x="8" y="270" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">stack (top at the right)</text>
<rect x="4" y="280" width="364" height="36" rx="8" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="8" y="284" width="43" height="28" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="29.5" y="302.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">r</text>
<rect x="52.6" y="284" width="43" height="28" rx="5" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1" />
<text x="74.1" y="302.5" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13" font-weight="600">bias</text>
<rect x="97.2" y="284" width="43" height="28" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="118.7" y="302.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">c</text>
<text x="364" y="270" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="700">select</text>
</svg>
:::
:::step "c reuses the register of t. bias sees all five colours among its neighbours, so it is spilled. That is the right victim."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Colouring, step 7">
<path d="M190 40 L266 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M190 40 L237 186" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M190 40 L114 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M190 40 L143 186" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M266 96 L237 186" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M266 96 L114 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M266 96 L143 186" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M237 186 L114 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M237 186 L143 186" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M114 96 L143 186" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 48 L190 40" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 48 L266 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 48 L237 186" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 48 L114 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 48 L143 186" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 210 L190 40" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 210 L266 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 210 L237 186" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 210 L114 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M360 210 L143 186" fill="none" stroke="var(--dim)" stroke-width="1"/>
<path d="M36 48 L114 96" fill="none" stroke="var(--dim)" stroke-width="1"/>
<circle cx="190" cy="40" r="20" fill="var(--bg)"/>
<circle cx="190" cy="40" r="20" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.6"/>
<text x="190" y="41" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="11.5" font-weight="700">n</text>
<text x="190" y="53" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="9" font-weight="600">R5</text>
<circle cx="266" cy="96" r="20" fill="var(--bg)"/>
<circle cx="266" cy="96" r="20" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.6"/>
<text x="266" y="97" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="11.5" font-weight="700">i</text>
<text x="266" y="109" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="9" font-weight="600">R4</text>
<circle cx="237" cy="186" r="20" fill="var(--bg)"/>
<circle cx="237" cy="186" r="20" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.6"/>
<text x="237" y="187" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="11.5" font-weight="700">sum</text>
<text x="237" y="199" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="9" font-weight="600">R3</text>
<circle cx="143" cy="186" r="20" fill="var(--bg)"/>
<circle cx="143" cy="186" r="20" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="2.6" stroke-dasharray="5 3"/>
<text x="143" y="190" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="700">bias</text>
<text x="143" y="222" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="11" font-weight="600">spilled</text>
<circle cx="114" cy="96" r="20" fill="var(--bg)"/>
<circle cx="114" cy="96" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6"/>
<text x="114" y="97" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="700">k</text>
<text x="114" y="109" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="9" font-weight="600">R2</text>
<circle cx="360" cy="48" r="20" fill="var(--bg)"/>
<circle cx="360" cy="48" r="20" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.6"/>
<text x="360" y="49" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11.5" font-weight="700">c</text>
<text x="360" y="61" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="9" font-weight="600">R1</text>
<circle cx="360" cy="210" r="20" fill="var(--bg)"/>
<circle cx="360" cy="210" r="20" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6"/>
<text x="360" y="211" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11.5" font-weight="700">t</text>
<text x="360" y="223" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="9" font-weight="600">R1</text>
<circle cx="36" cy="48" r="20" fill="var(--bg)"/>
<circle cx="36" cy="48" r="20" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.6"/>
<text x="36" y="49" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11.5" font-weight="700">r</text>
<text x="36" y="61" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="9" font-weight="600">R1</text>
<text x="540" y="18" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">stack (top first)</text>
<rect x="478" y="26" width="124" height="212" rx="8" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="20" y="250" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="700">select</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 326" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Colouring, step 7">
<path d="M168.8 42.1 L240.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M168.8 42.1 L213.4 203.2" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M168.8 42.1 L96.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M168.8 42.1 L124.3 203.2" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M240.8 103.9 L213.4 203.2" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M240.8 103.9 L96.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M240.8 103.9 L124.3 203.2" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M213.4 203.2 L96.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M213.4 203.2 L124.3 203.2" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M96.8 103.9 L124.3 203.2" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 50.9 L168.8 42.1" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 50.9 L240.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 50.9 L213.4 203.2" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 50.9 L96.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 50.9 L124.3 203.2" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 229.7 L168.8 42.1" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 229.7 L240.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 229.7 L213.4 203.2" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 229.7 L96.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M329.9 229.7 L124.3 203.2" fill="none" stroke="var(--dim)" stroke-width="1" />
<path d="M22.9 50.9 L96.8 103.9" fill="none" stroke="var(--dim)" stroke-width="1" />
<circle cx="168.8" cy="42.1" r="20" fill="var(--bg)" />
<circle cx="168.8" cy="42.1" r="20" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.6" />
<text x="168.8" y="43.3" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13" font-weight="700">n</text>
<text x="168.8" y="57.5" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13" font-weight="600">R5</text>
<circle cx="240.8" cy="103.9" r="20" fill="var(--bg)" />
<circle cx="240.8" cy="103.9" r="20" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.6" />
<text x="240.8" y="105.1" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="13" font-weight="700">i</text>
<text x="240.8" y="119.3" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="13" font-weight="600">R4</text>
<circle cx="213.4" cy="203.2" r="20" fill="var(--bg)" />
<circle cx="213.4" cy="203.2" r="20" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.6" />
<text x="213.4" y="204.4" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="13" font-weight="700">sum</text>
<text x="213.4" y="218.6" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="13" font-weight="600">R3</text>
<circle cx="124.3" cy="203.2" r="20" fill="var(--bg)" />
<circle cx="124.3" cy="203.2" r="20" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="2.6" stroke-dasharray="5 3" />
<text x="124.3" y="207.6" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13" font-weight="700">bias</text>
<text x="124.3" y="243.3" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13" font-weight="600">spilled</text>
<circle cx="96.8" cy="103.9" r="20" fill="var(--bg)" />
<circle cx="96.8" cy="103.9" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6" />
<text x="96.8" y="105.1" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">k</text>
<text x="96.8" y="119.3" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">R2</text>
<circle cx="329.9" cy="50.9" r="20" fill="var(--bg)" />
<circle cx="329.9" cy="50.9" r="20" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.6" />
<text x="329.9" y="52.1" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">c</text>
<text x="329.9" y="66.3" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">R1</text>
<circle cx="329.9" cy="229.7" r="20" fill="var(--bg)" />
<circle cx="329.9" cy="229.7" r="20" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6" />
<text x="329.9" y="230.9" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">t</text>
<text x="329.9" y="245.1" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">R1</text>
<circle cx="22.9" cy="50.9" r="20" fill="var(--bg)" />
<circle cx="22.9" cy="50.9" r="20" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.6" />
<text x="22.9" y="52.1" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">r</text>
<text x="22.9" y="66.3" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">R1</text>
<text x="8" y="270" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">stack (top at the right)</text>
<rect x="4" y="280" width="364" height="36" rx="8" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="364" y="270" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="700">select</text>
</svg>
:::
:::

:::details "The same run, written out"
1. `r` is easy. Remove it, and `k` drops to 6.
2. Nothing is easy. Cost over degree is 0.33 for `bias`, 1.8 for `n`, 2 for `k`, and higher for the rest. Push `bias` as a candidate.
3. Now `c` has degree 4. Removing it leaves every other node easy.
4. Select pops in reverse. `t`, `k`, `sum`, `i` and `n` take five different colours. `c` reuses `t`'s colour. `bias` now sees all five colours among its neighbours, so it spills.
:::

:::math
\text{score}(v) = \frac{\text{cost}(v)}{\text{degree}(v)} \qquad \text{cost}(v) = \sum_{\text{reads and writes of } v} 10^{\text{loop depth}}
:::

```rust filename="regalloc.rs"
/// Uses and definitions of each value, weighted by 10 per level of loop nesting.
fn spill_costs(f: &Func) -> Vec<f64> {
    let mut cost = vec![0.0; f.vregs];
    for b in &f.blocks {
        let weight = 10f64.powi(b.depth as i32);
        for i in &b.insts {
            for &v in i.src.iter().chain(&i.dst) { cost[v] += weight; }
        }
        if let Some(v) = b.term.uses() { cost[v] += weight; }
    }
    // Spilling a spill temporary would gain nothing and never terminate.
    for &t in &f.temps { cost[t] = f64::INFINITY; }
    cost
}

/// Simplify then select. `optimistic` is Briggs; without it, this is Chaitin.
/// Returns a colour per node, or the nodes that must be spilled.
fn colour(g: &[Set], cost: &[f64], k: usize, optimistic: bool) -> Result<Vec<usize>, Vec<V>> {
    let mut degree: Vec<usize> = g.iter().map(Set::len).collect();
    let mut left: Set = (0..g.len()).collect();
    let (mut stack, mut spilled) = (Vec::new(), Vec::new());
    while !left.is_empty() {
        let easy = left.iter().copied().find(|&v| degree[v] < k);
        let v = easy.unwrap_or_else(|| {
            let score = |v: V| cost[v] / degree[v] as f64;
            left.iter().copied().min_by(|&a, &b| score(a).total_cmp(&score(b))).unwrap()
        });
        left.remove(&v);
        for &n in &g[v] { degree[n] = degree[n].saturating_sub(1); }
        if easy.is_some() || optimistic { stack.push(v) } else { spilled.push(v) }
    }
    let mut colours = vec![usize::MAX; g.len()];
    while let Some(v) = stack.pop() {
        let taken: Set = g[v].iter().map(|&n| colours[n]).collect();
        match (0..k).find(|c| !taken.contains(c)) {
            Some(c) => colours[v] = c,
            None => spilled.push(v),
        }
    }
    if spilled.is_empty() { Ok(colours) } else { Err(spilled) }
}
```

## Coalescing: making moves vanish

If the two ends of `d = mov s` do not interfere, we can merge them into one node. They get the same register and the move becomes `r3 = mov r3`, which we delete. This is **coalescing**.

:::aside ✂️ "The move eliminator"
My favourite instruction is the one that no longer exists.
:::

Chaitin merged every pair that did not interfere. The trouble is that the merged node inherits both sets of neighbours and can make a colourable graph uncolourable. Take a path `a - b - c - d` and a move between `a` and `d`. A path needs two colours. Merge `a` with `d` and you have a triangle, which needs three. You removed a cheap move and paid for it with a spill.

:::diagram "Reckless coalescing turns a 2-colourable path into a triangle"
<svg viewBox="0 0 640 180" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Coalescing a path into a triangle">
<defs><marker id="ra-co" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="140" y="20" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">before: a path, 2 colours</text>
<text x="500" y="20" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">after: a triangle, 3 colours</text>
<path d="M50 70 L110 140" fill="none" stroke="var(--dim)" stroke-width="1.6"/>
<path d="M110 140 L180 140" fill="none" stroke="var(--dim)" stroke-width="1.6"/>
<path d="M180 140 L240 70" fill="none" stroke="var(--dim)" stroke-width="1.6"/>
<path d="M50 70 L240 70" fill="none" stroke="var(--acc)" stroke-width="1.6" stroke-dasharray="5 4"/>
<text x="145" y="60" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">mov (no interference)</text>
<circle cx="50" cy="70" r="20" fill="var(--bg)"/>
<circle cx="50" cy="70" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6"/>
<text x="50" y="74" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="700">a</text>
<circle cx="110" cy="140" r="20" fill="var(--bg)"/>
<circle cx="110" cy="140" r="20" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.6"/>
<text x="110" y="144" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="12" font-weight="700">b</text>
<circle cx="180" cy="140" r="20" fill="var(--bg)"/>
<circle cx="180" cy="140" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6"/>
<text x="180" y="144" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="700">c</text>
<circle cx="240" cy="70" r="20" fill="var(--bg)"/>
<circle cx="240" cy="70" r="20" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.6"/>
<text x="240" y="74" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="12" font-weight="700">d</text>
<path d="M290 105 L370 105" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#ra-co)"/>
<text x="330" y="95" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">merge</text>
<path d="M500 60 L440 150" fill="none" stroke="var(--dim)" stroke-width="1.6"/>
<path d="M440 150 L560 150" fill="none" stroke="var(--dim)" stroke-width="1.6"/>
<path d="M560 150 L500 60" fill="none" stroke="var(--dim)" stroke-width="1.6"/>
<circle cx="500" cy="60" r="24" fill="var(--bg)"/>
<circle cx="500" cy="60" r="24" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.6"/>
<text x="500" y="64" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="700">ad</text>
<circle cx="440" cy="150" r="20" fill="var(--bg)"/>
<circle cx="440" cy="150" r="20" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.6"/>
<text x="440" y="154" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="12" font-weight="700">b</text>
<circle cx="560" cy="150" r="20" fill="var(--bg)"/>
<circle cx="560" cy="150" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6"/>
<text x="560" y="154" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="700">c</text>
</svg>
:::

**Conservative** coalescing only merges when it can prove the merge is safe. There are two standard tests:

:::signals
:::signal Briggs test
The merged node has fewer than k neighbours of degree k or more. The low-degree neighbours will be simplified away, after which the merged node is easy.
:::
:::signal George test
Every neighbour of one node either already interferes with the other, or has degree below k. The merge then adds no constraint that matters.
:::
:::

Both tests are sufficient, not necessary, and neither subsumes the other. Our loop shows this. At `k = 5`, merging `sum` with `sum2` gives a node with neighbours `n, i, k, bias, c, t, i2`, and six of those still have degree 5 or more, so Briggs says no. But every neighbour of `sum2` is already a neighbour of `sum`, so George says yes immediately. Both of our moves go this way.

:::callout success "Both moves gone"
`sum` and `sum2` become one node, `i` and `i2` become one node, and the two `mov` instructions are deleted.
:::

```rust filename="regalloc.rs"
/// Merges both ends of a move when Briggs' or George's test says the graph cannot get harder to colour.
fn coalesce(f: &mut Func, g: &mut [Set], k: usize) {
    let mut alias: Vec<V> = (0..f.vregs).collect();
    let find = |alias: &[V], mut v: V| { while alias[v] != v { v = alias[v]; } v };
    let moves: Vec<(V, V)> = f.blocks.iter().flat_map(|b| &b.insts)
        .filter(|i| matches!(i.op, Op::Mov))
        .map(|i| (i.dst.unwrap(), i.src[0]))
        .collect();
    let mut changed = true;
    while changed {
        changed = false;
        for &(d, s) in &moves {
            let (a, b) = (find(&alias, d), find(&alias, s));
            if a == b || g[a].contains(&b) || f.temps.contains(&a) || f.temps.contains(&b) {
                continue;
            }
            // Briggs: the merged node has fewer than k neighbours that are hard to remove.
            let briggs = g[a].union(&g[b])
                .filter(|&&n| {
                    let shared = g[a].contains(&n) && g[b].contains(&n);
                    g[n].len() - shared as usize >= k
                })
                .count() < k;
            // George: every neighbour of one end is easy, or already a neighbour of the other.
            let george = |from: V, into: V| {
                g[from].iter().all(|&n| g[n].len() < k || g[into].contains(&n))
            };
            if !(briggs || george(b, a) || george(a, b)) { continue; }
            alias[b] = a;
            for n in std::mem::take(&mut g[b]) {
                g[n].remove(&b);
                g[n].insert(a);
                g[a].insert(n);
            }
            changed = true;
        }
    }
    for block in &mut f.blocks {
        for i in &mut block.insts {
            for v in i.src.iter_mut().chain(&mut i.dst) { *v = find(&alias, *v); }
        }
        block.insts.retain(|i| !(matches!(i.op, Op::Mov) && i.dst == Some(i.src[0])));
        match &mut block.term {
            Term::Branch(v, ..) | Term::Ret(v) => *v = find(&alias, *v),
            Term::Jump(_) => {}
        }
    }
}
```

George and Appel's *iterated register coalescing* goes further and interleaves the two phases: simplify nodes that are not involved in moves, coalesce on the smaller graph, and repeat, so that each test sees lower degrees. My version coalesces once before colouring, which is easier to follow and leaves some moves behind on harder graphs.

:::section when registers run out
:::

## Spilling

Spilling a value does not remove it from the program. Most instructions want their operands in registers. (x86 can often take one operand straight from memory, and real compilers exploit that.) So the rewrite gives the value a stack slot, stores after every definition, and loads into a fresh temporary before every use. One long live range becomes several tiny ones.

:::diagram "Spilling swaps one long live range for short ones around each access"
<svg viewBox="0 0 640 210" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Live range before and after spilling">
<defs><marker id="ra-sp" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">before: one long live range</text>
<rect x="20" y="32" width="130" height="24" rx="5" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="85" y="48" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">B0</text>
<rect x="156" y="32" width="130" height="24" rx="5" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="221" y="48" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">B1</text>
<rect x="292" y="32" width="160" height="24" rx="5" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="372" y="48" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">B2</text>
<rect x="458" y="32" width="162" height="24" rx="5" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="539" y="48" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">B3</text>
<rect x="90" y="64" width="470" height="18" rx="5" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.6"/>
<text x="325" y="77" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="11" font-weight="600">bias holds a register the whole way</text>
<text x="20" y="112" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">after: two tiny ranges and a stack slot</text>
<rect x="56" y="122" width="70" height="22" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6"/>
<text x="91" y="137" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">t1 = 7</text>
<rect x="522" y="122" width="80" height="22" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6"/>
<text x="562" y="137" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">t2 used</text>
<rect x="150" y="160" width="350" height="26" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4"/>
<text x="325" y="177" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">stack slot: bias waits in memory</text>
<path d="M91 144 L91 173 L150 173" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#ra-sp)"/>
<path d="M500 173 L562 173 L562 144" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#ra-sp)"/>
<text x="96" y="200" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">store</text>
<text x="556" y="200" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">load</text>
</svg>
:::

Those temporaries are new nodes, so the graph is stale. Build it again and colour again. The loop terminates because a temporary is never spilled.

The whole colouring allocator is this loop.

:::mermaid
flowchart TD
  L[Liveness] --> I[Build interference graph]
  I --> C[Coalesce moves]
  C --> S[Simplify]
  S --> E[Select colours]
  E -->|every node coloured| D[Rewrite to physical registers]
  E -->|some node failed| R[Insert loads and stores]
  R --> L
:::

```rust filename="regalloc.rs"
// ---------- spill code, shared by both allocators ----------

/// Keeps each spilled value in memory and gives every access its own short-lived temporary.
fn spill(f: &mut Func, victims: &[V]) {
    for &v in victims {
        assert!(!f.temps.contains(&v), "not enough registers for a single instruction");
        let slot = f.slots;
        f.slots += 1;
        for b in 0..f.blocks.len() {
            let mut out = Vec::new();
            for mut i in std::mem::take(&mut f.blocks[b].insts) {
                if i.src.contains(&v) {
                    let t = f.temp();
                    out.push(Inst { op: Op::Load(slot), dst: Some(t), src: vec![] });
                    for s in i.src.iter_mut().filter(|s| **s == v) { *s = t; }
                }
                let defines = i.dst == Some(v);
                if defines { i.dst = Some(f.temp()); }
                let t = i.dst;
                out.push(i);
                if defines {
                    out.push(Inst { op: Op::Store(slot), dst: None, src: vec![t.unwrap()] });
                }
            }
            if f.blocks[b].term.uses() == Some(v) {
                let t = f.temp();
                out.push(Inst { op: Op::Load(slot), dst: Some(t), src: vec![] });
                match &mut f.blocks[b].term {
                    Term::Branch(x, ..) | Term::Ret(x) => *x = t,
                    Term::Jump(_) => {}
                }
            }
            f.blocks[b].insts = out;
        }
    }
}

impl Func {
    fn temp(&mut self) -> V {
        self.temps.insert(self.vregs);
        self.vregs += 1;
        self.vregs - 1
    }

    /// Replaces every virtual register with the physical one chosen for it.
    fn assign(&mut self, colours: &[usize]) {
        for block in &mut self.blocks {
            for i in &mut block.insts {
                for v in i.src.iter_mut().chain(&mut i.dst) { *v = colours[*v]; }
            }
            match &mut block.term {
                Term::Branch(v, ..) | Term::Ret(v) => *v = colours[*v],
                Term::Jump(_) => {}
            }
        }
    }
}

fn allocate_by_colouring(mut f: Func, k: usize) -> Func {
    loop {
        let mut g = interference(&f);
        coalesce(&mut f, &mut g, k);
        match colour(&g, &spill_costs(&f), k, true) {
            Ok(colours) => { f.assign(&colours); return f; }
            Err(victims) => spill(&mut f, &victims),
        }
    }
}
```

This is "spill everywhere", the bluntest possible form. Production allocators do two things that pay off a lot.

:::grid
:::gitem Live range splitting
Keep the value in a register where it is hot and in memory where it is not. Our k could stay in a register for the loop and be spilled only around some other busy region.
:::
:::gitem Rematerialisation
k and bias are constants. Reloading them from the stack is silly when you can recreate them with one instruction and no memory access. Chaitin's paper already notes that some values are cheaper to recompute than to reload, and Go's allocator has a flag for exactly this.
:::
:::

:::eyebrow part three · linear scan
:::

## Linear scan

Poletto and Sarkar's linear scan drops the graph. Lay the blocks out in one order, number the instructions, and describe each variable by a single interval from its first live position to its last. Then sweep from left to right: when an interval starts, free the registers of intervals that have ended and take one. If none is free, spill whichever candidate ends furthest away. The paper keeps a couple of registers aside for loading spilled values; my version reuses the spill rewrite from above and scans again.

:::mermaid
flowchart TD
  A[Sort intervals by start] --> B[Take the next interval]
  B --> C[Free registers of intervals that ended]
  C --> D{Register free?}
  D -->|yes| E[Assign it]
  D -->|no| F[Spill the one that ends furthest away]
  E --> B
  F --> B
:::

I number each instruction with two positions, reads on the even one and writes on the odd one, so a value dying at an instruction can hand its register to the value born there.

:::matrix
| Value | n | i | sum | k | bias | c | t | sum2 | i2 | r |
|---|---|---|---|---|---|---|---|---|---|---|
| Start | 1 | 3 | 5 | 7 | 9 | 13 | 17 | 19 | 23 | 29 |
| End | 27 | 27 | 28 | 30 | 28 | 14 | 18 | 20 | 24 | 32 |
:::

With five registers, `n`, `i`, `sum`, `k` and `bias` take them all. `c` needs a sixth at position 13 and `t` at 17. The interval that ends last is `k`, at 30, two positions after `bias`. So linear scan spills `k`, the value read on every iteration, and keeps `bias`, which the loop never touches.

:::diagram-sequence
:::step "Every value is one interval, sorted by start. The sweep begins: n takes R1."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Linear scan sweep, step 1">
<path d="M70 18 L70 216" fill="none" stroke="var(--line)" stroke-width="0.6"/>
<text x="70" y="13" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">0</text>
<path d="M153 18 L153 216" fill="none" stroke="var(--line)" stroke-width="0.6"/>
<text x="153" y="13" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">5</text>
<path d="M236 18 L236 216" fill="none" stroke="var(--line)" stroke-width="0.6"/>
<text x="236" y="13" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">10</text>
<path d="M319 18 L319 216" fill="none" stroke="var(--line)" stroke-width="0.6"/>
<text x="319" y="13" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">15</text>
<path d="M402 18 L402 216" fill="none" stroke="var(--line)" stroke-width="0.6"/>
<text x="402" y="13" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">20</text>
<path d="M485 18 L485 216" fill="none" stroke="var(--line)" stroke-width="0.6"/>
<text x="485" y="13" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">25</text>
<path d="M568 18 L568 216" fill="none" stroke="var(--line)" stroke-width="0.6"/>
<text x="568" y="13" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">30</text>
<text x="58" y="33" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">n</text>
<rect x="86.6" y="22" width="439.6" height="15" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6"/>
<text x="306.4" y="33" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10" font-weight="700">R1</text>
<text x="58" y="53" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">i</text>
<rect x="119.8" y="42" width="406.4" height="15" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3"/>
<text x="58" y="73" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">sum</text>
<rect x="153" y="62" width="389.8" height="15" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3"/>
<text x="58" y="93" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">k</text>
<rect x="186.2" y="82" width="389.8" height="15" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3"/>
<text x="58" y="113" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">bias</text>
<rect x="219.4" y="102" width="323.4" height="15" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3"/>
<text x="58" y="133" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">c</text>
<rect x="285.8" y="122" width="24.6" height="15" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3"/>
<text x="58" y="153" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">t</text>
<rect x="352.2" y="142" width="24.6" height="15" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3"/>
<text x="58" y="173" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">sum2</text>
<rect x="385.4" y="162" width="24.6" height="15" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3"/>
<text x="58" y="193" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">i2</text>
<rect x="451.8" y="182" width="24.6" height="15" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3"/>
<text x="58" y="213" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">r</text>
<rect x="551.4" y="202" width="57.8" height="15" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3"/>
<path d="M87 16 L87 222" fill="none" stroke="var(--acc)" stroke-width="2"/>
<rect x="14" y="228" width="612" height="26" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="245" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">position 1 · free: R2 R3 R4 R5</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 356" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Linear scan sweep, step 1">
<path d="M52 23.5 L52 282.2" fill="none" stroke="var(--line)" stroke-width="0.6" />
<text x="52" y="17" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">0</text>
<path d="M100 23.5 L100 282.2" fill="none" stroke="var(--line)" stroke-width="0.6" />
<text x="100" y="17" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">5</text>
<path d="M147.9 23.5 L147.9 282.2" fill="none" stroke="var(--line)" stroke-width="0.6" />
<text x="147.9" y="17" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">10</text>
<path d="M195.9 23.5 L195.9 282.2" fill="none" stroke="var(--line)" stroke-width="0.6" />
<text x="195.9" y="17" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">15</text>
<path d="M243.8 23.5 L243.8 282.2" fill="none" stroke="var(--line)" stroke-width="0.6" />
<text x="243.8" y="17" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">20</text>
<path d="M291.8 23.5 L291.8 282.2" fill="none" stroke="var(--line)" stroke-width="0.6" />
<text x="291.8" y="17" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">25</text>
<path d="M339.7 23.5 L339.7 282.2" fill="none" stroke="var(--line)" stroke-width="0.6" />
<text x="338" y="17" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">30</text>
<text x="44" y="42.1" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">n</text>
<rect x="61.6" y="28.7" width="254" height="19.6" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6" />
<text x="188.6" y="43.1" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">R1</text>
<text x="44" y="68.3" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">i</text>
<rect x="80.8" y="54.9" width="234.8" height="19.6" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3" />
<text x="44" y="94.4" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">sum</text>
<rect x="100" y="81" width="225.2" height="19.6" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3" />
<text x="44" y="120.5" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">k</text>
<rect x="119.1" y="107.1" width="225.2" height="19.6" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3" />
<text x="44" y="146.7" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">bias</text>
<rect x="138.3" y="133.2" width="186.9" height="19.6" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3" />
<text x="44" y="172.8" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">c</text>
<rect x="176.7" y="159.4" width="14.2" height="19.6" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3" />
<text x="44" y="198.9" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">t</text>
<rect x="215" y="185.5" width="14.2" height="19.6" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3" />
<text x="44" y="225" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">sum2</text>
<rect x="234.2" y="211.6" width="14.2" height="19.6" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3" />
<text x="44" y="251.2" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">i2</text>
<rect x="272.6" y="237.7" width="14.2" height="19.6" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3" />
<text x="44" y="277.3" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">r</text>
<rect x="330.1" y="263.9" width="33.4" height="19.6" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3" />
<path d="M61.8 20.9 L61.8 290" fill="none" stroke="var(--acc)" stroke-width="2" />
<rect x="8" y="300" width="356" height="46" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="327.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">position 1 · free: R2 R3 R4 R5</text>
</svg>
:::
:::step "By position 9 the values n, i, sum, k and bias hold all five registers."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Linear scan sweep, step 2">
<path d="M70 18 L70 216" fill="none" stroke="var(--line)" stroke-width="0.6"/>
<text x="70" y="13" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">0</text>
<path d="M153 18 L153 216" fill="none" stroke="var(--line)" stroke-width="0.6"/>
<text x="153" y="13" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">5</text>
<path d="M236 18 L236 216" fill="none" stroke="var(--line)" stroke-width="0.6"/>
<text x="236" y="13" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">10</text>
<path d="M319 18 L319 216" fill="none" stroke="var(--line)" stroke-width="0.6"/>
<text x="319" y="13" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">15</text>
<path d="M402 18 L402 216" fill="none" stroke="var(--line)" stroke-width="0.6"/>
<text x="402" y="13" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">20</text>
<path d="M485 18 L485 216" fill="none" stroke="var(--line)" stroke-width="0.6"/>
<text x="485" y="13" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">25</text>
<path d="M568 18 L568 216" fill="none" stroke="var(--line)" stroke-width="0.6"/>
<text x="568" y="13" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">30</text>
<text x="58" y="33" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">n</text>
<rect x="86.6" y="22" width="439.6" height="15" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6"/>
<text x="306.4" y="33" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10" font-weight="700">R1</text>
<text x="58" y="53" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">i</text>
<rect x="119.8" y="42" width="406.4" height="15" rx="4" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6"/>
<text x="335" y="53" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="10" font-weight="700">R2</text>
<text x="58" y="73" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">sum</text>
<rect x="153" y="62" width="389.8" height="15" rx="4" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.6"/>
<text x="270" y="73" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="10" font-weight="700">R3</text>
<text x="58" y="93" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">k</text>
<rect x="186.2" y="82" width="389.8" height="15" rx="4" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.6"/>
<text x="381.1" y="93" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="10" font-weight="700">R4</text>
<text x="58" y="113" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">bias</text>
<rect x="219.4" y="102" width="323.4" height="15" rx="4" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.6"/>
<text x="381.1" y="113" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="10" font-weight="700">R5</text>
<text x="58" y="133" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">c</text>
<rect x="285.8" y="122" width="24.6" height="15" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3"/>
<text x="58" y="153" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">t</text>
<rect x="352.2" y="142" width="24.6" height="15" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3"/>
<text x="58" y="173" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">sum2</text>
<rect x="385.4" y="162" width="24.6" height="15" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3"/>
<text x="58" y="193" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">i2</text>
<rect x="451.8" y="182" width="24.6" height="15" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3"/>
<text x="58" y="213" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">r</text>
<rect x="551.4" y="202" width="57.8" height="15" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3"/>
<path d="M219 16 L219 222" fill="none" stroke="var(--acc)" stroke-width="2"/>
<rect x="14" y="228" width="612" height="26" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="245" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">position 9 · free: none</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 356" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Linear scan sweep, step 2">
<path d="M52 23.5 L52 282.2" fill="none" stroke="var(--line)" stroke-width="0.6" />
<text x="52" y="17" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">0</text>
<path d="M100 23.5 L100 282.2" fill="none" stroke="var(--line)" stroke-width="0.6" />
<text x="100" y="17" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">5</text>
<path d="M147.9 23.5 L147.9 282.2" fill="none" stroke="var(--line)" stroke-width="0.6" />
<text x="147.9" y="17" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">10</text>
<path d="M195.9 23.5 L195.9 282.2" fill="none" stroke="var(--line)" stroke-width="0.6" />
<text x="195.9" y="17" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">15</text>
<path d="M243.8 23.5 L243.8 282.2" fill="none" stroke="var(--line)" stroke-width="0.6" />
<text x="243.8" y="17" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">20</text>
<path d="M291.8 23.5 L291.8 282.2" fill="none" stroke="var(--line)" stroke-width="0.6" />
<text x="291.8" y="17" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">25</text>
<path d="M339.7 23.5 L339.7 282.2" fill="none" stroke="var(--line)" stroke-width="0.6" />
<text x="338" y="17" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">30</text>
<text x="44" y="42.1" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">n</text>
<rect x="61.6" y="28.7" width="254" height="19.6" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6" />
<text x="188.6" y="43.1" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">R1</text>
<text x="44" y="68.3" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">i</text>
<rect x="80.8" y="54.9" width="234.8" height="19.6" rx="4" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6" />
<text x="196" y="68.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">R2</text>
<text x="44" y="94.4" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">sum</text>
<rect x="100" y="81" width="225.2" height="19.6" rx="4" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.6" />
<text x="167.6" y="95.3" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="13" font-weight="700">R3</text>
<text x="44" y="120.5" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">k</text>
<rect x="119.1" y="107.1" width="225.2" height="19.6" rx="4" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.6" />
<text x="147" y="120.7" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="13" font-weight="700">R4</text>
<text x="44" y="146.7" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">bias</text>
<rect x="138.3" y="133.2" width="186.9" height="19.6" rx="4" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.6" />
<text x="231.7" y="147.6" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13" font-weight="700">R5</text>
<text x="44" y="172.8" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">c</text>
<rect x="176.7" y="159.4" width="14.2" height="19.6" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3" />
<text x="44" y="198.9" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">t</text>
<rect x="215" y="185.5" width="14.2" height="19.6" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3" />
<text x="44" y="225" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">sum2</text>
<rect x="234.2" y="211.6" width="14.2" height="19.6" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3" />
<text x="44" y="251.2" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">i2</text>
<rect x="272.6" y="237.7" width="14.2" height="19.6" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3" />
<text x="44" y="277.3" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">r</text>
<rect x="330.1" y="263.9" width="33.4" height="19.6" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3" />
<path d="M138.1 20.9 L138.1 290" fill="none" stroke="var(--acc)" stroke-width="2" />
<rect x="8" y="300" width="356" height="46" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="327.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">position 9 · free: none</text>
</svg>
:::
:::step "c starts and nothing is free. The furthest end belongs to k (30), so k is spilled, although the loop reads it every time."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Linear scan sweep, step 3">
<path d="M70 18 L70 216" fill="none" stroke="var(--line)" stroke-width="0.6"/>
<text x="70" y="13" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">0</text>
<path d="M153 18 L153 216" fill="none" stroke="var(--line)" stroke-width="0.6"/>
<text x="153" y="13" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">5</text>
<path d="M236 18 L236 216" fill="none" stroke="var(--line)" stroke-width="0.6"/>
<text x="236" y="13" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">10</text>
<path d="M319 18 L319 216" fill="none" stroke="var(--line)" stroke-width="0.6"/>
<text x="319" y="13" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">15</text>
<path d="M402 18 L402 216" fill="none" stroke="var(--line)" stroke-width="0.6"/>
<text x="402" y="13" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">20</text>
<path d="M485 18 L485 216" fill="none" stroke="var(--line)" stroke-width="0.6"/>
<text x="485" y="13" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">25</text>
<path d="M568 18 L568 216" fill="none" stroke="var(--line)" stroke-width="0.6"/>
<text x="568" y="13" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">30</text>
<text x="58" y="33" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">n</text>
<rect x="86.6" y="22" width="439.6" height="15" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6"/>
<text x="306.4" y="33" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10" font-weight="700">R1</text>
<text x="58" y="53" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">i</text>
<rect x="119.8" y="42" width="406.4" height="15" rx="4" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6"/>
<text x="335" y="53" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="10" font-weight="700">R2</text>
<text x="58" y="73" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">sum</text>
<rect x="153" y="62" width="389.8" height="15" rx="4" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.6"/>
<text x="270" y="73" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="10" font-weight="700">R3</text>
<text x="58" y="93" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">k</text>
<rect x="186.2" y="82" width="389.8" height="15" rx="4" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.8" stroke-dasharray="5 3"/>
<text x="381.1" y="93" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="10" font-weight="700">memory</text>
<text x="58" y="113" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">bias</text>
<rect x="219.4" y="102" width="323.4" height="15" rx="4" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.6"/>
<text x="381.1" y="113" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="10" font-weight="700">R5</text>
<text x="58" y="133" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">c</text>
<rect x="285.8" y="122" width="24.6" height="15" rx="4" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.6"/>
<text x="326" y="133" text-anchor="start" fill="var(--vio)" font-family="var(--mono)" font-size="10" font-weight="700">R4</text>
<text x="58" y="153" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">t</text>
<rect x="352.2" y="142" width="24.6" height="15" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3"/>
<text x="58" y="173" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">sum2</text>
<rect x="385.4" y="162" width="24.6" height="15" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3"/>
<text x="58" y="193" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">i2</text>
<rect x="451.8" y="182" width="24.6" height="15" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3"/>
<text x="58" y="213" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">r</text>
<rect x="551.4" y="202" width="57.8" height="15" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3"/>
<path d="M286 16 L286 222" fill="none" stroke="var(--acc)" stroke-width="2"/>
<rect x="14" y="228" width="612" height="26" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="245" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">position 13 · evict k (ends at 30), c takes R4</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 356" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Linear scan sweep, step 3">
<path d="M52 23.5 L52 282.2" fill="none" stroke="var(--line)" stroke-width="0.6" />
<text x="52" y="17" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">0</text>
<path d="M100 23.5 L100 282.2" fill="none" stroke="var(--line)" stroke-width="0.6" />
<text x="100" y="17" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">5</text>
<path d="M147.9 23.5 L147.9 282.2" fill="none" stroke="var(--line)" stroke-width="0.6" />
<text x="147.9" y="17" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">10</text>
<path d="M195.9 23.5 L195.9 282.2" fill="none" stroke="var(--line)" stroke-width="0.6" />
<text x="195.9" y="17" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">15</text>
<path d="M243.8 23.5 L243.8 282.2" fill="none" stroke="var(--line)" stroke-width="0.6" />
<text x="243.8" y="17" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">20</text>
<path d="M291.8 23.5 L291.8 282.2" fill="none" stroke="var(--line)" stroke-width="0.6" />
<text x="291.8" y="17" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">25</text>
<path d="M339.7 23.5 L339.7 282.2" fill="none" stroke="var(--line)" stroke-width="0.6" />
<text x="338" y="17" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">30</text>
<text x="44" y="42.1" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">n</text>
<rect x="61.6" y="28.7" width="254" height="19.6" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6" />
<text x="188.6" y="43.1" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">R1</text>
<text x="44" y="68.3" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">i</text>
<rect x="80.8" y="54.9" width="234.8" height="19.6" rx="4" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6" />
<text x="196" y="68.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">R2</text>
<text x="44" y="94.4" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">sum</text>
<rect x="100" y="81" width="225.2" height="19.6" rx="4" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.6" />
<text x="167.6" y="95.3" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="13" font-weight="700">R3</text>
<text x="44" y="120.5" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">k</text>
<rect x="119.1" y="107.1" width="225.2" height="19.6" rx="4" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.8" stroke-dasharray="5 3" />
<text x="147" y="120.7" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13" font-weight="700">memory</text>
<text x="44" y="146.7" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">bias</text>
<rect x="138.3" y="133.2" width="186.9" height="19.6" rx="4" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.6" />
<text x="231.7" y="147.6" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13" font-weight="700">R5</text>
<text x="44" y="172.8" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">c</text>
<rect x="176.7" y="159.4" width="14.2" height="19.6" rx="4" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.6" />
<text x="199.9" y="173.7" fill="var(--vio)" font-family="var(--mono)" font-size="13" font-weight="700">R4</text>
<text x="44" y="198.9" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">t</text>
<rect x="215" y="185.5" width="14.2" height="19.6" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3" />
<text x="44" y="225" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">sum2</text>
<rect x="234.2" y="211.6" width="14.2" height="19.6" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3" />
<text x="44" y="251.2" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">i2</text>
<rect x="272.6" y="237.7" width="14.2" height="19.6" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3" />
<text x="44" y="277.3" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">r</text>
<rect x="330.1" y="263.9" width="33.4" height="19.6" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3" />
<path d="M176.8 20.9 L176.8 290" fill="none" stroke="var(--acc)" stroke-width="2" />
<rect x="8" y="300" width="356" height="46" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="318.7" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">position 13 · evict k</text>
<text x="186" y="336.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">(ends at 30), c takes R4</text>
</svg>
:::
:::step "c ended at 14, so its register is free again and t takes it."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Linear scan sweep, step 4">
<path d="M70 18 L70 216" fill="none" stroke="var(--line)" stroke-width="0.6"/>
<text x="70" y="13" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">0</text>
<path d="M153 18 L153 216" fill="none" stroke="var(--line)" stroke-width="0.6"/>
<text x="153" y="13" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">5</text>
<path d="M236 18 L236 216" fill="none" stroke="var(--line)" stroke-width="0.6"/>
<text x="236" y="13" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">10</text>
<path d="M319 18 L319 216" fill="none" stroke="var(--line)" stroke-width="0.6"/>
<text x="319" y="13" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">15</text>
<path d="M402 18 L402 216" fill="none" stroke="var(--line)" stroke-width="0.6"/>
<text x="402" y="13" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">20</text>
<path d="M485 18 L485 216" fill="none" stroke="var(--line)" stroke-width="0.6"/>
<text x="485" y="13" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">25</text>
<path d="M568 18 L568 216" fill="none" stroke="var(--line)" stroke-width="0.6"/>
<text x="568" y="13" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">30</text>
<text x="58" y="33" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">n</text>
<rect x="86.6" y="22" width="439.6" height="15" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6"/>
<text x="306.4" y="33" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10" font-weight="700">R1</text>
<text x="58" y="53" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">i</text>
<rect x="119.8" y="42" width="406.4" height="15" rx="4" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6"/>
<text x="335" y="53" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="10" font-weight="700">R2</text>
<text x="58" y="73" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">sum</text>
<rect x="153" y="62" width="389.8" height="15" rx="4" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.6"/>
<text x="270" y="73" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="10" font-weight="700">R3</text>
<text x="58" y="93" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">k</text>
<rect x="186.2" y="82" width="389.8" height="15" rx="4" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.8" stroke-dasharray="5 3"/>
<text x="381.1" y="93" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="10" font-weight="700">memory</text>
<text x="58" y="113" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">bias</text>
<rect x="219.4" y="102" width="323.4" height="15" rx="4" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.6"/>
<text x="381.1" y="113" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="10" font-weight="700">R5</text>
<text x="58" y="133" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">c</text>
<rect x="285.8" y="122" width="24.6" height="15" rx="4" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.6"/>
<text x="326" y="133" text-anchor="start" fill="var(--vio)" font-family="var(--mono)" font-size="10" font-weight="700">R4</text>
<text x="58" y="153" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">t</text>
<rect x="352.2" y="142" width="24.6" height="15" rx="4" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.6"/>
<text x="380.8" y="153" text-anchor="start" fill="var(--vio)" font-family="var(--mono)" font-size="10" font-weight="700">R4</text>
<text x="58" y="173" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">sum2</text>
<rect x="385.4" y="162" width="24.6" height="15" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3"/>
<text x="58" y="193" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">i2</text>
<rect x="451.8" y="182" width="24.6" height="15" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3"/>
<text x="58" y="213" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">r</text>
<rect x="551.4" y="202" width="57.8" height="15" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3"/>
<path d="M352 16 L352 222" fill="none" stroke="var(--acc)" stroke-width="2"/>
<rect x="14" y="228" width="612" height="26" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="245" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">position 17 · c ended at 14, t takes R4</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 356" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Linear scan sweep, step 4">
<path d="M52 23.5 L52 282.2" fill="none" stroke="var(--line)" stroke-width="0.6" />
<text x="52" y="17" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">0</text>
<path d="M100 23.5 L100 282.2" fill="none" stroke="var(--line)" stroke-width="0.6" />
<text x="100" y="17" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">5</text>
<path d="M147.9 23.5 L147.9 282.2" fill="none" stroke="var(--line)" stroke-width="0.6" />
<text x="147.9" y="17" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">10</text>
<path d="M195.9 23.5 L195.9 282.2" fill="none" stroke="var(--line)" stroke-width="0.6" />
<text x="195.9" y="17" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">15</text>
<path d="M243.8 23.5 L243.8 282.2" fill="none" stroke="var(--line)" stroke-width="0.6" />
<text x="243.8" y="17" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">20</text>
<path d="M291.8 23.5 L291.8 282.2" fill="none" stroke="var(--line)" stroke-width="0.6" />
<text x="291.8" y="17" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">25</text>
<path d="M339.7 23.5 L339.7 282.2" fill="none" stroke="var(--line)" stroke-width="0.6" />
<text x="338" y="17" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">30</text>
<text x="44" y="42.1" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">n</text>
<rect x="61.6" y="28.7" width="254" height="19.6" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6" />
<text x="188.6" y="43.1" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">R1</text>
<text x="44" y="68.3" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">i</text>
<rect x="80.8" y="54.9" width="234.8" height="19.6" rx="4" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6" />
<text x="196" y="68.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">R2</text>
<text x="44" y="94.4" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">sum</text>
<rect x="100" y="81" width="225.2" height="19.6" rx="4" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.6" />
<text x="167.6" y="95.3" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="13" font-weight="700">R3</text>
<text x="44" y="120.5" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">k</text>
<rect x="119.1" y="107.1" width="225.2" height="19.6" rx="4" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.8" stroke-dasharray="5 3" />
<text x="147" y="120.7" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13" font-weight="700">memory</text>
<text x="44" y="146.7" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">bias</text>
<rect x="138.3" y="133.2" width="186.9" height="19.6" rx="4" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.6" />
<text x="231.7" y="147.6" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13" font-weight="700">R5</text>
<text x="44" y="172.8" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">c</text>
<rect x="176.7" y="159.4" width="14.2" height="19.6" rx="4" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.6" />
<text x="199.9" y="173.7" fill="var(--vio)" font-family="var(--mono)" font-size="13" font-weight="700">R4</text>
<text x="44" y="198.9" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">t</text>
<rect x="215" y="185.5" width="14.2" height="19.6" rx="4" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.6" />
<text x="231.6" y="199.8" fill="var(--vio)" font-family="var(--mono)" font-size="13" font-weight="700">R4</text>
<text x="44" y="225" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">sum2</text>
<rect x="234.2" y="211.6" width="14.2" height="19.6" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3" />
<text x="44" y="251.2" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">i2</text>
<rect x="272.6" y="237.7" width="14.2" height="19.6" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3" />
<text x="44" y="277.3" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">r</text>
<rect x="330.1" y="263.9" width="33.4" height="19.6" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3" />
<path d="M214.9 20.9 L214.9 290" fill="none" stroke="var(--acc)" stroke-width="2" />
<rect x="8" y="300" width="356" height="46" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="327.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">position 17 · c ended at 14, t takes R4</text>
</svg>
:::
:::step "sum2 and i2 are short and pass the same register along."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Linear scan sweep, step 5">
<path d="M70 18 L70 216" fill="none" stroke="var(--line)" stroke-width="0.6"/>
<text x="70" y="13" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">0</text>
<path d="M153 18 L153 216" fill="none" stroke="var(--line)" stroke-width="0.6"/>
<text x="153" y="13" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">5</text>
<path d="M236 18 L236 216" fill="none" stroke="var(--line)" stroke-width="0.6"/>
<text x="236" y="13" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">10</text>
<path d="M319 18 L319 216" fill="none" stroke="var(--line)" stroke-width="0.6"/>
<text x="319" y="13" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">15</text>
<path d="M402 18 L402 216" fill="none" stroke="var(--line)" stroke-width="0.6"/>
<text x="402" y="13" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">20</text>
<path d="M485 18 L485 216" fill="none" stroke="var(--line)" stroke-width="0.6"/>
<text x="485" y="13" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">25</text>
<path d="M568 18 L568 216" fill="none" stroke="var(--line)" stroke-width="0.6"/>
<text x="568" y="13" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">30</text>
<text x="58" y="33" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">n</text>
<rect x="86.6" y="22" width="439.6" height="15" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6"/>
<text x="306.4" y="33" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10" font-weight="700">R1</text>
<text x="58" y="53" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">i</text>
<rect x="119.8" y="42" width="406.4" height="15" rx="4" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6"/>
<text x="335" y="53" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="10" font-weight="700">R2</text>
<text x="58" y="73" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">sum</text>
<rect x="153" y="62" width="389.8" height="15" rx="4" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.6"/>
<text x="270" y="73" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="10" font-weight="700">R3</text>
<text x="58" y="93" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">k</text>
<rect x="186.2" y="82" width="389.8" height="15" rx="4" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.8" stroke-dasharray="5 3"/>
<text x="381.1" y="93" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="10" font-weight="700">memory</text>
<text x="58" y="113" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">bias</text>
<rect x="219.4" y="102" width="323.4" height="15" rx="4" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.6"/>
<text x="381.1" y="113" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="10" font-weight="700">R5</text>
<text x="58" y="133" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">c</text>
<rect x="285.8" y="122" width="24.6" height="15" rx="4" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.6"/>
<text x="326" y="133" text-anchor="start" fill="var(--vio)" font-family="var(--mono)" font-size="10" font-weight="700">R4</text>
<text x="58" y="153" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">t</text>
<rect x="352.2" y="142" width="24.6" height="15" rx="4" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.6"/>
<text x="380.8" y="153" text-anchor="start" fill="var(--vio)" font-family="var(--mono)" font-size="10" font-weight="700">R4</text>
<text x="58" y="173" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">sum2</text>
<rect x="385.4" y="162" width="24.6" height="15" rx="4" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.6"/>
<text x="414" y="173" text-anchor="start" fill="var(--vio)" font-family="var(--mono)" font-size="10" font-weight="700">R4</text>
<text x="58" y="193" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">i2</text>
<rect x="451.8" y="182" width="24.6" height="15" rx="4" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.6"/>
<text x="491" y="193" text-anchor="start" fill="var(--vio)" font-family="var(--mono)" font-size="10" font-weight="700">R4</text>
<text x="58" y="213" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">r</text>
<rect x="551.4" y="202" width="57.8" height="15" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3"/>
<path d="M452 16 L452 222" fill="none" stroke="var(--acc)" stroke-width="2"/>
<rect x="14" y="228" width="612" height="26" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="245" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">position 23 · sum2 then i2 reuse R4</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 356" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Linear scan sweep, step 5">
<path d="M52 23.5 L52 282.2" fill="none" stroke="var(--line)" stroke-width="0.6" />
<text x="52" y="17" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">0</text>
<path d="M100 23.5 L100 282.2" fill="none" stroke="var(--line)" stroke-width="0.6" />
<text x="100" y="17" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">5</text>
<path d="M147.9 23.5 L147.9 282.2" fill="none" stroke="var(--line)" stroke-width="0.6" />
<text x="147.9" y="17" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">10</text>
<path d="M195.9 23.5 L195.9 282.2" fill="none" stroke="var(--line)" stroke-width="0.6" />
<text x="195.9" y="17" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">15</text>
<path d="M243.8 23.5 L243.8 282.2" fill="none" stroke="var(--line)" stroke-width="0.6" />
<text x="243.8" y="17" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">20</text>
<path d="M291.8 23.5 L291.8 282.2" fill="none" stroke="var(--line)" stroke-width="0.6" />
<text x="291.8" y="17" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">25</text>
<path d="M339.7 23.5 L339.7 282.2" fill="none" stroke="var(--line)" stroke-width="0.6" />
<text x="338" y="17" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">30</text>
<text x="44" y="42.1" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">n</text>
<rect x="61.6" y="28.7" width="254" height="19.6" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6" />
<text x="188.6" y="43.1" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">R1</text>
<text x="44" y="68.3" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">i</text>
<rect x="80.8" y="54.9" width="234.8" height="19.6" rx="4" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6" />
<text x="196" y="68.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">R2</text>
<text x="44" y="94.4" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">sum</text>
<rect x="100" y="81" width="225.2" height="19.6" rx="4" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.6" />
<text x="167.6" y="95.3" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="13" font-weight="700">R3</text>
<text x="44" y="120.5" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">k</text>
<rect x="119.1" y="107.1" width="225.2" height="19.6" rx="4" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.8" stroke-dasharray="5 3" />
<text x="147" y="120.7" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13" font-weight="700">memory</text>
<text x="44" y="146.7" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">bias</text>
<rect x="138.3" y="133.2" width="186.9" height="19.6" rx="4" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.6" />
<text x="231.7" y="147.6" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13" font-weight="700">R5</text>
<text x="44" y="172.8" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">c</text>
<rect x="176.7" y="159.4" width="14.2" height="19.6" rx="4" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.6" />
<text x="199.9" y="173.7" fill="var(--vio)" font-family="var(--mono)" font-size="13" font-weight="700">R4</text>
<text x="44" y="198.9" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">t</text>
<rect x="215" y="185.5" width="14.2" height="19.6" rx="4" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.6" />
<text x="231.6" y="199.8" fill="var(--vio)" font-family="var(--mono)" font-size="13" font-weight="700">R4</text>
<text x="44" y="225" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">sum2</text>
<rect x="234.2" y="211.6" width="14.2" height="19.6" rx="4" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.6" />
<text x="250.8" y="226" fill="var(--vio)" font-family="var(--mono)" font-size="13" font-weight="700">R4</text>
<text x="44" y="251.2" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">i2</text>
<rect x="272.6" y="237.7" width="14.2" height="19.6" rx="4" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.6" />
<text x="295.2" y="252.1" fill="var(--vio)" font-family="var(--mono)" font-size="13" font-weight="700">R4</text>
<text x="44" y="277.3" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">r</text>
<rect x="330.1" y="263.9" width="33.4" height="19.6" rx="4" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 3" />
<path d="M272.7 20.9 L272.7 290" fill="none" stroke="var(--acc)" stroke-width="2" />
<rect x="8" y="300" width="356" height="46" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="327.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">position 23 · sum2 then i2 reuse R4</text>
</svg>
:::
:::step "r starts after the long intervals have ended. One value was spilled: k. bias, which the loop never touches, kept its register."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Linear scan sweep, step 6">
<path d="M70 18 L70 216" fill="none" stroke="var(--line)" stroke-width="0.6"/>
<text x="70" y="13" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">0</text>
<path d="M153 18 L153 216" fill="none" stroke="var(--line)" stroke-width="0.6"/>
<text x="153" y="13" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">5</text>
<path d="M236 18 L236 216" fill="none" stroke="var(--line)" stroke-width="0.6"/>
<text x="236" y="13" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">10</text>
<path d="M319 18 L319 216" fill="none" stroke="var(--line)" stroke-width="0.6"/>
<text x="319" y="13" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">15</text>
<path d="M402 18 L402 216" fill="none" stroke="var(--line)" stroke-width="0.6"/>
<text x="402" y="13" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">20</text>
<path d="M485 18 L485 216" fill="none" stroke="var(--line)" stroke-width="0.6"/>
<text x="485" y="13" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">25</text>
<path d="M568 18 L568 216" fill="none" stroke="var(--line)" stroke-width="0.6"/>
<text x="568" y="13" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">30</text>
<text x="58" y="33" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">n</text>
<rect x="86.6" y="22" width="439.6" height="15" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6"/>
<text x="306.4" y="33" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10" font-weight="700">R1</text>
<text x="58" y="53" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">i</text>
<rect x="119.8" y="42" width="406.4" height="15" rx="4" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6"/>
<text x="335" y="53" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="10" font-weight="700">R2</text>
<text x="58" y="73" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">sum</text>
<rect x="153" y="62" width="389.8" height="15" rx="4" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.6"/>
<text x="270" y="73" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="10" font-weight="700">R3</text>
<text x="58" y="93" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">k</text>
<rect x="186.2" y="82" width="389.8" height="15" rx="4" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.8" stroke-dasharray="5 3"/>
<text x="381.1" y="93" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="10" font-weight="700">memory</text>
<text x="58" y="113" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">bias</text>
<rect x="219.4" y="102" width="323.4" height="15" rx="4" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.6"/>
<text x="381.1" y="113" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="10" font-weight="700">R5</text>
<text x="58" y="133" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">c</text>
<rect x="285.8" y="122" width="24.6" height="15" rx="4" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.6"/>
<text x="326" y="133" text-anchor="start" fill="var(--vio)" font-family="var(--mono)" font-size="10" font-weight="700">R4</text>
<text x="58" y="153" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">t</text>
<rect x="352.2" y="142" width="24.6" height="15" rx="4" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.6"/>
<text x="380.8" y="153" text-anchor="start" fill="var(--vio)" font-family="var(--mono)" font-size="10" font-weight="700">R4</text>
<text x="58" y="173" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">sum2</text>
<rect x="385.4" y="162" width="24.6" height="15" rx="4" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.6"/>
<text x="414" y="173" text-anchor="start" fill="var(--vio)" font-family="var(--mono)" font-size="10" font-weight="700">R4</text>
<text x="58" y="193" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">i2</text>
<rect x="451.8" y="182" width="24.6" height="15" rx="4" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.6"/>
<text x="491" y="193" text-anchor="start" fill="var(--vio)" font-family="var(--mono)" font-size="10" font-weight="700">R4</text>
<text x="58" y="213" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">r</text>
<rect x="551.4" y="202" width="57.8" height="15" rx="4" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.6"/>
<text x="580.3" y="213" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="10" font-weight="700">R4</text>
<path d="M551 16 L551 222" fill="none" stroke="var(--acc)" stroke-width="2"/>
<rect x="14" y="228" width="612" height="26" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="245" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11.5" font-weight="400">position 29 · done: k spilled, rewrite and scan again</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 356" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Linear scan sweep, step 6">
<path d="M52 23.5 L52 282.2" fill="none" stroke="var(--line)" stroke-width="0.6" />
<text x="52" y="17" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">0</text>
<path d="M100 23.5 L100 282.2" fill="none" stroke="var(--line)" stroke-width="0.6" />
<text x="100" y="17" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">5</text>
<path d="M147.9 23.5 L147.9 282.2" fill="none" stroke="var(--line)" stroke-width="0.6" />
<text x="147.9" y="17" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">10</text>
<path d="M195.9 23.5 L195.9 282.2" fill="none" stroke="var(--line)" stroke-width="0.6" />
<text x="195.9" y="17" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">15</text>
<path d="M243.8 23.5 L243.8 282.2" fill="none" stroke="var(--line)" stroke-width="0.6" />
<text x="243.8" y="17" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">20</text>
<path d="M291.8 23.5 L291.8 282.2" fill="none" stroke="var(--line)" stroke-width="0.6" />
<text x="291.8" y="17" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">25</text>
<path d="M339.7 23.5 L339.7 282.2" fill="none" stroke="var(--line)" stroke-width="0.6" />
<text x="338" y="17" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">30</text>
<text x="44" y="42.1" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">n</text>
<rect x="61.6" y="28.7" width="254" height="19.6" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6" />
<text x="188.6" y="43.1" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">R1</text>
<text x="44" y="68.3" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">i</text>
<rect x="80.8" y="54.9" width="234.8" height="19.6" rx="4" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6" />
<text x="196" y="68.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">R2</text>
<text x="44" y="94.4" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">sum</text>
<rect x="100" y="81" width="225.2" height="19.6" rx="4" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.6" />
<text x="167.6" y="95.3" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="13" font-weight="700">R3</text>
<text x="44" y="120.5" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">k</text>
<rect x="119.1" y="107.1" width="225.2" height="19.6" rx="4" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.8" stroke-dasharray="5 3" />
<text x="147" y="120.7" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13" font-weight="700">memory</text>
<text x="44" y="146.7" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">bias</text>
<rect x="138.3" y="133.2" width="186.9" height="19.6" rx="4" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.6" />
<text x="231.7" y="147.6" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13" font-weight="700">R5</text>
<text x="44" y="172.8" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">c</text>
<rect x="176.7" y="159.4" width="14.2" height="19.6" rx="4" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.6" />
<text x="199.9" y="173.7" fill="var(--vio)" font-family="var(--mono)" font-size="13" font-weight="700">R4</text>
<text x="44" y="198.9" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">t</text>
<rect x="215" y="185.5" width="14.2" height="19.6" rx="4" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.6" />
<text x="231.6" y="199.8" fill="var(--vio)" font-family="var(--mono)" font-size="13" font-weight="700">R4</text>
<text x="44" y="225" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">sum2</text>
<rect x="234.2" y="211.6" width="14.2" height="19.6" rx="4" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.6" />
<text x="250.8" y="226" fill="var(--vio)" font-family="var(--mono)" font-size="13" font-weight="700">R4</text>
<text x="44" y="251.2" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">i2</text>
<rect x="272.6" y="237.7" width="14.2" height="19.6" rx="4" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.6" />
<text x="295.2" y="252.1" fill="var(--vio)" font-family="var(--mono)" font-size="13" font-weight="700">R4</text>
<text x="44" y="277.3" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">r</text>
<rect x="330.1" y="263.9" width="33.4" height="19.6" rx="4" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.6" />
<text x="346.8" y="278.2" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="13" font-weight="700">R4</text>
<path d="M329.9 20.9 L329.9 290" fill="none" stroke="var(--acc)" stroke-width="2" />
<rect x="8" y="300" width="356" height="46" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="318.7" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">position 29 · done: k spilled,</text>
<text x="186" y="336.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">rewrite and scan again</text>
</svg>
:::
:::

:::callout danger "The wrong victim"
Two positions of interval length decided it. `k` ends at 30 and `bias` at 28, and nothing in the rule asks how often either one is read.
:::

:::quote
The end of an interval is not its next use.
:::

The "furthest end" rule is borrowed from Belady's optimal page replacement, which evicts what will be needed furthest in the future. But an interval's end is not its next use. `k` is needed again in one instruction. Its end is far away only because of one read after the loop.

The single interval is also pessimistic. If a value is dead for a stretch in the middle, say a value used only in the `else` arm while the `then` arm is laid out between its definition and that use, the interval still covers the hole and blocks a register for nothing. And because intervals depend on block order, a different layout can give a different allocation.

```rust filename="regalloc.rs"
// ---------- linear scan ----------

/// One `(start, end, vreg)` per value, with no holes, over the blocks in layout order.
fn intervals(f: &Func) -> Vec<(usize, usize, V)> {
    let mut range = vec![(usize::MAX, 0); f.vregs];
    let mut touch = |v: V, at: usize| {
        range[v] = (range[v].0.min(at), range[v].1.max(at));
    };
    let mut at = 0;
    for (block, out) in f.blocks.iter().zip(live_out(f)) {
        let first = at;
        for i in &block.insts {
            for &s in &i.src { touch(s, at); }          // reads happen at even positions,
            if let Some(d) = i.dst { touch(d, at + 1); } // writes at odd ones
            at += 2;
        }
        if let Some(v) = block.term.uses() { touch(v, at); }
        for &v in &out { touch(v, at + 1); }
        // A value live into the block is live from its first position.
        let mut live = out;
        live.extend(block.term.uses());
        for i in block.insts.iter().rev() {
            if let Some(d) = i.dst { live.remove(&d); }
            live.extend(i.src.iter().copied());
        }
        for &v in &live { touch(v, first); }
        at += 2;
    }
    let mut list: Vec<_> = range.iter().enumerate()
        .filter(|(_, r)| r.0 != usize::MAX)
        .map(|(v, r)| (r.0, r.1, v))
        .collect();
    list.sort();
    list
}

fn scan(f: &Func, k: usize) -> Result<Vec<usize>, Vec<V>> {
    let mut colours = vec![usize::MAX; f.vregs];
    let mut free: Vec<usize> = (0..k).rev().collect();
    let mut active: Vec<(usize, V)> = Vec::new(); // (end, vreg)
    let mut spilled = Vec::new();
    for (start, end, v) in intervals(f) {
        active.retain(|&(e, old)| {
            if e < start { free.push(colours[old]); }
            e >= start
        });
        if let Some(c) = free.pop() {
            colours[v] = c;
            active.push((end, v));
            continue;
        }
        // No register left: evict whichever candidate stays live the longest.
        let longest = active.iter().enumerate()
            .filter(|(_, a)| !f.temps.contains(&a.1))
            .max_by_key(|(_, a)| a.0)
            .map(|(n, a)| (n, *a));
        match longest {
            Some((n, (e, old))) if e > end || f.temps.contains(&v) => {
                colours[v] = colours[old];
                spilled.push(old);
                active[n] = (end, v);
            }
            _ => spilled.push(v),
        }
    }
    if spilled.is_empty() { Ok(colours) } else { Err(spilled) }
}

fn allocate_by_linear_scan(mut f: Func, k: usize) -> Func {
    loop {
        match scan(&f, k) {
            Ok(colours) => { f.assign(&colours); return f; }
            Err(victims) => spill(&mut f, &victims),
        }
    }
}
```

:::section the referee has the last word
:::

## Running it

```rust filename="regalloc.rs"
// ---------- the example ----------

fn example() -> Func {
    let inst = |op, dst: V, src: &[V]| Inst { op, dst: Some(dst), src: src.to_vec() };
    let [n, i, sum, k, bias, c, t, sum2, i2, r] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    let entry = Block {
        insts: vec![
            inst(Op::Const(1000), n, &[]),
            inst(Op::Const(0), i, &[]),
            inst(Op::Const(0), sum, &[]),
            inst(Op::Const(3), k, &[]),
            inst(Op::Const(7), bias, &[]),
        ],
        term: Term::Jump(1),
        depth: 0,
    };
    let header = Block {
        insts: vec![inst(Op::Less, c, &[i, n])],
        term: Term::Branch(c, 2, 3),
        depth: 1,
    };
    let body = Block {
        insts: vec![
            inst(Op::Mul, t, &[i, k]),
            inst(Op::Add, sum2, &[sum, t]),
            inst(Op::Mov, sum, &[sum2]),
            inst(Op::AddImm(1), i2, &[i]),
            inst(Op::Mov, i, &[i2]),
        ],
        term: Term::Jump(1),
        depth: 1,
    };
    let exit = Block {
        insts: vec![inst(Op::Add, r, &[sum, bias]), inst(Op::Mul, r, &[r, k])],
        term: Term::Ret(r),
        depth: 0,
    };
    Func { blocks: vec![entry, header, body, exit], vregs: 10, slots: 0, temps: Set::new() }
}

fn graph(n: usize, edges: &[(V, V)]) -> Vec<Set> {
    let mut g = vec![Set::new(); n];
    for &(a, b) in edges { g[a].insert(b); g[b].insert(a); }
    g
}

fn main() {
    let f = example();
    let expected = run(&f, f.vregs).0;
    println!("unallocated: result {expected}");
    for k in [6, 5, 4, 3, 2] {
        let gc = allocate_by_colouring(f.clone(), k);
        let ls = allocate_by_linear_scan(f.clone(), k);
        let ((a, gc_traffic), (b, ls_traffic)) = (run(&gc, k), run(&ls, k));
        assert_eq!((a, b), (expected, expected), "bad allocation with {k} registers");
        println!("{k} registers: spill loads+stores executed: colouring {gc_traffic}, linear scan {ls_traffic}");
    }

    // A four-cycle: every node has degree 2, yet two colours are enough.
    let square = graph(4, &[(0, 1), (1, 2), (2, 3), (3, 0)]);
    println!("Chaitin: {:?}", colour(&square, &[1.0; 4], 2, false));
    println!("Briggs:  {:?}", colour(&square, &[1.0; 4], 2, true));
}
```

To build it, concatenate the blocks marked `regalloc.rs` in order and run `rustc --edition 2024 -O regalloc.rs && ./regalloc`. With rustc 1.100.1 on a 4 vCPU cloud VM it prints:

```text
unallocated: result 4495521
6 registers: spill loads+stores executed: colouring 0, linear scan 0
5 registers: spill loads+stores executed: colouring 2, linear scan 1002
4 registers: spill loads+stores executed: colouring 1004, linear scan 1004
3 registers: spill loads+stores executed: colouring 2006, linear scan 7008
2 registers: spill loads+stores executed: colouring 10010, linear scan 8010
Chaitin: Err([0])
Briggs:  Ok([1, 0, 1, 0])
```

:::now-progress
# executed spill traffic at 3 registers, linear scan = 100
Linear scan | 100 | warn
Graph colouring | 29 | acc
:::

At five registers colouring stores `bias` once and loads it once. Linear scan stores `k` once, loads it 1000 times in the loop and once after. At three, the gap is more than threefold. And at two, colouring loses.

That last result is worth chasing. At two registers colouring spilled `t`, a value created by one instruction and consumed by the next. Spilling it stores it and loads it straight back into a register, which relieves nothing. Chaitin's 1982 paper says so directly: if nothing dies between a value's definition and its last use, its cost should be infinite.

:::quote "Gregory Chaitin — Register allocation and spilling via graph coloring, 1982"
spilling the computation cannot help to make the program colorable
:::

I left that rule out. A narrow version of it goes in `spill_costs`, just before the line about spill temporaries:

```rust
    // A value read once, by the very next instruction, frees nothing when spilled.
    // Spill reloads in between do not count: nothing dies at a load.
    let (mut defs, mut uses) = (vec![0; f.vregs], vec![0; f.vregs]);
    for b in &f.blocks {
        for i in &b.insts {
            for &v in &i.src { uses[v] += 1; }
            if let Some(d) = i.dst { defs[d] += 1; }
        }
        if let Some(v) = b.term.uses() { uses[v] += 1; }
    }
    for b in &f.blocks {
        for (n, i) in b.insts.iter().enumerate() {
            let Some(d) = i.dst else { continue };
            let next = b.insts[n + 1..].iter().find(|j| !matches!(j.op, Op::Load(_)));
            let read_next = next.map_or(b.term.uses() == Some(d), |j| j.src.contains(&d));
            if read_next && defs[d] == 1 && uses[d] == 1 {
                cost[d] = f64::INFINITY;
            }
        }
    }
```

With it, colouring needs 8010 at two registers, the same as linear scan.

:::eyebrow part four · 20,000 random programs
:::

## How much was the algorithm, and how much the heuristic?

One hand-picked loop proves nothing, so I generated 20,000 random programs with `if`/`else` and counted loops nested at most two deep. They average 63 instructions, 23 virtual registers and 15 blocks, so they are small. I ran both allocators at six register counts, 240,000 allocations in all, and every allocated program returned the same value as its original.

The table shows executed spill loads and stores summed over all programs, relative to the colouring allocator exactly as listed above. Lower is better. These are counts from the interpreter, not timings.

:::matrix
| Registers | Colouring | Colouring + short-range rule | Scan: furthest end | Scan: lowest cost | Scan: lowest cost per length |
|---|---|---|---|---|---|
| 2 | 1.00 | 0.88 | 0.90 | 1.21 | 0.89 |
| 3 | 1.00 | 0.88 | 0.95 | 1.29 | 0.93 |
| 4 | 1.00 | 0.88 | 1.09 | 1.36 | 0.98 |
| 6 | 1.00 | 0.90 | 1.55 | 1.47 | 1.03 |
| 8 | 1.00 | 0.91 | 1.84 | 1.58 | 1.08 |
| 12 | 1.00 | 0.94 | 2.78 | 1.92 | 1.38 |

:::

:::now-progress
# at 12 registers, scan with furthest end = 100
Scan: furthest end | 100 | warn
Scan: lowest cost | 69 | purple
Scan: lowest cost per length | 50 | blue
Colouring | 36 | acc
Colouring + short-range rule | 34 | acc
:::

The "lowest cost" column is the obvious repair for linear scan: evict the value with the lowest spill cost instead of the furthest end. It helps at high register counts and hurts badly at low ones, because a cheap value with a short interval frees a register for almost no time.

The last column divides cost by the length of the interval. It replaces the eviction step in `scan`:

:::math
\text{density}(v) = \frac{\text{cost}(v)}{\text{end}(v) - \text{start} + 1}
:::

```rust
        // No register left: evict whichever candidate has the least cost per position it occupies.
        let costs = spill_costs(f);
        let density = |v: V, end: usize| costs[v] / (end - start + 1) as f64;
        let cheapest = active.iter().enumerate()
            .filter(|(_, a)| !f.temps.contains(&a.1))
            .min_by(|(_, a), (_, b)| density(a.1, a.0).total_cmp(&density(b.1, b.0)))
            .map(|(n, a)| (n, *a));
        match cheapest {
            Some((n, (e, old))) if f.temps.contains(&v) || density(old, e) < density(v, end) => {
                colours[v] = colours[old];
                spilled.push(old);
                active[n] = (end, v);
            }
            _ => spilled.push(v),
        }
    }
```

The algorithm is still one sweep with whole intervals, yet at six registers the gap to textbook colouring shrinks from 55% to 3%, and at twelve from 178% to 38%. LLVM's spill weight has the same shape: frequency of uses and definitions divided by the size of the live interval, plus a constant so that very short intervals do not dominate.

:::callout warn "What this does not show"
Both allocators here are toys. Neither splits live ranges or rematerialises, linear scan has no lifetime holes or register hints, and random programs are not real programs. The result I trust is the direction: the spill heuristic can matter as much as the choice between graph and intervals. The exact ratios belong to this generator.
:::

Colouring with the short-range rule still wins every row. The graph knows precisely which values conflict, and intervals only approximate it.

:::section theory
:::

## SSA changes the theory

If the program is in SSA form, where every variable is defined exactly once, interference graphs stop being arbitrary. Hack, Grund and Goos (and others, independently) showed they are **chordal**: every cycle longer than three has a shortcut edge. Chordal graphs can be coloured optimally in polynomial time, and the number of colours needed equals the largest number of values live at once. Our four-cycle cannot occur.

:::diagram "A chordless four-cycle, and the same cycle with a shortcut edge"
<svg viewBox="0 0 640 226" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Chordless and chordal graphs">
<text x="160" y="22" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="700">four-cycle: not chordal</text>
<text x="480" y="22" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="12" font-weight="700">with a chord: chordal</text>
<path d="M100 60 L220 60" fill="none" stroke="var(--dim)" stroke-width="1.6"/>
<path d="M220 60 L220 170" fill="none" stroke="var(--dim)" stroke-width="1.6"/>
<path d="M220 170 L100 170" fill="none" stroke="var(--dim)" stroke-width="1.6"/>
<path d="M100 170 L100 60" fill="none" stroke="var(--dim)" stroke-width="1.6"/>
<circle cx="100" cy="60" r="20" fill="var(--bg)"/>
<circle cx="100" cy="60" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6"/>
<text x="100" y="64" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="700">a</text>
<circle cx="220" cy="60" r="20" fill="var(--bg)"/>
<circle cx="220" cy="60" r="20" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.6"/>
<text x="220" y="64" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="12" font-weight="700">b</text>
<circle cx="220" cy="170" r="20" fill="var(--bg)"/>
<circle cx="220" cy="170" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6"/>
<text x="220" y="174" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="700">c</text>
<circle cx="100" cy="170" r="20" fill="var(--bg)"/>
<circle cx="100" cy="170" r="20" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.6"/>
<text x="100" y="174" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="12" font-weight="700">d</text>
<path d="M420 60 L540 60" fill="none" stroke="var(--dim)" stroke-width="1.6"/>
<path d="M540 60 L540 170" fill="none" stroke="var(--dim)" stroke-width="1.6"/>
<path d="M540 170 L420 170" fill="none" stroke="var(--dim)" stroke-width="1.6"/>
<path d="M420 170 L420 60" fill="none" stroke="var(--dim)" stroke-width="1.6"/>
<path d="M420 60 L540 170" fill="none" stroke="var(--acc)" stroke-width="2.4"/>
<text x="498" y="108" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">chord</text>
<circle cx="420" cy="60" r="20" fill="var(--bg)"/>
<circle cx="420" cy="60" r="20" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6"/>
<text x="420" y="64" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="700">a</text>
<circle cx="540" cy="60" r="20" fill="var(--bg)"/>
<circle cx="540" cy="60" r="20" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.6"/>
<text x="540" y="64" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="12" font-weight="700">b</text>
<circle cx="540" cy="170" r="20" fill="var(--bg)"/>
<circle cx="540" cy="170" r="20" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.6"/>
<text x="540" y="174" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="12" font-weight="700">c</text>
<circle cx="420" cy="170" r="20" fill="var(--bg)"/>
<circle cx="420" cy="170" r="20" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.6"/>
<text x="420" y="174" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="12" font-weight="700">d</text>
<text x="160" y="212" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">cannot arise under SSA</text>
<text x="480" y="212" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">colours = biggest clique</text>
</svg>
:::

:::math
\text{chordal interference graph} \;\Rightarrow\; \chi(G) = \omega(G) = \max_{p} |\text{live}(p)|
:::

That splits the problem cleanly. First spill until no point has more than `k` live values. Then colouring cannot fail.

It does not make register allocation easy. Deciding what to spill at minimum cost is still NP-hard, and so is optimal coalescing. The phi nodes still have to be turned into copies, and Pereira and Palsberg showed that if you eliminate them the classical way first and then allocate, the problem is NP-complete again. 
:::callout note "Easier, not easy"
The hard part moved; it did not leave.
:::

:::accordion 1 "What gets easy" "with SSA form" teal open
:::decision Colouring
Chordal graphs can be coloured optimally in polynomial time.
:::
:::decision Counting registers
The number of colours needed is the largest number of values live at once, so spill down to k first and colouring cannot fail.
:::
:::
:::accordion 2 "What stays hard" "no free lunch" amber
:::decision Spilling
Deciding what to spill at minimum cost is still NP-hard.
:::
:::decision Coalescing
Optimal coalescing is NP-hard too.
:::
:::decision Phi nodes
They still have to become copies. Eliminate them the classical way first and then allocate, and the problem is NP-complete again.
:::
:::

:::eyebrow part five · in the wild
:::

## What real compilers use

:::matrix
| Compiler | Register allocator |
|---|---|
| GCC | IRA, a regional allocator built on a modified Chaitin-Briggs |
| LLVM | Greedy by default when optimising, Fast at `-O0` |
| HotSpot C1 | Linear scan |
| HotSpot C2 | Graph colouring ("Briggs-Chaitin style", says the source) |
| V8 TurboFan | Linear scan with live range splitting |
| V8 Maglev | A single forward walk over the graph |
| .NET RyuJIT | Linear scan |
| Cranelift (regalloc2) | Backtracking by default, `single_pass` as an option |
| JavaScriptCore B3/Air | Greedy, inspired by LLVM's |
| LuaJIT | Allocates while assembling each trace backwards |
| Go's compiler | A greedy linear allocator that spills the value used farthest ahead |

:::

:::cards
:::card purple "Graph colouring" "owns: quality when there is time"
- GCC IRA
- HotSpot C2
Builds the conflicts explicitly and works from them.
:::
:::card green "Linear scan" "owns: compile speed"
- HotSpot C1
- TurboFan
- RyuJIT
Sorts intervals and sweeps once, usually with splitting added.
:::
:::card pink "Greedy and backtracking" "owns: the middle ground"
- LLVM
- regalloc2
- JavaScriptCore
Precise live ranges from a priority queue, with eviction and splitting.
:::
:::

The common explanation is "ahead-of-time compilers colour graphs, JITs use linear scan". The table does not quite say that. HotSpot's C2 is a JIT and colours graphs. Go compiles ahead of time and does not.

The real variable is how much compile time you can afford, given how long the code will run. In a JIT, compile time is run time. An interference graph can grow with the square of the number of live ranges, and large methods produced by aggressive inlining are exactly where that bites. Linear scan is a sort and a sweep. Poletto and Sarkar reported code within about 10% of an aggressive graph colouring allocator, and in a test with 512 simultaneously live variables, allocation more than 600 times faster. Those are 1999 machines, but the shape of the trade has not changed.

So tiered JITs pay in proportion to heat. HotSpot compiles warm methods with C1 and linear scan, and spends C2's graph colouring only on methods that earn it. V8 puts Maglev between its baseline compiler and TurboFan; V8's announcement put Maglev at roughly 10 times slower to compile than the baseline Sparkplug and 10 times faster than TurboFan.

:::callout info "Linear scan grew up"
The linear scan in production JITs is not the 1999 algorithm. Wimmer and Mössenböck's version for HotSpot's client compiler adds lifetime holes, splits intervals, and moves spill code out of loops. That recovers much of what the single-interval model loses, while keeping the single sweep.
:::

:::timeline
2023 V8 Maglev — a mid tier between Sparkplug and TurboFan, allocating in a single forward walk.
2006 SSA graphs are chordal — Hack, Grund and Goos; in the same year Pereira and Palsberg on the cost of eliminating phi nodes first.
2005 Interval splitting — Wimmer and Mössenböck grow linear scan up for HotSpot C1.
1999 Linear scan — Poletto and Sarkar drop the graph.
1996 Iterated register coalescing — George and Appel interleave simplify and coalesce.
1994 Optimistic colouring — Briggs, Cooper and Torczon delay the spill decision.
1982 Colouring with spilling — Chaitin's paper on an experimental IBM compiler.
1966 Optimal replacement — Belady's rule for pages, later borrowed by linear scan.
:::

The greedy and backtracking allocators in LLVM, regalloc2 and JavaScriptCore are a third family. They keep precise live ranges, assign them one at a time from a priority queue, and when a range does not fit they can evict a cheaper one or split it. They never need a full interference graph.

## What I would do

:::accordion 1 "Write the checker first" "for any new backend" blue open
:::decision An interpreter or a verifier
Use the interpreter trick above, or a symbolic verifier like the one regalloc2 ships, plus random programs.
:::
:::decision Why first
Allocator bugs are silent. The wrong value shows up far from the cause.
:::
:::
:::accordion 2 "Baseline tier" "compile speed rules" teal
:::decision One forward pass
No global analysis at all.
:::
:::
:::accordion 3 "Optimising JIT" "grow it as profiles demand" purple
:::decision Start simple
Linear scan using cost per length.
:::
:::decision Add later
Lifetime holes and splitting, when profiles show spill code in hot loops.
:::
:::decision Or take the dependency
In Rust, use regalloc2 and spend the time elsewhere.
:::
:::
:::accordion 4 "Graph colouring" "ahead of time, or to learn" amber
:::decision When
For an ahead-of-time compiler, or to learn how the pieces fit, which it is excellent for.
:::
:::

:::details "Test your intuition: why did colouring lose at two registers?"
It spilled a value that was created by one instruction and consumed by the very next one. The store and the reload put it straight back into a register, so no pressure was relieved. Giving such values an infinite spill cost fixes it.
:::

:::section the short version
:::

## Takeaways

:::icon-cards
layers | Liveness first | Registers are assigned from liveness. Loop back edges make values live in blocks that never mention them.
network | Simplify, then select | Colouring removes nodes with fewer than k neighbours; Briggs delays the spill decision and wins on graphs like the four-cycle.
shield | Coalesce conservatively | Merging every non-interfering move can turn a colourable graph into a spilling one.
clock | Furthest end is blind | It ignores how often a value is used. Cost per unit of length fixed most of that in my experiment.
flag | Never spill the dead-on-arrival | A value that dies immediately frees nothing when spilled.
star | SSA helps, partly | It makes colouring easy and leaves spilling and coalescing hard.
chip | Budget, not labels | JIT allocators follow the compile-time budget of the tier, not the label "JIT".
:::

:::stack
Liveness | which values coexist
Interference graph | who cannot share
Coalescing | make moves vanish
Simplify and select | colour the graph
Spill rewrite | loads, stores, temporaries
Linear scan | one sorted sweep
Interpreter | the referee
:::

## Further reading

- G. Chaitin, [Register allocation and spilling via graph coloring](https://web.eecs.umich.edu/~mahlke/courses/583f18/reading/chaitin82.pdf), 1982.
- P. Briggs, K. Cooper, L. Torczon, [Improvements to graph coloring register allocation](https://researchr.org/publication/BriggsCT94/bibtex), TOPLAS 1994.
- L. George, A. Appel, [Iterated register coalescing](https://cs.princeton.edu/research/techreps/TR-498-95), technical report version.
- M. Poletto, V. Sarkar, [Linear scan register allocation](https://www.cse.iitm.ac.in/~krishna/cs3300/linearscan.pdf), TOPLAS 1999.
- C. Wimmer, H. Mössenböck, [Optimized interval splitting in a linear scan register allocator](https://ssw.jku.at/Research/Papers/Wimmer05), VEE 2005.
- S. Hack, D. Grund, G. Goos, [Register allocation for programs in SSA-form](https://link.springer.com/doi/10.1007/11688839_20), CC 2006.
- F. Pereira, J. Palsberg, [Register allocation after classical SSA elimination is NP-complete](https://link.springer.com/chapter/10.1007/11690634_6), FoSSaCS 2006.
- F. Bouchez, A. Darte, F. Rastello, [On the complexity of spill everywhere under SSA form](https://hal-ens-lyon.archives-ouvertes.fr/ensl-00180322).
- [regalloc2 design overview](https://raw.githubusercontent.com/bytecodealliance/regalloc2/main/doc/GENERAL.md).
- [Go's register allocator](https://raw.githubusercontent.com/golang/go/master/src/cmd/compile/internal/ssa/regalloc.go), worth reading for its header comment.
- [RyuJIT linear scan design notes](https://raw.githubusercontent.com/dotnet/runtime/main/docs/design/coreclr/jit/lsra-detail.md).
- [The LLVM target-independent code generator](https://llvm.org/docs/CodeGenerator.html), register allocation section.
- V8 team, [Maglev, V8's fastest optimizing JIT](https://v8.dev/blog/maglev).
