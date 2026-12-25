## The timeout that almost never fires

Picture a server that arms a timeout on every request. If the backend stays silent for 30 seconds, the timer fires and the server gives up. Usually the reply arrives in milliseconds and the server cancels the timer. Most timers are born, wait briefly and die without doing anything.

So the two operations that matter are insert and cancel. A binary min-heap is the obvious structure, because the next deadline is always at the root. Insert appends at the bottom and sifts up, which is O(log n).

Cancel is harder. A heap cannot find an arbitrary timer without scanning. One fix is an index from timer ID to array position. You then fill the hole with the last element and sift it up or down until order is restored. Every swap must also update the index.

The oldest request often replies first, and its timer sits at or near the top. Removing it sends a late deadline on a long trip down.

:::diagram "Cancelling the root: the last element, 45, moves into the hole and sifts down"
<svg viewBox="0 0 372 470" xmlns="http://www.w3.org/2000/svg">
<title>Sift-down after cancelling a timer in a binary min-heap</title>
<desc>Top: a heap of nine deadlines. The root, 10, is cancelled and the last element, 45, takes its place. Bottom: 45 has swapped with 15 and then with 35, leaving eight deadlines in heap order.</desc>
<g font-family="var(--mono)" font-size="14" text-anchor="middle">
<text x="186" y="18" fill="var(--dim)">before: cancel 10</text>
<path d="M186 50L96 100M186 50L276 100M96 100L51 150M96 100L141 150M276 100L231 150M276 100L321 150M51 150L26 200M51 150L76 200" stroke="var(--dim)" fill="none"/>
<g id="heap-before" fill="var(--fnc-bg)" stroke="var(--fnc)">
<circle id="node-cancelled" cx="186" cy="50" r="18" fill="var(--acc-bg)" stroke="var(--acc)" stroke-dasharray="4 3"/>
<circle cx="96" cy="100" r="18"/><circle cx="276" cy="100" r="18"/><circle cx="51" cy="150" r="18"/><circle cx="141" cy="150" r="18"/><circle cx="231" cy="150" r="18"/><circle cx="321" cy="150" r="18"/><circle cx="26" cy="200" r="18"/>
<circle id="node-last" cx="76" cy="200" r="18" fill="var(--acc-bg)" stroke="var(--acc)"/>
</g>
<g fill="var(--fnc)"><text x="186" y="55">10</text><text x="96" y="105">20</text><text x="276" y="105">15</text><text x="51" y="155">40</text><text x="141" y="155">30</text><text x="231" y="155">50</text><text x="321" y="155">35</text><text x="26" y="205">60</text><text x="76" y="205">45</text></g>
<path id="edge-last-to-root" d="M94 195C150 180 180 130 186 72" stroke="var(--acc)" stroke-width="1.5" stroke-dasharray="5 4" fill="none"/>
<text x="186" y="262" fill="var(--dim)">after: two swaps down</text>
<path d="M186 294L96 344M96 344L51 394M96 344L141 394M276 344L231 394M51 394L26 444" stroke="var(--dim)" fill="none"/>
<path id="edge-sift-path" d="M186 294L276 344L321 394" stroke="var(--acc)" stroke-width="4" fill="none"/>
<g id="heap-after" fill="var(--fnc-bg)" stroke="var(--fnc)">
<circle cx="186" cy="294" r="18"/><circle cx="96" cy="344" r="18"/><circle cx="276" cy="344" r="18"/><circle cx="51" cy="394" r="18"/><circle cx="141" cy="394" r="18"/><circle cx="231" cy="394" r="18"/>
<circle id="node-sifted" cx="321" cy="394" r="18" fill="var(--acc-bg)" stroke="var(--acc)"/><circle cx="26" cy="444" r="18"/>
</g>
<g fill="var(--fnc)"><text x="186" y="299">15</text><text x="96" y="349">20</text><text x="276" y="349">35</text><text x="51" y="399">40</text><text x="141" y="399">30</text><text x="231" y="399">50</text><text x="321" y="399">45</text><text x="26" y="449">60</text></g>
</g>
</svg>
:::

With a million timers, that path can be about 20 levels long.

The other fix is a tombstone: mark the timer as cancelled and discard it when it reaches the root. Rust's `BinaryHeap` pushes you this way, since it hands out no positions. The catch is that dead entries stay until their deadlines. This program simulates one request per millisecond, a 50 ms reply and a 30 s timeout:

```rust run="true"
use std::cmp::Reverse;
use std::collections::{BinaryHeap, HashSet};

fn main() {
    let mut heap = BinaryHeap::new();
    let mut cancelled = HashSet::new();
    let mut fired = 0;

    for now in 0u64..100_000 {
        heap.push(Reverse((now + 30_000, now))); // (deadline, id)
        if now >= 50 {
            cancelled.insert(now - 50); // reply arrived
        }
        while let Some(&Reverse((deadline, id))) = heap.peek() {
            if deadline > now { break; }
            heap.pop();
            if !cancelled.remove(&id) { fired += 1; }
        }
    }

    println!("heap entries: {}", heap.len());
    println!("live timers:  {}", heap.len() - cancelled.len());
    println!("fired:        {fired}");
}
```

The heap holds 30,000 entries to track 50 live timers. Its size follows request rate × timeout, not the number of requests in flight.

| Approach | Insert | Cancel | Cancelled timers |
|---|---|---|---|
| Heap with position index | O(log n) | O(log n) | Removed at once |
| Heap with tombstones | O(log n) | O(1) to mark, O(log n) to pop later | Stay until deadline |
| Timer wheel | O(1) | O(1) | Removed at once |

The last row is why [Kafka's engineers turned to timing wheels](https://www.confluent.io/blog/apache-kafka-purgatory-hierarchical-timing-wheels/) instead of priority-queue timers.

## A clock face made of lists

Picture a ring of slots, like the hours on a clock. Each slot holds a list of timers. A cursor marks the current slot, and once per tick it moves forward by one. Every timer in the slot it lands on is due, so we fire them all.

To start a timer `d` ticks from now in a wheel of `N` slots, we compute its slot directly:

:::math
\text{slot} = (\text{now} + d) \bmod N, \qquad 1 \le d < N
:::

Here `now` counts ticks since the wheel started. The modulo wraps the ring around. If `N` is a power of two, it becomes a cheap bit mask: `(now + d) & (N - 1)`.

Step through an eight-slot wheel.

:::step-by-step
:::step "now = 0. The wheel is empty and the cursor points at slot 0."
<svg viewBox="0 0 360 370" xmlns="http://www.w3.org/2000/svg">
<title>Empty timer wheel</title><desc>Eight slots in a ring with the cursor on slot 0.</desc>
<g id="slots" fill="none" stroke="var(--fnc)"><circle id="slot-0" cx="180" cy="60" r="32"/><circle id="slot-1" cx="265" cy="95" r="32"/><circle id="slot-2" cx="300" cy="180" r="32"/><circle id="slot-3" cx="265" cy="265" r="32"/><circle id="slot-4" cx="180" cy="300" r="32"/><circle id="slot-5" cx="95" cy="265" r="32"/><circle id="slot-6" cx="60" cy="180" r="32"/><circle id="slot-7" cx="95" cy="95" r="32"/></g>
<g fill="var(--fnc)" text-anchor="middle" font-size="12"><text x="180" y="50">0</text><text x="265" y="85">1</text><text x="300" y="170">2</text><text x="265" y="255">3</text><text x="180" y="290">4</text><text x="95" y="255">5</text><text x="60" y="170">6</text><text x="95" y="85">7</text><text x="180" y="360" font-size="15">now = 0</text></g>
<g id="cursor" stroke="var(--acc)" fill="var(--acc)" stroke-width="4"><path d="M180 180L180 100"/><circle cx="180" cy="180" r="5"/></g>
</svg>
:::
:::step "Insert A (delay 3), B (delay 5) and C (delay 3). A and C share the list in slot 3."
<svg viewBox="0 0 360 370" xmlns="http://www.w3.org/2000/svg">
<title>Three timers inserted</title><desc>Timers A and C are in slot 3 and timer B is in slot 5. The cursor is on slot 0.</desc>
<g id="slots" fill="none" stroke="var(--fnc)"><circle id="slot-0" cx="180" cy="60" r="32"/><circle id="slot-1" cx="265" cy="95" r="32"/><circle id="slot-2" cx="300" cy="180" r="32"/><circle id="slot-3" cx="265" cy="265" r="32"/><circle id="slot-4" cx="180" cy="300" r="32"/><circle id="slot-5" cx="95" cy="265" r="32"/><circle id="slot-6" cx="60" cy="180" r="32"/><circle id="slot-7" cx="95" cy="95" r="32"/></g>
<g fill="var(--fnc)" text-anchor="middle" font-size="12"><text x="180" y="50">0</text><text x="265" y="85">1</text><text x="300" y="170">2</text><text x="265" y="255">3</text><text x="180" y="290">4</text><text x="95" y="255">5</text><text x="60" y="170">6</text><text x="95" y="85">7</text><text x="180" y="360" font-size="15">now = 0</text></g>
<g id="cursor" stroke="var(--acc)" fill="var(--acc)" stroke-width="4"><path d="M180 180L180 100"/><circle cx="180" cy="180" r="5"/></g>
<g fill="var(--acc-bg)" stroke="var(--acc)"><rect id="timer-a" x="242" y="265" width="22" height="20" rx="4"/><rect id="timer-c" x="266" y="265" width="22" height="20" rx="4"/><rect id="timer-b" x="84" y="265" width="22" height="20" rx="4"/></g>
<g fill="var(--acc)" text-anchor="middle" font-size="13"><text x="253" y="280">A</text><text x="277" y="280">C</text><text x="95" y="280">B</text></g>
</svg>
:::
:::step "Cancel C. We unlink it from its list. No other slot is touched."
<svg viewBox="0 0 360 370" xmlns="http://www.w3.org/2000/svg">
<title>Timer C cancelled</title><desc>Timer C has been removed from slot 3. A remains in slot 3 and B in slot 5.</desc>
<g id="slots" fill="none" stroke="var(--fnc)"><circle id="slot-0" cx="180" cy="60" r="32"/><circle id="slot-1" cx="265" cy="95" r="32"/><circle id="slot-2" cx="300" cy="180" r="32"/><circle id="slot-3" cx="265" cy="265" r="32"/><circle id="slot-4" cx="180" cy="300" r="32"/><circle id="slot-5" cx="95" cy="265" r="32"/><circle id="slot-6" cx="60" cy="180" r="32"/><circle id="slot-7" cx="95" cy="95" r="32"/></g>
<g fill="var(--fnc)" text-anchor="middle" font-size="12"><text x="180" y="50">0</text><text x="265" y="85">1</text><text x="300" y="170">2</text><text x="265" y="255">3</text><text x="180" y="290">4</text><text x="95" y="255">5</text><text x="60" y="170">6</text><text x="95" y="85">7</text><text x="180" y="360" font-size="15">now = 0</text></g>
<g id="cursor" stroke="var(--acc)" fill="var(--acc)" stroke-width="4"><path d="M180 180L180 100"/><circle cx="180" cy="180" r="5"/></g>
<g fill="var(--acc-bg)" stroke="var(--acc)"><rect id="timer-a" x="242" y="265" width="22" height="20" rx="4"/><rect id="timer-b" x="84" y="265" width="22" height="20" rx="4"/></g>
<g fill="var(--acc)" text-anchor="middle" font-size="13"><text x="253" y="280">A</text><text x="95" y="280">B</text></g>
</svg>
:::
:::step "Tick to 1. Slot 1 is empty, so nothing fires."
<svg viewBox="0 0 360 370" xmlns="http://www.w3.org/2000/svg">
<title>Cursor on slot 1</title><desc>The cursor has advanced to the empty slot 1.</desc>
<g id="slots" fill="none" stroke="var(--fnc)"><circle id="slot-0" cx="180" cy="60" r="32"/><circle id="slot-1" cx="265" cy="95" r="32"/><circle id="slot-2" cx="300" cy="180" r="32"/><circle id="slot-3" cx="265" cy="265" r="32"/><circle id="slot-4" cx="180" cy="300" r="32"/><circle id="slot-5" cx="95" cy="265" r="32"/><circle id="slot-6" cx="60" cy="180" r="32"/><circle id="slot-7" cx="95" cy="95" r="32"/></g>
<g fill="var(--fnc)" text-anchor="middle" font-size="12"><text x="180" y="50">0</text><text x="265" y="85">1</text><text x="300" y="170">2</text><text x="265" y="255">3</text><text x="180" y="290">4</text><text x="95" y="255">5</text><text x="60" y="170">6</text><text x="95" y="85">7</text><text x="180" y="360" font-size="15">now = 1</text></g>
<g id="cursor" stroke="var(--acc)" fill="var(--acc)" stroke-width="4"><path d="M180 180L237 123"/><circle cx="180" cy="180" r="5"/></g>
<g fill="var(--acc-bg)" stroke="var(--acc)"><rect id="timer-a" x="242" y="265" width="22" height="20" rx="4"/><rect id="timer-b" x="84" y="265" width="22" height="20" rx="4"/></g>
<g fill="var(--acc)" text-anchor="middle" font-size="13"><text x="253" y="280">A</text><text x="95" y="280">B</text></g>
</svg>
:::
:::step "Tick to 2. Still nothing."
<svg viewBox="0 0 360 370" xmlns="http://www.w3.org/2000/svg">
<title>Cursor on slot 2</title><desc>The cursor has advanced to the empty slot 2.</desc>
<g id="slots" fill="none" stroke="var(--fnc)"><circle id="slot-0" cx="180" cy="60" r="32"/><circle id="slot-1" cx="265" cy="95" r="32"/><circle id="slot-2" cx="300" cy="180" r="32"/><circle id="slot-3" cx="265" cy="265" r="32"/><circle id="slot-4" cx="180" cy="300" r="32"/><circle id="slot-5" cx="95" cy="265" r="32"/><circle id="slot-6" cx="60" cy="180" r="32"/><circle id="slot-7" cx="95" cy="95" r="32"/></g>
<g fill="var(--fnc)" text-anchor="middle" font-size="12"><text x="180" y="50">0</text><text x="265" y="85">1</text><text x="300" y="170">2</text><text x="265" y="255">3</text><text x="180" y="290">4</text><text x="95" y="255">5</text><text x="60" y="170">6</text><text x="95" y="85">7</text><text x="180" y="360" font-size="15">now = 2</text></g>
<g id="cursor" stroke="var(--acc)" fill="var(--acc)" stroke-width="4"><path d="M180 180L260 180"/><circle cx="180" cy="180" r="5"/></g>
<g fill="var(--acc-bg)" stroke="var(--acc)"><rect id="timer-a" x="242" y="265" width="22" height="20" rx="4"/><rect id="timer-b" x="84" y="265" width="22" height="20" rx="4"/></g>
<g fill="var(--acc)" text-anchor="middle" font-size="13"><text x="253" y="280">A</text><text x="95" y="280">B</text></g>
</svg>
:::
:::step "Tick to 3. Drain slot 3 and fire A."
<svg viewBox="0 0 360 370" xmlns="http://www.w3.org/2000/svg">
<title>Timer A fires</title><desc>The cursor is on slot 3. Timer A leaves the wheel and fires. B waits in slot 5.</desc>
<g id="slots" fill="none" stroke="var(--fnc)"><circle id="slot-0" cx="180" cy="60" r="32"/><circle id="slot-1" cx="265" cy="95" r="32"/><circle id="slot-2" cx="300" cy="180" r="32"/><circle id="slot-3" cx="265" cy="265" r="32" stroke="var(--acc)" stroke-width="4"/><circle id="slot-4" cx="180" cy="300" r="32"/><circle id="slot-5" cx="95" cy="265" r="32"/><circle id="slot-6" cx="60" cy="180" r="32"/><circle id="slot-7" cx="95" cy="95" r="32"/></g>
<g fill="var(--fnc)" text-anchor="middle" font-size="12"><text x="180" y="50">0</text><text x="265" y="85">1</text><text x="300" y="170">2</text><text x="265" y="255">3</text><text x="180" y="290">4</text><text x="95" y="255">5</text><text x="60" y="170">6</text><text x="95" y="85">7</text><text x="180" y="360" font-size="15">now = 3</text></g>
<g id="cursor" stroke="var(--acc)" fill="var(--acc)" stroke-width="4"><path d="M180 180L237 237"/><circle cx="180" cy="180" r="5"/></g>
<g fill="var(--acc-bg)" stroke="var(--acc)"><rect id="timer-a" x="306" y="312" width="22" height="20" rx="4"/><rect id="timer-b" x="84" y="265" width="22" height="20" rx="4"/></g>
<g fill="var(--acc)" text-anchor="middle" font-size="13"><text x="317" y="327">A</text><text x="317" y="347">fired</text><text x="95" y="280">B</text></g>
</svg>
:::
:::step "Insert D (delay 6). (3 + 6) mod 8 = 1, so D wraps around to slot 1."
<svg viewBox="0 0 360 370" xmlns="http://www.w3.org/2000/svg">
<title>Timer D wraps around</title><desc>With the cursor on slot 3, timer D is placed in slot 1. B is in slot 5.</desc>
<g id="slots" fill="none" stroke="var(--fnc)"><circle id="slot-0" cx="180" cy="60" r="32"/><circle id="slot-1" cx="265" cy="95" r="32"/><circle id="slot-2" cx="300" cy="180" r="32"/><circle id="slot-3" cx="265" cy="265" r="32"/><circle id="slot-4" cx="180" cy="300" r="32"/><circle id="slot-5" cx="95" cy="265" r="32"/><circle id="slot-6" cx="60" cy="180" r="32"/><circle id="slot-7" cx="95" cy="95" r="32"/></g>
<g fill="var(--fnc)" text-anchor="middle" font-size="12"><text x="180" y="50">0</text><text x="265" y="85">1</text><text x="300" y="170">2</text><text x="265" y="255">3</text><text x="180" y="290">4</text><text x="95" y="255">5</text><text x="60" y="170">6</text><text x="95" y="85">7</text><text x="180" y="360" font-size="15">now = 3</text></g>
<g id="cursor" stroke="var(--acc)" fill="var(--acc)" stroke-width="4"><path d="M180 180L237 237"/><circle cx="180" cy="180" r="5"/></g>
<g fill="var(--acc-bg)" stroke="var(--acc)"><rect id="timer-d" x="254" y="95" width="22" height="20" rx="4"/><rect id="timer-b" x="84" y="265" width="22" height="20" rx="4"/></g>
<g fill="var(--acc)" text-anchor="middle" font-size="13"><text x="265" y="110">D</text><text x="95" y="280">B</text></g>
</svg>
:::
:::

Insert is O(1) because it is one addition, one mask and one list push. It never compares the new timer with other timers.

Cancel is O(1) if each list is doubly linked and the caller keeps a handle to its node. Unlinking changes only the neighbouring links. A tick costs time in proportion to the timers it fires, and an empty slot costs almost nothing.

The tick is the wheel's unit of time, and you choose it. A timer can only fire on a tick boundary. To avoid firing early, round the deadline up:

:::math
\text{expiry tick} = \left\lceil \frac{\text{elapsed time} + \text{delay}}{\text{tick length}} \right\rceil
:::

A short tick gives better precision, but the thread may wake more often. A long tick saves work but makes timers later. The tick also sets the range, which is about `N × tick`. With 256 slots and a 1 ms tick, that is under 256 ms. A 30 s timeout does not fit.

You can [keep later timers in an overflow list](https://paulcavallaro.com/blog/hashed-and-hierarchical-timing-wheels/), but then something has to scan it. You can add slots, but 30 s at 1 ms needs more than 30,000 of them. Or you can use several wheels with different tick sizes.

## Wheels within wheels: watching a timer fall

A hierarchical wheel works like the hands of a clock. Each level is a ring of slots with its own cursor. One slot on a level spans a whole revolution of the level below.

Take two levels of 8 slots. A level-0 slot covers 1 tick. A level-1 slot covers 8 ticks. Together, 16 lists handle any delay from 1 to 63 ticks.

The delay picks the level. The absolute expiry tick picks the slot:

| Delay in ticks | Level | Slot |
|---|---|---|
| 1 to 7 | 0 | `expiry & 7` |
| 8 to 63 | 1 | `(expiry >> 3) & 7` |

Now follow timer E. It is set at tick 3 with a delay of 18, so it must fire at tick 21. The delay is too long for level 0. It goes to level 1, slot `21 >> 3 = 2`.

:::step-by-step
:::step "Tick 3: E is inserted into level 1, slot 2, which covers ticks 16 to 23"
<svg viewBox="0 0 400 250" xmlns="http://www.w3.org/2000/svg">
<title>Timer E is inserted</title><desc>At tick 3, timer E sits in slot 2 of level 1. The level 1 cursor is on slot 0 and the level 0 cursor on slot 3.</desc>
<g id="level-1" fill="none" stroke="var(--fnc)"><circle cx="100" cy="40" r="17"/><circle cx="149" cy="61" r="17"/><circle id="l1-slot-2" cx="170" cy="110" r="17" fill="var(--acc-bg)" stroke="var(--acc)"/><circle cx="149" cy="159" r="17"/><circle cx="100" cy="180" r="17"/><circle cx="51" cy="159" r="17"/><circle cx="30" cy="110" r="17"/><circle cx="51" cy="61" r="17"/></g>
<g id="level-0" fill="none" stroke="var(--fnc)"><circle cx="300" cy="40" r="17"/><circle cx="349" cy="61" r="17"/><circle cx="370" cy="110" r="17"/><circle cx="349" cy="159" r="17"/><circle cx="300" cy="180" r="17"/><circle cx="251" cy="159" r="17"/><circle cx="230" cy="110" r="17"/><circle cx="251" cy="61" r="17"/></g>
<g fill="var(--fnc)" font-size="12" text-anchor="middle"><text x="100" y="44">0</text><text x="149" y="65">1</text><text x="170" y="114">2 E</text><text x="149" y="163">3</text><text x="100" y="184">4</text><text x="51" y="163">5</text><text x="30" y="114">6</text><text x="51" y="65">7</text><text x="300" y="44">0</text><text x="349" y="65">1</text><text x="370" y="114">2</text><text x="349" y="163">3</text><text x="300" y="184">4</text><text x="251" y="163">5</text><text x="230" y="114">6</text><text x="251" y="65">7</text><text x="100" y="218">level 1: 8 ticks per slot</text><text x="300" y="218">level 0: 1 tick per slot</text><text x="200" y="242" font-size="15">now = 3</text></g>
<g stroke="var(--acc)" stroke-width="4"><path id="cursor-1" d="M100 110L100 62"/><path id="cursor-0" d="M300 110L334 144"/></g>
</svg>
:::
:::step "Tick 8: level 0 has wrapped, so level 1 advances to slot 1. E waits"
<svg viewBox="0 0 400 250" xmlns="http://www.w3.org/2000/svg">
<title>Timer E waits</title><desc>At tick 8, the level 1 cursor is on slot 1 and the level 0 cursor on slot 0. E remains in level 1 slot 2.</desc>
<g id="level-1" fill="none" stroke="var(--fnc)"><circle cx="100" cy="40" r="17"/><circle cx="149" cy="61" r="17"/><circle id="l1-slot-2" cx="170" cy="110" r="17" fill="var(--acc-bg)" stroke="var(--acc)"/><circle cx="149" cy="159" r="17"/><circle cx="100" cy="180" r="17"/><circle cx="51" cy="159" r="17"/><circle cx="30" cy="110" r="17"/><circle cx="51" cy="61" r="17"/></g>
<g id="level-0" fill="none" stroke="var(--fnc)"><circle cx="300" cy="40" r="17"/><circle cx="349" cy="61" r="17"/><circle cx="370" cy="110" r="17"/><circle cx="349" cy="159" r="17"/><circle cx="300" cy="180" r="17"/><circle cx="251" cy="159" r="17"/><circle cx="230" cy="110" r="17"/><circle cx="251" cy="61" r="17"/></g>
<g fill="var(--fnc)" font-size="12" text-anchor="middle"><text x="100" y="44">0</text><text x="149" y="65">1</text><text x="170" y="114">2 E</text><text x="149" y="163">3</text><text x="100" y="184">4</text><text x="51" y="163">5</text><text x="30" y="114">6</text><text x="51" y="65">7</text><text x="300" y="44">0</text><text x="349" y="65">1</text><text x="370" y="114">2</text><text x="349" y="163">3</text><text x="300" y="184">4</text><text x="251" y="163">5</text><text x="230" y="114">6</text><text x="251" y="65">7</text><text x="100" y="218">level 1: 8 ticks per slot</text><text x="300" y="218">level 0: 1 tick per slot</text><text x="200" y="242" font-size="15">now = 8</text></g>
<g stroke="var(--acc)" stroke-width="4"><path id="cursor-1" d="M100 110L134 76"/><path id="cursor-0" d="M300 110L300 62"/></g>
</svg>
:::
:::step "Tick 16: the level-1 cursor reaches E's slot"
<svg viewBox="0 0 400 250" xmlns="http://www.w3.org/2000/svg">
<title>The cursor reaches timer E</title><desc>At tick 16, the level 1 cursor points at slot 2, which holds E. The level 0 cursor is on slot 0.</desc>
<g id="level-1" fill="none" stroke="var(--fnc)"><circle cx="100" cy="40" r="17"/><circle cx="149" cy="61" r="17"/><circle id="l1-slot-2" cx="170" cy="110" r="17" fill="var(--acc-bg)" stroke="var(--acc)"/><circle cx="149" cy="159" r="17"/><circle cx="100" cy="180" r="17"/><circle cx="51" cy="159" r="17"/><circle cx="30" cy="110" r="17"/><circle cx="51" cy="61" r="17"/></g>
<g id="level-0" fill="none" stroke="var(--fnc)"><circle cx="300" cy="40" r="17"/><circle cx="349" cy="61" r="17"/><circle cx="370" cy="110" r="17"/><circle cx="349" cy="159" r="17"/><circle cx="300" cy="180" r="17"/><circle cx="251" cy="159" r="17"/><circle cx="230" cy="110" r="17"/><circle cx="251" cy="61" r="17"/></g>
<g fill="var(--fnc)" font-size="12" text-anchor="middle"><text x="100" y="44">0</text><text x="149" y="65">1</text><text x="170" y="114">2 E</text><text x="149" y="163">3</text><text x="100" y="184">4</text><text x="51" y="163">5</text><text x="30" y="114">6</text><text x="51" y="65">7</text><text x="300" y="44">0</text><text x="349" y="65">1</text><text x="370" y="114">2</text><text x="349" y="163">3</text><text x="300" y="184">4</text><text x="251" y="163">5</text><text x="230" y="114">6</text><text x="251" y="65">7</text><text x="100" y="218">level 1: 8 ticks per slot</text><text x="300" y="218">level 0: 1 tick per slot</text><text x="200" y="242" font-size="15">now = 16</text></g>
<g stroke="var(--acc)" stroke-width="4"><path id="cursor-1" d="M100 110L148 110"/><path id="cursor-0" d="M300 110L300 62"/></g>
</svg>
:::
:::step "Still tick 16: E cascades down to level 0, slot 21 & 7 = 5"
<svg viewBox="0 0 400 250" xmlns="http://www.w3.org/2000/svg">
<title>Timer E falls a level</title><desc>An arrow carries E from level 1 slot 2 down to level 0 slot 5.</desc>
<g id="level-1" fill="none" stroke="var(--fnc)"><circle cx="100" cy="40" r="17"/><circle cx="149" cy="61" r="17"/><circle id="l1-slot-2" cx="170" cy="110" r="17"/><circle cx="149" cy="159" r="17"/><circle cx="100" cy="180" r="17"/><circle cx="51" cy="159" r="17"/><circle cx="30" cy="110" r="17"/><circle cx="51" cy="61" r="17"/></g>
<g id="level-0" fill="none" stroke="var(--fnc)"><circle cx="300" cy="40" r="17"/><circle cx="349" cy="61" r="17"/><circle cx="370" cy="110" r="17"/><circle cx="349" cy="159" r="17"/><circle cx="300" cy="180" r="17"/><circle id="l0-slot-5" cx="251" cy="159" r="17" fill="var(--acc-bg)" stroke="var(--acc)"/><circle cx="230" cy="110" r="17"/><circle cx="251" cy="61" r="17"/></g>
<g fill="var(--fnc)" font-size="12" text-anchor="middle"><text x="100" y="44">0</text><text x="149" y="65">1</text><text x="170" y="114">2</text><text x="149" y="163">3</text><text x="100" y="184">4</text><text x="51" y="163">5</text><text x="30" y="114">6</text><text x="51" y="65">7</text><text x="300" y="44">0</text><text x="349" y="65">1</text><text x="370" y="114">2</text><text x="349" y="163">3</text><text x="300" y="184">4</text><text x="251" y="163">5 E</text><text x="230" y="114">6</text><text x="251" y="65">7</text><text x="100" y="218">level 1: 8 ticks per slot</text><text x="300" y="218">level 0: 1 tick per slot</text><text x="200" y="242" font-size="15">now = 16</text></g>
<g stroke="var(--acc)" stroke-width="4"><path id="cursor-1" d="M100 110L148 110"/><path id="cursor-0" d="M300 110L300 62"/></g>
<g id="edge-cascade" fill="none" stroke="var(--acc)" stroke-width="2"><path d="M187 116Q205 158 232 160" stroke-dasharray="5 4"/><path d="M224 154L233 160L223 164"/></g>
</svg>
:::
:::step "Tick 21: the level-0 cursor reaches slot 5, and E fires on its exact tick"
<svg viewBox="0 0 400 250" xmlns="http://www.w3.org/2000/svg">
<title>Timer E fires</title><desc>At tick 21, the level 0 cursor points at slot 5 and timer E fires.</desc>
<g id="level-1" fill="none" stroke="var(--fnc)"><circle cx="100" cy="40" r="17"/><circle cx="149" cy="61" r="17"/><circle id="l1-slot-2" cx="170" cy="110" r="17"/><circle cx="149" cy="159" r="17"/><circle cx="100" cy="180" r="17"/><circle cx="51" cy="159" r="17"/><circle cx="30" cy="110" r="17"/><circle cx="51" cy="61" r="17"/></g>
<g id="level-0" fill="none" stroke="var(--fnc)"><circle cx="300" cy="40" r="17"/><circle cx="349" cy="61" r="17"/><circle cx="370" cy="110" r="17"/><circle cx="349" cy="159" r="17"/><circle cx="300" cy="180" r="17"/><circle id="l0-slot-5" cx="251" cy="159" r="17" fill="var(--acc)" stroke="var(--acc)"/><circle cx="230" cy="110" r="17"/><circle cx="251" cy="61" r="17"/></g>
<g fill="var(--fnc)" font-size="12" text-anchor="middle"><text x="100" y="44">0</text><text x="149" y="65">1</text><text x="170" y="114">2</text><text x="149" y="163">3</text><text x="100" y="184">4</text><text x="51" y="163">5</text><text x="30" y="114">6</text><text x="51" y="65">7</text><text x="300" y="44">0</text><text x="349" y="65">1</text><text x="370" y="114">2</text><text x="349" y="163">3</text><text x="300" y="184">4</text><text x="251" y="163" fill="var(--acc-bg)">5 E</text><text x="230" y="114">6</text><text x="251" y="65">7</text><text x="100" y="218">level 1: 8 ticks per slot</text><text x="300" y="218">level 0: 1 tick per slot</text><text x="200" y="242" font-size="15">now = 21: E fires</text></g>
<g stroke="var(--acc)" stroke-width="4"><path id="cursor-1" d="M100 110L148 110"/><path id="cursor-0" d="M300 110L266 144"/></g>
</svg>
:::
:::

A cascade is just a second insert. The timer keeps its absolute expiry, and at tick 16 only 5 ticks remain, so it lands on level 0. On a boundary tick, cascade first and then fire the level-0 slot. Otherwise a timer due at tick 16 would be missed.

Try other values. Watch what happens when the expiry is a multiple of 8.

:::explore "Where does a timer go?"
now = slider 0..63 start 3 "current tick"
delay = slider 1..63 start 18 "delay in ticks"
show "expiry tick" = now + delay
show "level at insert" = min(1, floor(delay / 8))
show "slot at insert" = min(1, floor(delay / 8)) * (floor((now + delay) / 8) % 8) + (1 - min(1, floor(delay / 8))) * ((now + delay) % 8)
show "final level-0 slot" = (now + delay) % 8
say delay >= 8 ? "Starts on level 1 and cascades at the start of its 8-tick block" : "Goes straight to level 0"
say delay >= 8 && (now + delay) % 8 == 0 ? "It cascades and fires on the same tick" : "It fires when the level-0 cursor reaches its slot"
:::

More levels extend the range quickly. The classic Linux wheel [split a 32-bit timeout as 8+6+6+6+6 bits](https://pncnmnp.github.io/blogs/timing-wheels.html): one level of 256 buckets and four of 64. A timer moves down at most once per level. A timer cancelled before its higher-level slot comes up never moves at all.

Cascading is not the only design. Linux later changed its wheel so that [higher-level timers expire in place, with lower precision](https://pncnmnp.github.io/blogs/timing-wheels.html). That trade suits timeouts that may fire a little late. The wheel here cascades, so it keeps tick accuracy.

## A small wheel in Rust

The program below has three levels of eight slots each. It covers delays of up to 511 ticks and uses only the standard library.

The slot lists do not own any timers. Every timer lives in one `Vec` called `entries`, used as a slab: freed positions go on a free list and get reused. A slot is just a `Vec<usize>` of indices into the slab.

Each entry remembers its level, slot and position in that slot's list. So `cancel` never searches. It jumps to the list, calls `swap_remove`, and updates the position of the one index that moved.

Reuse creates a hazard. You hold a handle to timer E, E is cancelled, and a new timer D takes the same slab position. A second cancel of E must not kill D. To prevent this, each entry has a generation number that goes up every time the entry is freed. A handle carries the generation it was born with. If the two differ, the handle is stale and `cancel` does nothing.

Run it and follow timer C. It starts 100 ticks out and falls twice before it fires.

:::codebase "A three-level timer wheel"
```rust filename="src/main.rs" run="true"
mod wheel;
use wheel::Wheel;

fn main() {
    let mut w = Wheel::default();
    for _ in 0..3 {
        w.tick();
    }
    w.insert(5, "A");
    let e = w.insert(18, "E");
    w.insert(18, "B"); // same slot as E
    let c = w.insert(100, "C");

    println!("cancel E: {:?}", w.cancel(e));
    w.insert(30, "D"); // reuses E's entry
    println!("cancel E again: {:?}", w.cancel(e));

    let mut last = None;
    while w.now < 110 {
        let fired = w.tick();
        let place = w.locate(c);
        if place != last {
            if let Some((level, slot)) = place {
                println!("tick {:>3}: C is on level {level}, slot {slot}", w.now);
            }
            last = place;
        }
        for name in fired {
            println!("tick {:>3}: {name} fires", w.now);
        }
    }
}
```
```rust filename="src/wheel.rs"
const BITS: u32 = 3; // 8 slots per level
const SLOTS: usize = 1 << BITS;
const LEVELS: usize = 3; // delays below 8^3 = 512

#[derive(Clone, Copy)]
pub struct Handle {
    idx: usize,
    generation: u32,
}

struct Entry {
    generation: u32,
    expiry: u64,
    level: usize,
    slot: usize,
    pos: usize,
    value: Option<&'static str>,
}

#[derive(Default)]
pub struct Wheel {
    pub now: u64,
    entries: Vec<Entry>,
    free: Vec<usize>,
    slots: [[Vec<usize>; SLOTS]; LEVELS],
}

impl Wheel {
    pub fn insert(&mut self, delay: u64, value: &'static str) -> Handle {
        assert!(delay < 1 << (BITS * LEVELS as u32), "delay out of range");
        let idx = self.free.pop().unwrap_or_else(|| {
            self.entries.push(Entry { generation: 0, expiry: 0, level: 0, slot: 0, pos: 0, value: None });
            self.entries.len() - 1
        });
        let e = &mut self.entries[idx];
        e.expiry = self.now + delay.max(1);
        e.value = Some(value);
        let generation = e.generation;
        self.place(idx);
        Handle { idx, generation }
    }

    fn place(&mut self, idx: usize) {
        let expiry = self.entries[idx].expiry;
        let delta = expiry - self.now;
        let mut level = 0;
        while delta >> (BITS * (level as u32 + 1)) != 0 {
            level += 1;
        }
        let slot = (expiry >> (BITS * level as u32)) as usize % SLOTS;
        let e = &mut self.entries[idx];
        (e.level, e.slot, e.pos) = (level, slot, self.slots[level][slot].len());
        self.slots[level][slot].push(idx);
    }

    pub fn cancel(&mut self, h: Handle) -> Option<&'static str> {
        let e = self.entries.get(h.idx)?;
        if e.generation != h.generation {
            return None;
        }
        let (level, slot, pos) = (e.level, e.slot, e.pos);
        let list = &mut self.slots[level][slot];
        list.swap_remove(pos);
        if let Some(&moved) = list.get(pos) {
            self.entries[moved].pos = pos;
        }
        self.release(h.idx)
    }

    fn release(&mut self, idx: usize) -> Option<&'static str> {
        let e = &mut self.entries[idx];
        e.generation = e.generation.wrapping_add(1);
        self.free.push(idx);
        e.value.take()
    }

    pub fn tick(&mut self) -> Vec<&'static str> {
        self.now += 1;
        // Cascade first, highest level first.
        for level in (1..LEVELS).rev() {
            let shift = BITS * level as u32;
            if self.now % (1 << shift) == 0 {
                let slot = (self.now >> shift) as usize % SLOTS;
                for idx in std::mem::take(&mut self.slots[level][slot]) {
                    self.place(idx);
                }
            }
        }
        let due = std::mem::take(&mut self.slots[0][self.now as usize % SLOTS]);
        due.into_iter().filter_map(|idx| self.release(idx)).collect()
    }

    /// (level, slot) of a live timer, for the demo.
    pub fn locate(&self, h: Handle) -> Option<(usize, usize)> {
        let e = &self.entries[h.idx];
        (e.generation == h.generation).then_some((e.level, e.slot))
    }
}
```
:::step src/wheel.rs 11-26
The slab owns the timers. The slots hold only indices.
:::
:::step src/wheel.rs 29-41
**Insert.** Take a free entry or grow the slab. Store the absolute expiry, then place it. A delay of zero becomes one, because the current slot has already fired.
:::
:::step src/wheel.rs 43-54
**Place.** The remaining time picks the level. The expiry's bits pick the slot. The entry records where it went.
:::
:::step src/wheel.rs 56-68
**Cancel.** Check the generation, `swap_remove`, then fix the position of whichever index filled the hole.
:::
:::step src/wheel.rs 70-75
**Release.** Cancelling and firing both end here. Bumping the generation makes every old handle stale.
:::
:::step src/wheel.rs 77-91
**Tick.** Empty any higher-level slot that starts now and place its timers again. Then fire the level-0 slot.
:::
:::step src/main.rs 14-16
The first cancel returns `Some("E")`. D then reuses E's entry, so the second cancel returns `None` and D survives.
:::
:::

C starts on level 2. At tick 64 it has 39 ticks left and drops to level 1. At tick 96 it has 7 left and drops to level 0. It fires at tick 103.

Insert and cancel do a fixed amount of work, apart from the occasional `Vec` growth. A tick costs more when a slot is full, because each timer in it has to be moved or fired.

:::callout warn "Before you copy this"
A `u32` generation wraps after 2³² reuses of one entry, and a very old handle could then match again. `std::mem::take` also throws away each slot's buffer, so later inserts allocate again. A production wheel would keep those buffers, or link the entries into lists inside the slab.
:::

## One thread, a million timeouts

A wheel is only a data structure. To make it a service, give it to one thread. Other threads never touch it. They send `Start` and `Cancel` commands over an `mpsc` channel. The channel does its own synchronisation, so the wheel needs no lock.

:::flow "The timer thread and its neighbours"
@about Request threads send commands to the timer thread, which alone owns the wheel. It sends expired timers to a worker thread that runs the callbacks.
@direction down
callers fnc: Request threads
commands: Command channel
timer acc: Timer thread
wheel: Timer wheel
fired: Fired channel
worker vio: Callback worker
@box Owned by one thread: timer, wheel
callers -> commands: start, cancel
commands -> timer: recv_timeout
timer -> wheel: insert, remove, tick
timer -> fired: expired timers
fired -> worker: recv
@step callers, callers -> commands, commands: A caller sends a command.
@step commands -> timer, timer: The timer thread wakes for a command or for the next tick.
@step timer -> wheel, wheel: It advances the wheel to the present, then applies the command.
@step timer -> fired, fired, fired -> worker, worker: Expired timers go to a worker, which runs the slow part.
:::

The thread sleeps in `recv_timeout` until the next tick is due. A command wakes it early.

The operating system may also wake it late. So don't count one tick per wake-up. Keep an absolute deadline, `next`, and tick until it is in the future. A late thread then runs several ticks back to back, and delays do not drift.

Callbacks must not run on this thread. One slow callback would hold up every other timer and every command. The timer thread only sends the expired value onwards.

The program below runs on its own. To keep it short, a `BTreeMap` stands in for the wheel, with the same `insert`, `cancel` and `tick` operations. In your service, use the wheel from the previous section.

```rust run="true"
use std::collections::BTreeMap;
use std::sync::mpsc::{self, Receiver, RecvTimeoutError, Sender};
use std::thread;
use std::time::{Duration, Instant};

const TICK: Duration = Duration::from_millis(10);

#[derive(Clone, Copy)]
struct Handle(u64, u64); // (expiry, id)

// Stand-in for the timer wheel.
#[derive(Default)]
struct Wheel {
    now: u64,
    next_id: u64,
    timers: BTreeMap<(u64, u64), &'static str>,
}

impl Wheel {
    fn insert(&mut self, delay: u64, name: &'static str) -> Handle {
        self.next_id += 1;
        let h = Handle(self.now + delay.max(1), self.next_id);
        self.timers.insert((h.0, h.1), name);
        h
    }
    fn cancel(&mut self, h: Handle) {
        self.timers.remove(&(h.0, h.1));
    }
    fn tick(&mut self) -> Vec<&'static str> {
        self.now += 1;
        let later = self.timers.split_off(&(self.now + 1, 0));
        std::mem::replace(&mut self.timers, later).into_values().collect()
    }
}

enum Command {
    Start(Duration, &'static str, Sender<Handle>),
    Cancel(Handle),
}

fn run_timer(commands: Receiver<Command>, fired: Sender<&'static str>) {
    let mut wheel = Wheel::default();
    let mut next = Instant::now() + TICK;
    loop {
        let wait = next.saturating_duration_since(Instant::now());
        let received = commands.recv_timeout(wait);

        // Catch up first, so a new delay starts from the present.
        while Instant::now() >= next {
            for name in wheel.tick() {
                let _ = fired.send(name);
            }
            next += TICK;
        }

        match received {
            Ok(Command::Start(delay, name, reply)) => {
                // Round up, plus one for the tick already in progress.
                let ticks = delay.as_nanos().div_ceil(TICK.as_nanos()) as u64 + 1;
                let _ = reply.send(wheel.insert(ticks, name));
            }
            Ok(Command::Cancel(handle)) => wheel.cancel(handle),
            Err(RecvTimeoutError::Timeout) => {}
            // Every caller is gone. Pending timers are dropped.
            Err(RecvTimeoutError::Disconnected) => return,
        }
    }
}

fn main() {
    let (commands, command_rx) = mpsc::channel();
    let (fired_tx, fired) = mpsc::channel();
    let timer = thread::spawn(move || run_timer(command_rx, fired_tx));
    let worker = thread::spawn(move || {
        for name in fired {
            println!("fired: {name}");
            thread::sleep(Duration::from_millis(50)); // slow callback
        }
    });

    let start = |ms, name| {
        let (reply, handle) = mpsc::channel();
        let delay = Duration::from_millis(ms);
        commands.send(Command::Start(delay, name, reply)).unwrap();
        handle.recv().unwrap()
    };
    start(100, "request A");
    let b = start(50, "request B");
    commands.send(Command::Cancel(b)).unwrap(); // B's reply arrived

    thread::sleep(Duration::from_millis(200));
    drop(commands); // shut down
    timer.join().unwrap();
    worker.join().unwrap();
}
```

This loop wakes on every tick, even when the wheel is empty. You can block on `recv` while there are no timers. If you do, reset `next` on waking, or the thread will replay all the idle ticks.

The fired channel is unbounded. If callbacks arrive faster than the worker can run them, it grows. A bounded `sync_channel` limits memory, but a blocking `send` would stall the timer thread. Use `try_send` and decide what happens to the overflow.

TODO: you — if you have load-tested this with the real wheel and a million pending timers, add the tick length, memory use and firing lateness.

:::callout warn "Cancel can lose the race"
A timer may already be in the fired channel when its `Cancel` arrives. The callback will still run. Make callbacks check that the request is still pending, or make them safe to run late.
:::

## When the heap is the better choice

The wheel wins when there are many timers and most are cancelled. Change that workload and a binary heap is often the better tool.

- **You have few timers.** With 100 timers, `log₂ n` is about 7. That is cheap, and `std` already has `BinaryHeap`. Wrap entries in `Reverse` to get the earliest deadline first.
- **Most timers fire.** Think of scheduled jobs or retry backoffs. Each entry has to come out anyway, so fast cancel buys you little.
- **You need fine precision.** A heap can store the exact `Instant`. A wheel rounds to a tick. The operating system still limits how precisely you wake.
- **You need strict order.** A heap pops the earliest deadline first. Timers in one wheel slot share a tick, and the list need not be sorted by deadline.
- **Delays are sparse and very spread out.** Ten timers spread between milliseconds and weeks would need several mostly empty levels.
- **The thread should sleep until the next deadline.** Peek at the top of the heap and pass the remaining time to `recv_timeout`. There are no idle ticks. A new command still wakes the thread early.

Cancel is the awkward part of a heap. `BinaryHeap` has no cheap way to remove an arbitrary entry. The usual workaround is to mark the timer as cancelled and discard it when it reaches the top. Until then it takes up memory. With long timeouts and quick replies, the heap can be mostly dead entries.

:::matrix
| | Binary heap | Single wheel | Hierarchical wheel |
|---|---|---|---|
| Start a timer | O(log n) | O(1) | O(1) for a fixed number of levels |
| Cancel | Mark now and pop later, or O(log n) with an indexed heap | O(1) with a handle | O(1) with a handle |
| Precision | Exact deadline stored | One tick | One tick if timers cascade down |
| Long delays | No special case | Overflow list or round counter | Higher levels, up to the wheel's range |
| Finding the next deadline | Look at the top | Scan slots | Scan levels and slots |
| Good fit | Few, firing or sparse timers | Many short, bounded delays | Many cancelled timers with mixed delays |
:::

Precision is also something a hierarchical wheel can trade away. The current Linux design [expires higher-level timers in place](https://pncnmnp.github.io/blogs/timing-wheels.html) instead of cascading them, so longer timeouts are less precise.

There is one more option. If every timeout has the same duration, deadlines arrive in the order you create them. [A plain FIFO queue is enough](https://docs.rs/nexus-timer/latest/nexus_timer/). You still need a way to cancel, such as a linked list with handles or lazy marking.

:::flow "Choosing a timer structure"
@about A chain of questions. Equal delays lead to a FIFO queue. Few or mostly firing timers, a need for exact timing, or sparse delays lead to a heap. Otherwise the range of delays decides between a single and a hierarchical wheel.
@direction down
same: Same delay for every timer?
few: Few timers, or most fire?
exact: Exact time, order or no ticks?
sparse: Sparse over a huge range?
range: All delays fit in one turn?
fifo grn: FIFO queue
heap acc: Binary heap
single vio: Single wheel
multi fnc: Hierarchical wheel
same -> fifo: yes
same -> few: no
few -> heap: yes
few -> exact: no
exact -> heap: yes
exact -> sparse: no
sparse -> heap: yes
sparse -> range: no
range -> single: yes
range -> multi: no
:::

You can also combine the two. Kafka's design keeps timers in wheel buckets and puts the buckets, not the individual timers, in a priority queue. That queue tells the thread how long it can sleep.

:::link-card "https://www.confluent.io/blog/apache-kafka-purgatory-hierarchical-timing-wheels/" "Apache Kafka, Purgatory, and Hierarchical Timing Wheels"
Confluent's account of how Kafka tracks delayed requests with timing wheels.
:::
