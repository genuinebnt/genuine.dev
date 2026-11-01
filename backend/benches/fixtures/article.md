# Writing a lock-free queue from scratch

A bounded multi-producer, multi-consumer queue is a good way to learn what
atomics actually promise. This article builds one step by step, measures it,
and then breaks it on purpose. See also [[memory-ordering|memory ordering in practice]].

:::callout info "Before you start"
You should be comfortable with `Arc`, `AtomicUsize` and the idea of a
happens-before edge. If not, read [the Rust atomics book](https://marabos.nl/atomics/) first.
:::

## The shape of the problem

Every slot carries a sequence number. A producer claims a slot by advancing
the tail with a compare-and-swap, writes the value, then publishes it by
bumping the slot's sequence.

```rust title="queue.rs" {3-5}
pub struct Queue<T> {
    buffer: Box<[Slot<T>]>,
    mask: usize,
    head: CachePadded<AtomicUsize>,
    tail: CachePadded<AtomicUsize>,
}

impl<T> Queue<T> {
    pub fn push(&self, value: T) -> Result<(), T> {
        let mut tail = self.tail.load(Ordering::Relaxed);
        loop {
            let slot = &self.buffer[tail & self.mask];
            let seq = slot.sequence.load(Ordering::Acquire);
            match seq.cmp(&tail) {
                std::cmp::Ordering::Equal => {
                    match self.tail.compare_exchange_weak(tail, tail + 1, Ordering::Relaxed, Ordering::Relaxed) {
                        Ok(_) => {
                            unsafe { slot.value.get().write(MaybeUninit::new(value)) };
                            slot.sequence.store(tail + 1, Ordering::Release);
                            return Ok(());
                        }
                        Err(current) => tail = current,
                    }
                }
                std::cmp::Ordering::Less => return Err(value),
                std::cmp::Ordering::Greater => tail = self.tail.load(Ordering::Relaxed),
            }
        }
    }
}
```

:::aside note "Why sequence numbers"
They turn the ABA problem into a counting problem: a slot can only be reused
once its sequence has gone all the way around the ring.
:::

## Measuring it

| Threads | Mutex queue | Lock-free queue | Speed-up |
|--------:|------------:|----------------:|---------:|
| 1       | 41 ns       | 18 ns           | 2.3×     |
| 4       | 310 ns      | 52 ns           | 6.0×     |
| 16      | 1.9 µs      | 140 ns          | 13.6×    |

The throughput curve flattens once the tail's cache line starts bouncing
between cores, which is exactly what `CachePadded` delays but cannot prevent.

:::cards
:::card blue "Producers" "Claim with CAS, publish with Release"
Never block; a full queue returns the value to the caller.
:::
:::card green "Consumers" "Acquire the sequence, then read"
The Acquire load pairs with the producer's Release store.
:::
:::

## Breaking it on purpose

Swap the `Release` store for `Relaxed` and run the stress test under
[loom](https://github.com/tokio-rs/loom): it finds an interleaving where a
consumer reads an uninitialised slot within a few thousand iterations.

```console
$ cargo test --release -- --nocapture stress
running 1 test
test stress::many_producers_many_consumers ... ok
```

$$
\text{throughput} = \frac{\text{operations}}{\text{elapsed}}
$$

Footnotes matter here too.[^ordering]

[^ordering]: Relaxed still guarantees a single total order per atomic variable, just not across variables.

:::callout warn "Takeaway"
Most of the speed comes from not sharing cache lines, not from avoiding locks.
:::
