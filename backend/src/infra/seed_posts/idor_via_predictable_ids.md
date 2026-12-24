Insecure Direct Object Reference (IDOR) sounds like "broken access control" because
it is — but in bug bounty programs it often shows up as **perfectly valid UUIDs** in
URLs and APIs that never ask *"does this user own this object?"* It's one of the four
classes in [[common-web-vulnerability-classes]], and the one that survives the longest
in production.

:::meta-pills
Class | Broken object level authorization
Also called | IDOR, BOLA
Root cause | A lookup by ID with no ownership condition
Primary fix | Authorize inside the query or right after the load
:::

The OWASP API Security Top 10 calls the same flaw *Broken Object Level Authorization* and lists
it first. The older name, IDOR, describes what you see: a reference to an object, sent by the
client, used directly. The newer name describes what is missing.

:::callout info "Two different questions"
*Authentication* asks who you are. *Authorization* asks whether you may do this to that. IDOR is
a correct answer to the first question followed by silence on the second.
:::

:::section the shape of the bug
:::

## The pattern

```http filename="request.http" highlight="1"
GET /api/v1/invoices/7c9e6679-7425-40de-944b-e07fc1f90ae7 HTTP/1.1
Authorization: Bearer <user-a-token>
```

User A's token. User B's invoice ID. If the response is 200 with B's PDF, you have
IDOR — not "UUID guessing," just missing authorization.

The token is genuine, the route is protected, and the ID is well formed. Every layer that was
asked to check something did so. The handler then looked up the invoice by its primary key,
found it, and returned it. The database was never told who was asking, so it had no way to
object.

:::diagram "The request passes authentication and fails nowhere, because nothing compares the caller with the owner."
<svg viewBox="0 0 640 110" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Three checks pass, the ownership check does not exist, and the row is returned">
<defs><marker id="ivp-d-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="20" width="100" height="52" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4"/><text x="60.0" y="43.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">token valid</text><text x="60.0" y="59.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">checked</text>
<path d="M110 46 L137 46" fill="none" stroke="var(--dim)" stroke-width="1.2" marker-end="url(#ivp-d-a)"/>
<rect x="140" y="20" width="100" height="52" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4"/><text x="190.0" y="43.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">route open</text><text x="190.0" y="59.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">checked</text>
<path d="M240 46 L267 46" fill="none" stroke="var(--dim)" stroke-width="1.2" marker-end="url(#ivp-d-a)"/>
<rect x="270" y="20" width="100" height="52" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4"/><text x="320.0" y="43.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">ID format</text><text x="320.0" y="59.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">checked</text>
<path d="M370 46 L397 46" fill="none" stroke="var(--dim)" stroke-width="1.2" marker-end="url(#ivp-d-a)"/>
<rect x="400" y="20" width="100" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4" stroke-dasharray="5 4"/><text x="450.0" y="43.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">owner?</text><text x="450.0" y="59.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">never asked</text>
<path d="M500 46 L527 46" fill="none" stroke="var(--dim)" stroke-width="1.2" marker-end="url(#ivp-d-a)"/>
<rect x="530" y="20" width="100" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/><text x="580.0" y="43.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">row sent</text><text x="580.0" y="59.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">200 OK</text>
<text x="450" y="96" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11">the missing gate</text>
</svg>
:::

It usually looks like this in code. Nothing here is obviously wrong, which is why it survives
review.

```rust filename="invoices.rs"
// Authenticated, but not authorized: `_user` is never consulted.
async fn get_invoice(_user: CurrentUser, Path(id): Path<Uuid>, State(db): State<PgPool>)
    -> Result<Json<Invoice>, ApiError>
{
    let invoice = sqlx::query_as("select * from invoices where id = $1")
        .bind(id)
        .fetch_optional(&db)
        .await?
        .ok_or(ApiError::NotFound)?;
    Ok(Json(invoice))
}
```

:::aside 🔍 "Code review tell"
A handler that extracts the current user and then never uses the value deserves a second look.
So does a query on a user-owned table whose only condition is the primary key.
:::

:::callout ⚠ "Why UUIDs don't save you"
UUIDs are identifiers, not secrets. They leak in emails, analytics, referrers, and
browser history. Security through obscurity fails the moment one ID crosses a trust boundary.
:::

### How large is the guessing space, and why it is beside the point

A random version 4 UUID carries 122 random bits.

:::math
2^{122} \approx 5.3 \times 10^{36}
:::

Guessing one is not a realistic attack. That is true and it is the wrong question, because
nobody needs to guess an ID they have been sent. Sequential integers make the bug easier to find
and to exploit in bulk. Random IDs make bulk enumeration hard. Neither decides whether *this*
caller may read *this* row.

:::tabs
:::tab "Sequential integers"
:::concept perf "Easy to walk"
Order 1041 implies orders 1040 and 1042. A missing check exposes the whole table to a loop, and
the numbers also reveal roughly how much business you do.
:::
:::
:::tab "UUID v4"
:::concept rust "Hard to guess"
Random enough that enumeration is impractical. Still copied into links, logs, exports and
support tickets by ordinary use of the product.
:::
:::
:::tab "UUID v7"
:::concept dist "Ordered by time"
Kind to database indexes, but the leading bits encode a creation timestamp. Treat it as an
identifier that tells the reader when the object was made.
:::
:::
:::

:::grid
:::gitem Shared links
A user sends a URL to a colleague who should not have access to everything it names.
:::
:::gitem Former members
Someone removed from a team still knows every ID they ever saw.
:::
:::gitem Logs and analytics
Paths containing IDs are recorded by proxies, error trackers and third-party scripts.
:::
:::gitem List endpoints
A search or activity feed returns IDs of objects the caller cannot open, or should not.
:::
:::

:::section finding it in your own product
:::

## How to hunt it

:::timeline
1 Create two accounts — low-privilege "victim" and your tester account.
2 Capture object IDs from the victim session (export, share link, notification email).
3 Replay requests from the tester session with the victim's IDs.
4 Mutate verbs — `GET` might be locked down while `PATCH` or `DELETE` isn't.
:::

Both accounts are yours, so nobody else's data is touched. The test is simply whether account
two can do anything at all with account one's objects. Step through a single probe below, then
what changes once the fix is in place.

:::diagram-sequence
:::step "Account B creates an invoice. The row records that B owns it."
<svg viewBox="0 0 640 254" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 1">
<defs><marker id="ivp-s1-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="20" width="150" height="48" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4"/><text x="85.0" y="41.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">Account B</text><text x="85.0" y="57.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">owns invoice 7c9e</text>
<rect x="10" y="150" width="150" height="48" rx="8" fill="none" stroke="var(--line)" stroke-width="1.4"/><text x="85.0" y="171.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">Account A</text><text x="85.0" y="187.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">the tester</text>
<rect x="250" y="84" width="130" height="50" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/><text x="315.0" y="106.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">API</text><text x="315.0" y="122.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">invoice handler</text>
<rect x="470" y="84" width="160" height="50" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4"/><text x="550.0" y="106.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">Database</text><text x="550.0" y="122.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">7c9e: owner B</text>
<path d="M160 44 L246 98" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#ivp-s1-a)"/>
<path d="M380 100 L466 100" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#ivp-s1-a)"/>
<text x="435" y="164" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11">insert ... owner = B</text>
<text x="435" y="186" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11">stored</text>
<rect x="10" y="214" width="620" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/><text x="320.0" y="233" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11">a normal request by the rightful owner</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 378" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 1">
<defs><marker id="ivp-s1-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="4" width="150" height="52" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4" />
<text x="79" y="26" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">Account B</text>
<text x="79" y="45" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">owns invoice 7c9e</text>
<rect x="218" y="4" width="150" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.4" />
<text x="293" y="26" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">Account A</text>
<text x="293" y="45" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">the tester</text>
<rect x="111" y="112" width="150" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4" />
<text x="186" y="134" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">API</text>
<text x="186" y="153" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">invoice handler</text>
<rect x="111" y="212" width="150" height="52" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4" />
<text x="186" y="234" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">Database</text>
<text x="186" y="253" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">7c9e: owner B</text>
<path d="M79 56 L79 76 Q79 84 87 84 L142 84 Q150 84 150 92 L150 110" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#ivp-s1-a)" />
<path d="M170 164 L170 210" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#ivp-s1-a)" />
<text x="186" y="290" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">insert ... owner = B</text>
<text x="186" y="310" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">stored</text>
<rect x="4" y="324" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="350.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">a normal request by the rightful owner</text>
</svg>
:::
:::step "The ID travels by ordinary means: a shared link, a notification email, a log line."
<svg viewBox="0 0 640 254" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 2">
<defs><marker id="ivp-s2-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="20" width="150" height="48" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4"/><text x="85.0" y="41.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">Account B</text><text x="85.0" y="57.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">owns invoice 7c9e</text>
<rect x="10" y="150" width="150" height="48" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/><text x="85.0" y="171.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">Account A</text><text x="85.0" y="187.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">the tester</text>
<rect x="250" y="84" width="130" height="50" rx="8" fill="none" stroke="var(--line)" stroke-width="1.4"/><text x="315.0" y="106.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">API</text><text x="315.0" y="122.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">invoice handler</text>
<rect x="470" y="84" width="160" height="50" rx="8" fill="none" stroke="var(--line)" stroke-width="1.4"/><text x="550.0" y="106.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">Database</text><text x="550.0" y="122.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">7c9e: owner B</text>
<path d="M85 68 L85 146" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="4 4" marker-end="url(#ivp-s2-a)"/>
<text x="435" y="186" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11">account A now knows 7c9e</text>
<rect x="10" y="214" width="620" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/><text x="320.0" y="233" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11">nothing has been attacked yet</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 378" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 2">
<defs><marker id="ivp-s2-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="4" width="150" height="52" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4" />
<text x="79" y="26" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">Account B</text>
<text x="79" y="45" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">owns invoice 7c9e</text>
<rect x="218" y="4" width="150" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4" />
<text x="293" y="26" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">Account A</text>
<text x="293" y="45" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">the tester</text>
<rect x="111" y="112" width="150" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.4" />
<text x="186" y="134" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">API</text>
<text x="186" y="153" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">invoice handler</text>
<rect x="111" y="212" width="150" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.4" />
<text x="186" y="234" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">Database</text>
<text x="186" y="253" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">7c9e: owner B</text>
<path d="M154 30 L216 30" fill="none" stroke="var(--dim)" stroke-width="1.2" stroke-dasharray="4 4" marker-end="url(#ivp-s2-a)" />
<text x="186" y="310" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">account A now knows 7c9e</text>
<rect x="4" y="324" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="350.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">nothing has been attacked yet</text>
</svg>
:::
:::step "Account A asks for the invoice with a perfectly valid token of its own. Authentication passes."
<svg viewBox="0 0 640 254" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 3">
<defs><marker id="ivp-s3-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="20" width="150" height="48" rx="8" fill="none" stroke="var(--line)" stroke-width="1.4"/><text x="85.0" y="41.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">Account B</text><text x="85.0" y="57.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">owns invoice 7c9e</text>
<rect x="10" y="150" width="150" height="48" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/><text x="85.0" y="171.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">Account A</text><text x="85.0" y="187.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">the tester</text>
<rect x="250" y="84" width="130" height="50" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/><text x="315.0" y="106.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">API</text><text x="315.0" y="122.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">invoice handler</text>
<rect x="470" y="84" width="160" height="50" rx="8" fill="none" stroke="var(--line)" stroke-width="1.4"/><text x="550.0" y="106.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">Database</text><text x="550.0" y="122.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">7c9e: owner B</text>
<path d="M160 174 L246 122" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#ivp-s3-a)"/>
<text x="435" y="164" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11">GET /invoices/7c9e</text>
<text x="435" y="186" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11">token valid</text>
<rect x="10" y="214" width="620" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/><text x="320.0" y="233" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11">the token proves who is asking, nothing more</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 378" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 3">
<defs><marker id="ivp-s3-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="4" width="150" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.4" />
<text x="79" y="26" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">Account B</text>
<text x="79" y="45" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">owns invoice 7c9e</text>
<rect x="218" y="4" width="150" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4" />
<text x="293" y="26" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">Account A</text>
<text x="293" y="45" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">the tester</text>
<rect x="111" y="112" width="150" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4" />
<text x="186" y="134" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">API</text>
<text x="186" y="153" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">invoice handler</text>
<rect x="111" y="212" width="150" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.4" />
<text x="186" y="234" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">Database</text>
<text x="186" y="253" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">7c9e: owner B</text>
<path d="M270 56 L270 76 Q270 84 262 84 L212 84 Q204 84 204 92 L204 110" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#ivp-s3-a)" />
<text x="186" y="290" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">GET /invoices/7c9e</text>
<text x="186" y="310" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">token valid</text>
<rect x="4" y="324" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="350.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">the token proves who is asking, nothing more</text>
</svg>
:::
:::step "The handler filters on the ID alone. The database returns the row, and the handler passes it on."
<svg viewBox="0 0 640 254" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 4">
<defs><marker id="ivp-s4-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="20" width="150" height="48" rx="8" fill="none" stroke="var(--line)" stroke-width="1.4"/><text x="85.0" y="41.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">Account B</text><text x="85.0" y="57.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">owns invoice 7c9e</text>
<rect x="10" y="150" width="150" height="48" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/><text x="85.0" y="171.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">Account A</text><text x="85.0" y="187.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">the tester</text>
<rect x="250" y="84" width="130" height="50" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/><text x="315.0" y="106.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">API</text><text x="315.0" y="122.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">invoice handler</text>
<rect x="470" y="84" width="160" height="50" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4"/><text x="550.0" y="106.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">Database</text><text x="550.0" y="122.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">7c9e: owner B</text>
<path d="M380 100 L466 100" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#ivp-s4-a)"/>
<path d="M470 118 L384 118" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#ivp-s4-a)"/>
<path d="M250 130 L164 186" fill="none" stroke="var(--acc)" stroke-width="2" stroke-dasharray="4 4" marker-end="url(#ivp-s4-a)"/>
<text x="435" y="164" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11">where id = $1</text>
<text x="435" y="186" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11">200 with the invoice of B</text>
<rect x="10" y="214" width="620" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/><text x="320.0" y="233" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11">broken: the owner was never compared</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 378" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 4">
<defs><marker id="ivp-s4-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="4" width="150" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.4" />
<text x="79" y="26" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">Account B</text>
<text x="79" y="45" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">owns invoice 7c9e</text>
<rect x="218" y="4" width="150" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4" />
<text x="293" y="26" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">Account A</text>
<text x="293" y="45" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">the tester</text>
<rect x="111" y="112" width="150" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4" />
<text x="186" y="134" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">API</text>
<text x="186" y="153" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">invoice handler</text>
<rect x="111" y="212" width="150" height="52" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4" />
<text x="186" y="234" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">Database</text>
<text x="186" y="253" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">7c9e: owner B</text>
<path d="M170 164 L170 210" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#ivp-s4-a)" />
<path d="M202 212 L202 166" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#ivp-s4-a)" />
<path d="M261 144 L318 144 Q326 144 326 136 L326 58" fill="none" stroke="var(--acc)" stroke-width="2" stroke-dasharray="4 4" marker-end="url(#ivp-s4-a)" />
<text x="186" y="290" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">where id = $1</text>
<text x="186" y="310" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">200 with the invoice of B</text>
<rect x="4" y="324" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="350.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">broken: the owner was never compared</text>
</svg>
:::
:::step "With the caller in the query, the same request matches no row and the answer is not found."
<svg viewBox="0 0 640 254" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 5">
<defs><marker id="ivp-s5-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="20" width="150" height="48" rx="8" fill="none" stroke="var(--line)" stroke-width="1.4"/><text x="85.0" y="41.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">Account B</text><text x="85.0" y="57.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">owns invoice 7c9e</text>
<rect x="10" y="150" width="150" height="48" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/><text x="85.0" y="171.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">Account A</text><text x="85.0" y="187.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">the tester</text>
<rect x="250" y="84" width="130" height="50" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/><text x="315.0" y="106.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">API</text><text x="315.0" y="122.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">invoice handler</text>
<rect x="470" y="84" width="160" height="50" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4"/><text x="550.0" y="106.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">Database</text><text x="550.0" y="122.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">7c9e: owner B</text>
<path d="M380 100 L466 100" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#ivp-s5-a)"/>
<path d="M250 130 L164 186" fill="none" stroke="var(--acc)" stroke-width="2" stroke-dasharray="4 4" marker-end="url(#ivp-s5-a)"/>
<text x="435" y="164" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11">where id = $1 and owner_id = $2</text>
<text x="435" y="186" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11">no row, so 404</text>
<rect x="10" y="214" width="620" height="30" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1"/><text x="320.0" y="233" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11">fixed: ownership is part of the lookup</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 378" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 5">
<defs><marker id="ivp-s5-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="4" width="150" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.4" />
<text x="79" y="26" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">Account B</text>
<text x="79" y="45" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">owns invoice 7c9e</text>
<rect x="218" y="4" width="150" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4" />
<text x="293" y="26" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">Account A</text>
<text x="293" y="45" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">the tester</text>
<rect x="111" y="112" width="150" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4" />
<text x="186" y="134" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">API</text>
<text x="186" y="153" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">invoice handler</text>
<rect x="111" y="212" width="150" height="52" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4" />
<text x="186" y="234" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">Database</text>
<text x="186" y="253" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">7c9e: owner B</text>
<path d="M170 164 L170 210" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#ivp-s5-a)" />
<path d="M261 144 L318 144 Q326 144 326 136 L326 58" fill="none" stroke="var(--acc)" stroke-width="2" stroke-dasharray="4 4" marker-end="url(#ivp-s5-a)" />
<text x="186" y="290" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">where id = $1 and owner_id = $2</text>
<text x="186" y="310" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">no row, so 404</text>
<rect x="4" y="324" width="364" height="44" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1" />
<text x="186" y="350.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">fixed: ownership is part of the lookup</text>
</svg>
:::
:::

Verbs are only one axis. The same object is usually reachable through several doors, and each
door has its own handler.

:::matrix
| Surface | What to try | Common oversight |
|---|---|---|
| Read | Fetch the other account's object | Detail view checked, export or PDF not |
| Update | Change a harmless field | Only the read path was reviewed |
| Delete | Remove a disposable test object | Assumed unreachable from the UI |
| Nested | A valid parent with a foreign child ID | Parent checked, child trusted |
| Body fields | A foreign owner or account ID in JSON | Client value copied into the row |
| Bulk | A list of IDs mixing both accounts | Only the first element checked |
:::

:::callout warn "Nested routes mislead"
In a path like `/projects/{p}/files/{f}`, checking that the caller may open project `p` says
nothing unless the query also requires that file `f` belongs to `p`.
:::

:::section closing it
:::

## The fix

:::cards
:::card gateway "Authorize on every handler" "owns: object ownership"
- resolve resource → owner tenant/user
- deny by default
Middleware auth ≠ resource auth. Check ownership *after* you load the row.
:::
:::card delivery "Opaque IDs at the edge" "owns: public references"
- signed tokens / capability URLs
- separate internal vs external IDs
Defense in depth — but never skip server-side checks.
:::
:::

The sturdiest version puts the ownership condition into the query, so that a row belonging to
someone else simply does not exist from this caller's point of view.

```rust filename="invoices.rs"
let invoice = sqlx::query_as("select * from invoices where id = $1 and owner_id = $2")
    .bind(id)
    .bind(user.id)
    .fetch_optional(&db)
    .await?
    .ok_or(ApiError::NotFound)?;
```

:::callout tip "404 or 403"
Answering *not found* for another tenant's object avoids confirming that it exists. Use *forbidden*
where the caller is allowed to know about the object but not to perform this action.
:::

Then make it difficult to forget. A repository whose only read method demands the caller turns a
missing check into a compile error.

```rust filename="repo.rs"
trait InvoiceRepository {
    /// There is deliberately no `find(id)`: every read names who is asking.
    async fn find_for(&self, caller: &CurrentUser, id: InvoiceId)
        -> Result<Option<Invoice>, RepoError>;
}
```

:::accordion 1 "Defence in depth" "What backs up the query condition" teal
:::decision One policy function
Sharing rules grow: owners, team members, support staff. Keep them in one place that every
handler calls, so a new role is added once.
:::
:::decision Row level security
Postgres can enforce a tenant condition on every statement. Table owners and superusers bypass
it by default, so connect as a lesser role or force it, and set the tenant per transaction so a
pooled connection cannot carry it to the next request.
:::
:::decision Deny by default
A new route should be unreachable until someone states who may use it.
:::
:::

:::mermaid
flowchart LR
  R["Request"] --> A{"Valid session?"}
  A -- no --> U["401"]
  A -- yes --> L["Load scoped to caller"]
  L --> F{"Row found?"}
  F -- no --> N["404"]
  F -- yes --> P{"Action allowed?"}
  P -- no --> D["403"]
  P -- yes --> OK["200"]
:::

:::signals
:::signal The check belongs to the data
Gateways and middleware know the route. Only code that has the row knows its owner.
:::
:::signal Writes need their own check
Permission to view an object is not permission to change or destroy it.
:::
:::signal Client-supplied ownership is a claim
Take the owner from the session. Ignore or reject an owner ID arriving in a request body.
:::
:::

### Keeping it fixed

One integration test per resource pays for itself. Create two users, let the first create the
object, and assert that the second receives a refusal for each verb.

```rust filename="access_tests.rs"
#[tokio::test]
async fn another_user_cannot_read_or_delete_my_invoice() {
    let app = TestApp::spawn().await;
    let (alice, bob) = (app.sign_up("alice").await, app.sign_up("bob").await);
    let id = alice.create_invoice().await;

    assert_eq!(bob.get(&format!("/api/v1/invoices/{id}")).await.status(), 404);
    assert_eq!(bob.delete(&format!("/api/v1/invoices/{id}")).await.status(), 404);
    assert_eq!(alice.get(&format!("/api/v1/invoices/{id}")).await.status(), 200);
}
```

The last assertion matters. Without it, a route that refuses everyone would pass.

:::details "What scanners miss here"
An automated scanner can see that a request returned 200. It cannot know that this particular
invoice should have been invisible to this particular user. That knowledge is in your product
rules, so the test has to come from you.
:::

:::stack
Scoped queries | Ownership lives in the where clause
Policy function | One definition of who may do what
Row level security | A second net inside the database
Two-account tests | Proof that survives refactoring
Access logs | Repeated 404s from one account stand out
:::

:::quote
An ID answers "which one". It never answers "may I".
:::

:::icon-cards accent
shield | Check the object | Every handler, every verb, every nested ID
layers | Back it up | Scoped repositories and database policies
terminal | Test with two users | Assert refusals, and that the owner still succeeds
book | Write it down | State the sharing rules where reviewers can find them
:::

For a network-layer cousin of "trust the wrong boundary," see [SSRF walkthrough](/writing/ssrf-to-internal-dashboards).
