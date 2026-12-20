A rate limiter answers one question: may this caller do this now? The token bucket answers it with almost no state. A bucket holds up to `capacity` tokens, earns `refill_per_second` more as time passes, and every request spends one. A burst is fine until the bucket is empty; after that the caller is held to the refill rate.

This project is the bucket, a clock you can move by hand so tests never sleep, and a simulation. It is plain Python with the standard library, in a package with folders, so the file list has something to expand.

:::codebase "token-bucket"
```toml filename="pyproject.toml"
[project]
name = "limiter"
version = "0.1.0"
requires-python = ">=3.11"
```

```python filename="app.py" run="true"
import unittest

from limiter import FakeClock, TokenBucket


def simulate() -> None:
    clock = FakeClock()
    bucket = TokenBucket(capacity=3, refill_per_second=1, clock=clock)
    for second in range(8):
        allowed = [bucket.try_take() for _ in range(2)]
        print(f"t={second}s  allowed={allowed}  wait={bucket.seconds_until():.1f}s")
        clock.advance(1)


if __name__ == "__main__":
    simulate()
    suite = unittest.defaultTestLoader.discover("tests")
    unittest.TextTestRunner(verbosity=0).run(suite)
```

```python filename="limiter/__init__.py"
from .bucket import TokenBucket
from .clock import FakeClock, SystemClock

__all__ = ["TokenBucket", "FakeClock", "SystemClock"]
```

```python filename="limiter/bucket.py" highlight="19"
"""A token bucket: a burst up to `capacity`, then `refill_per_second` on average."""

from .clock import SystemClock


class TokenBucket:
    def __init__(self, capacity: int, refill_per_second: float, clock=None) -> None:
        if capacity < 1 or refill_per_second <= 0:
            raise ValueError("capacity must be at least 1 and the refill rate positive")
        self.capacity = capacity
        self.refill_per_second = refill_per_second
        self._clock = clock or SystemClock()
        self._tokens = float(capacity)
        self._last_refill = self._clock.now()

    def _refill(self) -> None:
        now = self._clock.now()
        earned = (now - self._last_refill) * self.refill_per_second
        self._tokens = min(self.capacity, self._tokens + earned)
        self._last_refill = now

    def try_take(self, cost: int = 1) -> bool:
        self._refill()
        if self._tokens < cost:
            return False
        self._tokens -= cost
        return True

    def seconds_until(self, cost: int = 1) -> float:
        self._refill()
        missing = max(0.0, cost - self._tokens)
        return missing / self.refill_per_second
```

```python filename="limiter/clock.py"
"""Time is passed in, so a test can move it without sleeping."""

import time


class SystemClock:
    def now(self) -> float:
        return time.monotonic()


class FakeClock:
    def __init__(self, start: float = 0.0) -> None:
        self._now = start

    def now(self) -> float:
        return self._now

    def advance(self, seconds: float) -> None:
        self._now += seconds
```

```python filename="tests/test_bucket.py"
import unittest

from limiter import FakeClock, TokenBucket


class TokenBucketTest(unittest.TestCase):
    def test_a_full_bucket_allows_a_burst_and_then_refuses(self):
        bucket = TokenBucket(capacity=3, refill_per_second=1, clock=FakeClock())
        self.assertEqual([bucket.try_take() for _ in range(4)], [True, True, True, False])

    def test_waiting_earns_tokens_back_but_never_past_capacity(self):
        clock = FakeClock()
        bucket = TokenBucket(capacity=2, refill_per_second=1, clock=clock)
        bucket.try_take(2)
        clock.advance(60)
        self.assertEqual([bucket.try_take() for _ in range(3)], [True, True, False])

    def test_seconds_until_says_how_long_to_wait(self):
        clock = FakeClock()
        bucket = TokenBucket(capacity=1, refill_per_second=2, clock=clock)
        bucket.try_take()
        self.assertAlmostEqual(bucket.seconds_until(), 0.5)


if __name__ == "__main__":
    unittest.main()
```

:::step limiter/clock.py 1-19
Everything in the bucket that depends on time goes through `clock.now()`. The real clock reads `time.monotonic`, which never goes backwards when the machine's wall clock is adjusted. The fake one only moves when a test says so.
:::
:::step limiter/bucket.py 7-14
The bucket starts full, so a first burst is allowed. It stores the tokens as a float, because half a second at two tokens a second has earned exactly one.
:::
:::step limiter/bucket.py 16-20
Refill is lazy: nothing runs on a timer. Each call works out how long it has been since the last one and adds what that time earned, capped at `capacity`. The cap is the line that stops an hour of silence from buying an hour of burst.
:::
:::step limiter/bucket.py 22-27
Taking tokens is all or nothing. A refused request spends nothing, so a caller that retries politely is never punished twice.
:::
:::step tests/test_bucket.py 11-16
The test that matters is the cap: sixty fake seconds pass and the bucket still lets exactly two requests through. No sleeping, so it runs in microseconds.
:::
:::

## Reading the output

Run it. Each line is one simulated second with two requests in it. Two requests a second against a refill of one a second is more than the bucket can sustain: the burst of three tokens lasts until `t=2s`, and from then on exactly one request a second is allowed, which is the refill rate.

## Where this goes next

A limiter per caller is a dictionary of buckets, and a limiter shared by several servers needs the bucket's two numbers (`tokens`, `last_refill`) in a store they all reach, updated atomically. The class here does not change; only where those two numbers live does.
