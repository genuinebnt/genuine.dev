:::meta-pills
Topic | async Rust
Type | Pin<P>
Marker | Unpin
Hazard | dangling self-pointer
:::

`Pin` is the type that makes people bounce off async Rust. It's not ceremony for
its own sake — it's how the language keeps **self-referential structs** (most async
state machines) from moving in memory while pointers inside them still point inward.

To see why anyone would need such a type, start with something Rust does constantly
and silently: it moves values. Passing a struct to a function, returning it, pushing it
into a `Vec`, swapping two variables: each of these copies the bytes to a new place and
forgets the old one. There is no move constructor and no hook. For almost every type
this is wonderful. For a type that holds a pointer to itself it is a disaster.

:::callout info "A move is a byte copy"
Rust never runs your code when a value moves. So a value cannot fix up its own internal pointers afterwards.
:::

:::section the hazard
:::

## The problem

```rust filename="self-ref.rs" highlight="2-3"
struct Bad {
    slice: [u8; 4],
    ptr: *const u8, // would point into slice if we built it wrong
}
```

If `Bad` moved, `ptr` would dangle. Async futures often embed pointers into their
own stack frame — same issue, bigger scale.

Watch the addresses. The numbers are made up to keep the picture readable; the
behaviour is not.

:::diagram-sequence
:::step "A value holds its own data plus a pointer to that data. So far the pointer is correct."
<svg viewBox="0 0 640 226" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Self pointer before a move">
<defs><marker id="rps-s1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="320" y="22" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">before any move</text>
<rect x="20" y="36" width="250" height="128" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="32" y="56" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">value</text>
<text x="258" y="56" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">@ 0x1000</text>
<rect x="36" y="70" width="218" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="145.0" y="91.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">slice: [1, 2, 3, 4]</text>
<rect x="36" y="116" width="218" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="145.0" y="137.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">ptr: 0x1000</text>
<path d="M254 133 C268 133 268 87 258 87" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#rps-s1)"/>
<rect x="360" y="36" width="250" height="128" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="485" y="104" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">unused memory</text>
<rect x="10" y="186" width="620" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="320" y="205" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">ptr points inside the same value</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 394" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Self pointer before a move">
<defs><marker id="rps-s1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="186" y="16" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">before any move</text>
<rect x="4" y="28" width="364" height="128" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="16" y="50" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">value</text>
<text x="332" y="50" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">@ 0x1000</text>
<rect x="16" y="62" width="300" height="36" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="166" y="84.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">slice: [1, 2, 3, 4]</text>
<rect x="16" y="108" width="300" height="36" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="166" y="130.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">ptr: 0x1000</text>
<path d="M316 126 L330 126 Q338 126 338 118 L338 88 Q338 80 330 80 L319 80" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#rps-s1)" />
<rect x="4" y="194" width="364" height="128" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="186" y="264" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">unused memory</text>
<rect x="4" y="340" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="186" y="366.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">ptr points inside the same value</text>
</svg>
:::
:::step "Move it. Rust copies the bytes, pointer included, and nothing updates the pointer."
<svg viewBox="0 0 640 226" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="After the move the pointer is stale">
<defs><marker id="rps-s2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="320" y="22" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">let moved = value;</text>
<rect x="20" y="36" width="250" height="128" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="32" y="56" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">old place</text>
<text x="258" y="56" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">@ 0x1000</text>
<rect x="36" y="70" width="218" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="145.0" y="91.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">slice: [1, 2, 3, 4]</text>
<rect x="36" y="116" width="218" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="145.0" y="137.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">ptr: 0x1000</text>
<rect x="360" y="36" width="250" height="128" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="372" y="56" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">moved</text>
<text x="598" y="56" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">@ 0x2000</text>
<rect x="376" y="70" width="218" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="485.0" y="91.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">slice: [1, 2, 3, 4]</text>
<rect x="376" y="116" width="218" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="485.0" y="137.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">ptr: 0x1000</text>
<path d="M272 60 L356 60" fill="none" stroke="var(--dim)" stroke-width="1.6" marker-end="url(#rps-s2)"/>
<text x="314" y="50" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">copy</text>
<path d="M376 133 C310 133 310 87 254 87" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#rps-s2)"/>
<rect x="10" y="186" width="620" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="320" y="205" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">the copy still points at the old address</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 394" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="After the move the pointer is stale">
<defs><marker id="rps-s2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="186" y="16" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">let moved = value;</text>
<rect x="4" y="28" width="364" height="128" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="16" y="50" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">old place</text>
<text x="332" y="50" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">@ 0x1000</text>
<rect x="16" y="62" width="300" height="36" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="166" y="84.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">slice: [1, 2, 3, 4]</text>
<rect x="16" y="108" width="300" height="36" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="166" y="130.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">ptr: 0x1000</text>
<rect x="4" y="194" width="364" height="128" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="16" y="216" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">moved</text>
<text x="332" y="216" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">@ 0x2000</text>
<rect x="16" y="228" width="300" height="36" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="166" y="250.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">slice: [1, 2, 3, 4]</text>
<rect x="16" y="274" width="300" height="36" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="166" y="296.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">ptr: 0x1000</text>
<path d="M186 156 L186 191" fill="none" stroke="var(--dim)" stroke-width="1.6" marker-end="url(#rps-s2)" />
<text x="196" y="177" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">copy</text>
<path d="M316 292 L334 292 Q342 292 342 284 L342 88 Q342 80 334 80 L319 80" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#rps-s2)" />
<rect x="4" y="340" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="186" y="366.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">the copy still points at the old address</text>
</svg>
:::
:::step "The old memory is reused. Reading through ptr is now undefined behaviour."
<svg viewBox="0 0 640 226" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Dangling pointer">
<defs><marker id="rps-s3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="320" y="22" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">the old place gets reused</text>
<rect x="20" y="36" width="250" height="128" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="32" y="56" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">something else</text>
<text x="258" y="56" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">@ 0x1000</text>
<rect x="36" y="70" width="218" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="145.0" y="91.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">slice: ????</text>
<rect x="36" y="116" width="218" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="145.0" y="137.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">ptr: ????</text>
<rect x="360" y="36" width="250" height="128" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="372" y="56" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">moved</text>
<text x="598" y="56" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">@ 0x2000</text>
<rect x="376" y="70" width="218" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="485.0" y="91.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">slice: [1, 2, 3, 4]</text>
<rect x="376" y="116" width="218" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="485.0" y="137.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">ptr: 0x1000</text>
<path d="M376 133 C310 133 310 87 254 87" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#rps-s3)" stroke-dasharray="4 4"/>
<text x="314" y="176" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">dangling</text>
<rect x="10" y="186" width="620" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="320" y="205" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">a move turned a valid pointer into a dangling one</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 394" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Dangling pointer">
<defs><marker id="rps-s3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="186" y="16" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">the old place gets reused</text>
<rect x="4" y="28" width="364" height="128" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="16" y="50" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">something else</text>
<text x="332" y="50" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">@ 0x1000</text>
<rect x="16" y="62" width="300" height="36" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="166" y="84.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">slice: ????</text>
<rect x="16" y="108" width="300" height="36" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="166" y="130.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">ptr: ????</text>
<rect x="4" y="194" width="364" height="128" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="16" y="216" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">moved</text>
<text x="332" y="216" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">@ 0x2000</text>
<rect x="16" y="228" width="300" height="36" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="166" y="250.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">slice: [1, 2, 3, 4]</text>
<rect x="16" y="274" width="300" height="36" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="166" y="296.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">ptr: 0x1000</text>
<path d="M316 292 L334 292 Q342 292 342 284 L342 88 Q342 80 334 80 L319 80" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#rps-s3)" stroke-dasharray="4 4" />
<text x="240" y="177" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">dangling</text>
<rect x="4" y="340" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="186" y="357.7" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">a move turned a valid</text>
<text x="186" y="375.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">pointer into a dangling one</text>
</svg>
:::
:::step "Now put the value on the heap behind Pin. The pointer refers to the heap allocation."
<svg viewBox="0 0 640 226" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Value pinned on the heap">
<defs><marker id="rps-s4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="320" y="22" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">let a = Box::pin(value);</text>
<rect x="60" y="76" width="170" height="40" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="145.0" y="100.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">a: 0x5000</text>
<path d="M230 96 L356 96" fill="none" stroke="var(--dim)" stroke-width="1.6" marker-end="url(#rps-s4)"/>
<rect x="360" y="36" width="250" height="128" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="372" y="56" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">heap, pinned</text>
<text x="598" y="56" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">@ 0x5000</text>
<rect x="376" y="70" width="218" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="485.0" y="91.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">slice: [1, 2, 3, 4]</text>
<rect x="376" y="116" width="218" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="485.0" y="137.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">ptr: 0x5000</text>
<path d="M594 133 C608 133 608 87 598 87" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#rps-s4)"/>
<rect x="10" y="186" width="620" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="320" y="205" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">what you hold is a handle, the value lives elsewhere</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 394" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Value pinned on the heap">
<defs><marker id="rps-s4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="186" y="16" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">let a = Box::pin(value);</text>
<rect x="101" y="70" width="170" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="186" y="96.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">a: 0x5000</text>
<path d="M186 114 L186 191" fill="none" stroke="var(--dim)" stroke-width="1.6" marker-end="url(#rps-s4)" />
<rect x="4" y="194" width="364" height="128" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="16" y="216" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">heap, pinned</text>
<text x="332" y="216" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">@ 0x5000</text>
<rect x="16" y="228" width="300" height="36" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="166" y="250.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">slice: [1, 2, 3, 4]</text>
<rect x="16" y="274" width="300" height="36" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="166" y="296.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">ptr: 0x5000</text>
<path d="M316 292 L330 292 Q338 292 338 284 L338 254 Q338 246 330 246 L319 246" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#rps-s4)" />
<rect x="4" y="340" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="186" y="357.7" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">what you hold is a handle,</text>
<text x="186" y="375.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">the value lives elsewhere</text>
</svg>
:::
:::step "Move the handle as often as you like. Only the address in the handle is copied, and the value stays put."
<svg viewBox="0 0 640 226" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Moving the handle keeps the value in place">
<defs><marker id="rps-s5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="320" y="22" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">let b = a;</text>
<rect x="60" y="50" width="170" height="36" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="145.0" y="72.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">a: moved from</text>
<rect x="60" y="112" width="170" height="36" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="145.0" y="134.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">b: 0x5000</text>
<path d="M145 86 L145 108" fill="none" stroke="var(--dim)" stroke-width="1.6" marker-end="url(#rps-s5)"/>
<path d="M230 130 C300 130 300 96 356 96" fill="none" stroke="var(--dim)" stroke-width="1.6" marker-end="url(#rps-s5)"/>
<rect x="360" y="36" width="250" height="128" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="372" y="56" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">heap, pinned</text>
<text x="598" y="56" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">@ 0x5000</text>
<rect x="376" y="70" width="218" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="485.0" y="91.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">slice: [1, 2, 3, 4]</text>
<rect x="376" y="116" width="218" height="34" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="485.0" y="137.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">ptr: 0x5000</text>
<path d="M594 133 C608 133 608 87 598 87" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#rps-s5)"/>
<rect x="10" y="186" width="620" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="320" y="205" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">Pin&lt;Box&lt;T&gt;&gt; moved, T did not</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 394" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Moving the handle keeps the value in place">
<defs><marker id="rps-s5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="186" y="16" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">let b = a;</text>
<rect x="101" y="36" width="170" height="38" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" stroke-dasharray="5 4" />
<text x="186" y="59.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">a: moved from</text>
<rect x="101" y="108" width="170" height="38" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="186" y="131.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">b: 0x5000</text>
<path d="M186 74 L186 105" fill="none" stroke="var(--dim)" stroke-width="1.6" marker-end="url(#rps-s5)" />
<path d="M186 146 L186 191" fill="none" stroke="var(--dim)" stroke-width="1.6" marker-end="url(#rps-s5)" />
<rect x="4" y="194" width="364" height="128" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="16" y="216" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">heap, pinned</text>
<text x="332" y="216" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">@ 0x5000</text>
<rect x="16" y="228" width="300" height="36" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="166" y="250.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">slice: [1, 2, 3, 4]</text>
<rect x="16" y="274" width="300" height="36" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3" />
<text x="166" y="296.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">ptr: 0x5000</text>
<path d="M316 292 L330 292 Q338 292 338 284 L338 254 Q338 246 330 246 L319 246" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#rps-s5)" />
<rect x="4" y="340" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="186" y="366.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">Pin&lt;Box&lt;T&gt;&gt; moved, T did not</text>
</svg>
:::
:::

Safe references cannot even express this shape. A field that borrows another field of
the same struct would tie the struct to its own lifetime, and the borrow checker would
then refuse to let you move it at all, or to return it. That is why hand-written
versions use raw pointers, and why the compiler's generated versions need a different
guarantee.

:::details "Where does an async fn keep its locals?"
An async function does not keep them on a thread stack between polls. The compiler turns the function into an anonymous enum-like type with one variant per suspension point, and every local that is still alive across an await becomes a field. If one of those locals is a reference to another, the type now contains a pointer into itself.
:::

```rust filename="borrow-across-await.rs" highlight="2-5"
async fn checksum(source: Source) -> u8 {
    let buf = source.read().await;
    let window = &buf[..4];      // borrows a sibling local
    tokio::task::yield_now().await; // both must survive the suspension
    window.iter().fold(0, |acc, byte| acc ^ byte)
}
```

:::diagram "A suspended future can borrow from itself"
<svg viewBox="0 0 640 208" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The states of an async function, with a reference from one field to another in the last state">
<defs><marker id="rps-f" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="20" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">the future for checksum, one variant live at a time</text>
<rect x="20" y="32" width="184" height="144" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="112" y="50" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="600">Start</text>
<rect x="36" y="62" width="150" height="28" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="111.0" y="80.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">source</text>
<path d="M206 104 L224 104" fill="none" stroke="var(--dim)" stroke-width="1.6" marker-end="url(#rps-f)"/>
<rect x="228" y="32" width="184" height="144" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="320" y="50" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="600">Awaiting read</text>
<rect x="244" y="62" width="150" height="28" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="319.0" y="80.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">read future</text>
<path d="M414 104 L432 104" fill="none" stroke="var(--dim)" stroke-width="1.6" marker-end="url(#rps-f)"/>
<rect x="436" y="32" width="184" height="144" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="528" y="50" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="600">Yielded</text>
<rect x="452" y="62" width="150" height="28" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="527.0" y="80.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">buf</text>
<rect x="452" y="98" width="150" height="28" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="527.0" y="116.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">window</text>
<rect x="452" y="134" width="150" height="28" rx="7" fill="none" stroke="var(--line)" stroke-width="1.3"/>
<text x="527.0" y="152.0" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">yield future</text>
<path d="M602 112 C626 112 626 76 604 76" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#rps-f)"/>
<text x="528" y="196" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">window points at buf</text>
</svg>
:::

:::callout warn "Not a stack frame any more"
Here `buf` is a `Vec`, so `window` points into the heap. Make `buf` a `[u8; 64]` and the same code points into the future itself, which is the case `Pin` exists for.
:::

:::section the contract
:::

## Pin breaks the move

`Pin<P>` promises not to move the pointee (unless `Unpin`). The compiler then allows
safe APIs that rely on a stable address.

The trick is that `Pin` wraps a *pointer*, not a value. `Pin<Box<T>>` and
`Pin<&mut T>` are both "a way to reach a `T` that will not hand you a plain `&mut T`".
Without `&mut T` you cannot call `mem::swap` or `mem::replace` on the value, so safe
code has no way to move it out. The wrapper itself moves freely, because moving a box
moves one address and leaves the heap allocation where it is.

The promise runs until the value is dropped. Once something has been pinned, its memory
must stay valid and in place until its destructor has run. Intrusive data structures
depend on exactly that: a node can be linked into a list by address, knowing it will get
a chance to unlink itself before the memory is reused.

:::mermaid
flowchart TD
  Q{Is T Unpin?} -->|yes| A[Pin is a plain pointer: get_mut works]
  Q -->|no| B[No safe way to get a mutable reference]
  B --> C[Value stays at its address until dropped]
  C --> D[Self pointers remain valid]
:::

:::aside 🦀 "Ferris' hot tip"
Most types are `Unpin` — ordinary structs move freely. Pin matters for generated future
state machines and manual self-referential code. You'll feel it in `async` traits and
some stream adapters long before you write Pin yourself.
:::

`Unpin` is an auto trait, so the name reads as a double negative: it means "pinning has
no effect on me". Integers, strings, vectors and boxes are all `Unpin`. The futures
produced by `async` blocks and functions are not, and a struct of your own opts out by
containing a `PhantomPinned` field.

:::matrix
| Type | Unpin? | What pinning does |
|---|---|---|
| `u64`, `String`, `Vec<T>` | yes | Nothing: you can still take `&mut` |
| `Box<T>`, even if `T` is not | yes | Nothing for the box itself |
| The future from an `async fn` | no | Freezes the future at its address |
| A struct with `PhantomPinned` | no | Freezes it too |
:::

:::section doing it
:::

## Three ways to pin

:::tabs
:::tab "Heap"
:::concept rust "Box::pin"
let fut: Pin<Box<dyn Future<Output = u8> + Send>> = Box::pin(work()); One allocation, and the handle can be stored, returned and moved around. The usual choice for recursion and for trait objects.
:::
:::
:::tab "Stack"
:::concept rust "pin! macro"
let fut = std::pin::pin!(work()); Gives a Pin<&mut T> with no allocation. It cannot outlive the current scope, which is what makes it sound.
:::
:::
:::tab "Already Unpin"
:::concept rust "Pin::new"
Pin::new(&mut value) is safe but only compiles when the target is Unpin, precisely because there is nothing to protect.
:::
:::
:::tab "Unsafe"
:::concept rust "Pin::new_unchecked"
You promise the value will never move again. Get it wrong and safe code elsewhere can cause undefined behaviour.
:::
:::
:::

Here is the whole idea in one hand-built type. The heap allocation fixes the address
first, and only then does the struct take a pointer to itself.

```rust filename="pinned.rs" highlight="12-19"
use std::marker::PhantomPinned;
use std::pin::Pin;

struct Note {
    text: String,
    text_ptr: *const String,
    _pin: PhantomPinned,
}

impl Note {
    fn new(text: String) -> Pin<Box<Self>> {
        let mut note = Box::pin(Note {
            text,
            text_ptr: std::ptr::null(),
            _pin: PhantomPinned,
        });
        let ptr: *const String = &note.text;
        // SAFETY: writing a field does not move the struct.
        unsafe { note.as_mut().get_unchecked_mut().text_ptr = ptr };
        note
    }

    fn read(&self) -> &str {
        // SAFETY: text_ptr was set in new, and the pinned struct cannot have moved.
        unsafe { &*self.text_ptr }
    }
}
```

:::signals
:::signal Allocate first
Take the address only after the value is where it will live.
:::
:::signal Mark it unpinnable
Without PhantomPinned the type is Unpin and a safe caller can swap it out from under the pointer.
:::
:::signal Keep unsafe small
Two short blocks, each with a comment stating the fact that makes it sound.
:::
:::signal Hand out only the pinned form
The constructor never returns a bare Note, so nobody can move one after setup.
:::
:::

:::section in the wild
:::

## Where you actually meet it

The signature of `Future::poll` is the first place most people see it.

```rust filename="future.rs" highlight="3"
pub trait Future {
    type Output;
    fn poll(self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Self::Output>;
}
```

`self: Pin<&mut Self>` says: by the time anyone polls you, you are not going anywhere.
That is what lets a future save a reference to its own field in one poll and use it in
the next. The second place is an error message saying something "cannot be unpinned".
It appears when you hand an `async` future to an API that wants `Unpin`, such as
awaiting `&mut fut` inside a `select!` loop, or calling `.next()` on a stream that is
not `Unpin`. The fix is nearly always to pin it first.

```rust filename="select-loop.rs" highlight="1"
let mut deadline = std::pin::pin!(tokio::time::sleep(Duration::from_secs(5)));
loop {
    tokio::select! {
        _ = &mut deadline => break,
        Some(msg) = rx.recv() => handle(msg),
    }
}
```

:::accordion 1 "Writing your own future" "what to do with the fields" blue open
:::decision Unpin fields
If every field is Unpin, your type is too, and self.get_mut() is safe and easy.
:::
:::decision Wrapping another future
You need a Pin to the inner field. This is called pin projection.
:::
:::decision Use a projection crate
pin-project and pin-project-lite generate the projection and enforce its rules, so you write no unsafe yourself.
:::
:::
:::accordion 2 "Easy shortcut" "when performance is not on the line" green
:::decision Box the child
Store the inner future as Pin<Box<F>>. The wrapper becomes Unpin and projection disappears, at the cost of an allocation.
:::
:::

:::callout danger "Destructors still get &mut"
`Drop::drop` receives `&mut self` even for a pinned value. Moving a field out there breaks the promise, so hand-written `!Unpin` types must take care.
:::

:::timeline
2023 async fn in traits — stable in Rust 1.75, which puts generated futures behind trait methods.
2023 std::pin::pin! — stable in Rust 1.68, pinning on the stack without unsafe code.
2019 async and await — Rust 1.39 ships the syntax that produces self-referential futures.
2019 Pin — stabilised in Rust 1.33 to make that syntax sound.
:::

:::section judgement
:::

## Practical guidance

:::cards
:::card blue "When you need Pin" "owns: stable address"
- async state machines
- intrusive lists / self-referential buffers
If you're not building those, you probably import Pin because a trait requires it.
:::
:::card teal "When you don't" "owns: everyday Rust"
- Box<T> + no internal pointers into self
- data moved by value only
Don't Pin everything "just in case."
:::
:::

:::quote
Pin does not nail a value to memory. It takes away the tools you would use to move it.
:::

:::details "Can I avoid self-references altogether?"
Very often, yes. Store an index or a range into a buffer instead of a pointer into it. Indices survive moves, clones and reallocation, and they need no unsafe code. Arenas and handle-based designs are built on the same idea. Reach for pinning when the compiler generates the self-reference for you, or when an external system holds your address.
:::

:::icon-cards accent
shield | The promise | A pinned value that is not Unpin stays put until it is dropped.
layers | The wrapper | Pin goes around a pointer, so the handle can still move.
chip | The reason | Async futures may borrow their own fields across an await.
flag | The habit | Box::pin or pin! first, and leave unsafe projection to a crate.
:::

For the concurrency story that makes all this matter, start with [lock-free part one](/writing/writing-a-lock-free-queue-from-scratch).
