Every question you ask the assistant crosses five layers and ends in one answer. This is the map of those layers as they are built today, one request followed through them, and the few states a run can be in. It is checked against the code on master, not against the plan.

:::callout info "Status"
All of this merged to master with the assistant's first version. The assistant stays off until it is switched on in Settings → AI. A solid outline is built. A dashed outline is planned and nothing draws on it yet.
:::

## The layers

The harness is a set of `agent-*` crates under `backend/crates`, and it knows nothing about this blog. It decides what a run does next and does it. Everything specific to genuine.dev (the tools, the settings, the database tables) sits one layer up in `src/infra/agent`, and the HTTP routes sit on top of that.

:::diagram
<svg viewBox="0 0 840 582" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Layers of the assistant: browser, API, host wiring, harness crates, Postgres and the model provider">
<defs><marker id="af1-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="20" y="18" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">BROWSER</text>
<g>
<rect x="20" y="26" width="250" height="46" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="145.0" y="45.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Assistant page</text>
<text x="145.0" y="61.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">/admin/assistant</text>
</g>
<g>
<rect x="295" y="26" width="250" height="46" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="420.0" y="45.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Floating panel</text>
<text x="420.0" y="61.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">on every admin page</text>
</g>
<g>
<rect x="570" y="26" width="250" height="46" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="695.0" y="45.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Visitor helper screen</text>
<text x="695.0" y="61.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">not built: needs a board</text>
</g>
<text x="20" y="106" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">API EDGE · backend/src/api</text>
<g>
<rect x="20" y="114" width="500" height="50" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="270.0" y="135.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">/admin/agent/*</text>
<text x="270.0" y="151.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">owner only: runs · events · decision · tool_result · threads · memories</text>
</g>
<g>
<rect x="545" y="114" width="275" height="50" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="682.5" y="135.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">/agent/guest/ask</text>
<text x="682.5" y="151.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">open to everyone, rate-limited</text>
</g>
<text x="20" y="198" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">HOST WIRING · backend/src/infra/agent</text>
<g>
<rect x="20" y="206" width="800" height="44" rx="8" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.3"/>
<text x="420.0" y="224.0" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="12" font-weight="600">assistant::assemble, once per request</text>
<text x="420.0" y="240.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">one spec per audience, checked against the packs and what the host allows</text>
</g>
<g>
<rect x="20" y="268" width="250" height="58" rx="8" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.3"/>
<text x="145.0" y="285.0" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="12" font-weight="600">site pack</text>
<text x="145.0" y="301.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">site.list_recent · site.search</text>
<text x="145.0" y="317.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">both audiences · read</text>
</g>
<g>
<rect x="295" y="268" width="250" height="58" rx="8" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.3"/>
<text x="420.0" y="285.0" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="12" font-weight="600">memory pack</text>
<text x="420.0" y="301.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">memory.remember</text>
<text x="420.0" y="317.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">owner only · needs the owner&#x27;s yes</text>
</g>
<g>
<rect x="570" y="268" width="250" height="58" rx="8" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.3"/>
<text x="695.0" y="285.0" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="12" font-weight="600">admin pack</text>
<text x="695.0" y="301.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">admin.find · admin.read</text>
<text x="695.0" y="317.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">owner only · read through the router</text>
</g>
<text x="20" y="352" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">HARNESS · backend/crates/agent-*, no genuine.dev inside</text>
<g>
<rect x="20" y="364" width="185" height="76" rx="8" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.3"/>
<text x="112.5" y="382.0" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="12" font-weight="600">Run log + ledger</text>
<text x="112.5" y="398.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">agent-store-postgres</text>
<text x="112.5" y="414.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">one row per event</text>
<text x="112.5" y="430.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">resume after a crash</text>
</g>
<g>
<rect x="225" y="364" width="185" height="76" rx="8" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.3"/>
<text x="317.5" y="382.0" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="12" font-weight="600">Hub + Runtime</text>
<text x="317.5" y="398.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">agent-runtime</text>
<text x="317.5" y="414.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">drives the effects, hooks</text>
<text x="317.5" y="430.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">live runs, Stop, replay</text>
</g>
<g>
<rect x="430" y="364" width="185" height="76" rx="8" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.3"/>
<text x="522.5" y="382.0" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="12" font-weight="600">State machine</text>
<text x="522.5" y="398.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">agent-core</text>
<text x="522.5" y="414.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">states, policy, limits</text>
<text x="522.5" y="430.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">stagnation, no IO</text>
</g>
<g>
<rect x="635" y="364" width="185" height="76" rx="8" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.3"/>
<text x="727.5" y="382.0" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="12" font-weight="600">ModelPort</text>
<text x="727.5" y="398.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">agent-model-rig</text>
<text x="727.5" y="414.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">one model call per step</text>
<text x="727.5" y="430.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">over rig-core</text>
</g>
<text x="20" y="472" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10" font-weight="600" letter-spacing="1.2">OUTSIDE</text>
<g>
<rect x="20" y="480" width="500" height="50" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="270.0" y="501.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Postgres</text>
<text x="270.0" y="517.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">agent_run_steps · agent_ledger · agent_threads · agent_memories · ai_usage</text>
</g>
<g>
<rect x="545" y="480" width="275" height="50" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="682.5" y="501.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Model provider</text>
<text x="682.5" y="517.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">key and monthly cap from AI settings</text>
</g>
<path d="M145 72 L145 114" fill="none" stroke="var(--acc)" stroke-width="1.4" marker-end="url(#af1-e)"/>
<path d="M420 72 L420 114" fill="none" stroke="var(--acc)" stroke-width="1.4" marker-end="url(#af1-e)"/>
<path d="M695 72 L695 114" fill="none" stroke="var(--dim)" stroke-width="1.4" stroke-dasharray="4 4" marker-end="url(#af1-e)"/>
<path d="M270 164 L270 206" fill="none" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#af1-e)"/>
<path d="M682 164 L682 206" fill="none" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#af1-e)"/>
<path d="M145 250 L145 268" fill="none" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#af1-e)"/>
<path d="M420 250 L420 268" fill="none" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#af1-e)"/>
<path d="M695 250 L695 268" fill="none" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#af1-e)"/>
<path d="M420 326 L420 364" fill="none" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#af1-e)"/>
<text x="432" y="349" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">tools, spec and config go in</text>
<path d="M112 440 L112 480" fill="none" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#af1-e)" marker-start="url(#af1-e)"/>
<path d="M727 440 L727 480" fill="none" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#af1-e)" marker-start="url(#af1-e)"/>
<path d="M225 402 L205 402" fill="none" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#af1-e)" marker-start="url(#af1-e)"/>
<path d="M430 402 L410 402" fill="none" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#af1-e)" marker-start="url(#af1-e)"/>
<path d="M635 402 L615 402" fill="none" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#af1-e)" marker-start="url(#af1-e)"/>
<rect x="20" y="556" width="26" height="14" rx="4" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="54" y="567" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">built, on master</text>
<rect x="230" y="556" width="26" height="14" rx="4" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="264" y="567" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">planned, not built</text>
</svg>
:::

Two audiences use the same machinery. A request is mapped to one of them at the edge, and the audience fixes what the run is allowed to touch.

| | Owner | Visitor |
|---|---|---|
| Route | `/admin/agent/*`, signed in | `/agent/guest/ask`, open |
| Tools | site, memory, admin | site only |
| Highest tier | T1, may propose | T0, read only |
| Steps | up to 12 | up to 4, 20,000 tokens, 60 seconds |
| Memory | recalled into the run, new notes need the owner's yes | none |
| Cap | the Agent switch and monthly cap | the Companion switch, plus a per-visitor hourly allowance |

## One request, step by step

The owner asks "how did my last post do?". Use Next and Back, or the arrow keys.

:::diagram-sequence
:::step "The owner asks. The route is owner-only, checks the monthly AI cap, builds the assistant for the admin audience, recalls the owner's saved notes, opens or continues a thread, and launches the run."
<svg viewBox="0 0 640 254" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 1">
<defs><marker id="af2s1-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<path d="M130 32 L160 32" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#af2s1-e)"/>
<path d="M280 32 L310 32" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s1-e)"/>
<path d="M440 32 L470 32" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s1-e)" marker-start="url(#af2s1-e)"/>
<path d="M440 104 L470 104" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s1-e)" marker-start="url(#af2s1-e)"/>
<path d="M440 176 L470 176" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s1-e)" marker-start="url(#af2s1-e)"/>
<path d="M310 176 L280 176" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s1-e)"/>
<g>
<rect x="10" y="10" width="120" height="44" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="70.0" y="28.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Browser</text>
<text x="70.0" y="44.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">page or panel</text>
</g>
<g>
<rect x="160" y="10" width="120" height="44" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="220.0" y="28.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">API</text>
<text x="220.0" y="44.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">owner-only route</text>
</g>
<g opacity=".4"><rect x="310" y="10" width="130" height="188" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="375.0" y="72" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Driver</text>
<text x="375.0" y="88" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">agent-runtime</text>
<text x="375.0" y="120" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">does what the</text>
<text x="375.0" y="136" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">state machine asks:</text>
<text x="375.0" y="152" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">model, tools, log</text>
</g>
<g opacity=".4">
<rect x="470" y="10" width="160" height="44" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="550.0" y="28.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">State machine</text>
<text x="550.0" y="44.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">agent-core, pure</text>
</g>
<g opacity=".4">
<rect x="470" y="82" width="160" height="44" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="550.0" y="100.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Tools</text>
<text x="550.0" y="116.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">site · memory · admin</text>
</g>
<g opacity=".4">
<rect x="470" y="154" width="160" height="44" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="550.0" y="172.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Model</text>
<text x="550.0" y="188.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">via rig-core</text>
</g>
<g opacity=".4">
<rect x="10" y="154" width="270" height="44" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="145.0" y="172.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Postgres</text>
<text x="145.0" y="188.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">run log · ledger · threads · usage</text>
</g>
<rect x="10" y="214" width="620" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="233" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">POST /admin/agent/runs   { prompt, thread? }</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 444" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 1">
<defs><marker id="af2s1-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<path d="M160 29 L186 29" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#af2s1-e)" />
<path d="M278 54 L278 62 Q278 70 270 70 L90 70 Q82 70 82 77 L82 84" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s1-e)" />
<path d="M162 113 L186 113" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s1-e)" marker-start="url(#af2s1-e)" />
<path d="M162 186 L186 186" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s1-e)" marker-start="url(#af2s1-e)" />
<path d="M162 259 L186 259" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s1-e)" marker-start="url(#af2s1-e)" />
<path d="M82 286 L82 316" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s1-e)" />
<g>
<rect x="4" y="4" width="156" height="50" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="82" y="25" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Browser</text>
<text x="82" y="43" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">page or panel</text>
</g>
<g>
<rect x="188" y="4" width="180" height="50" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="278" y="25" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">API</text>
<text x="278" y="43" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">owner-only route</text>
</g>
<g opacity=".4"><rect x="4" y="86" width="156" height="200" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="82" y="146" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Driver</text>
<text x="82" y="165" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">agent-runtime</text>
<text x="82" y="198" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">does what the</text>
<text x="82" y="217" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">state machine asks:</text>
<text x="82" y="236" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">model, tools, log</text>
</g>
<g opacity=".4">
<rect x="188" y="86" width="180" height="54" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="278" y="109" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">State machine</text>
<text x="278" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">agent-core, pure</text>
</g>
<g opacity=".4">
<rect x="188" y="159" width="180" height="54" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="278" y="182" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Tools</text>
<text x="278" y="201" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">site · memory · admin</text>
</g>
<g opacity=".4">
<rect x="188" y="232" width="180" height="54" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="278" y="255" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Model</text>
<text x="278" y="274" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">via rig-core</text>
</g>
<g opacity=".4">
<rect x="4" y="318" width="364" height="54" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="341" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Postgres</text>
<text x="186" y="360" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">run log · ledger · threads · usage</text>
</g>
<rect x="4" y="388" width="364" height="46" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="415.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">POST /admin/agent/runs   { prompt, thread? }</text>
</svg>
:::
:::step "The Hub hands the run to the driver. The state machine is a pure function: one event in, the next run and a list of effects out. Every event is appended to the run log."
<svg viewBox="0 0 640 254" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 2">
<defs><marker id="af2s2-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<path d="M130 32 L160 32" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s2-e)"/>
<path d="M280 32 L310 32" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#af2s2-e)"/>
<path d="M440 32 L470 32" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#af2s2-e)" marker-start="url(#af2s2-e)"/>
<path d="M440 104 L470 104" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s2-e)" marker-start="url(#af2s2-e)"/>
<path d="M440 176 L470 176" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s2-e)" marker-start="url(#af2s2-e)"/>
<path d="M310 176 L280 176" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#af2s2-e)"/>
<g opacity=".4">
<rect x="10" y="10" width="120" height="44" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="70.0" y="28.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Browser</text>
<text x="70.0" y="44.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">page or panel</text>
</g>
<g>
<rect x="160" y="10" width="120" height="44" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="220.0" y="28.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">API</text>
<text x="220.0" y="44.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">owner-only route</text>
</g>
<g><rect x="310" y="10" width="130" height="188" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="375.0" y="72" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Driver</text>
<text x="375.0" y="88" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">agent-runtime</text>
<text x="375.0" y="120" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">does what the</text>
<text x="375.0" y="136" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">state machine asks:</text>
<text x="375.0" y="152" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">model, tools, log</text>
</g>
<g>
<rect x="470" y="10" width="160" height="44" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="550.0" y="28.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">State machine</text>
<text x="550.0" y="44.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">agent-core, pure</text>
</g>
<g opacity=".4">
<rect x="470" y="82" width="160" height="44" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="550.0" y="100.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Tools</text>
<text x="550.0" y="116.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">site · memory · admin</text>
</g>
<g opacity=".4">
<rect x="470" y="154" width="160" height="44" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="550.0" y="172.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Model</text>
<text x="550.0" y="188.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">via rig-core</text>
</g>
<g>
<rect x="10" y="154" width="270" height="44" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="145.0" y="172.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Postgres</text>
<text x="145.0" y="188.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">run log · ledger · threads · usage</text>
</g>
<rect x="10" y="214" width="620" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="233" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">Start  →  CallModel { step: 1 }</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 444" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 2">
<defs><marker id="af2s2-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<path d="M160 29 L186 29" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s2-e)" />
<path d="M278 54 L278 62 Q278 70 270 70 L90 70 Q82 70 82 77 L82 84" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#af2s2-e)" />
<path d="M162 113 L186 113" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#af2s2-e)" marker-start="url(#af2s2-e)" />
<path d="M162 186 L186 186" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s2-e)" marker-start="url(#af2s2-e)" />
<path d="M162 259 L186 259" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s2-e)" marker-start="url(#af2s2-e)" />
<path d="M82 286 L82 316" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#af2s2-e)" />
<g opacity=".4">
<rect x="4" y="4" width="156" height="50" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="82" y="25" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Browser</text>
<text x="82" y="43" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">page or panel</text>
</g>
<g>
<rect x="188" y="4" width="180" height="50" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="278" y="25" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">API</text>
<text x="278" y="43" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">owner-only route</text>
</g>
<g><rect x="4" y="86" width="156" height="200" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="82" y="146" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Driver</text>
<text x="82" y="165" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">agent-runtime</text>
<text x="82" y="198" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">does what the</text>
<text x="82" y="217" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">state machine asks:</text>
<text x="82" y="236" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">model, tools, log</text>
</g>
<g>
<rect x="188" y="86" width="180" height="54" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="278" y="109" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">State machine</text>
<text x="278" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">agent-core, pure</text>
</g>
<g opacity=".4">
<rect x="188" y="159" width="180" height="54" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="278" y="182" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Tools</text>
<text x="278" y="201" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">site · memory · admin</text>
</g>
<g opacity=".4">
<rect x="188" y="232" width="180" height="54" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="278" y="255" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Model</text>
<text x="278" y="274" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">via rig-core</text>
</g>
<g>
<rect x="4" y="318" width="364" height="54" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="186" y="341" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Postgres</text>
<text x="186" y="360" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">run log · ledger · threads · usage</text>
</g>
<rect x="4" y="388" width="364" height="46" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="415.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">Start  →  CallModel { step: 1 }</text>
</svg>
:::
:::step "Before each model call the driver asks the budget gate, the same switch and monthly cap every AI feature answers to. The answer streams back as lines of JSON, one frame per line."
<svg viewBox="0 0 640 254" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 3">
<defs><marker id="af2s3-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<path d="M130 32 L160 32" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s3-e)"/>
<path d="M280 32 L310 32" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s3-e)"/>
<path d="M440 32 L470 32" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s3-e)" marker-start="url(#af2s3-e)"/>
<path d="M440 104 L470 104" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s3-e)" marker-start="url(#af2s3-e)"/>
<path d="M440 176 L470 176" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#af2s3-e)" marker-start="url(#af2s3-e)"/>
<path d="M310 176 L280 176" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s3-e)"/>
<g>
<rect x="10" y="10" width="120" height="44" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="70.0" y="28.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Browser</text>
<text x="70.0" y="44.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">page or panel</text>
</g>
<g opacity=".4">
<rect x="160" y="10" width="120" height="44" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="220.0" y="28.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">API</text>
<text x="220.0" y="44.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">owner-only route</text>
</g>
<g><rect x="310" y="10" width="130" height="188" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="375.0" y="72" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Driver</text>
<text x="375.0" y="88" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">agent-runtime</text>
<text x="375.0" y="120" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">does what the</text>
<text x="375.0" y="136" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">state machine asks:</text>
<text x="375.0" y="152" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">model, tools, log</text>
</g>
<g opacity=".4">
<rect x="470" y="10" width="160" height="44" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="550.0" y="28.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">State machine</text>
<text x="550.0" y="44.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">agent-core, pure</text>
</g>
<g opacity=".4">
<rect x="470" y="82" width="160" height="44" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="550.0" y="100.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Tools</text>
<text x="550.0" y="116.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">site · memory · admin</text>
</g>
<g>
<rect x="470" y="154" width="160" height="44" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="550.0" y="172.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Model</text>
<text x="550.0" y="188.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">via rig-core</text>
</g>
<g opacity=".4">
<rect x="10" y="154" width="270" height="44" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="145.0" y="172.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Postgres</text>
<text x="145.0" y="188.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">run log · ledger · threads · usage</text>
</g>
<rect x="10" y="214" width="620" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="233" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">admit  →  model call  →  Text frames</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 444" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 3">
<defs><marker id="af2s3-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<path d="M160 29 L186 29" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s3-e)" />
<path d="M278 54 L278 62 Q278 70 270 70 L90 70 Q82 70 82 77 L82 84" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s3-e)" />
<path d="M162 113 L186 113" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s3-e)" marker-start="url(#af2s3-e)" />
<path d="M162 186 L186 186" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s3-e)" marker-start="url(#af2s3-e)" />
<path d="M162 259 L186 259" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#af2s3-e)" marker-start="url(#af2s3-e)" />
<path d="M82 286 L82 316" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s3-e)" />
<g>
<rect x="4" y="4" width="156" height="50" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="82" y="25" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Browser</text>
<text x="82" y="43" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">page or panel</text>
</g>
<g opacity=".4">
<rect x="188" y="4" width="180" height="50" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="278" y="25" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">API</text>
<text x="278" y="43" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">owner-only route</text>
</g>
<g><rect x="4" y="86" width="156" height="200" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="82" y="146" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Driver</text>
<text x="82" y="165" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">agent-runtime</text>
<text x="82" y="198" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">does what the</text>
<text x="82" y="217" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">state machine asks:</text>
<text x="82" y="236" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">model, tools, log</text>
</g>
<g opacity=".4">
<rect x="188" y="86" width="180" height="54" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="278" y="109" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">State machine</text>
<text x="278" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">agent-core, pure</text>
</g>
<g opacity=".4">
<rect x="188" y="159" width="180" height="54" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="278" y="182" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Tools</text>
<text x="278" y="201" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">site · memory · admin</text>
</g>
<g>
<rect x="188" y="232" width="180" height="54" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="278" y="255" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Model</text>
<text x="278" y="274" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">via rig-core</text>
</g>
<g opacity=".4">
<rect x="4" y="318" width="364" height="54" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="341" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Postgres</text>
<text x="186" y="360" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">run log · ledger · threads · usage</text>
</g>
<rect x="4" y="388" width="364" height="46" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="415.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">admit  →  model call  →  Text frames</text>
</svg>
:::
:::step "The model asks for tools. The policy checks the role's allow-list and effect class; allowed server tools run side by side under time and size limits. admin.read is a GET through the real router, as the owner."
<svg viewBox="0 0 640 254" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 4">
<defs><marker id="af2s4-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<path d="M130 32 L160 32" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s4-e)"/>
<path d="M280 32 L310 32" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s4-e)"/>
<path d="M440 32 L470 32" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#af2s4-e)" marker-start="url(#af2s4-e)"/>
<path d="M440 104 L470 104" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#af2s4-e)" marker-start="url(#af2s4-e)"/>
<path d="M440 176 L470 176" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s4-e)" marker-start="url(#af2s4-e)"/>
<path d="M310 176 L280 176" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s4-e)"/>
<g opacity=".4">
<rect x="10" y="10" width="120" height="44" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="70.0" y="28.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Browser</text>
<text x="70.0" y="44.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">page or panel</text>
</g>
<g opacity=".4">
<rect x="160" y="10" width="120" height="44" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="220.0" y="28.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">API</text>
<text x="220.0" y="44.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">owner-only route</text>
</g>
<g><rect x="310" y="10" width="130" height="188" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="375.0" y="72" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Driver</text>
<text x="375.0" y="88" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">agent-runtime</text>
<text x="375.0" y="120" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">does what the</text>
<text x="375.0" y="136" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">state machine asks:</text>
<text x="375.0" y="152" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">model, tools, log</text>
</g>
<g>
<rect x="470" y="10" width="160" height="44" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="550.0" y="28.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">State machine</text>
<text x="550.0" y="44.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">agent-core, pure</text>
</g>
<g>
<rect x="470" y="82" width="160" height="44" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="550.0" y="100.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Tools</text>
<text x="550.0" y="116.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">site · memory · admin</text>
</g>
<g opacity=".4">
<rect x="470" y="154" width="160" height="44" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="550.0" y="172.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Model</text>
<text x="550.0" y="188.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">via rig-core</text>
</g>
<g opacity=".4">
<rect x="10" y="154" width="270" height="44" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="145.0" y="172.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Postgres</text>
<text x="145.0" y="188.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">run log · ledger · threads · usage</text>
</g>
<rect x="10" y="214" width="620" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="233" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">ModelFinished { calls }  →  policy  →  RunTool</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 444" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 4">
<defs><marker id="af2s4-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<path d="M160 29 L186 29" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s4-e)" />
<path d="M278 54 L278 62 Q278 70 270 70 L90 70 Q82 70 82 77 L82 84" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s4-e)" />
<path d="M162 113 L186 113" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#af2s4-e)" marker-start="url(#af2s4-e)" />
<path d="M162 186 L186 186" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#af2s4-e)" marker-start="url(#af2s4-e)" />
<path d="M162 259 L186 259" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s4-e)" marker-start="url(#af2s4-e)" />
<path d="M82 286 L82 316" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s4-e)" />
<g opacity=".4">
<rect x="4" y="4" width="156" height="50" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="82" y="25" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Browser</text>
<text x="82" y="43" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">page or panel</text>
</g>
<g opacity=".4">
<rect x="188" y="4" width="180" height="50" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="278" y="25" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">API</text>
<text x="278" y="43" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">owner-only route</text>
</g>
<g><rect x="4" y="86" width="156" height="200" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="82" y="146" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Driver</text>
<text x="82" y="165" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">agent-runtime</text>
<text x="82" y="198" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">does what the</text>
<text x="82" y="217" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">state machine asks:</text>
<text x="82" y="236" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">model, tools, log</text>
</g>
<g>
<rect x="188" y="86" width="180" height="54" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="278" y="109" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">State machine</text>
<text x="278" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">agent-core, pure</text>
</g>
<g>
<rect x="188" y="159" width="180" height="54" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="278" y="182" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Tools</text>
<text x="278" y="201" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">site · memory · admin</text>
</g>
<g opacity=".4">
<rect x="188" y="232" width="180" height="54" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="278" y="255" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Model</text>
<text x="278" y="274" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">via rig-core</text>
</g>
<g opacity=".4">
<rect x="4" y="318" width="364" height="54" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="341" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Postgres</text>
<text x="186" y="360" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">run log · ledger · threads · usage</text>
</g>
<rect x="4" y="388" width="364" height="46" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="406.7" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">ModelFinished { calls }</text>
<text x="186" y="424.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400"> →  policy  →  RunTool</text>
</svg>
:::
:::step "Each result passes the scrubber, so the provider key can never reach the model or the log, then the stagnation detectors: a repeat is a nudge once, a stop the second time. Then the next model call."
<svg viewBox="0 0 640 254" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 5">
<defs><marker id="af2s5-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<path d="M130 32 L160 32" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s5-e)"/>
<path d="M280 32 L310 32" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s5-e)"/>
<path d="M440 32 L470 32" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#af2s5-e)" marker-start="url(#af2s5-e)"/>
<path d="M440 104 L470 104" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#af2s5-e)" marker-start="url(#af2s5-e)"/>
<path d="M440 176 L470 176" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s5-e)" marker-start="url(#af2s5-e)"/>
<path d="M310 176 L280 176" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s5-e)"/>
<g opacity=".4">
<rect x="10" y="10" width="120" height="44" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="70.0" y="28.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Browser</text>
<text x="70.0" y="44.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">page or panel</text>
</g>
<g opacity=".4">
<rect x="160" y="10" width="120" height="44" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="220.0" y="28.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">API</text>
<text x="220.0" y="44.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">owner-only route</text>
</g>
<g><rect x="310" y="10" width="130" height="188" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="375.0" y="72" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Driver</text>
<text x="375.0" y="88" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">agent-runtime</text>
<text x="375.0" y="120" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">does what the</text>
<text x="375.0" y="136" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">state machine asks:</text>
<text x="375.0" y="152" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">model, tools, log</text>
</g>
<g>
<rect x="470" y="10" width="160" height="44" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="550.0" y="28.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">State machine</text>
<text x="550.0" y="44.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">agent-core, pure</text>
</g>
<g>
<rect x="470" y="82" width="160" height="44" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="550.0" y="100.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Tools</text>
<text x="550.0" y="116.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">site · memory · admin</text>
</g>
<g opacity=".4">
<rect x="470" y="154" width="160" height="44" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="550.0" y="172.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Model</text>
<text x="550.0" y="188.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">via rig-core</text>
</g>
<g opacity=".4">
<rect x="10" y="154" width="270" height="44" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="145.0" y="172.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Postgres</text>
<text x="145.0" y="188.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">run log · ledger · threads · usage</text>
</g>
<rect x="10" y="214" width="620" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="233" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">ToolResult  →  scrubber  →  detectors  →  next step</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 444" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 5">
<defs><marker id="af2s5-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<path d="M160 29 L186 29" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s5-e)" />
<path d="M278 54 L278 62 Q278 70 270 70 L90 70 Q82 70 82 77 L82 84" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s5-e)" />
<path d="M162 113 L186 113" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#af2s5-e)" marker-start="url(#af2s5-e)" />
<path d="M162 186 L186 186" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#af2s5-e)" marker-start="url(#af2s5-e)" />
<path d="M162 259 L186 259" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s5-e)" marker-start="url(#af2s5-e)" />
<path d="M82 286 L82 316" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s5-e)" />
<g opacity=".4">
<rect x="4" y="4" width="156" height="50" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="82" y="25" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Browser</text>
<text x="82" y="43" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">page or panel</text>
</g>
<g opacity=".4">
<rect x="188" y="4" width="180" height="50" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="278" y="25" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">API</text>
<text x="278" y="43" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">owner-only route</text>
</g>
<g><rect x="4" y="86" width="156" height="200" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="82" y="146" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Driver</text>
<text x="82" y="165" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">agent-runtime</text>
<text x="82" y="198" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">does what the</text>
<text x="82" y="217" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">state machine asks:</text>
<text x="82" y="236" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">model, tools, log</text>
</g>
<g>
<rect x="188" y="86" width="180" height="54" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="278" y="109" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">State machine</text>
<text x="278" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">agent-core, pure</text>
</g>
<g>
<rect x="188" y="159" width="180" height="54" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="278" y="182" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Tools</text>
<text x="278" y="201" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">site · memory · admin</text>
</g>
<g opacity=".4">
<rect x="188" y="232" width="180" height="54" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="278" y="255" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Model</text>
<text x="278" y="274" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">via rig-core</text>
</g>
<g opacity=".4">
<rect x="4" y="318" width="364" height="54" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="341" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Postgres</text>
<text x="186" y="360" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">run log · ledger · threads · usage</text>
</g>
<rect x="4" y="388" width="364" height="46" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="406.7" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">ToolResult  →  scrubber </text>
<text x="186" y="424.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">→  detectors  →  next step</text>
</svg>
:::
:::step "A tool that needs the owner pauses the run. memory.remember is the only one built: the owner gets an approval card in the browser, and the run goes on with their answer."
<svg viewBox="0 0 640 254" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 6">
<defs><marker id="af2s6-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<path d="M130 32 L160 32" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#af2s6-e)"/>
<path d="M280 32 L310 32" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#af2s6-e)"/>
<path d="M440 32 L470 32" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#af2s6-e)" marker-start="url(#af2s6-e)"/>
<path d="M440 104 L470 104" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s6-e)" marker-start="url(#af2s6-e)"/>
<path d="M440 176 L470 176" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s6-e)" marker-start="url(#af2s6-e)"/>
<path d="M310 176 L280 176" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s6-e)"/>
<g>
<rect x="10" y="10" width="120" height="44" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="70.0" y="28.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Browser</text>
<text x="70.0" y="44.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">page or panel</text>
</g>
<g>
<rect x="160" y="10" width="120" height="44" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="220.0" y="28.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">API</text>
<text x="220.0" y="44.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">owner-only route</text>
</g>
<g><rect x="310" y="10" width="130" height="188" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="375.0" y="72" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Driver</text>
<text x="375.0" y="88" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">agent-runtime</text>
<text x="375.0" y="120" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">does what the</text>
<text x="375.0" y="136" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">state machine asks:</text>
<text x="375.0" y="152" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">model, tools, log</text>
</g>
<g>
<rect x="470" y="10" width="160" height="44" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="550.0" y="28.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">State machine</text>
<text x="550.0" y="44.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">agent-core, pure</text>
</g>
<g opacity=".4">
<rect x="470" y="82" width="160" height="44" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="550.0" y="100.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Tools</text>
<text x="550.0" y="116.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">site · memory · admin</text>
</g>
<g opacity=".4">
<rect x="470" y="154" width="160" height="44" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="550.0" y="172.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Model</text>
<text x="550.0" y="188.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">via rig-core</text>
</g>
<g opacity=".4">
<rect x="10" y="154" width="270" height="44" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="145.0" y="172.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Postgres</text>
<text x="145.0" y="188.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">run log · ledger · threads · usage</text>
</g>
<rect x="10" y="214" width="620" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="233" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">AwaitingOwner  →  Allow or Refuse  →  OwnerDecision</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 444" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 6">
<defs><marker id="af2s6-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<path d="M160 29 L186 29" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#af2s6-e)" />
<path d="M278 54 L278 62 Q278 70 270 70 L90 70 Q82 70 82 77 L82 84" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#af2s6-e)" />
<path d="M162 113 L186 113" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#af2s6-e)" marker-start="url(#af2s6-e)" />
<path d="M162 186 L186 186" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s6-e)" marker-start="url(#af2s6-e)" />
<path d="M162 259 L186 259" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s6-e)" marker-start="url(#af2s6-e)" />
<path d="M82 286 L82 316" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s6-e)" />
<g>
<rect x="4" y="4" width="156" height="50" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="82" y="25" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Browser</text>
<text x="82" y="43" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">page or panel</text>
</g>
<g>
<rect x="188" y="4" width="180" height="50" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="278" y="25" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">API</text>
<text x="278" y="43" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">owner-only route</text>
</g>
<g><rect x="4" y="86" width="156" height="200" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="82" y="146" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Driver</text>
<text x="82" y="165" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">agent-runtime</text>
<text x="82" y="198" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">does what the</text>
<text x="82" y="217" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">state machine asks:</text>
<text x="82" y="236" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">model, tools, log</text>
</g>
<g>
<rect x="188" y="86" width="180" height="54" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="278" y="109" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">State machine</text>
<text x="278" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">agent-core, pure</text>
</g>
<g opacity=".4">
<rect x="188" y="159" width="180" height="54" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="278" y="182" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Tools</text>
<text x="278" y="201" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">site · memory · admin</text>
</g>
<g opacity=".4">
<rect x="188" y="232" width="180" height="54" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="278" y="255" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Model</text>
<text x="278" y="274" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">via rig-core</text>
</g>
<g opacity=".4">
<rect x="4" y="318" width="364" height="54" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="186" y="341" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Postgres</text>
<text x="186" y="360" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">run log · ledger · threads · usage</text>
</g>
<rect x="4" y="388" width="364" height="46" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="406.7" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">AwaitingOwner  →  Allow or</text>
<text x="186" y="424.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">Refuse  →  OwnerDecision</text>
</svg>
:::
:::step "A step with no tool calls is the final answer. A recorder that watches the run apart from any browser keeps the answer in its thread, so closing the tab loses nothing."
<svg viewBox="0 0 640 254" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 7">
<defs><marker id="af2s7-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<path d="M130 32 L160 32" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s7-e)"/>
<path d="M280 32 L310 32" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s7-e)"/>
<path d="M440 32 L470 32" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#af2s7-e)" marker-start="url(#af2s7-e)"/>
<path d="M440 104 L470 104" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s7-e)" marker-start="url(#af2s7-e)"/>
<path d="M440 176 L470 176" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s7-e)" marker-start="url(#af2s7-e)"/>
<path d="M310 176 L280 176" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#af2s7-e)"/>
<g>
<rect x="10" y="10" width="120" height="44" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="70.0" y="28.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Browser</text>
<text x="70.0" y="44.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">page or panel</text>
</g>
<g opacity=".4">
<rect x="160" y="10" width="120" height="44" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="220.0" y="28.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">API</text>
<text x="220.0" y="44.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">owner-only route</text>
</g>
<g><rect x="310" y="10" width="130" height="188" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="375.0" y="72" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Driver</text>
<text x="375.0" y="88" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">agent-runtime</text>
<text x="375.0" y="120" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">does what the</text>
<text x="375.0" y="136" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">state machine asks:</text>
<text x="375.0" y="152" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">model, tools, log</text>
</g>
<g>
<rect x="470" y="10" width="160" height="44" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="550.0" y="28.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">State machine</text>
<text x="550.0" y="44.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">agent-core, pure</text>
</g>
<g opacity=".4">
<rect x="470" y="82" width="160" height="44" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="550.0" y="100.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Tools</text>
<text x="550.0" y="116.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">site · memory · admin</text>
</g>
<g opacity=".4">
<rect x="470" y="154" width="160" height="44" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="550.0" y="172.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Model</text>
<text x="550.0" y="188.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">via rig-core</text>
</g>
<g>
<rect x="10" y="154" width="270" height="44" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="145.0" y="172.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Postgres</text>
<text x="145.0" y="188.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">run log · ledger · threads · usage</text>
</g>
<rect x="10" y="214" width="620" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="233" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">ModelFinished { calls: [] }  →  Done  →  Finished</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 444" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Step 7">
<defs><marker id="af2s7-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<path d="M160 29 L186 29" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s7-e)" />
<path d="M278 54 L278 62 Q278 70 270 70 L90 70 Q82 70 82 77 L82 84" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s7-e)" />
<path d="M162 113 L186 113" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#af2s7-e)" marker-start="url(#af2s7-e)" />
<path d="M162 186 L186 186" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s7-e)" marker-start="url(#af2s7-e)" />
<path d="M162 259 L186 259" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#af2s7-e)" marker-start="url(#af2s7-e)" />
<path d="M82 286 L82 316" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#af2s7-e)" />
<g>
<rect x="4" y="4" width="156" height="50" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="82" y="25" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Browser</text>
<text x="82" y="43" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">page or panel</text>
</g>
<g opacity=".4">
<rect x="188" y="4" width="180" height="50" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="278" y="25" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">API</text>
<text x="278" y="43" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">owner-only route</text>
</g>
<g><rect x="4" y="86" width="156" height="200" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="82" y="146" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Driver</text>
<text x="82" y="165" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">agent-runtime</text>
<text x="82" y="198" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">does what the</text>
<text x="82" y="217" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">state machine asks:</text>
<text x="82" y="236" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">model, tools, log</text>
</g>
<g>
<rect x="188" y="86" width="180" height="54" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="278" y="109" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">State machine</text>
<text x="278" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">agent-core, pure</text>
</g>
<g opacity=".4">
<rect x="188" y="159" width="180" height="54" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="278" y="182" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Tools</text>
<text x="278" y="201" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">site · memory · admin</text>
</g>
<g opacity=".4">
<rect x="188" y="232" width="180" height="54" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="278" y="255" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Model</text>
<text x="278" y="274" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">via rig-core</text>
</g>
<g>
<rect x="4" y="318" width="364" height="54" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="186" y="341" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Postgres</text>
<text x="186" y="360" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">run log · ledger · threads · usage</text>
</g>
<rect x="4" y="388" width="364" height="46" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="406.7" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">ModelFinished { calls: [] }</text>
<text x="186" y="424.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">→  Done  →  Finished</text>
</svg>
:::
:::

## The states of a run

A run is always in exactly one state. The state machine moves it with nine kinds of event (start, model finished, model failed, admit denied, budget raised, tool result, owner decision, tick and cancel), and an event that arrives after the run has ended is ignored.

:::diagram
<svg viewBox="0 0 800 340" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The states of one run and what moves it between them">
<defs><marker id="af3-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<g>
<rect x="20" y="110" width="130" height="46" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="85.0" y="129.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Queued</text>
<text x="85.0" y="145.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">created</text>
</g>
<g>
<rect x="210" y="110" width="170" height="46" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="295.0" y="129.0" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">Running</text>
<text x="295.0" y="145.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">model or tools in flight</text>
</g>
<g>
<rect x="210" y="20" width="170" height="46" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="295.0" y="39.0" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">AwaitingOwner</text>
<text x="295.0" y="55.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">an approval is open</text>
</g>
<g>
<rect x="540" y="20" width="190" height="46" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3" stroke-dasharray="5 4"/>
<text x="635.0" y="39.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">AwaitingClientTool</text>
<text x="635.0" y="55.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">no client tool exists yet</text>
</g>
<g>
<rect x="210" y="222" width="170" height="46" rx="8" fill="var(--vio-bg)" stroke="var(--vio)" stroke-width="1.3"/>
<text x="295.0" y="241.0" text-anchor="middle" fill="var(--vio)" font-family="var(--mono)" font-size="12" font-weight="600">BudgetStopped</text>
<text x="295.0" y="257.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">the monthly cap said no</text>
</g>
<g>
<rect x="620" y="110" width="160" height="46" rx="8" fill="var(--grn-bg)" stroke="var(--grn)" stroke-width="1.3"/>
<text x="700.0" y="129.0" text-anchor="middle" fill="var(--grn)" font-family="var(--mono)" font-size="12" font-weight="600">Done</text>
<text x="700.0" y="145.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">final answer</text>
</g>
<g>
<rect x="620" y="200" width="160" height="46" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="700.0" y="219.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Failed</text>
<text x="700.0" y="235.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">limit, repeat, error</text>
</g>
<g>
<rect x="620" y="280" width="160" height="46" rx="8" fill="none" stroke="var(--dim)" stroke-width="1.3"/>
<text x="700.0" y="299.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">Cancelled</text>
<text x="700.0" y="315.0" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5">Stop, from any state</text>
</g>
<path d="M150 133 L210 133" fill="none" stroke="var(--acc)" stroke-width="1.4" marker-end="url(#af3-e)"/>
<text x="180" y="126" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">Start</text>
<path d="M250 110 L250 66" fill="none" stroke="var(--fnc)" stroke-width="1.4" marker-end="url(#af3-e)"/>
<text x="240" y="92" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">needs the owner</text>
<path d="M340 66 L340 110" fill="none" stroke="var(--fnc)" stroke-width="1.4" marker-end="url(#af3-e)"/>
<text x="350" y="92" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">Allow / Refuse</text>
<path d="M380 116 L570 66" fill="none" stroke="var(--dim)" stroke-width="1.4" stroke-dasharray="4 4" marker-end="url(#af3-e)" marker-start="url(#af3-e)"/>
<path d="M250 222 L250 156" fill="none" stroke="var(--vio)" stroke-width="1.4" marker-end="url(#af3-e)"/>
<text x="240" y="192" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">cap raised</text>
<path d="M340 156 L340 222" fill="none" stroke="var(--vio)" stroke-width="1.4" marker-end="url(#af3-e)"/>
<text x="350" y="192" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">cap says no</text>
<path d="M380 133 L620 133" fill="none" stroke="var(--grn)" stroke-width="1.4" marker-end="url(#af3-e)"/>
<text x="500" y="126" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">a step with no tool calls</text>
<path d="M380 148 L560 148 L560 223 L620 223" fill="none" stroke="var(--dim)" stroke-width="1.4" marker-end="url(#af3-e)"/>
<text x="572" y="172" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">step, time, token or cost limit</text>
<text x="572" y="188" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">repeats, tool errors, model error</text>
</svg>
:::

## What is not built yet

:::callout note "Planned, not drawn above"
- **Chat features:** a docked panel, resizing, context from the page, and "Ask about this". Delete, export and branching of conversations.
- **Library page:** memory clean-up, Trash, and the skills and prompts data.
- **Visitor side:** the helper screen readers would use. The route exists; nothing in the reader calls it.
- **Write tools:** the admin catalogue holds 52 reads, which the assistant reaches through `admin.find` and `admin.read`, and 66 write operations planned with a tier each. Today the assistant cannot change, publish, delete or send anything, and those verbs are reserved: no tool name may start with them.
- **Older AI paths still routed beside the new one:** `/admin/ai/conversations`, `/api/ai/companion` and `/admin/ai/suggest`. They have not been retired yet.
:::
