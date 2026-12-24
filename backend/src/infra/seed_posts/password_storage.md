Picture your `users` table in a stranger's hands. A backup left in a bucket, a SQL injection, an old laptop. From that moment your firewall, your login page and your rate limiter stop mattering. The only thing between that file and your users' passwords is the work needed to test one guess. This is about making that work large, and about not wasting it through the dozen small mistakes around it.

:::meta-pills
Topic | Password storage
Recommended | Argon2id
Guidance | OWASP, NIST SP 800-63B-4
Measured on | 4 vCPU cloud VM
Code | Rust, SQL, Python
:::

:::now-chips
*Argon2id
salts
peppers
PHC strings
bcrypt's 72 bytes
constant time
rate limits
breach checks
migration
:::

:::section the threat
:::

## What an attacker does with your table

A password hash cannot be reversed. Nobody needs to reverse it. The attacker guesses a password, hashes it the way you do, and compares. Step through it.

:::diagram-sequence
:::step "The attacker holds a copy of your users table. Your server, your rate limits and your logs are now out of the picture."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Offline attack, step 1">
<defs><marker id="pwa1-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<path d="M170 50 C210 50 210 100 238 100" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwa1-e)"/>
<path d="M170 180 C210 180 210 130 238 130" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwa1-e)"/>
<path d="M400 115 L468 115" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwa1-e)"/>
<path d="M550 147 C550 235 250 235 172 200" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwa1-e)"/>
<rect x="10" y="20" width="160" height="60" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="90" y="46" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">leaked row</text>
<text x="90" y="64" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">asha, $argon2id$…</text>
<rect x="10" y="150" width="160" height="60" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="90" y="176" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">wordlist</text>
<text x="90" y="194" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">likely passwords</text>
<rect x="240" y="85" width="160" height="60" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="320" y="111" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">H(salt, guess)</text>
<text x="320" y="129" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">same as your server</text>
<rect x="470" y="85" width="160" height="60" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="550" y="111" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">equal?</text>
<text x="550" y="129" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">vs stored hash</text>
<text x="204" y="42" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">salt</text>
<text x="204" y="195" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">guess</text>
<text x="400" y="244" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">no? try the next one</text>
<text x="400" y="30" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">the table has leaked</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 344" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Offline attack, step 1">
<defs><marker id="pwa1-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<path d="M88 120 L88 134 Q88 142 96 142 L142 142 Q150 142 150 150 L150 161" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwa1-e)" />
<path d="M284 120 L284 134 Q284 142 276 142 L230 142 Q222 142 222 150 L222 161" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwa1-e)" />
<path d="M186 222 L186 251" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwa1-e)" />
<path d="M278 282 L338 282 Q346 282 346 274 L346 121" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwa1-e)" />
<rect x="8" y="62" width="160" height="56" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="88" y="86" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">leaked row</text>
<text x="88" y="105" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">asha, $argon2id$…</text>
<rect x="204" y="62" width="160" height="56" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="284" y="86" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">wordlist</text>
<text x="284" y="105" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">likely passwords</text>
<rect x="96" y="164" width="180" height="56" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="186" y="188" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">H(salt, guess)</text>
<text x="186" y="207" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">same as your server</text>
<rect x="96" y="254" width="180" height="56" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="186" y="278" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">equal?</text>
<text x="186" y="297" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">vs stored hash</text>
<text x="80" y="138" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">salt</text>
<text x="292" y="138" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">guess</text>
<text x="186" y="330" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">no? try the next one</text>
<text x="186" y="18" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">the table has leaked</text>
</svg>
:::
:::step "They do not try every string. They start with a list of likely passwords, then add rules: capital first letter, a year on the end."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Offline attack, step 2">
<defs><marker id="pwa2-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<path d="M170 50 C210 50 210 100 238 100" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwa2-e)"/>
<path d="M170 180 C210 180 210 130 238 130" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwa2-e)"/>
<path d="M400 115 L468 115" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwa2-e)"/>
<path d="M550 147 C550 235 250 235 172 200" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwa2-e)"/>
<rect x="10" y="20" width="160" height="60" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="90" y="46" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">leaked row</text>
<text x="90" y="64" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">asha, $argon2id$…</text>
<rect x="10" y="150" width="160" height="60" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="90" y="176" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">wordlist</text>
<text x="90" y="194" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">likely passwords</text>
<rect x="240" y="85" width="160" height="60" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="320" y="111" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">H(salt, guess)</text>
<text x="320" y="129" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">same as your server</text>
<rect x="470" y="85" width="160" height="60" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="550" y="111" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">equal?</text>
<text x="550" y="129" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">vs stored hash</text>
<text x="204" y="42" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">salt</text>
<text x="204" y="195" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">guess</text>
<text x="400" y="244" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">no? try the next one</text>
<text x="400" y="30" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">start with what people pick</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 344" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Offline attack, step 2">
<defs><marker id="pwa2-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<path d="M88 120 L88 134 Q88 142 96 142 L142 142 Q150 142 150 150 L150 161" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwa2-e)" />
<path d="M284 120 L284 134 Q284 142 276 142 L230 142 Q222 142 222 150 L222 161" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwa2-e)" />
<path d="M186 222 L186 251" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwa2-e)" />
<path d="M278 282 L338 282 Q346 282 346 274 L346 121" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwa2-e)" />
<rect x="8" y="62" width="160" height="56" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="88" y="86" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">leaked row</text>
<text x="88" y="105" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">asha, $argon2id$…</text>
<rect x="204" y="62" width="160" height="56" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="284" y="86" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">wordlist</text>
<text x="284" y="105" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">likely passwords</text>
<rect x="96" y="164" width="180" height="56" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="186" y="188" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">H(salt, guess)</text>
<text x="186" y="207" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">same as your server</text>
<rect x="96" y="254" width="180" height="56" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="186" y="278" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">equal?</text>
<text x="186" y="297" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">vs stored hash</text>
<text x="80" y="138" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">salt</text>
<text x="292" y="138" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">guess</text>
<text x="186" y="330" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">no? try the next one</text>
<text x="186" y="18" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">start with what people pick</text>
</svg>
:::
:::step "The salt and the cost settings sit in the row, so the attacker runs exactly the function you run."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Offline attack, step 3">
<defs><marker id="pwa3-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<path d="M170 50 C210 50 210 100 238 100" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#pwa3-e)"/>
<path d="M170 180 C210 180 210 130 238 130" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#pwa3-e)"/>
<path d="M400 115 L468 115" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwa3-e)"/>
<path d="M550 147 C550 235 250 235 172 200" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwa3-e)"/>
<rect x="10" y="20" width="160" height="60" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="90" y="46" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">leaked row</text>
<text x="90" y="64" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">asha, $argon2id$…</text>
<rect x="10" y="150" width="160" height="60" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="90" y="176" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">wordlist</text>
<text x="90" y="194" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">likely passwords</text>
<rect x="240" y="85" width="160" height="60" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="320" y="111" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">H(salt, guess)</text>
<text x="320" y="129" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">same as your server</text>
<rect x="470" y="85" width="160" height="60" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="550" y="111" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">equal?</text>
<text x="550" y="129" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">vs stored hash</text>
<text x="204" y="42" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">salt</text>
<text x="204" y="195" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">guess</text>
<text x="400" y="244" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">no? try the next one</text>
<text x="400" y="30" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">read salt, hash a guess</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 344" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Offline attack, step 3">
<defs><marker id="pwa3-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<path d="M88 120 L88 134 Q88 142 96 142 L142 142 Q150 142 150 150 L150 161" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#pwa3-e)" />
<path d="M284 120 L284 134 Q284 142 276 142 L230 142 Q222 142 222 150 L222 161" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#pwa3-e)" />
<path d="M186 222 L186 251" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwa3-e)" />
<path d="M278 282 L338 282 Q346 282 346 274 L346 121" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwa3-e)" />
<rect x="8" y="62" width="160" height="56" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="88" y="86" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">leaked row</text>
<text x="88" y="105" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">asha, $argon2id$…</text>
<rect x="204" y="62" width="160" height="56" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="284" y="86" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">wordlist</text>
<text x="284" y="105" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">likely passwords</text>
<rect x="96" y="164" width="180" height="56" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="186" y="188" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">H(salt, guess)</text>
<text x="186" y="207" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">same as your server</text>
<rect x="96" y="254" width="180" height="56" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="186" y="278" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">equal?</text>
<text x="186" y="297" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">vs stored hash</text>
<text x="80" y="138" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">salt</text>
<text x="292" y="138" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">guess</text>
<text x="186" y="330" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">no? try the next one</text>
<text x="186" y="18" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">read salt, hash a guess</text>
</svg>
:::
:::step "Compare with the stored value. A miss costs one hash, so the price of one hash is the price of one guess."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Offline attack, step 4">
<defs><marker id="pwa4-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<path d="M170 50 C210 50 210 100 238 100" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwa4-e)"/>
<path d="M170 180 C210 180 210 130 238 130" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwa4-e)"/>
<path d="M400 115 L468 115" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#pwa4-e)"/>
<path d="M550 147 C550 235 250 235 172 200" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#pwa4-e)"/>
<rect x="10" y="20" width="160" height="60" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="90" y="46" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">leaked row</text>
<text x="90" y="64" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">asha, $argon2id$…</text>
<rect x="10" y="150" width="160" height="60" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="90" y="176" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">wordlist</text>
<text x="90" y="194" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">likely passwords</text>
<rect x="240" y="85" width="160" height="60" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="320" y="111" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">H(salt, guess)</text>
<text x="320" y="129" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">same as your server</text>
<rect x="470" y="85" width="160" height="60" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="550" y="111" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">equal?</text>
<text x="550" y="129" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">vs stored hash</text>
<text x="204" y="42" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">salt</text>
<text x="204" y="195" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">guess</text>
<text x="400" y="244" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">no? try the next one</text>
<text x="400" y="30" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">wrong: go round again</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 344" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Offline attack, step 4">
<defs><marker id="pwa4-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<path d="M88 120 L88 134 Q88 142 96 142 L142 142 Q150 142 150 150 L150 161" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwa4-e)" />
<path d="M284 120 L284 134 Q284 142 276 142 L230 142 Q222 142 222 150 L222 161" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwa4-e)" />
<path d="M186 222 L186 251" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#pwa4-e)" />
<path d="M278 282 L338 282 Q346 282 346 274 L346 121" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#pwa4-e)" />
<rect x="8" y="62" width="160" height="56" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="88" y="86" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">leaked row</text>
<text x="88" y="105" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">asha, $argon2id$…</text>
<rect x="204" y="62" width="160" height="56" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="284" y="86" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">wordlist</text>
<text x="284" y="105" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">likely passwords</text>
<rect x="96" y="164" width="180" height="56" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="186" y="188" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">H(salt, guess)</text>
<text x="186" y="207" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">same as your server</text>
<rect x="96" y="254" width="180" height="56" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="186" y="278" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">equal?</text>
<text x="186" y="297" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">vs stored hash</text>
<text x="80" y="138" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">salt</text>
<text x="292" y="138" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">guess</text>
<text x="186" y="330" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">no? try the next one</text>
<text x="186" y="18" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">wrong: go round again</text>
</svg>
:::
:::step "The only thing you control from here is how fast this loop can turn."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Offline attack, step 5">
<defs><marker id="pwa5-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<path d="M170 50 C210 50 210 100 238 100" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwa5-e)"/>
<path d="M170 180 C210 180 210 130 238 130" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#pwa5-e)"/>
<path d="M400 115 L468 115" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#pwa5-e)"/>
<path d="M550 147 C550 235 250 235 172 200" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#pwa5-e)"/>
<rect x="10" y="20" width="160" height="60" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="90" y="46" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">leaked row</text>
<text x="90" y="64" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">asha, $argon2id$…</text>
<rect x="10" y="150" width="160" height="60" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="90" y="176" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">wordlist</text>
<text x="90" y="194" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">likely passwords</text>
<rect x="240" y="85" width="160" height="60" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="320" y="111" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">H(salt, guess)</text>
<text x="320" y="129" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">same as your server</text>
<rect x="470" y="85" width="160" height="60" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="550" y="111" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">equal?</text>
<text x="550" y="129" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">vs stored hash</text>
<text x="204" y="42" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">salt</text>
<text x="204" y="195" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">guess</text>
<text x="400" y="244" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">no? try the next one</text>
<text x="400" y="30" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">SHA-256: 53.1 million/s</text>
<text x="400" y="48" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">Argon2id 19 MiB: 224/s</text>
<text x="400" y="66" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">(my 4 vCPU VM)</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 344" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Offline attack, step 5">
<defs><marker id="pwa5-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<path d="M88 120 L88 134 Q88 142 96 142 L142 142 Q150 142 150 150 L150 161" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwa5-e)" />
<path d="M284 120 L284 134 Q284 142 276 142 L230 142 Q222 142 222 150 L222 161" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#pwa5-e)" />
<path d="M186 222 L186 251" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#pwa5-e)" />
<path d="M278 282 L338 282 Q346 282 346 274 L346 121" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#pwa5-e)" />
<rect x="8" y="62" width="160" height="56" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="88" y="86" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">leaked row</text>
<text x="88" y="105" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">asha, $argon2id$…</text>
<rect x="204" y="62" width="160" height="56" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="284" y="86" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">wordlist</text>
<text x="284" y="105" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">likely passwords</text>
<rect x="96" y="164" width="180" height="56" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="186" y="188" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">H(salt, guess)</text>
<text x="186" y="207" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">same as your server</text>
<rect x="96" y="254" width="180" height="56" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="186" y="278" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">equal?</text>
<text x="186" y="297" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">vs stored hash</text>
<text x="80" y="138" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">salt</text>
<text x="292" y="138" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">guess</text>
<text x="186" y="330" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">no? try the next one</text>
<text x="186" y="18" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">SHA-256: 53.1 million/s</text>
<text x="186" y="36" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">Argon2id 19 MiB: 224/s</text>
<text x="186" y="54" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">(my 4 vCPU VM)</text>
</svg>
:::
:::step "A weak password falls early whatever the function. A good password behind a slow function outlasts the attacker's patience."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Offline attack, step 6">
<defs><marker id="pwa6-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<path d="M170 50 C210 50 210 100 238 100" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwa6-e)"/>
<path d="M170 180 C210 180 210 130 238 130" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwa6-e)"/>
<path d="M400 115 L468 115" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#pwa6-e)"/>
<path d="M550 147 C550 235 250 235 172 200" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwa6-e)"/>
<rect x="10" y="20" width="160" height="60" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="90" y="46" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">leaked row</text>
<text x="90" y="64" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">asha, $argon2id$…</text>
<rect x="10" y="150" width="160" height="60" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="90" y="176" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">wordlist</text>
<text x="90" y="194" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">likely passwords</text>
<rect x="240" y="85" width="160" height="60" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="320" y="111" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="600">H(salt, guess)</text>
<text x="320" y="129" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">same as your server</text>
<rect x="470" y="85" width="160" height="60" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="550" y="111" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">equal?</text>
<text x="550" y="129" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">vs stored hash</text>
<text x="204" y="42" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">salt</text>
<text x="204" y="195" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">guess</text>
<text x="400" y="244" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">no? try the next one</text>
<text x="400" y="30" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">match: password found</text>
<text x="400" y="48" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">now try it elsewhere</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 344" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Offline attack, step 6">
<defs><marker id="pwa6-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<path d="M88 120 L88 134 Q88 142 96 142 L142 142 Q150 142 150 150 L150 161" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwa6-e)" />
<path d="M284 120 L284 134 Q284 142 276 142 L230 142 Q222 142 222 150 L222 161" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwa6-e)" />
<path d="M186 222 L186 251" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#pwa6-e)" />
<path d="M278 282 L338 282 Q346 282 346 274 L346 121" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwa6-e)" />
<rect x="8" y="62" width="160" height="56" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="88" y="86" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">leaked row</text>
<text x="88" y="105" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">asha, $argon2id$…</text>
<rect x="204" y="62" width="160" height="56" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="284" y="86" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">wordlist</text>
<text x="284" y="105" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">likely passwords</text>
<rect x="96" y="164" width="180" height="56" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="186" y="188" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">H(salt, guess)</text>
<text x="186" y="207" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">same as your server</text>
<rect x="96" y="254" width="180" height="56" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="186" y="278" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">equal?</text>
<text x="186" y="297" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">vs stored hash</text>
<text x="80" y="138" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">salt</text>
<text x="292" y="138" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">guess</text>
<text x="186" y="330" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">no? try the next one</text>
<text x="186" y="18" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">match: password found</text>
<text x="186" y="36" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">now try it elsewhere</text>
</svg>
:::
:::

### Why a fast hash loses

SHA-256 is a good hash function. It is also built to be quick, and on this VM's CPU it has dedicated instructions. I ran a loop over 16-byte inputs with the `sha2` crate:

```text
SHA-256, 1 thread(s): 18.4 million/s
SHA-256, 4 thread(s): 53.1 million/s
```

That is a small rented machine with no GPU. Graphics cards are far faster at this kind of work, so treat every number below as the gentlest case for you.

Take a list of 100 million candidate passwords:

:::math
t_{\text{SHA-256}} = \frac{10^8}{53.1 \times 10^6\ \text{guesses/s}} \approx 1.9\ \text{s}
:::

The same list, the same four cores, against Argon2id at 19 MiB and 2 passes, which this machine runs 224 times a second with four threads busy:

:::math
t_{\text{Argon2id}} = \frac{10^8}{224\ \text{guesses/s}} \approx 446{,}000\ \text{s} \approx 5.2\ \text{days}
:::

And that is for one account. Now try brute force over every eight-letter lowercase password, all 26⁸ (208,827,064,576) of them.

:::matrix
| Attack on one account | SHA-256, 53.1 million/s | Argon2id 19 MiB, 224/s |
|---|---|---|
| 100 million word list | 1.9 seconds | 5.2 days |
| all 8 lowercase letters | about 66 minutes | about 29.5 years |
| the word "password" | instant | instant |
:::

:::callout danger "Read the last row twice"
No hashing scheme saves a password that is near the top of the attacker's list. Slow hashing protects the middle: passwords that are guessable, but only after millions of tries. The weak end needs a blocklist, further down.
:::

## Salts

Hash two users who both chose `hunter2`, with plain SHA-256:

```text
asha  f52fbd32b2b3b86ff88ef6c490628285f482af15ddcb29541f94bcf526a3f6c7
bo    f52fbd32b2b3b86ff88ef6c490628285f482af15ddcb29541f94bcf526a3f6c7
```

Identical rows. Anyone reading the table knows these two share a password, and cracking one cracks both. Worse, the work of hashing a word list can be done once, stored, and reused against every leaked table that used plain SHA-256. That is what a precomputed table is.

A salt is a random value, different for every stored password, mixed into the hash and saved next to it. With `a1f3` for one user and `9c0e` for the other:

```text
asha  b5f689647ebf6396bcd7e55fa3899fc47f59ecd5b3d3598672f9e69c381017e7
bo    a4ddbe12f0235b242804ed6a97706abdf984c6d9483591d2b53f9a420fe020a5
```

:::cards
:::card green "What a salt buys" "owns: uniqueness"
- per user
- not secret
Equal passwords stop looking equal. Precomputed tables become useless. A list of 100,000 users costs 100,000 separate attacks, not one.
:::
:::card amber "What it does not buy" "owns: nothing about speed"
- one account
- same cost
An attacker after one person reads that salt from the row and guesses as fast as before. Speed is a separate problem.
:::
:::

NIST asks for at least 32 bits of salt. RFC 9106 uses 128 bits and calls that enough for all applications. Use 16 random bytes and let the library generate them.

:::aside 🧂 "The salt"
I am not a secret. Stop encrypting me. My only job is to be different in every row.
:::

:::section the function
:::

## Memory-hard functions

The classic answer to fast hashing is repetition: run the hash hundreds of thousands of times. PBKDF2 does this. It raises your cost and the attacker's cost by the same factor, which helps, but the attacker's hardware is still very good at the inner operation.

A memory-hard function also demands a large block of RAM for the whole duration of each guess, and punishes anyone who tries to get by with less. Cores are cheap to multiply. Fast memory is not.

:::diagram "Why memory changes the attacker's arithmetic"
<svg viewBox="0 0 640 265" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Cores versus memory as the limit on parallel guessing">
<text x="155" y="22" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">fast hash: cores are the limit</text>
<text x="485" y="22" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">memory-hard: RAM is the limit</text>
<rect x="20" y="38" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="40" y="38" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="60" y="38" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="80" y="38" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="100" y="38" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="120" y="38" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="140" y="38" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="160" y="38" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="180" y="38" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="200" y="38" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="220" y="38" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="240" y="38" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="260" y="38" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="280" y="38" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="20" y="58" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="40" y="58" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="60" y="58" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="80" y="58" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="100" y="58" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="120" y="58" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="140" y="58" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="160" y="58" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="180" y="58" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="200" y="58" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="220" y="58" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="240" y="58" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="260" y="58" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="280" y="58" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="20" y="78" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="40" y="78" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="60" y="78" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="80" y="78" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="100" y="78" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="120" y="78" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="140" y="78" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="160" y="78" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="180" y="78" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="200" y="78" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="220" y="78" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="240" y="78" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="260" y="78" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="280" y="78" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="20" y="98" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="40" y="98" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="60" y="98" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="80" y="98" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="100" y="98" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="120" y="98" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="140" y="98" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="160" y="98" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="180" y="98" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="200" y="98" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="220" y="98" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="240" y="98" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="260" y="98" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="280" y="98" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="20" y="118" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="40" y="118" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="60" y="118" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="80" y="118" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="100" y="118" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="120" y="118" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="140" y="118" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="160" y="118" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="180" y="118" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="200" y="118" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="220" y="118" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="240" y="118" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="260" y="118" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="280" y="118" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="20" y="138" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="40" y="138" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="60" y="138" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="80" y="138" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="100" y="138" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="120" y="138" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="140" y="138" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="160" y="138" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="180" y="138" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="200" y="138" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="220" y="138" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="240" y="138" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="260" y="138" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="280" y="138" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="20" y="158" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="40" y="158" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="60" y="158" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="80" y="158" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="100" y="158" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="120" y="158" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="140" y="158" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="160" y="158" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="180" y="158" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="200" y="158" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="220" y="158" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="240" y="158" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="260" y="158" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="280" y="158" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="20" y="178" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="40" y="178" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="60" y="178" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="80" y="178" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="100" y="178" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="120" y="178" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="140" y="178" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="160" y="178" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="180" y="178" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="200" y="178" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="220" y="178" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="240" y="178" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="260" y="178" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<rect x="280" y="178" width="14" height="14" rx="3" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="155" y="220" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">every core busy on its own guess</text>
<rect x="345" y="38" width="88" height="46" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="389" y="58" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">guess</text>
<text x="389" y="74" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">19 MiB</text>
<rect x="440" y="38" width="88" height="46" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="484" y="58" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">guess</text>
<text x="484" y="74" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">19 MiB</text>
<rect x="535" y="38" width="88" height="46" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="579" y="58" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">guess</text>
<text x="579" y="74" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">19 MiB</text>
<rect x="345" y="92" width="88" height="46" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="389" y="112" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">guess</text>
<text x="389" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">19 MiB</text>
<rect x="440" y="92" width="88" height="46" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="484" y="112" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">guess</text>
<text x="484" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">19 MiB</text>
<rect x="535" y="92" width="88" height="46" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="579" y="112" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">guess</text>
<text x="579" y="128" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">19 MiB</text>
<rect x="345" y="146" width="88" height="46" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="389" y="166" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">guess</text>
<text x="389" y="182" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">19 MiB</text>
<rect x="440" y="146" width="88" height="46" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="484" y="166" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">guess</text>
<text x="484" y="182" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">19 MiB</text>
<rect x="535" y="146" width="88" height="46" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="579" y="166" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">guess</text>
<text x="579" y="182" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">19 MiB</text>
<text x="485" y="220" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">each guess holds its block until done</text>
<text x="320" y="250" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">24 GiB card: at most 1,293 guesses at 19 MiB in flight, however many cores</text>
</svg>
:::

Argon2 won the Password Hashing Competition in 2015 and is specified in RFC 9106. It comes in three variants. Argon2d picks which memory to read based on the data, which is strong against time-memory trade-offs but leaks through side channels. Argon2i reads in a fixed pattern. Argon2id does Argon2i for the first half of the first pass and Argon2d after that. Use Argon2id.

Three numbers set its cost.

:::signals
:::signal m, memory
How many KiB each hash fills. The main lever against cracking hardware. 19456 means 19 MiB.
:::
:::signal t, passes
How many times the block is worked over. Raises time without raising memory.
:::
:::signal p, lanes
How many independent lanes the memory is split into. They can run on separate threads if your library does that.
:::
:::

### The alternatives, honestly

:::tabs
:::tab "Argon2id"
:::concept rust "Default choice"
OWASP minimum: 19 MiB of memory, 2 iterations, parallelism 1. RFC 9106 suggests much more when you can afford it: 2 GiB with 1 pass, or 64 MiB with 3 passes, both with 4 lanes.
:::
:::
:::tab "scrypt"
:::concept dist "When Argon2id is not available"
OWASP minimum: N = 2^17, r = 8, p = 1, which is 128 MiB per hash. Memory-hard and older. Fine if your platform ships it and not Argon2.
:::
:::
:::tab "bcrypt"
:::concept micro "Legacy systems"
OWASP says work factor 10 or more. Uses little memory, only reads 72 bytes of input. Keep it if you have it and it is tuned. Do not pick it for something new.
:::
:::
:::tab "PBKDF2"
:::concept perf "When FIPS 140 compliance is required"
OWASP: PBKDF2-HMAC-SHA256 with 600,000 iterations. Not memory-hard, so it is the weakest of the four against GPUs.
:::
:::
:::

:::timeline
2025 | NIST SP 800-63B-4 | Current US digital identity guidance for passwords, published in July. | shield | current
2021 | RFC 9106 | Argon2 gets a specification with recommended parameters. | book
2015 | Argon2 | Wins the Password Hashing Competition. | star
2009 | scrypt | Colin Percival makes memory the expensive part. | chip
1999 | bcrypt | Provos and Mazières give password hashing an adjustable cost. | terminal
1979 | Unix password study | Morris and Thompson write up why crypt is slow and salted. | clock
:::

:::section tuning
:::

## Choosing parameters on your own hardware

Published presets are floors. The right setting is the most expensive one your login path can afford, and only your hardware can tell you what that is.

:::accordion 1 "The method" "four decisions, in this order" blue open
:::decision Fix a time budget
How long may one password check take? OWASP's general rule is under one second. For an interactive login I would aim for 100 to 250 ms, and less if the machine is small and shared.
:::
:::decision Fix the memory
Take the RAM you can spare for logins and divide by the number of hashes you will allow at once. That is your m.
:::
:::decision Raise the passes
Increase t until a hash reaches the budget. If even t = 1 is too slow, lower m.
:::
:::decision Load test
Time one hash, then time many at once. The second number is the one your users feel on a bad day.
:::
:::

Here is the whole calibration program. It depends only on `argon2 = "0.6.0"`.

```rust filename="calibrate.rs"
use argon2::{Algorithm, Argon2, Params, Version};
use std::time::Instant;

/// Median wall time of one Argon2id hash, in milliseconds.
fn median_ms(m_kib: u32, t: u32, p: u32) -> f64 {
    let params = Params::new(m_kib, t, p, None).expect("valid parameters");
    let argon2 = Argon2::new(Algorithm::Argon2id, Version::V0x13, params);
    let mut out = [0u8; 32];
    let mut samples: Vec<f64> = (0..15)
        .map(|_| {
            let start = Instant::now();
            argon2
                .hash_password_into(b"correct horse battery staple", b"0123456789abcdef", &mut out)
                .expect("hashing");
            std::hint::black_box(&out);
            start.elapsed().as_secs_f64() * 1000.0
        })
        .collect();
    samples.sort_by(f64::total_cmp);
    samples[samples.len() / 2]
}

fn main() {
    println!("   m (MiB)  t  p   median ms");
    let presets = [
        (47104, 1, 1), (19456, 2, 1), (12288, 3, 1), (9216, 4, 1), (7168, 5, 1),
        (65536, 3, 4), (2097152, 1, 4),
    ];
    for (m, t, p) in presets {
        println!("{:>10.0} {t:>2} {p:>2} {:>11.1}", f64::from(m) / 1024.0, median_ms(m, t, p));
    }

    // Calibration: for each memory size, the most passes that fit the budget.
    let budget_ms = 250.0;
    println!("\nbudget {budget_ms} ms, p=1");
    for m_mib in [19, 46, 64, 128, 256] {
        let mut best = None;
        for t in 1..=64 {
            let ms = median_ms(m_mib * 1024, t, 1);
            if ms > budget_ms {
                break;
            }
            best = Some((t, ms));
        }
        match best {
            Some((t, ms)) => println!("  m={m_mib:>3} MiB  t={t:<2}  {ms:.0} ms"),
            None => println!("  m={m_mib:>3} MiB  does not fit, even at t=1"),
        }
    }
}
```

Output from a release build with rustc 1.100.1 on a 4 vCPU Intel Xeon cloud VM. Other work was running on the machine, so expect a few percent of noise, more on the large rows.

```text
   m (MiB)  t  p   median ms
        46  1  1        34.8
        19  2  1        15.0
        12  3  1        13.7
         9  4  1        13.5
         7  5  1        12.7
        64  3  4       118.6
      2048  1  4      2352.2

budget 250 ms, p=1
  m= 19 MiB  t=32  242 ms
  m= 46 MiB  t=11  246 ms
  m= 64 MiB  t=6   227 ms
  m=128 MiB  t=2   208 ms
  m=256 MiB  does not fit, even at t=1
```

The first five rows are OWASP's equivalent Argon2id settings. They are offered as trade-offs between memory and time for similar protection, and they do not cost your server the same:

:::now-progress
# Time per hash, relative to the 46 MiB preset
46 MiB, t=1 (34.8 ms) | 100 | acc
19 MiB, t=2 (15.0 ms) | 43 | blue
12 MiB, t=3 (13.7 ms) | 39 | purple
9 MiB, t=4 (13.5 ms) | 39 | blue
7 MiB, t=5 (12.7 ms) | 36 | warn
:::

:::callout warn "Your library may run lanes one after another"
The RustCrypto crate computes lanes sequentially unless you enable its parallel feature. In a separate run with that feature on, 64 MiB with p=4 took 70.6 ms instead of 115.8, and the 2 GiB setting 1.36 s instead of 2.04 s. An attacker parallelises lanes whether you do or not. If your build is sequential, p=1 is the simpler choice.
:::

### One hash is not the load

The same machine, with several threads hashing back to back for four seconds:

:::matrix
| Hashes at once | 19 MiB, t=2: rate | each | 64 MiB, t=3: rate | each |
|---|---|---|---|---|
| 1 | 67 /s | 15 ms | 9.1 /s | 110 ms |
| 2 | 116 /s | 17 ms | 15.6 /s | 128 ms |
| 4 | 224 /s | 18 ms | 28.9 /s | 138 ms |
| 8 | 198 /s | 40 ms | 27.5 /s | 290 ms |
| 32 | 173 /s | 185 ms | 25.4 /s | 1260 ms |
:::

Throughput stops climbing at the core count. Past that point every extra concurrent login adds latency and memory and no work. With 32 hashes in flight the 19 MiB setting held 608 MiB, and the 64 MiB setting held 2 GiB and made each login wait more than a second.

So a login endpoint is an amplifier: a tiny request buys a lot of your CPU and RAM. Bound it.

```rust filename="gate.rs"
use std::sync::Arc;
use std::time::Duration;
use tokio::sync::Semaphore;

/// At most `gate`'s permits hash at once; a caller that waits too long is turned away.
async fn gated<T: Send + 'static>(
    gate: Arc<Semaphore>,
    work: impl FnOnce() -> T + Send + 'static,
) -> Option<T> {
    let permit = tokio::time::timeout(Duration::from_secs(2), gate.acquire_owned())
        .await
        .ok()?
        .ok()?;
    tokio::task::spawn_blocking(move || {
        let _permit = permit; // held until the hash finishes, even if the request is dropped
        work()
    })
    .await
    .ok()
}
```

`spawn_blocking` matters in async code. A 100 ms hash on an async worker thread stalls every other request scheduled there.

:::callout tip "What I would pick"
On a small web server: start at 19 MiB, t=2, p=1, gate it at the core count, and raise m to 46 or 64 MiB if the load test leaves room. On a machine that only does authentication, go much higher. Write the choice down with the measurement that justified it, and repeat the measurement when the hardware changes.
:::

:::section what you store
:::

## The PHC string

You do not need columns for salt, memory and passes. Libraries write one self-describing string. This one is Argon2id over `correct horse battery staple`:

```text
$argon2id$v=19$m=19456,t=2,p=1$A/gTEdifGzqw4EX8u9hrxw$Z92dCl4da3vgkIDj2nffVXoYXYL8zRXgJr7BAdhD/84
```

:::diagram "One stored string, five fields"
<svg viewBox="0 0 640 190" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Anatomy of a PHC string">
<defs><marker id="pwphc-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="8" y="30" width="82" height="40" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="49.0" y="54" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">$argon2id</text>
<path d="M49.0 72 L49.0 98" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwphc-e)"/>
<text x="49.0" y="116" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">algorithm</text>
<text x="49.0" y="134" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="9.5" font-weight="400">which function</text>
<rect x="94" y="30" width="52" height="40" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="120.0" y="54" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">$v=19</text>
<path d="M120.0 72 L120.0 98" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwphc-e)"/>
<text x="120.0" y="116" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">version</text>
<text x="120.0" y="134" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="9.5" font-weight="400">0x13</text>
<rect x="150" y="30" width="130" height="40" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="215.0" y="54" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">$m=19456,t=2,p=1</text>
<path d="M215.0 72 L215.0 98" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwphc-e)"/>
<text x="215.0" y="116" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">cost</text>
<text x="215.0" y="134" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">KiB, passes, lanes</text>
<rect x="284" y="30" width="172" height="40" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="370.0" y="54" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">$A/gTEdifGzqw4EX8u9…</text>
<path d="M370.0 72 L370.0 98" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwphc-e)"/>
<text x="370.0" y="116" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">salt</text>
<text x="370.0" y="134" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">16 bytes, 22 chars</text>
<rect x="460" y="30" width="172" height="40" rx="6" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="546.0" y="54" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">$Z92dCl4da3vgkIDj2…</text>
<path d="M546.0 72 L546.0 98" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwphc-e)"/>
<text x="546.0" y="116" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">hash</text>
<text x="546.0" y="134" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">32 bytes, 43 chars</text>
<text x="320" y="170" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="12" font-weight="400">everything needed to verify, except the password (and the pepper)</text>
</svg>
:::

:::grid
:::gitem Identifier
argon2id, argon2i or argon2d. The verifier picks the function from this.
:::
:::gitem Version
19 is hexadecimal 0x13, the current Argon2 version.
:::
:::gitem Parameters
Memory in KiB, passes, lanes, always in the order m, t, p.
:::
:::gitem Salt
Base64 without padding. 16 bytes become 22 characters.
:::
:::gitem Hash
Base64 without padding. 32 bytes become 43 characters.
:::
:::

Because the cost travels with the hash, you can raise it tomorrow and yesterday's rows still verify: the verifier uses the parameters in the string. Give the column plenty of room, `text` in Postgres, so a longer algorithm never gets cut off.

:::section a second lock
:::

## Peppers

A pepper is a secret key shared by all passwords and kept somewhere the database is not: a secret manager, an HSM, a KMS. If only the table leaks, the attacker cannot test a single guess, because they are missing an input.

:::matrix
| Way to apply it | How | Rotating the key |
|---|---|---|
| Argon2 secret input | RFC 9106 parameter K, passed to the library | Needs each password again |
| HMAC before hashing | hash(HMAC(pepper, password)) | Needs each password again |
| HMAC after hashing | HMAC(pepper, hash) | Needs each password, or layering |
| Encrypt the hash | store encrypt(key, hash) | Decrypt and re-encrypt offline |
:::

NIST says verifiers should add a keyed hashing or encryption step with a key held separately from the hashes, preferably in protected hardware. OWASP calls a pepper defence in depth: it adds nothing if the attacker also gets the key, which is the case when they own the application server.

:::callout warn "A pepper is a key, with a key's problems"
Lose it and nobody can log in. Change it carelessly and nobody can log in. Store a key id next to each hash so that two peppers can be live during a rotation, and back the key up separately from the database.
:::

:::section the traps
:::

## bcrypt's 72-byte limit

bcrypt reads at most 72 bytes. Many implementations silently ignore the rest. PHP:

```php
<?php
$head = str_repeat("a", 72);
$hash = password_hash($head . "-first", PASSWORD_BCRYPT, ['cost' => 10]);
var_dump(password_verify($head . "-second", $hash));
```

On PHP 8.3.6 that prints `bool(true)`. Two different passwords, one login. The Rust `bcrypt` crate 0.19.3 does the same with `hash` and `verify`, and offers `non_truncating_hash` if you want an error instead. It returned an error at 72 bytes and accepted 71, because it counts the terminating zero byte.

Python's `bcrypt` 5.0.0 refuses. Note that the limit is in bytes, so accented letters spend it twice as fast. The same script also shows a second trap, two Unicode spellings of one word:

```python filename="bytes.py"
import unicodedata

import bcrypt

# 1. NFC: the same visible word, two byte strings.
composed, decomposed = "caf\u00e9", "cafe\u0301"
print(composed, decomposed, composed == decomposed)
print(composed.encode().hex(), decomposed.encode().hex())
print(unicodedata.normalize("NFC", decomposed) == composed)

# 2. bcrypt: where 72 bytes falls depends on the encoding, not the character count.
for text in ["a" * 73, "é" * 36, "é" * 37]:
    try:
        bcrypt.hashpw(text.encode(), bcrypt.gensalt(4))
        outcome = "accepted"
    except ValueError as error:
        outcome = f"ValueError: {error}"
    print(len(text), "chars,", len(text.encode()), "bytes ->", outcome)
```

```text
café café False
636166c3a9 63616665cc81
True
73 chars, 73 bytes -> ValueError: password cannot be longer than 72 bytes, truncate manually if necessary (e.g. my_password[:72])
36 chars, 72 bytes -> accepted
37 chars, 74 bytes -> ValueError: password cannot be longer than 72 bytes, truncate manually if necessary (e.g. my_password[:72])
```

The cost factor in bcrypt is a power of two. Measured here with the Rust crate:

:::now-status
cost 10 | 74 ms | the OWASP floor | warn
cost 11 | 137 ms | twice the work | acc
cost 12 | 288 ms | a common choice | acc
cost 13 | 577 ms | slow for a login | purple
cost 14 | 1008 ms | past one second | purple
:::

:::details "Pre-hashing around the limit, and why it is risky"
The tempting fix is to run SHA-256 over the password first and give bcrypt the digest. Two things go wrong.

A raw digest can contain a zero byte, and C-style bcrypt implementations stop reading there.

The second is called password shucking. If the inner hash is a plain, fast, unsalted one, an attacker can take digests leaked from some other site and try them directly against your bcrypt strings. A hit tells them which fast hash to crack offline.

If you must pre-hash, OWASP's construction is bcrypt(base64(HMAC-SHA384(password, pepper)), salt, cost). Base64 removes the zero bytes and gives 64 characters, inside the limit. The keyed HMAC removes the shucking.
:::

## What to accept as a password

NIST SP 800-63B-4 is blunt, and much of it contradicts the forms you have filled in for years.

:::accordion 2 "Length and characters" "what NIST asks for" green open
:::decision At least 15 characters for password-only login
If the password is only one factor among several, the floor may be lower, but never under 8.
:::
:::decision Allow at least 64
Accept spaces, all printing ASCII and Unicode, counting each code point as one character. Never truncate.
:::
:::decision Normalise Unicode before hashing
NFC, so that the two spellings of café above become the same bytes.
:::
:::
:::accordion 3 "Rules to delete" "they push people to worse passwords" amber
:::decision No composition rules
No required capital, digit or symbol. Verifiers shall not impose them.
:::
:::decision No scheduled expiry
Force a change when there is evidence of compromise, not because a quarter ended.
:::
:::decision No hints, no security questions
And allow password managers, autofill and pasting.
:::
:::

Argon2 has no 72-byte problem, but still cap the request body. A kilobyte or a few is generous for a password and keeps someone from posting a hundred megabytes at your login route.

### Breached-password checks

NIST requires new and changed passwords to be compared, whole, against a blocklist of common, expected or compromised values. The Pwned Passwords range API does the compromised part without ever seeing the password: you send the first five hex characters of its SHA-1, receive every suffix with that prefix, and match locally.

```python filename="pwned.py"
import hashlib
import urllib.request


def times_breached(password: str) -> int:
    """How often the password appears in Pwned Passwords. Only 5 hex characters leave this machine."""
    digest = hashlib.sha1(password.encode()).hexdigest().upper()
    prefix, suffix = digest[:5], digest[5:]
    request = urllib.request.Request(
        f"https://api.pwnedpasswords.com/range/{prefix}",
        headers={"Add-Padding": "true", "User-Agent": "password-check-example"},
    )
    with urllib.request.urlopen(request, timeout=3) as response:
        for line in response.read().decode().splitlines():
            candidate, count = line.split(":")
            if candidate == suffix:
                return int(count)
    return 0


if __name__ == "__main__":
    for password in ["password", "correct horse battery staple"]:
        print(repr(password), times_breached(password))
```

```text
'password' 52373976
'correct horse battery staple' 391
```

The famous passphrase from the comic is in the breach corpus hundreds of times. Once a phrase is well known, it is just another dictionary word.

:::callout info "Two details"
The Add-Padding header makes every response a similar size, so someone watching the encrypted traffic learns less about your prefix. Padding rows have a count of 0. And decide what happens when the service is down: I would keep a small local list of the worst passwords and accept the rest, rather than stop all sign-ups.
:::

:::section at the door
:::

## Comparing without leaking

A naive comparison returns at the first differing byte, so how long it takes says how much matched.

```rust filename="compare.rs"
use subtle::ConstantTimeEq;

fn leaky_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    for (x, y) in a.iter().zip(b) {
        if x != y {
            return false; // returns sooner the earlier the first difference is
        }
    }
    true
}

fn steady_eq(a: &[u8], b: &[u8]) -> bool {
    a.ct_eq(b).into()
}
```

For password hashes, use the library's verify function. RustCrypto's compares the output in constant time. Reach for `subtle` when you compare secrets yourself, such as an HMAC tag.

The bigger timing leak is usually elsewhere. If an unknown username returns after one indexed query and a known one returns after a full Argon2 run, anyone with a stopwatch can list your accounts. Verify against a dummy hash when the user does not exist, give the same message for both, and check your sign-up and reset forms for the same tell.

:::quote
The fastest path through a login function is a fact about your user table.
:::

:::details "Reset tokens are the exception that proves the rule"
A password reset token you generate from 32 random bytes cannot be guessed from any list, so it does not need a slow hash. Store its SHA-256, look it up by that digest, expire it quickly and allow one use. Slow hashing exists to make up for the low entropy of things humans choose.
:::

## Rate limiting

Everything so far is about a leaked table. Guessing against your live login form is stopped by counting.

NIST caps consecutive failed attempts on one account's authenticator at 100, after which it is disabled. It allows increasing waits and bot challenges before that, and says a successful login should clear the count.

The trap is checking first and counting after: fifty parallel requests all read "zero failures" and all get a guess. Claim the attempt before checking, in one statement.

```sql filename="throttle.sql"
create table login_throttle (
    account     text primary key,  -- the name as submitted, whether or not it exists
    failures    int not null,
    retry_after timestamptz not null
);

-- Run BEFORE checking the password. No row returned means: refuse, do not hash.
prepare claim (text) as
insert into login_throttle as t (account, failures, retry_after)
values ($1, 1, now())
on conflict (account) do update
set failures    = t.failures + 1,
    retry_after = now() + make_interval(secs =>
        case when t.failures < 5 then 0
             else least(power(2, t.failures - 5), 3600) end)
where t.failures < 100 and t.retry_after <= now()
returning failures;
```

After a successful login, delete the row. I fired 50 `psql` sessions at one account on Postgres 16:

```text
granted: 7 values: 1 2 3 4 5 6 7
```

Six claims go through with no wait, and the seventh got in because the burst took longer than the one-second delay on a busy VM. The other 43 got no row. The waits then double up to an hour, so reaching 100 attempts takes about 83 hours.

:::mermaid
flowchart TD
  A["POST /login"] --> B{"claim an attempt"}
  B -->|no row| R["refuse, no hashing"]
  B -->|claimed| C{"account exists?"}
  C -->|no| D["verify against dummy hash"]
  C -->|yes| E["verify by scheme column"]
  D --> F["same generic error"]
  E -->|wrong| F
  E -->|right| G["clear the throttle row"]
  G --> H{"parameters current?"}
  H -->|no| I["rehash and compare-and-swap"]
  H -->|yes| J["start session"]
  I --> J
:::

:::callout note "Lockout cuts both ways"
Anyone who knows a username can burn its attempts and keep the owner out. Add a per-source limit (which also catches one password sprayed over many accounts), a bot challenge, and a recovery path, and expire old rows so random usernames cannot fill the table.
:::

:::section moving on
:::

## Rehash on login, and migrating a legacy table

Say you inherit a table of `sha1(salt || password)`. You cannot convert those to Argon2id of the password, because you do not have the passwords. You can do two things that add up to the same result: wrap every old digest tonight, and replace the wrapper with a direct hash as each person next signs in.

:::diagram-sequence
:::step "Add a scheme column that defaults to the old scheme. Nothing is read differently yet."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Migration, step 1">
<defs><marker id="pwm1-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="10" y="24" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">the starting point: one fast hash per row</text>
<rect x="10" y="40" width="90" height="32" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="55.0" y="61" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">username</text>
<rect x="100" y="40" width="190" height="32" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="195.0" y="61" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">scheme</text>
<rect x="290" y="40" width="340" height="32" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="460.0" y="61" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">password_hash holds</text>
<rect x="10" y="72" width="90" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="55.0" y="99" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="400">asha</text>
<rect x="100" y="72" width="190" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="195.0" y="99" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="400">sha1</text>
<rect x="290" y="72" width="340" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="460.0" y="99" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="400">sha1(salt + pw)</text>
<rect x="10" y="116" width="90" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="55.0" y="143" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="400">bo</text>
<rect x="100" y="116" width="190" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="195.0" y="143" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="400">sha1</text>
<rect x="290" y="116" width="340" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="460.0" y="143" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="400">sha1(salt + pw)</text>
<rect x="10" y="160" width="90" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="55.0" y="187" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="400">chen</text>
<rect x="100" y="160" width="190" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="195.0" y="187" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="400">sha1</text>
<rect x="290" y="160" width="340" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="460.0" y="187" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="400">sha1(salt + pw)</text>
<rect x="10" y="220" width="112" height="30" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="66" y="239" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="600">add column</text>
<path d="M123 235 L135 235" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwm1-e)"/>
<rect x="136" y="220" width="112" height="30" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="192" y="239" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">deploy readers</text>
<path d="M249 235 L261 235" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwm1-e)"/>
<rect x="262" y="220" width="112" height="30" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="318" y="239" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">wrap</text>
<path d="M375 235 L387 235" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwm1-e)"/>
<rect x="388" y="220" width="112" height="30" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="444" y="239" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">rehash at login</text>
<path d="M501 235 L513 235" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwm1-e)"/>
<rect x="514" y="220" width="112" height="30" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="570" y="239" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">expire</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 306" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Migration, step 1">
<defs><marker id="pwm1-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="18" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">the starting point: one fast hash per row</text>
<rect x="4" y="34" width="48" height="32" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="28" y="55.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">user</text>
<rect x="52" y="34" width="116" height="32" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="110" y="55.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">scheme</text>
<rect x="168" y="34" width="200" height="32" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="268" y="55.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">password_hash holds</text>
<rect x="4" y="66" width="48" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="28" y="93.3" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">asha</text>
<rect x="52" y="66" width="116" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="110" y="93.3" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">sha1</text>
<rect x="168" y="66" width="200" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="268" y="93.3" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">sha1(salt + pw)</text>
<rect x="4" y="110" width="48" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="28" y="137.4" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">bo</text>
<rect x="52" y="110" width="116" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="110" y="137.4" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">sha1</text>
<rect x="168" y="110" width="200" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="268" y="137.4" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">sha1(salt + pw)</text>
<rect x="4" y="154" width="48" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="28" y="181.4" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">chen</text>
<rect x="52" y="154" width="116" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="110" y="181.4" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">sha1</text>
<rect x="168" y="154" width="200" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="268" y="181.4" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">sha1(salt + pw)</text>
<rect x="4" y="214" width="106" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="57" y="234.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">add column</text>
<path d="M111 230 L120 230" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwm1-e)" />
<rect x="121" y="214" width="124" height="32" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="183" y="234.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">deploy readers</text>
<path d="M246 230 L255 230" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwm1-e)" />
<rect x="256" y="214" width="112" height="32" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="312" y="234.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">wrap</text>
<path d="M311 247 L311 262" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwm1-e)" />
<rect x="234" y="264" width="134" height="32" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="301" y="284.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">rehash at login</text>
<path d="M233 280 L220 280" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwm1-e)" />
<rect x="104" y="264" width="114" height="32" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="161" y="284.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">expire</text>
</svg>
:::
:::step "Deploy the code that can read the old rows and the new ones before you change a single row. New accounts are written as argon2id."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Migration, step 2">
<defs><marker id="pwm2-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="10" y="24" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">new code understands all three schemes</text>
<rect x="10" y="40" width="90" height="32" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="55.0" y="61" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">username</text>
<rect x="100" y="40" width="190" height="32" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="195.0" y="61" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">scheme</text>
<rect x="290" y="40" width="340" height="32" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="460.0" y="61" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">password_hash holds</text>
<rect x="10" y="72" width="90" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="55.0" y="99" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">asha</text>
<rect x="100" y="72" width="190" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="195.0" y="99" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">sha1</text>
<rect x="290" y="72" width="340" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="460.0" y="99" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">sha1(salt + pw)</text>
<rect x="10" y="116" width="90" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="55.0" y="143" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">bo</text>
<rect x="100" y="116" width="190" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="195.0" y="143" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">sha1</text>
<rect x="290" y="116" width="340" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="460.0" y="143" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">sha1(salt + pw)</text>
<rect x="10" y="160" width="90" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="55.0" y="187" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">chen</text>
<rect x="100" y="160" width="190" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="195.0" y="187" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">sha1</text>
<rect x="290" y="160" width="340" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="460.0" y="187" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">sha1(salt + pw)</text>
<rect x="10" y="220" width="112" height="30" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="66" y="239" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">add column</text>
<path d="M123 235 L135 235" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#pwm2-e)"/>
<rect x="136" y="220" width="112" height="30" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="192" y="239" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="600">deploy readers</text>
<path d="M249 235 L261 235" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwm2-e)"/>
<rect x="262" y="220" width="112" height="30" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="318" y="239" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">wrap</text>
<path d="M375 235 L387 235" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwm2-e)"/>
<rect x="388" y="220" width="112" height="30" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="444" y="239" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">rehash at login</text>
<path d="M501 235 L513 235" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwm2-e)"/>
<rect x="514" y="220" width="112" height="30" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="570" y="239" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">expire</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 306" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Migration, step 2">
<defs><marker id="pwm2-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="18" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">new code understands all three schemes</text>
<rect x="4" y="34" width="48" height="32" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="28" y="55.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">user</text>
<rect x="52" y="34" width="116" height="32" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="110" y="55.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">scheme</text>
<rect x="168" y="34" width="200" height="32" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="268" y="55.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">password_hash holds</text>
<rect x="4" y="66" width="48" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="28" y="93.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">asha</text>
<rect x="52" y="66" width="116" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="110" y="93.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">sha1</text>
<rect x="168" y="66" width="200" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="268" y="93.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">sha1(salt + pw)</text>
<rect x="4" y="110" width="48" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="28" y="137.4" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">bo</text>
<rect x="52" y="110" width="116" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="110" y="137.4" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">sha1</text>
<rect x="168" y="110" width="200" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="268" y="137.4" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">sha1(salt + pw)</text>
<rect x="4" y="154" width="48" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="28" y="181.4" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">chen</text>
<rect x="52" y="154" width="116" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="110" y="181.4" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">sha1</text>
<rect x="168" y="154" width="200" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="268" y="181.4" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">sha1(salt + pw)</text>
<rect x="4" y="214" width="106" height="32" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="57" y="234.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">add column</text>
<path d="M111 230 L120 230" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#pwm2-e)" />
<rect x="121" y="214" width="124" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="183" y="234.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">deploy readers</text>
<path d="M246 230 L255 230" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwm2-e)" />
<rect x="256" y="214" width="112" height="32" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="312" y="234.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">wrap</text>
<path d="M311 247 L311 262" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwm2-e)" />
<rect x="234" y="264" width="134" height="32" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="301" y="284.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">rehash at login</text>
<path d="M233 280 L220 280" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwm2-e)" />
<rect x="104" y="264" width="114" height="32" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="161" y="284.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">expire</text>
</svg>
:::
:::step "Feed each old digest into Argon2id and overwrite it. The fast hashes are gone from the live table the same night."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Migration, step 3">
<defs><marker id="pwm3-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="10" y="24" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">batch job: no user has to do anything</text>
<rect x="10" y="40" width="90" height="32" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="55.0" y="61" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">username</text>
<rect x="100" y="40" width="190" height="32" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="195.0" y="61" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">scheme</text>
<rect x="290" y="40" width="340" height="32" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="460.0" y="61" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">password_hash holds</text>
<rect x="10" y="72" width="90" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="55.0" y="99" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="400">asha</text>
<rect x="100" y="72" width="190" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="195.0" y="99" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="400">argon2id+sha1</text>
<rect x="290" y="72" width="340" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="460.0" y="99" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="400">argon2id(sha1(salt + pw))</text>
<rect x="10" y="116" width="90" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="55.0" y="143" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="400">bo</text>
<rect x="100" y="116" width="190" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="195.0" y="143" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="400">argon2id+sha1</text>
<rect x="290" y="116" width="340" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="460.0" y="143" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="400">argon2id(sha1(salt + pw))</text>
<rect x="10" y="160" width="90" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="55.0" y="187" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="400">chen</text>
<rect x="100" y="160" width="190" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="195.0" y="187" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="400">argon2id+sha1</text>
<rect x="290" y="160" width="340" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="460.0" y="187" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="400">argon2id(sha1(salt + pw))</text>
<rect x="10" y="220" width="112" height="30" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="66" y="239" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">add column</text>
<path d="M123 235 L135 235" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#pwm3-e)"/>
<rect x="136" y="220" width="112" height="30" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="192" y="239" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">deploy readers</text>
<path d="M249 235 L261 235" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#pwm3-e)"/>
<rect x="262" y="220" width="112" height="30" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="318" y="239" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="600">wrap</text>
<path d="M375 235 L387 235" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwm3-e)"/>
<rect x="388" y="220" width="112" height="30" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="444" y="239" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">rehash at login</text>
<path d="M501 235 L513 235" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwm3-e)"/>
<rect x="514" y="220" width="112" height="30" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="570" y="239" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">expire</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 306" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Migration, step 3">
<defs><marker id="pwm3-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="18" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">batch job: no user has to do anything</text>
<rect x="4" y="34" width="48" height="32" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="28" y="55.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">user</text>
<rect x="52" y="34" width="116" height="32" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="110" y="55.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">scheme</text>
<rect x="168" y="34" width="200" height="32" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="268" y="55.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">password_hash holds</text>
<rect x="4" y="66" width="48" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="28" y="93.3" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">asha</text>
<rect x="52" y="66" width="116" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="110" y="93.3" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">argon2id+sha1</text>
<rect x="168" y="66" width="200" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="268" y="93.3" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">argon2id(sha1(salt + pw))</text>
<rect x="4" y="110" width="48" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="28" y="137.4" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">bo</text>
<rect x="52" y="110" width="116" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="110" y="137.4" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">argon2id+sha1</text>
<rect x="168" y="110" width="200" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="268" y="137.4" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">argon2id(sha1(salt + pw))</text>
<rect x="4" y="154" width="48" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="28" y="181.4" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">chen</text>
<rect x="52" y="154" width="116" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="110" y="181.4" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">argon2id+sha1</text>
<rect x="168" y="154" width="200" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="268" y="181.4" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">argon2id(sha1(salt + pw))</text>
<rect x="4" y="214" width="106" height="32" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="57" y="234.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">add column</text>
<path d="M111 230 L120 230" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#pwm3-e)" />
<rect x="121" y="214" width="124" height="32" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="183" y="234.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">deploy readers</text>
<path d="M246 230 L255 230" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#pwm3-e)" />
<rect x="256" y="214" width="112" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="312" y="234.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">wrap</text>
<path d="M311 247 L311 262" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwm3-e)" />
<rect x="234" y="264" width="134" height="32" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="301" y="284.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">rehash at login</text>
<path d="M233 280 L220 280" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwm3-e)" />
<rect x="104" y="264" width="114" height="32" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="161" y="284.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">expire</text>
</svg>
:::
:::step "The server computes the old SHA-1 from the password, then verifies that digest against the Argon2id string."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Migration, step 4">
<defs><marker id="pwm4-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="10" y="24" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">asha signs in with the usual password</text>
<rect x="10" y="40" width="90" height="32" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="55.0" y="61" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">username</text>
<rect x="100" y="40" width="190" height="32" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="195.0" y="61" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">scheme</text>
<rect x="290" y="40" width="340" height="32" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="460.0" y="61" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">password_hash holds</text>
<rect x="10" y="72" width="90" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="55.0" y="99" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="400">asha</text>
<rect x="100" y="72" width="190" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="195.0" y="99" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="400">argon2id+sha1</text>
<rect x="290" y="72" width="340" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="460.0" y="99" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="400">argon2id(sha1(salt + pw))</text>
<rect x="10" y="116" width="90" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="55.0" y="143" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">bo</text>
<rect x="100" y="116" width="190" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="195.0" y="143" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">argon2id+sha1</text>
<rect x="290" y="116" width="340" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="460.0" y="143" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">argon2id(sha1(salt + pw))</text>
<rect x="10" y="160" width="90" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="55.0" y="187" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">chen</text>
<rect x="100" y="160" width="190" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="195.0" y="187" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">argon2id+sha1</text>
<rect x="290" y="160" width="340" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="460.0" y="187" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">argon2id(sha1(salt + pw))</text>
<rect x="10" y="220" width="112" height="30" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="66" y="239" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">add column</text>
<path d="M123 235 L135 235" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#pwm4-e)"/>
<rect x="136" y="220" width="112" height="30" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="192" y="239" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">deploy readers</text>
<path d="M249 235 L261 235" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#pwm4-e)"/>
<rect x="262" y="220" width="112" height="30" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="318" y="239" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">wrap</text>
<path d="M375 235 L387 235" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#pwm4-e)"/>
<rect x="388" y="220" width="112" height="30" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="444" y="239" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="600">rehash at login</text>
<path d="M501 235 L513 235" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwm4-e)"/>
<rect x="514" y="220" width="112" height="30" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="570" y="239" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">expire</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 306" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Migration, step 4">
<defs><marker id="pwm4-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="18" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">asha signs in with the usual password</text>
<rect x="4" y="34" width="48" height="32" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="28" y="55.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">user</text>
<rect x="52" y="34" width="116" height="32" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="110" y="55.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">scheme</text>
<rect x="168" y="34" width="200" height="32" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="268" y="55.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">password_hash holds</text>
<rect x="4" y="66" width="48" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="28" y="93.3" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">asha</text>
<rect x="52" y="66" width="116" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="110" y="93.3" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">argon2id+sha1</text>
<rect x="168" y="66" width="200" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="268" y="93.3" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">argon2id(sha1(salt + pw))</text>
<rect x="4" y="110" width="48" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="28" y="137.4" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">bo</text>
<rect x="52" y="110" width="116" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="110" y="137.4" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">argon2id+sha1</text>
<rect x="168" y="110" width="200" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="268" y="137.4" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">argon2id(sha1(salt + pw))</text>
<rect x="4" y="154" width="48" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="28" y="181.4" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">chen</text>
<rect x="52" y="154" width="116" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="110" y="181.4" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">argon2id+sha1</text>
<rect x="168" y="154" width="200" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="268" y="181.4" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">argon2id(sha1(salt + pw))</text>
<rect x="4" y="214" width="106" height="32" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="57" y="234.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">add column</text>
<path d="M111 230 L120 230" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#pwm4-e)" />
<rect x="121" y="214" width="124" height="32" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="183" y="234.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">deploy readers</text>
<path d="M246 230 L255 230" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#pwm4-e)" />
<rect x="256" y="214" width="112" height="32" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="312" y="234.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">wrap</text>
<path d="M311 247 L311 262" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#pwm4-e)" />
<rect x="234" y="264" width="134" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="301" y="284.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">rehash at login</text>
<path d="M233 280 L220 280" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwm4-e)" />
<rect x="104" y="264" width="114" height="32" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="161" y="284.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">expire</text>
</svg>
:::
:::step "Verification passed, so hash the password directly and drop the legacy salt. The next login takes the short path."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Migration, step 5">
<defs><marker id="pwm5-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="10" y="24" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">the one moment you hold the plaintext</text>
<rect x="10" y="40" width="90" height="32" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="55.0" y="61" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">username</text>
<rect x="100" y="40" width="190" height="32" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="195.0" y="61" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">scheme</text>
<rect x="290" y="40" width="340" height="32" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="460.0" y="61" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">password_hash holds</text>
<rect x="10" y="72" width="90" height="44" rx="0" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="55.0" y="99" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="400">asha</text>
<rect x="100" y="72" width="190" height="44" rx="0" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="195.0" y="99" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="400">argon2id</text>
<rect x="290" y="72" width="340" height="44" rx="0" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="460.0" y="99" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="400">argon2id(pw)</text>
<rect x="10" y="116" width="90" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="55.0" y="143" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">bo</text>
<rect x="100" y="116" width="190" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="195.0" y="143" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">argon2id+sha1</text>
<rect x="290" y="116" width="340" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="460.0" y="143" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">argon2id(sha1(salt + pw))</text>
<rect x="10" y="160" width="90" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="55.0" y="187" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">chen</text>
<rect x="100" y="160" width="190" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="195.0" y="187" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">argon2id+sha1</text>
<rect x="290" y="160" width="340" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="460.0" y="187" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">argon2id(sha1(salt + pw))</text>
<rect x="10" y="220" width="112" height="30" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="66" y="239" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">add column</text>
<path d="M123 235 L135 235" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#pwm5-e)"/>
<rect x="136" y="220" width="112" height="30" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="192" y="239" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">deploy readers</text>
<path d="M249 235 L261 235" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#pwm5-e)"/>
<rect x="262" y="220" width="112" height="30" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="318" y="239" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">wrap</text>
<path d="M375 235 L387 235" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#pwm5-e)"/>
<rect x="388" y="220" width="112" height="30" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="444" y="239" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="600">rehash at login</text>
<path d="M501 235 L513 235" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwm5-e)"/>
<rect x="514" y="220" width="112" height="30" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="570" y="239" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">expire</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 306" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Migration, step 5">
<defs><marker id="pwm5-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="18" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">the one moment you hold the plaintext</text>
<rect x="4" y="34" width="48" height="32" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="28" y="55.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">user</text>
<rect x="52" y="34" width="116" height="32" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="110" y="55.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">scheme</text>
<rect x="168" y="34" width="200" height="32" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="268" y="55.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">password_hash holds</text>
<rect x="4" y="66" width="48" height="44" rx="0" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="28" y="93.3" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">asha</text>
<rect x="52" y="66" width="116" height="44" rx="0" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="110" y="93.3" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">argon2id</text>
<rect x="168" y="66" width="200" height="44" rx="0" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="268" y="93.3" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="400">argon2id(pw)</text>
<rect x="4" y="110" width="48" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="28" y="137.4" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">bo</text>
<rect x="52" y="110" width="116" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="110" y="137.4" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">argon2id+sha1</text>
<rect x="168" y="110" width="200" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="268" y="137.4" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">argon2id(sha1(salt + pw))</text>
<rect x="4" y="154" width="48" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="28" y="181.4" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">chen</text>
<rect x="52" y="154" width="116" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="110" y="181.4" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">argon2id+sha1</text>
<rect x="168" y="154" width="200" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="268" y="181.4" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">argon2id(sha1(salt + pw))</text>
<rect x="4" y="214" width="106" height="32" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="57" y="234.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">add column</text>
<path d="M111 230 L120 230" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#pwm5-e)" />
<rect x="121" y="214" width="124" height="32" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="183" y="234.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">deploy readers</text>
<path d="M246 230 L255 230" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#pwm5-e)" />
<rect x="256" y="214" width="112" height="32" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="312" y="234.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">wrap</text>
<path d="M311 247 L311 262" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#pwm5-e)" />
<rect x="234" y="264" width="134" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="301" y="284.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">rehash at login</text>
<path d="M233 280 L220 280" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#pwm5-e)" />
<rect x="104" y="264" width="114" height="32" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="161" y="284.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">expire</text>
</svg>
:::
:::step "Accounts that never came back get a forced reset, and the code that knows about SHA-1 is deleted."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Migration, step 6">
<defs><marker id="pwm6-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<text x="10" y="24" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">months later: close the old path</text>
<rect x="10" y="40" width="90" height="32" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="55.0" y="61" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">username</text>
<rect x="100" y="40" width="190" height="32" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="195.0" y="61" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">scheme</text>
<rect x="290" y="40" width="340" height="32" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="460.0" y="61" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">password_hash holds</text>
<rect x="10" y="72" width="90" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="55.0" y="99" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">asha</text>
<rect x="100" y="72" width="190" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="195.0" y="99" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">argon2id</text>
<rect x="290" y="72" width="340" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="460.0" y="99" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">argon2id(pw)</text>
<rect x="10" y="116" width="90" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="55.0" y="143" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">bo</text>
<rect x="100" y="116" width="190" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="195.0" y="143" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">argon2id</text>
<rect x="290" y="116" width="340" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="460.0" y="143" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="400">argon2id(pw)</text>
<rect x="10" y="160" width="90" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="55.0" y="187" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="400">chen</text>
<rect x="100" y="160" width="190" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="195.0" y="187" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="400">reset</text>
<rect x="290" y="160" width="340" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="460.0" y="187" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="400">nothing: must reset</text>
<rect x="10" y="220" width="112" height="30" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="66" y="239" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">add column</text>
<path d="M123 235 L135 235" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#pwm6-e)"/>
<rect x="136" y="220" width="112" height="30" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="192" y="239" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">deploy readers</text>
<path d="M249 235 L261 235" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#pwm6-e)"/>
<rect x="262" y="220" width="112" height="30" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="318" y="239" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">wrap</text>
<path d="M375 235 L387 235" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#pwm6-e)"/>
<rect x="388" y="220" width="112" height="30" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2"/>
<text x="444" y="239" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">rehash at login</text>
<path d="M501 235 L513 235" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#pwm6-e)"/>
<rect x="514" y="220" width="112" height="30" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="570" y="239" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="10.5" font-weight="600">expire</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 306" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Migration, step 6">
<defs><marker id="pwm6-e" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<text x="4" y="18" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">months later: close the old path</text>
<rect x="4" y="34" width="48" height="32" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="28" y="55.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">user</text>
<rect x="52" y="34" width="116" height="32" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="110" y="55.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">scheme</text>
<rect x="168" y="34" width="200" height="32" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="268" y="55.7" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">password_hash holds</text>
<rect x="4" y="66" width="48" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="28" y="93.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">asha</text>
<rect x="52" y="66" width="116" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="110" y="93.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">argon2id</text>
<rect x="168" y="66" width="200" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="268" y="93.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">argon2id(pw)</text>
<rect x="4" y="110" width="48" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="28" y="137.4" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">bo</text>
<rect x="52" y="110" width="116" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="110" y="137.4" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">argon2id</text>
<rect x="168" y="110" width="200" height="44" rx="0" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="268" y="137.4" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">argon2id(pw)</text>
<rect x="4" y="154" width="48" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="28" y="181.4" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">chen</text>
<rect x="52" y="154" width="116" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="110" y="181.4" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">reset</text>
<rect x="168" y="154" width="200" height="44" rx="0" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="268" y="181.4" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="400">nothing: must reset</text>
<rect x="4" y="214" width="106" height="32" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="57" y="234.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">add column</text>
<path d="M111 230 L120 230" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#pwm6-e)" />
<rect x="121" y="214" width="124" height="32" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="183" y="234.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">deploy readers</text>
<path d="M246 230 L255 230" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#pwm6-e)" />
<rect x="256" y="214" width="112" height="32" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="312" y="234.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">wrap</text>
<path d="M311 247 L311 262" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#pwm6-e)" />
<rect x="234" y="264" width="134" height="32" rx="8" fill="none" stroke="var(--line)" stroke-width="1.2" />
<text x="301" y="284.5" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">rehash at login</text>
<path d="M233 280 L220 280" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#pwm6-e)" />
<rect x="104" y="264" width="114" height="32" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="161" y="284.5" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">expire</text>
</svg>
:::
:::

The program below does all of it against a real Postgres: creates a legacy table, wraps it, signs a user in, upgrades that row, and times the unknown-user path. Dependencies are `argon2 = "0.6.0"`, `postgres = "0.19"` and `sha1 = "0.11"`.

:::details "The full program: wrap, verify, rehash, dummy hash, pepper"
```rust filename="main.rs"
use argon2::password_hash::phc::PasswordHash;
use argon2::password_hash::{PasswordHasher, PasswordVerifier};
use argon2::{Algorithm, Argon2, Params, Version};
use postgres::{Client, NoTls};
use sha1::{Digest, Sha1};
use std::time::Instant;

const M_KIB: u32 = 19 * 1024;
const T: u32 = 2;
const P: u32 = 1;

struct Passwords {
    pepper: Vec<u8>,
    /// Verified when the account does not exist, so both answers cost the same.
    dummy: String,
}

impl Passwords {
    fn new(pepper: &[u8]) -> Self {
        let mut this = Self { pepper: pepper.to_vec(), dummy: String::new() };
        this.dummy = this.hash("no account has this password");
        this
    }

    fn argon2(&self) -> Argon2<'_> {
        let params = Params::new(M_KIB, T, P, None).expect("valid parameters");
        Argon2::new_with_secret(&self.pepper, Algorithm::Argon2id, Version::V0x13, params)
            .expect("pepper length")
    }

    fn hash(&self, password: &str) -> String {
        self.argon2().hash_password(password.as_bytes()).expect("hashing").to_string()
    }

    fn verify(&self, password: &str, stored: &str) -> bool {
        PasswordHash::new(stored)
            .is_ok_and(|parsed| self.argon2().verify_password(password.as_bytes(), &parsed).is_ok())
    }

    /// True when a stored string was made with today's algorithm, version and cost.
    fn is_current(&self, stored: &str) -> bool {
        PasswordHash::new(stored).is_ok_and(|hash| {
            hash.algorithm.as_str() == "argon2id"
                && hash.version == Some(19)
                && Params::try_from(&hash)
                    .is_ok_and(|p| (p.m_cost(), p.t_cost(), p.p_cost()) == (M_KIB, T, P))
        })
    }
}

/// The old application's scheme: hex(SHA-1(salt || password)).
fn legacy_digest(salt: &str, password: &str) -> String {
    Sha1::new()
        .chain_update(salt)
        .chain_update(password)
        .finalize()
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

/// Offline step: every legacy digest becomes the *input* of Argon2id. No user has to log in.
fn wrap_legacy_rows(db: &mut Client, passwords: &Passwords) -> Result<u64, postgres::Error> {
    let rows = db.query("select id, password_hash from users where scheme = 'sha1'", &[])?;
    let mut wrapped = 0;
    for row in rows {
        let (id, digest): (i32, String) = (row.get(0), row.get(1));
        wrapped += db.execute(
            "update users set password_hash = $1, scheme = 'argon2id+sha1'
             where id = $2 and password_hash = $3",
            &[&passwords.hash(&digest), &id, &digest],
        )?;
    }
    Ok(wrapped)
}

fn login(
    db: &mut Client,
    passwords: &Passwords,
    username: &str,
    password: &str,
) -> Result<bool, postgres::Error> {
    let Some(row) = db.query_opt(
        "select id, scheme, password_hash, legacy_salt from users where username = $1",
        &[&username],
    )?
    else {
        passwords.verify(password, &passwords.dummy);
        return Ok(false);
    };
    let (id, scheme, stored): (i32, String, String) = (row.get(0), row.get(1), row.get(2));
    let salt: Option<String> = row.get(3);

    // The scheme column picks exactly one path. Never try the others as a fallback.
    let ok = match scheme.as_str() {
        "argon2id" => passwords.verify(password, &stored),
        "argon2id+sha1" => {
            let digest = legacy_digest(salt.as_deref().unwrap_or(""), password);
            passwords.verify(&digest, &stored)
        }
        _ => false,
    };

    if ok && (scheme != "argon2id" || !passwords.is_current(&stored)) {
        // Compare-and-swap: a password change that landed in between wins.
        db.execute(
            "update users set password_hash = $1, scheme = 'argon2id', legacy_salt = null
             where id = $2 and password_hash = $3",
            &[&passwords.hash(password), &id, &stored],
        )?;
    }
    Ok(ok)
}

fn show(db: &mut Client, label: &str) -> Result<(), postgres::Error> {
    println!("-- {label}");
    for row in db.query("select username, scheme, password_hash from users order by id", &[])? {
        let (name, scheme, hash): (String, String, String) = (row.get(0), row.get(1), row.get(2));
        println!("{name:<6} {scheme:<14} {}...", &hash[..34]);
    }
    Ok(())
}

fn main() -> Result<(), postgres::Error> {
    let url = "host=localhost user=postgres password=postgres dbname=genuine_scratch";
    let mut db = Client::connect(url, NoTls)?;
    db.batch_execute(
        "create schema if not exists password_article;
         set search_path = password_article;
         create temporary table users (
             id int primary key, username text unique not null,
             scheme text not null, password_hash text not null, legacy_salt text
         );",
    )?;
    // In production this comes from a secret manager, never from the source or the database.
    let passwords = Passwords::new(b"example pepper, not a real secret");

    for (id, name, salt, password) in
        [(1, "asha", "x9f2", "tulip-harbor-92-quietly"), (2, "bo", "77ac", "hunter2")]
    {
        db.execute(
            "insert into users values ($1, $2, 'sha1', $3, $4)",
            &[&id, &name, &legacy_digest(salt, password), &salt],
        )?;
    }
    show(&mut db, "legacy table")?;

    println!("wrapped {} rows", wrap_legacy_rows(&mut db, &passwords)?);
    show(&mut db, "after wrapping")?;

    let stolen: String = legacy_digest("x9f2", "tulip-harbor-92-quietly");
    println!("login with the old digest as password: {}", login(&mut db, &passwords, "asha", &stolen)?);
    println!("wrong password: {}", login(&mut db, &passwords, "asha", "tulip")?);
    println!("right password: {}", login(&mut db, &passwords, "asha", "tulip-harbor-92-quietly")?);
    show(&mut db, "after asha signs in")?;
    println!("again, now direct: {}", login(&mut db, &passwords, "asha", "tulip-harbor-92-quietly")?);

    for (label, user) in [("known user, wrong password", "asha"), ("unknown user", "nobody")] {
        let start = Instant::now();
        for _ in 0..20 {
            login(&mut db, &passwords, user, "wrong")?;
        }
        println!("{label}: {:.1} ms", start.elapsed().as_secs_f64() * 1000.0 / 20.0);
    }
    Ok(())
}
```
:::

The output:

```text
-- legacy table
asha   sha1           706b5d51363fb0082077fd35458855cc09...
bo     sha1           4cfb0a90c5f3455b7db29c878c4a7bb692...
wrapped 2 rows
-- after wrapping
asha   argon2id+sha1  $argon2id$v=19$m=19456,t=2,p=1$XZT...
bo     argon2id+sha1  $argon2id$v=19$m=19456,t=2,p=1$vNu...
login with the old digest as password: false
wrong password: false
right password: true
-- after asha signs in
asha   argon2id       $argon2id$v=19$m=19456,t=2,p=1$wZj...
bo     argon2id+sha1  $argon2id$v=19$m=19456,t=2,p=1$vNu...
again, now direct: true
known user, wrong password: 17.2 ms
unknown user: 17.4 ms
```

Four lines in that program carry most of the safety.

:::icon-cards accent
shield | One scheme, one path | The scheme column chooses the verifier. No fallback chain, so a stolen SHA-1 digest is not accepted as a password.
clock | Compare-and-swap | The update names the old hash, so a password change that lands in between is not overwritten.
chip | Same cost for strangers | The dummy hash is made with today's parameters, so unknown users cost about what known users cost.
flag | Rehash on success only | A login is the one moment you hold the password. Use it to move the row to current settings.
:::

The same `is_current` check handles the ordinary case. When you raise m next year, rows upgrade themselves as people sign in. Rows of people who never return stay at the old setting, so decide how long you will carry them. OWASP's other option for stale accounts is to expire the hash and require a reset.

:::callout success "Order of operations"
Add the column. Ship code that reads old and new. Only then run the batch job. Running the job first locks out everyone until the deploy catches up. Rehearse on a copy, and remember that older backups still hold the fast hashes.
:::

Budget the batch job too. One wrap is one Argon2id hash, so at about 15 ms each on one core, a million rows is a little over four hours. Give it fewer threads than you have cores if the same machine is serving logins.

:::section wrap-up
:::

## What I would do

:::stack
Argon2id, 19 MiB or more | the hash, tuned by measurement
16 random bytes of salt | generated by the library
a pepper in a secret manager | if you can run a key properly
a semaphore around hashing | so logins cannot exhaust the box
a claim-first throttle | 100 failures at most
a breach blocklist | on every new password
15 characters minimum | when the password stands alone
rehash on login | so the settings can keep rising
:::

:::eyebrow audit your own login this week
:::

:::signals
:::signal Red flag: the word SHA near the word password
A fast hash, even salted, even repeated a few times, is the first thing to replace.
:::
:::signal Red flag: a short VARCHAR for the hash
It will truncate the next algorithm, sometimes without an error.
:::
:::signal Red flag: two different error messages
"No such user" and "wrong password" hand out your account list.
:::
:::signal Red flag: the site can email your old password
Then it is not hashed at all.
:::
:::

## Takeaways

- A leaked table turns security into arithmetic: the cost of one guess times the number of guesses.
- Salts stop shared work. Memory-hard functions make each guess expensive. Neither rescues `password`.
- Choose parameters by measuring, including under concurrency.
- bcrypt stops at 72 bytes, and pre-hashing to dodge that has its own traps.
- Follow NIST on input rules: long, no composition rules, no scheduled expiry, check breaches.
- Count attempts before you verify.
- Legacy tables can be wrapped tonight and upgraded as people return.

## Further reading

- [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
- [NIST SP 800-63B-4, Authentication and Authenticator Management](https://pages.nist.gov/800-63-4/sp800-63b/authenticators)
- [RFC 9106: Argon2 Memory-Hard Function](https://www.rfc-editor.org/rfc/rfc9106.html)
- [PHC string format](https://github.com/C2SP/C2SP/blob/main/phc-strings.md)
- [Have I Been Pwned: Pwned Passwords API](https://haveibeenpwned.com/API/v3)
