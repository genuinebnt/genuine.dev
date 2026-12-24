Heartbeats through a central server don't scale: the coordinator becomes a SPoF and
a fan-in bottleneck. **SWIM** (Scalable Weakly-consistent Infection-style Process group
Membership) spreads failure detection with gossip — the same family NotiQ
uses for worker membership.

:::meta-pills
Protocol | SWIM
Answers | who is in the group?
Guarantee | eventual, not linearizable
Load per member | roughly constant
:::

:::callout tip "The big idea"
Split one job into two. **Failure detection** finds out that something is wrong.
**Dissemination** tells everyone else. SWIM does the second by riding on the messages of the
first.
:::

:::section why not heartbeats
:::

## What goes wrong with the obvious designs

The first idea is that every node reports to one monitor. The second is that every node
reports to every other node. Both break, in different ways.

:::tabs
:::tab "Central monitor"
:::concept dist "Shape"
Everyone sends heartbeats to one place, which decides who is alive and tells the rest.
:::
:::concept perf "Where it hurts"
The monitor receives traffic proportional to the group size, and its own failure or isolation blinds everyone at once.
:::
:::
:::tab "All to all"
:::concept dist "Shape"
Each member heartbeats every other member and keeps its own list.
:::
:::concept perf "Where it hurts"
Total messages per period grow with the square of the group size. Ten times the members means about a hundred times the traffic.
:::
:::
:::tab "SWIM"
:::concept dist "Shape"
Each member probes one other member per period and passes news along on the same packets.
:::
:::concept perf "Where it hurts"
News takes a few periods to reach everyone, so members can briefly disagree.
:::
:::
:::

:::math
\text{all-to-all} = n(n-1) \ \text{messages per period} \qquad \text{SWIM} = O(n)
:::

:::section the detector
:::

## Ping → ack → suspect

Each node periodically picks a random peer and sends a **ping**. No ack within timeout?
**Indirect probe**: ask other nodes to ping the target. Still silent? Mark **suspect**,
then propagate via infection-style gossip.

:::diagram-sequence
:::step "One protocol period starts. A picks a member, B, and pings it directly."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="SWIM step 1">
<defs><marker id="sw-s1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<path d="M92.0 130.0 L268.0 130.0" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#sw-s1)"/>
<text x="180" y="122" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10" font-weight="400">ping</text>
<circle cx="60.0" cy="130.0" r="27" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="60" y="134" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">A</text>
<text x="60" y="172" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10" font-weight="400">prober</text>
<circle cx="300.0" cy="130.0" r="27" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="300" y="134" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">B</text>
<circle cx="180.0" cy="46.0" r="27" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="180" y="50" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">C</text>
<circle cx="180.0" cy="214.0" r="27" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="180" y="218" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">D</text>
<rect x="350" y="60" width="280" height="112" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="364" y="88" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">protocol period T</text>
<text x="364" y="110" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">A -&gt; B: ping</text>
<text x="364" y="132" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">one target</text>
<text x="364" y="154" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">per period</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 352" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="SWIM step 1">
<defs><marker id="sw-s1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<path d="M98 115 L274 115" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#sw-s1)" />
<text x="186" y="108" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">ping</text>
<circle cx="66" cy="115" r="27" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="66" y="119" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">A</text>
<text x="66" y="158.1" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">prober</text>
<circle cx="306" cy="115" r="27" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="306" y="119" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">B</text>
<circle cx="186" cy="31" r="27" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="186" y="35" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">C</text>
<circle cx="186" cy="199" r="27" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="186" y="203" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">D</text>
<rect x="4" y="250" width="364" height="92" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="20" y="272" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">protocol period T</text>
<text x="20" y="292" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">A -&gt; B: ping</text>
<text x="20" y="312" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">one target</text>
<text x="20" y="332" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">per period</text>
</svg>
:::
:::step "No ack comes back in time. A cannot tell a dead B from a lost packet or a bad link."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="SWIM step 2">
<defs><marker id="sw-s2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<path d="M92.0 130.0 L268.0 130.0" fill="none" stroke="var(--dim)" stroke-width="1.6" stroke-dasharray="4 4" marker-end="url(#sw-s2)"/>
<text x="180" y="122" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">no ack</text>
<circle cx="60.0" cy="130.0" r="27" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="60" y="134" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">A</text>
<text x="60" y="172" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10" font-weight="400">prober</text>
<circle cx="300.0" cy="130.0" r="27" fill="none" stroke="var(--dim)" stroke-width="1.8" stroke-dasharray="5 4"/>
<text x="300" y="134" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="700">B</text>
<text x="300" y="172" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">silent</text>
<circle cx="180.0" cy="46.0" r="27" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="180" y="50" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">C</text>
<circle cx="180.0" cy="214.0" r="27" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="180" y="218" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">D</text>
<rect x="350" y="60" width="280" height="112" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="364" y="88" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">timer expired</text>
<text x="364" y="110" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">dead node?</text>
<text x="364" y="132" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">dropped packet?</text>
<text x="364" y="154" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">broken A-B link?</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 352" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="SWIM step 2">
<defs><marker id="sw-s2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<path d="M98 115 L274 115" fill="none" stroke="var(--dim)" stroke-width="1.6" stroke-dasharray="4 4" marker-end="url(#sw-s2)" />
<text x="186" y="108" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">no ack</text>
<circle cx="66" cy="115" r="27" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="66" y="119" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">A</text>
<text x="66" y="158.1" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">prober</text>
<circle cx="306" cy="115" r="27" fill="none" stroke="var(--dim)" stroke-width="1.8" stroke-dasharray="5 4" />
<text x="306" y="119" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="700">B</text>
<text x="306" y="158.1" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">silent</text>
<circle cx="186" cy="31" r="27" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="186" y="35" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">C</text>
<circle cx="186" cy="199" r="27" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="186" y="203" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">D</text>
<rect x="4" y="250" width="364" height="92" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="20" y="272" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">timer expired</text>
<text x="20" y="292" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">dead node?</text>
<text x="20" y="312" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">dropped packet?</text>
<text x="20" y="332" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">broken A-B link?</text>
</svg>
:::
:::step "A asks k other members to ping B for it. A relayed ack would clear B."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="SWIM step 3">
<defs><marker id="sw-s3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<path d="M86.2 111.6 L153.8 64.4" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#sw-s3)"/>
<text x="90" y="78" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10" font-weight="400">ping-req</text>
<path d="M86.2 148.4 L153.8 195.6" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#sw-s3)"/>
<text x="90" y="190" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10" font-weight="400">ping-req</text>
<path d="M206.2 64.4 L273.8 111.6" fill="none" stroke="var(--dim)" stroke-width="1.6" stroke-dasharray="4 4" marker-end="url(#sw-s3)"/>
<text x="270" y="78" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">ping</text>
<path d="M206.2 195.6 L273.8 148.4" fill="none" stroke="var(--dim)" stroke-width="1.6" stroke-dasharray="4 4" marker-end="url(#sw-s3)"/>
<text x="270" y="190" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">ping</text>
<circle cx="60.0" cy="130.0" r="27" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="60" y="134" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">A</text>
<text x="60" y="172" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10" font-weight="400">prober</text>
<circle cx="300.0" cy="130.0" r="27" fill="none" stroke="var(--dim)" stroke-width="1.8" stroke-dasharray="5 4"/>
<text x="300" y="134" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="700">B</text>
<text x="300" y="172" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">silent</text>
<circle cx="180.0" cy="46.0" r="27" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="180" y="50" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">C</text>
<circle cx="180.0" cy="214.0" r="27" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="180" y="218" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">D</text>
<rect x="350" y="60" width="280" height="112" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="364" y="88" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">indirect probe</text>
<text x="364" y="110" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">here k = 2</text>
<text x="364" y="132" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">different network</text>
<text x="364" y="154" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">paths to B</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 352" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="SWIM step 3">
<defs><marker id="sw-s3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<path d="M92.2 96.6 L159.8 49.4" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#sw-s3)" />
<text x="84" y="56" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">ping-req</text>
<path d="M92.2 133.4 L159.8 180.6" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#sw-s3)" />
<text x="84" y="190" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">ping-req</text>
<path d="M212.2 49.4 L279.8 96.6" fill="none" stroke="var(--dim)" stroke-width="1.6" stroke-dasharray="4 4" marker-end="url(#sw-s3)" />
<text x="290" y="56" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">ping</text>
<path d="M212.2 180.6 L279.8 133.4" fill="none" stroke="var(--dim)" stroke-width="1.6" stroke-dasharray="4 4" marker-end="url(#sw-s3)" />
<text x="290" y="190" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">ping</text>
<circle cx="66" cy="115" r="27" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="66" y="119" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">A</text>
<text x="66" y="158.1" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">prober</text>
<circle cx="306" cy="115" r="27" fill="none" stroke="var(--dim)" stroke-width="1.8" stroke-dasharray="5 4" />
<text x="306" y="119" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="700">B</text>
<text x="306" y="158.1" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">silent</text>
<circle cx="186" cy="31" r="27" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="186" y="35" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">C</text>
<circle cx="186" cy="199" r="27" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="186" y="203" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">D</text>
<rect x="4" y="250" width="364" height="92" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="20" y="272" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">indirect probe</text>
<text x="20" y="292" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">here k = 2</text>
<text x="20" y="312" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">different network</text>
<text x="20" y="332" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">paths to B</text>
</svg>
:::
:::step "Still nothing. A marks B suspect and piggybacks that rumour on its ordinary pings and acks."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="SWIM step 4">
<defs><marker id="sw-s4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<path d="M86.2 111.6 L153.8 64.4" fill="none" stroke="var(--vio)" stroke-width="1.6" marker-end="url(#sw-s4)"/>
<text x="90" y="78" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="10" font-weight="400">suspect B</text>
<path d="M86.2 148.4 L153.8 195.6" fill="none" stroke="var(--vio)" stroke-width="1.6" marker-end="url(#sw-s4)"/>
<text x="90" y="190" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="10" font-weight="400">suspect B</text>
<circle cx="60.0" cy="130.0" r="27" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="60" y="134" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">A</text>
<text x="60" y="172" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10" font-weight="400">prober</text>
<circle cx="300.0" cy="130.0" r="27" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.8"/>
<text x="300" y="134" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="13" font-weight="700">B</text>
<text x="300" y="172" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="10" font-weight="400">suspect</text>
<circle cx="180.0" cy="46.0" r="27" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="180" y="50" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">C</text>
<circle cx="180.0" cy="214.0" r="27" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="180" y="218" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">D</text>
<rect x="350" y="60" width="280" height="112" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="364" y="88" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">{suspect, B, 7}</text>
<text x="364" y="110" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">7 = incarnation</text>
<text x="364" y="132" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">suspicion timer</text>
<text x="364" y="154" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">starts</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 352" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="SWIM step 4">
<defs><marker id="sw-s4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<path d="M92.2 96.6 L159.8 49.4" fill="none" stroke="var(--vio)" stroke-width="1.6" marker-end="url(#sw-s4)" />
<text x="84" y="56" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="13" font-weight="400">suspect B</text>
<path d="M92.2 133.4 L159.8 180.6" fill="none" stroke="var(--vio)" stroke-width="1.6" marker-end="url(#sw-s4)" />
<text x="84" y="190" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="13" font-weight="400">suspect B</text>
<circle cx="66" cy="115" r="27" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="66" y="119" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">A</text>
<text x="66" y="158.1" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">prober</text>
<circle cx="306" cy="115" r="27" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.8" />
<text x="306" y="119" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="13" font-weight="700">B</text>
<text x="306" y="158.1" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="13" font-weight="400">suspect</text>
<circle cx="186" cy="31" r="27" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="186" y="35" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">C</text>
<circle cx="186" cy="199" r="27" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="186" y="203" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">D</text>
<rect x="4" y="250" width="364" height="92" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="20" y="272" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">{suspect, B, 7}</text>
<text x="20" y="292" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">7 = incarnation</text>
<text x="20" y="312" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">suspicion timer</text>
<text x="20" y="332" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">starts</text>
</svg>
:::
:::step "B is alive after all and hears the rumour. It bumps its incarnation number and announces it is alive."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="SWIM step 5">
<defs><marker id="sw-s5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<path d="M273.8 119.6 L206.2 72.4" fill="none" stroke="var(--grn)" stroke-width="1.6" stroke-dasharray="4 4" marker-end="url(#sw-s5)"/>
<text x="270" y="78" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="10" font-weight="400">alive B 8</text>
<path d="M273.8 156.4 L206.2 203.6" fill="none" stroke="var(--grn)" stroke-width="1.6" stroke-dasharray="4 4" marker-end="url(#sw-s5)"/>
<text x="270" y="190" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="10" font-weight="400">alive B 8</text>
<circle cx="60.0" cy="130.0" r="27" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="60" y="134" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">A</text>
<text x="60" y="172" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10" font-weight="400">prober</text>
<circle cx="300.0" cy="130.0" r="27" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="300" y="134" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">B</text>
<circle cx="180.0" cy="46.0" r="27" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="180" y="50" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">C</text>
<circle cx="180.0" cy="214.0" r="27" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="180" y="218" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">D</text>
<rect x="350" y="60" width="280" height="112" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="364" y="88" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">{alive, B, 8}</text>
<text x="364" y="110" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">8 beats 7</text>
<text x="364" y="132" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">only B may raise</text>
<text x="364" y="154" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">its own number</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 352" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="SWIM step 5">
<defs><marker id="sw-s5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<path d="M279.8 104.6 L212.2 57.4" fill="none" stroke="var(--grn)" stroke-width="1.6" stroke-dasharray="4 4" marker-end="url(#sw-s5)" />
<text x="290" y="56" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="13" font-weight="400">alive B 8</text>
<path d="M279.8 141.4 L212.2 188.6" fill="none" stroke="var(--grn)" stroke-width="1.6" stroke-dasharray="4 4" marker-end="url(#sw-s5)" />
<text x="290" y="190" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="13" font-weight="400">alive B 8</text>
<circle cx="66" cy="115" r="27" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="66" y="119" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">A</text>
<text x="66" y="158.1" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">prober</text>
<circle cx="306" cy="115" r="27" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="306" y="119" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">B</text>
<circle cx="186" cy="31" r="27" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="186" y="35" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">C</text>
<circle cx="186" cy="199" r="27" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="186" y="203" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">D</text>
<rect x="4" y="250" width="364" height="92" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="20" y="272" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">{alive, B, 8}</text>
<text x="20" y="292" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">8 beats 7</text>
<text x="20" y="312" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">only B may raise</text>
<text x="20" y="332" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">its own number</text>
</svg>
:::
:::step "The other ending: if no refutation arrives before the suspicion timer expires, B is declared dead."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="SWIM step 6">
<defs><marker id="sw-s6" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<path d="M86.2 111.6 L153.8 64.4" fill="none" stroke="var(--vio)" stroke-width="1.6" marker-end="url(#sw-s6)"/>
<text x="90" y="78" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="10" font-weight="400">dead B</text>
<path d="M86.2 148.4 L153.8 195.6" fill="none" stroke="var(--vio)" stroke-width="1.6" marker-end="url(#sw-s6)"/>
<text x="90" y="190" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="10" font-weight="400">dead B</text>
<circle cx="60.0" cy="130.0" r="27" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8"/>
<text x="60" y="134" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">A</text>
<text x="60" y="172" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10" font-weight="400">prober</text>
<circle cx="300.0" cy="130.0" r="27" fill="none" stroke="var(--dim)" stroke-width="1.8" stroke-dasharray="5 4"/>
<text x="300" y="134" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="700">B</text>
<text x="300" y="172" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">dead</text>
<circle cx="180.0" cy="46.0" r="27" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="180" y="50" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">C</text>
<circle cx="180.0" cy="214.0" r="27" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8"/>
<text x="180" y="218" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">D</text>
<rect x="350" y="60" width="280" height="112" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="364" y="88" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">timer expired</text>
<text x="364" y="110" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">{confirm, B}</text>
<text x="364" y="132" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">removed from the</text>
<text x="364" y="154" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">member list</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 352" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="SWIM step 6">
<defs><marker id="sw-s6" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<path d="M92.2 96.6 L159.8 49.4" fill="none" stroke="var(--vio)" stroke-width="1.6" marker-end="url(#sw-s6)" />
<text x="84" y="56" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="13" font-weight="400">dead B</text>
<path d="M92.2 133.4 L159.8 180.6" fill="none" stroke="var(--vio)" stroke-width="1.6" marker-end="url(#sw-s6)" />
<text x="84" y="190" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="13" font-weight="400">dead B</text>
<circle cx="66" cy="115" r="27" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.8" />
<text x="66" y="119" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">A</text>
<text x="66" y="158.1" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">prober</text>
<circle cx="306" cy="115" r="27" fill="none" stroke="var(--dim)" stroke-width="1.8" stroke-dasharray="5 4" />
<text x="306" y="119" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="700">B</text>
<text x="306" y="158.1" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">dead</text>
<circle cx="186" cy="31" r="27" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="186" y="35" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">C</text>
<circle cx="186" cy="199" r="27" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.8" />
<text x="186" y="203" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">D</text>
<rect x="4" y="250" width="364" height="92" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="20" y="272" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">timer expired</text>
<text x="20" y="292" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">{confirm, B}</text>
<text x="20" y="312" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">removed from the</text>
<text x="20" y="332" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">member list</text>
</svg>
:::
:::

:::quote "Pull line"
One silent ping is a question. It takes a second opinion, and then a waiting period, to make
it an answer.
:::

:::mermaid
sequenceDiagram
  participant A
  participant C as Helper C
  participant B as Target B
  A->>B: ping
  Note over A,B: no ack before the timeout
  A->>C: ping-req B
  C->>B: ping
  B-->>C: ack
  C-->>A: ack for B
:::

The sequence above is the happy indirect case: the direct path from A to B is broken, but B
is fine, and a helper proves it.

:::grid
:::gitem ping
Are you there? Sent to one member each protocol period.
:::
:::gitem ack
Yes. Carries gossip back to the sender.
:::
:::gitem ping-req
Please check that member for me. Sent to k helpers.
:::
:::gitem suspect
I could not reach it. Speak up if you can.
:::
:::gitem alive
I am here, with a higher incarnation number.
:::
:::gitem confirm
The waiting period is over; treat it as failed.
:::
:::

## Choosing who to probe

Pure random choice is fine on average. With `n` members all picking at random, the chance that
*somebody* picks a given failed member in one period tends to `1 − 1/e`, so the expected wait
for the first probe stays constant as the group grows.

:::math
P(\text{probed this period}) = 1 - \left(1 - \frac{1}{n-1}\right)^{n-1} \longrightarrow 1 - e^{-1}
:::

Averages hide bad luck, though: one member could be skipped by a particular prober for a long
time. The paper's refinement is to shuffle the member list, walk it in order, and reshuffle
when the pass is complete. Every member is then probed by every other within a bounded time.

## Suspicion and incarnation numbers

Declaring death the moment probes fail punishes a node for a brief pause. Suspicion gives the
accused a chance to answer. But rumours travel out of order, so members need a rule for which
claim is newer. That is the **incarnation number**: a counter each member keeps about itself.

:::mermaid
stateDiagram-v2
  [*] --> Alive
  Alive --> Suspect: probes fail
  Suspect --> Alive: higher incarnation heard
  Suspect --> Dead: suspicion timer expires
  Dead --> [*]
:::

The diagram shows a member's life as seen by its peers. Only the member itself may raise its
incarnation number, which it does when it learns that it is suspected.

:::matrix
| I hold | I receive | Result |
|---|---|---|
| alive, i | suspect, i or higher | suspect |
| suspect, i | alive, higher than i | alive |
| suspect, i | alive, i or lower | stays suspect |
| alive, i | alive, higher than i | update the number |
| anything | confirm | dead |
:::

:::callout info "Why the equal case matters"
A suspicion at incarnation 7 beats an older "alive" at 7. Otherwise a stale good-news message
still circulating would cancel the suspicion without the accused ever having said anything new.
:::

:::details "How does a dead member come back?"
It joins again. Implementations usually remember dead members for a while so that late gossip
does not resurrect them, and a restarted process needs an identity or incarnation that is
clearly newer than the one that was buried.
:::

:::section spreading the news
:::

## Infection-style dissemination

SWIM does not broadcast. Each member keeps a small queue of recent membership changes and
tucks a few of them into the spare room of every ping, ack and ping-req it was going to send
anyway. A change is repeated a limited number of times and then dropped.

:::diagram "Infection-style spread roughly doubles the informed members each round, until repeats slow it near the end"
<svg viewBox="0 0 640 266" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Gossip spreading through a group">
<defs><marker id="sw-fig" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<circle cx="70.0" cy="130.0" r="9" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.5"/>
<text x="70" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">round 0: 1</text>
<path d="M82.0 129.0 L213.0 118.0" fill="none" stroke="var(--line)" stroke-width="1.1" marker-end="url(#sw-fig)"/>
<path d="M82.0 131.0 L213.0 142.0" fill="none" stroke="var(--line)" stroke-width="1.1" marker-end="url(#sw-fig)"/>
<circle cx="225.0" cy="117.0" r="9" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.5"/>
<circle cx="225.0" cy="143.0" r="9" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.5"/>
<text x="225" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">round 1: 2</text>
<path d="M236.8 115.0 L368.2 93.0" fill="none" stroke="var(--line)" stroke-width="1.1" marker-end="url(#sw-fig)"/>
<path d="M237.0 117.0 L368.0 117.0" fill="none" stroke="var(--line)" stroke-width="1.1" marker-end="url(#sw-fig)"/>
<path d="M237.0 143.0 L368.0 143.0" fill="none" stroke="var(--line)" stroke-width="1.1" marker-end="url(#sw-fig)"/>
<path d="M236.8 145.0 L368.2 167.0" fill="none" stroke="var(--line)" stroke-width="1.1" marker-end="url(#sw-fig)"/>
<circle cx="380.0" cy="91.0" r="9" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.5"/>
<circle cx="380.0" cy="117.0" r="9" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.5"/>
<circle cx="380.0" cy="143.0" r="9" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.5"/>
<circle cx="380.0" cy="169.0" r="9" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.5"/>
<text x="380" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">round 2: 4</text>
<path d="M391.4 87.2 L523.6 42.8" fill="none" stroke="var(--line)" stroke-width="1.1" marker-end="url(#sw-fig)"/>
<path d="M391.8 89.0 L523.2 67.0" fill="none" stroke="var(--line)" stroke-width="1.1" marker-end="url(#sw-fig)"/>
<path d="M391.8 115.0 L523.2 93.0" fill="none" stroke="var(--line)" stroke-width="1.1" marker-end="url(#sw-fig)"/>
<path d="M392.0 117.0 L523.0 117.0" fill="none" stroke="var(--line)" stroke-width="1.1" marker-end="url(#sw-fig)"/>
<path d="M392.0 143.0 L523.0 143.0" fill="none" stroke="var(--line)" stroke-width="1.1" marker-end="url(#sw-fig)"/>
<path d="M391.8 145.0 L523.2 167.0" fill="none" stroke="var(--line)" stroke-width="1.1" marker-end="url(#sw-fig)"/>
<path d="M391.8 171.0 L523.2 193.0" fill="none" stroke="var(--line)" stroke-width="1.1" marker-end="url(#sw-fig)"/>
<path d="M391.4 172.8 L523.6 217.2" fill="none" stroke="var(--line)" stroke-width="1.1" marker-end="url(#sw-fig)"/>
<circle cx="535.0" cy="39.0" r="9" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.5"/>
<circle cx="535.0" cy="65.0" r="9" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.5"/>
<circle cx="535.0" cy="91.0" r="9" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.5"/>
<circle cx="535.0" cy="117.0" r="9" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.5"/>
<circle cx="535.0" cy="143.0" r="9" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.5"/>
<circle cx="535.0" cy="169.0" r="9" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.5"/>
<circle cx="535.0" cy="195.0" r="9" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.5"/>
<circle cx="535.0" cy="221.0" r="9" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.5"/>
<text x="535" y="250" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">round 3: 8</text>
<text x="20" y="18" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">idealised spread: every informed member tells one new member per round</text>
</svg>
:::

:::math
\text{retransmissions per update} \approx \lambda \log n
:::

Because the number of informed members grows geometrically at first, the time to reach nearly
everyone grows with the logarithm of the group size, not with the size itself.

:::aside 🦠 "Epidemiologist"
The same mathematics that makes a cold hard to stop makes a membership update hard to lose.
No single message has to arrive.
:::

:::signals
:::signal Piggyback, do not broadcast
Reuse packets you already send, so bad news does not create a traffic spike at the worst moment.
:::
:::signal Newest news first
When the packet is nearly full, prefer updates that have been sent the fewest times.
:::
:::signal Keep a safety net
Some implementations also do an occasional full state exchange between two members, which repairs anything gossip missed.
:::
:::

## The false-positive knob

Aggressive timeouts catch failures fast but flag healthy nodes on slow networks.
Conservative timeouts delay failover. There is no free lunch — only a tunable trade-off.

:::accordion 1 "Tuning the detector" "four dials" amber open
:::decision Probe interval
How often a member probes. Shorter means faster detection and more background traffic.
:::
:::decision Probe timeout
How long to wait for a direct ack. It should sit above the normal round trip, including the slow tail.
:::
:::decision Indirect fan-out k
How many helpers to ask. More helpers means fewer false alarms from one bad path, at the price of extra packets.
:::
:::decision Suspicion timeout
How long the accused has to refute. It needs to cover the time for the rumour to reach it and for the answer to travel back.
:::
:::

:::callout warn "The sick accuser"
A node that is overloaded may miss acks that were sent perfectly well, and then accuse healthy
peers. HashiCorp's **Lifeguard** extensions to their memberlist library address this: a member
that doubts its own health relaxes its timeouts before blaming others.
:::

:::callout ℹ "The mental model"
SWIM gives you *eventually consistent membership* — not a linearizable registry.
Your routing layer (consistent hash ring, load balancer) must tolerate brief disagreement.
:::

## What not to build on it

:::cards
:::card green "Good fit" "owns: discovery"
- service membership
- cache routing
- failure hints
A brief disagreement costs a retry or a cache miss, and then heals by itself.
:::
:::card amber "Needs care" "owns: ownership moves"
- shard handoff
- job assignment
Two nodes may both think they own something for a while. Make the work idempotent or fence it.
:::
:::card pink "Wrong tool" "owns: exclusivity"
- locks
- leader election with safety
Use consensus, where a majority decides and a number that only goes up rejects the loser.
:::
:::

A partition shows the limit clearly. Each side will, in time, declare the other side dead and
carry on. SWIM does not stop either of them. If only one side may act, that decision belongs
to a quorum.

## Ops checklist

:::timeline
1 Set probe intervals from **p99 network RTT**, not mean.
2 Cap gossip fan-out — infection-style, not broadcast storms.
3 On suspect → confirm before draining — flapping nodes hurt more than slow detection.
4 Log *why* a node was marked (direct vs indirect timeout) — postmortems need it.
:::

:::icon-cards accent
clock | Detect | One probe per period, with helpers before any accusation.
shield | Suspect | A grace period and incarnation numbers let the accused answer.
network | Spread | News rides on existing packets and reaches the group in logarithmic time.
flag | Tolerate | Views disagree briefly, so whatever sits on top must cope.
:::

For where membership meets data placement, read [consistent hashing](/writing/consistent-hashing-virtual-nodes).
For consensus *after* you know who's alive, [Raft election](/writing/raft-leader-election-walkthrough).
