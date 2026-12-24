Raft exists because Paxos is correct and unreadable. Leader election is the piece
everyone sketches on a whiteboard and then gets subtly wrong in code. For why consensus
is needed at all, start with [[consensus-paxos-raft-and-leader-election]] and the
consistency models in [[cap-theorem-and-consistency-models]].

:::meta-pills
Algorithm | Raft
Focus | leader election
Fault model | crash and lost messages, not malice
Needs | a majority alive and connected
:::

:::quote "Diego Ongaro and John Ousterhout — In Search of an Understandable Consensus Algorithm, 2014"
Raft is a consensus algorithm for managing a replicated log.
:::

:::callout tip "The one invariant"
**At most one leader can be elected in a given term.** Every rule below exists to protect that
sentence, or to make sure the leader that wins does not lose committed data.
:::

:::section the cast
:::

## Roles and terms

Each server is follower, candidate, or leader. **Terms** are logical clocks — a stale
leader's writes must be rejected once a newer term has begun.

:::cards
:::card blue "Follower" "owns: answering"
- passive
- has a timer
Replies to leaders and candidates. Starts an election only if it hears nothing for too long.
:::
:::card purple "Candidate" "owns: asking"
- temporary
- votes for itself
Requests votes and waits for a majority, a rival leader, or another timeout.
:::
:::card green "Leader" "owns: the log"
- one per term
- sends heartbeats
Takes client writes, replicates them, and keeps followers quiet with regular messages.
:::
:::

A term is a number that only goes up. Every message carries the sender's term, and the rules
for comparing it are short enough to memorise.

:::matrix
| Incoming term vs mine | What I do |
|---|---|
| Higher | adopt it, forget my vote, become a follower |
| Equal | handle the message normally |
| Lower | reject it and reply with my term |
:::

That table is why a leader that was cut off cannot do damage when it returns. Its messages
carry an old number, everyone refuses them, and the refusal teaches it the new one.

:::mermaid
stateDiagram-v2
  [*] --> Follower
  Follower --> Candidate: election timeout
  Candidate --> Candidate: timeout, new term
  Candidate --> Leader: majority of votes
  Candidate --> Follower: current leader or newer term
  Leader --> Follower: newer term seen
:::

The state diagram above shows every legal role change. There is no arrow from follower
straight to leader, and none from leader to candidate.

:::section the election
:::

## Election in one pass

:::timeline
1 Follower times out (no heartbeat from leader) → becomes **candidate**, increments term, votes for self.
2 Sends `RequestVote` RPCs to peers; needs a **majority** to win.
3 Winner becomes leader; sends heartbeats; followers accept append entries.
4 Loser or split vote → new election after randomized timeout.
:::

Here is the same story on five servers, including the part where the old leader wakes up.

:::diagram-sequence
:::step "Steady state. S1 leads term 1 and its heartbeats keep resetting every follower's election timer."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Election step 1">
<defs><marker id="rf-s1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<path d="M198.9 63.9 L241.1 90.1" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#rf-s1)"/>
<path d="M181.9 77.9 L220.1 180.1" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#rf-s1)"/>
<path d="M158.1 77.9 L119.9 180.1" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#rf-s1)"/>
<path d="M141.1 63.9 L98.9 90.1" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#rf-s1)"/>
<circle cx="170.0" cy="46.0" r="29" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4"/>
<text x="170" y="43" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">S1</text>
<text x="170" y="58" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">term 1</text>
<text x="170" y="12" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10" font-weight="400">leader</text>
<circle cx="270.0" cy="108.0" r="29" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.5"/>
<text x="270" y="105" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="700">S2</text>
<text x="270" y="120" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">term 1</text>
<text x="270" y="74" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="10" font-weight="400">follower</text>
<circle cx="232.0" cy="212.0" r="29" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.5"/>
<text x="232" y="209" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="700">S3</text>
<text x="232" y="224" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">term 1</text>
<text x="232" y="255" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="10" font-weight="400">follower</text>
<circle cx="108.0" cy="212.0" r="29" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.5"/>
<text x="108" y="209" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="700">S4</text>
<text x="108" y="224" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">term 1</text>
<text x="108" y="255" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="10" font-weight="400">follower</text>
<circle cx="70.0" cy="108.0" r="29" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.5"/>
<text x="70" y="105" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="700">S5</text>
<text x="70" y="120" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">term 1</text>
<text x="70" y="74" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="10" font-weight="400">follower</text>
<rect x="350" y="60" width="280" height="112" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="364" y="88" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">AppendEntries</text>
<text x="364" y="110" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">with no entries</text>
<text x="364" y="132" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">= heartbeat</text>
<text x="364" y="154" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">timers reset</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 402" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Election step 1">
<defs><marker id="rf-s1" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<path d="M214.9 71.9 L257.1 98.1" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#rf-s1)" />
<path d="M197.9 85.9 L236.1 188.1" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#rf-s1)" />
<path d="M174.1 85.9 L135.9 188.1" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#rf-s1)" />
<path d="M157.1 71.9 L114.9 98.1" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#rf-s1)" />
<circle cx="186" cy="54" r="29" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4" />
<text x="186" y="51.3" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">S1</text>
<text x="186" y="67" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">term 1</text>
<text x="186" y="21.1" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">leader</text>
<circle cx="286" cy="116" r="29" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.5" />
<text x="286" y="113.3" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">S2</text>
<text x="286" y="129.1" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">term 1</text>
<text x="286" y="83" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">follower</text>
<circle cx="248" cy="220" r="29" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.5" />
<text x="248" y="217.4" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">S3</text>
<text x="248" y="233.1" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">term 1</text>
<text x="248" y="264.1" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">follower</text>
<circle cx="124" cy="220" r="29" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.5" />
<text x="124" y="217.4" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">S4</text>
<text x="124" y="233.1" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">term 1</text>
<text x="124" y="264.1" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">follower</text>
<circle cx="86" cy="116" r="29" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.5" />
<text x="86" y="113.3" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">S5</text>
<text x="86" y="129.1" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">term 1</text>
<text x="86" y="83" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">follower</text>
<rect x="4" y="280" width="364" height="92" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="20" y="302" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">AppendEntries</text>
<text x="20" y="322" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">with no entries</text>
<text x="20" y="342" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">= heartbeat</text>
<text x="20" y="362" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">timers reset</text>
</svg>
:::
:::step "S1 crashes. No heartbeat arrives, and each follower's randomised timer keeps counting down."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Election step 2">
<defs><marker id="rf-s2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<circle cx="170.0" cy="46.0" r="29" fill="none" stroke="var(--dim)" stroke-width="1.5" stroke-dasharray="5 4"/>
<text x="170" y="43" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="700">S1</text>
<text x="170" y="58" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">term 1</text>
<text x="170" y="12" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">down</text>
<circle cx="270.0" cy="108.0" r="29" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.5"/>
<text x="270" y="105" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="700">S2</text>
<text x="270" y="120" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">term 1</text>
<text x="270" y="74" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="10" font-weight="400">follower</text>
<circle cx="232.0" cy="212.0" r="29" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.5"/>
<text x="232" y="209" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="700">S3</text>
<text x="232" y="224" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">term 1</text>
<text x="232" y="255" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="10" font-weight="400">follower</text>
<circle cx="108.0" cy="212.0" r="29" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.5"/>
<text x="108" y="209" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="700">S4</text>
<text x="108" y="224" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">term 1</text>
<text x="108" y="255" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="10" font-weight="400">follower</text>
<circle cx="70.0" cy="108.0" r="29" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.5"/>
<text x="70" y="105" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="700">S5</text>
<text x="70" y="120" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">term 1</text>
<text x="70" y="74" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="10" font-weight="400">follower</text>
<rect x="350" y="60" width="280" height="134" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="364" y="88" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">S2 timeout 160ms</text>
<text x="364" y="110" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">S3 timeout 240ms</text>
<text x="364" y="132" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">S4 timeout 290ms</text>
<text x="364" y="154" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">S5 timeout 210ms</text>
<text x="364" y="176" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">(example values)</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 402" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Election step 2">
<defs><marker id="rf-s2" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<circle cx="186" cy="54" r="29" fill="none" stroke="var(--dim)" stroke-width="1.5" stroke-dasharray="5 4" />
<text x="186" y="51.3" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="700">S1</text>
<text x="186" y="67" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">term 1</text>
<text x="186" y="21.1" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">down</text>
<circle cx="286" cy="116" r="29" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.5" />
<text x="286" y="113.3" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">S2</text>
<text x="286" y="129.1" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">term 1</text>
<text x="286" y="83" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">follower</text>
<circle cx="248" cy="220" r="29" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.5" />
<text x="248" y="217.4" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">S3</text>
<text x="248" y="233.1" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">term 1</text>
<text x="248" y="264.1" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">follower</text>
<circle cx="124" cy="220" r="29" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.5" />
<text x="124" y="217.4" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">S4</text>
<text x="124" y="233.1" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">term 1</text>
<text x="124" y="264.1" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">follower</text>
<circle cx="86" cy="116" r="29" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.5" />
<text x="86" y="113.3" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">S5</text>
<text x="86" y="129.1" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">term 1</text>
<text x="86" y="83" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">follower</text>
<rect x="4" y="280" width="364" height="112" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="20" y="302" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">S2 timeout 160ms</text>
<text x="20" y="322" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">S3 timeout 240ms</text>
<text x="20" y="342" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">S4 timeout 290ms</text>
<text x="20" y="362" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">S5 timeout 210ms</text>
<text x="20" y="382" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">(example values)</text>
</svg>
:::
:::step "S2 times out first. It moves to term 2, becomes a candidate and votes for itself."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Election step 3">
<defs><marker id="rf-s3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<circle cx="170.0" cy="46.0" r="29" fill="none" stroke="var(--dim)" stroke-width="1.5" stroke-dasharray="5 4"/>
<text x="170" y="43" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="700">S1</text>
<text x="170" y="58" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">term 1</text>
<text x="170" y="12" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">down</text>
<circle cx="270.0" cy="108.0" r="29" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.5"/>
<text x="270" y="105" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="12" font-weight="700">S2</text>
<text x="270" y="120" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">term 2</text>
<text x="270" y="74" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="10" font-weight="400">candidate</text>
<circle cx="232.0" cy="212.0" r="29" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.5"/>
<text x="232" y="209" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="700">S3</text>
<text x="232" y="224" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">term 1</text>
<text x="232" y="255" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="10" font-weight="400">follower</text>
<circle cx="108.0" cy="212.0" r="29" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.5"/>
<text x="108" y="209" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="700">S4</text>
<text x="108" y="224" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">term 1</text>
<text x="108" y="255" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="10" font-weight="400">follower</text>
<circle cx="70.0" cy="108.0" r="29" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.5"/>
<text x="70" y="105" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="700">S5</text>
<text x="70" y="120" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">term 1</text>
<text x="70" y="74" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="10" font-weight="400">follower</text>
<rect x="350" y="60" width="280" height="112" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="364" y="88" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">currentTerm = 2</text>
<text x="364" y="110" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">votedFor = S2</text>
<text x="364" y="132" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">persist both</text>
<text x="364" y="154" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">votes: 1 of 5</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 402" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Election step 3">
<defs><marker id="rf-s3" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<circle cx="186" cy="54" r="29" fill="none" stroke="var(--dim)" stroke-width="1.5" stroke-dasharray="5 4" />
<text x="186" y="51.3" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="700">S1</text>
<text x="186" y="67" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">term 1</text>
<text x="186" y="21.1" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">down</text>
<circle cx="286" cy="116" r="29" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.5" />
<text x="286" y="113.3" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="13" font-weight="700">S2</text>
<text x="286" y="129.1" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">term 2</text>
<text x="286" y="83" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="13" font-weight="400">candidate</text>
<circle cx="248" cy="220" r="29" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.5" />
<text x="248" y="217.4" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">S3</text>
<text x="248" y="233.1" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">term 1</text>
<text x="248" y="264.1" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">follower</text>
<circle cx="124" cy="220" r="29" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.5" />
<text x="124" y="217.4" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">S4</text>
<text x="124" y="233.1" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">term 1</text>
<text x="124" y="264.1" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">follower</text>
<circle cx="86" cy="116" r="29" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.5" />
<text x="86" y="113.3" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">S5</text>
<text x="86" y="129.1" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">term 1</text>
<text x="86" y="83" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">follower</text>
<rect x="4" y="280" width="364" height="92" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="20" y="302" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">currentTerm = 2</text>
<text x="20" y="322" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">votedFor = S2</text>
<text x="20" y="342" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">persist both</text>
<text x="20" y="362" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">votes: 1 of 5</text>
</svg>
:::
:::step "S2 asks every peer for a vote. The request carries its term and the position of its last log entry."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Election step 4">
<defs><marker id="rf-s4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<path d="M258.3 139.9 L243.7 180.1" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#rf-s4)"/>
<path d="M241.4 126.4 L136.6 193.6" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#rf-s4)"/>
<path d="M236.0 108.0 L104.0 108.0" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#rf-s4)"/>
<circle cx="170.0" cy="46.0" r="29" fill="none" stroke="var(--dim)" stroke-width="1.5" stroke-dasharray="5 4"/>
<text x="170" y="43" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="700">S1</text>
<text x="170" y="58" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">term 1</text>
<text x="170" y="12" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">down</text>
<circle cx="270.0" cy="108.0" r="29" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.5"/>
<text x="270" y="105" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="12" font-weight="700">S2</text>
<text x="270" y="120" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">term 2</text>
<text x="270" y="74" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="10" font-weight="400">candidate</text>
<circle cx="232.0" cy="212.0" r="29" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.5"/>
<text x="232" y="209" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="700">S3</text>
<text x="232" y="224" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">term 1</text>
<text x="232" y="255" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="10" font-weight="400">follower</text>
<circle cx="108.0" cy="212.0" r="29" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.5"/>
<text x="108" y="209" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="700">S4</text>
<text x="108" y="224" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">term 1</text>
<text x="108" y="255" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="10" font-weight="400">follower</text>
<circle cx="70.0" cy="108.0" r="29" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.5"/>
<text x="70" y="105" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="700">S5</text>
<text x="70" y="120" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">term 1</text>
<text x="70" y="74" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="10" font-weight="400">follower</text>
<rect x="350" y="60" width="280" height="112" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="364" y="88" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">RequestVote(</text>
<text x="364" y="110" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">  term = 2,</text>
<text x="364" y="132" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">  lastLogIndex,</text>
<text x="364" y="154" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">  lastLogTerm)</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 402" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Election step 4">
<defs><marker id="rf-s4" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<path d="M274.3 147.9 L259.7 188.1" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#rf-s4)" />
<path d="M257.4 134.4 L152.6 201.6" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#rf-s4)" />
<path d="M252 116 L120 116" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#rf-s4)" />
<circle cx="186" cy="54" r="29" fill="none" stroke="var(--dim)" stroke-width="1.5" stroke-dasharray="5 4" />
<text x="186" y="51.3" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="700">S1</text>
<text x="186" y="67" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">term 1</text>
<text x="186" y="21.1" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">down</text>
<circle cx="286" cy="116" r="29" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.5" />
<text x="286" y="113.3" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="13" font-weight="700">S2</text>
<text x="286" y="129.1" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">term 2</text>
<text x="286" y="83" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="13" font-weight="400">candidate</text>
<circle cx="248" cy="220" r="29" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.5" />
<text x="248" y="217.4" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">S3</text>
<text x="248" y="233.1" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">term 1</text>
<text x="248" y="264.1" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">follower</text>
<circle cx="124" cy="220" r="29" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.5" />
<text x="124" y="217.4" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">S4</text>
<text x="124" y="233.1" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">term 1</text>
<text x="124" y="264.1" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">follower</text>
<circle cx="86" cy="116" r="29" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.5" />
<text x="86" y="113.3" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">S5</text>
<text x="86" y="129.1" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">term 1</text>
<text x="86" y="83" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">follower</text>
<rect x="4" y="280" width="364" height="92" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="20" y="302" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">RequestVote(</text>
<text x="20" y="322" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">  term = 2,</text>
<text x="20" y="342" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">  lastLogIndex,</text>
<text x="20" y="362" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">  lastLogTerm)</text>
</svg>
:::
:::step "Followers adopt term 2 and grant their one vote. Three of five is a majority, so S2 leads."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Election step 5">
<defs><marker id="rf-s5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<path d="M249.7 186.1 L264.3 145.9" fill="none" stroke="var(--grn)" stroke-width="1.6" stroke-dasharray="4 4" marker-end="url(#rf-s5)"/>
<path d="M142.6 199.6 L247.4 132.4" fill="none" stroke="var(--grn)" stroke-width="1.6" stroke-dasharray="4 4" marker-end="url(#rf-s5)"/>
<path d="M110.0 114.0 L242.0 114.0" fill="none" stroke="var(--grn)" stroke-width="1.6" stroke-dasharray="4 4" marker-end="url(#rf-s5)"/>
<circle cx="170.0" cy="46.0" r="29" fill="none" stroke="var(--dim)" stroke-width="1.5" stroke-dasharray="5 4"/>
<text x="170" y="43" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="700">S1</text>
<text x="170" y="58" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">term 1</text>
<text x="170" y="12" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">down</text>
<circle cx="270.0" cy="108.0" r="29" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4"/>
<text x="270" y="105" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">S2</text>
<text x="270" y="120" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">term 2</text>
<text x="270" y="74" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10" font-weight="400">leader</text>
<circle cx="232.0" cy="212.0" r="29" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.5"/>
<text x="232" y="209" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="700">S3</text>
<text x="232" y="224" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">term 2</text>
<text x="232" y="255" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="10" font-weight="400">follower</text>
<circle cx="108.0" cy="212.0" r="29" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.5"/>
<text x="108" y="209" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="700">S4</text>
<text x="108" y="224" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">term 2</text>
<text x="108" y="255" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="10" font-weight="400">follower</text>
<circle cx="70.0" cy="108.0" r="29" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.5"/>
<text x="70" y="105" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="700">S5</text>
<text x="70" y="120" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">term 2</text>
<text x="70" y="74" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="10" font-weight="400">follower</text>
<rect x="350" y="60" width="280" height="134" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="364" y="88" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">voteGranted</text>
<text x="364" y="110" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">S2 + S3 S4 S5</text>
<text x="364" y="132" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">4 votes, need 3</text>
<text x="364" y="154" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">S2 starts sending</text>
<text x="364" y="176" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">heartbeats</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 402" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Election step 5">
<defs><marker id="rf-s5" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<path d="M265.7 194.1 L280.3 153.9" fill="none" stroke="var(--grn)" stroke-width="1.6" stroke-dasharray="4 4" marker-end="url(#rf-s5)" />
<path d="M158.6 207.6 L263.4 140.4" fill="none" stroke="var(--grn)" stroke-width="1.6" stroke-dasharray="4 4" marker-end="url(#rf-s5)" />
<path d="M126 122 L258 122" fill="none" stroke="var(--grn)" stroke-width="1.6" stroke-dasharray="4 4" marker-end="url(#rf-s5)" />
<circle cx="186" cy="54" r="29" fill="none" stroke="var(--dim)" stroke-width="1.5" stroke-dasharray="5 4" />
<text x="186" y="51.3" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="700">S1</text>
<text x="186" y="67" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">term 1</text>
<text x="186" y="21.1" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">down</text>
<circle cx="286" cy="116" r="29" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4" />
<text x="286" y="113.3" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">S2</text>
<text x="286" y="129.1" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">term 2</text>
<text x="286" y="83" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">leader</text>
<circle cx="248" cy="220" r="29" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.5" />
<text x="248" y="217.4" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">S3</text>
<text x="248" y="233.1" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">term 2</text>
<text x="248" y="264.1" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">follower</text>
<circle cx="124" cy="220" r="29" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.5" />
<text x="124" y="217.4" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">S4</text>
<text x="124" y="233.1" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">term 2</text>
<text x="124" y="264.1" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">follower</text>
<circle cx="86" cy="116" r="29" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.5" />
<text x="86" y="113.3" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">S5</text>
<text x="86" y="129.1" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">term 2</text>
<text x="86" y="83" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">follower</text>
<rect x="4" y="280" width="364" height="112" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="20" y="302" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">voteGranted</text>
<text x="20" y="322" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">S2 + S3 S4 S5</text>
<text x="20" y="342" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">4 votes, need 3</text>
<text x="20" y="362" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">S2 starts sending</text>
<text x="20" y="382" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">heartbeats</text>
</svg>
:::
:::step "S1 comes back still believing in term 1. It sees term 2 and steps down to follower."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Election step 6">
<defs><marker id="rf-s6" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<path d="M241.1 90.1 L198.9 63.9" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#rf-s6)"/>
<circle cx="170.0" cy="46.0" r="29" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.5"/>
<text x="170" y="43" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="700">S1</text>
<text x="170" y="58" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">term 2</text>
<text x="170" y="12" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="10" font-weight="400">follower</text>
<circle cx="270.0" cy="108.0" r="29" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4"/>
<text x="270" y="105" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="700">S2</text>
<text x="270" y="120" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">term 2</text>
<text x="270" y="74" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10" font-weight="400">leader</text>
<circle cx="232.0" cy="212.0" r="29" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.5"/>
<text x="232" y="209" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="700">S3</text>
<text x="232" y="224" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">term 2</text>
<text x="232" y="255" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="10" font-weight="400">follower</text>
<circle cx="108.0" cy="212.0" r="29" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.5"/>
<text x="108" y="209" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="700">S4</text>
<text x="108" y="224" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">term 2</text>
<text x="108" y="255" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="10" font-weight="400">follower</text>
<circle cx="70.0" cy="108.0" r="29" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.5"/>
<text x="70" y="105" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="700">S5</text>
<text x="70" y="120" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="400">term 2</text>
<text x="70" y="74" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="10" font-weight="400">follower</text>
<rect x="350" y="60" width="280" height="112" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="364" y="88" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">S1 had term 1</text>
<text x="364" y="110" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">sees term 2</text>
<text x="364" y="132" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">stale: step down</text>
<text x="364" y="154" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">one leader/term</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 402" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Election step 6">
<defs><marker id="rf-s6" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<path d="M257.1 98.1 L214.9 71.9" fill="none" stroke="var(--acc)" stroke-width="1.6" marker-end="url(#rf-s6)" />
<circle cx="186" cy="54" r="29" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.5" />
<text x="186" y="51.3" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">S1</text>
<text x="186" y="67" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">term 2</text>
<text x="186" y="21.1" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">follower</text>
<circle cx="286" cy="116" r="29" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.4" />
<text x="286" y="113.3" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="700">S2</text>
<text x="286" y="129.1" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">term 2</text>
<text x="286" y="83" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">leader</text>
<circle cx="248" cy="220" r="29" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.5" />
<text x="248" y="217.4" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">S3</text>
<text x="248" y="233.1" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">term 2</text>
<text x="248" y="264.1" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">follower</text>
<circle cx="124" cy="220" r="29" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.5" />
<text x="124" y="217.4" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">S4</text>
<text x="124" y="233.1" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">term 2</text>
<text x="124" y="264.1" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">follower</text>
<circle cx="86" cy="116" r="29" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.5" />
<text x="86" y="113.3" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="700">S5</text>
<text x="86" y="129.1" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">term 2</text>
<text x="86" y="83" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">follower</text>
<rect x="4" y="280" width="364" height="92" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="20" y="302" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">S1 had term 1</text>
<text x="20" y="322" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">sees term 2</text>
<text x="20" y="342" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">stale: step down</text>
<text x="20" y="362" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">one leader/term</text>
</svg>
:::
:::

Majority means more than half of the **whole cluster**, not more than half of whoever happens
to answer. That is what makes two winners impossible: any two majorities share at least one
member, and that member votes only once per term.

:::math
\text{majority} = \left\lfloor \frac{n}{2} \right\rfloor + 1 \qquad n = 2f + 1 \ \text{tolerates}\ f \ \text{failures}
:::

:::matrix
| Cluster size | Majority | Failures tolerated |
|---|---|---|
| 1 | 1 | 0 |
| 3 | 2 | 1 |
| 4 | 3 | 1 |
| 5 | 3 | 2 |
| 7 | 4 | 3 |
:::

:::callout info "Why odd sizes"
A fourth server raises the majority to three without letting you lose any more machines than
with three. It adds replication traffic and one more thing that can break.
:::

## What a voter checks

A follower grants a vote only when all of these hold.

:::accordion 1 "Granting a vote" "three checks" teal open
:::decision Term is current
The candidate's term is at least as large as the voter's. A stale candidate is refused and told the newer number.
:::
:::decision Vote still free
The voter has not already voted for someone else in this term. Asking twice for the same candidate is fine, so retries are safe.
:::
:::decision Log is up to date
The candidate's last entry has a higher term than the voter's, or the same term and an index at least as large.
:::
:::

The third check is the one that hand-written implementations tend to drop. Without it, a
server that missed a stretch of writes could win an election and overwrite entries that
clients were already told were safe.

:::diagram "A voter only grants its vote to a candidate whose log is at least as up to date as its own"
<svg viewBox="0 0 640 226" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Comparing logs during a vote">
<text x="20" y="20" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">each box is one log entry, the number is its term</text>
<text x="20" y="64" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="700">voter</text>
<rect x="130" y="42" width="36" height="34" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="148" y="64" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">1</text>
<rect x="172" y="42" width="36" height="34" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="190" y="64" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">1</text>
<rect x="214" y="42" width="36" height="34" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="232" y="64" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">2</text>
<rect x="256" y="42" width="36" height="34" rx="5" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="274" y="64" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">3</text>
<text x="354" y="64" text-anchor="start" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">compare from the last entry</text>
<text x="20" y="126" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="700">candidate X</text>
<rect x="130" y="104" width="36" height="34" rx="5" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="148" y="126" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">1</text>
<rect x="172" y="104" width="36" height="34" rx="5" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="190" y="126" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">1</text>
<rect x="214" y="104" width="36" height="34" rx="5" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="232" y="126" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">2</text>
<text x="354" y="126" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">refused: last term 2 &lt; 3</text>
<text x="20" y="188" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="700">candidate Y</text>
<rect x="130" y="166" width="36" height="34" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="148" y="188" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">1</text>
<rect x="172" y="166" width="36" height="34" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="190" y="188" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">1</text>
<rect x="214" y="166" width="36" height="34" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="232" y="188" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">2</text>
<rect x="256" y="166" width="36" height="34" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="274" y="188" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">3</text>
<rect x="298" y="166" width="36" height="34" rx="5" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="316" y="188" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">3</text>
<text x="354" y="188" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">granted: same term, longer</text>
</svg>
:::

:::details "Why the term of the last entry beats log length"
A longer log is not necessarily a newer one. A leader that was isolated can pile up many
entries that never reached a majority. Comparing the last term first means those orphaned
entries do not outrank a shorter log that saw a later, legitimate leader.
:::

## What must survive a restart

:::grid
:::gitem currentTerm
Without it a rebooted server could act in an old term.
:::
:::gitem votedFor
Without it a server could vote twice in one term and help elect two leaders.
:::
:::gitem log entries
Without them an acknowledged write can vanish.
:::
:::gitem commit index
Safe to lose. It is learned again from the leader.
:::
:::

:::callout danger "Flush before you reply"
The vote must be on stable storage **before** the response leaves the machine. A write that is
still in a buffer when the power goes is a vote the server will happily cast again.
:::

## Split votes aren't failure

If two candidates split the vote, *no* leader is chosen — and that's correct. Randomized
election timeouts make another round likely to pick a single winner.

```rust filename="election.rs" highlight="4-6"
if self.state == State::Candidate && votes_received > quorum {
    self.state = State::Leader;
    self.send_heartbeats();
}
```

Read that comparison with care. It is right only if `quorum` holds half the cluster size,
rounded down. If your `quorum` already means "the number of votes needed", the test must be
`>=`. Name the variable so the reader cannot guess wrong.

:::callout warn "Count voters, not replies"
A retried response from one peer must not count twice. Keep a set of the peers that said yes,
and discard replies that belong to an earlier term of your own candidacy.
:::

## Choosing timeouts

The paper states the requirement as an ordering of three very different time scales.

:::math
\text{broadcastTime} \ll \text{electionTimeout} \ll \text{MTBF}
:::

A round trip plus a disk flush must be much smaller than the election timeout, or healthy
leaders get deposed. The timeout must be much smaller than the time between machine failures,
or the cluster spends its life without a leader.

:::tabs
:::tab "Too short"
:::concept perf "Symptom"
Elections fire during ordinary pauses such as a slow disk flush or a long garbage collection, and write availability flickers.
:::
:::concept dist "Fix"
Measure the slow tail of round trip plus fsync, then leave generous headroom above it.
:::
:::
:::tab "Too long"
:::concept perf "Symptom"
A real crash leaves the cluster unable to accept writes for longer than anyone wanted.
:::
:::concept dist "Fix"
Shorten the timeout while keeping heartbeats several times more frequent than it.
:::
:::
:::tab "Not random"
:::concept dist "Symptom"
Followers expire together, split the vote, and repeat in lockstep.
:::
:::concept dist "Fix"
Draw a fresh timeout from a range every time the timer is reset. The paper's example range is 150 to 300 milliseconds.
:::
:::
:::

:::details "What the timer resets on"
Reset it when you receive AppendEntries from the leader of the current term, and when you
grant a vote. Do not reset it merely because a RequestVote arrived: a candidate with a stale
log could otherwise keep interrupting the servers that are able to win.
:::

## After the election

Winning is the start of the job. The new leader sends heartbeats at once, then brings each
follower's log into line with its own.

:::signals
:::signal Append a no-op
A new leader only commits by counting replicas for entries of its own term. An empty entry at the start lets older entries become committed promptly.
:::
:::signal Find the match point
AppendEntries names the entry just before the new ones. A follower that lacks it refuses, and the leader steps back until the logs agree.
:::
:::signal Check before reading
A cut-off leader may not know it has been replaced. Confirm leadership with a majority, or use a carefully bounded lease, before serving a linearizable read.
:::
:::

:::details "Two extensions you will meet"
**Pre-vote** asks "would you vote for me?" before raising the term, so a server rejoining after
a partition does not force a needless election. **Check quorum** makes a leader step down when
it has not heard from a majority for a while.
:::

:::callout ℹ "The mental model"
Raft trades availability during partitions for understandability. You still need
application-level conflict handling — consensus replicates an ordered log, not your
business rules.
:::

To be precise about that trade: the minority side of a partition stops accepting writes in
order to stay **consistent**. Understandability is why you might pick Raft over another
consensus algorithm, which would make the same availability choice.

:::aside 🗳️ "Election officer"
When a bug report says "two leaders", ask for the terms first. Two servers that believe they
lead in different terms is normal and short-lived. Two in the same term is a broken vote.
:::

## Test it like you mean it

:::icon-cards
terminal | Simulate the clock | Drive timeouts from a fake clock so a rare interleaving can be replayed exactly.
network | Break the network | Drop, delay, duplicate and reorder messages, and partition the cluster both ways.
clock | Crash at bad moments | Restart a server between granting a vote and replying.
shield | Assert the invariant | After every step, check that no term has two leaders.
:::

## Where it shows up

etcd, TiKV, and countless homework implementations. NotiQ uses
Postgres advisory locks for scheduler leadership — a different tool, same *"one
decider"* shape. For membership before consensus, see [SWIM gossip](/writing/swim-gossip-membership-basics).

A lock held by a single database is only as available as that database, and a holder that
pauses may keep working after losing it. Whatever elects the leader, downstream systems are
safer when they also check a number that only goes up, which is what a term is.
