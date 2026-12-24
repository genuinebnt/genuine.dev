Logic bugs pay bounties when authorization holds but **business rules don't**. Checkout
flows are gold: price, quantity, coupons, and shipping interact — and the UI is rarely
the source of truth.

:::meta-pills
Class | Business logic flaw
Where | Cart, coupons, shipping, payment
Root cause | A rule that was assumed and never enforced
Primary fix | One server-side pricing function and database invariants
:::

Nothing is injected and no permission is skipped. Every request is well formed and sent by a
signed-in customer about their own cart. The server does exactly what the code says. The code
says less than the business meant.

:::callout info "What makes a rule"
"A customer pays for what they receive" is obvious to a person and invisible to a program. Each
such sentence has to become a check somewhere, or it is only a hope.
:::

:::section where the rules break
:::

## Classic shapes

:::cards
:::card cart "Negative quantity" "owns: cart arithmetic"
- `-1` × price → credit
- integer overflow on totals
Server must recompute totals; never trust client JSON.
:::
:::card gateway "Coupon stacking" "owns: discount rules"
- apply expired code via replay
- stack incompatible promos via parameter pollution
State machine for discounts, not nested `if`s in one handler.
:::
:::

Both share a cause. A value or a sequence that the interface would never produce arrives anyway,
because anyone can send a request without using the interface. A disabled button, a hidden field
and a quantity spinner with a minimum of one are conveniences for honest users. They are not
controls.

:::diagram "Everything left of the boundary is a request for something. Only the right side decides what it costs."
<svg viewBox="0 0 640 240" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The client sends intent across a trust boundary and the server computes the price">
<defs><marker id="lbc-d-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="100" y="20" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11">CLIENT: asks</text>
<rect x="20" y="34" width="160" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4"/><text x="100.0" y="55.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">product IDs</text>
<rect x="20" y="78" width="160" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4"/><text x="100.0" y="99.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">quantities</text>
<rect x="20" y="122" width="160" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4"/><text x="100.0" y="143.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">coupon code</text>
<rect x="20" y="166" width="160" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4"/><text x="100.0" y="187.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">address</text>
<line x1="240" y1="10" x2="240" y2="230" stroke="var(--dim)" stroke-width="2" stroke-dasharray="6 5"/>
<text x="248" y="226" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">trust boundary</text>
<text x="470" y="20" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11">SERVER: decides</text>
<rect x="280" y="40" width="150" height="48" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.4"/><text x="355.0" y="61.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">Catalogue</text><text x="355.0" y="77.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">unit prices</text>
<rect x="280" y="140" width="150" height="48" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.4"/><text x="355.0" y="161.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">Coupon rules</text><text x="355.0" y="177.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">eligibility</text>
<rect x="470" y="90" width="160" height="54" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/><text x="550.0" y="114.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">Pricing function</text><text x="550.0" y="130.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">one total</text>
<path d="M180 117 L466 117" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#lbc-d-a)"/>
<path d="M430 64 L500 87" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#lbc-d-a)"/>
<path d="M430 164 L500 147" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#lbc-d-a)"/>
</svg>
:::

:::grid
:::gitem Price in the request
The client sends the unit price and the server charges it.
:::
:::gitem Stale quote
A total computed earlier is charged after the cart changed.
:::
:::gitem Currency confusion
An amount is honoured in a different currency from the one it was priced in.
:::
:::gitem Threshold perks
Free shipping is granted, then items are removed and the perk stays.
:::
:::gitem Refund maths
A refund returns the list price of an item that was bought at a discount.
:::
:::gitem Skipped step
The confirm endpoint is called without a successful payment step.
:::
:::

:::aside 🧾 "The accountant's question"
For each line of a receipt, ask: which server-side value produced this number, and could the
customer have chosen it?
:::

### Time is an input too

Some flaws need no unusual value at all, only two ordinary requests close together. A handler
reads that a gift card has 50 left, decides 50 is enough, and writes the new balance. Two copies
of the handler can both read 50 before either writes. Each decision was correct about what it
saw, and the card paid twice.

:::diagram-sequence
:::step "Two purchases of 50 arrive almost together for a card holding 50."
<svg viewBox="0 0 640 254" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 1">
<defs><marker id="lbc-s1-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="20" width="200" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/><text x="110.0" y="43.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">Request 1</text><text x="110.0" y="59.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">pay 50</text>
<rect x="430" y="20" width="200" height="52" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4"/><text x="530.0" y="43.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">Request 2</text><text x="530.0" y="59.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">pay 50</text>
<rect x="220" y="130" width="200" height="56" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.4"/><text x="320.0" y="155.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">gift card row</text><text x="320.0" y="171.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">balance = 50</text>
<rect x="10" y="214" width="620" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/><text x="320.0" y="233" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11">each request is valid on its own</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 250" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 1">
<defs><marker id="lbc-s1-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="4" width="172" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4" />
<text x="90" y="26" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">Request 1</text>
<text x="90" y="45" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">pay 50</text>
<rect x="196" y="4" width="172" height="52" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4" />
<text x="282" y="26" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">Request 2</text>
<text x="282" y="45" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">pay 50</text>
<rect x="86" y="124" width="200" height="52" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.4" />
<text x="186" y="146" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">gift card row</text>
<text x="186" y="165" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">balance = 50</text>
<rect x="4" y="196" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="222.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">each request is valid on its own</text>
</svg>
:::
:::step "Both handlers read the balance before either has written."
<svg viewBox="0 0 640 254" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 2">
<defs><marker id="lbc-s2-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="20" width="200" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/><text x="110.0" y="43.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">Request 1</text><text x="110.0" y="59.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">saw balance 50</text>
<rect x="430" y="20" width="200" height="52" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4"/><text x="530.0" y="43.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">Request 2</text><text x="530.0" y="59.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">saw balance 50</text>
<rect x="220" y="130" width="200" height="56" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.4"/><text x="320.0" y="155.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">gift card row</text><text x="320.0" y="171.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">balance = 50</text>
<path d="M216 144 L110 76" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#lbc-s2-a)"/>
<path d="M424 144 L530 76" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#lbc-s2-a)"/>
<rect x="10" y="214" width="620" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/><text x="320.0" y="233" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11">two readers, one value</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 250" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 2">
<defs><marker id="lbc-s2-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="4" width="172" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4" />
<text x="90" y="26" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">Request 1</text>
<text x="90" y="45" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">saw balance 50</text>
<rect x="196" y="4" width="172" height="52" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4" />
<text x="282" y="26" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">Request 2</text>
<text x="282" y="45" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">saw balance 50</text>
<rect x="86" y="124" width="200" height="52" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.4" />
<text x="186" y="146" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">gift card row</text>
<text x="186" y="165" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">balance = 50</text>
<path d="M122 124 L122 98 Q122 90 114 90 L78 90 Q70 90 70 82 L70 58" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#lbc-s2-a)" />
<path d="M250 124 L250 98 Q250 90 258 90 L294 90 Q302 90 302 82 L302 58" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#lbc-s2-a)" />
<rect x="4" y="196" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="222.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">two readers, one value</text>
</svg>
:::
:::step "Both decide there is enough money. Each is right about what it saw."
<svg viewBox="0 0 640 254" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 3">
<defs><marker id="lbc-s3-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="20" width="200" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/><text x="110.0" y="43.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">Request 1</text><text x="110.0" y="59.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">50 &gt;= 50, approve</text>
<rect x="430" y="20" width="200" height="52" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4"/><text x="530.0" y="43.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">Request 2</text><text x="530.0" y="59.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">50 &gt;= 50, approve</text>
<rect x="220" y="130" width="200" height="56" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.4"/><text x="320.0" y="155.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">gift card row</text><text x="320.0" y="171.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">balance = 50</text>
<rect x="10" y="214" width="620" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/><text x="320.0" y="233" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11">the check is already out of date</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 250" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 3">
<defs><marker id="lbc-s3-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="4" width="172" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4" />
<text x="90" y="26" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">Request 1</text>
<text x="90" y="45" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">50 &gt;= 50, approve</text>
<rect x="196" y="4" width="172" height="52" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4" />
<text x="282" y="26" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">Request 2</text>
<text x="282" y="45" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">50 &gt;= 50, approve</text>
<rect x="86" y="124" width="200" height="52" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.4" />
<text x="186" y="146" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">gift card row</text>
<text x="186" y="165" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">balance = 50</text>
<rect x="4" y="196" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="222.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">the check is already out of date</text>
</svg>
:::
:::step "Both write the new balance. The card reads zero and two orders are paid."
<svg viewBox="0 0 640 254" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 4">
<defs><marker id="lbc-s4-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="20" width="200" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/><text x="110.0" y="43.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">Request 1</text><text x="110.0" y="59.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">order paid</text>
<rect x="430" y="20" width="200" height="52" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4"/><text x="530.0" y="43.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">Request 2</text><text x="530.0" y="59.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">order paid</text>
<rect x="220" y="130" width="200" height="56" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.4"/><text x="320.0" y="155.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">gift card row</text><text x="320.0" y="171.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">balance = 0</text>
<path d="M110 72 L216 158" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#lbc-s4-a)"/>
<path d="M530 72 L424 158" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#lbc-s4-a)"/>
<rect x="10" y="214" width="620" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/><text x="320.0" y="233" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11">broken: 100 spent from a card holding 50</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 250" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 4">
<defs><marker id="lbc-s4-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="4" width="172" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4" />
<text x="90" y="26" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">Request 1</text>
<text x="90" y="45" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">order paid</text>
<rect x="196" y="4" width="172" height="52" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4" />
<text x="282" y="26" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">Request 2</text>
<text x="282" y="45" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">order paid</text>
<rect x="86" y="124" width="200" height="52" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.4" />
<text x="186" y="146" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">gift card row</text>
<text x="186" y="165" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">balance = 0</text>
<path d="M104 56 L104 82 Q104 90 112 90 L148 90 Q156 90 156 98 L156 122" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#lbc-s4-a)" />
<path d="M268 56 L268 82 Q268 90 260 90 L224 90 Q216 90 216 98 L216 122" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#lbc-s4-a)" />
<rect x="4" y="196" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="222.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">broken: 100 spent from a card holding 50</text>
</svg>
:::
:::step "With the condition inside the update, the second write waits, rechecks and matches no row."
<svg viewBox="0 0 640 254" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 5">
<defs><marker id="lbc-s5-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="20" width="200" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/><text x="110.0" y="43.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">Request 1</text><text x="110.0" y="59.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">1 row: paid</text>
<rect x="430" y="20" width="200" height="52" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4"/><text x="530.0" y="43.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">Request 2</text><text x="530.0" y="59.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">0 rows: refused</text>
<rect x="220" y="130" width="200" height="56" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.4"/><text x="320.0" y="155.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">gift card row</text><text x="320.0" y="171.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">balance = 0</text>
<path d="M110 72 L216 158" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#lbc-s5-a)"/>
<path d="M530 72 L424 158" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#lbc-s5-a)"/>
<rect x="10" y="214" width="620" height="30" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1"/><text x="320.0" y="233" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11">fixed: one order paid, the other refused</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 250" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 5">
<defs><marker id="lbc-s5-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="4" width="172" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4" />
<text x="90" y="26" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">Request 1</text>
<text x="90" y="45" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">1 row: paid</text>
<rect x="196" y="4" width="172" height="52" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4" />
<text x="282" y="26" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">Request 2</text>
<text x="282" y="45" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">0 rows: refused</text>
<rect x="86" y="124" width="200" height="52" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.4" />
<text x="186" y="146" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">gift card row</text>
<text x="186" y="165" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">balance = 0</text>
<path d="M104 56 L104 82 Q104 90 112 90 L148 90 Q156 90 156 98 L156 122" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#lbc-s5-a)" />
<path d="M268 56 L268 82 Q268 90 260 90 L224 90 Q216 90 216 98 L216 122" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#lbc-s5-a)" />
<rect x="4" y="196" width="364" height="44" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1" />
<text x="186" y="222.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">fixed: one order paid, the other refused</text>
</svg>
:::
:::

:::callout warn "A transaction alone may not save you"
At Postgres's default isolation level, two transactions can both read the same balance and then
both write. Make the read lock the row, or fold the condition into the update itself.
:::

:::section testing it responsibly
:::

## How to test safely

Capture the checkout API with two accounts. Replay with:

- swapped `product_id` to a cheaper SKU while keeping displayed name metadata.
- `quantity: 0` or fractional values if the schema is loose.
- race double-submit on payment intent creation.

Do this against a test environment with the payment provider in test mode, or within the written
rules of a bounty programme. A test that places real orders or moves real money is not a test.

:::timeline
1 Map the flow — list every request from adding an item to the receipt.
2 Note who supplies each value — the server, or the client.
3 Write the rules as sentences — what must always be true of an order.
4 Break one at a time — change a value, repeat a request, reorder two steps.
5 Compare the books — order, payment and stock should tell the same story.
:::

:::matrix
| Probe | Rule under test | Healthy response |
|---|---|---|
| Quantity zero, negative or fractional | Quantities are positive whole numbers | Rejected at parsing |
| Very large quantity | Totals cannot overflow | Rejected by a limit |
| Edited price field | Prices come from the catalogue | Field ignored or refused |
| Same coupon twice | A code applies once | Second use refused |
| Two submits at once | One cart makes one charge | One order, one payment |
| Confirm before paying | Orders need settled payment | Refused by state check |
:::

:::callout ⚠ "Why this isn't IDOR"
IDOR is "access someone else's object." Logic bugs are "access your own cart with
rules the developer forgot." Both pay; the hunt looks different. See [IDOR patterns](/writing/idor-via-predictable-ids) for the other side.
:::

:::details "Why automated scanners rarely find these"
A scanner recognises error messages and reflected payloads. An order total of zero returns a
perfectly healthy 200. Only someone who knows the total should not be zero can call it a bug.
:::

:::section closing it
:::

## Fix posture

Single **pricing service** (or function) used by cart, checkout, and receipts. Property
tests on invariants: total ≥ 0, discounts ≤ subtotal, inventory non-negative.

The client should send intent: product IDs, quantities, a coupon code, an address. The server
looks up every price and computes every derived number. Whatever total the browser displayed is,
at most, something to compare against so the customer can be told the price changed.

:::math
\text{total} = \sum_{i} q_i \, p_i \; - \; d \; + \; s + t, \qquad q_i \geq 1, \quad 0 \leq d \leq \sum_{i} q_i \, p_i
:::

Here the price of each item comes from the catalogue, *d* is the discount, *s* is shipping and
*t* is tax. Keep money in integer minor units, such as cents, so that rounding happens only where
you choose.

```rust filename="pricing.rs"
/// The only place an order total is computed. Prices are looked up by the caller
/// from the catalogue, never taken from the request.
fn price(lines: &[Line], discount: Cents, shipping: Cents) -> Result<Cents, PriceError> {
    let mut subtotal: u64 = 0;
    for line in lines {
        let amount = line.unit_price.0
            .checked_mul(u64::from(line.quantity.get()))
            .ok_or(PriceError::Overflow)?;
        subtotal = subtotal.checked_add(amount).ok_or(PriceError::Overflow)?;
    }
    let after_discount = subtotal - discount.0.min(subtotal);
    after_discount.checked_add(shipping.0).map(Cents).ok_or(PriceError::Overflow)
}
```

:::callout tip "Let types refuse first"
A quantity stored as a `NonZeroU32` cannot be negative, fractional or zero. The bad request fails
while it is being parsed, before any pricing code runs.
:::

:::tabs
:::tab "Guarded update"
:::concept dist "Condition inside the write"
Subtract from the balance only where the balance is still large enough, and treat zero updated
rows as a refusal. At the default isolation level Postgres rechecks the condition on the newest
row version after waiting for a concurrent writer.
:::
:::
:::tab "Unique constraint"
:::concept rust "Let the database say no"
Record each redemption with a unique key on coupon and customer. The second insert fails however
the requests were timed.
:::
:::
:::tab "Idempotency key"
:::concept micro "Retries are normal"
The client names each purchase attempt. A repeat with the same name returns the first result
instead of charging again, provided the key is stored under a unique constraint.
:::
:::
:::

```sql filename="redeem.sql"
update gift_cards
   set balance = balance - $2
 where id = $1 and balance >= $2
returning balance;
-- no row returned: not enough left, nothing changed
```

### Make the order a state machine

:::mermaid
stateDiagram-v2
  [*] --> Cart
  Cart --> Quoted: price on server
  Quoted --> Cart: cart edited
  Quoted --> AwaitingPayment: freeze lines and total
  AwaitingPayment --> Paid: verified amount matches
  AwaitingPayment --> Cart: payment failed
  Paid --> Fulfilled
  Fulfilled --> Refunded
:::

Each arrow is the only way to make that change. A request to fulfil an order that is not paid has
no arrow to follow. Editing the cart throws the quote away, so perks and discounts are worked out
again from what is actually there.

:::accordion 1 "The payment boundary" "What to verify when money is reported" blue
:::decision Verify the sender
Check the provider's webhook signature before reading the event as true.
:::
:::decision Verify the amount
Compare amount, currency and order reference with what you froze. A successful payment for the
wrong sum is not a paid order.
:::
:::decision Expect repeats
Providers may deliver an event more than once. Handling it twice must have the same effect as
handling it once.
:::
:::

:::signals
:::signal One calculation
Cart, checkout, receipt and refund all call the same function, so they cannot disagree.
:::
:::signal Constraints as a backstop
Check constraints on stock and balances catch the path that someone added without reading this.
:::
:::signal Store what was charged
Keep the unit price and discount on each order line so refunds use history, not today's catalogue.
:::
:::

A property test states the rules once and lets the machine look for the input that breaks them.

```rust filename="pricing_properties.rs"
proptest! {
    #[test]
    fn discount_never_exceeds_the_goods(lines in any_lines(), discount in any::<u64>()) {
        let free_shipping = Cents(0);
        let full = price(&lines, Cents(0), free_shipping).unwrap();
        let cut = price(&lines, Cents(discount), free_shipping).unwrap();
        prop_assert!(cut.0 <= full.0);
    }
}
```

:::stack
Parsing | Reject impossible values at the edge
Pricing function | One source for every total
State machine | Only legal transitions exist
Database constraints | Unique, check and guarded updates
Reconciliation | Compare orders with provider records and alert on differences
:::

:::quote
The customer may ask for anything. The server decides what it costs.
:::

:::icon-cards accent
chip | Compute on the server | Accept intent from the client, never amounts
clock | Assume concurrency | Every check must hold when two requests arrive together
shield | Constrain the data | Let the database refuse what code forgot
flag | Reconcile | Notice the order that was paid wrong
:::
