Server-Side Request Forgery turns *your* server into *my* HTTP client. Point it at
`169.254.169.254` and a cloud metadata service hands over credentials. Here's a
real-shaped walkthrough of how a benign-looking feature became a full read of an
internal network. It starts where every engagement does — [[recon-and-enumeration]] —
and ends in the write-up rules from [[writing-a-report-that-gets-read]].

:::meta-pills
Class | Server-Side Request Forgery
Entry point | Link preview
Worst case here | Cloud credentials and internal dashboards
Primary fix | Check the resolved IP, then pin it
:::

This article is written for the people who have to close the hole. It explains why the bug
exists, why the first fix most teams write does not hold, and what a fetcher that does hold
looks like. The attacker's steps appear only in as much detail as a defender needs to
recognise them in a design review or a log.

:::callout info "The one-sentence version"
If a user can influence *where* your server connects, the user borrows your server's network
position, and every system that trusts that position now trusts the user.
:::

:::section the shape of the bug
:::

## The entry point

A "link preview" endpoint fetched any URL the user submitted and rendered its
`<title>` and `og:image`. Classic SSRF surface.

```http filename="request.http" highlight="2"
POST /api/preview HTTP/1.1
{ "url": "http://169.254.169.254/latest/meta-data/iam/security-credentials/" }
```

:::callout ⚠ "Why this is dangerous"
The metadata endpoint requires no authentication — it trusts the network position.
A server that fetches attacker-controlled URLs *is* that trusted position.
:::

The feature looks harmless because its author pictured the input as "a web page somewhere on
the internet". The code never says so. An HTTP client will happily connect to whatever address
a name resolves to, whether that address belongs to a news site, to another service in the same
private network, or to a process listening on the server's own loopback interface. None of those
destinations can see that the request began with a stranger. They see a connection from a
trusted machine.

:::diagram "A firewall filters who may come in. SSRF asks a machine that is already inside to make the call."
<svg viewBox="0 0 640 230" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="A firewall blocks the direct path, while the web server reaches internal services on the caller behalf">
<defs><marker id="sid-d-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="90" width="110" height="50" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4"/><text x="65.0" y="112.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">Outsider</text><text x="65.0" y="128.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">internet</text>
<line x1="165" y1="10" x2="165" y2="220" stroke="var(--dim)" stroke-width="2" stroke-dasharray="6 5"/>
<text x="172" y="20" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">firewall</text>
<rect x="230" y="90" width="140" height="50" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/><text x="300.0" y="112.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">Web server</text><text x="300.0" y="128.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">trusted inside</text>
<rect x="460" y="30" width="170" height="50" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.4"/><text x="545.0" y="52.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">Dashboard</text><text x="545.0" y="68.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">internal only</text>
<rect x="460" y="150" width="170" height="50" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.4"/><text x="545.0" y="172.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">Metadata service</text><text x="545.0" y="188.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">link-local</text>
<path d="M120 115 L226 115" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#sid-d-a)"/>
<path d="M370 105 L456 60" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#sid-d-a)"/>
<path d="M370 127 L456 172" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#sid-d-a)"/>
<path d="M65 90 C65 30 110 30 150 34" fill="none" stroke="var(--dim)" stroke-width="1.4" stroke-dasharray="4 4"/>
<text x="152" y="39" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="16">✕</text>
<text x="70" y="22" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">direct: blocked</text>
<text x="196" y="168" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="10.5">allowed</text>
<text x="315" y="200" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11">fetches for the caller</text>
</svg>
:::

That picture is why perimeter controls do not help. The firewall is doing its job: it blocks the
outside caller from reaching the dashboard. It has no rule against the web server reaching it,
because the web server is supposed to be allowed to talk to internal things.

### Where else the same shape hides

Link previews are only the most obvious case. Any feature where the server dereferences a
location chosen by someone else has the same property.

:::grid
:::gitem Webhooks
The customer registers a callback URL and your workers POST to it, often with retries.
:::
:::gitem Import from URL
Avatar, feed or document import that downloads whatever address was typed.
:::
:::gitem Server-side rendering to PDF
A headless browser loads HTML that can reference images, frames and stylesheets by URL.
:::
:::gitem Image proxies
A resizing service takes the source address as a query parameter.
:::
:::gitem Single sign-on setup
A tenant supplies a metadata or discovery URL that your backend fetches.
:::
:::gitem XML parsers
External entities can make a parser open network connections, unless that is switched off.
:::
:::

:::aside 🧭 "Reviewer's habit"
When reading a design, search for the words "fetch", "callback", "import" and "preview". Each
one is a place to ask who picks the destination.
:::

Some of these never show the response to the caller. That variant is usually called *blind* SSRF.
It is less convenient for an attacker but still real: differences in status, error text or
response time can reveal whether something is listening, and a request that changes state does
its damage whether or not anyone reads the reply.

:::section how one request becomes many
:::

## Escalation path

:::timeline
1 Confirm SSRF — fetch a server you control, see the request land.
2 Probe internal ranges — 169.254.169.254, 10.0.0.0/8, localhost ports.
3 Read IAM creds — temporary keys from the metadata service.
4 Pivot — use the keys against internal dashboards and S3.
:::

Each step only needs the one before it. The diagram below walks the chain and marks where a
defender could have broken it.

:::diagram-sequence
:::step "Confirm. The preview fetches a server the tester controls, and the request arrives from the web app. The destination is the caller's choice."
<svg viewBox="0 0 640 286" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 1">
<defs><marker id="sid-s1-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="96" width="110" height="50" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4"/><text x="65.0" y="118.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">Outsider</text><text x="65.0" y="134.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">any account</text>
<rect x="180" y="96" width="140" height="50" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/><text x="250.0" y="118.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">Web app</text><text x="250.0" y="134.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">link preview</text>
<path d="M120 121 L176 121" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#sid-s1-a)"/>
<rect x="450" y="14" width="180" height="44" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/><text x="540.0" y="33.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">Your test server</text><text x="540.0" y="49.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">public, you watch it</text>
<path d="M320 121 L446 36" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#sid-s1-a)"/>
<rect x="450" y="72" width="180" height="44" rx="8" fill="none" stroke="var(--line)" stroke-width="1.4"/><text x="540.0" y="91.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">Metadata service</text><text x="540.0" y="107.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">169.254.169.254</text>
<path d="M320 121 L446 94" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="4 4" marker-end="url(#sid-s1-a)"/>
<rect x="450" y="130" width="180" height="44" rx="8" fill="none" stroke="var(--line)" stroke-width="1.4"/><text x="540.0" y="149.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">Admin dashboard</text><text x="540.0" y="165.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">no login inside</text>
<path d="M320 121 L446 152" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="4 4" marker-end="url(#sid-s1-a)"/>
<rect x="450" y="188" width="180" height="44" rx="8" fill="none" stroke="var(--line)" stroke-width="1.4"/><text x="540.0" y="207.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">Object storage</text><text x="540.0" y="223.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">guarded by role</text>
<path d="M320 121 L446 210" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="4 4" marker-end="url(#sid-s1-a)"/>
<rect x="10" y="246" width="620" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/><text x="320.0" y="265" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11">seen: a request from the app, to a host the caller picked</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 426" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 1">
<defs><marker id="sid-s1-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="4" width="150" height="52" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4" />
<text x="79" y="26" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">Outsider</text>
<text x="79" y="45" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">any account</text>
<rect x="218" y="4" width="150" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4" />
<text x="293" y="26" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">Web app</text>
<text x="293" y="45" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">link preview</text>
<path d="M154 30 L216 30" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#sid-s1-a)" />
<rect x="156" y="124" width="170" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4" />
<text x="241" y="146" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">Your test server</text>
<text x="241" y="165" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">public, you watch it</text>
<path d="M342 56 L342 144 Q342 150 336 150 L328 150" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#sid-s1-a)" />
<rect x="156" y="184" width="170" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.4" />
<text x="241" y="206" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">Metadata service</text>
<text x="241" y="225" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">169.254.169.254</text>
<path d="M349 56 L349 204 Q349 210 343 210 L328 210" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="4 4" marker-end="url(#sid-s1-a)" />
<rect x="156" y="244" width="170" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.4" />
<text x="241" y="266" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">Admin dashboard</text>
<text x="241" y="285" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">no login inside</text>
<path d="M356 56 L356 264 Q356 270 350 270 L328 270" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="4 4" marker-end="url(#sid-s1-a)" />
<rect x="156" y="304" width="170" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.4" />
<text x="241" y="326" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">Object storage</text>
<text x="241" y="345" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">guarded by role</text>
<path d="M363 56 L363 324 Q363 330 357 330 L328 330" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="4 4" marker-end="url(#sid-s1-a)" />
<rect x="4" y="372" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="389.7" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">seen: a request from the app,</text>
<text x="186" y="407.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">to a host the caller picked</text>
</svg>
:::
:::step "Probe. The same parameter now names internal addresses. Differences in the answers show what is listening. Resolving and checking the address stops the chain here."
<svg viewBox="0 0 640 286" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 2">
<defs><marker id="sid-s2-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="96" width="110" height="50" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4"/><text x="65.0" y="118.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">Outsider</text><text x="65.0" y="134.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">any account</text>
<rect x="180" y="96" width="140" height="50" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/><text x="250.0" y="118.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">Web app</text><text x="250.0" y="134.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">link preview</text>
<path d="M120 121 L176 121" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#sid-s2-a)"/>
<rect x="450" y="14" width="180" height="44" rx="8" fill="none" stroke="var(--line)" stroke-width="1.4"/><text x="540.0" y="33.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">Your test server</text><text x="540.0" y="49.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">public, you watch it</text>
<path d="M320 121 L446 36" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="4 4" marker-end="url(#sid-s2-a)"/>
<rect x="450" y="72" width="180" height="44" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/><text x="540.0" y="91.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">Metadata service</text><text x="540.0" y="107.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">169.254.169.254</text>
<path d="M320 121 L446 94" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#sid-s2-a)"/>
<rect x="450" y="130" width="180" height="44" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/><text x="540.0" y="149.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">Admin dashboard</text><text x="540.0" y="165.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">no login inside</text>
<path d="M320 121 L446 152" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#sid-s2-a)"/>
<rect x="450" y="188" width="180" height="44" rx="8" fill="none" stroke="var(--line)" stroke-width="1.4"/><text x="540.0" y="207.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">Object storage</text><text x="540.0" y="223.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">guarded by role</text>
<path d="M320 121 L446 210" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="4 4" marker-end="url(#sid-s2-a)"/>
<rect x="10" y="246" width="620" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/><text x="320.0" y="265" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11">break it here: resolve the name, check the IP, pin it</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 426" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 2">
<defs><marker id="sid-s2-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="4" width="150" height="52" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4" />
<text x="79" y="26" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">Outsider</text>
<text x="79" y="45" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">any account</text>
<rect x="218" y="4" width="150" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4" />
<text x="293" y="26" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">Web app</text>
<text x="293" y="45" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">link preview</text>
<path d="M154 30 L216 30" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#sid-s2-a)" />
<rect x="156" y="124" width="170" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.4" />
<text x="241" y="146" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">Your test server</text>
<text x="241" y="165" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">public, you watch it</text>
<path d="M342 56 L342 144 Q342 150 336 150 L328 150" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="4 4" marker-end="url(#sid-s2-a)" />
<rect x="156" y="184" width="170" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4" />
<text x="241" y="206" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">Metadata service</text>
<text x="241" y="225" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">169.254.169.254</text>
<path d="M349 56 L349 204 Q349 210 343 210 L328 210" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#sid-s2-a)" />
<rect x="156" y="244" width="170" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4" />
<text x="241" y="266" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">Admin dashboard</text>
<text x="241" y="285" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">no login inside</text>
<path d="M356 56 L356 264 Q356 270 350 270 L328 270" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#sid-s2-a)" />
<rect x="156" y="304" width="170" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.4" />
<text x="241" y="326" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">Object storage</text>
<text x="241" y="345" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">guarded by role</text>
<path d="M363 56 L363 324 Q363 330 357 330 L328 330" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="4 4" marker-end="url(#sid-s2-a)" />
<rect x="4" y="372" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="389.7" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">break it here: resolve the</text>
<text x="186" y="407.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">name, check the IP, pin it</text>
</svg>
:::
:::step "Read credentials. The metadata service answers the instance, and the instance is what is asking. Session-token metadata breaks this link."
<svg viewBox="0 0 640 286" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 3">
<defs><marker id="sid-s3-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="96" width="110" height="50" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4"/><text x="65.0" y="118.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">Outsider</text><text x="65.0" y="134.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">any account</text>
<rect x="180" y="96" width="140" height="50" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/><text x="250.0" y="118.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">Web app</text><text x="250.0" y="134.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">link preview</text>
<path d="M120 121 L176 121" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#sid-s3-a)"/>
<rect x="450" y="14" width="180" height="44" rx="8" fill="none" stroke="var(--line)" stroke-width="1.4"/><text x="540.0" y="33.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">Your test server</text><text x="540.0" y="49.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">public, you watch it</text>
<path d="M320 121 L446 36" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="4 4" marker-end="url(#sid-s3-a)"/>
<rect x="450" y="72" width="180" height="44" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/><text x="540.0" y="91.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">Metadata service</text><text x="540.0" y="107.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">169.254.169.254</text>
<path d="M320 121 L446 94" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#sid-s3-a)"/>
<rect x="450" y="130" width="180" height="44" rx="8" fill="none" stroke="var(--line)" stroke-width="1.4"/><text x="540.0" y="149.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">Admin dashboard</text><text x="540.0" y="165.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">no login inside</text>
<path d="M320 121 L446 152" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="4 4" marker-end="url(#sid-s3-a)"/>
<rect x="450" y="188" width="180" height="44" rx="8" fill="none" stroke="var(--line)" stroke-width="1.4"/><text x="540.0" y="207.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">Object storage</text><text x="540.0" y="223.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">guarded by role</text>
<path d="M320 121 L446 210" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="4 4" marker-end="url(#sid-s3-a)"/>
<rect x="10" y="246" width="620" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/><text x="320.0" y="265" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11">break it here: require session tokens, narrow the role</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 426" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 3">
<defs><marker id="sid-s3-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="4" width="150" height="52" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4" />
<text x="79" y="26" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">Outsider</text>
<text x="79" y="45" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">any account</text>
<rect x="218" y="4" width="150" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4" />
<text x="293" y="26" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">Web app</text>
<text x="293" y="45" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">link preview</text>
<path d="M154 30 L216 30" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#sid-s3-a)" />
<rect x="156" y="124" width="170" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.4" />
<text x="241" y="146" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">Your test server</text>
<text x="241" y="165" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">public, you watch it</text>
<path d="M342 56 L342 144 Q342 150 336 150 L328 150" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="4 4" marker-end="url(#sid-s3-a)" />
<rect x="156" y="184" width="170" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4" />
<text x="241" y="206" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">Metadata service</text>
<text x="241" y="225" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">169.254.169.254</text>
<path d="M349 56 L349 204 Q349 210 343 210 L328 210" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#sid-s3-a)" />
<rect x="156" y="244" width="170" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.4" />
<text x="241" y="266" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">Admin dashboard</text>
<text x="241" y="285" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">no login inside</text>
<path d="M356 56 L356 264 Q356 270 350 270 L328 270" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="4 4" marker-end="url(#sid-s3-a)" />
<rect x="156" y="304" width="170" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.4" />
<text x="241" y="326" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">Object storage</text>
<text x="241" y="345" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">guarded by role</text>
<path d="M363 56 L363 324 Q363 330 357 330 L328 330" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="4 4" marker-end="url(#sid-s3-a)" />
<rect x="4" y="372" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="389.7" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">break it here: require session</text>
<text x="186" y="407.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">tokens, narrow the role</text>
</svg>
:::
:::step "Pivot. Temporary keys and internal reach open whatever the role and the network allow."
<svg viewBox="0 0 640 286" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 4">
<defs><marker id="sid-s4-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="96" width="110" height="50" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4"/><text x="65.0" y="118.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">Outsider</text><text x="65.0" y="134.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">any account</text>
<rect x="180" y="96" width="140" height="50" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/><text x="250.0" y="118.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">Web app</text><text x="250.0" y="134.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">link preview</text>
<path d="M120 121 L176 121" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#sid-s4-a)"/>
<rect x="450" y="14" width="180" height="44" rx="8" fill="none" stroke="var(--line)" stroke-width="1.4"/><text x="540.0" y="33.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">Your test server</text><text x="540.0" y="49.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">public, you watch it</text>
<rect x="450" y="72" width="180" height="44" rx="8" fill="none" stroke="var(--line)" stroke-width="1.4"/><text x="540.0" y="91.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">Metadata service</text><text x="540.0" y="107.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">169.254.169.254</text>
<rect x="450" y="130" width="180" height="44" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/><text x="540.0" y="149.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">Admin dashboard</text><text x="540.0" y="165.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">no login inside</text>
<rect x="450" y="188" width="180" height="44" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/><text x="540.0" y="207.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">Object storage</text><text x="540.0" y="223.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">guarded by role</text>
<rect x="180" y="188" width="140" height="44" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/><text x="250.0" y="207.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">Role keys</text><text x="250.0" y="223.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">temporary</text>
<path d="M320 205 L446 152" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#sid-s4-a)"/>
<path d="M320 213 L446 213" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#sid-s4-a)"/>
<rect x="10" y="246" width="620" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/><text x="320.0" y="265" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11">break it here: least privilege and logins on internal tools</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 426" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 4">
<defs><marker id="sid-s4-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="4" width="150" height="52" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4" />
<text x="79" y="26" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">Outsider</text>
<text x="79" y="45" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">any account</text>
<rect x="218" y="4" width="150" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4" />
<text x="293" y="26" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">Web app</text>
<text x="293" y="45" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">link preview</text>
<path d="M154 30 L216 30" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#sid-s4-a)" />
<rect x="156" y="124" width="170" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.4" />
<text x="241" y="146" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">Your test server</text>
<text x="241" y="165" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">public, you watch it</text>
<rect x="156" y="184" width="170" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.4" />
<text x="241" y="206" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">Metadata service</text>
<text x="241" y="225" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">169.254.169.254</text>
<rect x="156" y="244" width="170" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4" />
<text x="241" y="266" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">Admin dashboard</text>
<text x="241" y="285" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">no login inside</text>
<rect x="156" y="304" width="170" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4" />
<text x="241" y="326" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">Object storage</text>
<text x="241" y="345" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">guarded by role</text>
<rect x="4" y="186" width="116" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4" />
<text x="62" y="208" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">Role keys</text>
<text x="62" y="227" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">temporary</text>
<path d="M120 204 L132 204 Q140 204 140 212 L140 262 Q140 270 147 270 L154 270" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#sid-s4-a)" />
<path d="M120 220 L125 220 Q130 220 130 228 L130 322 Q130 330 138 330 L154 330" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#sid-s4-a)" />
<rect x="4" y="372" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="389.7" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">break it here: least privilege</text>
<text x="186" y="407.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">and logins on internal tools</text>
</svg>
:::
:::step "Fixed. Every destination is resolved and judged before any connection is made, so only public addresses are reached."
<svg viewBox="0 0 640 286" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 5">
<defs><marker id="sid-s5-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="96" width="110" height="50" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4"/><text x="65.0" y="118.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">Outsider</text><text x="65.0" y="134.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">any account</text>
<rect x="180" y="96" width="140" height="50" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/><text x="250.0" y="118.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">Web app</text><text x="250.0" y="134.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">link preview</text>
<path d="M120 121 L176 121" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#sid-s5-a)"/>
<rect x="450" y="14" width="180" height="44" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/><text x="540.0" y="33.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">Your test server</text><text x="540.0" y="49.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">public, you watch it</text>
<rect x="450" y="72" width="180" height="44" rx="8" fill="none" stroke="var(--line)" stroke-width="1.4"/><text x="540.0" y="91.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">Metadata service</text><text x="540.0" y="107.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">169.254.169.254</text>
<rect x="450" y="130" width="180" height="44" rx="8" fill="none" stroke="var(--line)" stroke-width="1.4"/><text x="540.0" y="149.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">Admin dashboard</text><text x="540.0" y="165.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">no login inside</text>
<rect x="450" y="188" width="180" height="44" rx="8" fill="none" stroke="var(--line)" stroke-width="1.4"/><text x="540.0" y="207.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12">Object storage</text><text x="540.0" y="223.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">guarded by role</text>
<rect x="350" y="101" width="70" height="40" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4"/><text x="385.0" y="125.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">check IP</text>
<path d="M320 121 L346 121" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#sid-s5-a)"/>
<path d="M420 112 L446 40" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#sid-s5-a)"/>
<text x="385" y="162" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">private: refused</text>
<rect x="10" y="246" width="620" height="30" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1"/><text x="320.0" y="265" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11">the preview still works for public pages</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 426" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 5">
<defs><marker id="sid-s5-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="4" width="150" height="52" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4" />
<text x="79" y="26" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">Outsider</text>
<text x="79" y="45" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">any account</text>
<rect x="218" y="4" width="150" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4" />
<text x="293" y="26" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">Web app</text>
<text x="293" y="45" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">link preview</text>
<path d="M154 30 L216 30" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#sid-s5-a)" />
<rect x="156" y="124" width="170" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4" />
<text x="241" y="146" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">Your test server</text>
<text x="241" y="165" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">public, you watch it</text>
<rect x="156" y="184" width="170" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.4" />
<text x="241" y="206" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">Metadata service</text>
<text x="241" y="225" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">169.254.169.254</text>
<rect x="156" y="244" width="170" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.4" />
<text x="241" y="266" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">Admin dashboard</text>
<text x="241" y="285" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">no login inside</text>
<rect x="156" y="304" width="170" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.4" />
<text x="241" y="326" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">Object storage</text>
<text x="241" y="345" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">guarded by role</text>
<rect x="254" y="74" width="78" height="34" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4" />
<text x="293" y="95.5" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">check IP</text>
<path d="M293 56 L293 72" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#sid-s5-a)" />
<path d="M293 108 L293 122" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#sid-s5-a)" />
<text x="246" y="96" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13">private: refused</text>
<rect x="4" y="372" width="364" height="44" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1" />
<text x="186" y="398.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">the preview still works for public pages</text>
</svg>
:::
:::

Step three is the one that turns an odd behaviour into an incident. A cloud instance can be
given a role, and software on that instance collects short-lived credentials for the role from
the metadata service at a fixed link-local address. That convenience means no long-lived keys on
disk. It also means that anything able to make the instance send a plain GET to that address can
ask for the same credentials the application uses.

:::details "What a link-local address is"
Addresses in 169.254.0.0/16 are only meaningful on the local link and are never routed across
the internet. Cloud providers use one of them for metadata precisely because nothing outside the
machine can reach it directly. SSRF is the indirect route.
:::

The damage is then set by the role, not by the bug. A role that can only write one log stream
makes this a modest finding. A role that can list and read every storage bucket makes it a data
breach.

:::callout danger "A real precedent"
The widely reported 2019 Capital One breach followed this outline: a server-side request reached
the instance metadata service, and the role credentials obtained there were used to read data
from S3.
:::

:::signals
:::signal Blast radius is a permissions question
The same SSRF is minor or severe depending on what the instance role may do. Least privilege
is the control that still works after the others fail.
:::
:::signal Internal services assume good callers
Admin dashboards, caches and search clusters are often left without authentication because
only trusted machines can reach them.
:::
:::signal Responses leak more than bodies
Even when no content comes back, distinct errors and timings can tell a caller what exists.
:::
:::

:::section why the obvious filter fails
:::

## Why checking the string is not enough

The first patch usually reads like this: reject the URL if it contains `localhost` or
`169.254.169.254`. It passes the reported test case and protects very little, because a URL is
not an address. It is a description that several later components interpret for themselves.

:::accordion 1 "Three gaps in a string filter" "Why the name and the destination differ" amber open
:::decision Many spellings, one address
An IP address can be written in more than one notation, and DNS lets anyone point a name they
own at any address, including a private one. A list of bad strings can never be complete.
:::
:::decision Redirects move the target
The submitted URL can be perfectly public and answer with a redirect to an internal one. A
client that follows redirects on its own never consults your filter again.
:::
:::decision DNS can change between checks
A name can resolve to a public address while you validate it and to a private address a moment
later when the client connects. This is known as DNS rebinding.
:::
:::

The common thread is that the check and the connection look at different things. The repair is to
make them look at the same thing: resolve the name yourself, judge the addresses that came back,
and then connect to exactly one of the addresses you judged.

:::mermaid
flowchart TD
  A["URL from user"] --> B["Parse, require http or https"]
  B --> C["Resolve name to addresses"]
  C --> D{"Every address public?"}
  D -- no --> X["Refuse"]
  D -- yes --> E["Connect to a checked address"]
  E --> F{"Redirect?"}
  F -- yes --> A
  F -- no --> G["Read a bounded response"]
:::

Notice the loop from the redirect back to the top. A redirect is a new URL from an untrusted
source and deserves the whole treatment again, with a small limit on the number of hops.

:::section closing it
:::

## The fix

:::cards
:::card gateway "Allowlist" "owns: which hosts are reachable"
- deny RFC-1918
- deny link-local
Resolve the host, check the *resolved IP* against a denylist — not the string.
:::
:::card delivery "IMDSv2" "owns: metadata hardening"
- require a session token
- hop limit = 1
Session-token metadata defeats the simplest SSRF-to-credentials chain.
:::
:::

If the set of destinations is known in advance, such as two payment providers and one chat
service, allow only those and stop there. A link preview cannot do that, because its whole point
is arbitrary public pages, so it has to classify addresses instead.

### A fetcher that judges addresses

The sketch below uses the standard library to decide which addresses are acceptable. For IPv6 it
allows only the global unicast block, which is easier to get right than listing everything to
refuse.

```rust filename="public_address.rs"
use std::net::IpAddr;

/// True only for addresses a link preview has any business talking to.
fn is_public(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(v4) => {
            let [a, b, ..] = v4.octets();
            !(v4.is_private()
                || v4.is_loopback()
                || v4.is_link_local()
                || v4.is_broadcast()
                || v4.is_documentation()
                || v4.is_multicast()
                || a == 0
                || a >= 240
                || (a == 100 && (64..128).contains(&b))
                || (a == 198 && (b == 18 || b == 19)))
        }
        IpAddr::V6(v6) => match v6.to_ipv4_mapped() {
            Some(v4) => is_public(IpAddr::V4(v4)),
            // Global unicast is 2000::/3; 2002::/16 can smuggle an IPv4 address.
            None => (v6.segments()[0] & 0xe000) == 0x2000 && v6.segments()[0] != 0x2002,
        },
    }
}
```

Then pin the connection. The important lines are the ones that stop the client from resolving the
name a second time, following a redirect by itself, or handing the request to a proxy that does
its own resolution.

```rust filename="fetch.rs"
let addrs: Vec<_> = tokio::net::lookup_host((host, port)).await?.collect();
if addrs.is_empty() || !addrs.iter().all(|a| is_public(a.ip())) {
    return Err(PreviewError::Refused);
}
let client = reqwest::Client::builder()
    .redirect(reqwest::redirect::Policy::none())
    .resolve(host, addrs[0])
    .no_proxy()
    .timeout(Duration::from_secs(5))
    .build()?;
```

:::callout tip "Fail closed"
If any returned address is private, refuse the whole request. Picking "the good one" from a
mixed answer invites the next connection attempt to pick differently.
:::

:::tabs
:::tab "AWS"
:::concept dist "IMDSv2"
The caller first sends a PUT to obtain a session token, then presents it in a header on each
read. A bug that can only make simple GET requests cannot complete that exchange.
:::
:::concept rust "Hop limit"
The token response is sent with a small network hop limit. A limit of 1 keeps it from being
forwarded onward, for example into a bridged container network. It does not protect code running
directly on the host.
:::
:::
:::tab "Google Cloud"
:::concept dist "Required header"
Metadata requests must carry the Metadata-Flavor: Google header, so a fetcher that lets the user
choose only the URL is refused.
:::
:::
:::tab "Azure"
:::concept dist "Required header"
The instance metadata service expects the header Metadata: true on requests.
:::
:::
:::

Provider hardening raises the bar, but it guards a single destination. It does nothing for the
unauthenticated dashboard two subnets away. Treat it as one layer.

### Layers that do not depend on the code being right

:::stack
Egress rules | The preview worker may reach the public internet and nothing private
Separate worker | Run fetching in its own service with an empty role
Least privilege | Grant the instance role only what the application uses
Internal auth | Dashboards require a login even from inside
Response limits | Cap size, time and redirect count, and check content type
Logging | Record requested host, resolved address and verdict
:::

:::matrix
| Control | Stops metadata theft | Stops internal reach | Survives a code bug |
|---|---|---|---|
| String blocklist | Barely | Barely | No |
| Resolve, check and pin | Yes | Yes | No |
| Session-token metadata | Mostly | No | Yes |
| Egress firewall on the worker | Yes | Yes | Yes |
| Narrow instance role | Limits damage | No | Yes |
:::

:::callout warn "Containers and proxies"
An egress rule written for the host may not apply to traffic from a container, and an outbound
proxy resolves names itself. Test the rule from the process that does the fetching.
:::

## Verifying and noticing

Write the refusals down as tests: loopback, each private range, the link-local address, an IPv4
address mapped into IPv6, a name you control that resolves to a private address, and a public URL
that redirects inward. A fetcher with those tests is hard to weaken by accident.

In production, the useful signals are cheap. Refused destinations should be counted and attributed
to an account. Role credentials being used from an address that is not the instance is worth an
alert, and cloud audit logs are where that shows up.

:::details "What to put in the report"
Name the feature and the parameter, show the smallest request that proves the server connects
where it should not, state what the reachable service exposes, and stop. Do not use obtained
credentials to demonstrate impact unless the programme rules explicitly allow it.
:::

:::quote
The server is not confused about what to do. It is confused about who asked.
:::

:::icon-cards accent
network | Judge destinations | Classify resolved addresses, not URL text
shield | Pin and re-check | Connect to what you checked and treat redirects as new input
layers | Contain | Egress rules and narrow roles hold when the code does not
flag | Watch | Count refusals and alert on credentials used from elsewhere
:::

:::aside 🔒 "Disclosure note"
This composite walkthrough is for education and authorized testing only. Never
point these techniques at infrastructure you don't have written permission to test.
:::
