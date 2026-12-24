Here is a function that looks too simple to cause trouble: look a key up in a map, return a mutable reference to its value, and if the key is missing, insert a default first. It is memory safe. You can check it by hand. The stable compiler rejects it.

:::meta-pills
Language | Rust
Edition | 2024
Stable compiler | rustc 1.100.1
Polonius Alpha | nightly only
Topic | the borrow checker
:::

To see why, you need a model that is sharper than "one mutable or many shared". That slogan says nothing about which memory, or for how long. Those two questions are what the borrow checker actually answers, and once you can answer them yourself, its errors stop being surprising.

Everything below was compiled on a 4 vCPU cloud VM. Unless I say otherwise, errors come from stable `rustc 1.100.1` with `--edition 2024`.

:::now-chips
*Places
*Loans
*Accesses
Liveness
Two-phase borrows
Reborrows
Polonius
:::

:::section the model
:::

## The question the checker asks

The checker works on three things.

:::cards
:::card blue "Place" "where: a location in memory"
- local x
- field account.balance
- deref *r
- element scores[i]
An expression that names a location in memory.
:::
:::card teal "Loan" "who: a recorded borrow"
- shared
- mutable
- live until last use
Created every time you borrow. It records which place was borrowed and how, and the compiler works out where in the function it is still needed.
:::
:::card amber "Access" "what: anything that touches a place"
- read
- write
- move
- drop
- borrow
Every one of them is checked against the loans that are still live.
:::
:::

:::quote
At every access, no loan that is still live may conflict with it.
:::

That is the whole rule. In symbols:

:::math
\text{error} \iff \exists L \in \text{Live}(p):\; \text{overlaps}(L, a) \,\land\, \text{conflicts}(L, a)
:::

Here `p` is the program point, `a` is the access and `L` is a loan. A conflict needs two places that overlap, and:

:::matrix
| Access to an overlapping place | Live shared loan `&` | Live mutable loan `&mut` |
|---|---|---|
| Read, or take `&` | allowed | error |
| Write, or take `&mut` | error | error |
| Move or drop | error | error |
:::

"Mutable access" here includes anything that asks for `&mut`, and that covers method calls. Here is the smallest interesting case.

```rust filename="basic.rs" highlight="3,4,5"
fn main() {
    let mut names = vec![String::from("ada"), String::from("linus")];
    let first = &names[0];
    names.push(String::from("grace"));
    println!("{first}");
}
```

```text
error[E0502]: cannot borrow `names` as mutable because it is also borrowed as immutable
 --> basic.rs:4:5
  |
3 |     let first = &names[0];
  |                  ----- immutable borrow occurs here
4 |     names.push(String::from("grace"));
  |     ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ mutable borrow occurs here
5 |     println!("{first}");
  |                ----- immutable borrow later used here
```

Read the three labels as the three parts of the model. Nearly every borrow error has this shape.

:::signals
:::signal 1. The loan is created
Line 3. Something borrows a place, and the compiler records it.
:::
:::signal 2. A conflicting access
Line 4. An access to an overlapping place that the loan does not allow.
:::
:::signal 3. The loan is still live
Line 5. A later use keeps the loan alive. If you can find this third label, you usually know the fix.
:::
:::

The rule is protecting something real here. `push` may reallocate the vector's buffer, and `first` points into the old one.

:::diagram "push may move the buffer and leave first behind"
<svg viewBox="0 0 640 256" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="first points into the old buffer after push reallocates">
<defs><marker id="bck-push" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">before push(..)</text>
<text x="340" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">after push(..) reallocates</text>
<rect x="20" y="36" width="100" height="34" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="70" y="58" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">first</text>
<rect x="20" y="120" width="100" height="44" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="70" y="140" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">names</text>
<text x="70" y="156" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">ptr len cap</text>
<rect x="150" y="100" width="110" height="34" rx="4" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="205" y="122" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">&quot;ada&quot;</text>
<rect x="150" y="142" width="110" height="34" rx="4" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="205" y="164" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">&quot;linus&quot;</text>
<path d="M120 53 C 190 53 205 66 205 98" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#bck-push)"/>
<path d="M120 142 C 135 142 135 118 148 118" fill="none" stroke="var(--fnc)" stroke-width="1.5" marker-end="url(#bck-push)"/>
<rect x="340" y="36" width="100" height="34" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="390" y="58" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">first</text>
<rect x="340" y="120" width="100" height="44" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="390" y="140" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">names</text>
<text x="390" y="156" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">ptr len cap</text>
<rect x="476" y="76" width="140" height="24" rx="4" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="546" y="92" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">freed</text>
<rect x="476" y="106" width="140" height="24" rx="4" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="546" y="122" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">freed</text>
<rect x="476" y="150" width="140" height="28" rx="4" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="546" y="169" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">&quot;ada&quot;</text>
<rect x="476" y="182" width="140" height="28" rx="4" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="546" y="201" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">&quot;linus&quot;</text>
<rect x="476" y="214" width="140" height="28" rx="4" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="546" y="233" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">&quot;grace&quot;</text>
<path d="M440 53 C 520 40 546 56 546 74" fill="none" stroke="var(--acc)" stroke-width="1.5" stroke-dasharray="5 4" marker-end="url(#bck-push)"/>
<path d="M440 148 C 458 148 458 164 474 164" fill="none" stroke="var(--fnc)" stroke-width="1.5" marker-end="url(#bck-push)"/>
<text x="20" y="240" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">Old buffer may be gone: first would dangle. The compiler says no.</text>
</svg>
:::

:::section places
:::

## Places: what overlaps what

Two places overlap when one can contain the other. `account` overlaps `account.balance`. But `account.name` and `account.balance` are different fields, and the compiler knows it.

:::diagram "Which places overlap, as the checker sees them"
<svg viewBox="0 0 640 210" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Fields are separate places, array indices are one place">
<defs><marker id="bck-places" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="100" y="12" width="140" height="34" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="170" y="34" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">account</text>
<rect x="20" y="100" width="130" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="85" y="122" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">.name</text>
<rect x="190" y="100" width="130" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="255" y="122" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">.balance</text>
<path d="M150 46 L90 98" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#bck-places)"/>
<path d="M190 46 L250 98" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#bck-places)"/>
<text x="170" y="162" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11">siblings: disjoint</text>
<rect x="420" y="12" width="140" height="34" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="490" y="34" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">scores</text>
<rect x="440" y="100" width="100" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="490" y="122" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">scores[_]</text>
<path d="M490 46 L490 98" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#bck-places)"/>
<text x="490" y="162" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11">[0] and [1]: same place</text>
<text x="20" y="196" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">Parent and child overlap. Named fields split. Indices do not.</text>
</svg>
:::

```rust filename="places.rs"
struct Account {
    name: String,
    balance: i64,
}

fn main() {
    let mut account = Account { name: "ada".into(), balance: 10 };
    let name = &account.name;
    let balance = &mut account.balance;
    *balance += 5;
    println!("{name} {}", account.balance);

    let mut pair = (1, 2);
    let a = &mut pair.0;
    let b = &mut pair.1;
    std::mem::swap(a, b);
    println!("{pair:?}");
}
```

It prints `ada 15` and `(2, 1)`. A shared and a mutable borrow of the same struct are alive together, because they are borrows of different places.

:::grid
:::gitem account and account.balance
Overlap. One contains the other.
:::
:::gitem account.name and account.balance
Disjoint. Different fields.
:::
:::gitem pair.0 and pair.1
Disjoint. Tuple fields are fields too.
:::
:::gitem scores[0] and scores[1]
Treated as overlapping. The index value is ignored.
:::
:::

Indices get no such treatment. The checker does not reason about the value of an index, even a literal one:

```rust filename="index.rs"
fn main() {
    let mut scores = [1, 2, 3];
    let a = &mut scores[0];
    let b = &mut scores[1];
    std::mem::swap(a, b);
}
```

```text
error[E0499]: cannot borrow `scores[_]` as mutable more than once at a time
 --> index.rs:4:13
  |
3 |     let a = &mut scores[0];
  |             -------------- first mutable borrow occurs here
4 |     let b = &mut scores[1];
  |             ^^^^^^^^^^^^^^ second mutable borrow occurs here
5 |     std::mem::swap(a, b);
  |                    - first borrow later used here
  |
  = help: use `.split_at_mut(position)` to obtain two mutable non-overlapping sub-slices
```

`scores[_]` is the compiler telling you how it sees the place: some element, it does not care which. For a `Vec` the situation is coarser still, because indexing goes through the `Index` traits, so the call borrows the whole vector.

:::aside 🦀 "Ferris"
I see `scores[_]`. Zero, one, forty: to me they are all the underscore. If you want two of them, ask the library with `split_at_mut`.
:::

### Function signatures are walls

Field precision only works inside one function body. The checker never looks into a callee to see what it really touches. It reads the signature and believes it.

```rust filename="getter.rs" highlight="14,15"
struct Account {
    name: String,
    balance: i64,
}

impl Account {
    fn name(&self) -> &str {
        &self.name
    }
}

fn main() {
    let mut account = Account { name: "ada".into(), balance: 10 };
    let name = account.name(); // borrows all of `account`, per the signature
    account.balance += 5;
    println!("{name}");
}
```

This fails with `E0506: cannot assign to account.balance because it is borrowed`.

:::callout warn "The signature is the contract"
The body of `name` only reads one field, but `&self` in, `&str` out means "the result borrows from all of `self`". That is deliberate: you can change the body of a getter without breaking callers, as long as the signature holds.
:::

Closures, by contrast, live inside the function, and since the 2021 edition they capture the places they use rather than whole variables:

```rust filename="closure.rs"
struct Counter {
    hits: u32,
    label: String,
}

fn main() {
    let mut c = Counter { hits: 0, label: "api".into() };
    let mut hit = || c.hits += 1; // captures the place c.hits, not all of c
    println!("{}", c.label);
    hit();
    println!("{}", c.hits);
}
```

:::section time
:::

## Liveness: when a loan ends

Older Rust tied a borrow to a lexical scope. Today's checker, known as NLL (non-lexical lifetimes), asks a flow question instead: from this point, can the reference still be used on some path? The RFC puts the underlying definition plainly: a variable is live if the current value it holds may be used later.

Walk this by hand.

:::callout note "Definition"
A variable is live if the current value it holds may be used later.
:::

```rust filename="points2.rs"
fn main() {
    let mut v = vec![1, 2, 3];
    let first = &v[0];          // P1: loan L of `v`, shared
    if *first > 0 {             // P2: use of `first`
        v.push(4);              // P3: mutable access to `v`
        println!("{first}");    // P4: use of `first`
    }
}
```

At each point, ask whether `first` can be read again later:

:::matrix
| Point | `L` live on arrival? | Why |
|---|---|---|
| P2 | yes | `first` is read right here |
| P3 | yes | P4 still reads it |
| P4 | yes | read right here |
| after P4 | no | nothing reads `first` again |
:::

P3 is a mutable access while `L` is live, so it is an error. Delete line P4 and `L` is dead on arrival at P3, so the program compiles. The variable `first` is still in scope there, and that does not matter.

Now step through the same five lines and watch the loan.

:::diagram-sequence
:::step "P1: the borrow creates loan L, a shared loan of v. The gutter shows where L is still needed."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Liveness walk, step 1">
<defs><marker id="bck-live1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10">points2.rs, inside main</text>
<rect x="12" y="32" width="356" height="190" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<rect x="20" y="44" width="296" height="28" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="28" y="62" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">P1</text>
<text x="62" y="62" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12">let first = &amp;v[0];</text>
<text x="28" y="96" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">P2</text>
<text x="62" y="96" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12">if *first &gt; 0 {</text>
<text x="28" y="130" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">P3</text>
<text x="91" y="130" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12">v.push(4);</text>
<text x="28" y="164" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">P4</text>
<text x="91" y="164" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12">println!(&quot;{first}&quot;);</text>
<text x="28" y="198" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11"></text>
<text x="62" y="198" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12">}</text>
<text x="344" y="41" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">L</text>
<rect x="337" y="44" width="14" height="28" rx="4" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<rect x="337" y="78" width="14" height="28" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<rect x="337" y="112" width="14" height="28" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<rect x="337" y="146" width="14" height="28" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<rect x="392" y="32" width="236" height="74" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="406" y="54" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">loan L</text>
<text x="406" y="74" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">place v, shared &amp;</text>
<text x="406" y="94" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="11">born at P1</text>
<rect x="392" y="148" width="236" height="74" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="406" y="170" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">access: take &amp;v</text>
<text x="406" y="190" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">allowed: no other loan</text>
<path d="M510 106 L510 146" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#bck-live1)"/>
<text x="520" y="132" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10">checked against</text>
<text x="20" y="248" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">A loan is born at the borrow expression.</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 424" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Liveness walk, step 1">
<defs><marker id="bck-live1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="16" y="23.1" fill="var(--dim)" font-family="var(--mono)" font-size="13">points2.rs, inside main</text>
<rect x="8" y="32" width="356" height="190" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<rect x="16" y="44" width="296" height="28" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="24" y="62.7" fill="var(--dim)" font-family="var(--mono)" font-size="13">P1</text>
<text x="58" y="62.7" fill="var(--fg)" font-family="var(--mono)" font-size="14">let first = &amp;v[0];</text>
<text x="24" y="96.7" fill="var(--dim)" font-family="var(--mono)" font-size="13">P2</text>
<text x="58" y="96.7" fill="var(--fg)" font-family="var(--mono)" font-size="14">if *first &gt; 0 {</text>
<text x="24" y="130.7" fill="var(--dim)" font-family="var(--mono)" font-size="13">P3</text>
<text x="87" y="130.7" fill="var(--fg)" font-family="var(--mono)" font-size="14">v.push(4);</text>
<text x="24" y="164.7" fill="var(--dim)" font-family="var(--mono)" font-size="13">P4</text>
<text x="87" y="164.7" fill="var(--fg)" font-family="var(--mono)" font-size="14">println!("{first}");</text>
<text x="24" y="198.7" fill="var(--dim)" font-family="var(--mono)" font-size="13" />
<text x="58" y="198.7" fill="var(--fg)" font-family="var(--mono)" font-size="14">}</text>
<text x="340" y="27" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">L</text>
<rect x="333" y="44" width="14" height="28" rx="4" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<rect x="333" y="78" width="14" height="28" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<rect x="333" y="112" width="14" height="28" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<rect x="333" y="146" width="14" height="28" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<rect x="8" y="234" width="356" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="20" y="256" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">loan L</text>
<text x="352" y="256" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13">place v, shared &amp;</text>
<text x="20" y="276" fill="var(--acc)" font-family="var(--mono)" font-size="13">born at P1</text>
<rect x="8" y="319" width="356" height="70" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="20" y="341" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">access: take &amp;v</text>
<text x="20" y="360" fill="var(--dim)" font-family="var(--mono)" font-size="13">allowed: no other loan</text>
<path d="M186 288 L186 315" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#bck-live1)" />
<text x="196" y="306" fill="var(--dim)" font-family="var(--mono)" font-size="13">checked against</text>
<text x="186" y="410" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">A loan is born at the borrow expression.</text>
</svg>
:::
:::step "P2: first is read right here, so L is live."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Liveness walk, step 2">
<defs><marker id="bck-live2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10">points2.rs, inside main</text>
<rect x="12" y="32" width="356" height="190" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="28" y="62" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">P1</text>
<text x="62" y="62" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12">let first = &amp;v[0];</text>
<rect x="20" y="78" width="296" height="28" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="28" y="96" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">P2</text>
<text x="62" y="96" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12">if *first &gt; 0 {</text>
<text x="28" y="130" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">P3</text>
<text x="91" y="130" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12">v.push(4);</text>
<text x="28" y="164" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">P4</text>
<text x="91" y="164" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12">println!(&quot;{first}&quot;);</text>
<text x="28" y="198" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11"></text>
<text x="62" y="198" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12">}</text>
<text x="344" y="41" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">L</text>
<rect x="337" y="44" width="14" height="28" rx="4" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<rect x="337" y="78" width="14" height="28" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<rect x="337" y="112" width="14" height="28" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<rect x="337" y="146" width="14" height="28" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<rect x="392" y="32" width="236" height="74" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="406" y="54" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">loan L</text>
<text x="406" y="74" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">place v, shared &amp;</text>
<text x="406" y="94" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="11">live: read right here</text>
<rect x="392" y="148" width="236" height="74" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="406" y="170" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">access: read *first</text>
<text x="406" y="190" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="11">reading is fine</text>
<path d="M510 106 L510 146" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#bck-live2)"/>
<text x="520" y="132" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10">checked against</text>
<text x="20" y="248" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">Live means: may still be used later.</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 424" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Liveness walk, step 2">
<defs><marker id="bck-live2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="16" y="23.1" fill="var(--dim)" font-family="var(--mono)" font-size="13">points2.rs, inside main</text>
<rect x="8" y="32" width="356" height="190" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="24" y="62.7" fill="var(--dim)" font-family="var(--mono)" font-size="13">P1</text>
<text x="58" y="62.7" fill="var(--fg)" font-family="var(--mono)" font-size="14">let first = &amp;v[0];</text>
<rect x="16" y="78" width="296" height="28" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="24" y="96.7" fill="var(--dim)" font-family="var(--mono)" font-size="13">P2</text>
<text x="58" y="96.7" fill="var(--fg)" font-family="var(--mono)" font-size="14">if *first &gt; 0 {</text>
<text x="24" y="130.7" fill="var(--dim)" font-family="var(--mono)" font-size="13">P3</text>
<text x="87" y="130.7" fill="var(--fg)" font-family="var(--mono)" font-size="14">v.push(4);</text>
<text x="24" y="164.7" fill="var(--dim)" font-family="var(--mono)" font-size="13">P4</text>
<text x="87" y="164.7" fill="var(--fg)" font-family="var(--mono)" font-size="14">println!("{first}");</text>
<text x="24" y="198.7" fill="var(--dim)" font-family="var(--mono)" font-size="13" />
<text x="58" y="198.7" fill="var(--fg)" font-family="var(--mono)" font-size="14">}</text>
<text x="340" y="27" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">L</text>
<rect x="333" y="44" width="14" height="28" rx="4" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<rect x="333" y="78" width="14" height="28" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<rect x="333" y="112" width="14" height="28" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<rect x="333" y="146" width="14" height="28" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<rect x="8" y="234" width="356" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="20" y="256" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">loan L</text>
<text x="352" y="256" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13">place v, shared &amp;</text>
<text x="20" y="276" fill="var(--acc)" font-family="var(--mono)" font-size="13">live: read right here</text>
<rect x="8" y="319" width="356" height="70" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="20" y="341" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">access: read *first</text>
<text x="20" y="360" fill="var(--acc)" font-family="var(--mono)" font-size="13">reading is fine</text>
<path d="M186 288 L186 315" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#bck-live2)" />
<text x="196" y="306" fill="var(--dim)" font-family="var(--mono)" font-size="13">checked against</text>
<text x="186" y="410" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">Live means: may still be used later.</text>
</svg>
:::
:::step "P3: push needs v mutably. P4 still reads first, so L is live and the two conflict."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Liveness walk, step 3">
<defs><marker id="bck-live3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10">points2.rs, inside main</text>
<rect x="12" y="32" width="356" height="190" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="28" y="62" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">P1</text>
<text x="62" y="62" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12">let first = &amp;v[0];</text>
<text x="28" y="96" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">P2</text>
<text x="62" y="96" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12">if *first &gt; 0 {</text>
<rect x="20" y="112" width="296" height="28" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="28" y="130" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">P3</text>
<text x="91" y="130" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12">v.push(4);</text>
<text x="28" y="164" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">P4</text>
<text x="91" y="164" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12">println!(&quot;{first}&quot;);</text>
<text x="28" y="198" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11"></text>
<text x="62" y="198" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12">}</text>
<text x="344" y="41" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">L</text>
<rect x="337" y="44" width="14" height="28" rx="4" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<rect x="337" y="78" width="14" height="28" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<rect x="337" y="112" width="14" height="28" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<rect x="337" y="146" width="14" height="28" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<rect x="392" y="32" width="236" height="74" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="406" y="54" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">loan L</text>
<text x="406" y="74" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">place v, shared &amp;</text>
<text x="406" y="94" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="11">live: P4 reads it</text>
<rect x="392" y="148" width="236" height="74" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="406" y="170" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">access: &amp;mut v</text>
<text x="406" y="190" text-anchor="start" fill="var(--fnc)" font-family="var(--mono)" font-size="11">error: E0502</text>
<text x="406" y="208" text-anchor="start" fill="var(--fnc)" font-family="var(--mono)" font-size="11">conflicts with live L</text>
<path d="M510 106 L510 146" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#bck-live3)"/>
<text x="520" y="132" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10">checked against</text>
<text x="20" y="248" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">A mutable access meets a live shared loan.</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 424" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Liveness walk, step 3">
<defs><marker id="bck-live3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="16" y="23.1" fill="var(--dim)" font-family="var(--mono)" font-size="13">points2.rs, inside main</text>
<rect x="8" y="32" width="356" height="190" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="24" y="62.7" fill="var(--dim)" font-family="var(--mono)" font-size="13">P1</text>
<text x="58" y="62.7" fill="var(--fg)" font-family="var(--mono)" font-size="14">let first = &amp;v[0];</text>
<text x="24" y="96.7" fill="var(--dim)" font-family="var(--mono)" font-size="13">P2</text>
<text x="58" y="96.7" fill="var(--fg)" font-family="var(--mono)" font-size="14">if *first &gt; 0 {</text>
<rect x="16" y="112" width="296" height="28" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="24" y="130.7" fill="var(--dim)" font-family="var(--mono)" font-size="13">P3</text>
<text x="87" y="130.7" fill="var(--fg)" font-family="var(--mono)" font-size="14">v.push(4);</text>
<text x="24" y="164.7" fill="var(--dim)" font-family="var(--mono)" font-size="13">P4</text>
<text x="87" y="164.7" fill="var(--fg)" font-family="var(--mono)" font-size="14">println!("{first}");</text>
<text x="24" y="198.7" fill="var(--dim)" font-family="var(--mono)" font-size="13" />
<text x="58" y="198.7" fill="var(--fg)" font-family="var(--mono)" font-size="14">}</text>
<text x="340" y="27" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">L</text>
<rect x="333" y="44" width="14" height="28" rx="4" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<rect x="333" y="78" width="14" height="28" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<rect x="333" y="112" width="14" height="28" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<rect x="333" y="146" width="14" height="28" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<rect x="8" y="234" width="356" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="20" y="256" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">loan L</text>
<text x="352" y="256" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13">place v, shared &amp;</text>
<text x="20" y="276" fill="var(--acc)" font-family="var(--mono)" font-size="13">live: P4 reads it</text>
<rect x="8" y="319" width="356" height="70" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3" />
<text x="20" y="341" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">access: &amp;mut v</text>
<text x="20" y="360" fill="var(--fnc)" font-family="var(--mono)" font-size="13">error: E0502</text>
<text x="20" y="378" fill="var(--fnc)" font-family="var(--mono)" font-size="13">conflicts with live L</text>
<path d="M186 288 L186 315" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#bck-live3)" />
<text x="196" y="306" fill="var(--dim)" font-family="var(--mono)" font-size="13">checked against</text>
<text x="186" y="410" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">A mutable access meets a live shared loan.</text>
</svg>
:::
:::step "P4: this is the later use that kept L alive, the third label in the error message."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Liveness walk, step 4">
<defs><marker id="bck-live4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10">points2.rs, inside main</text>
<rect x="12" y="32" width="356" height="190" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="28" y="62" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">P1</text>
<text x="62" y="62" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12">let first = &amp;v[0];</text>
<text x="28" y="96" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">P2</text>
<text x="62" y="96" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12">if *first &gt; 0 {</text>
<text x="28" y="130" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">P3</text>
<text x="91" y="130" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12">v.push(4);</text>
<rect x="20" y="146" width="296" height="28" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="28" y="164" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">P4</text>
<text x="91" y="164" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12">println!(&quot;{first}&quot;);</text>
<text x="28" y="198" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11"></text>
<text x="62" y="198" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12">}</text>
<text x="344" y="41" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">L</text>
<rect x="337" y="44" width="14" height="28" rx="4" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<rect x="337" y="78" width="14" height="28" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<rect x="337" y="112" width="14" height="28" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<rect x="337" y="146" width="14" height="28" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<rect x="392" y="32" width="236" height="74" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="406" y="54" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">loan L</text>
<text x="406" y="74" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">place v, shared &amp;</text>
<text x="406" y="94" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="11">live: read right here</text>
<rect x="392" y="148" width="236" height="74" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="406" y="170" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">access: read *first</text>
<text x="406" y="190" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="11">the &quot;later used here&quot;</text>
<text x="406" y="208" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="11">label points at this</text>
<path d="M510 106 L510 146" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#bck-live4)"/>
<text x="520" y="132" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10">checked against</text>
<text x="20" y="248" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">Find the later use and you have found the fix.</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 424" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Liveness walk, step 4">
<defs><marker id="bck-live4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="16" y="23.1" fill="var(--dim)" font-family="var(--mono)" font-size="13">points2.rs, inside main</text>
<rect x="8" y="32" width="356" height="190" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="24" y="62.7" fill="var(--dim)" font-family="var(--mono)" font-size="13">P1</text>
<text x="58" y="62.7" fill="var(--fg)" font-family="var(--mono)" font-size="14">let first = &amp;v[0];</text>
<text x="24" y="96.7" fill="var(--dim)" font-family="var(--mono)" font-size="13">P2</text>
<text x="58" y="96.7" fill="var(--fg)" font-family="var(--mono)" font-size="14">if *first &gt; 0 {</text>
<text x="24" y="130.7" fill="var(--dim)" font-family="var(--mono)" font-size="13">P3</text>
<text x="87" y="130.7" fill="var(--fg)" font-family="var(--mono)" font-size="14">v.push(4);</text>
<rect x="16" y="146" width="296" height="28" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="24" y="164.7" fill="var(--dim)" font-family="var(--mono)" font-size="13">P4</text>
<text x="87" y="164.7" fill="var(--fg)" font-family="var(--mono)" font-size="14">println!("{first}");</text>
<text x="24" y="198.7" fill="var(--dim)" font-family="var(--mono)" font-size="13" />
<text x="58" y="198.7" fill="var(--fg)" font-family="var(--mono)" font-size="14">}</text>
<text x="340" y="27" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">L</text>
<rect x="333" y="44" width="14" height="28" rx="4" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<rect x="333" y="78" width="14" height="28" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<rect x="333" y="112" width="14" height="28" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<rect x="333" y="146" width="14" height="28" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<rect x="8" y="234" width="356" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="20" y="256" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">loan L</text>
<text x="352" y="256" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13">place v, shared &amp;</text>
<text x="20" y="276" fill="var(--acc)" font-family="var(--mono)" font-size="13">live: read right here</text>
<rect x="8" y="319" width="356" height="70" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="20" y="341" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">access: read *first</text>
<text x="20" y="360" fill="var(--acc)" font-family="var(--mono)" font-size="13">the "later used here"</text>
<text x="20" y="378" fill="var(--acc)" font-family="var(--mono)" font-size="13">label points at this</text>
<path d="M186 288 L186 315" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#bck-live4)" />
<text x="196" y="306" fill="var(--dim)" font-family="var(--mono)" font-size="13">checked against</text>
<text x="186" y="410" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">Find the later use and you have found the fix.</text>
</svg>
:::
:::step "Delete P4 and L is dead on arrival at P3. The program compiles, though first is still in scope."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Liveness walk, step 5">
<defs><marker id="bck-live5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="22" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10">points2.rs, inside main</text>
<rect x="12" y="32" width="356" height="190" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="28" y="62" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">P1</text>
<text x="62" y="62" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12">let first = &amp;v[0];</text>
<text x="28" y="96" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">P2</text>
<text x="62" y="96" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12">if *first &gt; 0 {</text>
<rect x="20" y="112" width="296" height="28" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="28" y="130" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">P3</text>
<text x="91" y="130" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12">v.push(4);</text>
<text x="28" y="164" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">P4</text>
<text x="62" y="164" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="12">// line deleted</text>
<text x="28" y="198" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11"></text>
<text x="62" y="198" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12">}</text>
<text x="344" y="41" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10">L</text>
<rect x="337" y="44" width="14" height="28" rx="4" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<rect x="337" y="78" width="14" height="28" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<rect x="337" y="112" width="14" height="28" rx="4" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<rect x="337" y="146" width="14" height="28" rx="4" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<rect x="392" y="32" width="236" height="74" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="406" y="54" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">loan L</text>
<text x="406" y="74" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">place v, shared &amp;</text>
<text x="406" y="94" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">dead after P2</text>
<rect x="392" y="148" width="236" height="74" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="406" y="170" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">access: &amp;mut v</text>
<text x="406" y="190" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="11">allowed: nothing reads</text>
<text x="406" y="208" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="11">first again</text>
<path d="M510 106 L510 146" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#bck-live5)"/>
<text x="520" y="132" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10">checked against</text>
<text x="20" y="248" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">Scope does not matter. Future use does.</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 424" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Liveness walk, step 5">
<defs><marker id="bck-live5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="16" y="23.1" fill="var(--dim)" font-family="var(--mono)" font-size="13">points2.rs, inside main</text>
<rect x="8" y="32" width="356" height="190" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="24" y="62.7" fill="var(--dim)" font-family="var(--mono)" font-size="13">P1</text>
<text x="58" y="62.7" fill="var(--fg)" font-family="var(--mono)" font-size="14">let first = &amp;v[0];</text>
<text x="24" y="96.7" fill="var(--dim)" font-family="var(--mono)" font-size="13">P2</text>
<text x="58" y="96.7" fill="var(--fg)" font-family="var(--mono)" font-size="14">if *first &gt; 0 {</text>
<rect x="16" y="112" width="296" height="28" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="24" y="130.7" fill="var(--dim)" font-family="var(--mono)" font-size="13">P3</text>
<text x="87" y="130.7" fill="var(--fg)" font-family="var(--mono)" font-size="14">v.push(4);</text>
<text x="24" y="164.7" fill="var(--dim)" font-family="var(--mono)" font-size="13">P4</text>
<text x="58" y="164.7" fill="var(--dim)" font-family="var(--mono)" font-size="14">// line deleted</text>
<text x="24" y="198.7" fill="var(--dim)" font-family="var(--mono)" font-size="13" />
<text x="58" y="198.7" fill="var(--fg)" font-family="var(--mono)" font-size="14">}</text>
<text x="340" y="27" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">L</text>
<rect x="333" y="44" width="14" height="28" rx="4" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<rect x="333" y="78" width="14" height="28" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<rect x="333" y="112" width="14" height="28" rx="4" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<rect x="333" y="146" width="14" height="28" rx="4" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<rect x="8" y="234" width="356" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="20" y="256" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">loan L</text>
<text x="352" y="256" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13">place v, shared &amp;</text>
<text x="20" y="276" fill="var(--dim)" font-family="var(--mono)" font-size="13">dead after P2</text>
<rect x="8" y="319" width="356" height="70" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="20" y="341" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">access: &amp;mut v</text>
<text x="20" y="360" fill="var(--acc)" font-family="var(--mono)" font-size="13">allowed: nothing reads</text>
<text x="20" y="378" fill="var(--acc)" font-family="var(--mono)" font-size="13">first again</text>
<path d="M186 288 L186 315" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#bck-live5)" />
<text x="196" y="306" fill="var(--dim)" font-family="var(--mono)" font-size="13">checked against</text>
<text x="186" y="410" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">Scope does not matter. Future use does.</text>
</svg>
:::
:::

Liveness also sees that overwriting a reference ends the old loan's usefulness:

```rust filename="kill.rs" highlight="6,7"
fn main() {
    let mut x = 1;
    let y = 2;
    let mut r = &x;
    println!("{r}");
    x += 1; // the loan of x is still "in" r, but nobody reads it again
    r = &y; // r is overwritten before its next use
    println!("{r} {x}");
}
```

This compiles and prints `1` then `2 2`. At the line `x += 1`, `r` holds a reference that will never be looked at, so the loan is dead.

### Drop is a use

There is a use that does not appear in your source.

```rust filename="dropck.rs" highlight="11,12"
struct Peek<'a>(&'a String);

impl Drop for Peek<'_> {
    fn drop(&mut self) {
        println!("last seen: {}", self.0);
    }
}

fn main() {
    let mut name = String::from("ada");
    let _peek = Peek(&name);
    name.push('!');
}
```

```text
error[E0502]: cannot borrow `name` as mutable because it is also borrowed as immutable
  --> dropck.rs:12:5
   |
11 |     let _peek = Peek(&name);
   |                      ----- immutable borrow occurs here
12 |     name.push('!');
   |     ^^^^^^^^^^^^^^ mutable borrow occurs here
13 | }
   | - immutable borrow might be used here, when `_peek` is dropped and runs the `Drop` code for type `Peek`
```

:::callout info "A destructor is a hidden last use"
A type with a `Drop` impl may read its references on the way out, so the loan stays live to the end of the scope. Lock guards and transaction handles behave this way, and it is why an explicit `drop(guard)` or an inner block fixes them.
:::

:::details "Why a Vec of references does not extend the loan"
`Vec<&String>` also has a destructor, yet it does not extend loans. The standard library promises (through an unstable attribute, `may_dangle`) that dropping a `Vec<T>` will not look behind any references held in `T`. So this compiles:

```rust filename="vecdrop.rs"
fn main() {
    let mut name = String::from("ada");
    let seen: Vec<&String> = vec![&name];
    name.push('!');
    println!("{name}");
    // `seen` is dropped here, but dropping a Vec<&T> never reads through the references
}
```
:::

:::section borrows inside borrows
:::

## Two-phase borrows

Consider `v.push(v.len())`. Evaluation order says the receiver comes first, so `&mut v` is taken, and then `v.len()` needs `&v` while that mutable loan exists. By the table, that is an error. It compiles anyway:

```rust filename="twophase.rs"
fn main() {
    let mut v = vec![1, 2, 3];
    v.push(v.len());
    println!("{v:?}");
}
```

It prints `[1, 2, 3, 3]`. The compiler splits certain mutable borrows in two. At the **reservation**, where the reference is created, the loan behaves like a shared one. At the **activation**, where the call actually happens, it becomes mutable. Reads in between are fine.

:::diagram "A two-phase borrow: shared until the call, mutable from then on"
<svg viewBox="0 0 640 208" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Reservation, then a read, then activation">
<defs><marker id="bck-two" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="24" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">v.push(v.len())</text>
<path d="M20 176 L620 176" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#bck-two)"/>
<text x="620" y="196" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11">evaluation order</text>
<rect x="30" y="60" width="170" height="58" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="115" y="84" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">1. reservation</text>
<text x="115" y="104" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">&amp;mut v created</text>
<rect x="235" y="60" width="170" height="58" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="320" y="84" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">2. read v.len()</text>
<text x="320" y="104" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">needs &amp;v</text>
<rect x="440" y="60" width="170" height="58" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="525" y="84" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">3. activation</text>
<text x="525" y="104" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">the call happens</text>
<path d="M200 89 L233 89" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#bck-two)"/>
<path d="M405 89 L438 89" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#bck-two)"/>
<rect x="30" y="132" width="375" height="26" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="217" y="150" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11">loan acts shared: reads are fine</text>
<rect x="440" y="132" width="170" height="26" rx="4" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="525" y="150" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11">loan is mutable</text>
</svg>
:::

This is narrow on purpose. The compiler development guide lists three cases, all implicit: the autoref of a method's `&mut` receiver, a mutable reborrow passed as a function argument, and the implicit borrow in an overloaded compound assignment. A `&mut` you type yourself is never two-phase:

:::accordion 1 "Where two-phase applies" "three implicit cases, nothing else" teal open
:::decision Autoref of a receiver
The &mut that a method call adds for you on the receiver.
:::
:::decision Reborrow as an argument
A mutable reborrow passed to a function.
:::
:::decision Compound assignment
The implicit borrow in an overloaded compound assignment such as += on your own types.
:::
:::decision Not your own &mut
A &mut you type yourself is never two-phase. It is mutable from the first moment.
:::
:::

```rust filename="explicit2.rs"
fn main() {
    let mut v = vec![1, 2, 3];
    Vec::push(&mut v, v.len());
}
```

```text
error[E0502]: cannot borrow `v` as immutable because it is also borrowed as mutable
 --> explicit2.rs:3:23
  |
3 |     Vec::push(&mut v, v.len());
  |     --------- ------  ^ immutable borrow occurs here
  |     |         |
  |     |         mutable borrow occurs here
  |     mutable borrow later used by call
```

It also only tolerates reads. `v.push({ v.push(0); 1 })` is still rejected, with E0499, because the inner call needs to mutate during the outer reservation.

## Reborrows

A reborrow is a loan of a place behind a reference: `&mut *r`. It suspends `r` for as long as the new reference is live, and hands `r` back afterwards. You use this constantly without writing it.

:::diagram "A reborrow suspends the original reference, then gives it back"
<svg viewBox="0 0 640 206" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="r is suspended while inner is live">
<defs><marker id="bck-re" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="54" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12">r = &amp;mut count</text>
<text x="20" y="114" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12">inner = &amp;mut *r</text>
<rect x="180" y="36" width="120" height="28" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="240" y="55" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11">r usable</text>
<rect x="300" y="36" width="180" height="28" rx="4" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="390" y="55" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">r suspended</text>
<rect x="480" y="36" width="140" height="28" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="550" y="55" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11">r handed back</text>
<rect x="300" y="96" width="180" height="28" rx="4" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="390" y="115" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11">inner live</text>
<path d="M300 66 L300 94" fill="none" stroke="var(--fnc)" stroke-width="1.5" marker-end="url(#bck-re)"/>
<path d="M480 94 L480 66" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#bck-re)"/>
<path d="M180 148 L620 148" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#bck-re)"/>
<text x="620" y="168" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11">time</text>
<text x="20" y="192" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">A reborrow is a loan of *r: r waits until the new reference dies.</text>
</svg>
:::

```rust filename="reborrow.rs" highlight="8,9"
fn bump(n: &mut u32) {
    *n += 1;
}

fn main() {
    let mut count = 0;
    let r = &mut count;
    bump(r); // implicit reborrow: bump(&mut *r)
    bump(r);
    let inner = &mut *r;
    *inner += 1;
    *r += 1;
    println!("{count}");
}
```

This prints `4`. `&mut u32` is not `Copy`, so if `bump(r)` moved `r`, the second call could not compile. The compiler inserts a reborrow because the parameter's type is known to be `&mut`.

Swap the last two writes, so `*r += 1` runs while `inner` is still needed, and you get `E0503: cannot use *r because it was mutably borrowed`. The loan is on `*r`, and `r` is frozen until `inner` dies.

The implicit reborrow depends on the compiler knowing the target is a reference. A generic parameter does not say so:

```rust filename="move_ref.rs" highlight="8"
fn keep<T>(value: T) -> T {
    value
}

fn main() {
    let mut count = 0;
    let r = &mut count;
    let s = keep(r); // T = &mut i32: r is moved, not reborrowed
    *s += 1;
    *r += 1;
    println!("{count}");
}
```

```text
error[E0382]: use of moved value: `r`
```

:::callout tip "Reborrow by hand"
The fix the compiler suggests is the right one: write `keep(&mut *r)`.
:::

:::section the hard case
:::

## The case it gets wrong: get-or-insert

Start with the version that works. When the function returns nothing, NLL handles conditional logic fine:

```rust filename="case2.rs"
use std::collections::HashMap;

fn process_or_default(map: &mut HashMap<u32, String>, key: u32) {
    match map.get_mut(&key) {
        Some(value) => value.push('!'),
        None => {
            map.insert(key, String::new());
        }
    }
}

fn main() {
    let mut map = HashMap::new();
    process_or_default(&mut map, 1);
    process_or_default(&mut map, 1);
    println!("{map:?}");
}
```

In the `None` arm, nothing holds a reference from `get_mut`, so the loan is dead and `insert` is fine. This is "problem case 2" in the NLL RFC, and NLL solved it.

Now return the reference. This is "problem case 3", conditional control flow across functions:

```rust filename="case3.rs" highlight="4,5,7"
use std::collections::HashMap;

fn get_default<'m>(map: &'m mut HashMap<u32, String>, key: u32) -> &'m mut String {
    match map.get_mut(&key) {
        Some(value) => value,
        None => {
            map.insert(key, String::new());
            map.get_mut(&key).unwrap()
        }
    }
}

fn main() {
    let mut map = HashMap::new();
    get_default(&mut map, 1).push('a');
    get_default(&mut map, 1).push('b');
    println!("{map:?}");
}
```

```text
error[E0499]: cannot borrow `*map` as mutable more than once at a time
  --> case3.rs:7:13
   |
 3 |   fn get_default<'m>(map: &'m mut HashMap<u32, String>, key: u32) -> &'m mut String {
   |                  -- lifetime `'m` defined here
 4 |       match map.get_mut(&key) {
   |       -     --- first mutable borrow occurs here
   |  _____|
   | |
 5 | |         Some(value) => value,
 6 | |         None => {
 7 | |             map.insert(key, String::new());
   | |             ^^^ second mutable borrow occurs here
...  |
10 | |     }
   | |_____- returning this value requires that `*map` is borrowed for `'m`
```

There is a second, matching error for line 8.

The last label is the important one. Because `value` is returned, the loan made by `get_mut` has to last for `'m`, which is chosen by the caller and extends past the end of this function. NLL represents that requirement as one set of program points for the whole function. It cannot say "the loan must outlive `'m` only if we took the `Some` path". So the loan is also considered live in the `None` arm.

Step through it. The requirement comes from one path, and the error is reported on the other.

:::diagram-sequence
:::step "One lookup, one loan. get_mut hands back a reference into the map."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Get or insert, step 1">
<defs><marker id="bck-goi1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="180" y="8" width="280" height="46" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="320" y="28" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">map.get_mut(&amp;key)</text>
<text x="320" y="45" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">creates loan L on *map</text>
<path d="M250 54 L160 92" fill="none" stroke="var(--line)" stroke-width="1.5" marker-end="url(#bck-goi1)"/>
<path d="M390 54 L480 92" fill="none" stroke="var(--line)" stroke-width="1.5" marker-end="url(#bck-goi1)"/>
<text x="176" y="70" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="11">Some</text>
<text x="464" y="70" text-anchor="start" fill="var(--fnc)" font-family="var(--mono)" font-size="11">None</text>
<rect x="20" y="96" width="280" height="84" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="160" y="118" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">Some arm: return value</text>
<text x="160" y="140" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">value may come back</text>
<rect x="20" y="188" width="280" height="22" rx="4" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="160" y="203" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">L not live here</text>
<rect x="340" y="96" width="280" height="84" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="480" y="118" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">None arm: insert(key)</text>
<text x="480" y="140" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">nothing returned yet</text>
<rect x="340" y="188" width="280" height="22" rx="4" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="480" y="203" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">L not live here</text>
<rect x="20" y="220" width="600" height="32" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="320" y="241" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">signature: &amp;'m mut map in, &amp;'m mut String out</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 310" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Get or insert, step 1">
<defs><marker id="bck-goi1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="46" y="8" width="280" height="48" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="186" y="28" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">map.get_mut(&amp;key)</text>
<text x="186" y="46" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">creates loan L on *map</text>
<path d="M140 58 L94 98" fill="none" stroke="var(--line)" stroke-width="1.5" marker-end="url(#bck-goi1)" />
<path d="M232 58 L278 98" fill="none" stroke="var(--line)" stroke-width="1.5" marker-end="url(#bck-goi1)" />
<text x="106" y="80" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="13">Some</text>
<text x="266" y="80" fill="var(--fnc)" font-family="var(--mono)" font-size="13">None</text>
<rect x="4" y="102" width="176" height="104" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="92" y="123" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">Some arm:</text>
<text x="92" y="141.9" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">return value</text>
<text x="92" y="169" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">value may come back</text>
<rect x="4" y="212" width="176" height="28" rx="4" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="92" y="230.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">L not live here</text>
<rect x="192" y="102" width="176" height="104" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="280" y="123" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">None arm:</text>
<text x="280" y="141.9" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">insert(key)</text>
<text x="280" y="169" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">nothing returned yet</text>
<rect x="192" y="212" width="176" height="28" rx="4" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="280" y="230.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">L not live here</text>
<rect x="4" y="254" width="364" height="46" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="186" y="272.1" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">signature: &amp;'m mut map</text>
<text x="186" y="290.9" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">in, &amp;'m mut String out</text>
</svg>
:::
:::step "Some path: the value is returned, so L has to last for 'm, which the caller chooses."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Get or insert, step 2">
<defs><marker id="bck-goi2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="180" y="8" width="280" height="46" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="320" y="28" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">map.get_mut(&amp;key)</text>
<text x="320" y="45" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">creates loan L on *map</text>
<path d="M250 54 L160 92" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#bck-goi2)"/>
<path d="M390 54 L480 92" fill="none" stroke="var(--line)" stroke-width="1.5" marker-end="url(#bck-goi2)"/>
<text x="176" y="70" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="11">Some</text>
<text x="464" y="70" text-anchor="start" fill="var(--fnc)" font-family="var(--mono)" font-size="11">None</text>
<rect x="20" y="96" width="280" height="84" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="160" y="118" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">Some arm: return value</text>
<text x="160" y="140" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">L must outlive 'm</text>
<text x="160" y="158" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">past the function end</text>
<rect x="20" y="188" width="280" height="22" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="160" y="203" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11">L live here</text>
<rect x="340" y="96" width="280" height="84" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="480" y="118" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">None arm: insert(key)</text>
<text x="480" y="140" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">not visited</text>
<rect x="340" y="188" width="280" height="22" rx="4" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="480" y="203" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">L not live here</text>
<rect x="20" y="220" width="600" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="320" y="241" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">so far so good: nothing conflicts on this path</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 310" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Get or insert, step 2">
<defs><marker id="bck-goi2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="46" y="8" width="280" height="48" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="186" y="28" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">map.get_mut(&amp;key)</text>
<text x="186" y="46" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">creates loan L on *map</text>
<path d="M140 58 L94 98" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#bck-goi2)" />
<path d="M232 58 L278 98" fill="none" stroke="var(--line)" stroke-width="1.5" marker-end="url(#bck-goi2)" />
<text x="106" y="80" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="13">Some</text>
<text x="266" y="80" fill="var(--fnc)" font-family="var(--mono)" font-size="13">None</text>
<rect x="4" y="102" width="176" height="104" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="92" y="123" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">Some arm:</text>
<text x="92" y="141.9" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">return value</text>
<text x="92" y="169" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">L must outlive 'm</text>
<text x="92" y="189" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">past the function end</text>
<rect x="4" y="212" width="176" height="28" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="92" y="230.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">L live here</text>
<rect x="192" y="102" width="176" height="104" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="280" y="123" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">None arm:</text>
<text x="280" y="141.9" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">insert(key)</text>
<text x="280" y="169" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">not visited</text>
<rect x="192" y="212" width="176" height="28" rx="4" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="280" y="230.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">L not live here</text>
<rect x="4" y="254" width="364" height="46" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="186" y="272.1" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">so far so good: nothing</text>
<text x="186" y="290.9" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">conflicts on this path</text>
</svg>
:::
:::step "None path: no reference from get_mut exists. By hand, L is dead here and insert is safe."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Get or insert, step 3">
<defs><marker id="bck-goi3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="180" y="8" width="280" height="46" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="320" y="28" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">map.get_mut(&amp;key)</text>
<text x="320" y="45" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">creates loan L on *map</text>
<path d="M250 54 L160 92" fill="none" stroke="var(--line)" stroke-width="1.5" marker-end="url(#bck-goi3)"/>
<path d="M390 54 L480 92" fill="none" stroke="var(--fnc)" stroke-width="1.5" marker-end="url(#bck-goi3)"/>
<text x="176" y="70" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="11">Some</text>
<text x="464" y="70" text-anchor="start" fill="var(--fnc)" font-family="var(--mono)" font-size="11">None</text>
<rect x="20" y="96" width="280" height="84" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="160" y="118" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">Some arm: return value</text>
<text x="160" y="140" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">not visited</text>
<rect x="20" y="188" width="280" height="22" rx="4" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="160" y="203" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">L not live here</text>
<rect x="340" y="96" width="280" height="84" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="480" y="118" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">None arm: insert(key)</text>
<text x="480" y="140" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">holds no reference</text>
<text x="480" y="158" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">needs *map mutably</text>
<rect x="340" y="188" width="280" height="22" rx="4" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="480" y="203" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">L not live here</text>
<rect x="20" y="220" width="600" height="32" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="320" y="241" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">by hand: memory safe</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 310" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Get or insert, step 3">
<defs><marker id="bck-goi3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="46" y="8" width="280" height="48" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="186" y="28" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">map.get_mut(&amp;key)</text>
<text x="186" y="46" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">creates loan L on *map</text>
<path d="M140 58 L94 98" fill="none" stroke="var(--line)" stroke-width="1.5" marker-end="url(#bck-goi3)" />
<path d="M232 58 L278 98" fill="none" stroke="var(--fnc)" stroke-width="1.5" marker-end="url(#bck-goi3)" />
<text x="106" y="80" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="13">Some</text>
<text x="266" y="80" fill="var(--fnc)" font-family="var(--mono)" font-size="13">None</text>
<rect x="4" y="102" width="176" height="104" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="92" y="123" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">Some arm:</text>
<text x="92" y="141.9" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">return value</text>
<text x="92" y="169" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">not visited</text>
<rect x="4" y="212" width="176" height="28" rx="4" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="92" y="230.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">L not live here</text>
<rect x="192" y="102" width="176" height="104" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="280" y="123" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">None arm:</text>
<text x="280" y="141.9" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">insert(key)</text>
<text x="280" y="169" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">holds no reference</text>
<text x="280" y="189" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">needs *map mutably</text>
<rect x="192" y="212" width="176" height="28" rx="4" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="280" y="230.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">L not live here</text>
<rect x="4" y="254" width="364" height="46" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="186" y="281.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="14" font-weight="600">by hand: memory safe</text>
</svg>
:::
:::step "NLL keeps one set of program points for the whole function, so the return requirement leaks into the None arm."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Get or insert, step 4">
<defs><marker id="bck-goi4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="180" y="8" width="280" height="46" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="320" y="28" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">map.get_mut(&amp;key)</text>
<text x="320" y="45" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">creates loan L on *map</text>
<path d="M250 54 L160 92" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#bck-goi4)"/>
<path d="M390 54 L480 92" fill="none" stroke="var(--fnc)" stroke-width="1.5" marker-end="url(#bck-goi4)"/>
<text x="176" y="70" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="11">Some</text>
<text x="464" y="70" text-anchor="start" fill="var(--fnc)" font-family="var(--mono)" font-size="11">None</text>
<rect x="20" y="96" width="280" height="84" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="160" y="118" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">Some arm: return value</text>
<text x="160" y="140" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">source of the</text>
<text x="160" y="158" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">'m requirement</text>
<rect x="20" y="188" width="280" height="22" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="160" y="203" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11">L live here</text>
<rect x="340" y="96" width="280" height="84" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="480" y="118" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">None arm: insert(key)</text>
<text x="480" y="140" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">insert clashes with L</text>
<text x="480" y="158" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">error: E0499</text>
<rect x="340" y="188" width="280" height="22" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="480" y="203" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11">L live here</text>
<rect x="20" y="220" width="600" height="32" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="320" y="241" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">NLL (stable 1.100.1): rejected</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 310" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Get or insert, step 4">
<defs><marker id="bck-goi4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="46" y="8" width="280" height="48" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="186" y="28" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">map.get_mut(&amp;key)</text>
<text x="186" y="46" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">creates loan L on *map</text>
<path d="M140 58 L94 98" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#bck-goi4)" />
<path d="M232 58 L278 98" fill="none" stroke="var(--fnc)" stroke-width="1.5" marker-end="url(#bck-goi4)" />
<text x="106" y="80" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="13">Some</text>
<text x="266" y="80" fill="var(--fnc)" font-family="var(--mono)" font-size="13">None</text>
<rect x="4" y="102" width="176" height="104" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="92" y="123" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">Some arm:</text>
<text x="92" y="141.9" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">return value</text>
<text x="92" y="169" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">source of the</text>
<text x="92" y="189" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">'m requirement</text>
<rect x="4" y="212" width="176" height="28" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="92" y="230.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">L live here</text>
<rect x="192" y="102" width="176" height="104" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="280" y="123" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">None arm:</text>
<text x="280" y="141.9" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">insert(key)</text>
<text x="280" y="169" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">insert clashes with L</text>
<text x="280" y="189" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">error: E0499</text>
<rect x="192" y="212" width="176" height="28" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="280" y="230.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">L live here</text>
<rect x="4" y="254" width="364" height="46" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="186" y="281.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="14" font-weight="600">NLL (stable 1.100.1): rejected</text>
</svg>
:::
:::step "Polonius Alpha makes outlives relationships flow-sensitive: L lasts only on the path that returns it."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Get or insert, step 5">
<defs><marker id="bck-goi5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="180" y="8" width="280" height="46" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="320" y="28" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">map.get_mut(&amp;key)</text>
<text x="320" y="45" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">creates loan L on *map</text>
<path d="M250 54 L160 92" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#bck-goi5)"/>
<path d="M390 54 L480 92" fill="none" stroke="var(--fnc)" stroke-width="1.5" marker-end="url(#bck-goi5)"/>
<text x="176" y="70" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="11">Some</text>
<text x="464" y="70" text-anchor="start" fill="var(--fnc)" font-family="var(--mono)" font-size="11">None</text>
<rect x="20" y="96" width="280" height="84" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="160" y="118" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">Some arm: return value</text>
<text x="160" y="140" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">L lasts for 'm</text>
<text x="160" y="158" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">on this path only</text>
<rect x="20" y="188" width="280" height="22" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="160" y="203" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11">L live here</text>
<rect x="340" y="96" width="280" height="84" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="480" y="118" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">None arm: insert(key)</text>
<text x="480" y="140" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">L is dead</text>
<text x="480" y="158" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">insert is allowed</text>
<rect x="340" y="188" width="280" height="22" rx="4" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="480" y="203" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">L not live here</text>
<rect x="20" y="220" width="600" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="320" y="241" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Polonius Alpha (nightly): accepted</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 310" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Get or insert, step 5">
<defs><marker id="bck-goi5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="46" y="8" width="280" height="48" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="186" y="28" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">map.get_mut(&amp;key)</text>
<text x="186" y="46" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">creates loan L on *map</text>
<path d="M140 58 L94 98" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#bck-goi5)" />
<path d="M232 58 L278 98" fill="none" stroke="var(--fnc)" stroke-width="1.5" marker-end="url(#bck-goi5)" />
<text x="106" y="80" text-anchor="end" fill="var(--acc)" font-family="var(--mono)" font-size="13">Some</text>
<text x="266" y="80" fill="var(--fnc)" font-family="var(--mono)" font-size="13">None</text>
<rect x="4" y="102" width="176" height="104" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="92" y="123" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">Some arm:</text>
<text x="92" y="141.9" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">return value</text>
<text x="92" y="169" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">L lasts for 'm</text>
<text x="92" y="189" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">on this path only</text>
<rect x="4" y="212" width="176" height="28" rx="4" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<text x="92" y="230.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">L live here</text>
<rect x="192" y="102" width="176" height="104" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="280" y="123" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">None arm:</text>
<text x="280" y="141.9" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="14" font-weight="600">insert(key)</text>
<text x="280" y="169" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">L is dead</text>
<text x="280" y="189" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">insert is allowed</text>
<rect x="192" y="212" width="176" height="28" rx="4" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="280" y="230.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">L not live here</text>
<rect x="4" y="254" width="364" height="46" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="186" y="281.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="14" font-weight="600">Polonius Alpha (nightly): accepted</text>
</svg>
:::
:::

The same two paths as a flowchart:

:::mermaid
flowchart TD
    A["get_mut(&key): creates loan L on *map"] --> B{"Some or None?"}
    B -->|Some| C["return value: L must last for 'm"]
    B -->|None| D["insert: needs *map mutably, nothing holds L"]
    D --> E["get_mut again and return"]
    C -.->|"NLL applies this requirement here too"| D
:::

### Working around it today

All the workarounds do the same thing: they stop a borrow that might be returned from existing on the path that mutates. The usual three are:

:::tabs
:::tab "contains then get"
:::concept rust "Check, insert, fetch"
Ask contains_key first, insert if it is missing, then get_mut. No returned borrow exists while the map is mutated.
:::
:::concept perf "Cost"
Three hashes on a miss, two on a hit.
:::
:::
:::tab "early return"
:::concept rust "Return inside the branch"
If the key is there, return get_mut at once. Otherwise fall through to entry.
:::
:::concept perf "Cost"
Two hashes on a miss, two on a hit.
:::
:::
:::tab "entry"
:::concept rust "One loan travels"
entry borrows the map once and the Entry carries that borrow. It takes the key by value.
:::
:::concept perf "Cost"
One hash on a miss, one on a hit. With a String key, cloning it allocates on every call.
:::
:::
:::

```rust filename="lookups.rs (excerpt)"
fn contains_then_get<'m>(map: &'m mut Map, key: &Key) -> &'m mut Vec<u32> {
    if !map.contains_key(key) {
        map.insert(key.clone(), Vec::new());
    }
    map.get_mut(key).expect("inserted above")
}

fn early_return<'m>(map: &'m mut Map, key: &Key) -> &'m mut Vec<u32> {
    if map.contains_key(key) {
        return map.get_mut(key).expect("just checked");
    }
    map.entry(key.clone()).or_default()
}

fn entry<'m>(map: &'m mut Map, key: &Key) -> &'m mut Vec<u32> {
    map.entry(key.clone()).or_default()
}
```

The costs differ, and I wanted numbers that do not depend on a stopwatch. So the key type counts how often it gets hashed.

:::details "The complete program that produced the counts"
```rust filename="lookups.rs"
use std::cell::Cell;
use std::collections::HashMap;
use std::hash::{Hash, Hasher};

thread_local!(static HASHES: Cell<u32> = const { Cell::new(0) });

/// A key that counts how often the map hashes it.
#[derive(Clone, PartialEq, Eq)]
struct Key(String);

impl Hash for Key {
    fn hash<H: Hasher>(&self, state: &mut H) {
        HASHES.set(HASHES.get() + 1);
        self.0.hash(state);
    }
}

type Map = HashMap<Key, Vec<u32>>;

fn contains_then_get<'m>(map: &'m mut Map, key: &Key) -> &'m mut Vec<u32> {
    if !map.contains_key(key) {
        map.insert(key.clone(), Vec::new());
    }
    map.get_mut(key).expect("inserted above")
}

fn early_return<'m>(map: &'m mut Map, key: &Key) -> &'m mut Vec<u32> {
    if map.contains_key(key) {
        return map.get_mut(key).expect("just checked");
    }
    map.entry(key.clone()).or_default()
}

fn entry<'m>(map: &'m mut Map, key: &Key) -> &'m mut Vec<u32> {
    map.entry(key.clone()).or_default()
}

type Lookup = for<'m> fn(&'m mut Map, &Key) -> &'m mut Vec<u32>;

fn count(lookup: Lookup, map: &mut Map, key: &Key) -> u32 {
    HASHES.set(0);
    lookup(map, key).push(1);
    HASHES.get()
}

fn main() {
    let strategies: [(&str, Lookup); 3] = [
        ("contains_key + get_mut", contains_then_get),
        ("early return", early_return),
        ("entry", entry),
    ];
    for (name, lookup) in strategies {
        // Spare capacity, so no resize adds hashes of its own. One other entry, because
        // std skips hashing altogether when it looks something up in an empty map.
        let mut map = Map::with_capacity(16);
        map.insert(Key("linus".into()), Vec::new());
        let key = Key("ada".into());
        let miss = count(lookup, &mut map, &key);
        let hit = count(lookup, &mut map, &key);
        println!("{name:<24} miss={miss} hit={hit}");
    }
}
```
:::

```text
contains_key + get_mut   miss=3 hit=2
early return             miss=2 hit=2
entry                    miss=1 hit=1
```

:::now-progress
# hashes on a miss, relative to the worst
contains_key + get_mut (3) | 100 | warn
early return (2) | 67 | purple
entry (1) | 33 | acc
:::

`entry` wins on hashing, but look at its argument: it takes the key by value. With a `String` key, `map.entry(key.clone())` allocates on every call, including hits, which may well cost more than a second hash.

:::callout success "My rule"
If the key is `Copy` or I already own it, use `entry`. If I only have a borrowed key and hits dominate, check first with the borrowed form and clone only on the miss path.
:::

Note that `entry` is not a loophole in the checker. It is one mutable loan of the map that travels inside the returned `Entry`, so there is never a second one to conflict with.

The shape also turns up with shared results. `if let Some(v) = map.get(&key) { return v; }` followed by `map.insert(..)` is rejected with E0502 for the same reason, when the function returns that reference. And it turns up in loops, where a borrow returned on a later iteration blocks mutation on this one:

```rust filename="lending.rs"
fn first_long<'v>(words: &'v mut Vec<String>) -> &'v mut String {
    loop {
        let last = words.last_mut().expect("no word is long enough");
        if last.len() > 3 {
            return last;
        }
        words.pop();
    }
}

fn main() {
    let mut words = vec!["borrow".to_string(), "ox".to_string()];
    first_long(&mut words).push('!');
    println!("{words:?}");
}
```

Stable reports that `*words` "was mutably borrowed here in the previous iteration of the loop". It is not a real conflict: if we get as far as `pop`, we did not return `last`.

:::section what comes next
:::

## Where Polonius stands

Polonius is the long-running project to make the checker ask about loans per path. The version heading for release is **Polonius Alpha**. It makes the outlives relationships between lifetimes flow-sensitive, which is exactly what problem case 3 lacks.

:::timeline
2026 | Accepted on nightly | rustc 1.103.0-nightly of 21 December accepts case3.rs. Stable and beta still reject it. | flag | current
2026 | Alpha on by default | Enabled on nightly from nightly-2026-08-06. | chip
2021 | Precise closure capture | The 2021 edition lets closures capture places rather than whole variables. | layers
2018 | Non-lexical lifetimes | NLL arrives with the 2018 edition: a borrow ends at its last use, not at the end of a scope. | clock
:::

The status as I checked it on 22 December 2026:

- It has been **on by default on nightly** since `nightly-2026-08-06`.
- It is **not in stable**. `rustc 1.100.1` rejects `case3.rs`, and so does the `1.102.0-beta.1` build dated 21 December.
- `rustc 1.103.0-nightly (2026-12-21)` accepts it and prints `{1: "ab"}`.
- The August announcement said the team aimed to stabilize before the end of 2026. I found no release that includes it, and the draft release notes for 1.101 do not mention it.

On nightly you can switch between the checkers with `-Zpolonius=off` (NLL), `=next` (Alpha) and `=legacy` (the original formulation, too slow to ship). I ran three of the rejected programs all three ways:

:::cards
:::card blue "NLL" "flag: -Zpolonius=off"
- stable today
One set of program points per lifetime requirement.
:::
:::card green "Polonius Alpha" "flag: -Zpolonius=next"
- nightly default
- heading for release
Flow-sensitive outlives relationships.
:::
:::card purple "Legacy" "flag: -Zpolonius=legacy"
- experiment
- too slow to ship
The original formulation, which accepts the most.
:::
:::

:::matrix
| Program | NLL (`off`) | Alpha (`next`) | `legacy` |
|---|---|---|---|
| `case3.rs`, get-or-insert | rejected | accepted | accepted |
| `lending.rs`, return from a loop | rejected | accepted | accepted |
| `skip_small`, below | rejected | rejected | accepted |
:::

So Alpha is not the whole of Polonius. This one walks a linked list and returns the link where it stopped:

```rust filename="cond.rs" highlight="9,11"
struct Node {
    value: u32,
    next: Option<Box<Node>>,
}

/// Advances a cursor past small values and returns the link where it stopped.
fn skip_small(list: &mut Option<Box<Node>>) -> &mut Option<Box<Node>> {
    let mut cursor = list;
    while let Some(node) = cursor {
        if node.value < 10 {
            cursor = &mut node.next;
        } else {
            break;
        }
    }
    cursor
}

fn main() {
    let mut list = Some(Box::new(Node { value: 1, next: None }));
    *skip_small(&mut list) = Some(Box::new(Node { value: 20, next: None }));
    println!("{}", list.unwrap().next.unwrap().value);
}
```

Both NLL and Alpha report E0499 at the final `cursor`. The rewrite that works on stable looks with a shared borrow that ends at the condition, and only then takes the mutable step:

```rust filename="skip_ok.rs (function only)" highlight="2,3"
fn skip_small(mut cursor: &mut Option<Box<Node>>) -> &mut Option<Box<Node>> {
    while cursor.as_ref().is_some_and(|node| node.value < 10) {
        cursor = &mut cursor.as_mut().expect("checked by the loop condition").next;
    }
    cursor
}
```

:::callout info "What no version of the checker does"
None of these analyses looks at runtime values or into function bodies. Polonius will not learn that `scores[0]` and `scores[1]` differ, or that your getter only reads one field. Those are fixed by how you write the code.
:::

:::callout warn "The price of precision"
Polonius also has a cost. The announcement says Alpha does equal or more work than NLL, with few significant regressions across the top 10,000 crates, and a worst case seen elsewhere of a 2x to 3x slowdown on crates with many borrows. Soundness bugs were also filed against it during the nightly period, which is what the period is for.
:::

:::section field guide
:::

## Idioms that satisfy the checker

:::accordion 2 "Four moves that work" "change the code, not the checker" green open
:::decision Borrow fields
Claim only what you use, so the checker sees separate places.
:::
:::decision Ask the library for two
split_at_mut and get_disjoint_mut promise disjointness and check it at run time.
:::
:::decision Keep an index
A number creates no loan. You take over the job of keeping it valid.
:::
:::decision Take it out
mem::take gives you an owned value and leaves a default behind until you restore it.
:::
:::

### Borrow fields, not the struct

The most common error in real code is calling a `&mut self` method while iterating one of `self`'s fields.

```rust filename="self_method.rs" highlight="14"
struct Scheduler {
    queue: Vec<String>,
    done: u32,
}

impl Scheduler {
    fn record(&mut self, job: &str) {
        println!("ran {job}");
        self.done += 1;
    }

    fn run(&mut self) {
        for job in &self.queue {
            self.record(job);
        }
    }
}

fn main() {
    let mut s = Scheduler { queue: vec!["a".into(), "b".into()], done: 0 };
    s.run();
    println!("{}", s.done);
}
```

This is E0502. `record` claims all of `self`, including the `queue` being iterated, and for all the checker knows it could clear it. Narrow the claim:

```rust filename="split.rs" highlight="14,16"
struct Scheduler {
    queue: Vec<String>,
    done: u32,
}

fn record(done: &mut u32, job: &str) {
    println!("ran {job}");
    *done += 1;
}

impl Scheduler {
    fn run(&mut self) {
        // Destructuring gives each field its own reference; the checker sees two places.
        let Scheduler { queue, done } = self;
        for job in queue.iter() {
            record(done, job);
        }
    }
}

fn main() {
    let mut s = Scheduler { queue: vec!["a".into(), "b".into()], done: 0 };
    s.run();
    println!("{}", s.done);
}
```

When `record` needs several fields, group them into their own struct and put the method there. The error was pointing at a design fact: the queue and the counters are separate things.

### Split slices and maps with the library

For two elements of one collection, the standard library offers functions whose signatures promise disjointness. They check it at run time.

```rust filename="disjoint.rs"
use std::collections::HashMap;

fn main() {
    let mut v = vec![10, 20, 30, 40];
    let (left, right) = v.split_at_mut(2);
    left[0] += right[1];
    println!("{v:?}");

    let [a, b] = v.get_disjoint_mut([0, 3]).expect("distinct, in bounds");
    std::mem::swap(a, b);
    println!("{v:?}");
    println!("{:?}", v.get_disjoint_mut([1, 1]));

    let mut balances = HashMap::from([("ada", 50), ("bob", 5)]);
    let [from, to] = balances.get_disjoint_mut(["ada", "bob"]);
    if let (Some(from), Some(to)) = (from, to) {
        *from -= 20;
        *to += 20;
    }
    println!("ada={} bob={}", balances["ada"], balances["bob"]);
}
```

```text
[50, 20, 30, 40]
[40, 20, 30, 50]
Err(OverlappingIndices)
ada=30 bob=25
```

Mind the difference: the slice method returns an error for overlapping indices, while the `HashMap` method panics on duplicate keys.

### Keep an index, not a reference

A position is a plain number. It creates no loan, so it can be stored and passed around freely, and the borrow happens only at the moment of use.

```rust filename="idx_case3.rs"
#[derive(Default)]
struct Interner {
    names: Vec<String>,
}

impl Interner {
    /// Get-or-insert that hands back a position, so no borrow outlives the call.
    fn intern(&mut self, name: &str) -> usize {
        if let Some(i) = self.names.iter().position(|n| n == name) {
            return i;
        }
        self.names.push(name.to_owned());
        self.names.len() - 1
    }
}

fn main() {
    let mut table = Interner::default();
    let a = table.intern("ada");
    let b = table.intern("linus");
    let again = table.intern("ada");
    println!("{a} {b} {again} {}", table.names[b]);
}
```

(The linear search keeps the example short. A real interner would keep a map from name to index.)

The price is that the compiler no longer protects the link. Remove an element and the index can quietly mean something else:

```rust filename="indices.rs" highlight="21"
#[derive(Debug)]
struct Node {
    name: &'static str,
    edges: Vec<usize>,
}

fn main() {
    let mut nodes = vec![
        Node { name: "a", edges: vec![] },
        Node { name: "b", edges: vec![] },
        Node { name: "c", edges: vec![] },
    ];
    // A cycle a -> b -> c -> a, with no references stored anywhere.
    for from in 0..nodes.len() {
        let to = (from + 1) % nodes.len();
        nodes[from].edges.push(to);
    }
    let target = nodes[0].edges[0];
    println!("a points to {}", nodes[target].name);

    nodes.swap_remove(1); // "c" moves into slot 1
    println!("a points to {}", nodes[target].name);
}
```

It prints `a points to b` and then `a points to c`, with no error and no panic. If elements are removed, use tombstones or generation-checked handles. I walk through an index-based structure in more detail in [the LRU cache post](/writing/lru-cache-arena-not-rc-refcell).

### Move it out with `mem::take`

`std::mem::take` swaps a `Default` value into a field and gives you the old one by value. An owned local is not borrowed from `self`, so `self` is free again.

It is easy to get wrong, because while the value is out, the field is empty and other code can see that.

```rust filename="take.rs" highlight="15,19"
struct Scheduler {
    queue: Vec<String>,
    done: u32,
}

impl Scheduler {
    fn record(&mut self, job: &str) {
        self.done += 1;
        if job == "a" {
            self.queue.push("follow-up".into()); // lands in the temporary empty Vec
        }
    }

    fn run(&mut self) {
        let queue = std::mem::take(&mut self.queue);
        for job in &queue {
            self.record(job);
        }
        self.queue = queue; // drops whatever `record` pushed
    }
}

fn main() {
    let mut s = Scheduler { queue: vec!["a".into(), "b".into()], done: 0 };
    s.run();
    println!("done={} queue={:?}", s.done, s.queue);
}
```

It prints `done=2 queue=["a", "b"]`. The follow-up job is gone. The borrow checker is satisfied, because nothing about this is a memory error. An early `return` or `?` between the take and the restore loses the queue in the same way.

:::diagram "The window that mem::take opens"
<svg viewBox="0 0 640 220" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="A job pushed during the loop is lost on restore">
<defs><marker id="bck-take" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="16" y="12" width="188" height="168" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="110" y="34" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">before take</text>
<text x="30" y="60" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">self.queue</text>
<rect x="30" y="68" width="160" height="34" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="110" y="90" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">[&quot;a&quot;,&quot;b&quot;]</text>
<text x="30" y="128" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">local queue</text>
<rect x="30" y="136" width="160" height="30" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="110" y="156" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11">nothing yet</text>
<path d="M204 96 L226 96" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#bck-take)"/>
<rect x="226" y="12" width="188" height="168" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="320" y="34" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">during the loop</text>
<text x="240" y="60" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">self.queue</text>
<rect x="240" y="68" width="160" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="320" y="90" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">[&quot;follow-up&quot;]</text>
<text x="240" y="128" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">local queue</text>
<rect x="240" y="136" width="160" height="30" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="320" y="156" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11">[&quot;a&quot;,&quot;b&quot;]</text>
<path d="M414 96 L436 96" fill="none" stroke="var(--dim)" stroke-width="1.5" marker-end="url(#bck-take)"/>
<rect x="436" y="12" width="188" height="168" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="530" y="34" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">after restore</text>
<text x="450" y="60" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">self.queue</text>
<rect x="450" y="68" width="160" height="34" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="530" y="90" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">[&quot;a&quot;,&quot;b&quot;]</text>
<text x="450" y="128" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11">local queue</text>
<rect x="450" y="136" width="160" height="30" rx="8" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="530" y="156" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11">moved back</text>
<text x="320" y="206" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11">The restore overwrites self.queue: the follow-up job is dropped.</text>
</svg>
:::

:::callout danger "Silent data loss"
No error, no panic, no warning. Whatever lands in the temporary empty value is thrown away on restore.
:::

If the items are consumed, do not put them back at all:

```rust filename="takefix.rs (method only)"
    fn run(&mut self) {
        // One batch at a time: whatever `record` queues is picked up by the next turn.
        while !self.queue.is_empty() {
            for job in std::mem::take(&mut self.queue) {
                self.record(&job);
            }
        }
    }
```

With the same `record`, this ends with `done=3 queue=[]`.

:::callout warn "Think twice about cloning to silence an error"
A `.clone()` is fine when you want an independent snapshot. It is a bug when you then mutate the clone and expect the original to change. Ask which of the two you meant.
:::

:::section decide
:::

## What I reach for, in order

When the checker complains, I find the three labels first: where the loan starts, what conflicts, and what keeps it alive. Then:

:::mermaid
flowchart TD
    A["borrow error"] --> B["find the three labels"]
    B --> C{"is the later use just in the wrong order?"}
    C -->|yes| D["reorder, or copy the value out"]
    C -->|no| E{"what holds the loan?"}
    E -->|"a guard or Drop type"| F["inner block or drop()"]
    E -->|"a method on self"| G["split fields or the struct"]
    E -->|"a lookup in a map"| H["entry, or check then insert"]
    E -->|"a collection"| I["split_at_mut, get_disjoint_mut, indices"]
:::

:::matrix
| Situation | First choice | What it costs |
|---|---|---|
| The last use is just in the wrong order | Reorder, or copy the small value out | Nothing |
| A guard or `Drop` type holds on | Inner block or `drop()` | Nothing |
| A method claims too much of `self` | Split fields or split the struct | A refactor, usually a good one |
| Get-or-insert | `entry`, or check then insert | A key clone, or an extra hash |
| Two elements of one collection | `split_at_mut`, `get_disjoint_mut` | A run-time check |
| Graphs, back-references, long-lived handles | Indices | You own validity |
| Consume a field while mutating `self` | `mem::take` | A window where the field is empty |
:::

I reach for `Rc<RefCell<T>>` only when ownership really is shared. It does not remove the rule. It moves the check to run time, where a violation is a panic or an `Err` instead of a compile error. I avoid `unsafe` for any of this: a raw pointer that dodges problem case 3 is easy to write and easy to get wrong later, when a safe version costs one hash lookup.

:::stack
entry | get-or-insert with one loan
split_at_mut | two halves of one slice
get_disjoint_mut | several elements, checked at run time
mem::take | move a field out, leave a default
drop() | end a guard early
Rc<RefCell<T>> | shared ownership, checked at run time
:::

## Takeaways

:::icon-cards accent
shield | One question | At every access: does a live loan of an overlapping place conflict with it?
layers | Places | Fields are distinct. Indices are not. Function signatures hide which fields are used.
clock | Liveness | A loan lives as long as something may still use the reference, including a Drop impl.
terminal | Two-phase | Covers implicit &mut only, and only allows reads in between.
flag | Problem case 3 | Returning a borrow from one branch makes NLL hold it on all of them. Polonius Alpha fixes the common form and is still nightly-only as of December 2026.
star | Trade-offs | Indices and mem::take satisfy the checker by giving up a guarantee. Know which one.
:::

:::quote
The errors stop being surprising once you can say which memory, and for how long.
:::

## Further reading

- [RFC 2094: non-lexical lifetimes](https://rust-lang.github.io/rfcs/2094-nll.html), including the numbered problem cases.
- [Two-phase borrows](https://rustc-dev-guide.rust-lang.org/borrow-check/two-phase-borrows.html), in the compiler development guide.
- [Enabling Polonius Alpha on nightly](https://blog.rust-lang.org/2026/08/04/enabling-polonius-alpha-on-nightly/), the Rust blog, August 2026.
- [Project goal: stabilize and model Polonius Alpha](https://goals.rust-lang.org/2026/polonius.html).
- [Tracking issue for Polonius Alpha](https://github.com/rust-lang/rust/issues/160456).
- [Splitting borrows](https://doc.rust-lang.org/nomicon/borrow-splitting.html), in the Rustonomicon.
