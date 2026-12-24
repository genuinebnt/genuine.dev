:::meta-pills
Topic | Tail latency
Models | Plain Python, deterministic
Runtime | Python 3.13.18
Machine | 4 vCPU cloud VM
Read for | The shape of each effect
:::

A product page calls 100 backend services in parallel and renders when the last one answers. Each service replies in 10 ms, except on 0.9% of calls, where it takes a full second. Every service dashboard is green: the p99 is 10 ms and the mean is about 19 ms. Yet about 60% of page loads take more than a second.

:::quote
Rare for a service. Common for a page.
:::

:::now-chips
*percentiles
histograms
coordinated omission
fan-out
queueing
hedging
timeouts
retry budgets
:::

The slow calls are rare for a service and common for a page. The questions are how to measure that tail honestly, why it appears, and how to cut it without making an overloaded system worse.

:::icon-cards accent
clock | Measure it honestly | Histograms, the right clock, and no averaged percentiles.
network | Explain why it appears | Fan-out, queues and a few long jobs.
shield | Cut it safely | Hedges, deadlines and retry budgets that do not feed an overload.
:::

The simulations are plain Python, deterministic, run with Python 3.13.18 on a 4 vCPU cloud VM. They are models, not benchmarks: read them for the shape of each effect.

:::section part 1 · measuring the tail
:::

## What the average throws away

Take 100 requests. 98 take 10 ms and 2 take 1,000 ms.

:::math
\text{mean} = \frac{98 \times 10 + 2 \times 1000}{100} = 29.8\ \text{ms}
:::

No request took 29.8 ms, or anything near it. The mean tells you the total time spent divided by the request count, which is useful for capacity planning and useless for describing what a user saw.

:::diagram "The mean lands where no request ever was"
<svg viewBox="0 0 640 180" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Dot plot of 100 requests with the mean falling in empty space">
<path d="M30 150 L610 150" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<circle cx="43.3" cy="141" r="2.7" fill="var(--acc)"/>
<circle cx="50.3" cy="141" r="2.7" fill="var(--acc)"/>
<circle cx="57.3" cy="141" r="2.7" fill="var(--acc)"/>
<circle cx="64.3" cy="141" r="2.7" fill="var(--acc)"/>
<circle cx="71.3" cy="141" r="2.7" fill="var(--acc)"/>
<circle cx="78.3" cy="141" r="2.7" fill="var(--acc)"/>
<circle cx="85.3" cy="141" r="2.7" fill="var(--acc)"/>
<circle cx="43.3" cy="134" r="2.7" fill="var(--acc)"/>
<circle cx="50.3" cy="134" r="2.7" fill="var(--acc)"/>
<circle cx="57.3" cy="134" r="2.7" fill="var(--acc)"/>
<circle cx="64.3" cy="134" r="2.7" fill="var(--acc)"/>
<circle cx="71.3" cy="134" r="2.7" fill="var(--acc)"/>
<circle cx="78.3" cy="134" r="2.7" fill="var(--acc)"/>
<circle cx="85.3" cy="134" r="2.7" fill="var(--acc)"/>
<circle cx="43.3" cy="127" r="2.7" fill="var(--acc)"/>
<circle cx="50.3" cy="127" r="2.7" fill="var(--acc)"/>
<circle cx="57.3" cy="127" r="2.7" fill="var(--acc)"/>
<circle cx="64.3" cy="127" r="2.7" fill="var(--acc)"/>
<circle cx="71.3" cy="127" r="2.7" fill="var(--acc)"/>
<circle cx="78.3" cy="127" r="2.7" fill="var(--acc)"/>
<circle cx="85.3" cy="127" r="2.7" fill="var(--acc)"/>
<circle cx="43.3" cy="120" r="2.7" fill="var(--acc)"/>
<circle cx="50.3" cy="120" r="2.7" fill="var(--acc)"/>
<circle cx="57.3" cy="120" r="2.7" fill="var(--acc)"/>
<circle cx="64.3" cy="120" r="2.7" fill="var(--acc)"/>
<circle cx="71.3" cy="120" r="2.7" fill="var(--acc)"/>
<circle cx="78.3" cy="120" r="2.7" fill="var(--acc)"/>
<circle cx="85.3" cy="120" r="2.7" fill="var(--acc)"/>
<circle cx="43.3" cy="113" r="2.7" fill="var(--acc)"/>
<circle cx="50.3" cy="113" r="2.7" fill="var(--acc)"/>
<circle cx="57.3" cy="113" r="2.7" fill="var(--acc)"/>
<circle cx="64.3" cy="113" r="2.7" fill="var(--acc)"/>
<circle cx="71.3" cy="113" r="2.7" fill="var(--acc)"/>
<circle cx="78.3" cy="113" r="2.7" fill="var(--acc)"/>
<circle cx="85.3" cy="113" r="2.7" fill="var(--acc)"/>
<circle cx="43.3" cy="106" r="2.7" fill="var(--acc)"/>
<circle cx="50.3" cy="106" r="2.7" fill="var(--acc)"/>
<circle cx="57.3" cy="106" r="2.7" fill="var(--acc)"/>
<circle cx="64.3" cy="106" r="2.7" fill="var(--acc)"/>
<circle cx="71.3" cy="106" r="2.7" fill="var(--acc)"/>
<circle cx="78.3" cy="106" r="2.7" fill="var(--acc)"/>
<circle cx="85.3" cy="106" r="2.7" fill="var(--acc)"/>
<circle cx="43.3" cy="99" r="2.7" fill="var(--acc)"/>
<circle cx="50.3" cy="99" r="2.7" fill="var(--acc)"/>
<circle cx="57.3" cy="99" r="2.7" fill="var(--acc)"/>
<circle cx="64.3" cy="99" r="2.7" fill="var(--acc)"/>
<circle cx="71.3" cy="99" r="2.7" fill="var(--acc)"/>
<circle cx="78.3" cy="99" r="2.7" fill="var(--acc)"/>
<circle cx="85.3" cy="99" r="2.7" fill="var(--acc)"/>
<circle cx="43.3" cy="92" r="2.7" fill="var(--acc)"/>
<circle cx="50.3" cy="92" r="2.7" fill="var(--acc)"/>
<circle cx="57.3" cy="92" r="2.7" fill="var(--acc)"/>
<circle cx="64.3" cy="92" r="2.7" fill="var(--acc)"/>
<circle cx="71.3" cy="92" r="2.7" fill="var(--acc)"/>
<circle cx="78.3" cy="92" r="2.7" fill="var(--acc)"/>
<circle cx="85.3" cy="92" r="2.7" fill="var(--acc)"/>
<circle cx="43.3" cy="85" r="2.7" fill="var(--acc)"/>
<circle cx="50.3" cy="85" r="2.7" fill="var(--acc)"/>
<circle cx="57.3" cy="85" r="2.7" fill="var(--acc)"/>
<circle cx="64.3" cy="85" r="2.7" fill="var(--acc)"/>
<circle cx="71.3" cy="85" r="2.7" fill="var(--acc)"/>
<circle cx="78.3" cy="85" r="2.7" fill="var(--acc)"/>
<circle cx="85.3" cy="85" r="2.7" fill="var(--acc)"/>
<circle cx="43.3" cy="78" r="2.7" fill="var(--acc)"/>
<circle cx="50.3" cy="78" r="2.7" fill="var(--acc)"/>
<circle cx="57.3" cy="78" r="2.7" fill="var(--acc)"/>
<circle cx="64.3" cy="78" r="2.7" fill="var(--acc)"/>
<circle cx="71.3" cy="78" r="2.7" fill="var(--acc)"/>
<circle cx="78.3" cy="78" r="2.7" fill="var(--acc)"/>
<circle cx="85.3" cy="78" r="2.7" fill="var(--acc)"/>
<circle cx="43.3" cy="71" r="2.7" fill="var(--acc)"/>
<circle cx="50.3" cy="71" r="2.7" fill="var(--acc)"/>
<circle cx="57.3" cy="71" r="2.7" fill="var(--acc)"/>
<circle cx="64.3" cy="71" r="2.7" fill="var(--acc)"/>
<circle cx="71.3" cy="71" r="2.7" fill="var(--acc)"/>
<circle cx="78.3" cy="71" r="2.7" fill="var(--acc)"/>
<circle cx="85.3" cy="71" r="2.7" fill="var(--acc)"/>
<circle cx="43.3" cy="64" r="2.7" fill="var(--acc)"/>
<circle cx="50.3" cy="64" r="2.7" fill="var(--acc)"/>
<circle cx="57.3" cy="64" r="2.7" fill="var(--acc)"/>
<circle cx="64.3" cy="64" r="2.7" fill="var(--acc)"/>
<circle cx="71.3" cy="64" r="2.7" fill="var(--acc)"/>
<circle cx="78.3" cy="64" r="2.7" fill="var(--acc)"/>
<circle cx="85.3" cy="64" r="2.7" fill="var(--acc)"/>
<circle cx="43.3" cy="57" r="2.7" fill="var(--acc)"/>
<circle cx="50.3" cy="57" r="2.7" fill="var(--acc)"/>
<circle cx="57.3" cy="57" r="2.7" fill="var(--acc)"/>
<circle cx="64.3" cy="57" r="2.7" fill="var(--acc)"/>
<circle cx="71.3" cy="57" r="2.7" fill="var(--acc)"/>
<circle cx="78.3" cy="57" r="2.7" fill="var(--acc)"/>
<circle cx="85.3" cy="57" r="2.7" fill="var(--acc)"/>
<circle cx="43.3" cy="50" r="2.7" fill="var(--acc)"/>
<circle cx="50.3" cy="50" r="2.7" fill="var(--acc)"/>
<circle cx="57.3" cy="50" r="2.7" fill="var(--acc)"/>
<circle cx="64.3" cy="50" r="2.7" fill="var(--acc)"/>
<circle cx="71.3" cy="50" r="2.7" fill="var(--acc)"/>
<circle cx="78.3" cy="50" r="2.7" fill="var(--acc)"/>
<circle cx="85.3" cy="50" r="2.7" fill="var(--acc)"/>
<circle cx="610.0" cy="141" r="2.7" fill="var(--warn)"/>
<circle cx="610.0" cy="134" r="2.7" fill="var(--warn)"/>
<path d="M95.794 34 L95.794 150" fill="none" stroke="var(--fnc)" stroke-width="2" stroke-dasharray="5 4"/>
<text x="105.794" y="44" text-anchor="start" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">mean 29.8 ms: no request is here</text>
<text x="85.3" y="168" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">10 ms</text>
<text x="610" y="168" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">1,000 ms</text>
<text x="65.3" y="30" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">98 requests</text>
<text x="620" y="120" text-anchor="end" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="600">2 requests</text>
</svg>
:::

A percentile answers the question you meant to ask. The p99 is a value that at least 99% of requests are at or below. The simplest definition, called nearest rank, sorts the samples and picks the one at position `ceil(p/100 × n)`. For the 100 requests above, p50 is the 50th value, 10 ms, and p99 is the 99th value, 1,000 ms.

:::grid
:::gitem p50
The typical case. Half the requests are at or below it.
:::
:::gitem p99
The tail. At least 99% of requests are at or below it.
:::
:::gitem p99.9
Deeper into the tail. It needs well over 10,000 samples to mean much.
:::
:::gitem max
The worst thing that happened.
:::
:::

Change the data to 99 fast requests and 1 slow one, and the p99 drops to 10 ms while the maximum stays at 1,000 ms. A percentile is a cut point, and it says nothing about what lies beyond the cut. That is why you watch several: p50 for the typical case, p99 and p99.9 for the tail, and the maximum for the worst thing that happened.

:::callout note "Two details that bite people"
Libraries interpolate between samples in different ways, so two tools can disagree on the same small data set. And a high percentile needs enough samples to exist. With 500 requests in a window, the nearest rank p99.9 is position `ceil(499.5) = 500`, which is just the maximum under another name. You want well over 10,000 samples before p99.9 rests on more than a handful of them.

:::

Also decide what the unit is. If a user makes 40 requests in a session and each has a 1% chance of being slow, independently, then `1 - 0.99^40` is 33%. A third of sessions hit your "rare" p99.

:::math
P(\text{session sees a slow request}) = 1 - 0.99^{40} \approx 33\%
:::

:::aside 🐢 "The slow request"
I am only 1% of your requests. I am in a third of your sessions.
:::

## You cannot average percentiles

Averaging percentiles goes wrong in both directions. Here the average is far too low:

:::matrix
| Server | Requests | Latencies | p99 |
|---|---|---|---|
| A | 900 | all 10 ms | 10 ms |
| B | 100 | all 1,000 ms | 1,000 ms |
:::

The mean of the two p99s is 505 ms. Weighting by request count gives 109 ms. The true p99 of all 1,000 requests is 1,000 ms, because 10% of them were slow.

:::now-progress
# three answers for one p99, as a share of the true 1,000 ms
mean of p99s: 505 ms | 51 | warn
weighted by count: 109 ms | 11 | warn
true pooled p99: 1,000 ms | 100 | acc
:::

Now two where the average is far too high. Server A handles 1,000 requests, 985 at 10 ms and 15 at 500 ms, so its p99 is 500 ms. Server B handles 9,000 requests, all at 10 ms. The mean of the p99s is 255 ms and the weighted mean is 59 ms. The pooled data has 15 slow requests in 10,000, which is 0.15%, so the true p99 is 10 ms.

:::matrix
| Method | First pair of servers | Second pair of servers |
|---|---|---|
| Mean of the two p99s | 505 ms | 255 ms |
| Weighted by request count | 109 ms | 59 ms |
| **True pooled p99** | **1,000 ms** | **10 ms** |
| Direction of the error | far too low | far too high |
:::

Weighting does not rescue the method, because a percentile has forgotten how many samples sat on each side of every other value. The only general promise is a weak one: the pooled p99 lies somewhere between the smallest and the largest of the group p99s.

The same applies across time. The average of sixty one-minute p99s is not the p99 of the hour. A quiet minute at 3 a.m. with 20 requests gets the same vote as a peak minute with 20,000.

:::callout warn "If your metrics pipeline stores percentiles, it cannot answer new questions"
A client that computes its own p99 and ships only that number has thrown the data away. You can still plot it per instance. You cannot combine instances, routes or time ranges afterwards, by any formula.
:::

## Keep histograms, not percentiles

A histogram stores a count per latency bucket. Counts add. Merging servers, routes or minutes is adding arrays, and the percentile is computed once, at the end, from the merged counts. The price is resolution: all you know about a sample is which bucket it landed in.

:::mermaid
graph LR
  A["Server A<br/>bucket counts"] --> M["Add the arrays"]
  B["Server B<br/>bucket counts"] --> M
  C["Server C<br/>bucket counts"] --> M
  M --> P["Compute the percentile<br/>once, at the end"]
:::

With hand-picked buckets, that price can be large. Prometheus classic histograms assume samples are spread evenly inside a bucket and interpolate linearly. Suppose all 1,000 requests took 260 ms, and your buckets have boundaries at 250 ms and 500 ms. The estimated p99 is:

:::math
250 + (500 - 250) \times \frac{990}{1000} = 497.5\ \text{ms}
:::

The truth is 260 ms. The estimate is 91% too high, and nothing on the graph warns you. If the quantile falls in the last `+Inf` bucket, `histogram_quantile` returns the upper bound of the bucket below it, so a p99 line that sits perfectly flat on your highest finite boundary means "at least this".

Two fixes. First, if you have an objective such as "99% under 300 ms", make 300 ms a bucket boundary. The fraction under it is then exact, with no interpolation. Second, use buckets that grow by a constant factor, so the relative error is the same at 2 ms and at 20 s. HdrHistogram does this by keeping a chosen number of significant decimal digits. DDSketch guarantees a relative error on the quantile and merges fully. Prometheus native histograms use exponential buckets; they have been stable since v3.8.0, and from v3.9 you turn on collection with the `scrape_native_histograms` setting.

:::tabs
:::tab "Classic buckets"
:::concept perf "Hand-picked boundaries"
Interpolates linearly inside a bucket. Exact at a boundary, so put your objective on one. Coarse buckets can be badly wrong.
:::
:::
:::tab "HdrHistogram"
:::concept perf "Significant digits"
Keeps a chosen number of significant decimal digits, so relative precision holds from microseconds to seconds.
:::
:::
:::tab "DDSketch"
:::concept dist "Relative error guarantee"
Guarantees a relative error on the quantile, and sketches merge fully.
:::
:::
:::tab "Native histograms"
:::concept dist "Exponential buckets in Prometheus"
Stable since v3.8.0. From v3.9 you turn on collection with the scrape_native_histograms setting.
:::
:::
:::

The PromQL differs in one place. Classic histograms must keep the `le` label through the aggregation:

```text
histogram_quantile(0.99, sum by (le) (rate(http_request_duration_seconds_bucket[5m])))
histogram_quantile(0.99, sum(rate(http_request_duration_seconds[5m])))
```

The first line is for classic histograms, the second for native ones.

To see all this at once, the script below builds a fleet of three healthy servers and one small sick one, where 20% of requests hit a slow path. It compares the exact pooled percentile with two kinds of merged histogram. `PROM` is the default bucket list of the Prometheus client libraries (the Rust `prometheus` crate 0.13.4 has exactly these). The log buckets use eight per doubling, a growth factor of about 1.09.

:::details "Full source of merge.py"
```python filename="merge.py"
import math
import random
from bisect import bisect_left
from collections import Counter

PROM = [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0]
GROWTH = 2 ** (1 / 8)  # eight buckets per doubling


def percentile(samples, p):
    """Nearest rank: the smallest value with at least p% of samples at or below it."""
    ordered = sorted(samples)
    return ordered[math.ceil(p * len(ordered) / 100) - 1]


def server(rng, count, median, slow_share):
    for _ in range(count):
        seconds = rng.lognormvariate(math.log(median), 0.35)
        if rng.random() < slow_share:
            seconds += rng.uniform(0.3, 0.9)
        yield seconds


def fixed_quantile(counts, p):
    """Linear interpolation inside a bucket, as for a Prometheus classic histogram."""
    rank, seen = p / 100 * sum(counts.values()), 0
    for i in range(len(PROM)):
        if seen + counts[i] >= rank:
            low = PROM[i - 1] if i else 0.0
            return low + (PROM[i] - low) * (rank - seen) / counts[i]
        seen += counts[i]
    return PROM[-1]


def log_quantile(counts, p):
    """Buckets grow by a constant factor; answer with the bucket's geometric middle."""
    rank, seen = math.ceil(p * sum(counts.values()) / 100), 0
    for i in sorted(counts):
        seen += counts[i]
        if seen >= rank:
            return GROWTH ** (i - 0.5)


rng = random.Random(7)
# (requests, median seconds, share that hits a slow path)
shapes = [(40_000, 0.020, 0.001)] * 3 + [(2_000, 0.030, 0.20)]
fleet = [list(server(rng, *shape)) for shape in shapes]
pooled = [s for samples in fleet for s in samples]

per_server = [percentile(samples, 99) for samples in fleet]
weighted = sum(p * len(s) for p, s in zip(per_server, fleet)) / len(pooled)

fixed, log = Counter(), Counter()
for samples in fleet:  # merging histograms is adding counters
    fixed += Counter(bisect_left(PROM, s) for s in samples)
    log += Counter(math.ceil(math.log(s, GROWTH)) for s in samples)

ms = lambda s: f"{s * 1000:7.1f} ms"
print("p99 per server    ", " ".join(ms(p) for p in per_server))
for p in (50, 99, 99.9):
    print(f"\np{p}")
    print("  exact, pooled     ", ms(percentile(pooled, p)))
    print("  merged, PROM      ", ms(fixed_quantile(fixed, p)))
    print("  merged, log       ", ms(log_quantile(log, p)), f"({len(log)} buckets)")
    if p == 99:
        print("  mean of p99s      ", ms(sum(per_server) / len(per_server)))
        print("  weighted by count ", ms(weighted))
```
:::

```text
p99 per server        45.4 ms    46.0 ms    45.5 ms   904.4 ms

p50
  exact, pooled         20.1 ms
  merged, PROM          20.1 ms
  merged, log           19.4 ms (50 buckets)

p99
  exact, pooled         49.5 ms
  merged, PROM          50.0 ms
  merged, log           50.3 ms (50 buckets)
  mean of p99s         260.3 ms
  weighted by count     59.7 ms

p99.9
  exact, pooled        793.0 ms
  merged, PROM         850.9 ms
  merged, log          805.2 ms (50 buckets)
```

Averaging the p99s overstates the fleet p99 by a factor of five. Both histograms land close. The fixed buckets do well at p99 partly by luck, since the true value sits right next to the 50 ms boundary. At p99.9 the answer falls inside the wide 0.5 s to 1 s bucket and the error grows to 7%. Fifty log buckets stay within a few percent everywhere.

:::now-progress
# fleet p99 by method, relative to the mean of p99s (260.3 ms)
exact, pooled: 49.5 ms | 19 | acc
merged, PROM: 50.0 ms | 19 | blue
merged, log: 50.3 ms | 19 | blue
weighted by count: 59.7 ms | 23 | purple
mean of p99s: 260.3 ms | 100 | warn
:::

The sick server has a p99 of 904 ms and the fleet p99 barely moves, because that server takes under 2% of the traffic. Aggregate for the headline, and keep a per-instance view for finding the culprit.

:::callout success "The rule"
Merge counts first and compute the percentile last. Keep `instance` as a label so you can still ask which machine is sick.
:::

## Coordinated omission

A perfect histogram can still be wrong, because of which samples went into it.

A load generator opens a connection, sends a request, waits for the response, then sends the next. Its plan is one request every 10 ms. The server freezes for 5 seconds. A real population of users would keep arriving during the freeze and all of them would wait. The generator waits politely with them: it has one request outstanding, records one slow sample, and sends nothing else until the server recovers. The measuring instrument has coordinated with the thing it measures, and it omitted exactly the bad samples. Gil Tene popularised the name for this: coordinated omission.

:::diagram "Coordinated omission: the samples that never get taken"
<svg viewBox="0 0 640 206" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The planned requests keep coming during a freeze but a waiting client sends nothing">
<rect x="280" y="18" width="85" height="155" rx="4" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1"/>
<text x="322.5" y="32" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="600">server</text>
<text x="322.5" y="44" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="600">frozen</text>
<text x="100" y="70" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="600">the plan</text>
<text x="100" y="132" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="600">a waiting</text>
<text x="100" y="147" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="600">client</text>
<path d="M110 54 L110 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M118.5 54 L118.5 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M127 54 L127 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M135.5 54 L135.5 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M144 54 L144 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M152.5 54 L152.5 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M161 54 L161 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M169.5 54 L169.5 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M178 54 L178 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M186.5 54 L186.5 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M195 54 L195 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M203.5 54 L203.5 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M212 54 L212 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M220.5 54 L220.5 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M229 54 L229 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M237.5 54 L237.5 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M246 54 L246 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M254.5 54 L254.5 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M263 54 L263 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M271.5 54 L271.5 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M280 54 L280 76" fill="none" stroke="var(--warn)" stroke-width="2"/>
<path d="M288.5 54 L288.5 76" fill="none" stroke="var(--warn)" stroke-width="2"/>
<path d="M297 54 L297 76" fill="none" stroke="var(--warn)" stroke-width="2"/>
<path d="M305.5 54 L305.5 76" fill="none" stroke="var(--warn)" stroke-width="2"/>
<path d="M314 54 L314 76" fill="none" stroke="var(--warn)" stroke-width="2"/>
<path d="M322.5 54 L322.5 76" fill="none" stroke="var(--warn)" stroke-width="2"/>
<path d="M331 54 L331 76" fill="none" stroke="var(--warn)" stroke-width="2"/>
<path d="M339.5 54 L339.5 76" fill="none" stroke="var(--warn)" stroke-width="2"/>
<path d="M348 54 L348 76" fill="none" stroke="var(--warn)" stroke-width="2"/>
<path d="M356.5 54 L356.5 76" fill="none" stroke="var(--warn)" stroke-width="2"/>
<path d="M365 54 L365 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M373.5 54 L373.5 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M382 54 L382 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M390.5 54 L390.5 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M399 54 L399 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M407.5 54 L407.5 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M416 54 L416 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M424.5 54 L424.5 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M433 54 L433 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M441.5 54 L441.5 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M450 54 L450 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M458.5 54 L458.5 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M467 54 L467 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M475.5 54 L475.5 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M484 54 L484 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M492.5 54 L492.5 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M501 54 L501 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M509.5 54 L509.5 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M518 54 L518 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M526.5 54 L526.5 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M535 54 L535 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M543.5 54 L543.5 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M552 54 L552 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M560.5 54 L560.5 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M569 54 L569 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M577.5 54 L577.5 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M586 54 L586 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M594.5 54 L594.5 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M603 54 L603 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M611.5 54 L611.5 76" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M110 124 L110 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M118.5 124 L118.5 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M127 124 L127 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M135.5 124 L135.5 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M144 124 L144 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M152.5 124 L152.5 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M161 124 L161 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M169.5 124 L169.5 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M178 124 L178 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M186.5 124 L186.5 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M195 124 L195 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M203.5 124 L203.5 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M212 124 L212 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M220.5 124 L220.5 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M229 124 L229 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M237.5 124 L237.5 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M246 124 L246 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M254.5 124 L254.5 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M263 124 L263 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M271.5 124 L271.5 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M365 124 L365 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M373.5 124 L373.5 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M382 124 L382 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M390.5 124 L390.5 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M399 124 L399 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M407.5 124 L407.5 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M416 124 L416 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M424.5 124 L424.5 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M433 124 L433 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M441.5 124 L441.5 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M450 124 L450 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M458.5 124 L458.5 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M467 124 L467 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M475.5 124 L475.5 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M484 124 L484 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M492.5 124 L492.5 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M501 124 L501 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M509.5 124 L509.5 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M518 124 L518 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M526.5 124 L526.5 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M535 124 L535 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M543.5 124 L543.5 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M552 124 L552 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M560.5 124 L560.5 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M569 124 L569 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M577.5 124 L577.5 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M586 124 L586 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M594.5 124 L594.5 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M603 124 L603 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<path d="M611.5 124 L611.5 146" fill="none" stroke="var(--acc)" stroke-width="2"/>
<circle cx="280" cy="135" r="6" fill="var(--warn)"/>
<text x="322.5" y="101" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="11" font-weight="400">users would</text>
<text x="322.5" y="113" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="11" font-weight="400">arrive</text>
<text x="322.5" y="157" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="11" font-weight="400">one slow</text>
<text x="322.5" y="169" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="11" font-weight="400">sample</text>
<path d="M110 180 L620 180" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<path d="M110 176 L110 184" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="110" y="198" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">0 s</text>
<path d="M280 176 L280 184" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="280" y="198" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">10 s</text>
<path d="M365 176 L365 184" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="365" y="198" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">15 s</text>
<path d="M620 176 L620 184" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="620" y="198" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">30 s</text>
</svg>
:::

The script runs 30 simulated seconds with a 1 ms service time and a freeze from second 10 to second 15. It times every request from when it was sent, and again from when the plan said to send it. The third row applies HdrHistogram's correction, which back-fills the samples a stalled client never took.

:::details "Full source of omission.py"
```python filename="omission.py"
import math

SERVICE_MS = 1
INTERVAL_MS = 10          # the plan: 100 requests a second
STALL = (10_000, 15_000)  # the server does nothing for 5 s
RUN_MS = 30_000


def finish_time(sent):
    start = STALL[1] if STALL[0] <= sent < STALL[1] else sent
    return start + SERVICE_MS


def report(name, latencies):
    ordered = sorted(latencies)
    at = lambda p: ordered[math.ceil(p * len(ordered) / 100) - 1]
    mean = sum(ordered) / len(ordered)
    print(f"{name:22} n={len(ordered):5}  mean={mean:7.1f}  p50={at(50):5}  "
          f"p90={at(90):5}  p99={at(99):5}  max={ordered[-1]:5}")


# One connection that waits for each response before sending the next.
free_at = 0
from_send, from_plan = [], []
for intended in range(0, RUN_MS, INTERVAL_MS):
    sent = max(intended, free_at)
    free_at = finish_time(sent)
    from_send.append(free_at - sent)
    from_plan.append(free_at - intended)

report("timed from send", from_send)
report("timed from schedule", from_plan)

# After the fact: what HdrHistogram's correction does with the send-timed numbers.
filled = []
for latency in from_send:
    filled.append(latency)
    missing = latency - INTERVAL_MS
    while missing >= INTERVAL_MS:  # samples the stalled client never took
        filled.append(missing)
        missing -= INTERVAL_MS
report("send, back-filled", filled)
```
:::

```text
timed from send        n= 3000  mean=    2.7  p50=    1  p90=    1  p99=    1  max= 5001
timed from schedule    n= 3000  mean=  464.8  p50=    1  p90= 2301  p99= 4731  max= 5001
send, back-filled      n= 3499  mean=  359.0  p50=    1  p90= 1511  p99= 4661  max= 5001
```

The server was unavailable for a sixth of the run, and the naive measurement reports a p99 of 1 ms.

:::signals
:::signal Timed from send
p99 of 1 ms. The instrument waited with the server and recorded one slow sample.
:::
:::signal Timed from schedule
p99 of 4,731 ms. Every planned request is charged from the moment it was due.
:::
:::signal Back-filled
p99 of 4,661 ms but p90 of 1,511 ms against 2,301 ms. It rebuilds the freeze, not the backlog.
:::
:::

You can check the honest row by hand. The request planned for the instant of the freeze finishes 5,001 ms late. After that the client fires back to back, gaining 9 ms on its schedule with each request (10 ms planned, 1 ms spent), so the next ones are 4,992 ms late, then 4,983 ms, and so on. Clearing the lag takes 556 requests: the 500 planned during the freeze and 56 more that came due while catching up. That is 18.5% of the run. The p99 of 3,000 samples is the 31st worst, `5001 - 30 × 9 = 4,731`, which is the number printed.

Back-filling gets the p99 about right and understates the p90, because it reconstructs the freeze but not the backlog after it. It is better to generate load on a schedule in the first place. wrk2 takes a target rate with `-R` and measures from the intended send time; its README shows a run with a 1.4 s stall where the corrected p99 is 1.27 s and the uncorrected one is 6.04 ms. In k6, the `constant-arrival-rate` and `ramping-arrival-rate` executors are the open model, where new work starts on a clock whether or not old work has finished.

The same trap exists inside servers. A timer that starts when your handler starts does not see the time a request spent in the accept queue or waiting for a worker. If the process pauses, requests pile up outside the timer. Measure at the caller, or record the enqueue time and measure from that.

:::callout info "Where to start the clock"
Start it when the work was due, not when your code got round to it. That is the intended send time in a load generator, and the enqueue time inside a server.
:::

:::eyebrow part 2 · why the tail appears
:::

## Fan-out turns rare into normal

Back to the page with 100 calls.

:::diagram "One slow square out of a hundred decides the page"
<svg viewBox="0 0 640 232" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="A page fanning out to one hundred calls, one of which is slow">
<defs><marker id="tl-fan" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="14" y="92" width="130" height="56" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="79" y="116" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Page</text><text x="79" y="133" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">waits for all</text>
<rect x="240" y="14" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="263" y="14" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="286" y="14" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="309" y="14" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="332" y="14" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="355" y="14" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="378" y="14" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="401" y="14" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="424" y="14" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="447" y="14" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="240" y="35" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="263" y="35" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="286" y="35" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="309" y="35" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="332" y="35" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="355" y="35" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="378" y="35" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="401" y="35" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="424" y="35" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="447" y="35" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="240" y="56" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="263" y="56" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="286" y="56" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="309" y="56" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="332" y="56" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="355" y="56" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="378" y="56" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="401" y="56" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="424" y="56" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="447" y="56" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="240" y="77" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="263" y="77" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="286" y="77" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="309" y="77" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="332" y="77" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="355" y="77" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="378" y="77" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="401" y="77" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="424" y="77" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="447" y="77" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="240" y="98" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="263" y="98" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="286" y="98" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="309" y="98" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="332" y="98" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="355" y="98" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="378" y="98" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="401" y="98" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="424" y="98" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="447" y="98" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="240" y="119" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="263" y="119" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="286" y="119" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="309" y="119" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="332" y="119" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="355" y="119" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="378" y="119" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="401" y="119" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="424" y="119" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="447" y="119" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="240" y="140" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="263" y="140" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="286" y="140" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="309" y="140" width="18" height="16" rx="3" fill="var(--fnc-bg)" stroke="var(--warn)" stroke-width="2.4"/>
<rect x="332" y="140" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="355" y="140" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="378" y="140" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="401" y="140" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="424" y="140" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="447" y="140" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="240" y="161" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="263" y="161" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="286" y="161" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="309" y="161" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="332" y="161" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="355" y="161" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="378" y="161" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="401" y="161" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="424" y="161" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="447" y="161" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="240" y="182" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="263" y="182" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="286" y="182" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="309" y="182" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="332" y="182" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="355" y="182" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="378" y="182" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="401" y="182" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="424" y="182" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="447" y="182" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="240" y="203" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="263" y="203" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="286" y="203" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="309" y="203" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="332" y="203" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="355" y="203" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="378" y="203" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="401" y="203" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="424" y="203" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<rect x="447" y="203" width="18" height="16" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="0.8"/>
<path d="M144 120 L232 120" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#tl-fan)"/>
<path d="M318 148 L490 148" fill="none" stroke="var(--warn)" stroke-width="1.6"/>
<text x="496" y="142" text-anchor="start" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="600">one call: 1 s</text>
<text x="496" y="160" text-anchor="start" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="600">page: 1 s</text>
<text x="496" y="40" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">99 calls:</text>
<text x="496" y="58" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="400">10 ms each</text>
</svg>
:::

The same request as a flow, with the one unlucky service holding up everything:

:::mermaid
graph LR
  U[User] --> R[Page server]
  R --> S1[Service 1: fast]
  R --> S2[Service 2: fast]
  R --> S3[Service 3: 1 s this time]
  R --> S4[Services 4 to 100: fast]
  S3 --> W[Page waits 1 s]
:::

If each call is slow with probability `q`, and the calls are independent, the page is slow when at least one call is:

:::math
P(\text{page slow}) = 1 - (1 - q)^N
:::

:::now-progress
# pages hit when q = 1%, by number of parallel calls
1 call: 1% | 1 | acc
10 calls: 9.6% | 10 | acc
50 calls: 39.5% | 40 | purple
100 calls: 63.4% | 63 | warn
200 calls: 86.6% | 87 | warn
:::

Turn it around to get a target. For a page to be fast 99% of the time, each of N calls must be fast with probability `0.99^(1/N)`. For 10 calls that is the leaf's p99.9. For 100 calls it is the p99.99. Even the page's median with 100 calls is governed by the leaf's p99.3, since `0.5^(1/100)` is 0.9931.

:::math
q_{\text{leaf, fast}} = 0.99^{1/N} \qquad N = 100 \Rightarrow 0.9999
:::

Dean and Barroso's "The Tail at Scale" reports the effect in a measured Google service. One random leaf request had a p99 of 10 ms. Waiting for all leaf requests had a p99 of 140 ms. Waiting for only 95% of them had a p99 of 70 ms, so the slowest 5% accounted for half of the total.

:::matrix
| What was timed (p99) | Latency |
|---|---|
| One random leaf request | 10 ms |
| 95% of all leaf requests | 70 ms |
| All leaf requests | 140 ms |
:::

Independence is an assumption. If slowness is shared, say every call goes through one overloaded database, the calls tend to be slow together, and the formula overstates how many pages are hit while understating how badly a bad moment goes. Serial calls are a different sum: latencies add, but percentiles do not. The p99 of two calls in sequence is not the sum of their p99s, so measure the whole operation as well as its parts.

## Queueing: why utilisation is the lever

Tails come from garbage collection, compaction, noisy neighbours, cold caches and lost packets. The most dependable source is waiting in line.

:::grid
:::gitem Garbage collection
The process pauses and requests pile up.
:::
:::gitem Compaction
Background work competes with the request path.
:::
:::gitem Noisy neighbours
Someone else is using the hardware you share.
:::
:::gitem Cold caches
The first request pays for everyone after it.
:::
:::gitem Lost packets
A retransmit costs far more than a normal round trip.
:::
:::gitem Queueing
The most dependable source of all: waiting in line.
:::
:::

For one server with random (Poisson) arrivals and exponentially distributed service times, the time a request spends in the system is itself exponential. With mean service time `S` and utilisation `ρ` (the fraction of time the server is busy):

:::math
\text{percentile}_p = \frac{S \cdot \ln\left(\frac{100}{100-p}\right)}{1 - \rho}
:::

With `1 - ρ` in the denominator, going from 50% to 90% busy multiplies every percentile by five. The script checks the formula against a simulation of one million requests, then tries two variations.

:::diagram "The hockey stick: p99 against utilisation"
<svg viewBox="0 0 640 262" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="p99 rising steeply as utilisation approaches one hundred percent">
<path d="M70 220 L610 220" fill="none" stroke="var(--line)" stroke-width="0.8"/>
<text x="62" y="224" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">0</text>
<path d="M70 170 L610 170" fill="none" stroke="var(--line)" stroke-width="0.8"/>
<text x="62" y="174" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">250</text>
<path d="M70 120 L610 120" fill="none" stroke="var(--line)" stroke-width="0.8"/>
<text x="62" y="124" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">500</text>
<path d="M70 70 L610 70" fill="none" stroke="var(--line)" stroke-width="0.8"/>
<text x="62" y="74" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">750</text>
<path d="M70 20 L610 20" fill="none" stroke="var(--line)" stroke-width="0.8"/>
<text x="62" y="24" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">1000</text>
<path d="M70.0 210.8 L72.7 210.7 L75.4 210.7 L78.1 210.6 L80.8 210.6 L83.5 210.6 L86.2 210.5 L88.9 210.5 L91.6 210.4 L94.3 210.4 L97.0 210.3 L99.7 210.3 L102.4 210.2 L105.1 210.1 L107.8 210.1 L110.5 210.0 L113.2 210.0 L115.9 209.9 L118.6 209.9 L121.3 209.8 L124.0 209.8 L126.7 209.7 L129.4 209.7 L132.1 209.6 L134.8 209.5 L137.5 209.5 L140.2 209.4 L142.9 209.4 L145.6 209.3 L148.3 209.2 L151.0 209.2 L153.7 209.1 L156.4 209.0 L159.1 209.0 L161.8 208.9 L164.5 208.8 L167.2 208.8 L169.9 208.7 L172.6 208.6 L175.3 208.6 L178.0 208.5 L180.7 208.4 L183.4 208.3 L186.1 208.3 L188.8 208.2 L191.5 208.1 L194.2 208.0 L196.9 208.0 L199.6 207.9 L202.3 207.8 L205.0 207.7 L207.7 207.6 L210.4 207.6 L213.1 207.5 L215.8 207.4 L218.5 207.3 L221.2 207.2 L223.9 207.1 L226.6 207.0 L229.3 206.9 L232.0 206.8 L234.7 206.7 L237.4 206.7 L240.1 206.6 L242.8 206.5 L245.5 206.4 L248.2 206.3 L250.9 206.1 L253.6 206.0 L256.3 205.9 L259.0 205.8 L261.7 205.7 L264.4 205.6 L267.1 205.5 L269.8 205.4 L272.5 205.3 L275.2 205.1 L277.9 205.0 L280.6 204.9 L283.3 204.8 L286.0 204.6 L288.7 204.5 L291.4 204.4 L294.1 204.3 L296.8 204.1 L299.5 204.0 L302.2 203.8 L304.9 203.7 L307.6 203.6 L310.3 203.4 L313.0 203.3 L315.7 203.1 L318.4 202.9 L321.1 202.8 L323.8 202.6 L326.5 202.5 L329.2 202.3 L331.9 202.1 L334.6 201.9 L337.3 201.8 L340.0 201.6 L342.7 201.4 L345.4 201.2 L348.1 201.0 L350.8 200.8 L353.5 200.6 L356.2 200.4 L358.9 200.2 L361.6 200.0 L364.3 199.8 L367.0 199.5 L369.7 199.3 L372.4 199.1 L375.1 198.8 L377.8 198.6 L380.5 198.3 L383.2 198.1 L385.9 197.8 L388.6 197.5 L391.3 197.3 L394.0 197.0 L396.7 196.7 L399.4 196.4 L402.1 196.1 L404.8 195.8 L407.5 195.4 L410.2 195.1 L412.9 194.8 L415.6 194.4 L418.3 194.1 L421.0 193.7 L423.7 193.3 L426.4 192.9 L429.1 192.5 L431.8 192.1 L434.5 191.7 L437.2 191.2 L439.9 190.8 L442.6 190.3 L445.3 189.8 L448.0 189.3 L450.7 188.8 L453.4 188.2 L456.1 187.7 L458.8 187.1 L461.5 186.5 L464.2 185.9 L466.9 185.2 L469.6 184.6 L472.3 183.9 L475.0 183.2 L477.7 182.4 L480.4 181.6 L483.1 180.8 L485.8 180.0 L488.5 179.1 L491.2 178.1 L493.9 177.2 L496.6 176.1 L499.3 175.1 L502.0 173.9 L504.7 172.8 L507.4 171.5 L510.1 170.2 L512.8 168.8 L515.5 167.4 L518.2 165.8 L520.9 164.2 L523.6 162.4 L526.3 160.6 L529.0 158.6 L531.7 156.5 L534.4 154.2 L537.1 151.8 L539.8 149.2 L542.5 146.3 L545.2 143.2 L547.9 139.9 L550.6 136.3 L553.3 132.3 L556.0 127.9 L558.7 123.0 L561.4 117.7 L564.1 111.6 L566.8 104.9 L569.5 97.2 L572.2 88.4 L574.9 78.3 L577.6 66.5 L580.3 52.5 L583.0 35.8" fill="none" stroke="var(--acc)" stroke-width="2.6"/>
<circle cx="232.0" cy="206.8" r="4.5" fill="var(--fnc)"/>
<text x="232" y="196.84" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="600">66</text>
<text x="232" y="238" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">30%</text>
<circle cx="340.0" cy="201.6" r="4.5" fill="var(--fnc)"/>
<text x="340" y="191.58" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="600">92</text>
<text x="340" y="238" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">50%</text>
<circle cx="448.0" cy="189.3" r="4.5" fill="var(--fnc)"/>
<text x="448" y="179.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="600">154</text>
<text x="448" y="238" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">70%</text>
<circle cx="502.0" cy="173.9" r="4.5" fill="var(--fnc)"/>
<text x="498" y="163.94" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="600">230</text>
<text x="502" y="238" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">80%</text>
<circle cx="556.0" cy="127.9" r="4.5" fill="var(--fnc)"/>
<text x="546" y="113" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="600">461</text>
<text x="553" y="238" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">90%</text>
<circle cx="583.0" cy="35.8" r="4.5" fill="var(--fnc)"/>
<text x="573" y="39.8" text-anchor="end" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="600">921 ms</text>
<text x="586" y="238" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">95%</text>
<text x="80" y="10" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">p99 (ms) from the formula, S = 10 ms</text>
<text x="340" y="256" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">utilisation</text>
</svg>
:::

:::details "Full source of queue_sim.py"
```python filename="queue_sim.py"
import heapq
import math
import random

N = 1_000_000


def waits(rng, load, mean_ms, service, servers=1, shared=True):
    """FIFO queue with Poisson arrivals. Returns (wait, service) pairs in ms."""
    rate = load * servers / mean_ms
    now, free = 0.0, [0.0] * servers  # when each server is next idle
    out = []
    for _ in range(N):
        now += rng.expovariate(rate)
        work = service(rng)
        if shared:  # one line: whoever is idle first takes the next request
            start = max(now, free[0])
            heapq.heapreplace(free, start + work)
        else:       # a line per server, chosen at random
            i = rng.randrange(servers)
            start = max(now, free[i])
            free[i] = start + work
        out.append((start - now, work))
    return out


def pct(values, p):
    values = sorted(values)
    return values[math.ceil(p * len(values) / 100) - 1]


steady = lambda rng: rng.expovariate(1 / 10)

print("one server, exponential service, mean 10 ms")
print("load   p50 sim / formula     p99 sim / formula")
for load in (0.3, 0.5, 0.7, 0.8, 0.9, 0.95):
    total = [w + s for w, s in waits(random.Random(1), load, 10, steady)]
    f = lambda p: 10 * math.log(100 / (100 - p)) / (1 - load)
    print(f"{load:.2f}  {pct(total, 50):6.1f} / {f(50):6.1f}     "
          f"{pct(total, 99):6.1f} / {f(99):6.1f}")

mixed = lambda rng: 1000.0 if rng.random() < 0.01 else 10.0
print("\n99% take 10 ms, 1% take 1000 ms (mean 19.9 ms), load 0.5, one server")
result = waits(random.Random(1), 0.5, 19.9, mixed)
quick = [w + s for w, s in result if s == 10.0]
print(f"mean wait {sum(w for w, _ in result) / N:.0f} ms")
print(f"requests that need 10 ms: p50 {pct(quick, 50):.0f} ms, "
      f"p90 {pct(quick, 90):.0f} ms, p99 {pct(quick, 99):.0f} ms")

print("\nfour servers, load 0.8, exponential 10 ms")
for name, shared in (("one shared queue", True), ("random, own queue", False)):
    total = [w + s for w, s in waits(random.Random(1), 0.8, 10, steady, 4, shared)]
    print(f"{name:18} p50 {pct(total, 50):5.1f} ms   p99 {pct(total, 99):6.1f} ms")
```
:::

```text
one server, exponential service, mean 10 ms
load   p50 sim / formula     p99 sim / formula
0.30     9.9 /    9.9       65.9 /   65.8
0.50    13.9 /   13.9       91.6 /   92.1
0.70    23.1 /   23.1      152.4 /  153.5
0.80    34.5 /   34.7      229.0 /  230.3
0.90    68.6 /   69.3      451.7 /  460.5
0.95   136.7 /  138.6     1042.2 /  921.0

99% take 10 ms, 1% take 1000 ms (mean 19.9 ms), load 0.5, one server
mean wait 251 ms
requests that need 10 ms: p50 10 ms, p90 914 ms, p99 2115 ms

four servers, load 0.8, exponential 10 ms
one shared queue   p50  13.4 ms   p99   68.5 ms
random, own queue  p50  34.8 ms   p99  235.2 ms
```

The match is close until 95% load, where a million samples still miss the p99 by 13%. Busy periods become very long there, so neighbouring samples are strongly correlated and you have far fewer independent observations than you think. A heavily loaded system is also a hard one to measure.

The second experiment matters more. The server is only half busy, yet one request in ten that needs 10 ms of work takes over 900 ms. The Pollaczek-Khinchine formula says why. Mean waiting time in this kind of queue depends on the mean of the *squared* service time:

:::math
W_q = \frac{\lambda \, E[S^2]}{2(1-\rho)}
:::

Here `E[S²]` is `0.99 × 10² + 0.01 × 1000² = 10,099 ms²`, and the arrival rate `λ` is `0.5 / 19.9` per millisecond. That gives a wait of about 254 ms, against 251 ms simulated. If every request took the same 19.9 ms, the same formula gives 10 ms. The rare long job contributes 99% of `E[S²]`. So give slow work its own pool or queue: reports, exports and large tenants should not share a line with point lookups.

:::callout tip "Separate the elephants from the mice"
A short lookup stuck behind a long export pays the export's price. Two queues cost little and protect the fast path.
:::

:::section where the line forms
:::

The third experiment is about where the line forms. With four servers at the same load, one shared queue gives a p99 of 69 ms. Picking a server at random gives 235 ms, because a request can queue behind a busy server while another sits idle. So balance on outstanding requests rather than at random, and do not split capacity into more private queues than you must. A database connection pool is one of these queues too, with its own [sizing traps](/writing/postgres-connection-pooling-pitfalls).

:::diagram "Same four servers, same load, different lines"
<svg viewBox="0 0 640 228" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="One shared queue compared with a private queue per server">
<defs><marker id="tl-q" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="150" y="18" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">one shared queue</text>
<rect x="130" y="96" width="13" height="18" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4"/>
<rect x="112" y="96" width="13" height="18" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4"/>
<rect x="94" y="96" width="13" height="18" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4"/>
<rect x="76" y="96" width="13" height="18" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4"/>
<path d="M149 105 L208 51" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tl-q)"/>
<rect x="212" y="38" width="54" height="26" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/><text x="239" y="55" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">busy</text>
<path d="M149 105 L208 91" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tl-q)"/>
<rect x="212" y="78" width="54" height="26" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/><text x="239" y="95" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">busy</text>
<path d="M149 105 L208 131" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tl-q)"/>
<rect x="212" y="118" width="54" height="26" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/><text x="239" y="135" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">busy</text>
<path d="M149 105 L208 171" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tl-q)"/>
<rect x="212" y="158" width="54" height="26" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/><text x="239" y="175" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">busy</text>
<text x="150" y="214" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">p99 68.5 ms</text>
<path d="M320 10 L320 222" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="4 5"/>
<text x="480" y="18" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">random, a queue each</text>
<rect x="518" y="42" width="13" height="18" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4"/>
<rect x="500" y="42" width="13" height="18" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4"/>
<rect x="482" y="42" width="13" height="18" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4"/>
<rect x="464" y="42" width="13" height="18" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4"/>
<rect x="446" y="42" width="13" height="18" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4"/>
<path d="M534 51 L548 51" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tl-q)"/>
<rect x="552" y="38" width="54" height="26" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/><text x="579" y="55" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">busy</text>
<path d="M534 91 L548 91" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tl-q)"/>
<rect x="552" y="78" width="54" height="26" rx="5" fill="none" stroke="var(--dim)" stroke-width="1.4"/><text x="579" y="95" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">idle</text>
<rect x="518" y="122" width="13" height="18" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4"/>
<rect x="500" y="122" width="13" height="18" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4"/>
<path d="M534 131 L548 131" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tl-q)"/>
<rect x="552" y="118" width="54" height="26" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/><text x="579" y="135" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">busy</text>
<rect x="518" y="162" width="13" height="18" rx="3" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4"/>
<path d="M534 171 L548 171" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tl-q)"/>
<rect x="552" y="158" width="54" height="26" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/><text x="579" y="175" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">busy</text>
<text x="480" y="214" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13" font-weight="600">p99 235.2 ms</text>
</svg>
:::

:::eyebrow part 3 · cutting the tail
:::

## Hedged and tied requests

If slowness is often bad luck (this replica is paused, that one has a long queue), a second copy of the request will probably be fine. A hedged request sends to one replica, waits a while, and if nothing has come back, sends to another. The first answer wins.

:::diagram-sequence
:::step "The client sends the request to replica A and starts a timer set to the hedge delay."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Hedged request, step 1">
<defs><marker id="tl-h1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="20" y="80" width="130" height="56" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="85" y="104" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Client</text><text x="85" y="121" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">sends once</text>
<rect x="470" y="16" width="150" height="56" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="545" y="40" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Replica A</text><text x="545" y="57" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">queued request</text>
<rect x="470" y="144" width="150" height="56" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="545" y="168" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Replica B</text><text x="545" y="185" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">idle</text>
<path d="M150 92 L470 36" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#tl-h1)"/>
<path d="M150 124 L470 180" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tl-h1)" stroke-dasharray="3 5"/>
<text x="310" y="46" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">request</text>
<path d="M20 232 L620 232" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<path d="M40 232 L40 232" fill="none" stroke="var(--acc)" stroke-width="3"/>
<circle cx="40" cy="232" r="6" fill="var(--acc)"/>
<path d="M300 224 L300 240" fill="none" stroke="var(--warn)" stroke-width="2"/>
<text x="40" y="252" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">sent</text>
<text x="300" y="252" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="10.5" font-weight="400">hedge delay</text>
<text x="620" y="252" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">time</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 302" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Hedged request, step 1">
<defs><marker id="tl-h1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="111" y="8" width="150" height="56" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="186" y="32" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">Client</text>
<text x="186" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">sends once</text>
<rect x="8" y="146" width="160" height="56" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="88" y="170" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">Replica A</text>
<text x="88" y="189" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">queued request</text>
<rect x="204" y="146" width="160" height="56" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="284" y="170" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">Replica B</text>
<text x="284" y="189" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">idle</text>
<path d="M150 66 L88 143" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#tl-h1)" />
<path d="M222 66 L284 143" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tl-h1)" stroke-dasharray="3 5" />
<text x="114" y="104" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">request</text>
<path d="M16 265.5 L356 265.5" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<path d="M27.3 265.5 L27.3 265.5" fill="none" stroke="var(--acc)" stroke-width="3" />
<circle cx="27.3" cy="265.5" r="6" fill="var(--acc)" />
<path d="M174.7 256.7 L174.7 274.2" fill="none" stroke="var(--warn)" stroke-width="2" />
<text x="27.3" y="287.8" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">sent</text>
<text x="174.7" y="287.8" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13" font-weight="400">hedge delay</text>
<text x="356" y="287.8" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">time</text>
</svg>
:::
:::step "A is stuck behind a pause. Nothing comes back, and the client keeps waiting."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Hedged request, step 2">
<defs><marker id="tl-h2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="20" y="80" width="130" height="56" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="85" y="104" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Client</text><text x="85" y="121" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">waiting</text>
<rect x="470" y="16" width="150" height="56" rx="8" fill="none" stroke="var(--warn)" stroke-width="2.2"/><text x="545" y="40" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="600">Replica A</text><text x="545" y="57" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">stuck in a pause</text>
<rect x="470" y="144" width="150" height="56" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="545" y="168" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Replica B</text><text x="545" y="185" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">idle</text>
<path d="M150 92 L470 36" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tl-h2)"/>
<path d="M150 124 L470 180" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tl-h2)" stroke-dasharray="3 5"/>
<text x="310" y="46" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">no reply yet</text>
<path d="M20 232 L620 232" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<path d="M40 232 L140 232" fill="none" stroke="var(--acc)" stroke-width="3"/>
<circle cx="140" cy="232" r="6" fill="var(--acc)"/>
<path d="M300 224 L300 240" fill="none" stroke="var(--warn)" stroke-width="2"/>
<text x="40" y="252" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">sent</text>
<text x="300" y="252" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="10.5" font-weight="400">hedge delay</text>
<text x="620" y="252" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">time</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 302" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Hedged request, step 2">
<defs><marker id="tl-h2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="111" y="8" width="150" height="56" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="186" y="32" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">Client</text>
<text x="186" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">waiting</text>
<rect x="8" y="146" width="160" height="56" rx="8" fill="none" stroke="var(--warn)" stroke-width="2.2" />
<text x="88" y="170" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="600">Replica A</text>
<text x="88" y="189" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">stuck in a pause</text>
<rect x="204" y="146" width="160" height="56" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="284" y="170" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">Replica B</text>
<text x="284" y="189" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">idle</text>
<path d="M150 66 L88 143" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tl-h2)" />
<path d="M222 66 L284 143" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tl-h2)" stroke-dasharray="3 5" />
<text x="114" y="104" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">no reply yet</text>
<path d="M16 265.5 L356 265.5" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<path d="M27.3 265.5 L84 265.5" fill="none" stroke="var(--acc)" stroke-width="3" />
<circle cx="84" cy="265.5" r="6" fill="var(--acc)" />
<path d="M174.7 256.7 L174.7 274.2" fill="none" stroke="var(--warn)" stroke-width="2" />
<text x="27.3" y="287.8" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">sent</text>
<text x="174.7" y="287.8" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13" font-weight="400">hedge delay</text>
<text x="356" y="287.8" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">time</text>
</svg>
:::
:::step "The hedge delay passes. With the delay at the p95, only about 5% of requests ever get here."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Hedged request, step 3">
<defs><marker id="tl-h3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="20" y="80" width="130" height="56" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="85" y="104" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Client</text><text x="85" y="121" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">delay is up</text>
<rect x="470" y="16" width="150" height="56" rx="8" fill="none" stroke="var(--warn)" stroke-width="2.2"/><text x="545" y="40" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="600">Replica A</text><text x="545" y="57" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">still stuck</text>
<rect x="470" y="144" width="150" height="56" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="545" y="168" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Replica B</text><text x="545" y="185" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">idle</text>
<path d="M150 92 L470 36" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tl-h3)"/>
<path d="M150 124 L470 180" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tl-h3)" stroke-dasharray="3 5"/>
<text x="310" y="112" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="600">hedge after the p95</text>
<path d="M20 232 L620 232" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<path d="M40 232 L300 232" fill="none" stroke="var(--acc)" stroke-width="3"/>
<circle cx="300" cy="232" r="6" fill="var(--acc)"/>
<path d="M300 224 L300 240" fill="none" stroke="var(--warn)" stroke-width="2"/>
<text x="40" y="252" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">sent</text>
<text x="300" y="252" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="10.5" font-weight="400">hedge delay</text>
<text x="620" y="252" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">time</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 302" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Hedged request, step 3">
<defs><marker id="tl-h3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="111" y="8" width="150" height="56" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="186" y="32" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">Client</text>
<text x="186" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">delay is up</text>
<rect x="8" y="146" width="160" height="56" rx="8" fill="none" stroke="var(--warn)" stroke-width="2.2" />
<text x="88" y="170" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="600">Replica A</text>
<text x="88" y="189" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">still stuck</text>
<rect x="204" y="146" width="160" height="56" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="284" y="170" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">Replica B</text>
<text x="284" y="189" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">idle</text>
<path d="M150 66 L88 143" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tl-h3)" />
<path d="M222 66 L284 143" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tl-h3)" stroke-dasharray="3 5" />
<text x="186" y="228" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="600">hedge after the p95</text>
<path d="M16 265.5 L356 265.5" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<path d="M27.3 265.5 L174.7 265.5" fill="none" stroke="var(--acc)" stroke-width="3" />
<circle cx="174.7" cy="265.5" r="6" fill="var(--acc)" />
<path d="M174.7 256.7 L174.7 274.2" fill="none" stroke="var(--warn)" stroke-width="2" />
<text x="27.3" y="287.8" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">sent</text>
<text x="174.7" y="287.8" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13" font-weight="400">hedge delay</text>
<text x="356" y="287.8" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">time</text>
</svg>
:::
:::step "The client sends the same request to replica B without giving up on A."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Hedged request, step 4">
<defs><marker id="tl-h4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="20" y="80" width="130" height="56" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="85" y="104" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Client</text><text x="85" y="121" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">hedges</text>
<rect x="470" y="16" width="150" height="56" rx="8" fill="none" stroke="var(--warn)" stroke-width="2.2"/><text x="545" y="40" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="600">Replica A</text><text x="545" y="57" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">still stuck</text>
<rect x="470" y="144" width="150" height="56" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="545" y="168" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Replica B</text><text x="545" y="185" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">working</text>
<path d="M150 92 L470 36" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tl-h4)"/>
<path d="M150 124 L470 180" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#tl-h4)"/>
<text x="310" y="178" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">same request</text>
<path d="M20 232 L620 232" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<path d="M40 232 L340 232" fill="none" stroke="var(--acc)" stroke-width="3"/>
<circle cx="340" cy="232" r="6" fill="var(--acc)"/>
<path d="M300 224 L300 240" fill="none" stroke="var(--warn)" stroke-width="2"/>
<text x="40" y="252" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">sent</text>
<text x="300" y="252" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="10.5" font-weight="400">hedge delay</text>
<text x="620" y="252" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">time</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 302" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Hedged request, step 4">
<defs><marker id="tl-h4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="111" y="8" width="150" height="56" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="186" y="32" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">Client</text>
<text x="186" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">hedges</text>
<rect x="8" y="146" width="160" height="56" rx="8" fill="none" stroke="var(--warn)" stroke-width="2.2" />
<text x="88" y="170" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="600">Replica A</text>
<text x="88" y="189" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">still stuck</text>
<rect x="204" y="146" width="160" height="56" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="284" y="170" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">Replica B</text>
<text x="284" y="189" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">working</text>
<path d="M150 66 L88 143" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tl-h4)" />
<path d="M222 66 L284 143" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#tl-h4)" />
<text x="258" y="104" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">same request</text>
<path d="M16 265.5 L356 265.5" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<path d="M27.3 265.5 L197.3 265.5" fill="none" stroke="var(--acc)" stroke-width="3" />
<circle cx="197.3" cy="265.5" r="6" fill="var(--acc)" />
<path d="M174.7 256.7 L174.7 274.2" fill="none" stroke="var(--warn)" stroke-width="2" />
<text x="27.3" y="287.8" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">sent</text>
<text x="174.7" y="287.8" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13" font-weight="400">hedge delay</text>
<text x="356" y="287.8" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">time</text>
</svg>
:::
:::step "B was not paused, so it answers first. The first answer wins."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Hedged request, step 5">
<defs><marker id="tl-h5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="20" y="80" width="130" height="56" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="85" y="104" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Client</text><text x="85" y="121" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">has its answer</text>
<rect x="470" y="16" width="150" height="56" rx="8" fill="none" stroke="var(--warn)" stroke-width="2.2"/><text x="545" y="40" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="600">Replica A</text><text x="545" y="57" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">still stuck</text>
<rect x="470" y="144" width="150" height="56" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/><text x="545" y="168" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">Replica B</text><text x="545" y="185" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">done first</text>
<path d="M150 92 L470 36" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tl-h5)"/>
<path d="M470 180 L150 124" fill="none" stroke="var(--fnc)" stroke-width="2.2" marker-end="url(#tl-h5)"/>
<text x="310" y="178" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">response</text>
<path d="M20 232 L620 232" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<path d="M40 232 L440 232" fill="none" stroke="var(--acc)" stroke-width="3"/>
<circle cx="440" cy="232" r="6" fill="var(--acc)"/>
<path d="M300 224 L300 240" fill="none" stroke="var(--warn)" stroke-width="2"/>
<text x="40" y="252" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">sent</text>
<text x="300" y="252" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="10.5" font-weight="400">hedge delay</text>
<text x="620" y="252" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">time</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 302" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Hedged request, step 5">
<defs><marker id="tl-h5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="111" y="8" width="150" height="56" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="186" y="32" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">Client</text>
<text x="186" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">has its answer</text>
<rect x="8" y="146" width="160" height="56" rx="8" fill="none" stroke="var(--warn)" stroke-width="2.2" />
<text x="88" y="170" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="600">Replica A</text>
<text x="88" y="189" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">still stuck</text>
<rect x="204" y="146" width="160" height="56" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="284" y="170" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">Replica B</text>
<text x="284" y="189" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">done first</text>
<path d="M150 66 L88 143" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tl-h5)" />
<path d="M284 144 L222 67" fill="none" stroke="var(--fnc)" stroke-width="2.2" marker-end="url(#tl-h5)" />
<text x="258" y="104" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">response</text>
<path d="M16 265.5 L356 265.5" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<path d="M27.3 265.5 L254 265.5" fill="none" stroke="var(--acc)" stroke-width="3" />
<circle cx="254" cy="265.5" r="6" fill="var(--acc)" />
<path d="M174.7 256.7 L174.7 274.2" fill="none" stroke="var(--warn)" stroke-width="2" />
<text x="27.3" y="287.8" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">sent</text>
<text x="174.7" y="287.8" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13" font-weight="400">hedge delay</text>
<text x="356" y="287.8" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">time</text>
</svg>
:::
:::step "The client cancels the copy on A. Cancellation is best effort: a copy already running finishes."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Hedged request, step 6">
<defs><marker id="tl-h6" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="20" y="80" width="130" height="56" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="85" y="104" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Client</text><text x="85" y="121" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">cancels A</text>
<rect x="470" y="16" width="150" height="56" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="545" y="40" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Replica A</text><text x="545" y="57" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">copy cancelled</text>
<rect x="470" y="144" width="150" height="56" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/><text x="545" y="168" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">Replica B</text><text x="545" y="185" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">answer used</text>
<path d="M150 92 L470 36" fill="none" stroke="var(--warn)" stroke-width="2.2" marker-end="url(#tl-h6)" stroke-dasharray="6 5"/>
<path d="M150 124 L470 180" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tl-h6)" stroke-dasharray="3 5"/>
<text x="310" y="46" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="600">cancel</text>
<path d="M20 232 L620 232" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<path d="M40 232 L500 232" fill="none" stroke="var(--acc)" stroke-width="3"/>
<circle cx="500" cy="232" r="6" fill="var(--acc)"/>
<path d="M300 224 L300 240" fill="none" stroke="var(--warn)" stroke-width="2"/>
<text x="40" y="252" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">sent</text>
<text x="300" y="252" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="10.5" font-weight="400">hedge delay</text>
<text x="620" y="252" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">time</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 302" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Hedged request, step 6">
<defs><marker id="tl-h6" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="111" y="8" width="150" height="56" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="186" y="32" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">Client</text>
<text x="186" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">cancels A</text>
<rect x="8" y="146" width="160" height="56" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="88" y="170" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">Replica A</text>
<text x="88" y="189" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">copy cancelled</text>
<rect x="204" y="146" width="160" height="56" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="284" y="170" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">Replica B</text>
<text x="284" y="189" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">answer used</text>
<path d="M150 66 L88 143" fill="none" stroke="var(--warn)" stroke-width="2.2" marker-end="url(#tl-h6)" stroke-dasharray="6 5" />
<path d="M222 66 L284 143" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tl-h6)" stroke-dasharray="3 5" />
<text x="114" y="104" text-anchor="end" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="600">cancel</text>
<path d="M16 265.5 L356 265.5" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<path d="M27.3 265.5 L288 265.5" fill="none" stroke="var(--acc)" stroke-width="3" />
<circle cx="288" cy="265.5" r="6" fill="var(--acc)" />
<path d="M174.7 256.7 L174.7 274.2" fill="none" stroke="var(--warn)" stroke-width="2" />
<text x="27.3" y="287.8" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">sent</text>
<text x="174.7" y="287.8" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13" font-weight="400">hedge delay</text>
<text x="356" y="287.8" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">time</text>
</svg>
:::
:::

The whole exchange in one picture:

:::mermaid
sequenceDiagram
  participant C as Client
  participant A as Replica A
  participant B as Replica B
  C->>A: request
  Note over A: stuck behind a pause
  Note over C: hedge delay passes
  C->>B: same request
  B-->>C: response
  C->>A: cancel
:::

The delay is what keeps it cheap. Hedge after the p95 and only about 5% of requests send a second copy. Dean and Barroso report a BigTable benchmark reading 1,000 keys across 100 servers, where hedging after 10 ms cut the p99.9 from 1,800 ms to 74 ms while sending 2% more requests.

The next model has ten replicas with their own queues. Each attempt independently has a 1% chance of a 200 ms hiccup. Cancellation only removes a copy that is still queued; one already running finishes.

:::details "Full source of hedge.py"
```python filename="hedge.py"
import heapq
import math
import random
from collections import deque

REPLICAS, REQUESTS = 10, 200_000
MEAN_MS = 0.99 * 10 + 0.01 * 200


def run(load, hedge_after=None, budget=None, cancel=True, sticky=False, seed=3):
    """Ten FIFO replicas. With cancel, a queued copy is dropped once its twin has answered."""
    arrive_rng, work_rng, pick_rng = (random.Random(seed + i) for i in range(3))
    events, order = [], 0
    queues = [deque() for _ in range(REPLICAS)]
    busy = [False] * REPLICAS
    start_of, done, latencies = {}, set(), []
    slow = set()  # sticky: requests that are expensive wherever they run
    tokens, hedges, busy_ms, now = 0.0, 0, 0.0, 0.0

    def push(at, kind, data):
        nonlocal order
        order += 1
        heapq.heappush(events, (at, order, kind, data))

    def serve(r):
        nonlocal busy_ms
        while queues[r] and not busy[r]:
            request = queues[r].popleft()
            if cancel and request in done:
                continue
            # Normally the 1% hiccup belongs to the attempt, not to the request.
            hiccup = request in slow if sticky else work_rng.random() < 0.01
            work = 200.0 if hiccup else work_rng.expovariate(1 / 10)
            busy[r], busy_ms = True, busy_ms + work
            push(now + work, "finish", (r, request))

    push(0.0, "arrive", 0)
    while events:
        now, _, kind, data = heapq.heappop(events)
        if kind == "arrive":
            start_of[data] = now
            if sticky and work_rng.random() < 0.01:
                slow.add(data)
            first = pick_rng.randrange(REPLICAS)
            queues[first].append(data)
            serve(first)
            if budget is not None:
                tokens = min(10.0, tokens + budget)
            if hedge_after is not None:
                push(now + hedge_after, "hedge", (data, first))
            if data + 1 < REQUESTS:
                gap = arrive_rng.expovariate(load * REPLICAS / MEAN_MS)
                push(now + gap, "arrive", data + 1)
        elif kind == "hedge":
            request, first = data
            if request in done or (budget is not None and tokens < 1):
                continue
            tokens -= 1 if budget is not None else 0
            hedges += 1
            other = (first + 1 + pick_rng.randrange(REPLICAS - 1)) % REPLICAS
            queues[other].append(request)
            serve(other)
        else:
            r, request = data
            busy[r] = False
            if request not in done:
                done.add(request)
                latencies.append(now - start_of[request])
            serve(r)

    latencies.sort()
    at = lambda p: latencies[math.ceil(p * len(latencies) / 100) - 1]
    return at, hedges / REQUESTS, busy_ms / (now * REPLICAS)


def row(label, at, extra, used):
    print(f"  {label:28} {at(50):6.0f} {at(95):6.0f} {at(99):6.0f} {at(99.9):6.0f}"
          f" {extra:7.1%} {used:5.0%}")


for load in (0.3, 0.7):
    base = run(load)
    p50, p95 = base[0](50), base[0](95)
    print(f"\nload {load}: baseline p50 {p50:.0f} ms, p95 {p95:.0f} ms (used as hedge delays)")
    print(f"  {'policy':28} {'p50':>6} {'p95':>6} {'p99':>6} {'p99.9':>6} {'hedges':>7} {'busy':>5}")
    row("no hedging", *base)
    row("hedge at p95", *run(load, p95))
    row("hedge at p50", *run(load, p50))
    row("hedge at p50, 5% budget", *run(load, p50, budget=0.05))
    row("hedge at p50, never cancel", *run(load, p50, cancel=False))
    print("  the 1% belongs to the request instead:")
    sticky = run(load, sticky=True)
    row("no hedging", *sticky)
    row("hedge at p95", *run(load, sticky[0](95), sticky=True))
```
:::

```text
load 0.3: baseline p50 10 ms, p95 99 ms (used as hedge delays)
  policy                          p50    p95    p99  p99.9  hedges  busy
  no hedging                       10     99    200    309    0.0%   30%
  hedge at p95                     10     82    119    178    4.2%   30%
  hedge at p50                     11     32     53    156   54.1%   40%
  hedge at p50, 5% budget          10     89    200    304    5.0%   31%
  hedge at p50, never cancel       12     44    116    210   60.4%   48%
  the 1% belongs to the request instead:
  no hedging                       10    103    204    319    0.0%   30%
  hedge at p95                     11    111    200    265    7.5%   35%

load 0.7: baseline p50 28 ms, p95 260 ms (used as hedge delays)
  policy                          p50    p95    p99  p99.9  hedges  busy
  no hedging                       28    260    435    721    0.0%   70%
  hedge at p95                     28    231    288    367    3.0%   70%
  hedge at p50                     30     85    142    215   53.6%   80%
  hedge at p50, 5% budget          28    226    370    553    5.0%   71%
  hedge at p50, never cancel    67338 127988 134533 138328   99.9%   99%
  the 1% belongs to the request instead:
  no hedging                       28    265    440    783    0.0%   70%
  hedge at p95                     32    245    309    437    3.6%   72%
```

Four things to take from this table.

:::signals

:::signal A p95 hedge is a good trade
About 4% extra requests, no visible extra load, and the p99.9 falls by 40 to 50%.
:::
:::signal Aggressive hedging looks wonderful until it does not
Hedging at the median gives the best numbers here, but only because queued losers are removed. Take cancellation away at 70% load and the extra copies push demand past capacity. The queues grow for the whole run and latency is measured in minutes.
:::
:::signal A budget caps cost, but the delay decides who benefits
With a 5% budget and a median delay at low load, the tokens are spent on requests that are only slightly slow, and the p99 does not move. Choose a late delay first, then add a budget as the guard for the day the latency distribution shifts and everything crosses the delay at once.
:::
:::signal Hedging cannot fix an expensive request
When the 1% is a property of the request (a huge result set, a hot lock), the copy is just as slow. At low load the p99 stays at 200 ms and you have paid for extra work. It still helps at high load, by rescuing the innocent requests stuck behind the expensive ones.
:::
:::

A **tied request** removes the waiting. Send to two replicas at once, or nearly so, each copy naming the other. Whichever starts executing first tells the other to drop its copy. This targets queueing delay directly. The paper's BigTable measurements with a 1 ms tie delay on a mostly idle cluster show the p99 of reads falling from 67 ms to 42 ms. It needs server support, where hedging needs only the client.

:::cards
:::card teal "Hedged request" "owns: bad luck on one replica"
- client only
- extra load
Send a second copy after a delay, take the first answer, cancel the other.
:::
:::card purple "Tied request" "owns: queueing delay"
- server support
- cross-cancel
Send two copies at once or nearly so. The first to start tells the other to drop.
:::
:::card amber "Retry" "owns: outright failure"
- budget
- backoff and jitter
A hedge that waited for failure, sent when the system is most likely to be struggling.
:::
:::

:::callout danger "Only hedge what is safe to run twice"
A hedge is a duplicate by design, and cancellation is best effort. Reads are usually fine. A payment or an email needs an idempotency key that the server checks, or no hedging at all.
:::

:::section hedging in an rpc library
:::

Some RPC libraries have this built in. In gRPC it is part of the service config:

```json filename="service-config.json"
{
  "methodConfig": [{
    "name": [{ "service": "catalog.Catalog" }],
    "hedgingPolicy": {
      "maxAttempts": 3,
      "hedgingDelay": "0.050s",
      "nonFatalStatusCodes": ["UNAVAILABLE"]
    }
  }],
  "retryThrottling": { "maxTokens": 10, "tokenRatio": 0.1 }
}
```

Values of `maxAttempts` above 5 are capped at 5. With throttling on, each failed RPC costs a token, each success returns `tokenRatio` of one, and hedges stop while the count is at or below half of `maxTokens`. Check your language before relying on it: as of December 2026 the gRPC hedging guide has a Java example and marks C++ and Go as not yet available.

## Timeouts

A timeout makes nothing faster. It decides how long you hold resources for an answer that may never come.

:::mermaid
sequenceDiagram
  participant U as Caller
  participant S as Service
  participant D as Next hop
  U->>S: request, 300 ms left
  Note over S: spends 250 ms
  S->>D: request, at most 50 ms left
  D-->>S: answer, or give up in time
  S-->>U: response
:::

Pick it from the dependency's latency distribution. Amazon's Builders' Library describes choosing an acceptable rate of false timeouts, say 0.1%, and using the matching percentile, here p99.9. It also notes where this fails: when network latency to the client is large, or when p99.9 is so close to p50 that a small slowdown times out everything.

:::callout warn "Two rules follow"
Record a timed-out call in your histogram at the timeout value or in the overflow bucket; dropping it is coordinated omission by another route. And propagate deadlines. If the caller gave you 300 ms and you have spent 250, the next hop should get at most 50. Pass the remaining duration rather than a wall clock time, so that clock skew between machines does not matter.

:::

## Retries and retry budgets

A retry is a hedge that waited for failure. It is sent when the system is most likely to be struggling.

Retries multiply across layers. With three attempts at each of five layers, one user action can become `3^5 = 243` attempts on the database at the bottom. Retry at one layer, and give that layer a budget: a cap on retries as a share of normal traffic.

:::math
\text{attempts at the bottom} = 3^5 = 243
:::

Google's SRE book describes two caps used together: at most three attempts per request, and a per-client rule that retries only while retries are below 10% of requests. It puts worst case load growth at just under 3x with the first alone and about 1.1x with both. Finagle's default budget allows about 20% retries on top of a small fixed minimum. Envoy's `retry_budget` limits concurrent retries to 20% of active requests by default once you configure it, with a floor of 3, and it then replaces the fixed `max_retries` limit.

:::matrix
| Where | Budget |
|---|---|
| Google SRE book | at most 3 attempts per request; retry only while retries are below 10% of requests |
| Finagle default | about 20% retries on top of a small fixed minimum |
| Envoy `retry_budget` | concurrent retries up to 20% of active requests, floor of 3 |
:::

The last simulation offers 80 requests a second to a server that can do 100. Between seconds 10 and 20 it can do only 40. Callers give up after one second. A response that arrives later than that is wasted work, which the server does anyway unless told to drop expired requests.

:::diagram-sequence
:::step "Healthy: 80 requests a second arrive at a server that can do 100. Every one is answered in time."
<svg viewBox="0 0 640 258" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Retry storm, step 1">
<defs><marker id="tl-r1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="12" y="44" width="150" height="58" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="87" y="69" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Callers</text><text x="87" y="86" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">80 first tries/s</text>
<rect x="478" y="44" width="150" height="58" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/><text x="553" y="69" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">Server</text><text x="553" y="86" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">capacity 100/s</text>
<rect x="200" y="52" width="240" height="42" rx="6" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<rect x="420" y="59" width="17" height="28" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/>
<text x="320" y="116" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">queue: empty</text>
<path d="M162 73 L200 73" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#tl-r1)"/>
<path d="M440 73 L478 73" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#tl-r1)"/>
<text x="320" y="142" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12.5" font-weight="600">t = 0 to 10 s: healthy</text>
<text x="12" y="162" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">share of offered requests answered in time</text>
<rect x="16" y="190" width="88" height="42" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="60" y="185" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="600">100%</text>
<text x="60" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">0s</text>
<rect x="120" y="200" width="88" height="32" rx="3" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<text x="164" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">10s</text>
<rect x="224" y="200" width="88" height="32" rx="3" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<text x="268" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">20s</text>
<rect x="328" y="200" width="88" height="32" rx="3" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<text x="372" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">30s</text>
<rect x="432" y="200" width="88" height="32" rx="3" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<text x="476" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">40s</text>
<rect x="536" y="200" width="88" height="32" rx="3" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<text x="580" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">50s</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 379" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Retry storm, step 1">
<defs><marker id="tl-r1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="8" y="44" width="164" height="58" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="90" y="68" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">Callers</text>
<text x="90" y="87" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">80 first tries/s</text>
<rect x="200" y="44" width="164" height="58" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="282" y="68" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">Server</text>
<text x="282" y="87" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">capacity 100/s</text>
<rect x="66" y="148" width="240" height="42" rx="6" fill="none" stroke="var(--line)" stroke-width="1.2" />
<rect x="286" y="155" width="17" height="28" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4" />
<text x="186" y="212" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">queue: empty</text>
<path d="M90 104 L90 145" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#tl-r1)" />
<path d="M282 146 L282 105" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#tl-r1)" />
<text x="186" y="242" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">t = 0 to 10 s: healthy</text>
<text x="8" y="268" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">share of offered requests answered in time</text>
<rect x="8" y="301" width="51.5" height="44.1" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="33.8" y="296.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">100%</text>
<text x="33.8" y="364.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">0s</text>
<rect x="68.9" y="311.5" width="51.5" height="33.6" rx="3" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<text x="94.7" y="364.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">10s</text>
<rect x="129.8" y="311.5" width="51.5" height="33.6" rx="3" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<text x="155.6" y="364.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">20s</text>
<rect x="190.7" y="311.5" width="51.5" height="33.6" rx="3" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<text x="216.4" y="364.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">30s</text>
<rect x="251.6" y="311.5" width="51.5" height="33.6" rx="3" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<text x="277.3" y="364.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">40s</text>
<rect x="312.5" y="311.5" width="51.5" height="33.6" rx="3" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<text x="338.2" y="364.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">50s</text>
</svg>
:::
:::step "At second 10 capacity falls to 40 a second. A queue starts to build."
<svg viewBox="0 0 640 258" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Retry storm, step 2">
<defs><marker id="tl-r2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="12" y="44" width="150" height="58" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="87" y="69" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Callers</text><text x="87" y="86" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">80 first tries/s</text>
<rect x="478" y="44" width="150" height="58" rx="8" fill="none" stroke="var(--warn)" stroke-width="2.2"/><text x="553" y="69" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="600">Server</text><text x="553" y="86" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">capacity 40/s</text>
<rect x="200" y="52" width="240" height="42" rx="6" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<rect x="420" y="59" width="17" height="28" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/>
<rect x="397" y="59" width="17" height="28" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/>
<rect x="374" y="59" width="17" height="28" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/>
<rect x="351" y="59" width="17" height="28" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/>
<rect x="328" y="59" width="17" height="28" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/>
<text x="320" y="116" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">queue: growing</text>
<path d="M162 73 L200 73" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#tl-r2)"/>
<path d="M440 73 L478 73" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#tl-r2)"/>
<text x="320" y="142" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12.5" font-weight="600">t = 10 s: the slowdown begins</text>
<text x="12" y="162" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">share of offered requests answered in time</text>
<rect x="16" y="190" width="88" height="42" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="60" y="185" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="600">100%</text>
<text x="60" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">0s</text>
<rect x="120" y="227.8" width="88" height="4.2" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.3"/>
<text x="164" y="222.8" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="11" font-weight="600">10%</text>
<text x="164" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">10s</text>
<rect x="224" y="200" width="88" height="32" rx="3" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<text x="268" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">20s</text>
<rect x="328" y="200" width="88" height="32" rx="3" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<text x="372" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">30s</text>
<rect x="432" y="200" width="88" height="32" rx="3" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<text x="476" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">40s</text>
<rect x="536" y="200" width="88" height="32" rx="3" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<text x="580" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">50s</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 379" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Retry storm, step 2">
<defs><marker id="tl-r2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="8" y="44" width="164" height="58" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="90" y="68" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">Callers</text>
<text x="90" y="87" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">80 first tries/s</text>
<rect x="200" y="44" width="164" height="58" rx="8" fill="none" stroke="var(--warn)" stroke-width="2.2" />
<text x="282" y="68" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="600">Server</text>
<text x="282" y="87" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">capacity 40/s</text>
<rect x="66" y="148" width="240" height="42" rx="6" fill="none" stroke="var(--line)" stroke-width="1.2" />
<rect x="286" y="155" width="17" height="28" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4" />
<rect x="263" y="155" width="17" height="28" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4" />
<rect x="240" y="155" width="17" height="28" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4" />
<rect x="217" y="155" width="17" height="28" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4" />
<rect x="194" y="155" width="17" height="28" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4" />
<text x="186" y="212" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">queue: growing</text>
<path d="M90 104 L90 145" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#tl-r2)" />
<path d="M282 146 L282 105" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#tl-r2)" />
<text x="186" y="242" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">t = 10 s: the slowdown begins</text>
<text x="8" y="268" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">share of offered requests answered in time</text>
<rect x="8" y="301" width="51.5" height="44.1" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="33.8" y="296.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">100%</text>
<text x="33.8" y="364.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">0s</text>
<rect x="68.9" y="340.7" width="51.5" height="4.4" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.3" />
<text x="94.7" y="335.9" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13" font-weight="600">10%</text>
<text x="94.7" y="364.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">10s</text>
<rect x="129.8" y="311.5" width="51.5" height="33.6" rx="3" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<text x="155.6" y="364.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">20s</text>
<rect x="190.7" y="311.5" width="51.5" height="33.6" rx="3" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<text x="216.4" y="364.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">30s</text>
<rect x="251.6" y="311.5" width="51.5" height="33.6" rx="3" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<text x="277.3" y="364.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">40s</text>
<rect x="312.5" y="311.5" width="51.5" height="33.6" rx="3" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<text x="338.2" y="364.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">50s</text>
</svg>
:::
:::step "Callers give up after one second and send again. The server still works through the abandoned copies."
<svg viewBox="0 0 640 258" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Retry storm, step 3">
<defs><marker id="tl-r3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="12" y="44" width="150" height="58" rx="8" fill="none" stroke="var(--warn)" stroke-width="2.2"/><text x="87" y="69" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="600">Callers</text><text x="87" y="86" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">giving up, retrying</text>
<rect x="478" y="44" width="150" height="58" rx="8" fill="none" stroke="var(--warn)" stroke-width="2.2"/><text x="553" y="69" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="600">Server</text><text x="553" y="86" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">capacity 40/s</text>
<rect x="200" y="52" width="240" height="42" rx="6" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<rect x="420" y="59" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4"/>
<text x="428.5" y="77" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="400">×</text>
<rect x="397" y="59" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4"/>
<text x="405.5" y="77" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="400">×</text>
<rect x="374" y="59" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4"/>
<text x="382.5" y="77" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="400">×</text>
<rect x="351" y="59" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4"/>
<text x="359.5" y="77" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="400">×</text>
<rect x="328" y="59" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4"/>
<text x="336.5" y="77" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="400">×</text>
<rect x="305" y="59" width="17" height="28" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/>
<rect x="282" y="59" width="17" height="28" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/>
<rect x="259" y="59" width="17" height="28" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/>
<rect x="236" y="59" width="17" height="28" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/>
<text x="320" y="116" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">queue: retries pile in</text>
<path d="M162 73 L200 73" fill="none" stroke="var(--warn)" stroke-width="3.2" marker-end="url(#tl-r3)"/>
<path d="M440 73 L478 73" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#tl-r3)"/>
<path d="M553 44 C553 -2, 87 -2, 87 44" fill="none" stroke="var(--warn)" stroke-width="2" stroke-dasharray="6 5" marker-end="url(#tl-r3)"/>
<text x="320" y="26" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="11" font-weight="600">no answer in 1 s, so send again</text>
<text x="320" y="142" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12.5" font-weight="600">waits pass 1 s: timeouts fire</text>
<text x="12" y="162" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">share of offered requests answered in time</text>
<rect x="16" y="190" width="88" height="42" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="60" y="185" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="600">100%</text>
<text x="60" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">0s</text>
<rect x="120" y="227.8" width="88" height="4.2" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.3"/>
<text x="164" y="222.8" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="11" font-weight="600">10%</text>
<text x="164" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">10s</text>
<rect x="224" y="200" width="88" height="32" rx="3" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<text x="268" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">20s</text>
<rect x="328" y="200" width="88" height="32" rx="3" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<text x="372" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">30s</text>
<rect x="432" y="200" width="88" height="32" rx="3" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<text x="476" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">40s</text>
<rect x="536" y="200" width="88" height="32" rx="3" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<text x="580" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">50s</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 379" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Retry storm, step 3">
<defs><marker id="tl-r3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="8" y="44" width="164" height="58" rx="8" fill="none" stroke="var(--warn)" stroke-width="2.2" />
<text x="90" y="68" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="600">Callers</text>
<text x="90" y="87" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">giving up, retrying</text>
<rect x="200" y="44" width="164" height="58" rx="8" fill="none" stroke="var(--warn)" stroke-width="2.2" />
<text x="282" y="68" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="600">Server</text>
<text x="282" y="87" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">capacity 40/s</text>
<rect x="66" y="148" width="240" height="42" rx="6" fill="none" stroke="var(--line)" stroke-width="1.2" />
<rect x="286" y="155" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4" />
<text x="294.5" y="173.7" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="400">×</text>
<rect x="263" y="155" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4" />
<text x="271.5" y="173.7" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="400">×</text>
<rect x="240" y="155" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4" />
<text x="248.5" y="173.7" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="400">×</text>
<rect x="217" y="155" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4" />
<text x="225.5" y="173.7" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="400">×</text>
<rect x="194" y="155" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4" />
<text x="202.5" y="173.7" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="400">×</text>
<rect x="171" y="155" width="17" height="28" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4" />
<rect x="148" y="155" width="17" height="28" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4" />
<rect x="125" y="155" width="17" height="28" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4" />
<rect x="102" y="155" width="17" height="28" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4" />
<text x="186" y="212" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">queue: retries pile in</text>
<path d="M90 104 L90 145" fill="none" stroke="var(--warn)" stroke-width="3.2" marker-end="url(#tl-r3)" />
<path d="M282 146 L282 105" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#tl-r3)" />
<path d="M282 41 C282 14 90 14 90 41" fill="none" stroke="var(--warn)" stroke-width="2" stroke-dasharray="6 5" marker-end="url(#tl-r3)" />
<text x="186" y="14" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13" font-weight="600">no answer in 1 s, so send again</text>
<text x="186" y="242" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">waits pass 1 s: timeouts fire</text>
<text x="8" y="268" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">share of offered requests answered in time</text>
<rect x="8" y="301" width="51.5" height="44.1" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="33.8" y="296.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">100%</text>
<text x="33.8" y="364.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">0s</text>
<rect x="68.9" y="340.7" width="51.5" height="4.4" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.3" />
<text x="94.7" y="335.9" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13" font-weight="600">10%</text>
<text x="94.7" y="364.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">10s</text>
<rect x="129.8" y="311.5" width="51.5" height="33.6" rx="3" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<text x="155.6" y="364.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">20s</text>
<rect x="190.7" y="311.5" width="51.5" height="33.6" rx="3" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<text x="216.4" y="364.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">30s</text>
<rect x="251.6" y="311.5" width="51.5" height="33.6" rx="3" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<text x="277.3" y="364.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">40s</text>
<rect x="312.5" y="311.5" width="51.5" height="33.6" rx="3" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<text x="338.2" y="364.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">50s</text>
</svg>
:::
:::step "At second 20 the slowdown ends, but the queue is full of requests whose callers have left."
<svg viewBox="0 0 640 258" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Retry storm, step 4">
<defs><marker id="tl-r4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="12" y="44" width="150" height="58" rx="8" fill="none" stroke="var(--warn)" stroke-width="2.2"/><text x="87" y="69" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="600">Callers</text><text x="87" y="86" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">retrying</text>
<rect x="478" y="44" width="150" height="58" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/><text x="553" y="69" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">Server</text><text x="553" y="86" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">capacity 100/s</text>
<rect x="200" y="52" width="240" height="42" rx="6" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<rect x="420" y="59" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4"/>
<text x="428.5" y="77" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="400">×</text>
<rect x="397" y="59" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4"/>
<text x="405.5" y="77" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="400">×</text>
<rect x="374" y="59" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4"/>
<text x="382.5" y="77" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="400">×</text>
<rect x="351" y="59" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4"/>
<text x="359.5" y="77" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="400">×</text>
<rect x="328" y="59" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4"/>
<text x="336.5" y="77" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="400">×</text>
<rect x="305" y="59" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4"/>
<text x="313.5" y="77" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="400">×</text>
<rect x="282" y="59" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4"/>
<text x="290.5" y="77" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="400">×</text>
<rect x="259" y="59" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4"/>
<text x="267.5" y="77" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="400">×</text>
<rect x="236" y="59" width="17" height="28" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/>
<rect x="213" y="59" width="17" height="28" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/>
<text x="320" y="116" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">queue: full of stale work</text>
<path d="M162 73 L200 73" fill="none" stroke="var(--warn)" stroke-width="3.2" marker-end="url(#tl-r4)"/>
<path d="M440 73 L478 73" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#tl-r4)"/>
<path d="M553 44 C553 -2, 87 -2, 87 44" fill="none" stroke="var(--warn)" stroke-width="2" stroke-dasharray="6 5" marker-end="url(#tl-r4)"/>
<text x="320" y="26" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="11" font-weight="600">late answers cause more retries</text>
<text x="320" y="142" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12.5" font-weight="600">t = 20 s: capacity is back</text>
<text x="12" y="162" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">share of offered requests answered in time</text>
<rect x="16" y="190" width="88" height="42" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="60" y="185" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="600">100%</text>
<text x="60" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">0s</text>
<rect x="120" y="227.8" width="88" height="4.2" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.3"/>
<text x="164" y="222.8" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="11" font-weight="600">10%</text>
<text x="164" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">10s</text>
<path d="M224 231 L312 231" fill="none" stroke="var(--warn)" stroke-width="3"/>
<text x="268" y="224" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="11" font-weight="600">0%</text>
<text x="268" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">20s</text>
<rect x="328" y="200" width="88" height="32" rx="3" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<text x="372" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">30s</text>
<rect x="432" y="200" width="88" height="32" rx="3" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<text x="476" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">40s</text>
<rect x="536" y="200" width="88" height="32" rx="3" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>
<text x="580" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">50s</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 379" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Retry storm, step 4">
<defs><marker id="tl-r4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="8" y="44" width="164" height="58" rx="8" fill="none" stroke="var(--warn)" stroke-width="2.2" />
<text x="90" y="68" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="600">Callers</text>
<text x="90" y="87" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">retrying</text>
<rect x="200" y="44" width="164" height="58" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="282" y="68" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">Server</text>
<text x="282" y="87" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">capacity 100/s</text>
<rect x="66" y="148" width="240" height="42" rx="6" fill="none" stroke="var(--line)" stroke-width="1.2" />
<rect x="286" y="155" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4" />
<text x="294.5" y="173.7" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="400">×</text>
<rect x="263" y="155" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4" />
<text x="271.5" y="173.7" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="400">×</text>
<rect x="240" y="155" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4" />
<text x="248.5" y="173.7" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="400">×</text>
<rect x="217" y="155" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4" />
<text x="225.5" y="173.7" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="400">×</text>
<rect x="194" y="155" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4" />
<text x="202.5" y="173.7" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="400">×</text>
<rect x="171" y="155" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4" />
<text x="179.5" y="173.7" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="400">×</text>
<rect x="148" y="155" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4" />
<text x="156.5" y="173.7" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="400">×</text>
<rect x="125" y="155" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4" />
<text x="133.5" y="173.7" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="400">×</text>
<rect x="102" y="155" width="17" height="28" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4" />
<rect x="79" y="155" width="17" height="28" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4" />
<text x="186" y="212" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">queue: full of stale work</text>
<path d="M90 104 L90 145" fill="none" stroke="var(--warn)" stroke-width="3.2" marker-end="url(#tl-r4)" />
<path d="M282 146 L282 105" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#tl-r4)" />
<path d="M282 41 C282 14 90 14 90 41" fill="none" stroke="var(--warn)" stroke-width="2" stroke-dasharray="6 5" marker-end="url(#tl-r4)" />
<text x="186" y="14" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13" font-weight="600">late answers cause more retries</text>
<text x="186" y="242" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">t = 20 s: capacity is back</text>
<text x="8" y="268" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">share of offered requests answered in time</text>
<rect x="8" y="301" width="51.5" height="44.1" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="33.8" y="296.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">100%</text>
<text x="33.8" y="364.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">0s</text>
<rect x="68.9" y="340.7" width="51.5" height="4.4" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.3" />
<text x="94.7" y="335.9" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13" font-weight="600">10%</text>
<text x="94.7" y="364.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">10s</text>
<path d="M129.8 344.1 L181.3 344.1" fill="none" stroke="var(--warn)" stroke-width="3" />
<text x="155.6" y="337.2" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13" font-weight="600">0%</text>
<text x="155.6" y="364.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">20s</text>
<rect x="190.7" y="311.5" width="51.5" height="33.6" rx="3" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<text x="216.4" y="364.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">30s</text>
<rect x="251.6" y="311.5" width="51.5" height="33.6" rx="3" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<text x="277.3" y="364.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">40s</text>
<rect x="312.5" y="311.5" width="51.5" height="33.6" rx="3" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" />
<text x="338.2" y="364.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">50s</text>
</svg>
:::
:::step "With 3 attempts the system never recovers: demand reaches as much as 240 attempts a second against 100."
<svg viewBox="0 0 640 258" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Retry storm, step 5">
<defs><marker id="tl-r5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="12" y="44" width="150" height="58" rx="8" fill="none" stroke="var(--warn)" stroke-width="2.2"/><text x="87" y="69" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="600">Callers</text><text x="87" y="86" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">still retrying</text>
<rect x="478" y="44" width="150" height="58" rx="8" fill="none" stroke="var(--warn)" stroke-width="2.2"/><text x="553" y="69" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="600">Server</text><text x="553" y="86" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">all work is late</text>
<rect x="200" y="52" width="240" height="42" rx="6" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<rect x="420" y="59" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4"/>
<text x="428.5" y="77" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="400">×</text>
<rect x="397" y="59" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4"/>
<text x="405.5" y="77" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="400">×</text>
<rect x="374" y="59" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4"/>
<text x="382.5" y="77" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="400">×</text>
<rect x="351" y="59" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4"/>
<text x="359.5" y="77" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="400">×</text>
<rect x="328" y="59" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4"/>
<text x="336.5" y="77" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="400">×</text>
<rect x="305" y="59" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4"/>
<text x="313.5" y="77" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="400">×</text>
<rect x="282" y="59" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4"/>
<text x="290.5" y="77" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="400">×</text>
<rect x="259" y="59" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4"/>
<text x="267.5" y="77" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="400">×</text>
<rect x="236" y="59" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4"/>
<text x="244.5" y="77" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="12" font-weight="400">×</text>
<rect x="213" y="59" width="17" height="28" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/>
<text x="320" y="116" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">queue: stale work</text>
<path d="M162 73 L200 73" fill="none" stroke="var(--warn)" stroke-width="3.2" marker-end="url(#tl-r5)"/>
<path d="M440 73 L478 73" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#tl-r5)"/>
<path d="M553 44 C553 -2, 87 -2, 87 44" fill="none" stroke="var(--warn)" stroke-width="2" stroke-dasharray="6 5" marker-end="url(#tl-r5)"/>
<text x="320" y="26" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="11" font-weight="600">the loop feeds itself</text>
<text x="320" y="142" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12.5" font-weight="600">t = 30 to 60 s: no recovery</text>
<text x="12" y="162" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">share of offered requests answered in time</text>
<rect x="16" y="190" width="88" height="42" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="60" y="185" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="600">100%</text>
<text x="60" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">0s</text>
<rect x="120" y="227.8" width="88" height="4.2" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.3"/>
<text x="164" y="222.8" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="11" font-weight="600">10%</text>
<text x="164" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">10s</text>
<path d="M224 231 L312 231" fill="none" stroke="var(--warn)" stroke-width="3"/>
<text x="268" y="224" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="11" font-weight="600">0%</text>
<text x="268" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">20s</text>
<path d="M328 231 L416 231" fill="none" stroke="var(--warn)" stroke-width="3"/>
<text x="372" y="224" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="11" font-weight="600">0%</text>
<text x="372" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">30s</text>
<path d="M432 231 L520 231" fill="none" stroke="var(--warn)" stroke-width="3"/>
<text x="476" y="224" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="11" font-weight="600">0%</text>
<text x="476" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">40s</text>
<path d="M536 231 L624 231" fill="none" stroke="var(--warn)" stroke-width="3"/>
<text x="580" y="224" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="11" font-weight="600">0%</text>
<text x="580" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">50s</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 379" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Retry storm, step 5">
<defs><marker id="tl-r5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="8" y="44" width="164" height="58" rx="8" fill="none" stroke="var(--warn)" stroke-width="2.2" />
<text x="90" y="68" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="600">Callers</text>
<text x="90" y="87" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">still retrying</text>
<rect x="200" y="44" width="164" height="58" rx="8" fill="none" stroke="var(--warn)" stroke-width="2.2" />
<text x="282" y="68" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="600">Server</text>
<text x="282" y="87" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">all work is late</text>
<rect x="66" y="148" width="240" height="42" rx="6" fill="none" stroke="var(--line)" stroke-width="1.2" />
<rect x="286" y="155" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4" />
<text x="294.5" y="173.7" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="400">×</text>
<rect x="263" y="155" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4" />
<text x="271.5" y="173.7" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="400">×</text>
<rect x="240" y="155" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4" />
<text x="248.5" y="173.7" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="400">×</text>
<rect x="217" y="155" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4" />
<text x="225.5" y="173.7" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="400">×</text>
<rect x="194" y="155" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4" />
<text x="202.5" y="173.7" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="400">×</text>
<rect x="171" y="155" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4" />
<text x="179.5" y="173.7" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="400">×</text>
<rect x="148" y="155" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4" />
<text x="156.5" y="173.7" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="400">×</text>
<rect x="125" y="155" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4" />
<text x="133.5" y="173.7" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="400">×</text>
<rect x="102" y="155" width="17" height="28" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.4" />
<text x="110.5" y="173.7" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="14" font-weight="400">×</text>
<rect x="79" y="155" width="17" height="28" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4" />
<text x="186" y="212" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">queue: stale work</text>
<path d="M90 104 L90 145" fill="none" stroke="var(--warn)" stroke-width="3.2" marker-end="url(#tl-r5)" />
<path d="M282 146 L282 105" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#tl-r5)" />
<path d="M282 41 C282 14 90 14 90 41" fill="none" stroke="var(--warn)" stroke-width="2" stroke-dasharray="6 5" marker-end="url(#tl-r5)" />
<text x="186" y="14" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13" font-weight="600">the loop feeds itself</text>
<text x="186" y="242" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">t = 30 to 60 s: no recovery</text>
<text x="8" y="268" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">share of offered requests answered in time</text>
<rect x="8" y="301" width="51.5" height="44.1" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="33.8" y="296.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">100%</text>
<text x="33.8" y="364.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">0s</text>
<rect x="68.9" y="340.7" width="51.5" height="4.4" rx="3" fill="none" stroke="var(--warn)" stroke-width="1.3" />
<text x="94.7" y="335.9" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13" font-weight="600">10%</text>
<text x="94.7" y="364.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">10s</text>
<path d="M129.8 344.1 L181.3 344.1" fill="none" stroke="var(--warn)" stroke-width="3" />
<text x="155.6" y="337.2" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13" font-weight="600">0%</text>
<text x="155.6" y="364.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">20s</text>
<path d="M190.7 344.1 L242.2 344.1" fill="none" stroke="var(--warn)" stroke-width="3" />
<text x="216.4" y="337.2" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13" font-weight="600">0%</text>
<text x="216.4" y="364.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">30s</text>
<path d="M251.6 344.1 L303.1 344.1" fill="none" stroke="var(--warn)" stroke-width="3" />
<text x="277.3" y="337.2" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13" font-weight="600">0%</text>
<text x="277.3" y="364.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">40s</text>
<path d="M312.5 344.1 L364 344.1" fill="none" stroke="var(--warn)" stroke-width="3" />
<text x="338.2" y="337.2" text-anchor="middle" fill="var(--warn)" font-family="var(--mono)" font-size="13" font-weight="600">0%</text>
<text x="338.2" y="364.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">50s</text>
</svg>
:::
:::step "Drop requests whose deadline cannot be met, and the same retries do no lasting harm."
<svg viewBox="0 0 640 258" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Retry storm, step 6">
<defs><marker id="tl-r6" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="12" y="44" width="150" height="58" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="87" y="69" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Callers</text><text x="87" y="86" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">80 first tries/s</text>
<rect x="478" y="44" width="150" height="58" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/><text x="553" y="69" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">Server</text><text x="553" y="86" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">skips expired</text>
<rect x="200" y="52" width="240" height="42" rx="6" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<rect x="420" y="59" width="17" height="28" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/>
<rect x="397" y="59" width="17" height="28" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/>
<text x="320" y="116" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">queue: only live work</text>
<path d="M162 73 L200 73" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#tl-r6)"/>
<path d="M440 73 L478 73" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#tl-r6)"/>
<text x="320" y="142" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12.5" font-weight="600">same storm, expired work dropped</text>
<text x="12" y="162" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">share of offered requests answered in time</text>
<rect x="16" y="190" width="88" height="42" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="60" y="185" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="600">100%</text>
<text x="60" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">0s</text>
<rect x="120" y="211" width="88" height="21" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="164" y="206" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="600">50%</text>
<text x="164" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">10s</text>
<rect x="224" y="183.7" width="88" height="48.3" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="268" y="178.7" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="600">115%</text>
<text x="268" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">20s</text>
<rect x="328" y="190" width="88" height="42" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="372" y="185" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="600">100%</text>
<text x="372" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">30s</text>
<rect x="432" y="190" width="88" height="42" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="476" y="185" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="600">100%</text>
<text x="476" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">40s</text>
<rect x="536" y="190" width="88" height="42" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="580" y="185" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="600">100%</text>
<text x="580" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">50s</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 379" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Retry storm, step 6">
<defs><marker id="tl-r6" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="8" y="44" width="164" height="58" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="90" y="68" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">Callers</text>
<text x="90" y="87" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">80 first tries/s</text>
<rect x="200" y="44" width="164" height="58" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="282" y="68" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">Server</text>
<text x="282" y="87" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">skips expired</text>
<rect x="66" y="148" width="240" height="42" rx="6" fill="none" stroke="var(--line)" stroke-width="1.2" />
<rect x="286" y="155" width="17" height="28" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4" />
<rect x="263" y="155" width="17" height="28" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4" />
<text x="186" y="212" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">queue: only live work</text>
<path d="M90 104 L90 145" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#tl-r6)" />
<path d="M282 146 L282 105" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#tl-r6)" />
<text x="186" y="242" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">same storm, expired work dropped</text>
<text x="8" y="268" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">share of offered requests answered in time</text>
<rect x="8" y="301" width="51.5" height="44.1" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="33.8" y="296.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">100%</text>
<text x="33.8" y="364.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">0s</text>
<rect x="68.9" y="323.1" width="51.5" height="22.1" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="94.7" y="318.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">50%</text>
<text x="94.7" y="364.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">10s</text>
<rect x="129.8" y="294.4" width="51.5" height="50.7" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="155.6" y="289.6" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">115%</text>
<text x="155.6" y="364.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">20s</text>
<rect x="190.7" y="301" width="51.5" height="44.1" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="216.4" y="296.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">100%</text>
<text x="216.4" y="364.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">30s</text>
<rect x="251.6" y="301" width="51.5" height="44.1" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="277.3" y="296.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">100%</text>
<text x="277.3" y="364.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">40s</text>
<rect x="312.5" y="301" width="51.5" height="44.1" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="338.2" y="296.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">100%</text>
<text x="338.2" y="364.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">50s</text>
</svg>
:::
:::

:::details "Full source of retry.py"
```python filename="retry.py"
import heapq
from collections import deque

RATE = 80                      # first attempts per second
TIMEOUT = 1.0
SLOW = (10.0, 20.0)            # capacity falls from 100/s to 40/s
END = 60.0


def run(attempts, budget=None, drop_expired=False):
    events = [(i / RATE, i, "new", None) for i in range(int(END * RATE))]
    order = len(events)
    queue, busy = deque(), False
    good = [0] * 6             # successes per 10 s window
    tokens, sent = 0.0, 0

    def push(at, kind, data):
        nonlocal order
        order += 1
        heapq.heappush(events, (at, order, kind, data))

    def serve(now):
        nonlocal busy
        while queue and not busy:
            call = queue.popleft()
            cost = 1 / 40 if SLOW[0] <= now < SLOW[1] else 1 / 100
            if drop_expired and now + cost > call["deadline"]:
                continue  # it cannot be answered in time, so do not start it
            busy = True
            push(now + cost, "done", call)

    def send(now, attempt):
        nonlocal sent
        sent += 1
        call = {"deadline": now + TIMEOUT, "attempt": attempt, "ok": False}
        queue.append(call)
        push(call["deadline"], "timeout", call)
        serve(now)

    heapq.heapify(events)
    while events:
        now, _, kind, call = heapq.heappop(events)
        if now >= END:
            break
        if kind == "new":
            if budget is not None:
                tokens = min(10.0, tokens + budget)
            send(now, 1)
        elif kind == "done":
            busy = False
            if now <= call["deadline"]:  # otherwise the caller has gone: wasted work
                call["ok"] = True
                good[int(now // 10)] += 1
            serve(now)
        elif not call["ok"] and call["attempt"] < attempts:
            if budget is None or tokens >= 1:
                tokens -= 1 if budget is not None else 0
                send(now, call["attempt"] + 1)

    cells = " ".join(f"{g / (RATE * 10):5.0%}" for g in good)
    return f"{cells}   {sent / (END * RATE):.2f}x"


print("share of offered requests answered in time, per 10 s window")
print(f"{'':28}" + " ".join(f"{f'{t}s':>5}" for t in range(0, 60, 10)) + "   attempts")
print(f"{'no retries':28}{run(1)}")
print(f"{'3 attempts':28}{run(3)}")
print(f"{'3 attempts, 10% budget':28}{run(3, budget=0.1)}")
print(f"{'no retries, drop expired':28}{run(1, drop_expired=True)}")
print(f"{'3 attempts, drop expired':28}{run(3, drop_expired=True)}")
print(f"{'10% budget, drop expired':28}{run(3, budget=0.1, drop_expired=True)}")
```
:::

```text
share of offered requests answered in time, per 10 s window
                               0s   10s   20s   30s   40s   50s   attempts
no retries                   100%   10%    0%   48%  100%  100%   1.00x
3 attempts                   100%   10%    0%    0%    0%    0%   2.58x
3 attempts, 10% budget       100%   10%    0%    0%    0%   88%   1.07x
no retries, drop expired     100%   50%  110%  100%  100%  100%   1.00x
3 attempts, drop expired     100%   50%  115%  100%  100%  100%   1.13x
10% budget, drop expired     100%   50%  111%  100%  100%  100%   1.02x
```

A value above 100% means the window also answered requests that first arrived in the previous one.

The second row is the one to remember. The slowdown ends at second 20 and the system never recovers. Retries have raised demand to as much as 240 attempts a second against a capacity of 100, so every response is late, so every request is retried. The trigger is gone and the overload sustains itself.

:::timeline
t = 0 s | Healthy | 80 requests a second against a capacity of 100. | star
t = 10 s | Slowdown begins | Capacity falls from 100 to 40 requests a second. | chip
t ≈ 12 s | Timeouts fire | Waits pass one second and retries join the queue. | network
t = 20 s | Capacity returns | The server can do 100 a second again, but every response is late. | clock
t = 60 s | Still down | With 3 attempts and no budget, 0% answered in time long after the cause is gone. | flag | current
:::

The budget prevents that, but look at the third row. It recovers later than not retrying at all. You can work it out: the ten slow seconds leave a backlog of `(88 - 40) × 10 = 480` requests, and it drains at only `100 - 88 = 12` a second. Without retries it is 400 requests draining at 20 a second. A budget limits the damage retries can do; it does not remove the stale backlog.

:::math
\text{drain time} = \frac{\text{backlog}}{\text{capacity} - \text{arrival rate}} \qquad \frac{480}{12} = 40\ \text{s} \qquad \frac{400}{20} = 20\ \text{s}
:::

Dropping requests whose deadline cannot be met does that. The server does useful work throughout the slowdown, 40 a second out of 80, and is healthy as soon as capacity returns. A FIFO queue under overload otherwise serves the oldest request first, which is the one whose caller is most likely to have left.

:::callout danger "Stale work is the fuel"
An overloaded server that finishes requests nobody is waiting for is busy and useless at the same time. Check the deadline before you start.
:::

:::callout tip "Back off with jitter, and still keep the budget"
Exponential backoff spaces retries out, and jitter stops clients that failed together from returning together. Neither limits how many retries a sustained failure produces. The budget does that job.
:::

:::section the plan
:::

## What I would do

In this order, because each step makes the next one trustworthy.

:::accordion 1 "See the tail" "measure before you fix" blue open
:::decision Record the right thing
Latency as a histogram with exponential buckets, at the caller, from the time the work was due. Count timeouts and errors, with their latency.
:::
:::decision Show the whole shape
p50, p99, p99.9 and max side by side, computed from merged counts, with a per-instance breakdown one click away.
:::
:::

:::accordion 2 "Find the limit" "load test, then remove variance" teal
:::decision Load test on a schedule
Use a fixed arrival rate, go past the point where it hurts, and note the utilisation where the p99 leaves your objective. That is your capacity, not 100% CPU.
:::
:::decision Remove variance before adding cleverness
Separate slow work from fast, bound every queue, balance on outstanding requests, and reduce fan-out where you can.
:::
:::

:::accordion 3 "Bound the waiting" "timeouts, deadlines and retries" purple
:::decision Time out from data
Set timeouts from measured percentiles, propagate deadlines, and drop work nobody is waiting for.
:::
:::decision Retry in one layer only
With backoff, jitter and a budget.
:::
:::

:::accordion 4 "Buy the last milliseconds" "only now, hedge" amber
:::decision Hedge idempotent reads
At around the p95, with cancellation and a budget. Graph the hedge rate and how often the second copy wins.
:::
:::

Hedging is last on purpose. It spends capacity to buy latency, and until you know your headroom you do not know whether you can afford it.

## Takeaways

:::icon-cards accent
star | Look at several numbers | The mean describes total cost. Percentiles describe experience. Look at several, plus the maximum.
layers | Merge counts, then compute | Percentiles cannot be averaged, weighted or otherwise combined.
clock | Time from the plan | A load generator that waits for responses hides stalls. Measure from the intended send time.
network | Fan-out moves the goalposts | The page's median can depend on a service's p99.3 and its p99 on the service's p99.99.
chip | Watch utilisation | Waiting grows with 1/(1 - ρ), and a few long jobs can ruin it even at half load.
terminal | Hedge with care | Hedge late, cancel the loser, cap the extra load, and only duplicate what is safe to repeat.
shield | Stop the storm | Retry budgets stop storms from feeding themselves. Deadlines stop servers from working for nobody.
:::

:::section tools named in this article
:::

:::stack
HdrHistogram | significant-digit histograms
DDSketch | mergeable quantile sketch
Prometheus | classic and native histograms
wrk2 | fixed-rate load generation
k6 | arrival-rate executors
gRPC | hedging policy in service config
Envoy | retry budgets
Finagle | default retry budget
:::

## Further reading

:::timeline
2019 | DDSketch | A quantile sketch with a relative error guarantee. | chip
2013 | The Tail at Scale | Hedged and tied requests, and what fan-out does to the tail. | book
2006 | Open Versus Closed | Why the way you generate load changes what you measure. | flag
:::

- Jeffrey Dean and Luiz André Barroso, [The Tail at Scale](https://pdos.csail.mit.edu/6.824/papers/tail-dean.pdf), Communications of the ACM, 2013.
- Bianca Schroeder, Adam Wierman and Mor Harchol-Balter, [Open Versus Closed: A Cautionary Tale](https://www.usenix.org/conference/nsdi-06/open-versus-closed-cautionary-tale), NSDI 2006.
- Gil Tene, [wrk2 README](https://raw.githubusercontent.com/giltene/wrk2/master/README.md), on coordinated omission.
- Charles Masson, Jee E. Rim and Homin K. Lee, [DDSketch](https://arxiv.org/abs/1908.10693).
- Prometheus, [native histograms specification](https://prometheus.io/docs/specs/native_histograms/) and [query functions](https://prometheus.io/docs/querying/functions/).
- Google, Site Reliability Engineering, [Handling Overload](https://sre.google/sre-book/handling-overload/).
- Amazon Builders' Library, [Timeouts, retries, and backoff with jitter](https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter).
- gRPC, [Request Hedging](https://grpc.io/docs/guides/request-hedging).
- Envoy, [circuit breaker reference](https://www.envoyproxy.io/docs/envoy/latest/api-v3/config/cluster/v3/circuit_breaker.proto).
- Grafana k6, [open and closed models](https://grafana.com/docs/k6/latest/using-k6/scenarios/concepts/open-vs-closed/).
