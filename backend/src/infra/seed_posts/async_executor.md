You write `let reply = fetch().await;`, and it works because someone put `#[tokio::main]` above your `main`. Take the attribute away and it stops compiling: `async fn main` is rejected, `.await` is only allowed inside async code, and the standard library ships the `Future` trait but no executor to run one. So what does a runtime do between "this future is not ready" and "here is your value", and how little code can do it?

This post answers that by building one with `std` only, one stage at a time. Every stage is a complete program. I compiled and ran each with `rustc --edition 2024` (version 1.100.1) on a 4 vCPU x86-64 cloud VM running Linux 6.18. Save one to a file and run `rustc --edition 2024 file.rs && ./file`. Only the last stage is tied to Linux.

:::meta-pills
Language | Rust, edition 2024
Dependencies | std only
Stages | seven, each a complete program
Platform | any, except the Linux-only reactor
Toolchain | rustc 1.100.1
:::

:::quote "The one line to keep"
A future does nothing until somebody asks. A runtime is the somebody, plus a polite way of saying: ask me again later.
:::

:::diagram "Everything in this post on one page: whoever holds a waker can refill the run queue"
<svg viewBox="0 0 640 312" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Executor, run queue, tasks and drivers">
<defs><marker id="asx-f2-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="18" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">THE RUNTIME YOU ARE ABOUT TO BUILD</text>
<rect x="20" y="32" width="170" height="58" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="105.0" y="51" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">spawn()</text><text x="105.0" y="68" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">boxes a future</text>
<rect x="235" y="32" width="170" height="58" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/><text x="320.0" y="51" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">Run queue</text><text x="320.0" y="68" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">ready tasks only</text>
<rect x="450" y="32" width="170" height="58" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="535.0" y="51" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Executor</text><text x="535.0" y="68" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">pops and polls</text>
<path d="M190 61 L235 61" fill="none" stroke="var(--dim)" stroke-width="2" marker-end="url(#asx-f2-e)"/>
<path d="M405 61 L450 61" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#asx-f2-e)"/>
<rect x="450" y="140" width="170" height="58" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="535.0" y="159" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Task futures</text><text x="535.0" y="176" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">state machines</text>
<path d="M535 90 L535 140" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#asx-f2-e)"/>
<text x="545" y="119" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">poll</text>
<rect x="20" y="240" width="170" height="58" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="105.0" y="259" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">Timer thread</text><text x="105.0" y="276" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">BTreeMap</text>
<rect x="235" y="240" width="170" height="58" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="320.0" y="259" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">Reactor thread</text><text x="320.0" y="276" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">epoll_wait</text>
<rect x="450" y="240" width="170" height="58" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="535.0" y="259" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">Any thread</text><text x="535.0" y="276" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">finishes work</text>
<path d="M535 198 L535 214 L120 214 L105 240" fill="none" stroke="var(--dim)" stroke-width="2" marker-end="url(#asx-f2-e)" stroke-dasharray="5 4"/>
<text x="200" y="208" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">leave a waker behind</text>
<path d="M50 240 L50 112 L270 112 L270 90" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#asx-f2-e)"/>
<path d="M320 240 L320 90" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#asx-f2-e)"/>
<path d="M480 240 L480 226 L430 226 L430 112 L370 112 L370 90" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#asx-f2-e)"/>
<text x="160" y="104" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">wake()</text>
</svg>
:::

:::cards
:::card blue "Future" "owns: the work and its progress"
- poll
- state machine
Advances only when polled, and answers Ready or Pending.
:::
:::card teal "Waker" "owns: the way back"
- Send + Sync
- clonable
A handle that says this task is worth polling again.
:::
:::card purple "Executor" "owns: who runs next"
- run queue
- tasks
Pops ready tasks and polls them. Sleeps when there are none.
:::
:::card amber "Reactor" "owns: the outside world"
- timers
- epoll
Turns things that happen elsewhere into wake calls.
:::
:::

:::accordion 0 "The route" "seven stages, what each one fixes" blue open
:::decision Stage 1, drive a future by hand
Poll a state machine with a waker that does nothing, and watch the body run only when asked.
:::
:::decision Stage 2, spin until ready
The smallest possible executor. Correct, and it burns a core.
:::
:::decision Stage 3, park and unpark
Sleep between polls, then discover that the park token is shared and fix it with a flag.
:::
:::decision Stage 4, the waker contract
A timer future, the check-and-store gap, and the stale waker.
:::
:::decision Stage 5, a task queue
Many futures on one thread, join handles and the queued flag.
:::
:::decision Stage 6, one timer thread
A sorted map of deadlines, cancellation by drop and a timeout.
:::
:::decision Stage 7, a reactor
Non-blocking sockets and three epoll calls declared by hand.
:::
:::

:::now-chips
*std::future
*std::task
std::pin
std::thread::park
Condvar
BTreeMap
epoll
:::

:::section part one, the contract
:::

## A future does nothing on its own

The whole interface is one method:

```rust
pub trait Future {
    type Output;
    fn poll(self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Self::Output>;
}
```

`poll` means "make as much progress as you can without blocking". It returns `Poll::Ready(value)` when finished, or `Poll::Pending` when it cannot continue yet. `Context` mostly carries one thing, a `Waker`, which is the future's way of saying later that it is worth polling again. `Pin` promises the future will not move in memory between polls; [the post on Pin](/writing/rust-pin-and-self-referential-structs) covers why that matters.

:::tabs
:::tab "Poll::Ready"
:::concept rust "Finished"
The value is handed over, once. The caller must not poll this future again.
:::
:::
:::tab "Poll::Pending"
:::concept dist "Not yet, and I will tell you"
The future cannot continue without blocking. Returning this carries a duty: arrange for the waker to be called when polling again could help.
:::
:::
:::tab "Context"
:::concept perf "The way back"
Mostly a wrapper around the waker of the task that is polling right now. It may differ from one poll to the next.
:::
:::
:::tab "Pin"
:::concept micro "Stay where you are"
A promise that the future will not move in memory between polls, so a state machine may safely point into itself.
:::
:::
:::

An `async fn` is a compiler-written implementation of this trait: a state machine whose states are the gaps between `.await` points. We can drive one by hand with `Waker::noop()`, a waker that does nothing (stable since Rust 1.85).

```rust filename="s1_hand.rs"
use std::future::Future;
use std::pin::Pin;
use std::task::{Context, Poll, Waker};

struct Countdown {
    remaining: u32,
}

impl Future for Countdown {
    type Output = &'static str;

    fn poll(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Self::Output> {
        if self.remaining == 0 {
            return Poll::Ready("liftoff");
        }
        self.remaining -= 1;
        cx.waker().wake_by_ref();
        Poll::Pending
    }
}

async fn launch() -> usize {
    println!("  body started");
    let word = Countdown { remaining: 2 }.await;
    word.len()
}

fn main() {
    let future = launch();
    println!("created, nothing has run yet");

    let mut future = Box::pin(future);
    let mut cx = Context::from_waker(Waker::noop());

    for attempt in 1.. {
        println!("poll #{attempt}");
        if let Poll::Ready(length) = future.as_mut().poll(&mut cx) {
            println!("ready: {length}");
            break;
        }
    }
}
```

The output:

```text
created, nothing has run yet
poll #1
  body started
poll #2
poll #3
ready: 7
```

:::diagram "The async fn as a state machine: three polls, three states"
<svg viewBox="0 0 640 164" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="State machine of the launch future">
<defs><marker id="asx-f1-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="20" y="60" width="150" height="62" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="95.0" y="79" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">Unstarted</text><text x="95.0" y="96" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">body not run</text>
<rect x="245" y="60" width="150" height="62" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="320.0" y="79" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">At the .await</text><text x="320.0" y="96" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">owns Countdown</text>
<rect x="470" y="60" width="150" height="62" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/><text x="545.0" y="79" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">Done</text><text x="545.0" y="96" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">never poll again</text>
<path d="M170 91 L245 91" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#asx-f1-e)"/>
<path d="M395 91 L470 91" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#asx-f1-e)"/>
<text x="207" y="83" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">poll 1</text>
<text x="432" y="83" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">poll 3</text>
<path d="M290 60 C 270 10, 370 10, 350 60" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#asx-f1-e)" stroke-dasharray="5 4"/>
<text x="320" y="16" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">poll 2: still Pending</text>
<text x="95" y="148" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">launch() only builds this</text>
<text x="320" y="148" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">remaining: 1, then 0</text>
<text x="545" y="148" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">Ready(7)</text>
</svg>
:::

Calling `launch()` ran none of its body. It only built the state machine. Here is what each poll did:

:::matrix
| Poll | What runs | `remaining` after | Result |
|---|---|---|---|
| 1 | body starts, reaches `.await`, polls `Countdown` | 1 | `Pending` |
| 2 | resumes at the `.await`, polls `Countdown` again | 0 | `Pending` |
| 3 | `Countdown` is ready, `launch` computes the length | 0 | `Ready(7)` |
:::

The second poll did not print "body started" again. The state machine remembers where it stopped. That is all `.await` is: poll the inner future, and if it says `Pending`, return `Pending` from the outer one and resume at the same spot next time.

:::callout danger "Ready means stop"
One rule to remember: after a future returns `Ready`, do not poll it again. The documentation allows it to panic, block forever or misbehave in other ways, short of undefined behaviour.
:::

:::details "Quick check: why does the body of launch() not run when you call it?"
Calling an `async fn` only constructs the state machine that holds its arguments and locals. No code in the body executes until something calls `poll`. Drop the value without polling it and the body never runs at all, which is why the compiler warns about unused futures.
:::

`Countdown` calls `wake_by_ref` before returning `Pending`, meaning "poll me again, I can already make progress". Our loop ignored that and polled anyway.

:::section part two, waiting well
:::

## Attempt one: poll in a loop

The simplest function that turns any future into its value polls until it is ready. To see the cost, give it a future that depends on another thread.

```rust filename="s2_spin.rs"
use std::future::Future;
use std::pin::{Pin, pin};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::task::{Context, Poll, Waker};
use std::thread;
use std::time::Duration;

/// Ready once another thread has set the flag.
struct FlagSet(Arc<AtomicBool>);

impl Future for FlagSet {
    type Output = ();

    fn poll(self: Pin<&mut Self>, _cx: &mut Context<'_>) -> Poll<()> {
        if self.0.load(Ordering::Acquire) {
            Poll::Ready(())
        } else {
            Poll::Pending
        }
    }
}

fn spin_on<F: Future>(future: F) -> (F::Output, u64) {
    let mut future = pin!(future);
    let mut cx = Context::from_waker(Waker::noop());
    let mut polls = 0;
    loop {
        polls += 1;
        if let Poll::Ready(output) = future.as_mut().poll(&mut cx) {
            return (output, polls);
        }
    }
}

fn main() {
    let flag = Arc::new(AtomicBool::new(false));
    let setter = flag.clone();
    thread::spawn(move || {
        thread::sleep(Duration::from_millis(200));
        setter.store(true, Ordering::Release);
    });

    let ((), polls) = spin_on(FlagSet(flag));
    println!("done after {polls} polls");
}
```

It works. Across repeated runs on my shared VM, the unoptimised build reported between about 10 and 28 million polls for that 200 ms wait, and the `-O` build between about 600 million and 1.1 billion. The count swings with whatever else the machine is doing. The point is that one core ran flat out to learn a single bit.

The executor needs to sleep, and the future needs a way to wake it. That second half is the `Waker`.

:::callout warn "Busy waiting is correct and still wrong"
`spin_on` satisfies the `Future` contract. Polling more often than asked is allowed. It is the heat, the battery and the stolen core that rule it out.
:::

:::aside 🦀 "Ferris"
I asked **are we there yet** hundreds of millions of times in a fifth of a second. The answer was a single bit.
:::

## Sleeping until woken

A `Waker` is a clonable, `Send + Sync` handle. The future clones it, hands the clone to whatever will produce the result, and that party calls `wake()`. It may do so from any thread, including one the executor has never heard of.

The easy way to build one is the `std::task::Wake` trait: implement `wake` for a type, put it in an `Arc`, and convert with `Waker::from`. (There is also the lower-level `RawWaker`, a hand-rolled vtable for environments that cannot use `Arc`. We do not need it.)

For a single future on a single thread, "sleep" is `thread::park()` and "wake" is `unpark()`. The documentation of `Wake` has a `block_on` in exactly this shape.

:::tabs
:::tab "Spin"
:::concept perf "Ask constantly"
No bookkeeping at all. Notices the result almost immediately and pays for it with a whole core.
:::
:::
:::tab "Park"
:::concept rust "Sleep on the thread token"
Cheap and nearly right. It trusts that nobody else on this thread will consume the token, which the executor cannot promise.
:::
:::
:::tab "Park plus flag"
:::concept dist "Record the fact, then sleep"
The flag is the message and parking is only how we wait for it. Spurious returns and stolen tokens stop mattering.
:::
:::
:::

The obvious worry is ordering. What if the wake arrives after `poll` returned `Pending` but before we park? `park` handles this with a token. `unpark` makes the token available, and `park` consumes it, returning immediately if it is already there. An early wake is remembered.

:::matrix
| Order of events | What `park` does |
|---|---|
| `park`, then `unpark` | sleeps, then returns |
| `unpark`, then `park` | returns at once |
| `unpark`, `unpark`, then `park`, `park` | first returns at once, second sleeps: tokens do not add up |
| neither | may still return (a spurious wakeup) |
:::

Spurious returns are harmless here. We poll, get `Pending`, and park again.

### The token is shared

The remaining problem is subtler. There is one token per thread, and your executor is not the only code allowed to use it. Anything that runs inside `poll` may call `park` for its own reasons and consume the token that was meant for you. Here is a future that does it on purpose:

```rust filename="s3_naive.rs"
use std::future::Future;
use std::pin::{Pin, pin};
use std::sync::Arc;
use std::task::{Context, Poll, Wake, Waker};
use std::thread::{self, Thread};

struct Unpark(Thread);

impl Wake for Unpark {
    fn wake(self: Arc<Self>) {
        self.0.unpark();
    }
}

fn block_on<F: Future>(future: F) -> F::Output {
    let mut future = pin!(future);
    let waker = Waker::from(Arc::new(Unpark(thread::current())));
    let mut cx = Context::from_waker(&waker);
    loop {
        match future.as_mut().poll(&mut cx) {
            Poll::Ready(output) => return output,
            Poll::Pending => thread::park(),
        }
    }
}

/// Wakes itself, then uses `park` for its own purposes before returning.
struct TokenThief {
    polled: bool,
}

impl Future for TokenThief {
    type Output = ();

    fn poll(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<()> {
        if self.polled {
            return Poll::Ready(());
        }
        self.polled = true;
        cx.waker().wake_by_ref();
        thread::park(); // returns at once and eats the token meant for block_on
        Poll::Pending
    }
}

fn main() {
    println!("polling...");
    block_on(TokenThief { polled: false });
    println!("finished");
}
```

This prints `polling...` and hangs. I ran it under `timeout 5`, which had to kill it. The wake happened, the future ate the evidence, and `block_on` parked forever.

:::mermaid
sequenceDiagram
    participant B as block_on
    participant F as TokenThief
    participant T as park token
    B->>F: poll
    F->>T: wake_by_ref calls unpark, token set
    F->>T: park consumes the token
    F-->>B: Pending
    B->>T: park, no token left
    Note over B,T: asleep forever
:::

:::callout danger "The hang, in one sentence"
The wake was delivered to a shared mailbox, and someone else opened the letter.
:::

The fix is to stop treating the token as the message. Keep a flag that belongs to this `block_on` alone, set it in `wake`, and park until the flag is set. The same program then finishes. I also added a future completed by another thread, which is the realistic case.

```rust filename="s3_park.rs"
use std::future::Future;
use std::pin::{Pin, pin};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::task::{Context, Poll, Wake, Waker};
use std::thread::{self, Thread};
use std::time::Duration;

struct Signal {
    thread: Thread,
    woken: AtomicBool,
}

impl Wake for Signal {
    fn wake(self: Arc<Self>) {
        self.wake_by_ref();
    }

    fn wake_by_ref(self: &Arc<Self>) {
        self.woken.store(true, Ordering::Release);
        self.thread.unpark();
    }
}

fn block_on<F: Future>(future: F) -> F::Output {
    let mut future = pin!(future);
    let signal = Arc::new(Signal {
        thread: thread::current(),
        woken: AtomicBool::new(false),
    });
    let waker = Waker::from(signal.clone());
    let mut cx = Context::from_waker(&waker);
    loop {
        if let Poll::Ready(output) = future.as_mut().poll(&mut cx) {
            return output;
        }
        // The flag records the wake. Parking is only how we wait for it.
        while !signal.woken.swap(false, Ordering::Acquire) {
            thread::park();
        }
    }
}

/// Wakes itself, then uses `park` for its own purposes before returning.
struct TokenThief {
    polled: bool,
}

impl Future for TokenThief {
    type Output = ();

    fn poll(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<()> {
        if self.polled {
            return Poll::Ready(());
        }
        self.polled = true;
        cx.waker().wake_by_ref();
        thread::park();
        Poll::Pending
    }
}

/// Another thread does the work, stores the result, then wakes us.
struct Flag {
    state: Arc<std::sync::Mutex<(bool, Option<Waker>)>>,
}

impl Future for Flag {
    type Output = ();

    fn poll(self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<()> {
        let mut state = self.state.lock().unwrap();
        if state.0 {
            Poll::Ready(())
        } else {
            state.1 = Some(cx.waker().clone());
            Poll::Pending
        }
    }
}

fn set_later(delay: Duration) -> Flag {
    let state = Arc::new(std::sync::Mutex::new((false, None::<Waker>)));
    let remote = state.clone();
    thread::spawn(move || {
        thread::sleep(delay);
        let waker = {
            let mut state = remote.lock().unwrap();
            state.0 = true;
            state.1.take()
        };
        if let Some(waker) = waker {
            waker.wake();
        }
    });
    Flag { state }
}

fn main() {
    block_on(TokenThief { polled: false });
    println!("token thief finished");

    block_on(set_later(Duration::from_millis(200)));
    println!("flag set by another thread");
}
```

Notice the order in `wake`: set the flag, then unpark. In the other order, the parked thread could wake, see the flag still unset and go back to sleep, and no second `unpark` would ever come.

The `Release` store and `Acquire` swap make sure that what the waking thread wrote before `wake()` is visible after we see the flag. [Memory ordering in practice](/writing/memory-ordering-in-practice) goes through that pairing.

`swap(false)` also collapses any number of wakes into one poll. That is allowed. The contract is that a wake on an unfinished task is followed by at least one poll, not one poll per wake.

:::signals
:::signal Flag before unpark
The sleeper must be able to see why it was woken. Reverse the two lines and it can go back to sleep for good.
:::
:::signal Release with Acquire
Whatever the waking thread wrote before the wake is visible once the flag is seen.
:::
:::signal swap rather than load
Reading and clearing in one step means a wake cannot slip in between the two and be erased.
:::
:::signal A while loop around park
Spurious returns and stolen tokens both just go round the loop again.
:::
:::

:::section part three, the waker contract
:::

## A timer future and the waker contract

`Flag` above already had the shape of every leaf future: check for completion, and if not complete, leave a waker where the completer will find it. A timer is the same thing with a thread that sleeps.

Two details carry all the risk.

**Check and store under one lock.** Suppose `poll` checks `fired`, unlocks, then locks again to store the waker. The timer can fire in the gap, find no waker, and wake nobody. The future then returns `Pending` and is never polled again. One critical section for both closes the gap: the timer either runs before it (and `poll` sees `fired`) or after it (and finds the waker).

:::mermaid
sequenceDiagram
    participant P as poll
    participant S as shared state
    participant T as timer thread
    P->>S: lock, read fired = false, unlock
    T->>S: lock, set fired, find no waker
    P->>S: lock, store waker, unlock
    P-->>P: Pending
    Note over P,T: nobody will ever call that waker
:::

**Keep the latest waker.** A future can be polled by one task, then moved into another. The documentation of `poll` says only the waker from the most recent call should be woken. Storing the first one and never updating it is an easy mistake, and this program shows it. It polls a sleep with one waker, then another, and counts who gets woken.

```rust filename="s4_waker.rs"
use std::future::Future;
use std::pin::Pin;
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{Arc, Mutex};
use std::task::{Context, Poll, Wake, Waker};
use std::thread;
use std::time::{Duration, Instant};

#[derive(Default)]
struct SleepState {
    fired: bool,
    waker: Option<Waker>,
}

struct Sleep {
    deadline: Instant,
    state: Arc<Mutex<SleepState>>,
    started: bool,
    /// `false` reproduces the bug: only the first waker is ever stored.
    refresh_waker: bool,
}

impl Sleep {
    fn new(duration: Duration, refresh_waker: bool) -> Self {
        Sleep {
            deadline: Instant::now() + duration,
            state: Arc::default(),
            started: false,
            refresh_waker,
        }
    }
}

impl Future for Sleep {
    type Output = ();

    fn poll(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<()> {
        let mut state = self.state.lock().unwrap();
        if state.fired {
            return Poll::Ready(());
        }
        if self.refresh_waker || state.waker.is_none() {
            state.waker = Some(cx.waker().clone());
        }
        drop(state);

        if !self.started {
            self.started = true;
            let state = self.state.clone();
            let deadline = self.deadline;
            thread::spawn(move || {
                thread::sleep(deadline.saturating_duration_since(Instant::now()));
                let waker = {
                    let mut state = state.lock().unwrap();
                    state.fired = true;
                    state.waker.take()
                };
                if let Some(waker) = waker {
                    waker.wake();
                }
            });
        }
        Poll::Pending
    }
}

#[derive(Default)]
struct Counter(AtomicU32);

impl Wake for Counter {
    fn wake(self: Arc<Self>) {
        self.0.fetch_add(1, Ordering::SeqCst);
    }
}

fn poll_with(sleep: &mut Sleep, counter: &Arc<Counter>) -> Poll<()> {
    let waker = Waker::from(counter.clone());
    Pin::new(sleep).poll(&mut Context::from_waker(&waker))
}

fn main() {
    for refresh_waker in [false, true] {
        let first = Arc::new(Counter::default());
        let second = Arc::new(Counter::default());
        let mut sleep = Sleep::new(Duration::from_millis(50), refresh_waker);

        assert!(poll_with(&mut sleep, &first).is_pending());
        assert!(poll_with(&mut sleep, &second).is_pending());
        thread::sleep(Duration::from_millis(100));

        println!(
            "refresh_waker={refresh_waker}: first woken {}x, second woken {}x",
            first.0.load(Ordering::SeqCst),
            second.0.load(Ordering::SeqCst),
        );
    }
}
```

```text
refresh_waker=false: first woken 1x, second woken 0x
refresh_waker=true: first woken 0x, second woken 1x
```

In the first run the task that is actually waiting (the second) hears nothing. In a real executor that is a task that hangs, with no error and no CPU use.

:::grid
:::gitem Gap between check and store
The event lands after you looked and before you left your number. Cure: one critical section.
:::
:::gitem Stale waker
The future moved to another task and you are still ringing the old one. Cure: refresh on every poll.
:::
:::gitem Missing waker
Pending was returned and nothing was stored. Cure: never return Pending without arranging a wake.
:::
:::gitem Stolen park token
Somebody else consumed the only record of the wake. Cure: keep your own flag.
:::
:::

:::callout tip "Avoiding the clone"
Cloning a waker on every poll costs a little, typically a reference count. `waker.clone_from(cx.waker())` on an existing `Waker` skips the clone when both would wake the same task. It relies on `will_wake`, which is best effort: `true` is guaranteed correct, `false` may be wrong, which only costs you a clone.
:::

This design spawns one thread per sleep. We fix that after we have tasks.

Here is the full cycle we now have, which everything that follows elaborates. Step through it first:

:::diagram-sequence
:::step "The executor takes a task and calls poll, passing a Context that carries the waker."
<svg viewBox="0 0 640 262" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="One wake, step 1">
<defs><marker id="asx-w1-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="20" y="14" width="160" height="76" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="100.0" y="33" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Executor</text><text x="100.0" y="50" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">running</text><text x="100.0" y="65" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">one thread</text>
<rect x="250" y="14" width="140" height="76" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="320.0" y="33" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Future</text><text x="320.0" y="50" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">not ready</text><text x="320.0" y="65" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">state machine</text>
<rect x="460" y="14" width="160" height="76" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="540.0" y="33" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">Driver thread</text><text x="540.0" y="50" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">waiting</text><text x="540.0" y="65" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">timer or epoll</text>
<path d="M180 36 L250 36" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#asx-w1-e)"/>
<path d="M250 70 L180 70" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w1-e)"/>
<path d="M390 52 L460 52" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w1-e)"/>
<text x="215" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">poll</text>
<text x="215" y="86" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">result</text>
<text x="425" y="44" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">waker</text>
<rect x="20" y="140" width="260" height="66" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="150.0" y="159" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">Run queue</text><text x="150.0" y="176" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">empty</text>
<path d="M100 140 L100 90" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w1-e)"/>
<text x="112" y="119" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">pop</text>
<rect x="460" y="140" width="160" height="66" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="540.0" y="159" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">Waker slot</text><text x="540.0" y="176" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">empty</text>
<path d="M460 173 L280 173" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w1-e)"/>
<text x="370" y="165" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">wake()</text>
<rect x="10" y="222" width="620" height="30" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="320" y="241" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">future.as_mut().poll(&amp;mut cx)</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 350" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="One wake, step 1">
<defs><marker id="asx-w1-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="8" y="8" width="136" height="76" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="76" y="32" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">Executor</text>
<text x="76" y="52" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">running</text>
<text x="76" y="70" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">one thread</text>
<rect x="228" y="8" width="136" height="76" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="296" y="32" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">Future</text>
<text x="296" y="52" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">not ready</text>
<text x="296" y="70" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">state machine</text>
<rect x="228" y="136" width="136" height="76" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="296" y="160" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">Driver thread</text>
<text x="296" y="180" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">waiting</text>
<text x="296" y="198" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">timer or epoll</text>
<path d="M146 36 L225 36" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#asx-w1-e)" />
<path d="M226 60 L147 60" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w1-e)" />
<path d="M296 86 L296 133" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w1-e)" />
<text x="186" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">poll</text>
<text x="186" y="77" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">result</text>
<text x="304" y="114" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">waker</text>
<rect x="8" y="230" width="136" height="62" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="76" y="256" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">Run queue</text>
<text x="76" y="276" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">empty</text>
<path d="M76 228 L76 87" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w1-e)" />
<text x="86" y="162" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">pop</text>
<rect x="228" y="230" width="136" height="62" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="296" y="256" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">Waker slot</text>
<text x="296" y="276" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">empty</text>
<path d="M226 261 L147 261" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w1-e)" />
<text x="186" y="253" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">wake()</text>
<rect x="8" y="308" width="356" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="186" y="328.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">future.as_mut().poll(&amp;mut cx)</text>
</svg>
:::
:::step "The future cannot finish yet, so it leaves a clone of the waker where the completer will find it."
<svg viewBox="0 0 640 262" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="One wake, step 2">
<defs><marker id="asx-w2-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="20" y="14" width="160" height="76" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="100.0" y="33" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">Executor</text><text x="100.0" y="50" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">running</text><text x="100.0" y="65" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">one thread</text>
<rect x="250" y="14" width="140" height="76" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="320.0" y="33" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Future</text><text x="320.0" y="50" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">not ready</text><text x="320.0" y="65" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">state machine</text>
<rect x="460" y="14" width="160" height="76" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/><text x="540.0" y="33" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">Driver thread</text><text x="540.0" y="50" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">waiting</text><text x="540.0" y="65" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">timer or epoll</text>
<path d="M180 36 L250 36" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w2-e)"/>
<path d="M250 70 L180 70" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w2-e)"/>
<path d="M390 52 L460 52" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#asx-w2-e)"/>
<text x="215" y="28" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">poll</text>
<text x="215" y="86" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">result</text>
<text x="425" y="44" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">waker</text>
<rect x="20" y="140" width="260" height="66" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="150.0" y="159" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">Run queue</text><text x="150.0" y="176" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">empty</text>
<path d="M100 140 L100 90" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w2-e)"/>
<text x="112" y="119" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">pop</text>
<rect x="460" y="140" width="160" height="66" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/><text x="540.0" y="159" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">Waker slot</text><text x="540.0" y="176" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">task's waker</text>
<path d="M460 173 L280 173" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w2-e)"/>
<text x="370" y="165" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">wake()</text>
<rect x="10" y="222" width="620" height="30" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="320" y="241" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">state.waker = Some(cx.waker().clone())</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 350" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="One wake, step 2">
<defs><marker id="asx-w2-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="8" y="8" width="136" height="76" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="76" y="32" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">Executor</text>
<text x="76" y="52" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">running</text>
<text x="76" y="70" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">one thread</text>
<rect x="228" y="8" width="136" height="76" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="296" y="32" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">Future</text>
<text x="296" y="52" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">not ready</text>
<text x="296" y="70" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">state machine</text>
<rect x="228" y="136" width="136" height="76" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="296" y="160" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">Driver thread</text>
<text x="296" y="180" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">waiting</text>
<text x="296" y="198" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">timer or epoll</text>
<path d="M146 36 L225 36" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w2-e)" />
<path d="M226 60 L147 60" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w2-e)" />
<path d="M296 86 L296 133" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#asx-w2-e)" />
<text x="186" y="28" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">poll</text>
<text x="186" y="77" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">result</text>
<text x="304" y="114" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">waker</text>
<rect x="8" y="230" width="136" height="62" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="76" y="256" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">Run queue</text>
<text x="76" y="276" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">empty</text>
<path d="M76 228 L76 87" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w2-e)" />
<text x="86" y="162" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">pop</text>
<rect x="228" y="230" width="136" height="62" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="296" y="256" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">Waker slot</text>
<text x="296" y="276" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">task's waker</text>
<path d="M226 261 L147 261" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w2-e)" />
<text x="186" y="253" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">wake()</text>
<rect x="8" y="308" width="356" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="186" y="328.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">state.waker = Some(cx.waker().clone())</text>
</svg>
:::
:::step "Only now does it return Pending. That answer is a promise: somebody holds the waker."
<svg viewBox="0 0 640 262" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="One wake, step 3">
<defs><marker id="asx-w3-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="20" y="14" width="160" height="76" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="100.0" y="33" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Executor</text><text x="100.0" y="50" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">running</text><text x="100.0" y="65" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">one thread</text>
<rect x="250" y="14" width="140" height="76" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="320.0" y="33" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Future</text><text x="320.0" y="50" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">not ready</text><text x="320.0" y="65" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">state machine</text>
<rect x="460" y="14" width="160" height="76" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="540.0" y="33" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">Driver thread</text><text x="540.0" y="50" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">waiting</text><text x="540.0" y="65" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">timer or epoll</text>
<path d="M180 36 L250 36" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w3-e)"/>
<path d="M250 70 L180 70" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#asx-w3-e)"/>
<path d="M390 52 L460 52" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w3-e)"/>
<text x="215" y="28" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">poll</text>
<text x="215" y="86" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">Pending</text>
<text x="425" y="44" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">waker</text>
<rect x="20" y="140" width="260" height="66" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="150.0" y="159" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">Run queue</text><text x="150.0" y="176" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">empty</text>
<path d="M100 140 L100 90" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w3-e)"/>
<text x="112" y="119" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">pop</text>
<rect x="460" y="140" width="160" height="66" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="540.0" y="159" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">Waker slot</text><text x="540.0" y="176" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">task's waker</text>
<path d="M460 173 L280 173" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w3-e)"/>
<text x="370" y="165" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">wake()</text>
<rect x="10" y="222" width="620" height="30" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="320" y="241" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">poll returns Poll::Pending</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 350" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="One wake, step 3">
<defs><marker id="asx-w3-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="8" y="8" width="136" height="76" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="76" y="32" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">Executor</text>
<text x="76" y="52" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">running</text>
<text x="76" y="70" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">one thread</text>
<rect x="228" y="8" width="136" height="76" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="296" y="32" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">Future</text>
<text x="296" y="52" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">not ready</text>
<text x="296" y="70" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">state machine</text>
<rect x="228" y="136" width="136" height="76" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="296" y="160" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">Driver thread</text>
<text x="296" y="180" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">waiting</text>
<text x="296" y="198" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">timer or epoll</text>
<path d="M146 36 L225 36" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w3-e)" />
<path d="M226 60 L147 60" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#asx-w3-e)" />
<path d="M296 86 L296 133" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w3-e)" />
<text x="186" y="28" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">poll</text>
<text x="186" y="77" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">Pending</text>
<text x="304" y="114" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">waker</text>
<rect x="8" y="230" width="136" height="62" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="76" y="256" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">Run queue</text>
<text x="76" y="276" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">empty</text>
<path d="M76 228 L76 87" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w3-e)" />
<text x="86" y="162" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">pop</text>
<rect x="228" y="230" width="136" height="62" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="296" y="256" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">Waker slot</text>
<text x="296" y="276" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">task's waker</text>
<path d="M226 261 L147 261" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w3-e)" />
<text x="186" y="253" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">wake()</text>
<rect x="8" y="308" width="356" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="186" y="328.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">poll returns Poll::Pending</text>
</svg>
:::
:::step "With nothing in the queue the executor sleeps. A waiting task costs memory and nothing else."
<svg viewBox="0 0 640 262" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="One wake, step 4">
<defs><marker id="asx-w4-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="20" y="14" width="160" height="76" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="100.0" y="33" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">Executor</text><text x="100.0" y="50" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">asleep</text><text x="100.0" y="65" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">one thread</text>
<rect x="250" y="14" width="140" height="76" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="320.0" y="33" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">Future</text><text x="320.0" y="50" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">not ready</text><text x="320.0" y="65" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">state machine</text>
<rect x="460" y="14" width="160" height="76" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="540.0" y="33" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">Driver thread</text><text x="540.0" y="50" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">waiting</text><text x="540.0" y="65" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">timer or epoll</text>
<path d="M180 36 L250 36" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w4-e)"/>
<path d="M250 70 L180 70" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w4-e)"/>
<path d="M390 52 L460 52" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w4-e)"/>
<text x="215" y="28" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">poll</text>
<text x="215" y="86" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">result</text>
<text x="425" y="44" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">waker</text>
<rect x="20" y="140" width="260" height="66" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="150.0" y="159" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">Run queue</text><text x="150.0" y="176" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">empty</text>
<path d="M100 140 L100 90" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w4-e)"/>
<text x="112" y="119" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">pop</text>
<rect x="460" y="140" width="160" height="66" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="540.0" y="159" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">Waker slot</text><text x="540.0" y="176" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">task's waker</text>
<path d="M460 173 L280 173" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w4-e)"/>
<text x="370" y="165" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">wake()</text>
<rect x="10" y="222" width="620" height="30" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="320" y="241" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">no polls, no CPU</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 350" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="One wake, step 4">
<defs><marker id="asx-w4-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="8" y="8" width="136" height="76" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="76" y="32" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">Executor</text>
<text x="76" y="52" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">asleep</text>
<text x="76" y="70" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">one thread</text>
<rect x="228" y="8" width="136" height="76" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="296" y="32" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">Future</text>
<text x="296" y="52" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">not ready</text>
<text x="296" y="70" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">state machine</text>
<rect x="228" y="136" width="136" height="76" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="296" y="160" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">Driver thread</text>
<text x="296" y="180" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">waiting</text>
<text x="296" y="198" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">timer or epoll</text>
<path d="M146 36 L225 36" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w4-e)" />
<path d="M226 60 L147 60" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w4-e)" />
<path d="M296 86 L296 133" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w4-e)" />
<text x="186" y="28" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">poll</text>
<text x="186" y="77" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">result</text>
<text x="304" y="114" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">waker</text>
<rect x="8" y="230" width="136" height="62" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="76" y="256" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">Run queue</text>
<text x="76" y="276" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">empty</text>
<path d="M76 228 L76 87" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w4-e)" />
<text x="86" y="162" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">pop</text>
<rect x="228" y="230" width="136" height="62" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="296" y="256" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">Waker slot</text>
<text x="296" y="276" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">task's waker</text>
<path d="M226 261 L147 261" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w4-e)" />
<text x="186" y="253" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">wake()</text>
<rect x="8" y="308" width="356" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="186" y="328.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">no polls, no CPU</text>
</svg>
:::
:::step "The outside world moves: a deadline passes, a socket has bytes, another thread finishes."
<svg viewBox="0 0 640 262" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="One wake, step 5">
<defs><marker id="asx-w5-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="20" y="14" width="160" height="76" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="100.0" y="33" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">Executor</text><text x="100.0" y="50" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">asleep</text><text x="100.0" y="65" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">one thread</text>
<rect x="250" y="14" width="140" height="76" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="320.0" y="33" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">Future</text><text x="320.0" y="50" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">not ready</text><text x="320.0" y="65" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">state machine</text>
<rect x="460" y="14" width="160" height="76" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/><text x="540.0" y="33" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">Driver thread</text><text x="540.0" y="50" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">event!</text><text x="540.0" y="65" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">timer or epoll</text>
<path d="M180 36 L250 36" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w5-e)"/>
<path d="M250 70 L180 70" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w5-e)"/>
<path d="M390 52 L460 52" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w5-e)"/>
<text x="215" y="28" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">poll</text>
<text x="215" y="86" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">result</text>
<text x="425" y="44" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">waker</text>
<rect x="20" y="140" width="260" height="66" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="150.0" y="159" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">Run queue</text><text x="150.0" y="176" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">empty</text>
<path d="M100 140 L100 90" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w5-e)"/>
<text x="112" y="119" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">pop</text>
<rect x="460" y="140" width="160" height="66" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/><text x="540.0" y="159" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">Waker slot</text><text x="540.0" y="176" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">task's waker</text>
<path d="M460 173 L280 173" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w5-e)"/>
<text x="370" y="165" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">wake()</text>
<rect x="10" y="222" width="620" height="30" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="320" y="241" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">the event the future was waiting for</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 350" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="One wake, step 5">
<defs><marker id="asx-w5-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="8" y="8" width="136" height="76" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="76" y="32" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">Executor</text>
<text x="76" y="52" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">asleep</text>
<text x="76" y="70" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">one thread</text>
<rect x="228" y="8" width="136" height="76" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="296" y="32" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">Future</text>
<text x="296" y="52" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">not ready</text>
<text x="296" y="70" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">state machine</text>
<rect x="228" y="136" width="136" height="76" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="296" y="160" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">Driver thread</text>
<text x="296" y="180" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">event!</text>
<text x="296" y="198" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">timer or epoll</text>
<path d="M146 36 L225 36" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w5-e)" />
<path d="M226 60 L147 60" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w5-e)" />
<path d="M296 86 L296 133" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w5-e)" />
<text x="186" y="28" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">poll</text>
<text x="186" y="77" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">result</text>
<text x="304" y="114" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">waker</text>
<rect x="8" y="230" width="136" height="62" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="76" y="256" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">Run queue</text>
<text x="76" y="276" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">empty</text>
<path d="M76 228 L76 87" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w5-e)" />
<text x="86" y="162" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">pop</text>
<rect x="228" y="230" width="136" height="62" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="296" y="256" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">Waker slot</text>
<text x="296" y="276" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">task's waker</text>
<path d="M226 261 L147 261" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w5-e)" />
<text x="186" y="253" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">wake()</text>
<rect x="8" y="308" width="356" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="186" y="328.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">the event the future was waiting for</text>
</svg>
:::
:::step "The driver takes the waker out and calls wake, which puts the task back on the run queue."
<svg viewBox="0 0 640 262" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="One wake, step 6">
<defs><marker id="asx-w6-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="20" y="14" width="160" height="76" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="100.0" y="33" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">Executor</text><text x="100.0" y="50" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">waking up</text><text x="100.0" y="65" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">one thread</text>
<rect x="250" y="14" width="140" height="76" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="320.0" y="33" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">Future</text><text x="320.0" y="50" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">not ready</text><text x="320.0" y="65" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">state machine</text>
<rect x="460" y="14" width="160" height="76" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/><text x="540.0" y="33" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">Driver thread</text><text x="540.0" y="50" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">done its job</text><text x="540.0" y="65" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">timer or epoll</text>
<path d="M180 36 L250 36" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w6-e)"/>
<path d="M250 70 L180 70" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w6-e)"/>
<path d="M390 52 L460 52" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w6-e)"/>
<text x="215" y="28" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">poll</text>
<text x="215" y="86" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">result</text>
<text x="425" y="44" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">waker</text>
<rect x="20" y="140" width="260" height="66" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/><text x="150.0" y="159" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">Run queue</text><text x="150.0" y="176" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">[ task ]</text>
<path d="M100 140 L100 90" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w6-e)"/>
<text x="112" y="119" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">pop</text>
<rect x="460" y="140" width="160" height="66" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="540.0" y="159" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">Waker slot</text><text x="540.0" y="176" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">empty</text>
<path d="M460 173 L280 173" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#asx-w6-e)"/>
<text x="370" y="165" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">wake()</text>
<rect x="10" y="222" width="620" height="30" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="320" y="241" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">waker.wake()</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 350" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="One wake, step 6">
<defs><marker id="asx-w6-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="8" y="8" width="136" height="76" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="76" y="32" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">Executor</text>
<text x="76" y="52" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">waking up</text>
<text x="76" y="70" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">one thread</text>
<rect x="228" y="8" width="136" height="76" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="296" y="32" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">Future</text>
<text x="296" y="52" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">not ready</text>
<text x="296" y="70" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">state machine</text>
<rect x="228" y="136" width="136" height="76" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="296" y="160" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">Driver thread</text>
<text x="296" y="180" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">done its job</text>
<text x="296" y="198" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">timer or epoll</text>
<path d="M146 36 L225 36" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w6-e)" />
<path d="M226 60 L147 60" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w6-e)" />
<path d="M296 86 L296 133" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w6-e)" />
<text x="186" y="28" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">poll</text>
<text x="186" y="77" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">result</text>
<text x="304" y="114" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">waker</text>
<rect x="8" y="230" width="136" height="62" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="76" y="256" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">Run queue</text>
<text x="76" y="276" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">[ task ]</text>
<path d="M76 228 L76 87" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w6-e)" />
<text x="86" y="162" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">pop</text>
<rect x="228" y="230" width="136" height="62" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="296" y="256" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">Waker slot</text>
<text x="296" y="276" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">empty</text>
<path d="M226 261 L147 261" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#asx-w6-e)" />
<text x="186" y="253" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">wake()</text>
<rect x="8" y="308" width="356" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="186" y="328.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">waker.wake()</text>
</svg>
:::
:::step "The executor pops the task and polls again. This time the answer is Ready."
<svg viewBox="0 0 640 262" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="One wake, step 7">
<defs><marker id="asx-w7-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="20" y="14" width="160" height="76" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="100.0" y="33" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Executor</text><text x="100.0" y="50" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">running</text><text x="100.0" y="65" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">one thread</text>
<rect x="250" y="14" width="140" height="76" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="320.0" y="33" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Future</text><text x="320.0" y="50" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">complete</text><text x="320.0" y="65" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">state machine</text>
<rect x="460" y="14" width="160" height="76" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="540.0" y="33" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">Driver thread</text><text x="540.0" y="50" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">waiting</text><text x="540.0" y="65" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">timer or epoll</text>
<path d="M180 36 L250 36" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#asx-w7-e)"/>
<path d="M250 70 L180 70" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#asx-w7-e)"/>
<path d="M390 52 L460 52" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w7-e)"/>
<text x="215" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">poll</text>
<text x="215" y="86" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">Ready</text>
<text x="425" y="44" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">waker</text>
<rect x="20" y="140" width="260" height="66" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="150.0" y="159" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">Run queue</text><text x="150.0" y="176" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">empty</text>
<path d="M100 140 L100 90" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#asx-w7-e)"/>
<text x="112" y="119" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">pop</text>
<rect x="460" y="140" width="160" height="66" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="540.0" y="159" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">Waker slot</text><text x="540.0" y="176" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">empty</text>
<path d="M460 173 L280 173" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w7-e)"/>
<text x="370" y="165" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">wake()</text>
<rect x="10" y="222" width="620" height="30" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="320" y="241" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">poll returns Poll::Ready(value)</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 350" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="One wake, step 7">
<defs><marker id="asx-w7-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="8" y="8" width="136" height="76" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="76" y="32" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">Executor</text>
<text x="76" y="52" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">running</text>
<text x="76" y="70" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">one thread</text>
<rect x="228" y="8" width="136" height="76" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="296" y="32" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">Future</text>
<text x="296" y="52" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">complete</text>
<text x="296" y="70" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">state machine</text>
<rect x="228" y="136" width="136" height="76" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="296" y="160" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">Driver thread</text>
<text x="296" y="180" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">waiting</text>
<text x="296" y="198" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">timer or epoll</text>
<path d="M146 36 L225 36" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#asx-w7-e)" />
<path d="M226 60 L147 60" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#asx-w7-e)" />
<path d="M296 86 L296 133" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w7-e)" />
<text x="186" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">poll</text>
<text x="186" y="77" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">Ready</text>
<text x="304" y="114" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">waker</text>
<rect x="8" y="230" width="136" height="62" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="76" y="256" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">Run queue</text>
<text x="76" y="276" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">empty</text>
<path d="M76 228 L76 87" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#asx-w7-e)" />
<text x="86" y="162" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">pop</text>
<rect x="228" y="230" width="136" height="62" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="296" y="256" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">Waker slot</text>
<text x="296" y="276" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">empty</text>
<path d="M226 261 L147 261" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#asx-w7-e)" />
<text x="186" y="253" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">wake()</text>
<rect x="8" y="308" width="356" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="186" y="328.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">poll returns Poll::Ready(value)</text>
</svg>
:::
:::

The same cycle as a sequence diagram:

:::mermaid
sequenceDiagram
    participant E as Executor
    participant F as Future
    participant D as Driver thread
    E->>F: poll with a Context
    F->>D: leave a clone of the waker
    F-->>E: Pending
    Note over E: sleeps until something is woken
    D->>D: deadline passes
    D->>E: wake
    E->>F: poll again
    F-->>E: Ready with a value
:::

:::section part four, many tasks
:::

## A task queue

`block_on` runs one future. To run many, wrap each in a **task**, keep a queue of tasks that are ready to be polled, and make `wake` mean "put me back on the queue".

A task owns its boxed, pinned future. Its waker is the task itself, because `Arc<Task>` implements `Wake`. That has two consequences for types. Wakers cross threads, so `Task` must be `Send + Sync`, which is why the future sits in a `Mutex` even though only the executor thread polls it. And the mutex is only `Sync` if the future is `Send`, which is where the `Send` bound on `spawn` comes from. You have met the same bound on `tokio::spawn`.

There is also a `queued` flag. Without it, three wakes would push three copies of the task, and the executor would poll it three times for one reason.

:::mermaid
stateDiagram-v2
    [*] --> Queued: spawn
    Queued --> Running: popped, flag cleared
    Running --> Waiting: Pending, no wake yet
    Running --> Queued: woken during the poll
    Waiting --> Queued: wake
    Running --> Done: Ready
    Done --> [*]
:::

:::signals
:::signal The task is its own waker
Arc of Task implements Wake, so waking is just pushing the same Arc back on the queue.
:::
:::signal A Mutex around the future
Wakers cross threads, so the task must be Send and Sync even though only one thread ever polls.
:::
:::signal An Option inside the Mutex
Completion drops the future. A late wake finds None and does nothing.
:::
:::signal One queued flag
Three wakes for one reason must produce one entry and one poll.
:::
:::

```rust filename="s5_executor.rs"
use std::collections::VecDeque;
use std::future::Future;
use std::pin::Pin;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Condvar, Mutex};
use std::task::{Context, Poll, Wake, Waker};

type BoxFuture = Pin<Box<dyn Future<Output = ()> + Send>>;

#[derive(Default)]
struct RunQueue {
    ready: Mutex<VecDeque<Arc<Task>>>,
    available: Condvar,
}

impl RunQueue {
    fn push(&self, task: Arc<Task>) {
        self.ready.lock().unwrap().push_back(task);
        self.available.notify_one();
    }

    /// Blocks while the queue is empty.
    fn pop(&self) -> Arc<Task> {
        let ready = self.ready.lock().unwrap();
        let mut ready = self
            .available
            .wait_while(ready, |ready| ready.is_empty())
            .unwrap();
        ready.pop_front().unwrap()
    }
}

struct Task {
    /// `None` once the future has completed.
    future: Mutex<Option<BoxFuture>>,
    queued: AtomicBool,
    queue: Arc<RunQueue>,
}

impl Task {
    fn schedule(self: Arc<Self>) {
        if !self.queued.swap(true, Ordering::AcqRel) {
            let queue = self.queue.clone();
            queue.push(self);
        }
    }
}

impl Wake for Task {
    fn wake(self: Arc<Self>) {
        self.schedule();
    }
}

struct JoinState<T> {
    output: Option<T>,
    waker: Option<Waker>,
}

struct JoinHandle<T>(Arc<Mutex<JoinState<T>>>);

impl<T> Future for JoinHandle<T> {
    type Output = T;

    fn poll(self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<T> {
        let mut state = self.0.lock().unwrap();
        match state.output.take() {
            Some(output) => Poll::Ready(output),
            None => {
                state.waker = Some(cx.waker().clone());
                Poll::Pending
            }
        }
    }
}

#[derive(Default)]
struct Executor {
    queue: Arc<RunQueue>,
    live: usize,
}

impl Executor {
    fn spawn<F>(&mut self, future: F) -> JoinHandle<F::Output>
    where
        F: Future + Send + 'static,
        F::Output: Send + 'static,
    {
        let state = Arc::new(Mutex::new(JoinState { output: None, waker: None }));
        let shared = state.clone();
        let wrapped = async move {
            let output = future.await;
            let waker = {
                let mut state = shared.lock().unwrap();
                state.output = Some(output);
                state.waker.take()
            };
            if let Some(waker) = waker {
                waker.wake();
            }
        };
        let task = Arc::new(Task {
            future: Mutex::new(Some(Box::pin(wrapped))),
            queued: AtomicBool::new(false),
            queue: self.queue.clone(),
        });
        self.live += 1;
        task.schedule();
        JoinHandle(state)
    }

    fn run(&mut self) {
        while self.live > 0 {
            let task = self.queue.pop();
            // Clear before polling: a wake that lands during the poll must queue the task again.
            task.queued.store(false, Ordering::Release);

            let mut slot = task.future.lock().unwrap();
            let Some(future) = slot.as_mut() else {
                continue; // a late wake for a finished task
            };
            let waker = Waker::from(task.clone());
            let mut cx = Context::from_waker(&waker);
            if future.as_mut().poll(&mut cx).is_ready() {
                *slot = None;
                self.live -= 1;
            }
        }
    }
}

/// Gives every other queued task a turn.
#[derive(Default)]
struct YieldNow {
    yielded: bool,
}

impl Future for YieldNow {
    type Output = ();

    fn poll(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<()> {
        if self.yielded {
            return Poll::Ready(());
        }
        self.yielded = true;
        // Three wakes on purpose: the task must still be queued only once.
        cx.waker().wake_by_ref();
        cx.waker().wake_by_ref();
        cx.waker().wake_by_ref();
        Poll::Pending
    }
}

async fn worker(name: &'static str, steps: u32) -> u32 {
    for step in 1..=steps {
        println!("{name}: step {step}");
        YieldNow::default().await;
    }
    steps
}

fn main() {
    let mut executor = Executor::default();
    let a = executor.spawn(worker("a", 3));
    let b = executor.spawn(worker("b", 2));
    executor.spawn(async move {
        let total = a.await + b.await;
        println!("total steps: {total}");
    });
    executor.run();
}
```

```text
a: step 1
b: step 1
a: step 2
b: step 2
a: step 3
total steps: 5
```

### Watch it run

Seven frames cover all nine polls.

:::diagram-sequence
:::step "spawn queues tasks in order, so the queue starts as a, b, then the parent p that awaits both."
<svg viewBox="0 0 640 262" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Run queue, step 1">
<rect x="16" y="12" width="128" height="70" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="80.0" y="31" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">task a</text><text x="80.0" y="48" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">queued</text><text x="80.0" y="63" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">3 steps</text>
<rect x="154" y="12" width="128" height="70" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="218.0" y="31" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">task b</text><text x="218.0" y="48" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">queued</text><text x="218.0" y="63" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">2 steps</text>
<rect x="292" y="12" width="128" height="70" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="356.0" y="31" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">parent p</text><text x="356.0" y="48" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">queued</text><text x="356.0" y="63" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">awaits a, b</text>
<text x="16" y="106" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">run queue, front on the left</text>
<rect x="16" y="116" width="128" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/><text x="80" y="141" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">a</text>
<rect x="154" y="116" width="128" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/><text x="218" y="141" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">b</text>
<rect x="292" y="116" width="128" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/><text x="356" y="141" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">p</text>
<rect x="16" y="168" width="404" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="218" y="193" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">nothing polled yet</text>
<rect x="436" y="12" width="188" height="196" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="530" y="31" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">stdout</text>
<rect x="10" y="222" width="620" height="30" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="320" y="241" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">live = 3</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 356" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Run queue, step 1">
<rect x="8" y="8" width="114" height="72" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="65" y="31" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">task a</text>
<text x="65" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">queued</text>
<text x="65" y="69" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">3 steps</text>
<rect x="129" y="8" width="114" height="72" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="186" y="31" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">task b</text>
<text x="186" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">queued</text>
<text x="186" y="69" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">2 steps</text>
<rect x="250" y="8" width="114" height="72" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="307" y="31" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">parent p</text>
<text x="307" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">queued</text>
<text x="307" y="69" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">awaits a, b</text>
<text x="8" y="104" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">run queue, front on the left</text>
<rect x="8" y="112" width="114" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="65" y="136" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">a</text>
<rect x="129" y="112" width="114" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="186" y="136" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">b</text>
<rect x="250" y="112" width="114" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="307" y="136" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">p</text>
<rect x="8" y="160" width="356" height="38" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="184" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">nothing polled yet</text>
<rect x="8" y="210" width="356" height="92" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="20" y="230" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">stdout</text>
<rect x="8" y="314" width="356" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="186" y="334.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">live = 3</text>
</svg>
:::
:::step "Poll 1: a prints step 1 and yields. It wakes itself three times and is queued once."
<svg viewBox="0 0 640 262" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Run queue, step 2">
<rect x="16" y="12" width="128" height="70" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="80.0" y="31" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">task a</text><text x="80.0" y="48" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">queued</text><text x="80.0" y="63" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">after step 1</text>
<rect x="154" y="12" width="128" height="70" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="218.0" y="31" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">task b</text><text x="218.0" y="48" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">queued</text><text x="218.0" y="63" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">2 steps</text>
<rect x="292" y="12" width="128" height="70" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="356.0" y="31" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">parent p</text><text x="356.0" y="48" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">queued</text><text x="356.0" y="63" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">awaits a, b</text>
<text x="16" y="106" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">run queue, front on the left</text>
<rect x="16" y="116" width="128" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/><text x="80" y="141" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">b</text>
<rect x="154" y="116" width="128" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/><text x="218" y="141" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">p</text>
<rect x="292" y="116" width="128" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/><text x="356" y="141" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">a</text>
<rect x="16" y="168" width="404" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="218" y="193" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">poll 1: task a</text>
<rect x="436" y="12" width="188" height="196" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="530" y="31" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">stdout</text>
<text x="450" y="54" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="11.5" font-weight="600">a: step 1</text>
<rect x="10" y="222" width="620" height="30" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="320" y="241" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">the queued flag swallows wakes 2 and 3</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 356" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Run queue, step 2">
<rect x="8" y="8" width="114" height="72" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="65" y="31" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">task a</text>
<text x="65" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">queued</text>
<text x="65" y="69" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">after step 1</text>
<rect x="129" y="8" width="114" height="72" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="186" y="31" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">task b</text>
<text x="186" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">queued</text>
<text x="186" y="69" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">2 steps</text>
<rect x="250" y="8" width="114" height="72" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="307" y="31" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">parent p</text>
<text x="307" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">queued</text>
<text x="307" y="69" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">awaits a, b</text>
<text x="8" y="104" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">run queue, front on the left</text>
<rect x="8" y="112" width="114" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="65" y="136" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">b</text>
<rect x="129" y="112" width="114" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="186" y="136" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">p</text>
<rect x="250" y="112" width="114" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="307" y="136" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">a</text>
<rect x="8" y="160" width="356" height="38" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="184" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">poll 1: task a</text>
<rect x="8" y="210" width="356" height="92" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="20" y="230" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">stdout</text>
<text x="20" y="252" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">a: step 1</text>
<rect x="8" y="314" width="356" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="186" y="334.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">the queued flag swallows wakes 2 and 3</text>
</svg>
:::
:::step "Poll 2: b prints step 1 and yields, going to the back of the line."
<svg viewBox="0 0 640 262" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Run queue, step 3">
<rect x="16" y="12" width="128" height="70" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="80.0" y="31" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">task a</text><text x="80.0" y="48" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">queued</text><text x="80.0" y="63" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">after step 1</text>
<rect x="154" y="12" width="128" height="70" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="218.0" y="31" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">task b</text><text x="218.0" y="48" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">queued</text><text x="218.0" y="63" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">after step 1</text>
<rect x="292" y="12" width="128" height="70" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="356.0" y="31" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">parent p</text><text x="356.0" y="48" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">queued</text><text x="356.0" y="63" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">awaits a, b</text>
<text x="16" y="106" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">run queue, front on the left</text>
<rect x="16" y="116" width="128" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/><text x="80" y="141" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">p</text>
<rect x="154" y="116" width="128" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/><text x="218" y="141" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">a</text>
<rect x="292" y="116" width="128" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/><text x="356" y="141" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">b</text>
<rect x="16" y="168" width="404" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="218" y="193" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">poll 2: task b</text>
<rect x="436" y="12" width="188" height="196" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="530" y="31" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">stdout</text>
<text x="450" y="54" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11.5" font-weight="400">a: step 1</text>
<text x="450" y="76" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="11.5" font-weight="600">b: step 1</text>
<rect x="10" y="222" width="620" height="30" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="320" y="241" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">round robin falls out of a FIFO</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 356" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Run queue, step 3">
<rect x="8" y="8" width="114" height="72" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="65" y="31" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">task a</text>
<text x="65" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">queued</text>
<text x="65" y="69" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">after step 1</text>
<rect x="129" y="8" width="114" height="72" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="186" y="31" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">task b</text>
<text x="186" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">queued</text>
<text x="186" y="69" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">after step 1</text>
<rect x="250" y="8" width="114" height="72" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="307" y="31" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">parent p</text>
<text x="307" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">queued</text>
<text x="307" y="69" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">awaits a, b</text>
<text x="8" y="104" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">run queue, front on the left</text>
<rect x="8" y="112" width="114" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="65" y="136" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">p</text>
<rect x="129" y="112" width="114" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="186" y="136" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">a</text>
<rect x="250" y="112" width="114" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="307" y="136" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">b</text>
<rect x="8" y="160" width="356" height="38" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="184" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">poll 2: task b</text>
<rect x="8" y="210" width="356" height="92" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="20" y="230" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">stdout</text>
<text x="20" y="252" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">a: step 1</text>
<text x="20" y="272" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">b: step 1</text>
<rect x="8" y="314" width="356" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="186" y="334.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">round robin falls out of a FIFO</text>
</svg>
:::
:::step "Poll 3: p awaits a and leaves its waker in the JoinState of a. It is not queued again."
<svg viewBox="0 0 640 262" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Run queue, step 4">
<rect x="16" y="12" width="128" height="70" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/><text x="80.0" y="31" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">task a</text><text x="80.0" y="48" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">queued</text><text x="80.0" y="63" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">waker: p</text>
<rect x="154" y="12" width="128" height="70" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="218.0" y="31" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">task b</text><text x="218.0" y="48" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">queued</text><text x="218.0" y="63" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">after step 1</text>
<rect x="292" y="12" width="128" height="70" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="356.0" y="31" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">parent p</text><text x="356.0" y="48" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">waiting</text><text x="356.0" y="63" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">on task a</text>
<text x="16" y="106" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">run queue, front on the left</text>
<rect x="16" y="116" width="128" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/><text x="80" y="141" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">a</text>
<rect x="154" y="116" width="128" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/><text x="218" y="141" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">b</text>
<rect x="292" y="116" width="128" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<rect x="16" y="168" width="404" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="218" y="193" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">poll 3: parent p</text>
<rect x="436" y="12" width="188" height="196" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="530" y="31" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">stdout</text>
<text x="450" y="54" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11.5" font-weight="400">a: step 1</text>
<text x="450" y="76" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11.5" font-weight="400">b: step 1</text>
<rect x="10" y="222" width="620" height="30" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="320" y="241" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">p costs memory and nothing else from here</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 356" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Run queue, step 4">
<rect x="8" y="8" width="114" height="72" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="65" y="31" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">task a</text>
<text x="65" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">queued</text>
<text x="65" y="69" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">waker: p</text>
<rect x="129" y="8" width="114" height="72" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="186" y="31" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">task b</text>
<text x="186" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">queued</text>
<text x="186" y="69" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">after step 1</text>
<rect x="250" y="8" width="114" height="72" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="307" y="31" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">parent p</text>
<text x="307" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">waiting</text>
<text x="307" y="69" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">on task a</text>
<text x="8" y="104" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">run queue, front on the left</text>
<rect x="8" y="112" width="114" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="65" y="136" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">a</text>
<rect x="129" y="112" width="114" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="186" y="136" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">b</text>
<rect x="250" y="112" width="114" height="38" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<rect x="8" y="160" width="356" height="38" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="184" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">poll 3: parent p</text>
<rect x="8" y="210" width="356" height="92" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="20" y="230" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">stdout</text>
<text x="20" y="252" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">a: step 1</text>
<text x="20" y="272" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">b: step 1</text>
<rect x="8" y="314" width="356" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="186" y="334.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">p costs memory and nothing else from here</text>
</svg>
:::
:::step "Polls 4 to 6: a and b take turns. p stays off the queue the whole time."
<svg viewBox="0 0 640 262" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Run queue, step 5">
<rect x="16" y="12" width="128" height="70" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="80.0" y="31" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">task a</text><text x="80.0" y="48" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">queued</text><text x="80.0" y="63" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">waker: p</text>
<rect x="154" y="12" width="128" height="70" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="218.0" y="31" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">task b</text><text x="218.0" y="48" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">queued</text><text x="218.0" y="63" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">after step 2</text>
<rect x="292" y="12" width="128" height="70" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="356.0" y="31" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">parent p</text><text x="356.0" y="48" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">waiting</text><text x="356.0" y="63" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">on task a</text>
<text x="16" y="106" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">run queue, front on the left</text>
<rect x="16" y="116" width="128" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/><text x="80" y="141" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">b</text>
<rect x="154" y="116" width="128" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/><text x="218" y="141" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">a</text>
<rect x="292" y="116" width="128" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<rect x="16" y="168" width="404" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="218" y="193" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">polls 4, 5, 6: a, b, a</text>
<rect x="436" y="12" width="188" height="196" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="530" y="31" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">stdout</text>
<text x="450" y="54" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11.5" font-weight="400">a: step 1</text>
<text x="450" y="76" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11.5" font-weight="400">b: step 1</text>
<text x="450" y="98" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="11.5" font-weight="600">a: step 2</text>
<text x="450" y="120" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="11.5" font-weight="600">b: step 2</text>
<text x="450" y="142" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="11.5" font-weight="600">a: step 3</text>
<rect x="10" y="222" width="620" height="30" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="320" y="241" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">three polls, three lines of output</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 356" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Run queue, step 5">
<rect x="8" y="8" width="114" height="72" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="65" y="31" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">task a</text>
<text x="65" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">queued</text>
<text x="65" y="69" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">waker: p</text>
<rect x="129" y="8" width="114" height="72" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="186" y="31" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">task b</text>
<text x="186" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">queued</text>
<text x="186" y="69" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">after step 2</text>
<rect x="250" y="8" width="114" height="72" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="307" y="31" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">parent p</text>
<text x="307" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">waiting</text>
<text x="307" y="69" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">on task a</text>
<text x="8" y="104" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">run queue, front on the left</text>
<rect x="8" y="112" width="114" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="65" y="136" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">b</text>
<rect x="129" y="112" width="114" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="186" y="136" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">a</text>
<rect x="250" y="112" width="114" height="38" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<rect x="8" y="160" width="356" height="38" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="184" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">polls 4, 5, 6: a, b, a</text>
<rect x="8" y="210" width="356" height="92" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="20" y="230" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">stdout</text>
<text x="20" y="252" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">a: step 1</text>
<text x="20" y="272" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">b: step 1</text>
<text x="20" y="292" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">a: step 2</text>
<text x="190" y="252" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">b: step 2</text>
<text x="190" y="272" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">a: step 3</text>
<rect x="8" y="314" width="356" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="186" y="334.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">three polls, three lines of output</text>
</svg>
:::
:::step "Polls 7 and 8: b finishes and stores 2 with nobody waiting. a finishes, stores 3 and wakes p."
<svg viewBox="0 0 640 262" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Run queue, step 6">
<rect x="16" y="12" width="128" height="70" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="80.0" y="31" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">task a</text><text x="80.0" y="48" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">done</text><text x="80.0" y="63" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">stored 3</text>
<rect x="154" y="12" width="128" height="70" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="218.0" y="31" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">task b</text><text x="218.0" y="48" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">done</text><text x="218.0" y="63" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">stored 2</text>
<rect x="292" y="12" width="128" height="70" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/><text x="356.0" y="31" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">parent p</text><text x="356.0" y="48" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">queued</text><text x="356.0" y="63" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">woken by a</text>
<text x="16" y="106" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">run queue, front on the left</text>
<rect x="16" y="116" width="128" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/><text x="80" y="141" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">p</text>
<rect x="154" y="116" width="128" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<rect x="292" y="116" width="128" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<rect x="16" y="168" width="404" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="218" y="193" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">polls 7, 8: b, then a</text>
<rect x="436" y="12" width="188" height="196" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="530" y="31" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">stdout</text>
<text x="450" y="54" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11.5" font-weight="400">a: step 1</text>
<text x="450" y="76" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11.5" font-weight="400">b: step 1</text>
<text x="450" y="98" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11.5" font-weight="400">a: step 2</text>
<text x="450" y="120" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11.5" font-weight="400">b: step 2</text>
<text x="450" y="142" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11.5" font-weight="400">a: step 3</text>
<rect x="10" y="222" width="620" height="30" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="320" y="241" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">waker.wake() puts p back on the queue</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 356" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Run queue, step 6">
<rect x="8" y="8" width="114" height="72" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="65" y="31" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">task a</text>
<text x="65" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">done</text>
<text x="65" y="69" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">stored 3</text>
<rect x="129" y="8" width="114" height="72" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="186" y="31" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">task b</text>
<text x="186" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">done</text>
<text x="186" y="69" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">stored 2</text>
<rect x="250" y="8" width="114" height="72" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="307" y="31" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">parent p</text>
<text x="307" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">queued</text>
<text x="307" y="69" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">woken by a</text>
<text x="8" y="104" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">run queue, front on the left</text>
<rect x="8" y="112" width="114" height="38" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="65" y="136" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">p</text>
<rect x="129" y="112" width="114" height="38" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<rect x="250" y="112" width="114" height="38" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<rect x="8" y="160" width="356" height="38" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="184" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">polls 7, 8: b, then a</text>
<rect x="8" y="210" width="356" height="92" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="20" y="230" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">stdout</text>
<text x="20" y="252" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">a: step 1</text>
<text x="20" y="272" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">b: step 1</text>
<text x="20" y="292" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">a: step 2</text>
<text x="190" y="252" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">b: step 2</text>
<text x="190" y="272" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">a: step 3</text>
<rect x="8" y="314" width="356" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="186" y="334.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">waker.wake() puts p back on the queue</text>
</svg>
:::
:::step "Poll 9: p takes 3, finds the 2 from b already there and prints the total. The queue is empty."
<svg viewBox="0 0 640 262" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Run queue, step 7">
<rect x="16" y="12" width="128" height="70" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="80.0" y="31" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">task a</text><text x="80.0" y="48" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">done</text><text x="80.0" y="63" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">taken</text>
<rect x="154" y="12" width="128" height="70" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="218.0" y="31" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">task b</text><text x="218.0" y="48" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">done</text><text x="218.0" y="63" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">taken</text>
<rect x="292" y="12" width="128" height="70" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="356.0" y="31" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">parent p</text><text x="356.0" y="48" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">done</text><text x="356.0" y="63" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">total 5</text>
<text x="16" y="106" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">run queue, front on the left</text>
<rect x="16" y="116" width="128" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<rect x="154" y="116" width="128" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<rect x="292" y="116" width="128" height="40" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<rect x="16" y="168" width="404" height="40" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="218" y="193" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">poll 9: parent p</text>
<rect x="436" y="12" width="188" height="196" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="530" y="31" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">stdout</text>
<text x="450" y="54" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11.5" font-weight="400">a: step 1</text>
<text x="450" y="76" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11.5" font-weight="400">b: step 1</text>
<text x="450" y="98" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11.5" font-weight="400">a: step 2</text>
<text x="450" y="120" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11.5" font-weight="400">b: step 2</text>
<text x="450" y="142" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11.5" font-weight="400">a: step 3</text>
<text x="450" y="164" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="11.5" font-weight="600">total steps: 5</text>
<rect x="10" y="222" width="620" height="30" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="320" y="241" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">live = 0, so run returns</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 356" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Run queue, step 7">
<rect x="8" y="8" width="114" height="72" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="65" y="31" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">task a</text>
<text x="65" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">done</text>
<text x="65" y="69" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">taken</text>
<rect x="129" y="8" width="114" height="72" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="186" y="31" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">task b</text>
<text x="186" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">done</text>
<text x="186" y="69" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">taken</text>
<rect x="250" y="8" width="114" height="72" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="307" y="31" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">parent p</text>
<text x="307" y="51" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">done</text>
<text x="307" y="69" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">total 5</text>
<text x="8" y="104" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">run queue, front on the left</text>
<rect x="8" y="112" width="114" height="38" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<rect x="129" y="112" width="114" height="38" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<rect x="250" y="112" width="114" height="38" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<rect x="8" y="160" width="356" height="38" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="184" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="400">poll 9: parent p</text>
<rect x="8" y="210" width="356" height="92" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="20" y="230" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">stdout</text>
<text x="20" y="252" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">a: step 1</text>
<text x="20" y="272" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">b: step 1</text>
<text x="20" y="292" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">a: step 2</text>
<text x="190" y="252" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">b: step 2</text>
<text x="190" y="272" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">a: step 3</text>
<text x="190" y="292" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">total steps: 5</text>
<rect x="8" y="314" width="356" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="186" y="334.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">live = 0, so run returns</text>
</svg>
:::
:::

### Walking the queue by hand

`spawn` queues tasks in order, so the queue starts as `a, b, p`, where `p` is the parent that awaits both.

:::matrix
| Poll | Task | What happens | Queue afterwards |
|---|---|---|---|
| 1 | a | prints step 1, yields | b, p, a |
| 2 | b | prints step 1, yields | p, a, b |
| 3 | p | awaits `a`, leaves its waker in a's `JoinState` | a, b |
| 4 | a | prints step 2, yields | b, a |
| 5 | b | prints step 2, yields | a, b |
| 6 | a | prints step 3, yields | b, a |
| 7 | b | finishes, stores 2. Nobody is waiting on it yet | a |
| 8 | a | finishes, stores 3, wakes p | p |
| 9 | p | takes 3, then finds b's 2 already there | empty |
:::

Nine polls. Each `YieldNow` woke its task three times, and each time the task appeared once in the queue. I added a `println!` of the task address before the poll and counted: nine.

`p` was never queued between polls 3 and 8. A task that is waiting costs memory and nothing else.

### Why the flag is cleared before polling

`YieldNow` wakes itself *while it is being polled*. At that moment the flag must already be `false`, so that the wake pushes the task again. I moved `queued.store(false)` to after the poll and ran it. It printed `a: step 1`, `b: step 1` and then hung: the self-wakes found the flag still `true`, did nothing, and the store afterwards erased the only record.

A wake from another thread during a poll has the same problem, only rarely, which is worse. Tokio's task state does the same thing: its "notified" bit is cleared on the transition into running, so that notifications during the poll can be detected.

:::matrix
| Clear the flag | A wake during the poll | Outcome |
|---|---|---|
| before polling | finds `false`, pushes the task | polled again, correct |
| after polling | finds `true`, does nothing | the store erases it, hang |
:::

:::callout success "Order of operations"
Clear first, poll second. At worst you get one extra poll, and an extra poll is harmless.
:::

A late wake for a finished task is also normal. Some other party may still hold a clone of the waker. The `Option` handles it: once the future completes we drop it, and later wakes find `None`.

### How this one fails

These are worth knowing because real runtimes have to answer each of them.

:::signals
:::signal A Pending with no waker
The future is never polled again. live stays above zero and run blocks on an empty queue for good. The compiler cannot catch it.
:::
:::signal A panic inside poll
It unwinds out of run and takes every other task with it. Tokio catches the unwind per task and reports it through the JoinHandle.
:::
:::signal A blocking call inside a task
One thread means every task stops. Calling our block_on inside a task, on a future that needs another task to progress, deadlocks.
:::
:::signal A task that never returns Pending
It starves the rest, and nothing can interrupt it. Tokio softens this for its own resources with a budget.
:::
:::signal Dropping the Executor early
Queued tasks leak: the queue holds the tasks and each task holds the queue. A real runtime drains it on shutdown.
:::
:::

The budget Tokio uses against greedy tasks is described in [Tokio's cooperative scheduler](/writing/tokio-cooperative-scheduling).

:::callout warn "A silent hang is the signature bug"
Most mistakes in this layer do not crash. A lost wake leaves a task asleep with no log line and no CPU use. When async code hangs, ask who holds the waker for the stuck future, and what would make them call it.
:::

:::section part five, time
:::

## One timer thread instead of one per sleep

A thread per sleep means a thousand timeouts cost a thousand threads. One thread can serve all of them if it always knows the earliest deadline.

I use a `BTreeMap` from `(deadline, id)` to `Waker`. The first key is the next deadline. The driver sleeps on a condition variable with that timeout, and a new registration signals the condvar so an earlier deadline shortens the nap. The `id` keeps two sleeps with the same `Instant` from overwriting each other.

This also simplifies the future. There is no `fired` flag, because the clock is the truth: `poll` asks whether the deadline has passed, and the driver only wakes. Inserting on every poll replaces the stored waker, so the stale-waker bug cannot happen.

Dropping a `Sleep` removes its entry. That is cancellation in async Rust: you stop polling and drop the future. It is all `timeout` needs.

:::diagram "One timer thread only ever needs to look at the first key"
<svg viewBox="0 0 640 178" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Timers sorted by deadline">
<defs><marker id="asx-f3-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="18" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">pending: BTreeMap&lt;(Instant, u64), Waker&gt;</text>
<rect x="20" y="32" width="112" height="56" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="76.0" y="51" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">+50 ms</text><text x="76.0" y="68" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">id 4, waker</text>
<rect x="142" y="32" width="112" height="56" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="198.0" y="51" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">+100 ms</text><text x="198.0" y="68" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">id 1, waker</text>
<rect x="264" y="32" width="112" height="56" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="320.0" y="51" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">+200 ms</text><text x="320.0" y="68" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">id 2, waker</text>
<rect x="386" y="32" width="112" height="56" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/><text x="442.0" y="51" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">+300 ms</text><text x="442.0" y="68" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">id 0, waker</text>
<rect x="508" y="32" width="112" height="56" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="564.0" y="51" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">+5 s</text><text x="564.0" y="68" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">id 3, waker</text>
<path d="M76 130 L76 88" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#asx-f3-e)"/>
<text x="20" y="148" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">first key = next deadline</text>
<text x="20" y="164" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">driver: wait_timeout until then</text>
<path d="M564 130 L564 88" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#asx-f3-e)" stroke-dasharray="5 4"/>
<text x="620" y="148" text-anchor="end" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">loser of timeout()</text>
<text x="620" y="164" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">Drop removes it</text>
</svg>
:::

:::callout note "Never wake while holding your own lock"
The driver drops the map lock before calling `waker.wake()`. A waker is someone else's code, and it may come straight back and ask for the same lock.
:::

```rust filename="s6_timer.rs"
use std::collections::{BTreeMap, VecDeque};
use std::future::{Future, poll_fn};
use std::pin::{Pin, pin};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Condvar, Mutex};
use std::task::{Context, Poll, Wake, Waker};
use std::thread;
use std::time::{Duration, Instant};

// ---- executor (stage 5, without JoinHandle) ----

type BoxFuture = Pin<Box<dyn Future<Output = ()> + Send>>;

#[derive(Default)]
struct RunQueue {
    ready: Mutex<VecDeque<Arc<Task>>>,
    available: Condvar,
}

impl RunQueue {
    fn push(&self, task: Arc<Task>) {
        self.ready.lock().unwrap().push_back(task);
        self.available.notify_one();
    }

    fn pop(&self) -> Arc<Task> {
        let ready = self.ready.lock().unwrap();
        let mut ready = self
            .available
            .wait_while(ready, |ready| ready.is_empty())
            .unwrap();
        ready.pop_front().unwrap()
    }
}

struct Task {
    future: Mutex<Option<BoxFuture>>,
    queued: AtomicBool,
    queue: Arc<RunQueue>,
}

impl Task {
    fn schedule(self: Arc<Self>) {
        if !self.queued.swap(true, Ordering::AcqRel) {
            let queue = self.queue.clone();
            queue.push(self);
        }
    }
}

impl Wake for Task {
    fn wake(self: Arc<Self>) {
        self.schedule();
    }
}

#[derive(Default)]
struct Executor {
    queue: Arc<RunQueue>,
    live: usize,
}

impl Executor {
    fn spawn(&mut self, future: impl Future<Output = ()> + Send + 'static) {
        let task = Arc::new(Task {
            future: Mutex::new(Some(Box::pin(future))),
            queued: AtomicBool::new(false),
            queue: self.queue.clone(),
        });
        self.live += 1;
        task.schedule();
    }

    fn run(&mut self) {
        while self.live > 0 {
            let task = self.queue.pop();
            task.queued.store(false, Ordering::Release);
            let mut slot = task.future.lock().unwrap();
            let Some(future) = slot.as_mut() else { continue };
            let waker = Waker::from(task.clone());
            if future.as_mut().poll(&mut Context::from_waker(&waker)).is_ready() {
                *slot = None;
                self.live -= 1;
            }
        }
    }
}

// ---- timer driver ----

/// Ordered by deadline; the number keeps equal deadlines distinct.
type TimerKey = (Instant, u64);

#[derive(Default)]
struct TimerShared {
    pending: Mutex<BTreeMap<TimerKey, Waker>>,
    changed: Condvar,
    next_id: AtomicU64,
}

#[derive(Clone)]
struct Timer(Arc<TimerShared>);

impl Timer {
    fn start() -> Self {
        let shared = Arc::new(TimerShared::default());
        let driver = shared.clone();
        thread::spawn(move || drive(&driver));
        Timer(shared)
    }

    fn sleep(&self, duration: Duration) -> Sleep {
        let id = self.0.next_id.fetch_add(1, Ordering::Relaxed);
        Sleep {
            key: (Instant::now() + duration, id),
            timer: self.clone(),
        }
    }

    fn pending(&self) -> usize {
        self.0.pending.lock().unwrap().len()
    }
}

fn drive(shared: &TimerShared) {
    let mut pending = shared.pending.lock().unwrap();
    loop {
        let now = Instant::now();
        match pending.first_key_value().map(|(&(deadline, _), _)| deadline) {
            None => pending = shared.changed.wait(pending).unwrap(),
            Some(deadline) if deadline > now => {
                pending = shared.changed.wait_timeout(pending, deadline - now).unwrap().0;
            }
            Some(_) => {
                let (_, waker) = pending.pop_first().unwrap();
                drop(pending); // never call a waker while holding your own lock
                waker.wake();
                pending = shared.pending.lock().unwrap();
            }
        }
    }
}

struct Sleep {
    key: TimerKey,
    timer: Timer,
}

impl Future for Sleep {
    type Output = ();

    fn poll(self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<()> {
        let shared = &self.timer.0;
        let mut pending = shared.pending.lock().unwrap();
        if Instant::now() >= self.key.0 {
            pending.remove(&self.key);
            return Poll::Ready(());
        }
        // Inserting on every poll keeps the stored waker current.
        pending.insert(self.key, cx.waker().clone());
        shared.changed.notify_one();
        Poll::Pending
    }
}

impl Drop for Sleep {
    fn drop(&mut self) {
        self.timer.0.pending.lock().unwrap().remove(&self.key);
    }
}

/// `None` if the timer wins. The loser is dropped, which cancels it.
async fn timeout<F: Future>(timer: &Timer, limit: Duration, future: F) -> Option<F::Output> {
    let mut future = pin!(future);
    let mut sleep = pin!(timer.sleep(limit));
    poll_fn(|cx| {
        if let Poll::Ready(output) = future.as_mut().poll(cx) {
            return Poll::Ready(Some(output));
        }
        sleep.as_mut().poll(cx).map(|()| None)
    })
    .await
}

fn main() {
    let timer = Timer::start();
    let start = Instant::now();
    let mut executor = Executor::default();

    for millis in [300, 100, 200] {
        let timer = timer.clone();
        executor.spawn(async move {
            timer.sleep(Duration::from_millis(millis)).await;
            println!("slept {millis} ms, clock says {} ms", start.elapsed().as_millis());
        });
    }

    let inner = timer.clone();
    executor.spawn(async move {
        let slow = inner.sleep(Duration::from_secs(5));
        let result = timeout(&inner, Duration::from_millis(50), slow).await;
        println!("timeout returned {result:?} at {} ms", start.elapsed().as_millis());
    });

    executor.run();
    println!(
        "all done at {} ms, {} timers left",
        start.elapsed().as_millis(),
        timer.pending()
    );
}
```

One run printed:

```text
timeout returned None at 50 ms
slept 100 ms, clock says 100 ms
slept 200 ms, clock says 200 ms
slept 300 ms, clock says 300 ms
all done at 300 ms, 0 timers left
```

The exact milliseconds moved by one or two between runs. The sleeps total 600 ms but the program finished in about 300, because they waited concurrently. The five second sleep lost the race, was dropped and left nothing behind. When I deleted the `Drop` implementation, the last line reported `1 timers left`: a dead entry holding a waker, and so a task, until its deadline.

:::math
T_{\text{sequential}} = 100 + 200 + 300 = 600\,\text{ms} \qquad T_{\text{concurrent}} = \max(100, 200, 300) = 300\,\text{ms}
:::

:::now-progress
# when each event fired, as a share of the 300 ms run
timeout gives up at 50 ms | 17 | warn
first sleep, 100 ms | 33 | acc
second sleep, 200 ms | 67 | blue
third sleep, 300 ms | 100 | purple
:::

That matters more than it looks. A server that wraps each request in a 30 second timeout creates and cancels timers far more often than any of them fire.

:::matrix
| Structure | Insert | Cancel | Find next | Note |
|---|---|---|---|---|
| `BinaryHeap` | O(log n) | no direct removal | O(1) | cancelled entries linger until they surface |
| `BTreeMap` | O(log n) | O(log n) | O(log n) | what we use, simple and exact |
| Timing wheel | O(1) | O(1) | scans slots | rounds to a fixed tick |
:::

Tokio 1.54 uses a hashed timing wheel with six levels of 64 slots, from 1 ms slots up to a range of about two years. Its `sleep` is documented as millisecond granularity, so do not use it for finer timing.

:::math
64^{6}\,\text{ms} = 68{,}719{,}476{,}736\,\text{ms} \approx 795\,\text{days} \approx 2.2\,\text{years}
:::

Look at what else changed. The executor thread sleeps on its queue, and a second thread sleeps until something external happens and converts it into a `wake`. That second thread is a **reactor** for one kind of event: time.

:::section part six, the outside world
:::

## What a real reactor adds

Sockets need the same treatment, and `std` cannot do it alone. It offers non-blocking mode, where `read` returns `WouldBlock`, but no way to ask the kernel to tell you when to retry. On Linux that is `epoll`, on the BSDs and macOS `kqueue`, on Windows IOCP.

:::tabs
:::tab "Linux"
:::concept perf "epoll"
Readiness based. You register a descriptor and the kernel reports when it can be read or written without blocking.
:::
:::
:::tab "BSD and macOS"
:::concept dist "kqueue"
Also readiness style, with one queue that can watch descriptors, timers, processes and more.
:::
:::
:::tab "Windows"
:::concept micro "IOCP"
Completion based. You start the operation and the kernel tells you when it has finished, which is a different shape from the other two.
:::
:::
:::

`std` already links the C library on Linux, so we can declare the three `epoll` functions ourselves and stay free of crates. The recipe for a read is:

1. Try the non-blocking operation. If it succeeds, done.
2. On `WouldBlock`, store the waker under the file descriptor.
3. Ask `epoll` to report that descriptor once (`EPOLLONESHOT`).
4. Return `Pending`. The reactor thread, blocked in `epoll_wait`, wakes the task.

:::mermaid
flowchart TD
    A[try the non-blocking call] -->|succeeds| Z[Ready]
    A -->|WouldBlock| B[lock the waker map]
    B --> C[store waker under the fd]
    C --> D[arm the fd with EPOLLONESHOT]
    D --> E[unlock and return Pending]
    E --> F[reactor thread: epoll_wait]
    F -->|fd is readable| G[remove waker and wake]
    G --> A
:::

As with the timer, there must be no gap. If the reactor thread could receive the event before the waker was in the map, it would find nobody to wake, and a one-shot registration does not fire again. The code holds the map lock across steps 2 and 3, and the reactor needs that lock to look up a waker.

What about data arriving between steps 1 and 3? We use the default level-triggered mode, in which `epoll` reports a condition that currently holds, not only a change. So arming a socket that already has bytes reports it immediately. I checked this separately: send bytes, wait, then arm, and the task is woken, on each of two rounds.

```rust filename="s7_reactor.rs"
//! Linux only: the three epoll calls are declared by hand, so no crates are needed.

use std::collections::HashMap;
use std::future::{Future, poll_fn};
use std::io::{self, Read, Write};
use std::net::{Shutdown, TcpListener, TcpStream};
use std::os::fd::{AsRawFd, FromRawFd, OwnedFd, RawFd};
use std::pin::pin;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::task::{Context, Poll, Wake, Waker};
use std::thread::{self, Thread};
use std::time::Duration;

#[repr(C)]
#[cfg_attr(target_arch = "x86_64", repr(packed))] // the kernel ABI packs it on x86-64
#[derive(Clone, Copy)]
struct EpollEvent {
    events: u32,
    data: u64,
}

const EPOLLIN: u32 = 0x1;
const EPOLLONESHOT: u32 = 1 << 30;
const EPOLL_CTL_ADD: i32 = 1;
const EPOLL_CTL_MOD: i32 = 3;
const EPOLL_CLOEXEC: i32 = 0o2000000;

unsafe extern "C" {
    fn epoll_create1(flags: i32) -> i32;
    fn epoll_ctl(epfd: i32, op: i32, fd: i32, event: *mut EpollEvent) -> i32;
    fn epoll_wait(epfd: i32, events: *mut EpollEvent, max: i32, timeout_ms: i32) -> i32;
}

struct Reactor {
    epoll: OwnedFd,
    waiting: Mutex<HashMap<RawFd, Waker>>,
}

impl Reactor {
    fn start() -> io::Result<Arc<Self>> {
        // SAFETY: no pointers are passed; a non-negative result is a descriptor we now own.
        let epoll = unsafe {
            let fd = epoll_create1(EPOLL_CLOEXEC);
            if fd < 0 {
                return Err(io::Error::last_os_error());
            }
            OwnedFd::from_raw_fd(fd)
        };
        let reactor = Arc::new(Reactor { epoll, waiting: Mutex::default() });
        let driver = reactor.clone();
        thread::spawn(move || driver.drive());
        Ok(reactor)
    }

    fn control(&self, op: i32, fd: RawFd) -> io::Result<()> {
        let mut event = EpollEvent {
            events: EPOLLIN | EPOLLONESHOT,
            data: fd as u64,
        };
        // SAFETY: `event` is a valid epoll_event for the duration of the call.
        let result = unsafe { epoll_ctl(self.epoll.as_raw_fd(), op, fd, &mut event) };
        if result < 0 {
            return Err(io::Error::last_os_error());
        }
        Ok(())
    }

    /// Wake `waker` once, when `fd` has something to read.
    fn wake_when_readable(&self, fd: RawFd, waker: &Waker) -> io::Result<()> {
        let mut waiting = self.waiting.lock().unwrap();
        // The lock is held until the fd is armed, so `drive` cannot look too early.
        waiting.insert(fd, waker.clone());
        match self.control(EPOLL_CTL_MOD, fd) {
            Err(error) if error.kind() == io::ErrorKind::NotFound => {
                self.control(EPOLL_CTL_ADD, fd)
            }
            result => result,
        }
    }

    fn drive(&self) {
        let mut events = [EpollEvent { events: 0, data: 0 }; 64];
        loop {
            // SAFETY: the pointer and length describe `events`; -1 means no timeout.
            let count = unsafe {
                epoll_wait(self.epoll.as_raw_fd(), events.as_mut_ptr(), events.len() as i32, -1)
            };
            if count < 0 {
                let error = io::Error::last_os_error();
                assert_eq!(error.kind(), io::ErrorKind::Interrupted, "epoll_wait: {error}");
                continue;
            }
            for event in &events[..count as usize] {
                let fd = event.data as RawFd;
                let waker = self.waiting.lock().unwrap().remove(&fd);
                if let Some(waker) = waker {
                    waker.wake();
                }
            }
        }
    }

    /// Runs a non-blocking operation, sleeping on `fd` for as long as it would block.
    async fn when_readable<T>(
        &self,
        fd: RawFd,
        mut operation: impl FnMut() -> io::Result<T>,
    ) -> io::Result<T> {
        poll_fn(|cx| match operation() {
            Err(error) if error.kind() == io::ErrorKind::WouldBlock => {
                println!("  would block, parking the task");
                match self.wake_when_readable(fd, cx.waker()) {
                    Ok(()) => Poll::Pending,
                    Err(error) => Poll::Ready(Err(error)),
                }
            }
            result => Poll::Ready(result),
        })
        .await
    }
}

async fn echo_once(reactor: &Reactor, listener: TcpListener) -> io::Result<()> {
    let (mut stream, _) = reactor
        .when_readable(listener.as_raw_fd(), || listener.accept())
        .await?;
    stream.set_nonblocking(true)?;

    let mut message = Vec::new();
    let mut chunk = [0; 1024];
    loop {
        let fd = stream.as_raw_fd();
        let read = reactor.when_readable(fd, || stream.read(&mut chunk)).await?;
        if read == 0 {
            break;
        }
        message.extend_from_slice(&chunk[..read]);
    }
    // Fine for a few bytes. A real server waits for writability here.
    stream.write_all(&message)
}

// ---- block_on (stage 3) ----

struct Signal {
    thread: Thread,
    woken: AtomicBool,
}

impl Wake for Signal {
    fn wake(self: Arc<Self>) {
        self.woken.store(true, Ordering::Release);
        self.thread.unpark();
    }
}

fn block_on<F: Future>(future: F) -> F::Output {
    let mut future = pin!(future);
    let signal = Arc::new(Signal {
        thread: thread::current(),
        woken: AtomicBool::new(false),
    });
    let waker = Waker::from(signal.clone());
    let mut cx = Context::from_waker(&waker);
    loop {
        if let Poll::Ready(output) = future.as_mut().poll(&mut cx) {
            return output;
        }
        while !signal.woken.swap(false, Ordering::Acquire) {
            thread::park();
        }
    }
}

fn main() -> io::Result<()> {
    let reactor = Reactor::start()?;
    let listener = TcpListener::bind("127.0.0.1:0")?;
    listener.set_nonblocking(true)?;
    let address = listener.local_addr()?;

    let client = thread::spawn(move || -> io::Result<String> {
        thread::sleep(Duration::from_millis(50));
        let mut stream = TcpStream::connect(address)?;
        thread::sleep(Duration::from_millis(50));
        stream.write_all(b"hello reactor")?;
        stream.shutdown(Shutdown::Write)?;
        let mut reply = String::new();
        stream.read_to_string(&mut reply)?;
        Ok(reply)
    });

    block_on(echo_once(&reactor, listener))?;
    println!("client got back: {}", client.join().unwrap()?);
    Ok(())
}
```

```text
  would block, parking the task
  would block, parking the task
client got back: hello reactor
```

The first line is `accept` with no client yet, the second is `read` with nothing sent. How many such lines you see depends on timing, for instance whether the client's end-of-stream arrives together with its data.

The reactor changed nothing about `Future`, `Waker` or `block_on`. It is one more party that holds wakers. That is why the model can cover sockets, timers, channels and hardware interrupts without the language knowing about any of them.

:::quote "The shape of every driver"
Something happens. Somebody looks up who was waiting. Somebody calls wake.
:::

:::details "Why is the event struct packed only on x86-64?"
The kernel ABI defines `epoll_event` without padding between the 32-bit mask and the 64-bit data on x86-64. Rust must match that layout exactly, or `epoll_wait` writes each entry at offsets the program does not expect. Other architectures use the ordinary C layout.
:::

:::callout info "A wake is a hint"
The operation is retried after every wake and may still say `WouldBlock`. That is correct. mio, the library under Tokio, documents that it may report readiness for a source that is not actually ready. A leaf future must always be prepared to return `Pending` again.
:::

### What production code does differently

Our reactor is honest but small. Reading Tokio 1.54 and mio 1.2 shows what fills the gap.

:::matrix
| Concern | Here | Tokio and mio |
|---|---|---|
| Platforms | Linux `epoll` | `mio` picks epoll, kqueue, IOCP and others |
| Trigger mode | one-shot, re-armed by a syscall per wait | edge-triggered, registered once |
| Readiness | not stored | cached per resource, with a tick |
| Waiters per descriptor | one, so a reader and a writer collide | separate read and write slots, plus a list |
| Writing | assumes it never blocks | waits for writability |
| Threads | one driver thread, one executor | workers run the drivers themselves, with work stealing |
| Errors and shutdown | process exit | cancellation, join errors, shutdown |
:::

:::diagram "Read half the data and wait: only level-triggered mode is promised to tell you again"
<svg viewBox="0 0 640 190" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Level and edge triggering compared">
<defs><marker id="asx-f4-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="20" y="20" width="160" height="62" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="100.0" y="39" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Level-triggered</text><text x="100.0" y="56" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">we use this</text>
<rect x="200" y="20" width="130" height="62" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="265" y="47" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">bytes arrive</text><text x="265" y="65" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">event fires</text>
<rect x="350" y="20" width="110" height="62" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="405" y="47" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">read half</text><text x="405" y="65" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">then wait</text>
<rect x="480" y="20" width="140" height="62" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/><text x="550" y="47" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">fires again</text><text x="550" y="65" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">data still there</text>
<path d="M180 51 L200 51" fill="none" stroke="var(--dim)" stroke-width="2" marker-end="url(#asx-f4-e)"/>
<path d="M330 51 L350 51" fill="none" stroke="var(--dim)" stroke-width="2" marker-end="url(#asx-f4-e)"/>
<path d="M460 51 L480 51" fill="none" stroke="var(--dim)" stroke-width="2" marker-end="url(#asx-f4-e)"/>
<rect x="20" y="110" width="160" height="62" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/><text x="100.0" y="129" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">Edge-triggered</text><text x="100.0" y="146" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">Tokio uses this</text>
<rect x="200" y="110" width="130" height="62" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="265" y="137" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">bytes arrive</text><text x="265" y="155" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">event fires</text>
<rect x="350" y="110" width="110" height="62" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="405" y="137" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">read half</text><text x="405" y="155" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">then wait</text>
<rect x="480" y="110" width="140" height="62" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/><text x="550" y="137" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">silence</text><text x="550" y="155" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">drain first</text>
<path d="M180 141 L200 141" fill="none" stroke="var(--dim)" stroke-width="2" marker-end="url(#asx-f4-e)"/>
<path d="M330 141 L350 141" fill="none" stroke="var(--dim)" stroke-width="2" marker-end="url(#asx-f4-e)"/>
<path d="M460 141 L480 141" fill="none" stroke="var(--dim)" stroke-width="2" marker-end="url(#asx-f4-e)"/>
</svg>
:::

Edge-triggered mode deserves a word, because it changes the rules. `epoll` then reports only transitions. If you read half of what arrived and go to sleep, no further event is promised for the rest. So the rule, from both `epoll(7)` and mio, is to keep performing the operation until it returns `WouldBlock`, and only then wait.

A runtime using that mode has to remember "this socket is readable" between events, and clear it when an operation hits `WouldBlock`. That creates a race of its own: a new event can land between the failed read and the clear. Tokio tags readiness with a driver tick and ignores a clear that refers to an older tick. It is the lost-wake problem for the third time in this post, and the answer has the same shape each time: make "check" and "go to sleep" agree on which version of the world they saw.

:::matrix
| Appearance | What goes missing | The fix |
|---|---|---|
| park token | the wake itself | a flag of your own |
| timer state | the waker | check and store under one lock |
| cached readiness | a newer event | tag it with a tick |
:::

:::timeline
2025 | Waker::noop is stable | Rust 1.85 adds the do-nothing waker that stage 1 uses. | flag | current
2023 | async fn in traits | Rust 1.75 lets traits declare async methods directly. | layers
2021 | The Wake trait | Rust 1.51 lets an Arc become a Waker without a hand-written vtable. | shield
2020 | Tokio 1.0 | The most widely used runtime commits to a stable API. | network
2019 | async and await | Rust 1.39 stabilises the syntax. | star
2019 | The Future trait | Rust 1.36 puts Future and the task types in the standard library. | book
:::

:::section part seven, what to keep
:::

## What I would do

Use Tokio, or `smol` or Embassy where they fit better. What the exercise buys is a model that makes their behaviour predictable.

If you write a leaf future yourself, four checks cover most of it. Most of the time you can avoid writing one, by composing existing futures or using a channel.

:::cards
:::card green "No gap" "owns: lost wakes"
- one lock
Is completion checked and the waker stored without a gap?
:::
:::card blue "Fresh waker" "owns: task moves"
- every poll
Is the stored waker refreshed on each poll?
:::
:::card purple "Clean drop" "owns: cancellation"
- Drop
Does dropping the future release what it registered?
:::
:::card pink "Calm repoll" "owns: spurious wakes"
- idempotent
Is an extra poll harmless?
:::
:::

If you write an executor for real use, the next steps in order are catching panics per task, a way to cancel a task, a shutdown that drops pending tasks, and only then more threads. Work stealing is the glamorous part and the last one you need.

:::accordion 1 "Survive" "catch panics per task" amber
:::decision Why first
One bad task should report a failure through its handle and leave every other task running.
:::
:::
:::accordion 2 "Control" "cancel a task" teal
:::decision Why next
A caller needs a way to stop work it no longer wants, without waiting for it to finish.
:::
:::
:::accordion 3 "Stop cleanly" "shutdown that drops pending tasks" purple
:::decision Why then
Dropping the futures releases their registrations and breaks the cycle between tasks and queue.
:::
:::
:::accordion 4 "Scale" "more threads, then work stealing" pink
:::decision Why last
Parallelism multiplies every race above. Get one thread right before adding the rest.
:::
:::

:::details "Exercises, if you want to keep going"
1. Make `spawn` usable from inside a running task.
2. Give `Executor` a `Drop` that empties the queue, and check that the tasks are freed.
3. Replace `block_on` in stage 7 with the stage 5 executor and serve two connections at once.
4. Add a writable-side waker so that `write_all` can wait instead of assuming it never blocks.
:::

## Takeaways

:::icon-cards accent
book | A future is inert | poll advances it, and an async fn is a state machine that resumes where it last returned Pending.
flag | Pending carries an obligation | Somebody must hold the latest waker and call it.
shield | The park token is not a record | Do not use it as your only record of a wake. Keep a flag.
layers | Clear before polling | Clear the queued bit of a task before polling it, never after.
terminal | Lost wakes are silent | Close the gap between not ready and waker stored.
clock | Dropping is cancelling | Release registrations in Drop.
network | A reactor is a translator | A thread that turns operating system events into wake calls. The executor does not need to know which events.
:::

:::stack
Future and Poll | the unit of work and its answer
Context and Waker | the way back to a task
Wake | a Waker from any Arc
thread::park | sleeping a single future
Mutex and Condvar | the run queue and the timer
BTreeMap | deadlines in order
epoll | socket readiness
:::

## Further reading

- [`std::future::Future`](https://doc.rust-lang.org/std/future/trait.Future.html), the contract of `poll`.
- [`std::task::Waker`](https://doc.rust-lang.org/std/task/struct.Waker.html) and [`std::task::Wake`](https://doc.rust-lang.org/std/task/trait.Wake.html).
- [`std::thread::park`](https://doc.rust-lang.org/std/thread/fn.park.html), the token model and spurious wakeups.
- [Asynchronous Programming in Rust: Build an Executor](https://rust-lang.github.io/async-book/02_execution/04_executor.html) and [Executors and System IO](https://rust-lang.github.io/async-book/02_execution/05_io.html).
- [`epoll(7)`](https://www.man7.org/linux/man-pages/man7/epoll.7.html), level and edge triggering.
- [`mio::Poll`](https://docs.rs/mio/latest/mio/struct.Poll.html), spurious events and draining.
- [`tokio::runtime`](https://docs.rs/tokio/latest/tokio/runtime/index.html), how the real scheduler and drivers fit together.
