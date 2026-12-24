:::meta-pills
Topic | TCP congestion control
Algorithms | Reno · CUBIC · BBR
Lab | a Python simulator you can run
Platform | Linux
:::

Put a server and a client 40 ms apart on a 100 Mbit/s path that loses 1% of packets at random. The textbook TCP algorithm will move data at about 4 Mbit/s. Take the loss away, give the bottleneck a big buffer, and the same algorithm fills the link, then adds hundreds of milliseconds of delay to everything else sharing it. Both failures come from one decision the sender makes continuously: how much data to have in flight.

:::grid
:::gitem Too little in flight
A lossy 100 Mbit/s path crawls at about 4 Mbit/s. The link sits almost idle.
:::
:::gitem Too much in flight
A big buffer fills up. Throughput looks perfect while everything else waits hundreds of milliseconds.
:::
:::gitem Just right
One bandwidth-delay product in flight: full link, empty queue. Nobody tells the sender what that number is.
:::
:::

This post follows that decision from the first packet to BBR, by hand and then in a small simulator.

:::now-chips
*cwnd
*BDP
slow start
AIMD
RACK-TLP
bufferbloat
CUBIC
BBR
fairness
:::

:::eyebrow part one · the window
:::

## The number everything hangs on

A TCP sender's unacknowledged data is limited by the smaller of two windows. The **receive window** is what the receiver says it can buffer. The **congestion window** (`cwnd`) is the sender's estimate of what the network can take. Congestion control is the rules for `cwnd`.

Since at most one window of data can be delivered per round trip, throughput is at most `window / RTT`. To fill a path you need a window of at least bandwidth times round-trip time, the **bandwidth-delay product** (BDP).

:::matrix
| Bottleneck | Base RTT | BDP | In 1500-byte packets |
|---|---|---|---|
| 10 Mbit/s | 40 ms | 50 kB | 33 |
| 100 Mbit/s | 40 ms | 500 kB | 333 |
| 100 Mbit/s | 100 ms | 1.25 MB | 833 |
| 1 Gbit/s | 100 ms | 12.5 MB | 8,333 |
:::

:::math
\text{BDP} = \text{bandwidth} \times \text{RTT}, \qquad \text{throughput} \le \frac{\text{window}}{\text{RTT}}
:::

:::callout warn "Check the buffers before you blame the algorithm"
The last row has a practical catch. Linux autotunes socket buffers up to the maximum in `tcp_wmem` and `tcp_rmem`. The documented default maximum for the send side is between 64 KB and 4 MB depending on RAM. A 4 MB window over 100 ms is at most 320 Mbit/s, whatever the congestion control does.
:::

Picture the path as one slow link with a queue in front of it. A sender's packets wait in the bottleneck's buffer, cross the slow link, and each one is acknowledged back.

:::mermaid
flowchart LR
  S[Sender cwnd] -->|data| Q[Bottleneck queue]
  Q -->|link rate| R[Receiver]
  R -->|ACKs| S
  Q -->|queue full| D[Dropped]
:::

As you raise the amount in flight, the path goes through three regimes.

:::matrix
| In flight | Queue | Throughput | RTT |
|---|---|---|---|
| Below BDP | empty | grows with the window | base RTT |
| BDP to BDP + buffer | growing | flat at link rate | grows with the window |
| Above BDP + buffer | full, dropping | flat at link rate | at its maximum |
:::

:::diagram "The three regimes as the amount in flight rises"
<svg viewBox="0 0 640 276" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Throughput and RTT against data in flight">
<defs><marker id="tcc-reg" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="120" y="42" width="86" height="168" fill="var(--fnc-bg)"/>
<rect x="206" y="42" width="90" height="168" fill="var(--acc-bg)"/>
<line x1="34" y1="210" x2="306" y2="210" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-reg)"/>
<line x1="34" y1="210" x2="34" y2="30" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-reg)"/>
<text x="44" y="26" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="700">throughput</text>
<line x1="120" y1="42" x2="120" y2="210" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="4 4"/>
<line x1="206" y1="42" x2="206" y2="210" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="4 4"/>
<text x="120" y="226" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">BDP</text>
<text x="206" y="226" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">BDP+buf</text>
<text x="286" y="244" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">in flight</text>
<text x="77" y="58" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">empty</text>
<text x="163" y="58" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">growing</text>
<text x="251" y="58" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">dropping</text>
<rect x="438" y="42" width="86" height="168" fill="var(--fnc-bg)"/>
<rect x="524" y="42" width="90" height="168" fill="var(--acc-bg)"/>
<line x1="352" y1="210" x2="624" y2="210" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-reg)"/>
<line x1="352" y1="210" x2="352" y2="30" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-reg)"/>
<text x="362" y="26" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="700">round-trip time</text>
<line x1="438" y1="42" x2="438" y2="210" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="4 4"/>
<line x1="524" y1="42" x2="524" y2="210" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="4 4"/>
<text x="438" y="226" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">BDP</text>
<text x="524" y="226" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">BDP+buf</text>
<text x="604" y="244" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">in flight</text>
<text x="395" y="58" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">empty</text>
<text x="481" y="58" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">growing</text>
<text x="569" y="58" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">dropping</text>
<polyline points="34.0,210.0 120.0,90.0 296.0,90.0" fill="none" stroke="var(--acc)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
<text x="163" y="82" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">link rate</text>
<polyline points="352.0,165.0 438.0,165.0 524.0,90.0 614.0,90.0" fill="none" stroke="var(--acc)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
<text x="395" y="156" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">base RTT</text>
<text x="568" y="82" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">maximum</text>
<circle cx="120" cy="90" r="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.5"/>
<circle cx="438" cy="165" r="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.5"/>
<text x="320" y="266" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">the ringed point is the goal: full throughput, no queue</text>
</svg>
:::

The ideal operating point is the first boundary: exactly one BDP in flight. Full throughput, no queue. The trouble is that the sender knows neither the bandwidth nor the base RTT, and both can change while it is sending. All it sees is a stream of ACKs.

ACKs do give one thing free. They come back at the rate packets leave the bottleneck, so a sender that releases one new packet per ACK is automatically matched to the link. This is **ACK clocking**. The window decides how many packets are in that loop.

:::quote "Van Jacobson — Congestion Avoidance and Control, 1988"
A new packet isn't put into the network until an old packet leaves.
:::

:::aside ⏱️ "The ACK clock"
I am the only metronome the sender gets for free. I tick at the speed of the slowest link, and I never say how many dancers belong on the floor.
:::

## Slow start

A new connection knows nothing, so it starts small and doubles. Linux starts with a window of 10 segments, as in RFC 6928. Each ACK grows the window by the number of segments it acknowledged, so the window doubles every round trip.

Follow a 1 MB response with 1448 bytes of payload per segment, which is 691 segments.

:::matrix
| Round trip | cwnd | Segments sent so far |
|---|---|---|
| 1 | 10 | 10 |
| 2 | 20 | 30 |
| 3 | 40 | 70 |
| 4 | 80 | 150 |
| 5 | 160 | 310 |
| 6 | 320 | 630 |
| 7 | 640 | 691, done |
:::

Seven round trips, 280 ms at 40 ms RTT, plus the handshake. A faster link would not change it. For short transfers, latency and the initial window matter and bandwidth mostly does not.

:::now-progress
# 1 MB response: share of 691 segments sent after each round trip
round trip 1 (10 segments) | 1 | blue
round trip 2 (30) | 4 | blue
round trip 3 (70) | 10 | blue
round trip 4 (150) | 22 | purple
round trip 5 (310) | 45 | purple
round trip 6 (630) | 91 | acc
round trip 7 (691, done) | 100 | acc
:::

:::callout info "Long-lived connections are not exempt"
With `tcp_slow_start_after_idle` at its default of 1, a connection that sits idle for longer than its retransmission timeout has its window shrunk before it sends again.
:::

Doubling stops at a threshold, `ssthresh`, above which the sender is in **congestion avoidance**. The threshold starts infinite, so the first exit is a loss or an early-exit heuristic. Waiting for loss is brutal, because by then you have been sending at twice the sustainable rate for a round trip. Linux's CUBIC uses a heuristic called HyStart, which leaves slow start when rising RTT or the spacing of ACKs suggests the pipe is full.

## AIMD

In congestion avoidance, classic Reno (RFC 5681) does two things.

:::signals
:::signal Additive increase
Grow cwnd by about one segment per round trip. Probe gently for room.
:::
:::signal Multiplicative decrease
On a loss, halve it. Get out of the way fast.
:::
:::

That gives the famous sawtooth. Take the 10 Mbit/s, 40 ms path with a buffer of 33 packets, one BDP. The path holds about 33 packets on the wire plus 33 in the queue. The window climbs to about 67, one packet overflows, and the window halves to about 33. That is exactly the BDP, so the queue empties and the link stays full. Climbing back takes 33 round trips, with RTT stretching from 40 ms to 80 ms along the way, so roughly two seconds per tooth.

Step through the whole life of one window, from the first doubling to the worst case.

:::diagram-sequence
:::step "Slow start: 10, 20, 40 and the window keeps doubling every round trip until something gives."
<svg viewBox="0 0 640 280" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Congestion window, step 1">
<defs><marker id="tcc-saw0" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<line x1="50" y1="215" x2="628" y2="215" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-saw0)"/>
<line x1="50" y1="215" x2="50" y2="26" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-saw0)"/>
<text x="14" y="18" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">cwnd (packets)</text>
<text x="620" y="232" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">time, in round trips (schematic)</text>
<line x1="50" y1="54.20000000000002" x2="622" y2="54.20000000000002" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4"/>
<line x1="50" y1="135.8" x2="622" y2="135.8" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4"/>
<text x="44" y="58.20000000000002" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">67</text>
<text x="44" y="139.8" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">33</text>
<text x="44" y="195.0" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">10</text>
<text x="622" y="48.20000000000002" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">BDP + buffer: overflow</text>
<text x="622" y="129.8" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">BDP: link just full</text>
<polyline points="60.0,191.0 80.0,167.0 100.0,119.0 122.0,54.2" fill="none" stroke="var(--acc)" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>
<text x="100" y="172" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">slow start</text>
<rect x="10" y="244" width="620" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="320" y="262" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">cwnd doubles: each ACK adds what it acknowledged</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 350" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Congestion window, step 1">
<defs><marker id="tcc-saw0" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<line x1="36" y1="262" x2="364" y2="262" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-saw0)" />
<line x1="36" y1="262" x2="36" y2="50" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-saw0)" />
<text x="8" y="16" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">cwnd (packets)</text>
<text x="364" y="281" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">time, in round trips (schematic)</text>
<line x1="36" y1="81.6" x2="360.6" y2="81.6" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" />
<line x1="36" y1="173.2" x2="360.6" y2="173.2" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" />
<text x="30" y="86.4" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">67</text>
<text x="30" y="177.9" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">33</text>
<text x="30" y="239.8" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">10</text>
<text x="364" y="16" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">67 = BDP + buffer: overflow</text>
<text x="364" y="34" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">33 = BDP: link just full</text>
<polyline points="41.7,235.1 53,208.2 64.4,154.3 76.9,81.6" fill="none" stroke="var(--acc)" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round" />
<text x="84" y="213.8" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="700">slow start</text>
<rect x="8" y="294" width="356" height="46" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" />
<text x="186" y="312.7" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">cwnd doubles: each ACK</text>
<text x="186" y="330.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">adds what it acknowledged</text>
</svg>
:::
:::step "The pipe holds 33 packets and the buffer 33 more. At about 67, one packet overflows."
<svg viewBox="0 0 640 280" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Congestion window, step 2">
<defs><marker id="tcc-saw1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<line x1="50" y1="215" x2="628" y2="215" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-saw1)"/>
<line x1="50" y1="215" x2="50" y2="26" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-saw1)"/>
<text x="14" y="18" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">cwnd (packets)</text>
<text x="620" y="232" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">time, in round trips (schematic)</text>
<line x1="50" y1="54.20000000000002" x2="622" y2="54.20000000000002" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4"/>
<line x1="50" y1="135.8" x2="622" y2="135.8" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4"/>
<text x="44" y="58.20000000000002" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">67</text>
<text x="44" y="139.8" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">33</text>
<text x="44" y="195.0" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">10</text>
<text x="622" y="48.20000000000002" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">BDP + buffer: overflow</text>
<text x="622" y="129.8" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">BDP: link just full</text>
<polyline points="60.0,191.0 80.0,167.0 100.0,119.0 122.0,54.2" fill="none" stroke="var(--fnc)" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>
<polyline points="117.0,49.2 127.0,59.2" fill="none" stroke="var(--acc)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
<polyline points="117.0,59.2 127.0,49.2" fill="none" stroke="var(--acc)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
<text x="122" y="40" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">drop</text>
<rect x="10" y="244" width="620" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="320" y="262" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">drop: later packets trigger duplicate ACKs</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 350" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Congestion window, step 2">
<defs><marker id="tcc-saw1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<line x1="36" y1="262" x2="364" y2="262" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-saw1)" />
<line x1="36" y1="262" x2="36" y2="50" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-saw1)" />
<text x="8" y="16" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">cwnd (packets)</text>
<text x="364" y="281" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">time, in round trips (schematic)</text>
<line x1="36" y1="81.6" x2="360.6" y2="81.6" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" />
<line x1="36" y1="173.2" x2="360.6" y2="173.2" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" />
<text x="30" y="86.4" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">67</text>
<text x="30" y="177.9" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">33</text>
<text x="30" y="239.8" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">10</text>
<text x="364" y="16" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">67 = BDP + buffer: overflow</text>
<text x="364" y="34" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">33 = BDP: link just full</text>
<polyline points="41.7,235.1 53,208.2 64.4,154.3 76.9,81.6" fill="none" stroke="var(--fnc)" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" />
<polyline points="74,76 79.7,87.2" fill="none" stroke="var(--acc)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
<polyline points="74,87.2 79.7,76" fill="none" stroke="var(--acc)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
<text x="76.9" y="65.9" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="700">drop</text>
<rect x="8" y="294" width="356" height="46" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" />
<text x="186" y="321.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">drop: later packets trigger duplicate ACKs</text>
</svg>
:::
:::step "Third duplicate ACK. Retransmit and halve to about 33, which is exactly the BDP: the queue empties, the link stays full."
<svg viewBox="0 0 640 280" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Congestion window, step 3">
<defs><marker id="tcc-saw2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<line x1="50" y1="215" x2="628" y2="215" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-saw2)"/>
<line x1="50" y1="215" x2="50" y2="26" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-saw2)"/>
<text x="14" y="18" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">cwnd (packets)</text>
<text x="620" y="232" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">time, in round trips (schematic)</text>
<line x1="50" y1="54.20000000000002" x2="622" y2="54.20000000000002" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4"/>
<line x1="50" y1="135.8" x2="622" y2="135.8" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4"/>
<text x="44" y="58.20000000000002" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">67</text>
<text x="44" y="139.8" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">33</text>
<text x="44" y="195.0" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">10</text>
<text x="622" y="48.20000000000002" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">BDP + buffer: overflow</text>
<text x="622" y="129.8" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">BDP: link just full</text>
<polyline points="60.0,191.0 80.0,167.0 100.0,119.0 122.0,54.2" fill="none" stroke="var(--fnc)" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>
<polyline points="122.0,54.2 136.0,135.8" fill="none" stroke="var(--acc)" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>
<polyline points="117.0,49.2 127.0,59.2" fill="none" stroke="var(--fnc)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
<polyline points="117.0,59.2 127.0,49.2" fill="none" stroke="var(--fnc)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
<text x="170" y="160" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">halve</text>
<rect x="10" y="244" width="620" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="320" y="262" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">multiplicative decrease: cwnd / 2</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 350" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Congestion window, step 3">
<defs><marker id="tcc-saw2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<line x1="36" y1="262" x2="364" y2="262" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-saw2)" />
<line x1="36" y1="262" x2="36" y2="50" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-saw2)" />
<text x="8" y="16" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">cwnd (packets)</text>
<text x="364" y="281" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">time, in round trips (schematic)</text>
<line x1="36" y1="81.6" x2="360.6" y2="81.6" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" />
<line x1="36" y1="173.2" x2="360.6" y2="173.2" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" />
<text x="30" y="86.4" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">67</text>
<text x="30" y="177.9" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">33</text>
<text x="30" y="239.8" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">10</text>
<text x="364" y="16" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">67 = BDP + buffer: overflow</text>
<text x="364" y="34" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">33 = BDP: link just full</text>
<polyline points="41.7,235.1 53,208.2 64.4,154.3 76.9,81.6" fill="none" stroke="var(--fnc)" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" />
<polyline points="76.9,81.6 84.8,173.2" fill="none" stroke="var(--acc)" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round" />
<polyline points="74,76 79.7,87.2" fill="none" stroke="var(--fnc)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
<polyline points="74,87.2 79.7,76" fill="none" stroke="var(--fnc)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
<text x="104.1" y="200.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="700">halve</text>
<rect x="8" y="294" width="356" height="46" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" />
<text x="186" y="321.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">multiplicative decrease: cwnd / 2</text>
</svg>
:::
:::step "Congestion avoidance. One segment per round trip, 33 round trips back up, RTT stretching from 40 ms to 80 ms."
<svg viewBox="0 0 640 280" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Congestion window, step 4">
<defs><marker id="tcc-saw3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<line x1="50" y1="215" x2="628" y2="215" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-saw3)"/>
<line x1="50" y1="215" x2="50" y2="26" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-saw3)"/>
<text x="14" y="18" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">cwnd (packets)</text>
<text x="620" y="232" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">time, in round trips (schematic)</text>
<line x1="50" y1="54.20000000000002" x2="622" y2="54.20000000000002" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4"/>
<line x1="50" y1="135.8" x2="622" y2="135.8" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4"/>
<text x="44" y="58.20000000000002" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">67</text>
<text x="44" y="139.8" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">33</text>
<text x="44" y="195.0" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">10</text>
<text x="622" y="48.20000000000002" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">BDP + buffer: overflow</text>
<text x="622" y="129.8" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">BDP: link just full</text>
<polyline points="60.0,191.0 80.0,167.0 100.0,119.0 122.0,54.2" fill="none" stroke="var(--fnc)" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>
<polyline points="122.0,54.2 136.0,135.8" fill="none" stroke="var(--fnc)" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>
<polyline points="136.0,135.8 270.0,54.2" fill="none" stroke="var(--acc)" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>
<polyline points="117.0,49.2 127.0,59.2" fill="none" stroke="var(--fnc)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
<polyline points="117.0,59.2 127.0,49.2" fill="none" stroke="var(--fnc)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
<text x="196" y="70" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">+1 / RTT</text>
<rect x="10" y="244" width="620" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="320" y="262" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">additive increase: +1 segment per RTT</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 350" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Congestion window, step 4">
<defs><marker id="tcc-saw3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<line x1="36" y1="262" x2="364" y2="262" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-saw3)" />
<line x1="36" y1="262" x2="36" y2="50" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-saw3)" />
<text x="8" y="16" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">cwnd (packets)</text>
<text x="364" y="281" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">time, in round trips (schematic)</text>
<line x1="36" y1="81.6" x2="360.6" y2="81.6" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" />
<line x1="36" y1="173.2" x2="360.6" y2="173.2" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" />
<text x="30" y="86.4" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">67</text>
<text x="30" y="177.9" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">33</text>
<text x="30" y="239.8" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">10</text>
<text x="364" y="16" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">67 = BDP + buffer: overflow</text>
<text x="364" y="34" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">33 = BDP: link just full</text>
<polyline points="41.7,235.1 53,208.2 64.4,154.3 76.9,81.6" fill="none" stroke="var(--fnc)" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" />
<polyline points="76.9,81.6 84.8,173.2" fill="none" stroke="var(--fnc)" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" />
<polyline points="84.8,173.2 160.8,81.6" fill="none" stroke="var(--acc)" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round" />
<polyline points="74,76 79.7,87.2" fill="none" stroke="var(--fnc)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
<polyline points="74,87.2 79.7,76" fill="none" stroke="var(--fnc)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
<text x="132" y="159.9" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="700">+1 / RTT</text>
<rect x="8" y="294" width="356" height="46" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" />
<text x="186" y="321.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">additive increase: +1 segment per RTT</text>
</svg>
:::
:::step "And again. Roughly two seconds per tooth: the famous Reno sawtooth."
<svg viewBox="0 0 640 280" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Congestion window, step 5">
<defs><marker id="tcc-saw4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<line x1="50" y1="215" x2="628" y2="215" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-saw4)"/>
<line x1="50" y1="215" x2="50" y2="26" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-saw4)"/>
<text x="14" y="18" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">cwnd (packets)</text>
<text x="620" y="232" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">time, in round trips (schematic)</text>
<line x1="50" y1="54.20000000000002" x2="622" y2="54.20000000000002" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4"/>
<line x1="50" y1="135.8" x2="622" y2="135.8" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4"/>
<text x="44" y="58.20000000000002" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">67</text>
<text x="44" y="139.8" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">33</text>
<text x="44" y="195.0" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">10</text>
<text x="622" y="48.20000000000002" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">BDP + buffer: overflow</text>
<text x="622" y="129.8" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">BDP: link just full</text>
<polyline points="60.0,191.0 80.0,167.0 100.0,119.0 122.0,54.2" fill="none" stroke="var(--fnc)" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>
<polyline points="122.0,54.2 136.0,135.8" fill="none" stroke="var(--fnc)" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>
<polyline points="136.0,135.8 270.0,54.2" fill="none" stroke="var(--fnc)" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>
<polyline points="270.0,54.2 282.0,135.8 394.0,54.2 406.0,135.8" fill="none" stroke="var(--acc)" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>
<polyline points="117.0,49.2 127.0,59.2" fill="none" stroke="var(--fnc)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
<polyline points="117.0,59.2 127.0,49.2" fill="none" stroke="var(--fnc)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
<text x="340" y="44" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">sawtooth</text>
<rect x="10" y="244" width="620" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="320" y="262" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">halve, climb, halve, climb</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 350" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Congestion window, step 5">
<defs><marker id="tcc-saw4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<line x1="36" y1="262" x2="364" y2="262" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-saw4)" />
<line x1="36" y1="262" x2="36" y2="50" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-saw4)" />
<text x="8" y="16" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">cwnd (packets)</text>
<text x="364" y="281" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">time, in round trips (schematic)</text>
<line x1="36" y1="81.6" x2="360.6" y2="81.6" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" />
<line x1="36" y1="173.2" x2="360.6" y2="173.2" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" />
<text x="30" y="86.4" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">67</text>
<text x="30" y="177.9" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">33</text>
<text x="30" y="239.8" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">10</text>
<text x="364" y="16" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">67 = BDP + buffer: overflow</text>
<text x="364" y="34" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">33 = BDP: link just full</text>
<polyline points="41.7,235.1 53,208.2 64.4,154.3 76.9,81.6" fill="none" stroke="var(--fnc)" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" />
<polyline points="76.9,81.6 84.8,173.2" fill="none" stroke="var(--fnc)" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" />
<polyline points="84.8,173.2 160.8,81.6" fill="none" stroke="var(--fnc)" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" />
<polyline points="160.8,81.6 167.7,173.2 231.2,81.6 238,173.2" fill="none" stroke="var(--acc)" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round" />
<polyline points="74,76 79.7,87.2" fill="none" stroke="var(--fnc)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
<polyline points="74,87.2 79.7,76" fill="none" stroke="var(--fnc)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
<text x="200" y="209.3" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="700">sawtooth</text>
<rect x="8" y="294" width="356" height="46" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" />
<text x="186" y="321.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">halve, climb, halve, climb</text>
</svg>
:::
:::step "If too little comes back to trigger fast retransmit, the timer fires. cwnd drops to one segment and slow start begins again."
<svg viewBox="0 0 640 280" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Congestion window, step 6">
<defs><marker id="tcc-saw5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<line x1="50" y1="215" x2="628" y2="215" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-saw5)"/>
<line x1="50" y1="215" x2="50" y2="26" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-saw5)"/>
<text x="14" y="18" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">cwnd (packets)</text>
<text x="620" y="232" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">time, in round trips (schematic)</text>
<line x1="50" y1="54.20000000000002" x2="622" y2="54.20000000000002" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4"/>
<line x1="50" y1="135.8" x2="622" y2="135.8" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4"/>
<text x="44" y="58.20000000000002" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">67</text>
<text x="44" y="139.8" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">33</text>
<text x="44" y="195.0" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">10</text>
<text x="622" y="48.20000000000002" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">BDP + buffer: overflow</text>
<text x="622" y="129.8" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">BDP: link just full</text>
<polyline points="60.0,191.0 80.0,167.0 100.0,119.0 122.0,54.2" fill="none" stroke="var(--fnc)" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>
<polyline points="122.0,54.2 136.0,135.8" fill="none" stroke="var(--fnc)" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>
<polyline points="136.0,135.8 270.0,54.2" fill="none" stroke="var(--fnc)" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>
<polyline points="270.0,54.2 282.0,135.8 394.0,54.2 406.0,135.8" fill="none" stroke="var(--fnc)" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>
<polyline points="406.0,135.8 470.0,95.0 474.0,212.6 490.0,210.2 506.0,205.4 522.0,195.8 538.0,176.6 552.0,155.0 620.0,138.2" fill="none" stroke="var(--acc)" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>
<polyline points="117.0,49.2 127.0,59.2" fill="none" stroke="var(--fnc)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
<polyline points="117.0,59.2 127.0,49.2" fill="none" stroke="var(--fnc)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
<text x="508" y="176" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">timeout</text>
<rect x="10" y="244" width="620" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)"/>
<text x="320" y="262" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">retransmission timeout: cwnd = 1 (shape is schematic)</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 350" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Congestion window, step 6">
<defs><marker id="tcc-saw5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<line x1="36" y1="262" x2="364" y2="262" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-saw5)" />
<line x1="36" y1="262" x2="36" y2="50" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-saw5)" />
<text x="8" y="16" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">cwnd (packets)</text>
<text x="364" y="281" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">time, in round trips (schematic)</text>
<line x1="36" y1="81.6" x2="360.6" y2="81.6" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" />
<line x1="36" y1="173.2" x2="360.6" y2="173.2" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" />
<text x="30" y="86.4" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">67</text>
<text x="30" y="177.9" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">33</text>
<text x="30" y="239.8" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">10</text>
<text x="364" y="16" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">67 = BDP + buffer: overflow</text>
<text x="364" y="34" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">33 = BDP: link just full</text>
<polyline points="41.7,235.1 53,208.2 64.4,154.3 76.9,81.6" fill="none" stroke="var(--fnc)" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" />
<polyline points="76.9,81.6 84.8,173.2" fill="none" stroke="var(--fnc)" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" />
<polyline points="84.8,173.2 160.8,81.6" fill="none" stroke="var(--fnc)" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" />
<polyline points="160.8,81.6 167.7,173.2 231.2,81.6 238,173.2" fill="none" stroke="var(--fnc)" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" />
<polyline points="238,173.2 274.3,127.4 276.6,259.3 285.7,256.6 294.8,251.2 303.8,240.5 312.9,218.9 320.9,194.7 359.5,175.9" fill="none" stroke="var(--acc)" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round" />
<polyline points="74,76 79.7,87.2" fill="none" stroke="var(--fnc)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
<polyline points="74,87.2 79.7,76" fill="none" stroke="var(--fnc)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
<text x="270" y="240.7" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="700">timeout</text>
<rect x="8" y="294" width="356" height="46" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" />
<text x="186" y="312.7" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">retransmission timeout: cwnd</text>
<text x="186" y="330.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">= 1 (shape is schematic)</text>
</svg>
:::
:::

This is where the old rule "buffer at least one BDP" comes from. With less buffer, halving drops the window below the BDP and the link goes partly idle. On the 100 Mbit/s, 100 ms path with only 80 packets of buffer, the window peaks near 913 and halves to 456, far below 833. Climbing back at one packet per round trip takes 457 round trips, about 46 seconds. By hand that averages out to roughly 80% utilisation. The simulator below gets 77.5%.

:::matrix
| Path, buffer | Peak window | After halving | BDP | Result |
|---|---|---|---|---|
| 10 Mbit/s, 40 ms, 33 packets | about 67 | about 33 | 33 | link stays full |
| 100 Mbit/s, 100 ms, 80 packets | near 913 | 456 | 833 | about 46 s to climb back |
:::

### Why halve and add

AIMD also shares. Put two flows on a link with room for 100 units, one holding 80 and the other 20. They both see loss and halve: 40 and 10. Both add the same amount until the link is full again: 65 and 35. Halve and refill: 57.5 and 42.5. The gap goes 60, 30, 15, 7.5.

:::diagram "Halving shrinks the gap, adding preserves it"
<svg viewBox="0 0 640 300" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Two flows converging on a fair share">
<defs><marker id="tcc-fair" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<line x1="70" y1="270" x2="392" y2="270" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-fair)"/>
<line x1="70" y1="270" x2="70" y2="14" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-fair)"/>
<text x="382" y="290" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">flow A</text>
<text x="62" y="24" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">flow B</text>
<polyline points="70.0,30.0 370.0,270.0" fill="none" stroke="var(--dim)" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round"/>
<text x="112" y="40" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">A + B = 100</text>
<polyline points="70.0,270.0 286.0,97.2" fill="none" stroke="var(--fnc)" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="6 4"/>
<text x="292" y="92" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">fair share</text>
<polyline points="310.0,222.0 190.0,246.0" fill="none" stroke="var(--fnc)" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="4 3" marker-end="url(#tcc-fair)"/>
<polyline points="190.0,246.0 265.0,186.0" fill="none" stroke="var(--acc)" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" marker-end="url(#tcc-fair)"/>
<polyline points="265.0,186.0 167.5,228.0" fill="none" stroke="var(--fnc)" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="4 3" marker-end="url(#tcc-fair)"/>
<polyline points="167.5,228.0 242.5,168.0" fill="none" stroke="var(--acc)" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" marker-end="url(#tcc-fair)"/>
<circle cx="310" cy="222.0" r="9" fill="var(--bg)"/>
<circle cx="310" cy="222.0" r="9" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="310" y="226.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="700">1</text>
<circle cx="265" cy="186.0" r="9" fill="var(--bg)"/>
<circle cx="265" cy="186.0" r="9" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="265" y="190.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="700">2</text>
<circle cx="242.5" cy="168.0" r="9" fill="var(--bg)"/>
<circle cx="242.5" cy="168.0" r="9" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="242.5" y="172.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="700">3</text>
<rect x="420" y="56" width="210" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="434" y="78" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">1</text>
<text x="458" y="78" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">80 / 20</text>
<text x="618" y="78" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">gap 60</text>
<rect x="420" y="102" width="210" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="434" y="124" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">2</text>
<text x="458" y="124" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">65 / 35</text>
<text x="618" y="124" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">gap 30</text>
<rect x="420" y="148" width="210" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="434" y="170" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">3</text>
<text x="458" y="170" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">57.5 / 42.5</text>
<text x="618" y="170" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">gap 15</text>
<rect x="420" y="194" width="210" height="34" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="434" y="216" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">4</text>
<text x="458" y="216" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">next tooth</text>
<text x="618" y="216" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">gap 7.5</text>
<text x="525" y="260" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">dashed: halve (on loss)</text>
<text x="525" y="278" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">solid: add equally</text>
</svg>
:::

Adding equally preserves the difference and halving shrinks it, an argument Chiu and Jain made formal in 1989. It assumes both flows have the same RTT and see the same losses.

:::section part two · when packets vanish
:::

## Losing a packet

### Fast retransmit and fast recovery

A TCP receiver that gets a segment beyond a gap re-acknowledges the last in-order byte. In RFC 5681, the third such **duplicate ACK** means the segment is lost. The sender then:

:::accordion 1 "Detect and retransmit" "third duplicate ACK" blue open
:::decision Step 1 · Lower the threshold
ssthresh = max(FlightSize / 2, 2 segments)
:::
:::decision Step 2 · Fast retransmit
Send the missing segment again at once, without waiting for any timer.
:::
:::
:::accordion 2 "Fast recovery" "keep the ACK clock ticking" teal open
:::decision Step 3 · Inflate
cwnd = ssthresh + 3, because three packets have left the network.
:::
:::decision Step 4 · Keep flowing
Add one per further duplicate ACK, so new data can keep flowing.
:::
:::decision Step 5 · Deflate
When new data is acknowledged, set cwnd = ssthresh.
:::
:::

:::mermaid
sequenceDiagram
  participant S as Sender
  participant R as Receiver
  S->>R: segment 1
  R-->>S: ACK, expecting 2
  S--xR: segment 2 (lost)
  S->>R: segment 3
  R-->>S: duplicate ACK 1
  S->>R: segment 4
  R-->>S: duplicate ACK 2
  S->>R: segment 5
  R-->>S: duplicate ACK 3
  Note over S: halve, then fast retransmit
  S->>R: segment 2 again
  R-->>S: ACK for everything through 5
:::

Steps 3 to 5 are **fast recovery**. Duplicate ACKs prove packets are still arriving, so there is no need to stop.

Several losses in one window are harder. NewReno (RFC 6582) reads a "partial ACK" as evidence of the next hole, and selective acknowledgements (SACK, RFC 6675) tell the sender which ranges arrived.

### Retransmission timeout

:::callout danger "The retransmission timeout"
If too little comes back to trigger any of that, the retransmission timer fires. This is treated as far worse news. `cwnd` drops to one segment and slow start begins again.
:::

RFC 6298 says the timeout should be at least 1 second. Linux uses a 200 ms minimum by default (tunable through `tcp_rto_min_us`), and 1 second before it has any RTT sample. Either is an eternity next to a 5 ms datacentre RTT.

The classic way to hit a timeout is to lose the last packet of a response. Nothing follows it, so there are no duplicate ACKs.

### What Linux does now

The three-duplicate-ACK rule counts packets, which misfires when a network reorders them. Linux's loss detection is **RACK-TLP** (RFC 8985), and the kernel documentation says RACK is the only supported algorithm. RACK is time based: if a packet sent later has been delivered, and a reordering window has passed, the earlier one is lost. The tail loss probe handles the last-packet case by sending a probe after about two smoothed RTTs, so that there is an ACK to learn from before the timer fires.

Linux also spreads the window reduction across recovery, in proportion to what is being delivered. This is **Proportional Rate Reduction** (RFC 9937, December 2025).

:::cards
:::card blue "SACK" "owns: what arrived"
- RFC 6675
- ranges
Tells the sender which ranges got through, so it can see the holes.
:::
:::card teal "RACK" "owns: what is lost"
- RFC 8985
- time based
If a later packet was delivered and a reordering window passed, the earlier one is lost.
:::
:::card amber "TLP" "owns: the last packet"
- RFC 8985
- probe
After about two smoothed RTTs, send a probe so there is an ACK to learn from.
:::
:::card purple "PRR" "owns: the slowdown"
- RFC 9937
- smooth
Spreads the window reduction across recovery in proportion to deliveries.
:::
:::

:::section part three · two ways to fail
:::

## Where loss-based control breaks

Reno treats every loss as congestion. Some losses are not: a noisy radio link, a bad cable, a policer.

Suppose one packet in every `1/p` is lost, evenly spaced. The window saws between `W/2` and `W`, and the number of packets in one tooth is about `3W²/8`. Setting that equal to `1/p` and taking the average window gives the result published by Mathis and colleagues in 1997:

:::math
\text{rate} \approx \frac{\text{MSS}}{\text{RTT}} \cdot \sqrt{\frac{3}{2p}}
:::

:::details "Where the square root comes from"
One tooth climbs from `W/2` to `W` at one packet per round trip, taking `W/2` round trips at an average of `3W/4` packets, so it carries about `3W²/8` packets. Set that equal to `1/p`, solve for `W`, and take three quarters of it as the average window.
:::

For 1500-byte packets, 40 ms and `p = 0.01`: the average window is `sqrt(150)`, about 12 packets, and the rate is about 3.7 Mbit/s.

:::quote
The link speed does not appear in the formula at all.
:::

Run it backwards. Filling 100 Mbit/s at 40 ms needs an average window of 333 packets, so `p = 1.5 / 333²`, about one loss per 74,000 packets. That is a very clean path to demand.

RTT is in the denominator too. At equal loss rates, a flow with five times the RTT gets a fifth of the throughput, and in practice it can do worse.

:::matrix
| Goal at 40 ms, 1500-byte packets | Loss rate | Average window |
|---|---|---|
| What 1% loss gives you: about 3.7 Mbit/s | 1 in 100 | about 12 packets |
| Fill 100 Mbit/s | about 1 in 74,000 | 333 packets |
:::

## Bufferbloat

The opposite failure needs no loss at all. A loss-based sender keeps growing until something is dropped. If the bottleneck has a huge buffer, it fills the huge buffer first.

On a 10 Mbit/s link, 333 queued packets of 12,000 bits each take `333 × 12,000 / 10,000,000 = 0.4` seconds to drain. Every other packet through that queue waits behind them: the DNS lookup, the SSH keystroke, the video call. Throughput looks perfect, which is why this went unnoticed for so long. Gettys and Nichols named it **bufferbloat**.

:::diagram "Bufferbloat: perfect throughput, terrible latency"
<svg viewBox="0 0 640 212" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="A deep queue delaying interactive packets">
<defs><marker id="tcc-drain" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="10" y="20" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="700">one 10 Mbit/s link, 333 packets already queued</text>
<rect x="10" y="34" width="490" height="62" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<rect x="20.0" y="46" width="14" height="38" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<rect x="39.6" y="46" width="14" height="38" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<rect x="59.2" y="46" width="14" height="38" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<rect x="78.8" y="46" width="14" height="38" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<rect x="98.4" y="46" width="14" height="38" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<rect x="118.0" y="46" width="14" height="38" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<rect x="137.6" y="46" width="14" height="38" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<rect x="157.2" y="46" width="14" height="38" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<rect x="176.8" y="46" width="14" height="38" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<rect x="196.4" y="46" width="14" height="38" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<rect x="216.0" y="46" width="14" height="38" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<rect x="235.6" y="46" width="14" height="38" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<rect x="255.2" y="46" width="14" height="38" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<rect x="274.8" y="46" width="14" height="38" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<rect x="294.4" y="46" width="14" height="38" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<rect x="314.0" y="46" width="14" height="38" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<rect x="333.6" y="46" width="14" height="38" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<rect x="353.2" y="46" width="14" height="38" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<rect x="372.8" y="46" width="14" height="38" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<rect x="392.4" y="46" width="14" height="38" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<rect x="412.0" y="46" width="14" height="38" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<rect x="431.6" y="46" width="14" height="38" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<rect x="451.2" y="46" width="14" height="38" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<rect x="470.8" y="46" width="14" height="38" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)"/>
<line x1="504" y1="65" x2="580" y2="65" stroke="var(--fnc)" stroke-width="3" marker-end="url(#tcc-drain)"/>
<text x="606" y="69" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">link</text>
<line x1="486" y1="124" x2="26" y2="124" stroke="var(--acc)" stroke-width="2" marker-end="url(#tcc-drain)"/>
<text x="256" y="144" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">0.4 s to drain: everything behind waits this long</text>
<rect x="10" y="162" width="150" height="36" rx="18" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="85" y="185" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="400">DNS lookup</text>
<rect x="180" y="162" width="150" height="36" rx="18" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="255" y="185" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="400">SSH keystroke</text>
<rect x="350" y="162" width="150" height="36" rx="18" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="425" y="185" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="400">video call</text>
</svg>
:::

:::math
\frac{333 \times 12{,}000\ \text{bits}}{10{,}000{,}000\ \text{bit/s}} \approx 0.4\ \text{s}
:::

There are two places to fix it.

:::tabs
:::tab "Fix the queue"
:::concept perf "CoDel · RFC 8289"
Active queue management signals early and keeps the standing queue short. CoDel watches how long packets sit in the queue.
:::
:::concept dist "FQ-CoDel · RFC 8290"
Adds per-flow queues so one bulk download cannot hold up a keystroke.
:::
:::concept micro "ECN · RFC 3168"
The queue can mark a packet where it would have dropped it.
:::
:::concept rust "L4S · RFC 9330"
Takes finer-grained marking further.
:::
:::
:::tab "Fix the sender"
:::concept perf "BBR"
Stop using a full buffer as the signal. Model the path and pace at it instead.
:::
:::
:::

:::callout tip "Which lever is yours?"
If you control the bottleneck, such as your own home router's uplink, fix the queue. It helps every flow, including ones you did not configure. If you only control the server, the sender is your only lever.
:::

:::section part four · the modern contenders
:::

## CUBIC

CUBIC is the Linux default, specified on the IETF standards track in RFC 9438. It is still loss based, but its climb depends on time since the last loss instead of on counting round trips.

:::math
W(t) = C\,(t - K)^3 + W_{max}, \qquad K = \sqrt[3]{\frac{W_{max} - cwnd_{epoch}}{C}}
:::

`W_max` is the window where the last loss happened, and `cwnd_epoch` is the window just after backing off. CUBIC keeps 0.7 of the window where Reno keeps 0.5, and `C` is 0.4. Linux's constants are 717/1024 and 41/1024 × 10, which match.

Take the 46-second example again: `W_max = 913`, back off to 639, so `K = cbrt(274 / 0.4)`, about 8.8 seconds.

:::matrix
| Seconds after loss | 0 | 3 | 6 | 8.8 | 12 | 15 |
|---|---|---|---|---|---|---|
| CUBIC window | 639 | 835 | 904 | 913 | 926 | 1008 |
:::

:::diagram "CUBIC against Reno after one loss on the 100 Mbit/s, 100 ms path"
<svg viewBox="0 0 640 276" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="CUBIC and Reno window growth">
<defs><marker id="tcc-cub" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<line x1="60" y1="232" x2="622" y2="232" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-cub)"/>
<line x1="60" y1="232" x2="60" y2="26" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-cub)"/>
<text x="14" y="16" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">window (packets)</text>
<text x="620" y="268" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">seconds after the loss</text>
<line x1="60" y1="232" x2="60" y2="237" stroke="var(--dim)" stroke-width="1.2"/>
<text x="60" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">0</text>
<line x1="168" y1="232" x2="168" y2="237" stroke="var(--dim)" stroke-width="1.2"/>
<text x="168" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">3</text>
<line x1="276" y1="232" x2="276" y2="237" stroke="var(--dim)" stroke-width="1.2"/>
<text x="276" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">6</text>
<line x1="376.8" y1="232" x2="376.8" y2="237" stroke="var(--dim)" stroke-width="1.2"/>
<text x="376.8" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">8.8</text>
<line x1="492" y1="232" x2="492" y2="237" stroke="var(--dim)" stroke-width="1.2"/>
<text x="492" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">12</text>
<line x1="600" y1="232" x2="600" y2="237" stroke="var(--dim)" stroke-width="1.2"/>
<text x="600" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">15</text>
<line x1="60" y1="78.1" x2="610" y2="78.1" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="3 4"/>
<text x="70" y="72.1" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">W_max = 913</text>
<line x1="60" y1="102.1" x2="610" y2="102.1" stroke="var(--fnc)" stroke-width="1.3" stroke-dasharray="6 4"/>
<text x="610" y="118.1" text-anchor="end" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">BDP = 833</text>
<text x="52" y="164.3" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">639</text>
<text x="52" y="219.2" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">456</text>
<polyline points="60.0,159.9 63.6,157.1 67.2,154.4 70.8,151.8 74.4,149.2 78.0,146.7 81.6,144.3 85.2,141.9 88.8,139.5 92.4,137.3 96.0,135.0 99.6,132.9 103.2,130.8 106.8,128.7 110.4,126.7 114.0,124.8 117.6,122.9 121.2,121.0 124.8,119.3 128.4,117.5 132.0,115.8 135.6,114.2 139.2,112.6 142.8,111.1 146.4,109.6 150.0,108.1 153.6,106.7 157.2,105.3 160.8,104.0 164.4,102.7 168.0,101.5 171.6,100.3 175.2,99.2 178.8,98.1 182.4,97.0 186.0,96.0 189.6,95.0 193.2,94.0 196.8,93.1 200.4,92.2 204.0,91.4 207.6,90.6 211.2,89.8 214.8,89.0 218.4,88.3 222.0,87.6 225.6,87.0 229.2,86.4 232.8,85.8 236.4,85.2 240.0,84.7 243.6,84.2 247.2,83.7 250.8,83.2 254.4,82.8 258.0,82.4 261.6,82.0 265.2,81.7 268.8,81.3 272.4,81.0 276.0,80.7 279.6,80.5 283.2,80.2 286.8,80.0 290.4,79.8 294.0,79.6 297.6,79.4 301.2,79.2 304.8,79.1 308.4,78.9 312.0,78.8 315.6,78.7 319.2,78.6 322.8,78.5 326.4,78.4 330.0,78.4 333.6,78.3 337.2,78.3 340.8,78.2 344.4,78.2 348.0,78.2 351.6,78.1 355.2,78.1 358.8,78.1 362.4,78.1 366.0,78.1 369.6,78.1 373.2,78.1 376.8,78.1 380.4,78.1 384.0,78.1 387.6,78.1 391.2,78.1 394.8,78.1 398.4,78.1 402.0,78.1 405.6,78.0 409.2,78.0 412.8,78.0 416.4,77.9 420.0,77.9 423.6,77.8 427.2,77.8 430.8,77.7 434.4,77.6 438.0,77.5 441.6,77.4 445.2,77.3 448.8,77.1 452.4,77.0 456.0,76.8 459.6,76.6 463.2,76.4 466.8,76.2 470.4,76.0 474.0,75.7 477.6,75.5 481.2,75.2 484.8,74.9 488.4,74.5 492.0,74.2 495.6,73.8 499.2,73.4 502.8,73.0 506.4,72.5 510.0,72.0 513.6,71.5 517.2,71.0 520.8,70.4 524.4,69.8 528.0,69.2 531.6,68.6 535.2,67.9 538.8,67.2 542.4,66.4 546.0,65.6 549.6,64.8 553.2,64.0 556.8,63.1 560.4,62.2 564.0,61.2 567.6,60.2 571.2,59.2 574.8,58.1 578.4,57.0 582.0,55.9 585.6,54.7 589.2,53.5 592.8,52.2 596.4,50.9 600.0,49.5" fill="none" stroke="var(--acc)" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>
<polyline points="60.0,215.2 600.0,170.2" fill="none" stroke="var(--fnc)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
<text x="360" y="52.099999999999994" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">CUBIC: flat near the trouble spot</text>
<text x="360" y="220.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="700">Reno: +1 packet per 100 ms RTT</text>
<text x="600" y="41.599999999999994" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">probe</text>
<circle cx="60.0" cy="160.3" r="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<circle cx="168.0" cy="101.5" r="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<circle cx="276.0" cy="80.8" r="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<circle cx="376.8" cy="78.1" r="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<circle cx="492.0" cy="74.2" r="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<circle cx="600.0" cy="49.6" r="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
</svg>
:::

It rises fast, flattens near the point that caused trouble, then accelerates to probe. It is back above the BDP of 833 in about 3 seconds, against roughly 38 for Reno.

:::aside 📈 "The cubic curve"
Rush back, tiptoe past the spot where it hurt last time, then go exploring.
:::

On short, slow paths this curve would be slower than Reno, so CUBIC also tracks what Reno would have done and takes the larger. This is the **Reno-friendly region**. At 40 ms and 1% loss, RFC 9438's formula for the cubic part averages about 3 packets while Reno averages 12, so CUBIC behaves like Reno there. Do not expect it to rescue a lossy short path.

It does not cure bufferbloat either. It backs off less than Reno, so on a deep buffer it tends to hold a longer queue.

:::callout note "One detail if you compare against the RFC"
It recommends HyStart++ (RFC 9406) for slow start, while `tcp_cubic.c` carries the older HyStart.
:::

### How we got here

:::timeline
2026 | BBR draft-07 | The BBRv3 specification, still an Internet-Draft. | flag | current
2025 | RFC 9937 | Proportional Rate Reduction. | chip
2023 | RFC 9438 | CUBIC on the standards track. L4S (RFC 9330) and HyStart++ (RFC 9406) arrive the same year. | network
2021 | RFC 8985 | RACK-TLP, time-based loss detection. | clock
2018 | CoDel and FQ-CoDel | RFC 8289 and RFC 8290: fix the queue itself. | shield
2016 | BBR | Google publishes a model-based sender. | star
2009 | RFC 5681 | Slow start, congestion avoidance, fast retransmit and fast recovery. | book
1997 | Mathis et al. | The square-root throughput result. | terminal
1989 | Chiu and Jain | Why additive increase and multiplicative decrease converge. | layers
1988 | Jacobson | Congestion Avoidance and Control. | work
:::

## BBR

BBR (Bottleneck Bandwidth and Round-trip propagation time), published by Google in 2016, drops the idea that loss is the signal. It builds a model of the path from two measurements:

:::signals
:::signal Bottleneck bandwidth
The maximum delivery rate seen over the last 10 round trips.
:::
:::signal Minimum RTT
The smallest RTT seen over the last 10 seconds.
:::
:::

:::math
\text{pacing rate} = \text{pacing gain} \times \text{BtlBw}, \qquad \text{cwnd} = \text{cwnd gain} \times \text{BtlBw} \times \text{RTprop}
:::

Their product is the BDP we wanted all along. BBR then **paces** packets at `pacing_gain × bandwidth` and uses `cwnd_gain × BDP` as a safety cap. The pacing rate is the main control, and the window is the backstop. That is the reverse of Reno.

Measuring more bandwidth requires pushing until a queue forms, and measuring the base RTT requires no queue. So BBR takes turns, in four states, with these constants from mainline Linux.

BBR moves from startup through drain into a long bandwidth-probing state, and occasionally drops into an RTT probe.

:::mermaid
stateDiagram-v2
  [*] --> STARTUP
  STARTUP --> DRAIN: bandwidth stopped growing
  DRAIN --> PROBE_BW: in flight down to one BDP
  PROBE_BW --> PROBE_RTT: min RTT is 10 s old
  PROBE_RTT --> PROBE_BW: pipe was filled
  PROBE_RTT --> STARTUP: pipe was not filled
:::

Watch the four states move the queue.

:::diagram-sequence
:::step "STARTUP. Pace at about 2.89 times the estimated bandwidth, doubling the sending rate each round. It ends after three rounds without 25% growth."
<svg viewBox="0 0 640 264" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="BBR states, step 1">
<defs><marker id="tcc-bbr0" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="24" width="110" height="60" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="65" y="49" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">sender</text>
<text x="65" y="68" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">pacing 2.89x</text>
<line x1="120" y1="54" x2="164" y2="54" stroke="var(--acc)" stroke-width="2" marker-end="url(#tcc-bbr0)"/>
<rect x="168" y="24" width="176" height="60" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="256" y="16" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">bottleneck queue</text>
<rect x="319.5" y="42" width="15" height="24" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6"/>
<rect x="299.0" y="42" width="15" height="24" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6"/>
<rect x="278.5" y="42" width="15" height="24" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6"/>
<rect x="258.0" y="42" width="15" height="24" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6"/>
<rect x="237.5" y="42" width="15" height="24" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6"/>
<rect x="217.0" y="42" width="15" height="24" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6"/>
<rect x="196.5" y="42" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3"/>
<rect x="176.0" y="42" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3"/>
<line x1="348" y1="54" x2="500" y2="54" stroke="var(--fnc)" stroke-width="3" marker-end="url(#tcc-bbr0)"/>
<text x="424" y="44" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">slow link</text>
<rect x="504" y="24" width="126" height="60" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="567" y="58" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">receiver</text>
<polyline points="567.0,84.0 567.0,107.0 65.0,107.0 65.0,88.0" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="4 4" marker-end="url(#tcc-bbr0)"/>
<text x="316" y="98" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">ACKs: delivery rate + RTT samples</text>
<text x="256" y="122" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="600">queue starts to build</text>
<text x="10" y="146" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">pacing_gain cycle (PROBE_BW)</text>
<rect x="10.0" y="156" width="70" height="40" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="45.0" y="180.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">1.25</text>
<rect x="88.3" y="172" width="70" height="24" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="123.3" y="188.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">0.75</text>
<rect x="166.6" y="164" width="70" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="201.6" y="184.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">1</text>
<rect x="244.9" y="164" width="70" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="279.9" y="184.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">1</text>
<rect x="323.2" y="164" width="70" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="358.2" y="184.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">1</text>
<rect x="401.5" y="164" width="70" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="436.5" y="184.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">1</text>
<rect x="479.8" y="164" width="70" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="514.8" y="184.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">1</text>
<rect x="558.1" y="164" width="70" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="593.1" y="184.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">1</text>
<rect x="10" y="218" width="140" height="34" rx="17" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="80" y="239" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">STARTUP</text>
<line x1="151" y1="235" x2="166" y2="235" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-bbr0)"/>
<rect x="168" y="218" width="140" height="34" rx="17" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="238" y="239" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">DRAIN</text>
<line x1="309" y1="235" x2="324" y2="235" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-bbr0)"/>
<rect x="326" y="218" width="140" height="34" rx="17" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="396" y="239" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">PROBE_BW</text>
<line x1="467" y1="235" x2="482" y2="235" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-bbr0)"/>
<rect x="484" y="218" width="140" height="34" rx="17" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="554" y="239" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">PROBE_RTT</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 372" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="BBR states, step 1">
<defs><marker id="tcc-bbr0" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="8" y="26" width="150" height="56" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="83" y="50" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">sender</text>
<text x="83" y="69" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">pacing 2.89x</text>
<line x1="83" y1="84" x2="83" y2="118" stroke="var(--acc)" stroke-width="2" marker-end="url(#tcc-bbr0)" />
<rect x="8" y="122" width="176" height="60" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="96" y="200" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">bottleneck queue</text>
<rect x="159.5" y="140" width="15" height="24" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6" />
<rect x="139" y="140" width="15" height="24" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6" />
<rect x="118.5" y="140" width="15" height="24" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6" />
<rect x="98" y="140" width="15" height="24" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6" />
<rect x="77.5" y="140" width="15" height="24" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6" />
<rect x="57" y="140" width="15" height="24" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6" />
<rect x="36.5" y="140" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3" />
<rect x="16" y="140" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3" />
<path stroke="var(--fnc)" stroke-width="3" marker-end="url(#tcc-bbr0)" d="M188 152 L281 152 Q289 152 289 144 L289 86" fill="none" />
<text x="238" y="143" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">slow link</text>
<rect x="214" y="26" width="150" height="56" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="289" y="58.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">receiver</text>
<polyline points="212,54 162,54" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="4 4" marker-end="url(#tcc-bbr0)" />
<text x="186" y="14" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">ACKs: delivery rate + RTT samples</text>
<text x="96" y="220" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">queue starts to build</text>
<text x="8" y="262" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">pacing_gain cycle (PROBE_BW)</text>
<rect x="8" y="274" width="42" height="40" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="29" y="298.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">1.25</text>
<rect x="52.8" y="290" width="42" height="24" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="73.8" y="306.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">0.75</text>
<rect x="97.6" y="282" width="42" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="118.6" y="302.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">1</text>
<rect x="142.4" y="282" width="42" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="163.4" y="302.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">1</text>
<rect x="187.2" y="282" width="42" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="208.2" y="302.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">1</text>
<rect x="232" y="282" width="42" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="253" y="302.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">1</text>
<rect x="276.8" y="282" width="42" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="297.8" y="302.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">1</text>
<rect x="321.6" y="282" width="42" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="342.6" y="302.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">1</text>
<rect x="8" y="328" width="80" height="34" rx="17" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="48" y="349.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">STARTUP</text>
<line x1="89" y1="345" x2="99" y2="345" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-bbr0)" />
<rect x="100" y="328" width="80" height="34" rx="17" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="140" y="349.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">DRAIN</text>
<line x1="181" y1="345" x2="191" y2="345" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-bbr0)" />
<rect x="192" y="328" width="80" height="34" rx="17" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="232" y="349.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">PROBE_BW</text>
<line x1="273" y1="345" x2="283" y2="345" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-bbr0)" />
<rect x="284" y="328" width="80" height="34" rx="17" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="324" y="349.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">PROBE_RTT</text>
</svg>
:::
:::step "DRAIN. Pace at the inverse gain, about 0.35, until the packets in flight are down to one BDP."
<svg viewBox="0 0 640 264" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="BBR states, step 2">
<defs><marker id="tcc-bbr1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="24" width="110" height="60" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="65" y="49" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">sender</text>
<text x="65" y="68" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">pacing 0.35x</text>
<line x1="120" y1="54" x2="164" y2="54" stroke="var(--acc)" stroke-width="2" marker-end="url(#tcc-bbr1)"/>
<rect x="168" y="24" width="176" height="60" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="256" y="16" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">bottleneck queue</text>
<rect x="319.5" y="42" width="15" height="24" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6"/>
<rect x="299.0" y="42" width="15" height="24" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6"/>
<rect x="278.5" y="42" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3"/>
<rect x="258.0" y="42" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3"/>
<rect x="237.5" y="42" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3"/>
<rect x="217.0" y="42" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3"/>
<rect x="196.5" y="42" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3"/>
<rect x="176.0" y="42" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3"/>
<line x1="348" y1="54" x2="500" y2="54" stroke="var(--fnc)" stroke-width="3" marker-end="url(#tcc-bbr1)"/>
<text x="424" y="44" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">slow link</text>
<rect x="504" y="24" width="126" height="60" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="567" y="58" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">receiver</text>
<polyline points="567.0,84.0 567.0,107.0 65.0,107.0 65.0,88.0" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="4 4" marker-end="url(#tcc-bbr1)"/>
<text x="316" y="98" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">ACKs: delivery rate + RTT samples</text>
<text x="256" y="122" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="600">startup's queue empties</text>
<text x="10" y="146" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">pacing_gain cycle (PROBE_BW)</text>
<rect x="10.0" y="156" width="70" height="40" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="45.0" y="180.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">1.25</text>
<rect x="88.3" y="172" width="70" height="24" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="123.3" y="188.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">0.75</text>
<rect x="166.6" y="164" width="70" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="201.6" y="184.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">1</text>
<rect x="244.9" y="164" width="70" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="279.9" y="184.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">1</text>
<rect x="323.2" y="164" width="70" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="358.2" y="184.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">1</text>
<rect x="401.5" y="164" width="70" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="436.5" y="184.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">1</text>
<rect x="479.8" y="164" width="70" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="514.8" y="184.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">1</text>
<rect x="558.1" y="164" width="70" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="593.1" y="184.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">1</text>
<rect x="10" y="218" width="140" height="34" rx="17" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="80" y="239" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">STARTUP</text>
<line x1="151" y1="235" x2="166" y2="235" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-bbr1)"/>
<rect x="168" y="218" width="140" height="34" rx="17" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="238" y="239" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">DRAIN</text>
<line x1="309" y1="235" x2="324" y2="235" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-bbr1)"/>
<rect x="326" y="218" width="140" height="34" rx="17" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="396" y="239" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">PROBE_BW</text>
<line x1="467" y1="235" x2="482" y2="235" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-bbr1)"/>
<rect x="484" y="218" width="140" height="34" rx="17" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="554" y="239" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">PROBE_RTT</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 372" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="BBR states, step 2">
<defs><marker id="tcc-bbr1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="8" y="26" width="150" height="56" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="83" y="50" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">sender</text>
<text x="83" y="69" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">pacing 0.35x</text>
<line x1="83" y1="84" x2="83" y2="118" stroke="var(--acc)" stroke-width="2" marker-end="url(#tcc-bbr1)" />
<rect x="8" y="122" width="176" height="60" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="96" y="200" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">bottleneck queue</text>
<rect x="159.5" y="140" width="15" height="24" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6" />
<rect x="139" y="140" width="15" height="24" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6" />
<rect x="118.5" y="140" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3" />
<rect x="98" y="140" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3" />
<rect x="77.5" y="140" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3" />
<rect x="57" y="140" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3" />
<rect x="36.5" y="140" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3" />
<rect x="16" y="140" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3" />
<path stroke="var(--fnc)" stroke-width="3" marker-end="url(#tcc-bbr1)" d="M188 152 L281 152 Q289 152 289 144 L289 86" fill="none" />
<text x="238" y="143" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">slow link</text>
<rect x="214" y="26" width="150" height="56" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="289" y="58.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">receiver</text>
<polyline points="212,54 162,54" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="4 4" marker-end="url(#tcc-bbr1)" />
<text x="186" y="14" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">ACKs: delivery rate + RTT samples</text>
<text x="96" y="220" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">startup's queue empties</text>
<text x="8" y="262" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">pacing_gain cycle (PROBE_BW)</text>
<rect x="8" y="274" width="42" height="40" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="29" y="298.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">1.25</text>
<rect x="52.8" y="290" width="42" height="24" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="73.8" y="306.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">0.75</text>
<rect x="97.6" y="282" width="42" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="118.6" y="302.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">1</text>
<rect x="142.4" y="282" width="42" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="163.4" y="302.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">1</text>
<rect x="187.2" y="282" width="42" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="208.2" y="302.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">1</text>
<rect x="232" y="282" width="42" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="253" y="302.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">1</text>
<rect x="276.8" y="282" width="42" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="297.8" y="302.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">1</text>
<rect x="321.6" y="282" width="42" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="342.6" y="302.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">1</text>
<rect x="8" y="328" width="80" height="34" rx="17" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="48" y="349.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">STARTUP</text>
<line x1="89" y1="345" x2="99" y2="345" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-bbr1)" />
<rect x="100" y="328" width="80" height="34" rx="17" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="140" y="349.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">DRAIN</text>
<line x1="181" y1="345" x2="191" y2="345" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-bbr1)" />
<rect x="192" y="328" width="80" height="34" rx="17" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="232" y="349.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">PROBE_BW</text>
<line x1="273" y1="345" x2="283" y2="345" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-bbr1)" />
<rect x="284" y="328" width="80" height="34" rx="17" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="324" y="349.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">PROBE_RTT</text>
</svg>
:::
:::step "PROBE_BW, the up phase. 1.25 for one minimum RTT: 42 packets sent while the 10 Mbit/s link forwards 33."
<svg viewBox="0 0 640 264" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="BBR states, step 3">
<defs><marker id="tcc-bbr2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="24" width="110" height="60" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="65" y="49" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">sender</text>
<text x="65" y="68" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">pacing 1.25x</text>
<line x1="120" y1="54" x2="164" y2="54" stroke="var(--acc)" stroke-width="2" marker-end="url(#tcc-bbr2)"/>
<rect x="168" y="24" width="176" height="60" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="256" y="16" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">bottleneck queue</text>
<rect x="319.5" y="42" width="15" height="24" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6"/>
<rect x="299.0" y="42" width="15" height="24" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6"/>
<rect x="278.5" y="42" width="15" height="24" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6"/>
<rect x="258.0" y="42" width="15" height="24" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6"/>
<rect x="237.5" y="42" width="15" height="24" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6"/>
<rect x="217.0" y="42" width="15" height="24" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6"/>
<rect x="196.5" y="42" width="15" height="24" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6"/>
<rect x="176.0" y="42" width="15" height="24" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6"/>
<line x1="348" y1="54" x2="500" y2="54" stroke="var(--fnc)" stroke-width="3" marker-end="url(#tcc-bbr2)"/>
<text x="424" y="44" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">slow link</text>
<rect x="504" y="24" width="126" height="60" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="567" y="58" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">receiver</text>
<polyline points="567.0,84.0 567.0,107.0 65.0,107.0 65.0,88.0" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="4 4" marker-end="url(#tcc-bbr2)"/>
<text x="316" y="98" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">ACKs: delivery rate + RTT samples</text>
<text x="256" y="122" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="600">8 packets queued = 10 ms</text>
<text x="10" y="146" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">pacing_gain cycle (PROBE_BW)</text>
<rect x="10.0" y="156" width="70" height="40" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="45.0" y="180.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">1.25</text>
<rect x="88.3" y="172" width="70" height="24" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="123.3" y="188.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">0.75</text>
<rect x="166.6" y="164" width="70" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="201.6" y="184.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">1</text>
<rect x="244.9" y="164" width="70" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="279.9" y="184.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">1</text>
<rect x="323.2" y="164" width="70" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="358.2" y="184.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">1</text>
<rect x="401.5" y="164" width="70" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="436.5" y="184.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">1</text>
<rect x="479.8" y="164" width="70" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="514.8" y="184.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">1</text>
<rect x="558.1" y="164" width="70" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="593.1" y="184.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">1</text>
<rect x="10" y="218" width="140" height="34" rx="17" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="80" y="239" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">STARTUP</text>
<line x1="151" y1="235" x2="166" y2="235" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-bbr2)"/>
<rect x="168" y="218" width="140" height="34" rx="17" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="238" y="239" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">DRAIN</text>
<line x1="309" y1="235" x2="324" y2="235" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-bbr2)"/>
<rect x="326" y="218" width="140" height="34" rx="17" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="396" y="239" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">PROBE_BW</text>
<line x1="467" y1="235" x2="482" y2="235" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-bbr2)"/>
<rect x="484" y="218" width="140" height="34" rx="17" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="554" y="239" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">PROBE_RTT</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 372" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="BBR states, step 3">
<defs><marker id="tcc-bbr2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="8" y="26" width="150" height="56" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="83" y="50" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">sender</text>
<text x="83" y="69" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">pacing 1.25x</text>
<line x1="83" y1="84" x2="83" y2="118" stroke="var(--acc)" stroke-width="2" marker-end="url(#tcc-bbr2)" />
<rect x="8" y="122" width="176" height="60" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="96" y="200" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">bottleneck queue</text>
<rect x="159.5" y="140" width="15" height="24" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6" />
<rect x="139" y="140" width="15" height="24" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6" />
<rect x="118.5" y="140" width="15" height="24" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6" />
<rect x="98" y="140" width="15" height="24" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6" />
<rect x="77.5" y="140" width="15" height="24" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6" />
<rect x="57" y="140" width="15" height="24" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6" />
<rect x="36.5" y="140" width="15" height="24" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6" />
<rect x="16" y="140" width="15" height="24" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6" />
<path stroke="var(--fnc)" stroke-width="3" marker-end="url(#tcc-bbr2)" d="M188 152 L281 152 Q289 152 289 144 L289 86" fill="none" />
<text x="238" y="143" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">slow link</text>
<rect x="214" y="26" width="150" height="56" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="289" y="58.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">receiver</text>
<polyline points="212,54 162,54" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="4 4" marker-end="url(#tcc-bbr2)" />
<text x="186" y="14" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">ACKs: delivery rate + RTT samples</text>
<text x="96" y="220" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">8 packets</text>
<text x="96" y="237.6" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">queued = 10 ms</text>
<text x="8" y="262" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">pacing_gain cycle (PROBE_BW)</text>
<rect x="8" y="274" width="42" height="40" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="29" y="298.7" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">1.25</text>
<rect x="52.8" y="290" width="42" height="24" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="73.8" y="306.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">0.75</text>
<rect x="97.6" y="282" width="42" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="118.6" y="302.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">1</text>
<rect x="142.4" y="282" width="42" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="163.4" y="302.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">1</text>
<rect x="187.2" y="282" width="42" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="208.2" y="302.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">1</text>
<rect x="232" y="282" width="42" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="253" y="302.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">1</text>
<rect x="276.8" y="282" width="42" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="297.8" y="302.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">1</text>
<rect x="321.6" y="282" width="42" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="342.6" y="302.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">1</text>
<rect x="8" y="328" width="80" height="34" rx="17" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="48" y="349.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">STARTUP</text>
<line x1="89" y1="345" x2="99" y2="345" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-bbr2)" />
<rect x="100" y="328" width="80" height="34" rx="17" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="140" y="349.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">DRAIN</text>
<line x1="181" y1="345" x2="191" y2="345" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-bbr2)" />
<rect x="192" y="328" width="80" height="34" rx="17" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="232" y="349.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">PROBE_BW</text>
<line x1="273" y1="345" x2="283" y2="345" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-bbr2)" />
<rect x="284" y="328" width="80" height="34" rx="17" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="324" y="349.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">PROBE_RTT</text>
</svg>
:::
:::step "The down phase. 0.75 sends 25 packets and the queue drains. If delivery rate rose during the probe, the estimate goes up."
<svg viewBox="0 0 640 264" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="BBR states, step 4">
<defs><marker id="tcc-bbr3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="24" width="110" height="60" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="65" y="49" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">sender</text>
<text x="65" y="68" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">pacing 0.75x</text>
<line x1="120" y1="54" x2="164" y2="54" stroke="var(--acc)" stroke-width="2" marker-end="url(#tcc-bbr3)"/>
<rect x="168" y="24" width="176" height="60" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="256" y="16" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">bottleneck queue</text>
<rect x="319.5" y="42" width="15" height="24" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6"/>
<rect x="299.0" y="42" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3"/>
<rect x="278.5" y="42" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3"/>
<rect x="258.0" y="42" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3"/>
<rect x="237.5" y="42" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3"/>
<rect x="217.0" y="42" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3"/>
<rect x="196.5" y="42" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3"/>
<rect x="176.0" y="42" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3"/>
<line x1="348" y1="54" x2="500" y2="54" stroke="var(--fnc)" stroke-width="3" marker-end="url(#tcc-bbr3)"/>
<text x="424" y="44" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">slow link</text>
<rect x="504" y="24" width="126" height="60" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="567" y="58" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">receiver</text>
<polyline points="567.0,84.0 567.0,107.0 65.0,107.0 65.0,88.0" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="4 4" marker-end="url(#tcc-bbr3)"/>
<text x="316" y="98" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">ACKs: delivery rate + RTT samples</text>
<text x="256" y="122" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="600">the queue drains</text>
<text x="10" y="146" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">pacing_gain cycle (PROBE_BW)</text>
<rect x="10.0" y="156" width="70" height="40" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="45.0" y="180.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">1.25</text>
<rect x="88.3" y="172" width="70" height="24" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="123.3" y="188.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">0.75</text>
<rect x="166.6" y="164" width="70" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="201.6" y="184.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">1</text>
<rect x="244.9" y="164" width="70" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="279.9" y="184.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">1</text>
<rect x="323.2" y="164" width="70" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="358.2" y="184.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">1</text>
<rect x="401.5" y="164" width="70" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="436.5" y="184.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">1</text>
<rect x="479.8" y="164" width="70" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="514.8" y="184.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">1</text>
<rect x="558.1" y="164" width="70" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="593.1" y="184.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">1</text>
<rect x="10" y="218" width="140" height="34" rx="17" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="80" y="239" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">STARTUP</text>
<line x1="151" y1="235" x2="166" y2="235" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-bbr3)"/>
<rect x="168" y="218" width="140" height="34" rx="17" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="238" y="239" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">DRAIN</text>
<line x1="309" y1="235" x2="324" y2="235" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-bbr3)"/>
<rect x="326" y="218" width="140" height="34" rx="17" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="396" y="239" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">PROBE_BW</text>
<line x1="467" y1="235" x2="482" y2="235" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-bbr3)"/>
<rect x="484" y="218" width="140" height="34" rx="17" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="554" y="239" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">PROBE_RTT</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 372" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="BBR states, step 4">
<defs><marker id="tcc-bbr3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="8" y="26" width="150" height="56" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="83" y="50" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">sender</text>
<text x="83" y="69" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">pacing 0.75x</text>
<line x1="83" y1="84" x2="83" y2="118" stroke="var(--acc)" stroke-width="2" marker-end="url(#tcc-bbr3)" />
<rect x="8" y="122" width="176" height="60" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="96" y="200" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">bottleneck queue</text>
<rect x="159.5" y="140" width="15" height="24" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6" />
<rect x="139" y="140" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3" />
<rect x="118.5" y="140" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3" />
<rect x="98" y="140" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3" />
<rect x="77.5" y="140" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3" />
<rect x="57" y="140" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3" />
<rect x="36.5" y="140" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3" />
<rect x="16" y="140" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3" />
<path stroke="var(--fnc)" stroke-width="3" marker-end="url(#tcc-bbr3)" d="M188 152 L281 152 Q289 152 289 144 L289 86" fill="none" />
<text x="238" y="143" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">slow link</text>
<rect x="214" y="26" width="150" height="56" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="289" y="58.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">receiver</text>
<polyline points="212,54 162,54" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="4 4" marker-end="url(#tcc-bbr3)" />
<text x="186" y="14" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">ACKs: delivery rate + RTT samples</text>
<text x="96" y="220" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">the queue drains</text>
<text x="8" y="262" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">pacing_gain cycle (PROBE_BW)</text>
<rect x="8" y="274" width="42" height="40" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="29" y="298.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">1.25</text>
<rect x="52.8" y="290" width="42" height="24" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="73.8" y="306.7" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">0.75</text>
<rect x="97.6" y="282" width="42" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="118.6" y="302.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">1</text>
<rect x="142.4" y="282" width="42" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="163.4" y="302.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">1</text>
<rect x="187.2" y="282" width="42" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="208.2" y="302.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">1</text>
<rect x="232" y="282" width="42" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="253" y="302.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">1</text>
<rect x="276.8" y="282" width="42" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="297.8" y="302.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">1</text>
<rect x="321.6" y="282" width="42" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="342.6" y="302.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">1</text>
<rect x="8" y="328" width="80" height="34" rx="17" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="48" y="349.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">STARTUP</text>
<line x1="89" y1="345" x2="99" y2="345" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-bbr3)" />
<rect x="100" y="328" width="80" height="34" rx="17" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="140" y="349.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">DRAIN</text>
<line x1="181" y1="345" x2="191" y2="345" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-bbr3)" />
<rect x="192" y="328" width="80" height="34" rx="17" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="232" y="349.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">PROBE_BW</text>
<line x1="273" y1="345" x2="283" y2="345" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-bbr3)" />
<rect x="284" y="328" width="80" height="34" rx="17" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="324" y="349.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">PROBE_RTT</text>
</svg>
:::
:::step "Cruise. Six phases at 1.0, one minimum RTT each: sending at exactly the modelled bandwidth."
<svg viewBox="0 0 640 264" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="BBR states, step 5">
<defs><marker id="tcc-bbr4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="24" width="110" height="60" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="65" y="49" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">sender</text>
<text x="65" y="68" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">pacing 1.0x</text>
<line x1="120" y1="54" x2="164" y2="54" stroke="var(--acc)" stroke-width="2" marker-end="url(#tcc-bbr4)"/>
<rect x="168" y="24" width="176" height="60" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="256" y="16" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">bottleneck queue</text>
<rect x="319.5" y="42" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3"/>
<rect x="299.0" y="42" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3"/>
<rect x="278.5" y="42" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3"/>
<rect x="258.0" y="42" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3"/>
<rect x="237.5" y="42" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3"/>
<rect x="217.0" y="42" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3"/>
<rect x="196.5" y="42" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3"/>
<rect x="176.0" y="42" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3"/>
<line x1="348" y1="54" x2="500" y2="54" stroke="var(--fnc)" stroke-width="3" marker-end="url(#tcc-bbr4)"/>
<text x="424" y="44" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">slow link</text>
<rect x="504" y="24" width="126" height="60" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="567" y="58" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">receiver</text>
<polyline points="567.0,84.0 567.0,107.0 65.0,107.0 65.0,88.0" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="4 4" marker-end="url(#tcc-bbr4)"/>
<text x="316" y="98" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">ACKs: delivery rate + RTT samples</text>
<text x="256" y="122" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="600">no standing queue</text>
<text x="10" y="146" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">pacing_gain cycle (PROBE_BW)</text>
<rect x="10.0" y="156" width="70" height="40" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="45.0" y="180.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">1.25</text>
<rect x="88.3" y="172" width="70" height="24" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="123.3" y="188.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">0.75</text>
<rect x="166.6" y="164" width="70" height="32" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="201.6" y="184.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">1</text>
<rect x="244.9" y="164" width="70" height="32" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="279.9" y="184.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">1</text>
<rect x="323.2" y="164" width="70" height="32" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="358.2" y="184.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">1</text>
<rect x="401.5" y="164" width="70" height="32" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="436.5" y="184.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">1</text>
<rect x="479.8" y="164" width="70" height="32" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="514.8" y="184.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">1</text>
<rect x="558.1" y="164" width="70" height="32" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="593.1" y="184.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">1</text>
<rect x="10" y="218" width="140" height="34" rx="17" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="80" y="239" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">STARTUP</text>
<line x1="151" y1="235" x2="166" y2="235" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-bbr4)"/>
<rect x="168" y="218" width="140" height="34" rx="17" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="238" y="239" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">DRAIN</text>
<line x1="309" y1="235" x2="324" y2="235" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-bbr4)"/>
<rect x="326" y="218" width="140" height="34" rx="17" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="396" y="239" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">PROBE_BW</text>
<line x1="467" y1="235" x2="482" y2="235" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-bbr4)"/>
<rect x="484" y="218" width="140" height="34" rx="17" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="554" y="239" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">PROBE_RTT</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 372" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="BBR states, step 5">
<defs><marker id="tcc-bbr4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="8" y="26" width="150" height="56" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="83" y="50" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">sender</text>
<text x="83" y="69" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">pacing 1.0x</text>
<line x1="83" y1="84" x2="83" y2="118" stroke="var(--acc)" stroke-width="2" marker-end="url(#tcc-bbr4)" />
<rect x="8" y="122" width="176" height="60" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="96" y="200" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">bottleneck queue</text>
<rect x="159.5" y="140" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3" />
<rect x="139" y="140" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3" />
<rect x="118.5" y="140" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3" />
<rect x="98" y="140" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3" />
<rect x="77.5" y="140" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3" />
<rect x="57" y="140" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3" />
<rect x="36.5" y="140" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3" />
<rect x="16" y="140" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3" />
<path stroke="var(--fnc)" stroke-width="3" marker-end="url(#tcc-bbr4)" d="M188 152 L281 152 Q289 152 289 144 L289 86" fill="none" />
<text x="238" y="143" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">slow link</text>
<rect x="214" y="26" width="150" height="56" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="289" y="58.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">receiver</text>
<polyline points="212,54 162,54" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="4 4" marker-end="url(#tcc-bbr4)" />
<text x="186" y="14" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">ACKs: delivery rate + RTT samples</text>
<text x="96" y="220" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">no standing queue</text>
<text x="8" y="262" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">pacing_gain cycle (PROBE_BW)</text>
<rect x="8" y="274" width="42" height="40" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="29" y="298.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">1.25</text>
<rect x="52.8" y="290" width="42" height="24" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="73.8" y="306.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">0.75</text>
<rect x="97.6" y="282" width="42" height="32" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="118.6" y="302.7" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">1</text>
<rect x="142.4" y="282" width="42" height="32" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="163.4" y="302.7" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">1</text>
<rect x="187.2" y="282" width="42" height="32" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="208.2" y="302.7" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">1</text>
<rect x="232" y="282" width="42" height="32" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="253" y="302.7" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">1</text>
<rect x="276.8" y="282" width="42" height="32" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="297.8" y="302.7" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">1</text>
<rect x="321.6" y="282" width="42" height="32" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="342.6" y="302.7" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">1</text>
<rect x="8" y="328" width="80" height="34" rx="17" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="48" y="349.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">STARTUP</text>
<line x1="89" y1="345" x2="99" y2="345" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-bbr4)" />
<rect x="100" y="328" width="80" height="34" rx="17" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="140" y="349.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">DRAIN</text>
<line x1="181" y1="345" x2="191" y2="345" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-bbr4)" />
<rect x="192" y="328" width="80" height="34" rx="17" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="232" y="349.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">PROBE_BW</text>
<line x1="273" y1="345" x2="283" y2="345" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-bbr4)" />
<rect x="284" y="328" width="80" height="34" rx="17" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="324" y="349.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">PROBE_RTT</text>
</svg>
:::
:::step "PROBE_RTT. The minimum RTT is 10 s old, so the window is cut to 4 packets for at least 200 ms to let the true base RTT show."
<svg viewBox="0 0 640 264" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="BBR states, step 6">
<defs><marker id="tcc-bbr5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="24" width="110" height="60" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="65" y="49" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">sender</text>
<text x="65" y="68" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">cwnd = 4</text>
<line x1="120" y1="54" x2="164" y2="54" stroke="var(--acc)" stroke-width="2" marker-end="url(#tcc-bbr5)"/>
<rect x="168" y="24" width="176" height="60" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="256" y="16" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">bottleneck queue</text>
<rect x="319.5" y="42" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3"/>
<rect x="299.0" y="42" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3"/>
<rect x="278.5" y="42" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3"/>
<rect x="258.0" y="42" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3"/>
<rect x="237.5" y="42" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3"/>
<rect x="217.0" y="42" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3"/>
<rect x="196.5" y="42" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3"/>
<rect x="176.0" y="42" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3"/>
<line x1="348" y1="54" x2="500" y2="54" stroke="var(--fnc)" stroke-width="3" marker-end="url(#tcc-bbr5)"/>
<text x="424" y="44" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">slow link</text>
<rect x="504" y="24" width="126" height="60" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="567" y="58" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">receiver</text>
<polyline points="567.0,84.0 567.0,107.0 65.0,107.0 65.0,88.0" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="4 4" marker-end="url(#tcc-bbr5)"/>
<text x="316" y="98" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">ACKs: delivery rate + RTT samples</text>
<text x="256" y="122" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="600">queue empty: measure RTT</text>
<text x="10" y="146" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">pacing_gain cycle (PROBE_BW)</text>
<rect x="10.0" y="156" width="70" height="40" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="45.0" y="180.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">1.25</text>
<rect x="88.3" y="172" width="70" height="24" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="123.3" y="188.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">0.75</text>
<rect x="166.6" y="164" width="70" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="201.6" y="184.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">1</text>
<rect x="244.9" y="164" width="70" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="279.9" y="184.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">1</text>
<rect x="323.2" y="164" width="70" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="358.2" y="184.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">1</text>
<rect x="401.5" y="164" width="70" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="436.5" y="184.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">1</text>
<rect x="479.8" y="164" width="70" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="514.8" y="184.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">1</text>
<rect x="558.1" y="164" width="70" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="593.1" y="184.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">1</text>
<rect x="10" y="218" width="140" height="34" rx="17" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="80" y="239" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">STARTUP</text>
<line x1="151" y1="235" x2="166" y2="235" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-bbr5)"/>
<rect x="168" y="218" width="140" height="34" rx="17" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="238" y="239" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">DRAIN</text>
<line x1="309" y1="235" x2="324" y2="235" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-bbr5)"/>
<rect x="326" y="218" width="140" height="34" rx="17" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="396" y="239" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">PROBE_BW</text>
<line x1="467" y1="235" x2="482" y2="235" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-bbr5)"/>
<rect x="484" y="218" width="140" height="34" rx="17" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="554" y="239" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">PROBE_RTT</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 372" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="BBR states, step 6">
<defs><marker id="tcc-bbr5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="8" y="26" width="150" height="56" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="83" y="50" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">sender</text>
<text x="83" y="69" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">cwnd = 4</text>
<line x1="83" y1="84" x2="83" y2="118" stroke="var(--acc)" stroke-width="2" marker-end="url(#tcc-bbr5)" />
<rect x="8" y="122" width="176" height="60" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="96" y="200" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">bottleneck queue</text>
<rect x="159.5" y="140" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3" />
<rect x="139" y="140" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3" />
<rect x="118.5" y="140" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3" />
<rect x="98" y="140" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3" />
<rect x="77.5" y="140" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3" />
<rect x="57" y="140" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3" />
<rect x="36.5" y="140" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3" />
<rect x="16" y="140" width="15" height="24" rx="3" fill="none" stroke="var(--line)" stroke-dasharray="3 3" />
<path stroke="var(--fnc)" stroke-width="3" marker-end="url(#tcc-bbr5)" d="M188 152 L281 152 Q289 152 289 144 L289 86" fill="none" />
<text x="238" y="143" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">slow link</text>
<rect x="214" y="26" width="150" height="56" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="289" y="58.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">receiver</text>
<polyline points="212,54 162,54" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="4 4" marker-end="url(#tcc-bbr5)" />
<text x="186" y="14" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">ACKs: delivery rate + RTT samples</text>
<text x="96" y="220" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">queue empty:</text>
<text x="96" y="237.6" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">measure RTT</text>
<text x="8" y="262" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">pacing_gain cycle (PROBE_BW)</text>
<rect x="8" y="274" width="42" height="40" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="29" y="298.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">1.25</text>
<rect x="52.8" y="290" width="42" height="24" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="73.8" y="306.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">0.75</text>
<rect x="97.6" y="282" width="42" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="118.6" y="302.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">1</text>
<rect x="142.4" y="282" width="42" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="163.4" y="302.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">1</text>
<rect x="187.2" y="282" width="42" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="208.2" y="302.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">1</text>
<rect x="232" y="282" width="42" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="253" y="302.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">1</text>
<rect x="276.8" y="282" width="42" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="297.8" y="302.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">1</text>
<rect x="321.6" y="282" width="42" height="32" rx="5" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="342.6" y="302.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">1</text>
<rect x="8" y="328" width="80" height="34" rx="17" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="48" y="349.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">STARTUP</text>
<line x1="89" y1="345" x2="99" y2="345" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-bbr5)" />
<rect x="100" y="328" width="80" height="34" rx="17" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="140" y="349.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">DRAIN</text>
<line x1="181" y1="345" x2="191" y2="345" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-bbr5)" />
<rect x="192" y="328" width="80" height="34" rx="17" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="232" y="349.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">PROBE_BW</text>
<line x1="273" y1="345" x2="283" y2="345" stroke="var(--dim)" stroke-width="1.3" marker-end="url(#tcc-bbr5)" />
<rect x="284" y="328" width="80" height="34" rx="17" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="324" y="349.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">PROBE_RTT</text>
</svg>
:::
:::

The same four states, with their constants:

:::tabs
:::tab "STARTUP"
:::concept perf "Gain about 2.89"
2/ln 2, enough to double the sending rate each round.
:::
:::concept dist "Exit"
Ends after three rounds in which the bandwidth estimate failed to grow by 25%. No loss is needed.
:::
:::
:::tab "DRAIN"
:::concept perf "Gain about 0.35"
Paces at the inverse gain to empty the queue startup built.
:::
:::
:::tab "PROBE_BW"
:::concept perf "Eight gains"
Where a long flow lives. It cycles through 1.25, 0.75, 1, 1, 1, 1, 1, 1, each lasting about one minimum RTT. The cwnd gain is 2.
:::
:::concept micro "One probe on 10 Mbit/s"
At 1.25 for 40 ms the sender emits about 42 packets while the link forwards 33, leaving a queue of 8 packets, or 10 ms. If delivery rate rose, there was spare capacity and the estimate goes up. If not, the 0.75 phase sends 25 packets and the queue drains.
:::
:::concept dist "Random start"
The starting phase is randomised so that flows don't probe in step.
:::
:::
:::tab "PROBE_RTT"
:::concept perf "Trigger"
The minimum RTT has not been matched or beaten for 10 seconds.
:::
:::concept dist "Action"
The window is cut to 4 packets for at least 200 ms and one round trip.
:::
:::concept micro "Cost"
About 2% of throughput. It drains this flow's share of the queue, so the true base RTT can show through.
:::
:::
:::

The mainline code also has a detector for token-bucket policers, and it holds back briefly when entering loss recovery. Otherwise loss does not move its model. That is why random loss barely hurts it, and also why it can be a bad neighbour.

:::callout success "Strength and weakness are the same trait"
Ignoring random loss is what saves BBR on a noisy path, and what lets it shoulder others aside in a shallow buffer.
:::

## Which BBR are you actually running?

You will find confident statements both ways about whether the Linux kernel now ships BBRv3. I read the source.

**As of 22 December 2026, mainline `net/ipv4/tcp_bbr.c` is still BBRv1.** I checked the `v7.4` tag and the networking development tree, `net-next`, at its 20 December head. The two copies are identical. The file has the four states above and the eight-entry `bbr_pacing_gain` array, and none of v3's `inflight_hi` bounds or 2% loss threshold.

BBRv3 exists and is maintained outside mainline, in the [google/bbr](https://github.com/google/bbr/blob/v3/README.md) repository. In its `v3` branch, `tcp_bbr.c` is version 3 and still registers as `bbr`. A branch dated 16 September 2026, based on 7.1-rc5, instead adds a separate `tcp_bbr3.c` that registers as `bbr3`. Some patched kernels carry v3, so the name alone tells you little.

:::callout warn "Check the module, not the blog post"
`sysctl net.ipv4.tcp_congestion_control` printing `bbr` does not tell you the version. Mainline's module declares no version, while Google's v3 code declares version 3, so `modinfo tcp_bbr` is a quick first check. For a distribution kernel, confirm in its patch list or changelog.
:::

On the standards side, BBR is described in [draft-ietf-ccwg-bbr](https://datatracker.ietf.org/doc/draft-ietf-ccwg-bbr/), a document of the IETF Congestion Control Working Group. Revision 07 is dated 2 November 2026 and expires on 6 May 2027. It is an Internet-Draft with intended status Experimental, not an RFC, and it specifies BBRv3. Its list of implementations points to Google's out-of-tree branch for Linux TCP.

Measurements of one version do not carry over to the other.

:::matrix
| | Mainline Linux (v1) | Draft-07 (v3) |
|---|---|---|
| Response to loss | model unaffected, apart from policer detection | bounds in-flight data when loss exceeds 2% |
| Startup pacing gain | about 2.89 | about 2.77 |
| Drain pacing gain | about 0.35 | 0.5 |
| Bandwidth probing | fixed 8-phase cycle of min RTTs | DOWN 0.90, CRUISE 1.0, REFILL 1.0, UP 1.25, spaced to coexist with Reno and CUBIC |
| Bandwidth filter | 10 round trips | 2 probe cycles |
| PROBE_RTT window | 4 packets | half the estimated BDP |
:::

The draft and Google's code have also drifted in places. Draft-07 enters ProbeRTT on a 10-second clock, while the v3 code I read uses 5 seconds.

:::section part five · the lab
:::

## A simulator you can run

To compare these I wrote a packet-level model: senders, one drop-tail queue, one link. `ToyBBR` has the shape of BBRv1 (model, pacing, four states) but ignores loss completely. It is not `tcp_bbr.c`.

:::stack
Flow | a sender with base RTT and in-flight count
Reno | slow start, additive increase, halve
Cubic | the RFC 9438 growth curve
ToyBBR | model, pacing and four states
run() | one drop-tail queue and one link
experiments.py | the scenarios and Jain's index
:::

:::mermaid
flowchart LR
  F1[Flow 1] --> Q[Drop-tail queue]
  F2[Flow N] --> Q
  Q --> L[One link]
  L -->|ACK after base RTT| F1
  L -->|ACK after base RTT| F2
  Q -->|full or random loss| X[Loss signal]
:::

:::details "ccsim.py: the model and the three algorithms"
```python filename="ccsim.py"
"""A packet-level model of senders sharing one drop-tail bottleneck.

Simplifications: every packet is the same size, ACKs are never lost or delayed,
a sender learns of a drop when that packet's ACK was due, and it does not
retransmit (it has endless data, so only delivered packets are counted).
"""
import heapq
import random
from collections import deque


class Reno:
    beta = 0.5

    def __init__(self):
        self.cwnd, self.ssthresh, self.recover = 10.0, float("inf"), 0

    def pacing_interval(self):
        return 0.0                      # ACK-clocked, not paced

    def on_ack(self, now, rtt, pkt, flow):
        if self.cwnd < self.ssthresh:
            self.cwnd += 1              # slow start: doubles every round trip
        else:
            self.grow(now, rtt)

    def grow(self, now, rtt):
        self.cwnd += 1 / self.cwnd      # additive increase: one packet per RTT

    def on_loss(self, now, seq, next_seq):
        if seq < self.recover:          # same window of data: react only once
            return
        self.recover = next_seq
        self.reduce()

    def reduce(self):
        self.ssthresh = max(self.cwnd * self.beta, 2.0)
        self.cwnd = self.ssthresh


class Cubic(Reno):
    """RFC 9438 growth; no HyStart, no fast convergence."""
    beta, C = 0.7, 0.4

    def __init__(self):
        super().__init__()
        self.w_max, self.epoch = 0.0, None

    def grow(self, now, rtt):
        if self.epoch is None:          # first ACK of a new avoidance stage
            self.epoch, self.w_est = now, self.cwnd
            self.w_max = max(self.w_max, self.cwnd)
            self.k = ((self.w_max - self.cwnd) / self.C) ** (1 / 3)
        t = now - self.epoch + rtt
        target = self.C * (t - self.k) ** 3 + self.w_max
        target = min(max(target, self.cwnd), 1.5 * self.cwnd)
        alpha = 3 * (1 - self.beta) / (1 + self.beta)
        self.w_est += (alpha if self.w_est < self.w_max else 1) / self.cwnd
        self.cwnd = max(self.cwnd + (target - self.cwnd) / self.cwnd, self.w_est)

    def reduce(self):
        self.w_max, self.epoch = self.cwnd, None
        super().reduce()


class ToyBBR:
    """The shape of BBRv1: model the path, pace at it. Ignores loss entirely."""
    CYCLE = (1.25, 0.75, 1, 1, 1, 1, 1, 1)
    HIGH = 2.885

    def __init__(self):
        self.cwnd, self.mode, self.gain = 10.0, "STARTUP", self.HIGH
        self.bw_samples = deque()       # (round, packets per second)
        self.bw = self.full_bw = 0.0
        self.min_rtt, self.min_rtt_at = float("inf"), 0.0
        self.round, self.round_end, self.flat_rounds = 0, 0, 0
        self.phase, self.phase_at, self.probe_until = 2, 0.0, None

    def pacing_interval(self):
        if not self.bw:
            return 0.0
        return 1 / (self.gain * self.bw * 0.99)

    def on_loss(self, now, seq, next_seq):
        pass

    def on_ack(self, now, rtt, pkt, flow):
        new_round = pkt.delivered >= self.round_end
        if new_round:
            self.round, self.round_end = self.round + 1, flow.delivered
        # delivery rate sample: what got through while this packet was in flight
        sample = (flow.delivered - pkt.delivered) / (now - pkt.delivered_at)
        while self.bw_samples and self.bw_samples[-1][1] <= sample:
            self.bw_samples.pop()
        self.bw_samples.append((self.round, sample))
        while self.bw_samples[0][0] < self.round - 10:
            self.bw_samples.popleft()
        self.bw = self.bw_samples[0][1]

        expired = now - self.min_rtt_at > 10
        if rtt < self.min_rtt or expired:
            self.min_rtt, self.min_rtt_at = rtt, now
        if expired and self.mode != "PROBE_RTT":
            self.mode, self.gain, self.probe_until = "PROBE_RTT", 1, None
        bdp = self.bw * self.min_rtt

        if self.mode == "STARTUP" and new_round:
            if self.bw >= self.full_bw * 1.25:
                self.full_bw, self.flat_rounds = self.bw, 0
            else:
                self.flat_rounds += 1
                if self.flat_rounds >= 3:
                    self.mode, self.gain = "DRAIN", 1 / self.HIGH
        if self.mode == "DRAIN" and flow.inflight <= bdp:
            self.mode, self.gain, self.phase_at = "PROBE_BW", 1, now
        if self.mode == "PROBE_BW" and now - self.phase_at > self.min_rtt:
            self.phase, self.phase_at = (self.phase + 1) % 8, now
            self.gain = self.CYCLE[self.phase]
        if self.mode == "PROBE_RTT":
            if self.probe_until is None and flow.inflight <= 4:
                # drained: hold for 200 ms and at least one round trip
                self.probe_until = now + 0.2
                self.probe_round, self.round_end = self.round + 1, flow.delivered
            elif self.probe_until and now >= self.probe_until and self.round > self.probe_round:
                self.min_rtt_at = now
                if self.flat_rounds >= 3:
                    self.mode, self.gain, self.phase_at = "PROBE_BW", 1, now
                else:
                    self.mode, self.gain = "STARTUP", self.HIGH

        if self.mode == "PROBE_RTT":
            self.cwnd = 4
        else:
            gain = 2 if self.mode == "PROBE_BW" else self.HIGH
            self.cwnd = max(gain * bdp, 4)


class Packet:
    def __init__(self, seq, sent_at, flow):
        self.seq, self.sent_at = seq, sent_at
        self.delivered, self.delivered_at = flow.delivered, flow.delivered_at


class Flow:
    def __init__(self, cc, rtt, start=0.0):
        self.cc, self.base_rtt, self.start = cc, rtt, start
        self.seq = self.inflight = self.delivered = 0
        self.delivered_at, self.next_send = start, start
        self.waking = False
        self.counted = self.drops = 0


def run(flows, mbit, buffer_pkts, seconds, loss=0.0, warmup=0.0, seed=1, trace=None):
    """Simulate and return (goodput per flow in Mbit/s, sorted queue delays in s)."""
    rng = random.Random(seed)
    tx = 1500 * 8 / (mbit * 1e6)        # time to serialise one packet
    link_free, events, order, delays = 0.0, [], 0, []

    def push(t, kind, flow, pkt=None):
        nonlocal order
        order += 1
        heapq.heappush(events, (t, order, kind, flow, pkt))

    def send(now, f):
        nonlocal link_free
        while f.inflight < int(f.cc.cwnd):
            gap = f.cc.pacing_interval()
            if gap and now < f.next_send:
                if not f.waking:
                    f.waking = True
                    push(f.next_send, "wake", f)
                return
            pkt = Packet(f.seq, now, f)
            f.seq, f.inflight = f.seq + 1, f.inflight + 1
            f.next_send = now + gap
            waiting = max(link_free - now, 0.0)
            full = waiting / tx > buffer_pkts
            if full or rng.random() < loss:
                push(max(link_free, now) + tx + f.base_rtt, "lost", f, pkt)
                continue
            link_free = max(link_free, now) + tx
            if now >= warmup:
                delays.append(waiting)
            push(link_free + f.base_rtt, "ack", f, pkt)

    for f in flows:
        push(f.start, "wake", f)
    while events:
        now, _, kind, f, pkt = heapq.heappop(events)
        if now > seconds:
            break
        if kind == "wake":
            f.waking = False
        else:
            f.inflight -= 1
            if kind == "ack":
                f.delivered += 1
                f.delivered_at = now
                f.counted += now >= warmup
                f.cc.on_ack(now, now - pkt.sent_at, pkt, f)
            else:
                f.drops += 1
                f.cc.on_loss(now, pkt.seq, f.seq)
        send(now, f)
        if trace:
            trace(now, f)

    goodput = [f.counted * 1500 * 8 / (seconds - max(warmup, f.start)) / 1e6 for f in flows]
    return goodput, sorted(delays)
```
:::

:::details "experiments.py: the scenarios"
```python filename="experiments.py"
from ccsim import Cubic, Flow, Reno, ToyBBR, run

ALGOS = {"reno": Reno, "cubic": Cubic, "toybbr": ToyBBR}


def ms(delays, q):
    return 1000 * delays[int(q * (len(delays) - 1))]


def one_flow(title, mbit, rtt, buffer_pkts, loss=0.0):
    print(f"\n{title}")
    print(f"{'algo':8}{'Mbit/s':>8}{'queue p50':>11}{'queue p95':>11}{'lost':>7}")
    for name, cc in ALGOS.items():
        f = Flow(cc(), rtt)
        (rate,), d = run([f], mbit, buffer_pkts, 120, loss, warmup=20)
        print(f"{name:8}{rate:8.1f}{ms(d, .5):9.0f}ms{ms(d, .95):9.0f}ms{f.drops / f.seq:7.2%}")


def pair(title, a, b, mbit, buffer_pkts):
    flows = [Flow(ALGOS[a[0]](), a[1]), Flow(ALGOS[b[0]](), b[1])]
    (x, y), d = run(flows, mbit, buffer_pkts, 200, warmup=50)
    jain = (x + y) ** 2 / (2 * (x * x + y * y))
    print(f"{title:38}{x:6.1f}{y:6.1f}   jain={jain:.2f}  queue p50={ms(d, .5):.0f}ms")


# 10 Mbit/s x 40 ms = 50,000 bytes = 33 packets of 1500 bytes
one_flow("10 Mbit/s, 40 ms, buffer 33 packets (1 BDP)", 10, 0.040, 33)
one_flow("10 Mbit/s, 40 ms, buffer 333 packets (10 BDP)", 10, 0.040, 333)
# 100 Mbit/s x 100 ms = 833 packets
one_flow("100 Mbit/s, 100 ms, buffer 833 packets (1 BDP)", 100, 0.100, 833)
one_flow("100 Mbit/s, 100 ms, buffer 80 packets (0.1 BDP)", 100, 0.100, 80)
one_flow("100 Mbit/s, 40 ms, buffer 333, 1% random loss", 100, 0.040, 333, loss=0.01)

print("\nTwo flows, 20 Mbit/s, shares in Mbit/s")
pair("reno 20ms vs reno 100ms, 66 pkts", ("reno", .020), ("reno", .100), 20, 66)
pair("cubic 20ms vs cubic 100ms, 66 pkts", ("cubic", .020), ("cubic", .100), 20, 66)
# BDP at 20 Mbit/s x 40 ms is 67 packets
for size in (17, 67, 670):
    pair(f"toybbr vs cubic, 40ms, {size} pkts", ("toybbr", .040), ("cubic", .040), 20, size)
pair("toybbr vs toybbr, 40ms, 67 pkts", ("toybbr", .040), ("toybbr", .040), 20, 67)

print("\nOne toybbr flow against N cubic flows, 20 Mbit/s, 40 ms: toybbr's share")
print(f"{'buffer':>12}{'N=1':>7}{'N=4':>7}{'N=8':>7}")
for size in (33, 67, 134, 335, 670):
    shares = []
    for n in (1, 4, 8):
        flows = [Flow(ToyBBR(), .040)]
        flows += [Flow(Cubic(), .040, start=0.1 * i) for i in range(n)]
        rates, _ = run(flows, 20, size, 200, warmup=50)
        shares.append(rates[0] / sum(rates))
    print(f"{size:8} pkt" + "".join(f"{s:7.0%}" for s in shares))
print(f"{'fair share':>12}{'50%':>7}{'20%':>7}{'11%':>7}")
```
:::

Run `python3 experiments.py`. It uses only the standard library and a fixed random seed. This is its output from Python 3.13.18 on a 4 vCPU cloud VM; it took under a minute.

```text
10 Mbit/s, 40 ms, buffer 33 packets (1 BDP)
algo      Mbit/s  queue p50  queue p95   lost
reno        10.0       24ms       39ms  0.12%
cubic       10.0       34ms       39ms  0.14%
toybbr       9.7        0ms        8ms  0.13%

10 Mbit/s, 40 ms, buffer 333 packets (10 BDP)
algo      Mbit/s  queue p50  queue p95   lost
reno        10.0      320ms      388ms  0.37%
cubic       10.0      382ms      399ms  0.64%
toybbr       9.7        0ms        8ms  0.00%

100 Mbit/s, 100 ms, buffer 833 packets (1 BDP)
algo      Mbit/s  queue p50  queue p95   lost
reno       100.0       63ms       93ms  0.17%
cubic      100.0       92ms      100ms  0.25%
toybbr      96.3        0ms       19ms  0.31%

100 Mbit/s, 100 ms, buffer 80 packets (0.1 BDP)
algo      Mbit/s  queue p50  queue p95   lost
reno        77.5        0ms        6ms  0.01%
cubic       96.3        5ms       10ms  0.01%
toybbr      94.6        0ms       10ms  2.40%

100 Mbit/s, 40 ms, buffer 333, 1% random loss
algo      Mbit/s  queue p50  queue p95   lost
reno         3.9        0ms        0ms  1.11%
cubic        4.0        0ms        0ms  1.12%
toybbr      95.6        0ms        7ms  1.09%

Two flows, 20 Mbit/s, shares in Mbit/s
reno 20ms vs reno 100ms, 66 pkts        18.6   1.4   jain=0.58  queue p50=27ms
cubic 20ms vs cubic 100ms, 66 pkts      19.1   0.9   jain=0.55  queue p50=34ms
toybbr vs cubic, 40ms, 17 pkts          18.5   1.1   jain=0.56  queue p50=7ms
toybbr vs cubic, 40ms, 67 pkts          17.4   2.3   jain=0.63  queue p50=31ms
toybbr vs cubic, 40ms, 670 pkts          9.0  11.0   jain=0.99  queue p50=327ms
toybbr vs toybbr, 40ms, 67 pkts          9.9   9.6   jain=1.00  queue p50=39ms

One toybbr flow against N cubic flows, 20 Mbit/s, 40 ms: toybbr's share
      buffer    N=1    N=4    N=8
      33 pkt    93%    91%    87%
      67 pkt    89%    64%    57%
     134 pkt    55%    38%    41%
     335 pkt    43%    42%    37%
     670 pkt    45%    45%    45%
  fair share    50%    20%    11%
```

Read it top to bottom.

:::signals
:::signal One BDP of buffer
Everyone fills the link. Reno and CUBIC keep a typical queue of 24 to 34 ms to do it, ToyBBR almost none.
:::
:::signal Ten BDP of buffer
Same throughput, but the loss-based flows now sit on 320 to 380 ms of queue. That is bufferbloat, and ToyBBR's numbers do not move.
:::
:::signal A tenth of a BDP
Reno loses nearly a quarter of the link, as the hand calculation suggested. CUBIC recovers. ToyBBR also keeps the link busy, but loses 2.4% of its packets doing it, more than a hundred times the rate of the others, because it does not listen.
:::
:::signal 1% random loss
Reno gets 3.9 Mbit/s against Mathis's 3.7. CUBIC is the same, as the Reno-friendly region predicts. ToyBBR gets 95.6.
:::
:::

:::now-progress
# 1% random loss: goodput in Mbit/s on a 100 Mbit/s link, rounded
reno | 4 | warn
cubic | 4 | blue
toybbr | 96 | acc
:::

:::now-progress
# buffer of a tenth of a BDP: link utilisation, rounded
reno | 78 | warn
cubic | 96 | blue
toybbr | 95 | acc
:::

:::callout note "What this model leaves out"
There are no retransmissions, timeouts, delayed ACKs or jitter, and a drop is reported exactly when its ACK was due. CUBIC has no HyStart. Perfectly regular drop-tail simulations also exaggerate who wins a contest. Trust the directions, not the second digit.
:::

:::section part six · sharing and shipping
:::

## Fairness

Jain's index scores how evenly `n` flows share:

:::math
J(x_1, \ldots, x_n) = \frac{\left(\sum x_i\right)^2}{n \sum x_i^2}
:::

Equal shares score 1. One flow taking everything scores `1/n`.

The two-flow rows show three things.

:::accordion 1 "RTT unfairness" "same algorithm, different distance" amber open
:::decision The result
The 20 ms flow crushes the 100 ms flow under both Reno and CUBIC.
:::
:::decision The caveat
The model likely overstates the size, but the short flow really does get its feedback, and grows, five times as often when queues are small.
:::
:::
:::accordion 2 "BBR against CUBIC" "depends on the buffer" purple
:::decision Shallow buffer
ToyBBR takes most of the link, because it keeps sending through losses that make CUBIC back off.
:::
:::decision Deep buffer
They end up much closer, because CUBIC fills the queue and BBR's 2 x BDP cap limits what it can hold there.
:::
:::
:::accordion 3 "More competitors" "BBR's share barely shrinks" pink
:::decision The pattern
From a couple of BDPs of buffer upwards, ToyBBR gets roughly 37 to 45% whether it faces one CUBIC flow or eight.
:::
:::decision The measurement
Ware and colleagues measured the same pattern with real BBRv1: one flow holding about 40% of the link against as many as 16 loss-based flows.
:::
:::decision The explanation
BBR becomes limited by its in-flight cap, which does not depend on the number of competitors. It is satisfying to see it fall out of a toy this small.
:::
:::

:::now-progress
# ToyBBR's share with a 670 packet buffer, against N cubic flows
N = 1 (fair share 50%) | 45 | acc
N = 4 (fair share 20%) | 45 | purple
N = 8 (fair share 11%) | 45 | warn
:::

Improving exactly this coexistence is one of the aims of v3.

Fairness between flows is also not fairness between users. Anyone who opens eight connections gets eight shares.

## Seeing and choosing on Linux

Congestion control is a **sender-side** setting. To change how downloads from your server behave, change the server. With a proxy or CDN in between, each TCP connection has its own sender.

:::stack
tcp_congestion_control | default for new connections
tcp_available_congestion_control | registered right now
tcp_allowed_congestion_control | usable without privilege
TCP_CONGESTION | per-socket choice
congctl | per-route choice
default_qdisc | the queueing discipline in front of it all
:::

Look first.

```sh
sysctl net.ipv4.tcp_congestion_control            # default for new connections
sysctl net.ipv4.tcp_available_congestion_control  # registered right now
sysctl net.ipv4.tcp_allowed_congestion_control    # usable without privilege
ss -tin                                           # per connection: algorithm, cwnd, ssthresh, rtt
```

A module that is not loaded is not listed as available, so `sudo modprobe tcp_bbr` may be needed first.

You can choose per socket with the `TCP_CONGESTION` option, per route with `congctl`, or as the system default.

:::tabs
:::tab "Per socket"
:::concept rust "TCP_CONGESTION"
A setsockopt call. It affects nothing else, so it is the best way to experiment.
:::
:::
:::tab "Per route"
:::concept dist "congctl"
An option on ip route. Only connections to that destination prefix change.
:::
:::
:::tab "System wide"
:::concept perf "sysctl"
Sets the default for every new connection. Existing connections keep what they have.
:::
:::
:::

```sh
# one destination prefix only (substitute your own addresses and interface)
sudo ip route add 203.0.113.0/24 via 192.0.2.1 dev eth0 congctl bbr

# every new connection, until reboot
sudo sysctl -w net.ipv4.tcp_congestion_control=bbr
```

To persist the default, put the setting in a file under `/etc/sysctl.d/`. Existing connections keep what they have, and accepted connections inherit the listener's choice.

The per-socket form is the best way to experiment, because it affects nothing else. This program tries each available algorithm over loopback, reads back what the kernel says, then repeats the selection as an unprivileged user.

```python filename="ccsock.py"
"""Pick a congestion control algorithm per socket and read back what the kernel does (Linux)."""
import os
import socket
import struct
import threading

TCP_CC_INFO = 26                        # from include/uapi/linux/tcp.h


def sysctl(name):
    with open("/proc/sys/net/" + name) as f:
        return f.read().strip()


def drain(listener):
    conn, _ = listener.accept()
    with conn:
        while conn.recv(1 << 20):
            pass


def transfer(name):
    with socket.socket() as listener, socket.socket() as s:
        listener.bind(("127.0.0.1", 0))
        listener.listen()
        reader = threading.Thread(target=drain, args=(listener,))
        reader.start()
        s.setsockopt(socket.IPPROTO_TCP, socket.TCP_CONGESTION, name.encode())
        s.connect(listener.getsockname())
        s.sendall(bytes(32 << 20))      # 32 MiB

        used = s.getsockopt(socket.IPPROTO_TCP, socket.TCP_CONGESTION, 16)
        info = s.getsockopt(socket.IPPROTO_TCP, socket.TCP_INFO, 104)
        u32 = struct.unpack("24I", info[8:])    # u32 fields follow 8 bytes of u8s
        rtt_us, ssthresh, cwnd = u32[15], u32[17], u32[18]
        line = f"{used.rstrip(bytes(1)).decode():6} cwnd={cwnd} rtt={rtt_us}us"
        line += f" ssthresh={'unset' if ssthresh >= 0x7FFFFFFF else ssthresh}"
        if name == "bbr":
            raw = s.getsockopt(socket.IPPROTO_TCP, TCP_CC_INFO, 20)
            bw_lo, bw_hi, min_rtt, pacing, gain = struct.unpack("5I", raw)
            bw = (bw_hi << 32 | bw_lo) * 8 / 1e9
            line += (f"\n       bbr: bw={bw:.1f}Gbit/s min_rtt={min_rtt}us"
                     f" pacing_gain={pacing / 256:.2f} cwnd_gain={gain / 256:.2f}")
        s.shutdown(socket.SHUT_WR)
        reader.join()
        print(line)


def try_set(name):
    with socket.socket() as s:
        try:
            s.setsockopt(socket.IPPROTO_TCP, socket.TCP_CONGESTION, name.encode())
            print(f"  {name:6} ok")
        except OSError as e:
            print(f"  {name:6} {e.strerror}")


print("kernel   ", os.uname().release)
for key in ("ipv4/tcp_congestion_control", "ipv4/tcp_available_congestion_control",
            "ipv4/tcp_allowed_congestion_control", "core/default_qdisc"):
    print(f"{key.split('/')[1]:34}{sysctl(key)}")

print()
for name in sysctl("ipv4/tcp_available_congestion_control").split():
    transfer(name)

if os.geteuid() == 0:                   # show what an unprivileged process may pick
    print("\nas uid 65534:", flush=True)
    if os.fork() == 0:
        os.setuid(65534)
        for name in ("reno", "cubic", "bbr", "nope"):
            try_set(name)
        os._exit(0)
    os.wait()
```

Run as root on a Linux 6.18.44 VM (4 vCPU), it printed:

```text
kernel    6.18.44-fc-v3140
tcp_congestion_control            bbr
tcp_available_congestion_control  reno bbr cubic
tcp_allowed_congestion_control    reno bbr
default_qdisc                     pfifo_fast

reno   cwnd=141 rtt=331us ssthresh=unset
bbr    cwnd=70 rtt=458us ssthresh=8
       bbr: bw=65.5Gbit/s min_rtt=1us pacing_gain=1.25 cwnd_gain=2.00
cubic  cwnd=29 rtt=225us ssthresh=16

as uid 65534:
  reno   ok
  cubic  Operation not permitted
  bbr    ok
  nope   No such file or directory
```

:::callout warn "Available is not the same as allowed"
An unprivileged process can only pick from the allowed list.
:::

Two things to notice. `cubic` is available on this machine, yet an unprivileged process gets `EPERM`, because it is not in the allowed list. The default list is `reno` plus whatever the system default is, which here is `bbr`. Add `cubic` to `tcp_allowed_congestion_control` if your applications need to select it.

Also, do not read performance into the numbers. Loopback has no real bottleneck: a microsecond minimum RTT and tens of gigabits of "bandwidth" describe a memory copy. They only show where the fields are.

### BBR and the fq qdisc

:::callout info "fq is helpful, not strictly required"
TCP can pace internally. `fq` does the job with fewer timers.
:::

BBR depends on pacing. The `fq` queueing discipline can do it, and the kernel's `Kconfig` help text still says BBR requires `fq`. The comment at the top of `tcp_bbr.c` is more precise: without it, TCP falls back to internal pacing with a high-resolution timer per socket, which may use more resources. The VM above runs `bbr` with `default_qdisc` set to `pfifo_fast`.

On a busy sender I would use `fq` anyway. Check the current qdisc with `tc qdisc show dev eth0` before replacing anything, since swapping the root qdisc on a multi-queue network card removes its per-queue layout.

## What I would do

:::matrix
| Situation | Choice |
|---|---|
| Servers inside one datacentre or a clean LAN | Keep CUBIC. There is little for BBR to fix. |
| Serving large files over the internet to mobile or distant users | Test BBR on a slice of traffic. |
| Long path with loss that is not congestion | BBR is the strongest candidate. |
| Sharing a narrow link with traffic you care about | Fix the queue with FQ-CoDel or similar, and be wary of BBRv1. |
| Latency under load on your own uplink | AQM on the router, not a sender change. |
:::

Test on your own paths, and compare retransmissions and other traffic's latency as well as completion times. A throughput graph alone flatters anything aggressive.

:::mermaid
flowchart TD
  A{Do you own the bottleneck?} -->|yes| B[Fix the queue: FQ-CoDel or similar]
  A -->|no| C{Long path with loss that is not congestion?}
  C -->|yes| D[BBR is the strongest candidate]
  C -->|no| E{Distant or mobile users?}
  E -->|yes| F[Test BBR on a slice of traffic]
  E -->|no| G[Keep CUBIC]
:::

## Takeaways

:::icon-cards accent
flag | Aim for one BDP | Keep one bandwidth-delay product in flight, and check socket buffer limits.
clock | Round trips rule short transfers | They live in slow start, where round trips matter more than bandwidth.
network | Loss is a poor signal | Loss-based control starves under random loss and bloats deep buffers.
chip | BBR models the path | It paces to that model, tolerates random loss and can push others aside.
terminal | Check your version | Mainline Linux tcp_bbr is BBRv1 as of December 2026.
work | The sender chooses | Per socket, per route or system wide.
:::

:::section go deeper
:::

## Further reading

- [RFC 5681: TCP Congestion Control](https://www.rfc-editor.org/rfc/rfc5681.txt)
- [RFC 9438: CUBIC for Fast and Long-Distance Networks](https://www.rfc-editor.org/rfc/rfc9438.txt)
- [RFC 8985: The RACK-TLP Loss Detection Algorithm](https://www.rfc-editor.org/rfc/rfc8985.txt)
- [RFC 9937: Proportional Rate Reduction](https://www.rfc-editor.org/rfc/rfc9937.txt)
- [Cardwell et al., BBR: Congestion-Based Congestion Control](https://queue.acm.org/detail.cfm?id=3022184), ACM Queue, 2016
- [draft-ietf-ccwg-bbr](https://datatracker.ietf.org/doc/draft-ietf-ccwg-bbr/), the BBRv3 specification in progress
- [tcp_bbr.c in mainline Linux](https://raw.githubusercontent.com/torvalds/linux/v7.4/net/ipv4/tcp_bbr.c)
- [Gettys and Nichols, Bufferbloat: Dark Buffers in the Internet](https://queue.acm.org/detail.cfm?id=2071893), ACM Queue
- [Mathis et al., The Macroscopic Behavior of the TCP Congestion Avoidance Algorithm](https://www.cs.utexas.edu/~lam/395t/papers/Mathis1998.pdf)
- [Chiu and Jain, Analysis of the Increase and Decrease Algorithms](https://sites.cs.ucsb.edu/~ravenben/classes/papers/cj89.pdf)
- [Ware et al., Modeling BBR's Interactions with Loss-Based Congestion Control](https://par.nsf.gov/servlets/purl/10121285), IMC 2019
