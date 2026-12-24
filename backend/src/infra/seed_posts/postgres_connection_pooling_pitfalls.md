:::meta-pills
Poolers | PgBouncer, RDS Proxy, serverless
Main choice | pool mode
Classic failure | missing prepared statement
Rule | know where your session state lives
:::

Connection poolers (PgBouncer, RDS Proxy, serverless Postgres) fix "too many connections"
and create a new class of **works on my laptop** bugs. Most of them involve transactions,
prepared statements, and which pool *mode* you're in.

The problem they solve is real. Postgres starts a separate server process for every connection, and each one holds memory and takes a place in shared bookkeeping. The default `max_connections` is 100. A handful of application instances, each with its own pool, plus workers, migrations and a person with `psql` open, can use that up quickly. Once it is gone, new clients are refused outright.

A pooler sits in the middle and lets many client connections share a few server connections. That works because most connections are idle most of the time.

:::diagram "Many client connections funnelled into a few server processes"
<svg viewBox="0 0 640 252" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Five clients connect to a pooler, which shares two Postgres server processes between them">
<defs><marker id="pcp-fig" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="20" y="14" width="130" height="30" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="85.0" y="33.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">client 1</text>
<path d="M152 29 L236 92" fill="none" stroke="var(--dim)" stroke-width="1" marker-end="url(#pcp-fig)"/>
<rect x="20" y="58" width="130" height="30" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="85.0" y="77.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">client 2</text>
<path d="M152 73 L236 104" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#pcp-fig)"/>
<rect x="20" y="102" width="130" height="30" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="85.0" y="121.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">client 3</text>
<path d="M152 117 L236 116" fill="none" stroke="var(--dim)" stroke-width="1" marker-end="url(#pcp-fig)"/>
<rect x="20" y="146" width="130" height="30" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="85.0" y="165.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">client 4</text>
<path d="M152 161 L236 128" fill="none" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#pcp-fig)"/>
<rect x="20" y="190" width="130" height="30" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="85.0" y="209.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">client 5</text>
<path d="M152 205 L236 140" fill="none" stroke="var(--dim)" stroke-width="1" marker-end="url(#pcp-fig)"/>
<rect x="240" y="56" width="140" height="120" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="310.0" y="113.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">pooler</text>
<text x="310.0" y="129.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">waits are cheap</text>
<rect x="470" y="56" width="150" height="36" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="545.0" y="78.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">backend 1</text>
<rect x="470" y="140" width="150" height="36" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="545.0" y="162.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">backend 2</text>
<path d="M382 90 L466 74" fill="none" stroke="var(--acc)" stroke-width="1.8" marker-end="url(#pcp-fig)"/>
<path d="M382 142 L466 158" fill="none" stroke="var(--acc)" stroke-width="1.8" marker-end="url(#pcp-fig)"/>
<text x="545" y="204" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">Postgres</text>
<text x="85" y="240" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">many clients</text>
<text x="545" y="240" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">few processes</text>
</svg>
:::

:::signals
:::signal Connections are expensive
Each one is a server process with its own memory, caches and prepared statements.
:::
:::signal Idle is the normal state
Between queries a client connection usually does nothing, so its server connection can serve someone else.
:::
:::signal Sharing has a price
Anything a session remembers can now be seen by the wrong client, or be missing for the right one.
:::
:::

:::section choosing a mode
:::

## Session vs transaction pooling

**Session mode** — one server connection per client for the whole client session. Safest;
least multiplexing.

**Transaction mode** — server connection assigned only for the duration of a transaction.
Between transactions, session state (prepared statements, `SET`, temp tables) is lost or
shared wrongly.

PgBouncer also has a third mode, statement pooling, which hands the server connection back after every statement and therefore rejects transactions that span more than one. It suits very few applications.

:::tabs
:::tab "Session"
:::concept dist "One client, one server connection"
The assignment lasts until the client disconnects. Everything behaves as if there were no pooler. The gain is smaller: it helps with connection churn, not with many idle clients.
:::
:::
:::tab "Transaction"
:::concept dist "Borrow for one transaction"
The server connection goes back to the pool at commit or rollback. Many more clients can be served, but state that outlives a transaction is no longer yours.
:::
:::
:::tab "Statement"
:::concept dist "Borrow for one statement"
The most aggressive sharing. Multi-statement transactions are refused, so it only fits autocommit workloads.
:::
:::
:::

:::callout ⚠ "Gotcha"
ORMs that prepare statements implicitly + PgBouncer transaction pooling = `prepared statement
"foo" does not exist` at 3am under load.
:::

It shows up under load and not on a laptop for a simple reason. With one developer and little traffic, the pooler tends to hand back the same server connection every time, so the statement is still there. With many clients, the next transaction lands somewhere else.

:::diagram-sequence
:::step "Client A starts a transaction. The pooler lends it server connection S1."
<svg viewBox="0 0 640 256" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 1">
<defs><marker id="pcp-s1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="20" y="36" width="140" height="54" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="90.0" y="60.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Client A</text>
<text x="90.0" y="76.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">BEGIN</text>
<rect x="20" y="150" width="140" height="54" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="90.0" y="174.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Client B</text>
<text x="90.0" y="190.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">idle</text>
<rect x="250" y="36" width="130" height="168" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="315.0" y="117.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">PgBouncer</text>
<text x="315.0" y="133.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">transaction</text>
<rect x="470" y="36" width="150" height="54" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="545.0" y="60.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">server S1</text>
<text x="545.0" y="76.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">lent to A</text>
<rect x="470" y="150" width="150" height="54" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="545.0" y="174.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">server S2</text>
<text x="545.0" y="190.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">free</text>
<path d="M162 63 L246 63" fill="none" stroke="var(--acc)" stroke-width="1.8" marker-end="url(#pcp-s1)"/>
<path d="M382 63 L466 63" fill="none" stroke="var(--acc)" stroke-width="1.8" marker-end="url(#pcp-s1)"/>
<text x="320" y="240" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">a loan lasts for one transaction</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 302" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 1">
<defs><marker id="pcp-s1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="4" width="150" height="54" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="79" y="27" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Client A</text>
<text x="79" y="46" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">BEGIN</text>
<rect x="218" y="4" width="150" height="54" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="293" y="27" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Client B</text>
<text x="293" y="46" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">idle</text>
<rect x="4" y="104" width="364" height="56" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">PgBouncer</text>
<text x="186" y="147" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">transaction</text>
<rect x="4" y="206" width="150" height="54" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="79" y="229" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">server S1</text>
<text x="79" y="248" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">lent to A</text>
<rect x="218" y="206" width="150" height="54" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="293" y="229" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">server S2</text>
<text x="293" y="248" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">free</text>
<path d="M79 60 L79 101" fill="none" stroke="var(--acc)" stroke-width="1.8" marker-end="url(#pcp-s1)" />
<path d="M79 162 L79 203" fill="none" stroke="var(--acc)" stroke-width="1.8" marker-end="url(#pcp-s1)" />
<text x="186" y="288" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">a loan lasts for one transaction</text>
</svg>
:::
:::step "A prepares a statement named foo. It is stored inside the S1 backend, not in the pooler or the client."
<svg viewBox="0 0 640 256" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 2">
<defs><marker id="pcp-s2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="20" y="36" width="140" height="54" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="90.0" y="60.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Client A</text>
<text x="90.0" y="76.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">PREPARE foo</text>
<rect x="20" y="150" width="140" height="54" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="90.0" y="174.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Client B</text>
<text x="90.0" y="190.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">idle</text>
<rect x="250" y="36" width="130" height="168" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="315.0" y="117.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">PgBouncer</text>
<text x="315.0" y="133.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">transaction</text>
<rect x="470" y="36" width="150" height="54" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="545.0" y="60.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">server S1</text>
<text x="545.0" y="76.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">has foo</text>
<rect x="470" y="150" width="150" height="54" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="545.0" y="174.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">server S2</text>
<text x="545.0" y="190.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">free</text>
<path d="M162 63 L246 63" fill="none" stroke="var(--acc)" stroke-width="1.8" marker-end="url(#pcp-s2)"/>
<path d="M382 63 L466 63" fill="none" stroke="var(--acc)" stroke-width="1.8" marker-end="url(#pcp-s2)"/>
<text x="320" y="240" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">prepared statements are session state</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 302" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 2">
<defs><marker id="pcp-s2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="4" width="150" height="54" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="79" y="27" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Client A</text>
<text x="79" y="46" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">PREPARE foo</text>
<rect x="218" y="4" width="150" height="54" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="293" y="27" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Client B</text>
<text x="293" y="46" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">idle</text>
<rect x="4" y="104" width="364" height="56" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">PgBouncer</text>
<text x="186" y="147" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">transaction</text>
<rect x="4" y="206" width="150" height="54" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="79" y="229" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">server S1</text>
<text x="79" y="248" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">has foo</text>
<rect x="218" y="206" width="150" height="54" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="293" y="229" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">server S2</text>
<text x="293" y="248" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">free</text>
<path d="M79 60 L79 101" fill="none" stroke="var(--acc)" stroke-width="1.8" marker-end="url(#pcp-s2)" />
<path d="M79 162 L79 203" fill="none" stroke="var(--acc)" stroke-width="1.8" marker-end="url(#pcp-s2)" />
<text x="186" y="288" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">prepared statements are session state</text>
</svg>
:::
:::step "A commits. S1 goes back to the pool, still remembering foo. A still believes it has foo."
<svg viewBox="0 0 640 256" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 3">
<defs><marker id="pcp-s3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="20" y="36" width="140" height="54" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="90.0" y="60.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Client A</text>
<text x="90.0" y="76.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">COMMIT</text>
<rect x="20" y="150" width="140" height="54" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="90.0" y="174.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Client B</text>
<text x="90.0" y="190.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">idle</text>
<rect x="250" y="36" width="130" height="168" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="315.0" y="117.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">PgBouncer</text>
<text x="315.0" y="133.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">transaction</text>
<rect x="470" y="36" width="150" height="54" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="545.0" y="60.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">server S1</text>
<text x="545.0" y="76.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">free, has foo</text>
<rect x="470" y="150" width="150" height="54" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="545.0" y="174.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">server S2</text>
<text x="545.0" y="190.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">free</text>
<text x="320" y="240" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">the client session goes on, the loan is over</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 302" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 3">
<defs><marker id="pcp-s3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="4" width="150" height="54" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="79" y="27" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Client A</text>
<text x="79" y="46" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">COMMIT</text>
<rect x="218" y="4" width="150" height="54" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="293" y="27" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Client B</text>
<text x="293" y="46" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">idle</text>
<rect x="4" y="104" width="364" height="56" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">PgBouncer</text>
<text x="186" y="147" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">transaction</text>
<rect x="4" y="206" width="150" height="54" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="79" y="229" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">server S1</text>
<text x="79" y="248" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">free, has foo</text>
<rect x="218" y="206" width="150" height="54" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="293" y="229" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">server S2</text>
<text x="293" y="248" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">free</text>
<text x="186" y="288" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">the client session goes on, the loan is over</text>
</svg>
:::
:::step "Client B starts a transaction and is lent S1."
<svg viewBox="0 0 640 256" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 4">
<defs><marker id="pcp-s4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="20" y="36" width="140" height="54" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="90.0" y="60.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Client A</text>
<text x="90.0" y="76.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">thinking</text>
<rect x="20" y="150" width="140" height="54" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="90.0" y="174.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">Client B</text>
<text x="90.0" y="190.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">BEGIN</text>
<rect x="250" y="36" width="130" height="168" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="315.0" y="117.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">PgBouncer</text>
<text x="315.0" y="133.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">transaction</text>
<rect x="470" y="36" width="150" height="54" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="545.0" y="60.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">server S1</text>
<text x="545.0" y="76.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">lent to B</text>
<rect x="470" y="150" width="150" height="54" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="545.0" y="174.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">server S2</text>
<text x="545.0" y="190.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">free</text>
<path d="M162 177 L246 177" fill="none" stroke="var(--fnc)" stroke-width="1.8" marker-end="url(#pcp-s4)"/>
<path d="M382 160 L466 80" fill="none" stroke="var(--fnc)" stroke-width="1.8" marker-end="url(#pcp-s4)"/>
<text x="320" y="240" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">if B also prepares foo here: error 42P05</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 302" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 4">
<defs><marker id="pcp-s4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="4" width="150" height="54" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="79" y="27" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Client A</text>
<text x="79" y="46" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">thinking</text>
<rect x="218" y="4" width="150" height="54" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="293" y="27" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">Client B</text>
<text x="293" y="46" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">BEGIN</text>
<rect x="4" y="104" width="364" height="56" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">PgBouncer</text>
<text x="186" y="147" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">transaction</text>
<rect x="4" y="206" width="150" height="54" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="79" y="229" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">server S1</text>
<text x="79" y="248" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">lent to B</text>
<rect x="218" y="206" width="150" height="54" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="293" y="229" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">server S2</text>
<text x="293" y="248" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">free</text>
<path d="M293 60 L293 101" fill="none" stroke="var(--fnc)" stroke-width="1.8" marker-end="url(#pcp-s4)" />
<path d="M270 162 L270 176 Q270 184 262 184 L108 184 Q100 184 100 192 L100 203" fill="none" stroke="var(--fnc)" stroke-width="1.8" marker-end="url(#pcp-s4)" />
<text x="186" y="288" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">if B also prepares foo here: error 42P05</text>
</svg>
:::
:::step "A runs its next transaction. S1 is busy, so the pooler lends S2, which has never heard of foo."
<svg viewBox="0 0 640 256" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 5">
<defs><marker id="pcp-s5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="20" y="36" width="140" height="54" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="90.0" y="60.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Client A</text>
<text x="90.0" y="76.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">EXECUTE foo</text>
<rect x="20" y="150" width="140" height="54" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="90.0" y="174.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">Client B</text>
<text x="90.0" y="190.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">working</text>
<rect x="250" y="36" width="130" height="168" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="315.0" y="117.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">PgBouncer</text>
<text x="315.0" y="133.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">transaction</text>
<rect x="470" y="36" width="150" height="54" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="545.0" y="60.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">server S1</text>
<text x="545.0" y="76.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">lent to B</text>
<rect x="470" y="150" width="150" height="54" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="545.0" y="174.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">server S2</text>
<text x="545.0" y="190.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">no foo</text>
<path d="M162 63 L246 63" fill="none" stroke="var(--acc)" stroke-width="1.8" marker-end="url(#pcp-s5)"/>
<path d="M162 177 L246 177" fill="none" stroke="var(--fnc)" stroke-width="1.8" marker-end="url(#pcp-s5)"/>
<path d="M382 160 L466 80" fill="none" stroke="var(--fnc)" stroke-width="1.8" marker-end="url(#pcp-s5)"/>
<path d="M382 80 L466 160" fill="none" stroke="var(--acc)" stroke-width="1.8" marker-end="url(#pcp-s5)"/>
<text x="320" y="240" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">S2 knows nothing about foo</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 302" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 5">
<defs><marker id="pcp-s5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="4" width="150" height="54" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="79" y="27" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Client A</text>
<text x="79" y="46" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">EXECUTE foo</text>
<rect x="218" y="4" width="150" height="54" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="293" y="27" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">Client B</text>
<text x="293" y="46" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">working</text>
<rect x="4" y="104" width="364" height="56" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">PgBouncer</text>
<text x="186" y="147" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">transaction</text>
<rect x="4" y="206" width="150" height="54" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="79" y="229" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">server S1</text>
<text x="79" y="248" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">lent to B</text>
<rect x="218" y="206" width="150" height="54" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="293" y="229" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">server S2</text>
<text x="293" y="248" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">no foo</text>
<path d="M79 60 L79 101" fill="none" stroke="var(--acc)" stroke-width="1.8" marker-end="url(#pcp-s5)" />
<path d="M293 60 L293 101" fill="none" stroke="var(--fnc)" stroke-width="1.8" marker-end="url(#pcp-s5)" />
<path d="M270 162 L270 176 Q270 184 262 184 L108 184 Q100 184 100 192 L100 203" fill="none" stroke="var(--fnc)" stroke-width="1.8" marker-end="url(#pcp-s5)" />
<path d="M79 162 L79 168 Q79 174 87 174 L285 174 Q293 174 293 182 L293 203" fill="none" stroke="var(--acc)" stroke-width="1.8" marker-end="url(#pcp-s5)" />
<text x="186" y="288" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">S2 knows nothing about foo</text>
</svg>
:::
:::step "S2 rejects the call with error 26000: the prepared statement does not exist."
<svg viewBox="0 0 640 256" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 6">
<defs><marker id="pcp-s6" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="20" y="36" width="140" height="54" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="90.0" y="60.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Client A</text>
<text x="90.0" y="76.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">error 26000</text>
<rect x="20" y="150" width="140" height="54" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="90.0" y="174.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">Client B</text>
<text x="90.0" y="190.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">working</text>
<rect x="250" y="36" width="130" height="168" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="315.0" y="117.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">PgBouncer</text>
<text x="315.0" y="133.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">transaction</text>
<rect x="470" y="36" width="150" height="54" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="545.0" y="60.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">server S1</text>
<text x="545.0" y="76.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">lent to B</text>
<rect x="470" y="150" width="150" height="54" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="545.0" y="174.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">server S2</text>
<text x="545.0" y="190.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">ERROR</text>
<path d="M466 168 L386 88" fill="none" stroke="var(--acc)" stroke-width="1.8" marker-end="url(#pcp-s6)"/>
<path d="M246 63 L166 63" fill="none" stroke="var(--acc)" stroke-width="1.8" marker-end="url(#pcp-s6)"/>
<text x="320" y="240" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">it only happens when the loans get shuffled</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 302" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 6">
<defs><marker id="pcp-s6" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="4" width="150" height="54" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="79" y="27" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Client A</text>
<text x="79" y="46" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">error 26000</text>
<rect x="218" y="4" width="150" height="54" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="293" y="27" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">Client B</text>
<text x="293" y="46" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">working</text>
<rect x="4" y="104" width="364" height="56" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">PgBouncer</text>
<text x="186" y="147" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">transaction</text>
<rect x="4" y="206" width="150" height="54" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="79" y="229" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">server S1</text>
<text x="79" y="248" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">lent to B</text>
<rect x="218" y="206" width="150" height="54" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="293" y="229" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">server S2</text>
<text x="293" y="248" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">ERROR</text>
<path d="M293 204 L293 182 Q293 174 285 174 L87 174 Q79 174 79 169 L79 164" fill="none" stroke="var(--acc)" stroke-width="1.8" marker-end="url(#pcp-s6)" />
<path d="M79 102 L79 61" fill="none" stroke="var(--acc)" stroke-width="1.8" marker-end="url(#pcp-s6)" />
<text x="186" y="288" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">it only happens when the loans get shuffled</text>
</svg>
:::
:::

Two error codes are worth knowing, because they describe opposite sides of the same mix-up. `26000` is raised when you execute a prepared statement that this server connection has never seen. `42P05` is raised when you try to prepare a name that already exists on it, because another client left it there.

:::matrix
| Feature | Session mode | Transaction mode |
|---|---|---|
| `SET` and `RESET` | Works | Leaks to whoever gets the connection next |
| `SET LOCAL` inside a transaction | Works | Works |
| Protocol-level prepared statements | Works | Needs PgBouncer 1.21 or newer with `max_prepared_statements` set |
| SQL `PREPARE` and `DEALLOCATE` | Works | Not supported |
| `LISTEN` | Works | Not supported |
| Session advisory locks | Works | Not supported |
| Transaction advisory locks | Works | Works |
| Temp tables kept across transactions | Works | Not supported |
:::

:::callout info "Newer PgBouncer changes the story, partly"
From 1.21, PgBouncer can track protocol-level prepared statements and prepare them on whichever server connection a client is given. Check the version you actually run, and the `max_prepared_statements` setting, before relying on it. It does not cover statements prepared with SQL `PREPARE`.
:::

:::details "What if my pooler cannot track prepared statements?"
Most drivers can be told not to keep named statements. In sqlx, for example, the connection options have a statement cache capacity setting. You give up the saving from reusing a parsed statement and gain a connection that does not care which server it lands on. Turn it off deliberately, and measure.
:::

:::section under load
:::

## Symptoms under load

:::timeline
1 Intermittent `42P05` / missing prepared statement — pool mode mismatch.
2 `SET search_path` or timezone "randomly" wrong — session state leaked across clients.
3 Idle-in-transaction timeouts — long requests hold pool slots; everything else queues.
4 Planner surprises after deploy — new query shapes without updated stats (see [EXPLAIN](/writing/reading-postgres-explain-analyze)).
:::

The third one deserves a closer look, because it turns a slow dependency into a full outage. A request opens a transaction, then calls a payment service or sends an email before committing. The server connection sits idle but unavailable. Ten such requests and a pool of ten is gone, and every other request waits behind them, including ones that would have taken a millisecond.

:::accordion 3 "The pool is exhausted: now what" "work from the outside in" amber open
:::decision Look at the pooler
In the PgBouncer admin console, SHOW POOLS lists active and waiting clients, server connections and the longest wait. Waiting clients with no idle servers means the pool is the bottleneck.
:::
:::decision Look at Postgres
The pg_stat_activity view shows each backend's state and when its transaction began. Rows that say idle in transaction point at application code holding a transaction open.
:::
:::decision Fix the code path
Move network calls outside the transaction. Commit what you must, call the outside service, then open a second short transaction to record the result.
:::
:::decision Set guard rails
Timeouts for statements, idle transactions and pool waits turn a silent pile-up into a quick, visible error.
:::
:::

```sql filename="guards.sql"
ALTER ROLE app SET statement_timeout = '5s';
ALTER ROLE app SET idle_in_transaction_session_timeout = '10s';
ALTER ROLE app SET lock_timeout = '2s';
```

The values are examples, not advice. Pick them from what your slowest legitimate query needs. Setting them on the role means every new server connection has them, with no `SET` from the client that could leak or vanish.

:::callout warn "Leaked settings are a security matter too"
If an application uses a session variable to say which tenant is asking, and row-level security reads it, then a variable left behind on a shared connection can show one customer's rows to another. Use `SET LOCAL` inside the transaction, so the value ends with it.
:::

## How big should a pool be

Bigger is not better. A database server has a fixed number of cores and a fixed amount of disk throughput. Past the point where those are busy, extra active connections only queue inside the server, where they contend for locks and memory, instead of queuing in the pooler, where waiting is cheap.

A useful way to think about it is Little's law: the average number of connections in use equals the rate of transactions multiplied by how long each one holds a connection.

:::math
L = \lambda \cdot W
:::

Suppose an application runs 500 transactions a second and each holds a connection for 10 ms. On average five connections are busy. If a slow outside call stretches the hold time to 200 ms, the same traffic needs a hundred. The traffic did not change. The hold time did, which is why shortening transactions beats enlarging pools.

:::grid
:::gitem default_pool_size
Server connections PgBouncer allows for each user and database pair. Several pairs add up.
:::
:::gitem max_client_conn
How many clients PgBouncer will accept. It can be far larger than the pool.
:::
:::gitem reserve_pool_size
A few extra server connections used when clients have waited too long.
:::
:::gitem query_wait_timeout
How long a client may wait for a server connection before it gets an error.
:::
:::

:::callout tip "Count every pool"
Add up instances multiplied by pool size, then add workers, cron jobs, migrations and admin sessions. The total has to stay under `max_connections` with room to spare, including during a rolling deploy, when old and new instances run side by side.
:::

## Practical defaults

- App servers → **session mode** unless you truly understand transaction pooling.
- Use PgBouncer `pool_mode = session` for ORMs; transaction mode for stateless micro-handlers only.
- Size pools from **Postgres `max_connections`**, not "one pool entry per thread."

:::cards
:::card blue "web requests" "owns: short transactions"
- transaction mode candidate
Many clients and brief work. A good fit for transaction pooling once you have checked the session features you use.
:::
:::card green "listeners" "owns: long-lived sessions"
- direct or session mode
LISTEN and session advisory locks need a connection that stays yours. Connect these straight to Postgres.
:::
:::card pink "migrations" "owns: schema changes"
- direct connection
Migration tools often rely on session locks, so keep them away from transaction pooling.
:::
:::

Nothing stops you using several of these at once: one pooled address for request traffic and a direct address for the few jobs that need a real session.

:::details "What about RDS Proxy and serverless poolers?"
The same questions apply under other names. RDS Proxy keeps a client pinned to one server connection when it detects certain session state, which stays correct but quietly removes the sharing you were paying for. With any managed pooler, read which features it supports and watch whether connections are really being reused.
:::

Before you switch modes, test with concurrency. One client against an empty staging system will pass every time.

:::mermaid
flowchart LR
  A[Which session features do you use?] --> B{Any that outlive a transaction?}
  B -- yes --> C[Session mode or a direct connection]
  B -- no --> D[Transaction mode]
  D --> E[Load test with many clients and a small pool]
:::

:::eyebrow take these with you
:::

:::icon-cards accent
network | Know the mode | It decides what a connection remembers for you.
clock | Keep transactions short | Hold time drives how many connections you need.
shield | Scope state locally | Prefer SET LOCAL and transaction locks on shared connections.
flag | Watch the queue | Waiting clients are the early warning.
:::

[SKIP LOCKED workers](/writing/what-skip-locked-actually-does) still need sane pool sizing —
a fast dequeue loop with 500 idle connections helps nobody.
