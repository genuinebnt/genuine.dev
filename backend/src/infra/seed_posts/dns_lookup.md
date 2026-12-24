You change an A record. Your laptop shows the new address. A colleague still gets the old one, and a monitoring probe insists the name does not exist at all. All three are behaving correctly. To see why, you need to know who answers a DNS question, what exactly they send back, and how long each of them is allowed to remember it.

The way in is one lookup, `www.example.com`, followed from the program that asks to the server that knows, then down to the bytes.

:::meta-pills
Topic | Networking
Follows | one lookup, www.example.com
Code | standard-library Rust
Depth | from getaddrinfo down to the bytes
:::

:::quote
Nothing tells a cache that you changed your mind.
:::

:::eyebrow part one · who answers
:::

## Three jobs that get called "the DNS server"

:::cards
:::card blue "Stub resolver" "owns: asking"
- inside your machine
- sets recursion desired
The client side. It cannot walk the DNS tree. It sends one question to a server it has been told about and waits for a finished answer.
:::
:::card teal "Recursive resolver" "owns: walking and caching"
- follows referrals
- ISP or 1.1.1.1
Also called a full-service resolver. It starts wherever its cache lets it start, follows referrals, assembles the answer and remembers the pieces.
:::
:::card purple "Authoritative server" "owns: the data"
- one or more zones
- never goes looking
It answers from its zone data. When you edit a record at a DNS provider you are changing what these servers say, not anyone's cache.
:::
:::

### What your program actually calls

Most programs never build a DNS packet. They call `getaddrinfo`, and the C library decides where to look. On a typical Linux box that means `/etc/hosts` first, then DNS using the servers in `/etc/resolv.conf`.

:::diagram "The path of one name lookup on a typical Linux box"
<svg viewBox="0 0 640 226" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Where a name lookup goes on a typical Linux box">
<defs><marker id="dns-path" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="20" width="130" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="75.0" y="42" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">your program</text>
<text x="75.0" y="58" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">getaddrinfo</text>
<rect x="175" y="20" width="130" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="240.0" y="42" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">C library</text>
<text x="240.0" y="58" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">the stub</text>
<rect x="360" y="20" width="130" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="425.0" y="42" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">/etc/hosts</text>
<text x="425.0" y="58" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">usually first</text>
<rect x="175" y="112" width="130" height="52" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="240.0" y="134" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">resolv.conf</text>
<text x="240.0" y="150" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">nameserver</text>
<rect x="360" y="112" width="130" height="52" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" stroke-dasharray="5 4"/>
<text x="425.0" y="134" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">127.0.0.53</text>
<text x="425.0" y="150" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">resolved + cache</text>
<rect x="530" y="112" width="100" height="52" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="580.0" y="134" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">upstream</text>
<text x="580.0" y="150" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">recursive</text>
<path d="M140 46 L175 46" fill="none" stroke="var(--dim)" stroke-width="1.2" marker-end="url(#dns-path)"/>
<path d="M305 46 L360 46" fill="none" stroke="var(--dim)" stroke-width="1.2" marker-end="url(#dns-path)"/>
<path d="M240 72 L240 112" fill="none" stroke="var(--dim)" stroke-width="1.2" marker-end="url(#dns-path)"/>
<path d="M305 138 L360 138" fill="none" stroke="var(--dim)" stroke-width="1.2" marker-end="url(#dns-path)"/>
<path d="M490 138 L530 138" fill="none" stroke="var(--dim)" stroke-width="1.2" marker-end="url(#dns-path)"/>
<text x="250" y="97" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">not in hosts: ask DNS</text>
<text x="320" y="196" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">dashed: only on systems that run systemd-resolved</text>
<text x="320" y="214" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">dig skips /etc/hosts and builds its own packet</text>
</svg>
:::

:::tabs
:::tab "glibc stub"
:::concept dist "Three servers, in order"
The glibc stub uses at most three nameserver lines, waits 5 seconds per server and makes 2 attempts. It tries them in the order listed, so a dead first server delays lookups.
:::
:::
:::tab "systemd-resolved"
:::concept micro "A local listener at 127.0.0.53"
On these systems resolv.conf usually names 127.0.0.53, a local stub listener with its own cache that forwards to the real upstream servers. The command resolvectl status shows which those are.
:::
:::
:::tab "Kubernetes pod"
:::concept perf "ndots:5 and the search list"
A name with fewer than n dots is first tried with each search suffix appended. Pods get ndots:5 by default, with search domains such as namespace.svc.cluster.local, svc.cluster.local and cluster.local.
:::
:::concept perf "The cost of two dots"
A pod looking up api.example.com, which has only two dots, asks for three names that do not exist before it asks for the real one, and does so for both A and AAAA.
:::
:::
:::

:::callout tip "The trailing dot"
A trailing dot (`api.example.com.`) marks the name as complete and skips the search list.
:::

:::eyebrow part two · the walk
:::

## Walking the tree

The namespace is a tree, read right to left. `www.example.com.` has a silent dot at the end, which is the root. Below it is `com`, then `example.com`, then `www`.

The tree is cut into **zones**. A zone is the part one set of servers is responsible for. Where a child zone is cut off, the parent holds `NS` records that say "ask over there". That is a **delegation**, and a response that carries one is a **referral**.

A recursive resolver with an empty cache knows only the names and addresses of the root servers, which ship with its software. There are 13 root server names, `a.root-servers.net` through `m.root-servers.net`, run by 12 organisations. They are not 13 machines: each address is announced from many places at once (anycast), and on 22 December 2026 root-servers.org counted 2060 instances.

:::aside 🌳 "The root"
There are thirteen of us by name, and 2060 of us by instance. Anycast is a wonderful thing.
:::

### Step through one cold lookup

Press Play, or use Next and Back. Watch the cache in the middle fill up.

:::diagram-sequence
:::step "The stub sends one question with the recursion desired bit set, then waits. All the walking happens on the other side."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The stub asks the recursive resolver">
<defs><marker id="dns-walk1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="84" width="108" height="68" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="64.0" y="114" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Stub</text>
<text x="64.0" y="130" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">your machine</text>
<rect x="180" y="16" width="176" height="192" rx="10" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6"/>
<text x="268" y="38" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">Recursive resolver</text>
<path d="M192 50 L344 50" stroke="var(--line)" stroke-width="1"/>
<text x="268" y="68" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">cache</text>
<text x="268" y="96" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">(only root hints)</text>
<rect x="464" y="14" width="166" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="547.0" y="36" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Root server</text>
<text x="547.0" y="52" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">knows: com</text>
<rect x="464" y="86" width="166" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="547.0" y="108" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">com server</text>
<text x="547.0" y="124" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">knows: example.com</text>
<rect x="464" y="158" width="166" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="547.0" y="180" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">example.com server</text>
<text x="547.0" y="196" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">knows: www</text>
<path d="M356 60 L464 40" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-walk1)"/>
<path d="M356 112 L464 112" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-walk1)"/>
<path d="M356 164 L464 184" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-walk1)"/>
<path d="M118 118 L180 118" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#dns-walk1)"/>
<rect x="10" y="220" width="620" height="32" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320.0" y="240" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">A www.example.com ?   RD=1</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 346" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The stub asks the recursive resolver">
<defs><marker id="dns-walk1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="6" y="8" width="160" height="50" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="86" y="29" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Stub</text>
<text x="86" y="48" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">your machine</text>
<rect x="6" y="100" width="160" height="192" rx="10" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6" />
<text x="86" y="122.3" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">Recursive resolver</text>
<path d="M16.9 134 L155.1 134" stroke="var(--line)" stroke-width="1" />
<text x="86" y="152.9" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">cache</text>
<text x="86" y="180.9" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">(only root hints)</text>
<rect x="218" y="98" width="148" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="292" y="120.3" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Root server</text>
<text x="292" y="136.9" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">knows: com</text>
<rect x="218" y="170" width="148" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="292" y="192.4" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">com server</text>
<text x="292" y="208.9" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">knows: example.com</text>
<rect x="218" y="242" width="148" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="292" y="264.4" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">example.com server</text>
<text x="292" y="280.9" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">knows: www</text>
<path d="M166 144 L218 124" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-walk1)" />
<path d="M166 196 L218 196" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-walk1)" />
<path d="M166 248 L218 268" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-walk1)" />
<path d="M86 60 L86 97" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#dns-walk1)" />
<rect x="6" y="304" width="360" height="32" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="324.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">A www.example.com ?   RD=1</text>
</svg>
:::
:::step "The cache is cold, so the resolver asks a root server. With QNAME minimisation it asks only about com."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The resolver asks a root server">
<defs><marker id="dns-walk2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="84" width="108" height="68" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="64.0" y="114" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Stub</text>
<text x="64.0" y="130" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">your machine</text>
<rect x="180" y="16" width="176" height="192" rx="10" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6"/>
<text x="268" y="38" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">Recursive resolver</text>
<path d="M192 50 L344 50" stroke="var(--line)" stroke-width="1"/>
<text x="268" y="68" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">cache</text>
<text x="268" y="96" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">(only root hints)</text>
<rect x="464" y="14" width="166" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="547.0" y="36" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Root server</text>
<text x="547.0" y="52" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">knows: com</text>
<rect x="464" y="86" width="166" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="547.0" y="108" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">com server</text>
<text x="547.0" y="124" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">knows: example.com</text>
<rect x="464" y="158" width="166" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="547.0" y="180" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">example.com server</text>
<text x="547.0" y="196" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">knows: www</text>
<path d="M356 60 L464 40" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#dns-walk2)"/>
<path d="M356 112 L464 112" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-walk2)"/>
<path d="M356 164 L464 184" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-walk2)"/>
<path d="M118 118 L180 118" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-walk2)"/>
<rect x="10" y="220" width="620" height="32" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320.0" y="240" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">where is com?</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 346" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The resolver asks a root server">
<defs><marker id="dns-walk2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="6" y="8" width="160" height="50" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="86" y="29" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Stub</text>
<text x="86" y="48" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">your machine</text>
<rect x="6" y="100" width="160" height="192" rx="10" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6" />
<text x="86" y="122.3" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">Recursive resolver</text>
<path d="M16.9 134 L155.1 134" stroke="var(--line)" stroke-width="1" />
<text x="86" y="152.9" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">cache</text>
<text x="86" y="180.9" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">(only root hints)</text>
<rect x="218" y="98" width="148" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="292" y="120.3" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Root server</text>
<text x="292" y="136.9" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">knows: com</text>
<rect x="218" y="170" width="148" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="292" y="192.4" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">com server</text>
<text x="292" y="208.9" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">knows: example.com</text>
<rect x="218" y="242" width="148" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="292" y="264.4" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">example.com server</text>
<text x="292" y="280.9" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">knows: www</text>
<path d="M166 144 L218 124" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#dns-walk2)" />
<path d="M166 196 L218 196" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-walk2)" />
<path d="M166 248 L218 268" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-walk2)" />
<path d="M86 60 L86 97" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-walk2)" />
<rect x="6" y="304" width="360" height="32" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="324.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">where is com?</text>
</svg>
:::
:::step "The root does not answer the question. It refers the resolver to the com servers: NS records in the authority section, addresses as glue."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The root returns a referral to com">
<defs><marker id="dns-walk3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="84" width="108" height="68" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="64.0" y="114" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Stub</text>
<text x="64.0" y="130" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">your machine</text>
<rect x="180" y="16" width="176" height="192" rx="10" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6"/>
<text x="268" y="38" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">Recursive resolver</text>
<path d="M192 50 L344 50" stroke="var(--line)" stroke-width="1"/>
<text x="268" y="68" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">cache</text>
<rect x="190" y="80" width="156" height="28" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="268" y="98" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">com NS  172800</text>
<rect x="464" y="14" width="166" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="547.0" y="36" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Root server</text>
<text x="547.0" y="52" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">knows: com</text>
<rect x="464" y="86" width="166" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="547.0" y="108" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">com server</text>
<text x="547.0" y="124" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">knows: example.com</text>
<rect x="464" y="158" width="166" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="547.0" y="180" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">example.com server</text>
<text x="547.0" y="196" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">knows: www</text>
<path d="M464 40 L356 60" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#dns-walk3)"/>
<path d="M356 112 L464 112" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-walk3)"/>
<path d="M356 164 L464 184" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-walk3)"/>
<path d="M118 118 L180 118" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-walk3)"/>
<rect x="10" y="220" width="620" height="32" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320.0" y="240" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">referral: com NS  +  addresses</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 346" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The root returns a referral to com">
<defs><marker id="dns-walk3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="6" y="8" width="160" height="50" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="86" y="29" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Stub</text>
<text x="86" y="48" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">your machine</text>
<rect x="6" y="100" width="160" height="192" rx="10" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6" />
<text x="86" y="122.3" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">Recursive resolver</text>
<path d="M16.9 134 L155.1 134" stroke="var(--line)" stroke-width="1" />
<text x="86" y="152.9" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">cache</text>
<rect x="15.1" y="164" width="141.8" height="28" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="86" y="182.9" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">com NS  172800</text>
<rect x="218" y="98" width="148" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="292" y="120.3" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Root server</text>
<text x="292" y="136.9" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">knows: com</text>
<rect x="218" y="170" width="148" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="292" y="192.4" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">com server</text>
<text x="292" y="208.9" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">knows: example.com</text>
<rect x="218" y="242" width="148" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="292" y="264.4" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">example.com server</text>
<text x="292" y="280.9" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">knows: www</text>
<path d="M218 124 L166 144" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#dns-walk3)" />
<path d="M166 196 L218 196" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-walk3)" />
<path d="M166 248 L218 268" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-walk3)" />
<path d="M86 60 L86 97" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-walk3)" />
<rect x="6" y="304" width="360" height="32" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="324.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">referral: com NS  +  addresses</text>
</svg>
:::
:::step "A com server refers it again, one level down, to the servers for example.com. The delegation is cached too."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The com server returns a referral">
<defs><marker id="dns-walk4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="84" width="108" height="68" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="64.0" y="114" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Stub</text>
<text x="64.0" y="130" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">your machine</text>
<rect x="180" y="16" width="176" height="192" rx="10" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6"/>
<text x="268" y="38" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">Recursive resolver</text>
<path d="M192 50 L344 50" stroke="var(--line)" stroke-width="1"/>
<text x="268" y="68" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">cache</text>
<rect x="190" y="80" width="156" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="268" y="98" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">com NS  172800</text>
<rect x="190" y="116" width="156" height="28" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="268" y="134" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">example.com NS</text>
<rect x="464" y="14" width="166" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="547.0" y="36" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Root server</text>
<text x="547.0" y="52" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">knows: com</text>
<rect x="464" y="86" width="166" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="547.0" y="108" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">com server</text>
<text x="547.0" y="124" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">knows: example.com</text>
<rect x="464" y="158" width="166" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="547.0" y="180" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">example.com server</text>
<text x="547.0" y="196" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">knows: www</text>
<path d="M356 60 L464 40" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-walk4)"/>
<path d="M464 112 L356 112" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#dns-walk4)"/>
<path d="M356 164 L464 184" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-walk4)"/>
<path d="M118 118 L180 118" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-walk4)"/>
<rect x="10" y="220" width="620" height="32" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320.0" y="240" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">referral: example.com NS  +  glue</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 346" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The com server returns a referral">
<defs><marker id="dns-walk4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="6" y="8" width="160" height="50" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="86" y="29" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Stub</text>
<text x="86" y="48" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">your machine</text>
<rect x="6" y="100" width="160" height="192" rx="10" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6" />
<text x="86" y="122.3" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">Recursive resolver</text>
<path d="M16.9 134 L155.1 134" stroke="var(--line)" stroke-width="1" />
<text x="86" y="152.9" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">cache</text>
<rect x="15.1" y="164" width="141.8" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="86" y="182.9" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">com NS  172800</text>
<rect x="15.1" y="200" width="141.8" height="28" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="86" y="218.9" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">example.com NS</text>
<rect x="218" y="98" width="148" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="292" y="120.3" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Root server</text>
<text x="292" y="136.9" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">knows: com</text>
<rect x="218" y="170" width="148" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="292" y="192.4" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">com server</text>
<text x="292" y="208.9" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">knows: example.com</text>
<rect x="218" y="242" width="148" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="292" y="264.4" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">example.com server</text>
<text x="292" y="280.9" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">knows: www</text>
<path d="M166 144 L218 124" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-walk4)" />
<path d="M218 196 L166 196" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#dns-walk4)" />
<path d="M166 248 L218 268" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-walk4)" />
<path d="M86 60 L86 97" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-walk4)" />
<rect x="6" y="304" width="360" height="32" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="324.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">referral: example.com NS  +  glue</text>
</svg>
:::
:::step "The authoritative server holds the data. It answers from the zone, with the AA flag set."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The authoritative server answers">
<defs><marker id="dns-walk5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="84" width="108" height="68" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="64.0" y="114" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Stub</text>
<text x="64.0" y="130" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">your machine</text>
<rect x="180" y="16" width="176" height="192" rx="10" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6"/>
<text x="268" y="38" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">Recursive resolver</text>
<path d="M192 50 L344 50" stroke="var(--line)" stroke-width="1"/>
<text x="268" y="68" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">cache</text>
<rect x="190" y="80" width="156" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="268" y="98" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">com NS  172800</text>
<rect x="190" y="116" width="156" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="268" y="134" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">example.com NS</text>
<rect x="190" y="152" width="156" height="28" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="268" y="170" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">www A  300</text>
<rect x="464" y="14" width="166" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="547.0" y="36" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Root server</text>
<text x="547.0" y="52" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">knows: com</text>
<rect x="464" y="86" width="166" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="547.0" y="108" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">com server</text>
<text x="547.0" y="124" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">knows: example.com</text>
<rect x="464" y="158" width="166" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="547.0" y="180" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">example.com server</text>
<text x="547.0" y="196" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">knows: www</text>
<path d="M356 60 L464 40" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-walk5)"/>
<path d="M356 112 L464 112" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-walk5)"/>
<path d="M464 184 L356 164" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#dns-walk5)"/>
<path d="M118 118 L180 118" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-walk5)"/>
<rect x="10" y="220" width="620" height="32" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320.0" y="240" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">www.example.com. 300 A 192.0.2.10   (AA=1)</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 346" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The authoritative server answers">
<defs><marker id="dns-walk5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="6" y="8" width="160" height="50" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="86" y="29" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Stub</text>
<text x="86" y="48" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">your machine</text>
<rect x="6" y="100" width="160" height="192" rx="10" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6" />
<text x="86" y="122.3" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">Recursive resolver</text>
<path d="M16.9 134 L155.1 134" stroke="var(--line)" stroke-width="1" />
<text x="86" y="152.9" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">cache</text>
<rect x="15.1" y="164" width="141.8" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="86" y="182.9" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">com NS  172800</text>
<rect x="15.1" y="200" width="141.8" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="86" y="218.9" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">example.com NS</text>
<rect x="15.1" y="236" width="141.8" height="28" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="86" y="254.9" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">www A  300</text>
<rect x="218" y="98" width="148" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="292" y="120.3" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Root server</text>
<text x="292" y="136.9" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">knows: com</text>
<rect x="218" y="170" width="148" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="292" y="192.4" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">com server</text>
<text x="292" y="208.9" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">knows: example.com</text>
<rect x="218" y="242" width="148" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="292" y="264.4" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">example.com server</text>
<text x="292" y="280.9" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">knows: www</text>
<path d="M166 144 L218 124" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-walk5)" />
<path d="M166 196 L218 196" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-walk5)" />
<path d="M218 268 L166 248" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#dns-walk5)" />
<path d="M86 60 L86 97" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-walk5)" />
<rect x="6" y="304" width="360" height="32" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="324.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">www.example.com. 300 A 192.0.2.10   (AA=1)</text>
</svg>
:::
:::step "The resolver hands the finished answer back with RA set. AA is normally clear on this relayed copy."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The answer returns to the stub">
<defs><marker id="dns-walk6" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="84" width="108" height="68" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="64.0" y="114" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Stub</text>
<text x="64.0" y="130" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">your machine</text>
<rect x="180" y="16" width="176" height="192" rx="10" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6"/>
<text x="268" y="38" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">Recursive resolver</text>
<path d="M192 50 L344 50" stroke="var(--line)" stroke-width="1"/>
<text x="268" y="68" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">cache</text>
<rect x="190" y="80" width="156" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="268" y="98" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">com NS  172800</text>
<rect x="190" y="116" width="156" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="268" y="134" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">example.com NS</text>
<rect x="190" y="152" width="156" height="28" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="268" y="170" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">www A  300</text>
<rect x="464" y="14" width="166" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="547.0" y="36" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Root server</text>
<text x="547.0" y="52" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">knows: com</text>
<rect x="464" y="86" width="166" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="547.0" y="108" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">com server</text>
<text x="547.0" y="124" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">knows: example.com</text>
<rect x="464" y="158" width="166" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="547.0" y="180" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">example.com server</text>
<text x="547.0" y="196" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">knows: www</text>
<path d="M356 60 L464 40" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-walk6)"/>
<path d="M356 112 L464 112" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-walk6)"/>
<path d="M356 164 L464 184" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-walk6)"/>
<path d="M180 118 L118 118" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#dns-walk6)"/>
<rect x="10" y="220" width="620" height="32" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320.0" y="240" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">answer relayed to the stub   RA=1  AA=0</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 346" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The answer returns to the stub">
<defs><marker id="dns-walk6" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="6" y="8" width="160" height="50" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="86" y="29" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Stub</text>
<text x="86" y="48" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">your machine</text>
<rect x="6" y="100" width="160" height="192" rx="10" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6" />
<text x="86" y="122.3" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">Recursive resolver</text>
<path d="M16.9 134 L155.1 134" stroke="var(--line)" stroke-width="1" />
<text x="86" y="152.9" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">cache</text>
<rect x="15.1" y="164" width="141.8" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="86" y="182.9" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">com NS  172800</text>
<rect x="15.1" y="200" width="141.8" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="86" y="218.9" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">example.com NS</text>
<rect x="15.1" y="236" width="141.8" height="28" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="86" y="254.9" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">www A  300</text>
<rect x="218" y="98" width="148" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="292" y="120.3" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Root server</text>
<text x="292" y="136.9" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">knows: com</text>
<rect x="218" y="170" width="148" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="292" y="192.4" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">com server</text>
<text x="292" y="208.9" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">knows: example.com</text>
<rect x="218" y="242" width="148" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="292" y="264.4" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">example.com server</text>
<text x="292" y="280.9" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">knows: www</text>
<path d="M166 144 L218 124" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-walk6)" />
<path d="M166 196 L218 196" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-walk6)" />
<path d="M166 248 L218 268" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-walk6)" />
<path d="M86 98 L86 61" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#dns-walk6)" />
<rect x="6" y="304" width="360" height="32" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="324.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">answer relayed to the stub   RA=1  AA=0</text>
</svg>
:::
:::step "Someone asks again 100 seconds later. Nothing leaves the resolver, and the TTL it hands out has counted down."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="A second question is served from cache">
<defs><marker id="dns-walk7" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="84" width="108" height="68" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="64.0" y="114" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Stub</text>
<text x="64.0" y="130" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">your machine</text>
<rect x="180" y="16" width="176" height="192" rx="10" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6"/>
<text x="268" y="38" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">Recursive resolver</text>
<path d="M192 50 L344 50" stroke="var(--line)" stroke-width="1"/>
<text x="268" y="68" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">cache</text>
<rect x="190" y="80" width="156" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="268" y="98" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">com NS  172800</text>
<rect x="190" y="116" width="156" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1"/>
<text x="268" y="134" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">example.com NS</text>
<rect x="190" y="152" width="156" height="28" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="268" y="170" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">www A  200</text>
<rect x="464" y="14" width="166" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="547.0" y="36" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Root server</text>
<text x="547.0" y="52" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">knows: com</text>
<rect x="464" y="86" width="166" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="547.0" y="108" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">com server</text>
<text x="547.0" y="124" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">knows: example.com</text>
<rect x="464" y="158" width="166" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="547.0" y="180" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">example.com server</text>
<text x="547.0" y="196" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">knows: www</text>
<path d="M356 60 L464 40" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-walk7)"/>
<path d="M356 112 L464 112" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-walk7)"/>
<path d="M356 164 L464 184" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-walk7)"/>
<path d="M180 118 L118 118" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#dns-walk7)"/>
<rect x="10" y="220" width="620" height="32" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320.0" y="240" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">served from cache:  www.example.com. 200 A</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 346" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="A second question is served from cache">
<defs><marker id="dns-walk7" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="6" y="8" width="160" height="50" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="86" y="29" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Stub</text>
<text x="86" y="48" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">your machine</text>
<rect x="6" y="100" width="160" height="192" rx="10" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6" />
<text x="86" y="122.3" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">Recursive resolver</text>
<path d="M16.9 134 L155.1 134" stroke="var(--line)" stroke-width="1" />
<text x="86" y="152.9" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">cache</text>
<rect x="15.1" y="164" width="141.8" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="86" y="182.9" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">com NS  172800</text>
<rect x="15.1" y="200" width="141.8" height="28" rx="6" fill="none" stroke="var(--line)" stroke-width="1" />
<text x="86" y="218.9" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">example.com NS</text>
<rect x="15.1" y="236" width="141.8" height="28" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="86" y="254.9" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">www A  200</text>
<rect x="218" y="98" width="148" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="292" y="120.3" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Root server</text>
<text x="292" y="136.9" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">knows: com</text>
<rect x="218" y="170" width="148" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="292" y="192.4" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">com server</text>
<text x="292" y="208.9" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">knows: example.com</text>
<rect x="218" y="242" width="148" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="292" y="264.4" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">example.com server</text>
<text x="292" y="280.9" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">knows: www</text>
<path d="M166 144 L218 124" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-walk7)" />
<path d="M166 196 L218 196" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-walk7)" />
<path d="M166 248 L218 268" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-walk7)" />
<path d="M86 98 L86 61" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#dns-walk7)" />
<rect x="6" y="304" width="360" height="32" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="324.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">served from cache:  www.example.com. 200 A</text>
</svg>
:::
:::

The same conversation as a sequence diagram:

:::mermaid
sequenceDiagram
    participant S as Stub
    participant R as Recursive resolver
    participant Root as Root server
    participant TLD as com server
    participant A as example.com server
    S->>R: A www.example.com (RD=1)
    R->>Root: where is com?
    Root-->>R: referral: com NS, plus addresses
    R->>TLD: where is example.com?
    TLD-->>R: referral: example.com NS, plus addresses
    R->>A: A www.example.com
    A-->>R: authoritative answer (AA=1)
    R-->>S: answer (RA=1), now cached
:::

Here is the same walk as data. The server names and addresses below the root are illustrative and use documentation ranges.

```text
ask a.root-servers.net about com
  AUTHORITY:   com.                  172800  NS  a.gtld-servers.net.
  ADDITIONAL:  a.gtld-servers.net.   172800  A   192.5.6.30

ask a.gtld-servers.net about example.com
  AUTHORITY:   example.com.          172800  NS  ns1.example.com.
  ADDITIONAL:  ns1.example.com.      172800  A   192.0.2.53

ask 192.0.2.53 for A www.example.com   (flags include AA)
  ANSWER:      www.example.com.      300     A   192.0.2.10
```

:::callout info "Glue breaks the circle"
The `ADDITIONAL` address for `ns1.example.com` is **glue**. Without it there would be a circle: to reach the server for `example.com` you would need to resolve a name inside `example.com`. RFC 9471 requires a server sending a referral to include all available glue for name servers inside the delegated zone, or to mark the response truncated.
:::

:::details "What if the name server lives in another zone?"
If the name server is `ns1.example.net` instead, the referral may carry no usable address, and the resolver has to do a whole second walk first.
:::

:::signals
:::signal Ask for less
With QNAME minimisation (RFC 9156) the root is asked only about com, and the com servers only about example.com.
:::
:::signal Skip what you know
A busy resolver skips most of the walk, because it already has the com delegation cached.
:::
:::

### Telling the responses apart

:::matrix
| Response | RCODE | AA | Answer section | Authority section |
|---|---|---|---|---|
| Authoritative answer | NOERROR | 1 | the records | often empty |
| Referral | NOERROR | 0 | empty | `NS` of the child zone |
| Name exists, no record of this type (NODATA) | NOERROR | 1 | empty | `SOA` of the zone |
| Name does not exist (NXDOMAIN) | NXDOMAIN | 1 | empty | `SOA` of the zone |
| Server could not get an answer | SERVFAIL | 0 | empty | empty |
:::

An answer relayed by your recursive resolver normally has AA clear.

:::eyebrow part three · the bytes
:::

## On the wire

A query and a response share one format, defined in RFC 1035: a 12-byte header, then four sections (question, answer, authority, additional). All integers are big-endian.

:::diagram "A query and its response: header, sections and backwards pointers"
<svg viewBox="0 0 640 248" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Layout of a DNS query and its response, with compression pointers pointing backwards">
<defs><marker id="dns-pkt" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="10" y="18" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="600">the 44-byte query</text>
<rect x="10" y="28" width="170" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="95.0" y="50" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">header</text>
<text x="95.0" y="66" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">12 bytes</text>
<rect x="186" y="28" width="250" height="52" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="311.0" y="50" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">question</text>
<text x="311.0" y="66" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">21 bytes</text>
<rect x="442" y="28" width="188" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="536.0" y="50" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">additional: OPT</text>
<text x="536.0" y="66" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">11 bytes</text>
<text x="10" y="116" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="600">the response that answers it (106 bytes)</text>
<rect x="10" y="126" width="100" height="52" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="60.0" y="148" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">header</text>
<text x="60.0" y="164" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">offset 0</text>
<rect x="116" y="126" width="160" height="52" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="196.0" y="148" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">question</text>
<text x="196.0" y="164" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">offset 12</text>
<rect x="282" y="126" width="190" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="377.0" y="148" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">CNAME answer</text>
<text x="377.0" y="164" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">owner c00c</text>
<rect x="478" y="126" width="152" height="52" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="554.0" y="148" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">A, A, OPT</text>
<text x="554.0" y="164" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">owner c02d</text>
<path d="M340 178 C340 212 160 212 140 182" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#dns-pkt)"/>
<path d="M550 178 C550 232 410 232 390 182" fill="none" stroke="var(--fnc)" stroke-width="1.6" marker-end="url(#dns-pkt)"/>
<text x="200" y="226" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">c00c: jump to offset 12</text>
<text x="510" y="240" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="10.5" font-weight="400">c02d: jump to offset 45</text>
</svg>
:::

:::matrix
| Header field | Size | Meaning |
|---|---|---|
| ID | 16 bits | Chosen by the client, copied into the reply |
| Flags | 16 bits | QR (response), opcode, AA, TC (truncated), RD, RA, AD, CD, RCODE |
| QDCOUNT | 16 bits | Questions, in practice 1 |
| ANCOUNT | 16 bits | Records in the answer section |
| NSCOUNT | 16 bits | Records in the authority section |
| ARCOUNT | 16 bits | Records in the additional section |
:::

A name is a list of **labels**, each prefixed by its length, ending with a zero length for the root. A label is at most 63 bytes and a whole encoded name at most 255.

Here is the 44-byte query for `www.example.com`, as the program below builds it:

```text
1a2b                      ID
0100                      flags: only RD is set
0001 0000 0000 0001       1 question, 0 answers, 0 authority, 1 additional
03 777777                 length 3, "www"
07 6578616d706c65         length 7, "example"
03 636f6d 00              length 3, "com", then the root
0001 0001                 type A, class IN
00                        OPT record owner: the root
0029                      type 41, OPT
04d0                      "class": I can take 1232 bytes over UDP
00000000                  extended RCODE, EDNS version, flags
0000                      no options
```

:::math
\underbrace{12}_{\text{header}} + \underbrace{17}_{\text{name}} + \underbrace{4}_{\text{type, class}} + \underbrace{11}_{\text{OPT}} = 44 \text{ bytes}
:::

:::grid
:::gitem Flags 8180
Binary 1000 0001 1000 0000: QR, RD and RA set, RCODE 0. A normal response.
:::
:::gitem Flags 8183
The NXDOMAIN flags. They differ only in the last four bits, which hold RCODE 3.
:::
:::gitem Resource record
Owner name, type (2 bytes), class (2), TTL (4), data length (2), then that many bytes of data.
:::
:::

### Compression pointers

Names repeat a lot, so a name (or the tail of one) can be replaced by two bytes whose top two bits are `11`. The other 14 bits are an offset from the start of the message.

`c00c` means "continue at offset 12", which is just after the header, where the question name starts. In the response below, the first answer's owner is `c00c`. Its data, `edge.example.net`, begins at offset 45 (`0x2d`), so the two address records name their owner as `c02d`.

:::callout danger "A pointer that points at itself"
A pointer that points at itself will hang a naive decoder. The program only follows a pointer that jumps strictly backwards, which makes a loop impossible.
:::

### A program that does both halves

This is standard-library Rust. With no arguments it builds two queries and decodes two canned responses, so it runs offline. Given a server and a name it sends a real query and falls back to TCP if the reply is truncated. It is a teaching tool: one attempt, no retries, and an ID taken from the clock.

:::grid
:::gitem build_query
Header words, length-prefixed labels, type and class, then the EDNS0 OPT record.
:::
:::gitem Reader::name
Decodes a possibly compressed name, only ever jumping strictly backwards.
:::
:::gitem show
Checks the reply matches the query, then prints each section. Returns true when TC is set.
:::
:::gitem ask
Sends over UDP, and repeats over TCP with a two-byte length prefix if truncated.
:::
:::

```rust filename="dnsq.rs"
//! dnsq: build a DNS query, parse the response. Standard library only.
//!
//!   ./dnsq                              decode two canned responses, offline
//!   ./dnsq 192.0.2.53:53 example.com    ask a real server for A records

use std::io::{Read, Write};
use std::net::{TcpStream, UdpSocket};
use std::time::Duration;

const TYPE_A: u16 = 1;
const EDNS_UDP_SIZE: u16 = 1232;

fn build_query(id: u16, name: &str, qtype: u16) -> Result<Vec<u8>, String> {
    let mut m = Vec::new();
    // ID, flags (only RD set), then QDCOUNT, ANCOUNT, NSCOUNT, ARCOUNT.
    for word in [id, 0x0100, 1, 0, 0, 1] {
        m.extend(word.to_be_bytes());
    }
    for label in name.trim_end_matches('.').split('.') {
        if label.is_empty() || label.len() > 63 {
            return Err(format!("bad label in {name:?}"));
        }
        m.push(label.len() as u8);
        m.extend(label.bytes());
    }
    m.push(0);
    if m.len() - 12 > 255 {
        return Err("name too long".into());
    }
    m.extend(qtype.to_be_bytes());
    m.extend(1u16.to_be_bytes()); // class IN
    // EDNS0 OPT record: root name, type 41, CLASS = our UDP size,
    // TTL = extended RCODE, version and flags, RDLENGTH = 0.
    m.push(0);
    m.extend(41u16.to_be_bytes());
    m.extend(EDNS_UDP_SIZE.to_be_bytes());
    m.extend([0; 6]);
    Ok(m)
}

struct Reader<'a> {
    msg: &'a [u8],
    pos: usize,
}

impl Reader<'_> {
    fn bytes(&mut self, n: usize) -> Result<&[u8], String> {
        let slice = self.msg.get(self.pos..self.pos + n).ok_or("truncated message")?;
        self.pos += n;
        Ok(slice)
    }
    fn u16(&mut self) -> Result<u16, String> {
        let b = self.bytes(2)?;
        Ok(u16::from_be_bytes([b[0], b[1]]))
    }
    fn u32(&mut self) -> Result<u32, String> {
        Ok(u32::from(self.u16()?) << 16 | u32::from(self.u16()?))
    }

    /// Reads a possibly compressed name. A pointer must jump strictly backwards
    /// from where the current run of labels began, so a hostile message cannot loop.
    fn name(&mut self) -> Result<String, String> {
        let (mut at, mut run_start) = (self.pos, self.pos);
        let mut resume = None;
        let mut out = String::new();
        loop {
            let len = *self.msg.get(at).ok_or("name runs off the end")? as usize;
            match len & 0xC0 {
                0x00 if len == 0 => break,
                0x00 => {
                    let label = self.msg.get(at + 1..at + 1 + len).ok_or("short label")?;
                    // Escape anything unprintable: names are arbitrary bytes.
                    for &c in label {
                        match c {
                            b'!'..=b'~' if c != b'.' && c != b'\\' => out.push(c as char),
                            _ => out.push_str(&format!("\\{c:03}")),
                        }
                    }
                    out.push('.');
                    if out.len() > 1024 {
                        return Err("name too long".into());
                    }
                    at += 1 + len;
                }
                0xC0 => {
                    let low = *self.msg.get(at + 1).ok_or("short pointer")? as usize;
                    let target = (len & 0x3F) << 8 | low;
                    if target >= run_start {
                        return Err("compression pointer does not go backwards".into());
                    }
                    resume.get_or_insert(at + 2);
                    (at, run_start) = (target, target);
                }
                _ => return Err("reserved label type".into()),
            }
        }
        self.pos = resume.unwrap_or(at + 1);
        Ok(if out.is_empty() { ".".into() } else { out })
    }
}

/// Prints a response after checking that it answers the query we sent.
/// Returns true if the server set TC and we must retry over TCP.
fn show(msg: &[u8], query: &[u8]) -> Result<bool, String> {
    let mut r = Reader { msg, pos: 0 };
    let (id, flags) = (r.u16()?, r.u16()?);
    let counts = [r.u16()?, r.u16()?, r.u16()?, r.u16()?];
    if id.to_be_bytes() != query[..2] || flags & 0x8000 == 0 || counts[0] != 1 {
        return Err("not a response to our query".into());
    }
    // The question must be echoed back. Names compare without case.
    let question = &query[12..query.len() - 11]; // strip header and OPT
    if !r.bytes(question.len())?.eq_ignore_ascii_case(question) {
        return Err("question does not match".into());
    }
    let bit = |mask: u16| u8::from(flags & mask != 0);
    println!(
        "{} bytes  rcode={} aa={} tc={} rd={} ra={} ad={}",
        msg.len(), flags & 0xF, bit(0x0400), bit(0x0200), bit(0x0100), bit(0x0080), bit(0x0020)
    );
    if flags & 0x0200 != 0 {
        return Ok(true);
    }
    for (section, count) in ["answer", "authority", "additional"].iter().zip(&counts[1..]) {
        for _ in 0..*count {
            let owner = r.name()?;
            let (rtype, class, ttl) = (r.u16()?, r.u16()?, r.u32()?);
            let len = r.u16()? as usize;
            let end = r.pos + len;
            if end > msg.len() {
                return Err("record runs off the end".into());
            }
            let text = match rtype {
                1 if len == 4 => {
                    let b = r.bytes(4)?;
                    format!("A {}.{}.{}.{}", b[0], b[1], b[2], b[3])
                }
                2 => format!("NS {}", r.name()?),
                5 => format!("CNAME {}", r.name()?),
                6 => {
                    let (mname, rname) = (r.name()?, r.name()?);
                    let serial = r.u32()?;
                    let _timers = r.bytes(12)?; // refresh, retry, expire
                    let minimum = r.u32()?;
                    format!(
                        "SOA {mname} {rname} serial={serial} minimum={minimum} -> negative TTL {}",
                        ttl.min(minimum)
                    )
                }
                41 => {
                    // OPT reuses CLASS and TTL, so it is not printed like a record.
                    println!("  {section:<10} OPT udp_size={class}");
                    r.pos = end;
                    continue;
                }
                other => format!("TYPE{other} ({len} bytes)"),
            };
            println!("  {section:<10} {owner} {ttl} {text}");
            r.pos = end;
        }
    }
    Ok(false)
}

fn ask(server: &str, name: &str) -> Result<(), Box<dyn std::error::Error>> {
    // Not cryptographic. A real resolver needs an unpredictable ID.
    let id = std::time::UNIX_EPOCH.elapsed()?.subsec_nanos() as u16;
    let query = build_query(id, name, TYPE_A)?;
    let timeout = Some(Duration::from_secs(3));

    let udp = UdpSocket::bind("0.0.0.0:0")?;
    udp.set_read_timeout(timeout)?;
    udp.connect(server)?; // drops datagrams from any other address
    udp.send(&query)?;
    let mut buf = [0u8; EDNS_UDP_SIZE as usize];
    let n = udp.recv(&mut buf)?;
    if !show(&buf[..n], &query)? {
        return Ok(());
    }

    println!("truncated, retrying over TCP");
    let mut tcp = TcpStream::connect(server)?;
    tcp.set_read_timeout(timeout)?;
    // Over TCP every message is prefixed with its length.
    let mut framed = (query.len() as u16).to_be_bytes().to_vec();
    framed.extend(&query);
    tcp.write_all(&framed)?;
    let mut len = [0u8; 2];
    tcp.read_exact(&mut len)?;
    let mut reply = vec![0; u16::from_be_bytes(len) as usize];
    tcp.read_exact(&mut reply)?;
    show(&reply, &query)?;
    Ok(())
}

// www.example.com: a CNAME, two addresses, and the server's OPT record.
const CANNED_ANSWER: &str = "
    1a2b 8180 0001 0003 0000 0001
    03 777777 07 6578616d706c65 03 636f6d 00  0001 0001
    c00c 0005 0001 0000012c 0012  04 65646765 07 6578616d706c65 03 6e6574 00
    c02d 0001 0001 0000003c 0004  c000020a
    c02d 0001 0001 0000003c 0004  c000020b
    00 0029 04d0 00000000 0000";

// typo.example.com: NXDOMAIN, with the zone's SOA in the authority section.
const CANNED_NXDOMAIN: &str = "
    3c4d 8183 0001 0000 0001 0001
    04 7479706f 07 6578616d706c65 03 636f6d 00  0001 0001
    c011 0006 0001 00000e10 0027
         03 6e7331 c011
         0a 686f73746d6173746572 c011
         78c42bd9 00001c20 00000384 00127500 00000384
    00 0029 04d0 00000000 0000";

fn from_hex(text: &str) -> Vec<u8> {
    let digits: Vec<u8> = text.chars().filter_map(|c| c.to_digit(16)).map(|d| d as u8).collect();
    digits.chunks(2).map(|p| p[0] << 4 | p[1]).collect()
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    if let [server, name] = args.as_slice() {
        return ask(server, name);
    }
    for (name, id, canned) in [
        ("www.example.com", 0x1a2b, CANNED_ANSWER),
        ("typo.example.com", 0x3c4d, CANNED_NXDOMAIN),
    ] {
        let query = build_query(id, name, TYPE_A)?;
        let hex: String = query.iter().map(|b| format!("{b:02x}")).collect();
        println!("query for {name}, {} bytes:\n  {hex}", query.len());
        show(&from_hex(canned), &query)?;
        println!();
    }
    Ok(())
}
```

Built with `rustc --edition 2024 -O dnsq.rs` (rustc 1.100.1, a 4 vCPU cloud VM), the offline run prints:

```text
query for www.example.com, 44 bytes:
  1a2b0100000100000000000103777777076578616d706c6503636f6d000001000100002904d0000000000000
106 bytes  rcode=0 aa=0 tc=0 rd=1 ra=1 ad=0
  answer     www.example.com. 300 CNAME edge.example.net.
  answer     edge.example.net. 60 A 192.0.2.10
  answer     edge.example.net. 60 A 192.0.2.11
  additional OPT udp_size=1232

query for typo.example.com, 45 bytes:
  3c4d01000001000000000001047479706f076578616d706c6503636f6d000001000100002904d0000000000000
96 bytes  rcode=3 aa=0 tc=0 rd=1 ra=1 ad=0
  authority  example.com. 3600 SOA ns1.example.com. hostmaster.example.com. serial=2026122201 minimum=900 -> negative TTL 900
  additional OPT udp_size=1232
```

The checks at the top of `show` matter. Plain DNS over UDP has no authentication, so a resolver accepts a reply only if the address, port, ID and question all match what it sent. Real resolvers also randomise the source port and the ID so that an off-path attacker has to guess both (RFC 5452).

:::signals
:::signal Address and port
The connected UDP socket drops datagrams from any other address.
:::
:::signal ID
The reply must copy the ID that was sent. Real resolvers make it unpredictable.
:::
:::signal Question
The question must be echoed back. Names compare without case.
:::
:::signal Source port
Real resolvers randomise it along with the ID, so an off-path attacker has to guess both (RFC 5452).
:::
:::

:::eyebrow part four · memory
:::

## TTLs: who is allowed to remember what

The TTL on a record is the number of seconds a cache may keep it. It is not a push mechanism. Nothing tells a cache that you changed your mind.

A cache counts the TTL down. If an authoritative server publishes 300 and a resolver fetched the record 100 seconds ago, it hands you 200. Watching that number fall is the simplest way to tell that you are talking to a cache.

:::math
\text{TTL handed to you} = 300 - 100 = 200 \text{ seconds}
:::

:::callout warn "The old TTL wins"
So after an edit, the worst case for a resolver that behaves is **the old TTL**, counted from the last moment it could have fetched the old value. Lowering the TTL in the same edit as the address does nothing for caches that already hold the old record with the old TTL.
:::

Some details bend the simple rule:

:::grid
:::gitem RRsets
Records with the same name, class and type form a set, and are cached and replaced together.
:::
:::gitem Caps and floors
BIND max-cache-ttl defaults to one week, Unbound cache-max-ttl to one day. Operators can also set floors.
:::
:::gitem Two NS copies
The parent holds one in the referral, the child holds one in the zone. Their TTLs can differ, and changing one does not change the other.
:::
:::gitem Serve stale
A resolver may serve expired data when it cannot reach the authoritative servers (RFC 8767). Good in an outage, but an old answer can outlive its TTL.
:::
:::

:::now-progress
# how long, relative to one week
BIND max-cache-ttl default · 604800 s | 100 | acc
a root-zone delegation · 172800 s | 29 | blue
Unbound cache-max-ttl default · 86400 s | 14 | purple
:::

:::section the caches outside DNS
:::

Many of them ignore the TTL, because `getaddrinfo` does not return it.

:::cards
:::card amber "Browsers" "owns: a private cache"
- ignores your terminal
Browsers keep their own host cache, separate from the operating system.
:::
:::card pink "Java InetAddress" "owns: results and failures"
- implementation-dependent
Caches results for an implementation-dependent period, and failures for 10 seconds by default.
:::
:::card green "Open-source nginx" "owns: the upstream address"
- resolver + resolve
Resolves a plain upstream host name when it loads its configuration. To follow changes you need a resolver and the resolve parameter on the upstream server (in open source since 1.27.3).
:::
:::card blue "Connection pools" "owns: open sockets"
- no new lookup
A connection that is already open never looks the name up again. A pool can talk to the old address for hours.
:::
:::

## Negative caching: "no" is cached too

"That name does not exist" is an answer, and resolvers cache it. There are two kinds:

:::tabs
:::tab "NXDOMAIN"
:::concept dist "Nothing exists at this name"
It is cached against the name, so it covers every record type. RFC 8020 goes further: nothing exists below that name either.
:::
:::
:::tab "NODATA"
:::concept micro "The name exists, the type does not"
It is cached against name and type. If a.b.example.com exists, then b.example.com exists too, even with no records, and must return NODATA.
:::
:::
:::tab "Failure"
:::concept rust "Timeouts and SERVFAIL"
RFC 9520 requires resolvers to cache a resolution failure for at least 1 second and no more than 5 minutes. A brief outage at your provider can linger a little after it is fixed.
:::
:::
:::

A negative answer has no records to carry a TTL, so the zone's `SOA` comes along in the authority section. RFC 2308 says the negative TTL is **the smaller of the SOA record's own TTL and its MINIMUM field**, the last number in the record:

```text
example.com. 3600 SOA ns1.example.com. hostmaster.example.com. (
                      2026122201  ; serial
                      7200        ; refresh
                      900         ; retry
                      1209600     ; expire
                      900 )       ; minimum: negative TTL, here min(3600, 900)
```

:::math
\text{negative TTL} = \min(\text{SOA TTL},\ \text{SOA MINIMUM}) = \min(3600,\ 900) = 900
:::

### The classic trap, step by step

This produces a classic trap. You are about to create `api.example.com`. To check that it is free you look it up and get NXDOMAIN. You create the record. For up to 900 seconds that resolver still says NXDOMAIN, although the authoritative server has the record and your new record's TTL is 60. The record's TTL plays no part, because nobody has cached the record yet.

:::diagram-sequence
:::step "You check that api.example.com is free. The resolver has never heard of it, so it asks the authoritative server."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="A lookup for a name that does not exist yet">
<defs><marker id="dns-neg1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="30" width="128" height="76" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="74.0" y="64" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">You</text>
<text x="74.0" y="80" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">is api free?</text>
<rect x="226" y="16" width="188" height="108" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="320.0" y="56" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">Resolver</text>
<text x="320.0" y="72" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">cache miss</text>
<text x="320.0" y="90" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">(empty)</text>
<rect x="502" y="30" width="128" height="76" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="566.0" y="64" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Authoritative</text>
<text x="566.0" y="80" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">no api record</text>
<path d="M138 68 L226 68" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#dns-neg1)"/>
<path d="M414 68 L502 68" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#dns-neg1)"/>
<text x="10" y="172" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">negative TTL: 900 s</text>
<rect x="10" y="180" width="620" height="14" rx="7" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="10" y="216" width="620" height="32" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320.0" y="236" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">A api.example.com ?</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 366" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="A lookup for a name that does not exist yet">
<defs><marker id="dns-neg1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="40" y="8" width="260" height="48" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="170" y="29" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">You</text>
<text x="170" y="48" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">is api free?</text>
<rect x="40" y="100" width="260" height="68" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="170" y="121" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">Resolver</text>
<text x="170" y="140" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">cache miss</text>
<text x="170" y="158" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">(empty)</text>
<rect x="40" y="212" width="260" height="48" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="170" y="233" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Authoritative</text>
<text x="170" y="252" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">no api record</text>
<path d="M170 58 L170 97" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#dns-neg1)" />
<path d="M170 170 L170 209" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#dns-neg1)" />
<text x="8" y="288" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">negative TTL: 900 s</text>
<rect x="8" y="298" width="356" height="14" rx="7" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="8" y="324" width="356" height="32" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="344.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">A api.example.com ?</text>
</svg>
:::
:::step "NXDOMAIN comes back with the zone SOA. The resolver files the 'no' away for min(3600, 900) seconds."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The resolver caches the NXDOMAIN">
<defs><marker id="dns-neg2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="30" width="128" height="76" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="74.0" y="64" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">You</text>
<text x="74.0" y="80" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">gets NXDOMAIN</text>
<rect x="226" y="16" width="188" height="108" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="320.0" y="56" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">Resolver</text>
<text x="320.0" y="72" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">now caching:</text>
<text x="320.0" y="90" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">api: NXDOMAIN</text>
<rect x="502" y="30" width="128" height="76" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="566.0" y="64" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Authoritative</text>
<text x="566.0" y="80" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">no api record</text>
<path d="M226 68 L138 68" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#dns-neg2)"/>
<path d="M502 68 L414 68" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#dns-neg2)"/>
<text x="10" y="172" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">negative TTL: 900 s</text>
<rect x="10" y="180" width="620" height="14" rx="7" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="10" y="180" width="12" height="14" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<rect x="10" y="216" width="620" height="32" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320.0" y="236" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">NXDOMAIN + SOA   negative TTL = 900</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 366" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The resolver caches the NXDOMAIN">
<defs><marker id="dns-neg2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="40" y="8" width="260" height="48" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="170" y="29" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">You</text>
<text x="170" y="48" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">gets NXDOMAIN</text>
<rect x="40" y="100" width="260" height="68" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="170" y="121" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">Resolver</text>
<text x="170" y="140" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">now caching:</text>
<text x="170" y="158" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">api: NXDOMAIN</text>
<rect x="40" y="212" width="260" height="48" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="170" y="233" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Authoritative</text>
<text x="170" y="252" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">no api record</text>
<path d="M170 98 L170 59" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#dns-neg2)" />
<path d="M170 210 L170 171" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#dns-neg2)" />
<text x="8" y="288" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">negative TTL: 900 s</text>
<rect x="8" y="298" width="356" height="14" rx="7" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="8" y="298" width="6.9" height="14" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<rect x="8" y="324" width="356" height="32" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="344.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">NXDOMAIN + SOA   negative TTL = 900</text>
</svg>
:::
:::step "Now you create the record, with a short TTL of 60. The authoritative server knows. Nobody tells the resolver."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The record is created at the authoritative server">
<defs><marker id="dns-neg3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="30" width="128" height="76" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="74.0" y="64" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">You</text>
<text x="74.0" y="80" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">adds record</text>
<rect x="226" y="16" width="188" height="108" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="320.0" y="56" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">Resolver</text>
<text x="320.0" y="72" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">still holds</text>
<text x="320.0" y="90" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">api: NXDOMAIN</text>
<rect x="502" y="30" width="128" height="76" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="566.0" y="64" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Authoritative</text>
<text x="566.0" y="80" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">api A, TTL 60</text>
<path d="M138 68 L226 68" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-neg3)"/>
<path d="M414 68 L502 68" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-neg3)"/>
<text x="10" y="172" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">negative TTL: 900 s</text>
<rect x="10" y="180" width="620" height="14" rx="7" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="10" y="180" width="93" height="14" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<rect x="10" y="216" width="620" height="32" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320.0" y="236" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">record published: api 60 A 192.0.2.20</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 366" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The record is created at the authoritative server">
<defs><marker id="dns-neg3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="40" y="8" width="260" height="48" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="170" y="29" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">You</text>
<text x="170" y="48" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">adds record</text>
<rect x="40" y="100" width="260" height="68" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="170" y="121" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">Resolver</text>
<text x="170" y="140" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">still holds</text>
<text x="170" y="158" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">api: NXDOMAIN</text>
<rect x="40" y="212" width="260" height="48" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="170" y="233" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Authoritative</text>
<text x="170" y="252" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">api A, TTL 60</text>
<path d="M170 58 L170 97" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-neg3)" />
<path d="M170 170 L170 209" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-neg3)" />
<text x="8" y="288" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">negative TTL: 900 s</text>
<rect x="8" y="298" width="356" height="14" rx="7" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="8" y="298" width="53.4" height="14" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<rect x="8" y="324" width="356" height="32" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="344.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">record published: api 60 A 192.0.2.20</text>
</svg>
:::
:::step "You look it up again and the answer is still NXDOMAIN, straight from cache. The authoritative server is never asked."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The cached NXDOMAIN is served again">
<defs><marker id="dns-neg4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="30" width="128" height="76" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="74.0" y="64" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">You</text>
<text x="74.0" y="80" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">gets NXDOMAIN</text>
<rect x="226" y="16" width="188" height="108" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="320.0" y="56" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">Resolver</text>
<text x="320.0" y="72" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">cache hit</text>
<text x="320.0" y="90" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">api: NXDOMAIN</text>
<rect x="502" y="30" width="128" height="76" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="566.0" y="64" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Authoritative</text>
<text x="566.0" y="80" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">api A, TTL 60</text>
<path d="M226 68 L138 68" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#dns-neg4)"/>
<path d="M414 68 L502 68" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-neg4)"/>
<text x="10" y="172" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">negative TTL: 900 s</text>
<rect x="10" y="180" width="620" height="14" rx="7" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="10" y="180" width="217" height="14" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<rect x="10" y="216" width="620" height="32" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320.0" y="236" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">still NXDOMAIN. The TTL of 60 plays no part.</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 366" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The cached NXDOMAIN is served again">
<defs><marker id="dns-neg4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="40" y="8" width="260" height="48" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="170" y="29" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">You</text>
<text x="170" y="48" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">gets NXDOMAIN</text>
<rect x="40" y="100" width="260" height="68" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="170" y="121" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">Resolver</text>
<text x="170" y="140" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">cache hit</text>
<text x="170" y="158" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">api: NXDOMAIN</text>
<rect x="40" y="212" width="260" height="48" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="170" y="233" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Authoritative</text>
<text x="170" y="252" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">api A, TTL 60</text>
<path d="M170 98 L170 59" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#dns-neg4)" />
<path d="M170 170 L170 209" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-neg4)" />
<text x="8" y="288" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">negative TTL: 900 s</text>
<rect x="8" y="298" width="356" height="14" rx="7" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="8" y="298" width="124.6" height="14" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<rect x="8" y="324" width="356" height="32" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="344.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">still NXDOMAIN. The TTL of 60 plays no part.</text>
</svg>
:::
:::step "Asking the authoritative server directly shows the record is there. So the change is published, and what you see elsewhere is a cache."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Querying the authoritative server directly">
<defs><marker id="dns-neg5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="30" width="128" height="76" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="74.0" y="64" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">You</text>
<text x="74.0" y="80" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">dig @ns1</text>
<rect x="226" y="16" width="188" height="108" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="320.0" y="56" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">Resolver</text>
<text x="320.0" y="72" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">bypassed</text>
<text x="320.0" y="90" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">api: NXDOMAIN</text>
<rect x="502" y="30" width="128" height="76" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="566.0" y="64" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Authoritative</text>
<text x="566.0" y="80" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">api A, TTL 60</text>
<path d="M138 68 L226 68" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-neg5)"/>
<path d="M414 68 L502 68" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-neg5)"/>
<path d="M74 106 L74 146 L566 146 L566 106" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#dns-neg5)" marker-start="url(#dns-neg5)"/>
<text x="320" y="140" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="400">ask the source directly</text>
<text x="10" y="172" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">negative TTL: 900 s</text>
<rect x="10" y="180" width="620" height="14" rx="7" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="10" y="180" width="341" height="14" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<rect x="10" y="216" width="620" height="32" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1"/>
<text x="320.0" y="236" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">aa flag set: api 60 A 192.0.2.20</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 366" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Querying the authoritative server directly">
<defs><marker id="dns-neg5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="40" y="8" width="260" height="48" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="170" y="29" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">You</text>
<text x="170" y="48" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">dig @ns1</text>
<rect x="40" y="100" width="260" height="68" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="170" y="121" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">Resolver</text>
<text x="170" y="140" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">bypassed</text>
<text x="170" y="158" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">api: NXDOMAIN</text>
<rect x="40" y="212" width="260" height="48" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="170" y="233" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Authoritative</text>
<text x="170" y="252" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">api A, TTL 60</text>
<path d="M170 58 L170 97" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-neg5)" />
<path d="M170 170 L170 209" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="5 4" marker-end="url(#dns-neg5)" />
<path d="M303 32 L346 32 Q354 32 354 40 L354 228 Q354 236 346 236 L303 236" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#dns-neg5)" marker-start="url(#dns-neg5)" />
<text x="184" y="76" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">ask the source</text>
<text x="184" y="93.5" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">directly</text>
<text x="8" y="288" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">negative TTL: 900 s</text>
<rect x="8" y="298" width="356" height="14" rx="7" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="8" y="298" width="195.8" height="14" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<rect x="8" y="324" width="356" height="32" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1" />
<text x="186" y="344.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">aa flag set: api 60 A 192.0.2.20</text>
</svg>
:::
:::step "After up to 900 seconds the negative entry expires. The next question goes to the source and the new address appears."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The negative entry expires and the record resolves">
<defs><marker id="dns-neg6" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="30" width="128" height="76" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="74.0" y="64" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">You</text>
<text x="74.0" y="80" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">gets the A</text>
<rect x="226" y="16" width="188" height="108" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="320.0" y="56" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">Resolver</text>
<text x="320.0" y="72" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">asks again</text>
<text x="320.0" y="90" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">api: 192.0.2.20</text>
<rect x="502" y="30" width="128" height="76" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="566.0" y="64" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Authoritative</text>
<text x="566.0" y="80" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">api A, TTL 60</text>
<path d="M226 68 L138 68" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#dns-neg6)"/>
<path d="M502 68 L414 68" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#dns-neg6)"/>
<text x="10" y="172" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">negative TTL: 900 s</text>
<rect x="10" y="180" width="620" height="14" rx="7" fill="none" stroke="var(--line)" stroke-width="1"/>
<rect x="10" y="180" width="620" height="14" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<rect x="10" y="216" width="620" height="32" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320.0" y="236" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">entry expired: the name finally resolves</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 366" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The negative entry expires and the record resolves">
<defs><marker id="dns-neg6" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="40" y="8" width="260" height="48" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="170" y="29" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">You</text>
<text x="170" y="48" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">gets the A</text>
<rect x="40" y="100" width="260" height="68" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="170" y="121" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">Resolver</text>
<text x="170" y="140" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">asks again</text>
<text x="170" y="158" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">api: 192.0.2.20</text>
<rect x="40" y="212" width="260" height="48" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="170" y="233" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Authoritative</text>
<text x="170" y="252" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">api A, TTL 60</text>
<path d="M170 98 L170 59" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#dns-neg6)" />
<path d="M170 210 L170 171" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#dns-neg6)" />
<text x="8" y="288" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">negative TTL: 900 s</text>
<rect x="8" y="298" width="356" height="14" rx="7" fill="none" stroke="var(--line)" stroke-width="1" />
<rect x="8" y="298" width="356" height="14" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3" />
<rect x="8" y="324" width="356" height="32" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="344.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">entry expired: the name finally resolves</text>
</svg>
:::
:::

:::callout warn "Do not look up a name before it exists"
Create the record first, confirm it on the authoritative server, and only then ask your usual resolver. If you already asked, wait out the SOA-derived TTL or purge that resolver's cache.
:::

The root zone shows the scale this can reach: its SOA has a TTL and MINIMUM of 86400. Resolvers clamp such values. BIND's `max-ncache-ttl` defaults to 3 hours and Unbound's `cache-max-negative-ttl` to 1 hour.

:::now-progress
# negative answer lifetime, relative to 86400 s
root zone SOA · 86400 s | 100 | warn
BIND max-ncache-ttl default · 3 hours | 13 | acc
Unbound negative cap default · 1 hour | 4 | blue
:::

:::details "Signed zones add a twist: denial from cache"
Signed zones add a twist. DNSSEC proves non-existence with records that cover a whole gap between two names, and RFC 8198 lets a validating resolver reuse that proof for other names in the gap. A name you never asked about can be denied from cache.
:::

:::eyebrow part five · aliases and sizes
:::

## CNAME rules

A `CNAME` says "this name is an alias; the real records are at that name". The resolver restarts its work at the target, and the response carries the whole chain. Each link has its own TTL, so the chain can change one piece at a time: in the canned response the alias lives 300 seconds and the addresses 60.

The rules follow from what an alias means (RFC 1034 section 3.6.2, clarified in RFC 2181 section 10):

:::signals
:::signal 1. No other data
A name with a CNAME has no A, MX or TXT beside it. DNSSEC's own records are the exception.
:::
:::signal 2. One per name
There is one CNAME per name. It cannot point two ways.
:::
:::signal 3. Never at the apex
example.com must have SOA and NS records, so rule 1 forbids a CNAME there.
:::
:::signal 4. NS and MX targets
They must not be aliases. They have to name something with address records.
:::
:::signal 5. NXDOMAIN is about the last name
A response can contain a CNAME and still say NXDOMAIN, because the target is missing. Check the target before blaming the alias.
:::
:::

Rule 3 is the one people hit, when a hosting service says "point a CNAME at us" and you want the bare domain. There are three ways out:

:::matrix
| Option | How it works | Cost |
|---|---|---|
| Provider "ALIAS" or "CNAME flattening" | Their server looks up the target and answers with `A`/`AAAA` | Not a standard record; the provider resolves from its own location, which can confuse geographic steering |
| `HTTPS` record in alias mode (RFC 9460) | A standard aliasing record that is allowed at the apex | Only helps clients that query it, so keep address records too |
| Plain `A`/`AAAA` at the apex, redirect to `www` | Put the CNAME on `www` | You must track the address yourself |
:::

I would take the third where the addresses are stable, because it has the fewest moving parts.

:::callout danger "The missing trailing dot"
One related surprise: in a zone file, a name without a trailing dot is relative. Writing `www IN CNAME edge.example.net` without the final dot, inside `example.com`, points at `edge.example.net.example.com.`. Many web forms apply the same rule, or quietly do not, so read back what was published.
:::

## Size: 512 bytes, EDNS and TCP

The original protocol limits a UDP message to 512 bytes. A larger response is cut down and sent with the TC bit set, and the client repeats the question over TCP, where each message is prefixed with a two-byte length.

512 bytes is tight once you add long `TXT` records or DNSSEC signatures. EDNS(0) (RFC 6891) extends the protocol without changing the header. The client adds an `OPT` pseudo-record to the additional section, reusing its fields: CLASS carries the largest UDP response the client can receive, and the TTL field carries extra RCODE bits, a version and flags, including DO ("send me DNSSEC records").

:::math
1232 = \underbrace{1280}_{\text{IPv6 minimum MTU}} - \underbrace{40}_{\text{IPv6 header}} - \underbrace{8}_{\text{UDP header}}
:::

Bigger is not always better. A UDP datagram larger than the path allows is split into IP fragments, fragments are often dropped by firewalls, and they make spoofing easier. DNS Flag Day 2020 settled on advertising 1232 bytes, which is the IPv6 minimum MTU of 1280 minus 40 bytes of IPv6 header and 8 of UDP. BIND and Unbound both default to 1232. RFC 9715, published in January 2025 as informational guidance, recommends not going above 1400.

:::callout warn "TCP is not optional"
TCP is not optional. RFC 7766 requires DNS implementations to support it. A firewall that allows UDP port 53 and blocks TCP port 53 gives you a nasty symptom: most names resolve, and the ones with large answers time out. You can test a server with `dig +tcp`.
:::

:::section a short history
:::

:::timeline
2026 KSK-2024 takes over — the new root key, tag 38696, starts signing on 11 October.
2025 RFC 9715 — informational guidance on avoiding IP fragmentation in DNS over UDP.
2023 RFC 9460, 9471, 9520 — SVCB and HTTPS records, glue in referrals, caching of failures.
2022 RFC 9250 — DNS over QUIC.
2020 DNS Flag Day — settles on advertising 1232 bytes.
2018 RFC 8484 — DNS over HTTPS.
2016 RFC 7766 and 7858 — TCP is required, and DNS over TLS arrives.
2013 RFC 6891 — EDNS(0) as used today.
2005 RFC 4033 to 4035 — DNSSEC in its current form.
1998 RFC 2308 — negative caching.
1987 RFC 1035 — the wire format everything above still uses.
:::

:::eyebrow part six · trust and privacy
:::

## DNSSEC in outline

Nothing so far lets a resolver know that the data is genuine. DNSSEC (RFC 4033 to 4035) adds signatures to the data, so it can be checked no matter who delivered it.

:::diagram "The DNSSEC chain of trust, from a key you hold to the record you asked for"
<svg viewBox="0 0 640 348" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="DNSSEC chain of trust from the root trust anchor down to one record">
<defs><marker id="dns-sec" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="150" y="10" width="340" height="48" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="320.0" y="30" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">trust anchor</text>
<text x="320.0" y="46" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">the root key you already hold</text>
<rect x="150" y="80" width="340" height="48" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="320.0" y="100" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">root zone</text>
<text x="320.0" y="116" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">signs DS for com</text>
<rect x="150" y="150" width="340" height="48" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="320.0" y="170" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">com zone</text>
<text x="320.0" y="186" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">signs DS for example.com</text>
<rect x="150" y="220" width="340" height="48" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="320.0" y="240" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">example.com zone</text>
<text x="320.0" y="256" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">DNSKEY signs the RRset</text>
<rect x="150" y="290" width="340" height="48" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="320.0" y="310" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">www A + RRSIG</text>
<text x="320.0" y="326" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">your record, verified</text>
<path d="M320 58 L320 80" fill="none" stroke="var(--dim)" stroke-width="1.2" marker-end="url(#dns-sec)"/>
<text x="334" y="73" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">matches root DNSKEY</text>
<path d="M320 128 L320 150" fill="none" stroke="var(--dim)" stroke-width="1.2" marker-end="url(#dns-sec)"/>
<text x="334" y="143" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">DS = hash of com key</text>
<path d="M320 198 L320 220" fill="none" stroke="var(--dim)" stroke-width="1.2" marker-end="url(#dns-sec)"/>
<text x="334" y="213" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">DS = hash of child key</text>
<path d="M320 268 L320 290" fill="none" stroke="var(--dim)" stroke-width="1.2" marker-end="url(#dns-sec)"/>
<text x="334" y="283" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">RRSIG checks out</text>
</svg>
:::

:::accordion 1 "Signing" "what the zone publishes" blue open
:::decision RRSIG on every RRset
Each RRset in a signed zone gets an RRSIG record holding a signature with an expiry date.
:::
:::decision DNSKEY for the public keys
Usually a key-signing key signs the key set and a zone-signing key signs everything else.
:::
:::decision DS in the parent
The parent zone publishes a DS record, a hash of the child's key, and signs it.
:::
:::
:::accordion 2 "Validating" "what the resolver checks" teal
:::decision Start at the trust anchor
The validator starts from the root key it already has, and follows DS to DNSKEY to RRSIG down to your record.
:::
:::decision Prove the no
Non-existence is proven with NSEC or NSEC3 records, so a "no" cannot be forged either.
:::
:::decision Keep the anchor fresh
KSK-2024 (key tag 38696) took over signing on 11 October 2026, and IANA's schedule revokes its predecessor on 11 January 2027. A validator with a stale trust anchor cannot validate anything.
:::
:::
:::accordion 3 "Limits" "what it does not do" amber
:::decision No encryption
DNSSEC does not encrypt anything.
:::
:::decision Only signed zones
It protects only zones that are signed and delegated with a DS.
:::
:::decision The AD flag is second hand
A stub that trusts the AD (authentic data) flag is trusting its resolver and the path to it.
:::
:::

:::callout danger "SERVFAIL from validation"
When validation fails, the resolver returns `SERVFAIL`. Typical causes are expired signatures, or a `DS` at the registrar that no longer matches any key, often after moving DNS providers. The quick test is `dig +cd` (checking disabled): if that returns data and the normal query returns `SERVFAIL`, suspect DNSSEC. Some resolvers also explain why with an Extended DNS Error code (RFC 8914).
:::

## Encrypted DNS

Classic DNS travels in clear text, so anyone on the path can read your questions and, without DNSSEC validation, rewrite the answers. Encrypted transports carry the same messages inside a secure channel.

:::matrix
| Protocol | Transport | Port | RFC |
|---|---|---|---|
| Do53 (classic) | UDP and TCP, clear text | 53 | 1035 |
| DNS over TLS (DoT) | TLS over TCP | 853 | 7858 |
| DNS over HTTPS (DoH) | HTTPS | 443 | 8484 |
| DNS over QUIC (DoQ) | QUIC over UDP | 853 | 9250 |
:::

DoT's own port makes it easy to identify and block; DoH looks like other web traffic. A DoH body is the wire-format message from earlier, with media type `application/dns-message`.

:::tabs
:::tab "What it hides"
:::concept dist "One hop"
The encryption covers the hop between you and the resolver. The resolver still sees every question, so you are choosing whom to trust.
:::
:::
:::tab "What it does not prove"
:::concept micro "Authenticity"
It says nothing about whether the data is genuine. That is DNSSEC's job.
:::
:::
:::tab "What still leaks"
:::concept perf "The host name"
The host name can still leak when you connect, for example in the TLS server name.
:::
:::
:::

:::callout note "It changes your debugging"
It also matters for debugging. A browser using DoH may bypass your operating system's resolver completely, along with the internal names your company's resolver knows.
:::

:::eyebrow part seven · the runbook
:::

## "I changed the record and nothing happened"

Work from the source outward.

:::mermaid
flowchart TD
    A[Record changed, old answer still seen] --> B{Do the com NS match your provider?}
    B -- no --> B1[You edited a zone nobody asks]
    B -- yes --> C{Do authoritative servers give the new value?}
    C -- no --> C1[Not published: check names, deploy, zone transfer]
    C -- yes --> D{Do recursive resolvers give the new value?}
    D -- no --> D1[A cache: wait out the old TTL]
    D -- yes --> E{Does getent agree?}
    E -- no --> E1[hosts file, local daemon, VPN, split horizon]
    E -- yes --> F[Restart pools, then look beyond DNS]
:::

### 1. Find who is really authoritative

```sh
dig +trace example.com NS
```

`+trace` makes `dig` follow the referrals itself from the root. Compare the name servers in the `com` referral with the provider where you made the edit. If they differ, you edited a zone nobody asks. This happens after moving providers, when the old control panel still accepts changes.

### 2. Ask every authoritative server directly

```sh
dig @ns1.example.com www.example.com A +norecurse
dig @ns2.example.com www.example.com A +norecurse
dig example.com +nssearch
```

Look for the `aa` flag. If a server gives the old value, no cache is involved: the change is not published. Check for a relative-name mistake, an edit that was saved but not deployed, or a secondary that has not transferred the zone. `+nssearch` shows each server's SOA serial, and a lagging serial gives that last case away.

### 3. Ask the recursive resolvers

```sh
dig www.example.com A
dig @1.1.1.1 www.example.com A
dig @8.8.8.8 www.example.com A
```

An old value with a shrinking TTL is a cache doing its job. The TTL shown is how much longer it may last. A large public resolver is many machines with separate caches, so repeated queries can show different countdowns, or old and new values in turn.

`NXDOMAIN` here but not at the source means negative caching. Google Public DNS (`dns.google/cache`) and Cloudflare (`one.one.one.one/purge-cache/`) offer pages that flush a name. They do nothing for anyone else's resolver.

### 4. Ask the way your application asks

```sh
getent ahosts www.example.com
```

`dig` builds its own packets. It ignores `/etc/hosts` and the rest of the system's name lookup configuration, so `dig` being right does not mean your program is. `getent` goes through `getaddrinfo`. If the two disagree, look for a hosts file entry, a local caching daemon, a VPN with its own resolver, or split-horizon DNS that gives internal clients a different zone.


### 5. Clear or restart the local layers

:::matrix
| Layer | What to do |
|---|---|
| systemd-resolved | `resolvectl flush-caches` |
| macOS | `sudo dscacheutil -flushcache; sudo killall -HUP mDNSResponder` |
| Windows | `ipconfig /flushdns` |
| Chrome and relatives | `chrome://net-internals/#dns`, clear the host cache |
| nginx with a static upstream name | reload |
| Long-running apps and pools | recycle connections, or restart |
:::

:::callout info "Still old? Probably not DNS"
If all of this shows the new address and the page still looks old, it is probably not DNS. Check which address the connection used (`curl -v` prints it), then look at the CDN, the HTTP cache and redirects.
:::

### Planning a change so none of this happens

For a change of address:

:::icon-cards accent
clock | 1. Note the current TTL | Say 3600.
flag | 2. Lower it to 60, then wait | Wait at least 3600 seconds. This is the step people skip.
network | 3. Change the address | Keep the old server answering.
chip | 4. Watch the drain | Watch traffic on the old address, allowing for clients that hold connections.
star | 5. Raise the TTL again | Back to normal.
:::

:::details "Changing DNS provider is a different beast"
For a change of DNS provider the TTL that hurts is on the delegation, and you may not control it. The delegations in the root zone use 172800 seconds, two days, and `dig +trace` shows you the value on yours. Copy every record to the new provider first and compare both with `dig @`. If the zone is signed, plan the `DS` change as its own step: the simple route is to remove the `DS`, wait out its TTL, move, and sign again. Then change the name servers and keep the old zone serving for longer than the longest delegation TTL.
:::

:::callout tip "What I would set as defaults"
A TTL of an hour for records that rarely change, 60 to 300 seconds for ones you may need to fail over, and an SOA MINIMUM of a few minutes. Short TTLs cost more queries and make you depend more on your provider being up, so do not set 30 seconds everywhere out of nervousness.
:::

:::section the toolbox
:::

:::stack
dig +trace | follow referrals from the root yourself
dig @server +norecurse | ask one authoritative server
dig +nssearch | compare SOA serials across servers
dig +tcp | check that TCP port 53 works
dig +cd | rule DNSSEC validation in or out
getent ahosts | ask the way your program asks
resolvectl | inspect and flush systemd-resolved
curl -v | see which address the connection used
:::

## Takeaways

:::icon-cards
layers | Three roles | A stub asks, a recursive resolver walks and caches, an authoritative server knows. Editing a record changes only the last.
network | Referrals | Resolution follows referrals from the root; glue breaks the circle when a zone's name servers live inside it.
clock | The old TTL | The wait after a change is governed by the old TTL, not the new one.
flag | Cached "no" | "No" is cached for min(SOA TTL, SOA MINIMUM), subject to resolver caps.
book | CNAME | A CNAME cannot share a name with other data, which is why it cannot sit at the apex.
terminal | Size | Keep TCP port 53 open. A 1232-byte EDNS size avoids most fragmentation trouble.
shield | Two different jobs | DNSSEC authenticates data; DoT, DoH and DoQ hide one hop. Neither does the other's job.
star | Debug outward | Debug from the authoritative server outward, and test the path your program uses.
:::

## Further reading

- [RFC 1035: Domain names, implementation and specification](https://www.rfc-editor.org/rfc/rfc1035.txt)
- [RFC 2181: Clarifications to the DNS specification](https://www.rfc-editor.org/rfc/rfc2181.txt)
- [RFC 2308: Negative caching of DNS queries](https://www.rfc-editor.org/rfc/rfc2308.txt)
- [RFC 4035: Protocol modifications for DNSSEC](https://www.rfc-editor.org/rfc/rfc4035.txt)
- [RFC 6891: Extension mechanisms for DNS (EDNS(0))](https://www.rfc-editor.org/rfc/rfc6891.txt)
- [RFC 9460: SVCB and HTTPS resource records](https://www.rfc-editor.org/rfc/rfc9460.txt)
- [RFC 9520: Negative caching of DNS resolution failures](https://www.rfc-editor.org/rfc/rfc9520.txt)
- [RFC 9715: IP fragmentation avoidance in DNS over UDP](https://www.rfc-editor.org/rfc/rfc9715)
- [IANA: DNSSEC trust anchors and rollovers](https://www.iana.org/dnssec/files)
- [resolv.conf(5)](https://www.man7.org/linux/man-pages/man5/resolv.conf.5.html)
