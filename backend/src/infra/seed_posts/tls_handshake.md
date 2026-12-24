Your service logs say the call to the payments API used TLS 1.3 and the certificate verified. Then someone asks: does that mean nobody in the middle could read it, that we really talked to the payments company, and that the request arrived only once? The honest answers are "yes, if", "not quite" and "not necessarily". To see why, you have to know what each handshake message proves, and to whom.

:::meta-pills
Protocol | TLS 1.3
Specification | RFC 9846
Round trips before data | 1
Demo chain | root → intermediate → leaf
Tools | OpenSSL 3.5.4 · Python 3.13
:::

:::cards
:::card blue "Could anyone read it?" "answer: yes, if"
- secrecy
Safe from the middle only when the client verified the chain and the name, and trusts no root it should not.
:::
:::card purple "Was it really them?" "answer: not quite"
- identity
You reached the holder of a key certified for a domain name. That is a smaller claim than reaching a company.
:::
:::card amber "Only once?" "answer: not necessarily"
- delivery
TLS does not promise that a request is processed exactly once. With 0-RTT it can even be replayed.
:::
:::

I will work through a real handshake with a certificate chain I made myself, recheck the server's cryptographic proofs in Python, then break things and watch what fails.

:::callout note "Is your cheat sheet out of date?"
If your notes say "TLS 1.3 is RFC 8446": since July 2026 it is [RFC 9846](https://www.rfc-editor.org/rfc/rfc9846.html), which obsoletes RFC 8446. The protocol version is the same and the two interoperate. The new document tightens some rules (reusing a key share across connections is now forbidden, for one) and renames the "master" secret to the "main" secret.
:::

:::eyebrow part one · what is being promised
:::

## The four claims

A normal web handshake, where only the server has a certificate, is trying to establish four things.

:::matrix
| Claim | Established by | Holds against |
|---|---|---|
| We share a secret nobody watching can compute | Ephemeral key exchange | A passive observer |
| The other end holds the key for this name | Certificate chain plus CertificateVerify | An active attacker, if your trust store is honest |
| We both saw the same handshake | Finished | Tampering, including downgrades |
| Stealing the server's key later does not open old traffic | The ephemeral keys being erased | Future key theft, with exceptions |
:::

Nothing in that table says anything about who the client is, whether the server is trustworthy, or whether a request was processed once.

:::aside 🔐 "A way to remember it"
**Secret, someone, same, safe later.** A shared *secret*, with *someone* specific, who saw the *same* conversation, which stays *safe later*. Each word is a different message or habit in the protocol.
:::

## The handshake in one picture

The sequence below is the whole full handshake: two hellos, the server's proofs, the client's confirmation.

:::mermaid
sequenceDiagram
    participant C as Client
    participant S as Server
    C->>S: ClientHello with random, key share, SNI, ALPN
    S->>C: ServerHello with random, key share
    Note over C,S: Both derive handshake keys, the rest is encrypted
    S->>C: EncryptedExtensions
    S->>C: Certificate
    S->>C: CertificateVerify
    S->>C: Finished
    C->>S: Finished
    Note over C,S: Application keys in use
    S->>C: NewSessionTicket
:::

Step through it and watch what an observer can still read at each point. Square brackets mean encrypted.

:::diagram-sequence
:::step "ClientHello. The client opens with a fresh random, a public key share, the server name (SNI) and the protocols it speaks (ALPN)."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="TLS 1.3 handshake, step 1">
<defs><marker id="tls-hs1-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="20" y="8" width="120" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6"/>
<text x="80" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Client</text>
<rect x="500" y="8" width="120" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6"/>
<text x="560" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Server</text>
<path d="M80 38 L80 214 M560 38 L560 214" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="3 4"/>
<g><path d="M82 62 L556 62" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#tls-hs1-a)"/><text x="320" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="600">ClientHello: random, key_share, SNI, ALPN</text></g>
<g opacity=".25"><path d="M558 92 L84 92" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tls-hs1-a)"/><text x="320" y="86" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">ServerHello: random, key_share</text></g>
<g opacity=".25"><rect x="140" y="101" width="360" height="22" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1"/><text x="320" y="116" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="600">both sides now hold the handshake keys</text></g>
<g opacity=".25"><path d="M558 146 L84 146" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tls-hs1-a)"/><text x="320" y="140" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">[EncryptedExtensions] [Certificate]</text></g>
<g opacity=".25"><path d="M558 176 L84 176" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tls-hs1-a)"/><text x="320" y="170" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">[CertificateVerify] [Finished]</text></g>
<g opacity=".25"><path d="M82 208 L556 208" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tls-hs1-a)"/><text x="320" y="202" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">[Finished] + first request</text></g>
<rect x="10" y="224" width="620" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="243" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">on the wire in the clear: the name you want</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 352" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="TLS 1.3 handshake, step 1">
<defs><marker id="tls-hs1-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="8" width="80" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6" />
<text x="44" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Client</text>
<rect x="288" y="8" width="80" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6" />
<text x="328" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Server</text>
<path d="M44 38 L44 288 M328 38 L328 288" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="3 4" />
<g><path d="M46 86 L325 86" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#tls-hs1-a)" />
<text x="186" y="60" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">ClientHello: random, key_share,</text>
<text x="186" y="77.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">SNI, ALPN</text>
</g>
<g opacity=".25"><path d="M326 122 L47 122" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tls-hs1-a)" />
<text x="186" y="114" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">ServerHello: random, key_share</text>
</g>
<g opacity=".25"><rect x="62" y="134" width="248" height="42" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1" />
<text x="186" y="151" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">both sides now hold</text>
<text x="186" y="168.6" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">the handshake keys</text>
</g>
<g opacity=".25"><path d="M326 212 L47 212" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tls-hs1-a)" />
<text x="186" y="204" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">[EncryptedExtensions] [Certificate]</text>
</g>
<g opacity=".25"><path d="M326 244 L47 244" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tls-hs1-a)" />
<text x="186" y="236" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">[CertificateVerify] [Finished]</text>
</g>
<g opacity=".25"><path d="M46 276 L325 276" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tls-hs1-a)" />
<text x="186" y="268" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">[Finished] + first request</text>
</g>
<rect x="4" y="298" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="324.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">on the wire in the clear: the name you want</text>
</svg>
:::
:::step "ServerHello. The server picks a group and a cipher suite and sends its own fresh random and public key share."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="TLS 1.3 handshake, step 2">
<defs><marker id="tls-hs2-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="20" y="8" width="120" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6"/>
<text x="80" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Client</text>
<rect x="500" y="8" width="120" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6"/>
<text x="560" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Server</text>
<path d="M80 38 L80 214 M560 38 L560 214" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="3 4"/>
<g><path d="M82 62 L556 62" fill="none" stroke="var(--fnc)" stroke-width="1.4" marker-end="url(#tls-hs2-a)"/><text x="320" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">ClientHello: random, key_share, SNI, ALPN</text></g>
<g><path d="M558 92 L84 92" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#tls-hs2-a)"/><text x="320" y="86" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="600">ServerHello: random, key_share</text></g>
<g opacity=".25"><rect x="140" y="101" width="360" height="22" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1"/><text x="320" y="116" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="600">both sides now hold the handshake keys</text></g>
<g opacity=".25"><path d="M558 146 L84 146" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tls-hs2-a)"/><text x="320" y="140" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">[EncryptedExtensions] [Certificate]</text></g>
<g opacity=".25"><path d="M558 176 L84 176" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tls-hs2-a)"/><text x="320" y="170" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">[CertificateVerify] [Finished]</text></g>
<g opacity=".25"><path d="M82 208 L556 208" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tls-hs2-a)"/><text x="320" y="202" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">[Finished] + first request</text></g>
<rect x="10" y="224" width="620" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="243" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">still in the clear: an observer sees both public keys</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 352" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="TLS 1.3 handshake, step 2">
<defs><marker id="tls-hs2-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="8" width="80" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6" />
<text x="44" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Client</text>
<rect x="288" y="8" width="80" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6" />
<text x="328" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Server</text>
<path d="M44 38 L44 288 M328 38 L328 288" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="3 4" />
<g><path d="M46 86 L325 86" fill="none" stroke="var(--fnc)" stroke-width="1.4" marker-end="url(#tls-hs2-a)" />
<text x="186" y="60" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">ClientHello: random, key_share,</text>
<text x="186" y="77.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">SNI, ALPN</text>
</g>
<g><path d="M326 122 L47 122" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#tls-hs2-a)" />
<text x="186" y="114" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">ServerHello: random, key_share</text>
</g>
<g opacity=".25"><rect x="62" y="134" width="248" height="42" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1" />
<text x="186" y="151" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">both sides now hold</text>
<text x="186" y="168.6" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">the handshake keys</text>
</g>
<g opacity=".25"><path d="M326 212 L47 212" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tls-hs2-a)" />
<text x="186" y="204" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">[EncryptedExtensions] [Certificate]</text>
</g>
<g opacity=".25"><path d="M326 244 L47 244" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tls-hs2-a)" />
<text x="186" y="236" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">[CertificateVerify] [Finished]</text>
</g>
<g opacity=".25"><path d="M46 276 L325 276" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tls-hs2-a)" />
<text x="186" y="268" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">[Finished] + first request</text>
</g>
<rect x="4" y="298" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="315.7" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">still in the clear: an</text>
<text x="186" y="333.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">observer sees both public keys</text>
</svg>
:::
:::step "Both sides combine their private key with the peer's public key and run the result through HKDF. The rest of the handshake is encrypted."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="TLS 1.3 handshake, step 3">
<defs><marker id="tls-hs3-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="20" y="8" width="120" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6"/>
<text x="80" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Client</text>
<rect x="500" y="8" width="120" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6"/>
<text x="560" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Server</text>
<path d="M80 38 L80 214 M560 38 L560 214" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="3 4"/>
<g><path d="M82 62 L556 62" fill="none" stroke="var(--fnc)" stroke-width="1.4" marker-end="url(#tls-hs3-a)"/><text x="320" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">ClientHello: random, key_share, SNI, ALPN</text></g>
<g><path d="M558 92 L84 92" fill="none" stroke="var(--fnc)" stroke-width="1.4" marker-end="url(#tls-hs3-a)"/><text x="320" y="86" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">ServerHello: random, key_share</text></g>
<g><rect x="140" y="101" width="360" height="22" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/><text x="320" y="116" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="600">both sides now hold the handshake keys</text></g>
<g opacity=".25"><path d="M558 146 L84 146" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tls-hs3-a)"/><text x="320" y="140" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">[EncryptedExtensions] [Certificate]</text></g>
<g opacity=".25"><path d="M558 176 L84 176" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tls-hs3-a)"/><text x="320" y="170" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">[CertificateVerify] [Finished]</text></g>
<g opacity=".25"><path d="M82 208 L556 208" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tls-hs3-a)"/><text x="320" y="202" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">[Finished] + first request</text></g>
<rect x="10" y="224" width="620" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="243" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">everything after this line is encrypted</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 352" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="TLS 1.3 handshake, step 3">
<defs><marker id="tls-hs3-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="8" width="80" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6" />
<text x="44" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Client</text>
<rect x="288" y="8" width="80" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6" />
<text x="328" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Server</text>
<path d="M44 38 L44 288 M328 38 L328 288" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="3 4" />
<g><path d="M46 86 L325 86" fill="none" stroke="var(--fnc)" stroke-width="1.4" marker-end="url(#tls-hs3-a)" />
<text x="186" y="60" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">ClientHello: random, key_share,</text>
<text x="186" y="77.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">SNI, ALPN</text>
</g>
<g><path d="M326 122 L47 122" fill="none" stroke="var(--fnc)" stroke-width="1.4" marker-end="url(#tls-hs3-a)" />
<text x="186" y="114" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">ServerHello: random, key_share</text>
</g>
<g><rect x="62" y="134" width="248" height="42" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="186" y="151" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">both sides now hold</text>
<text x="186" y="168.6" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">the handshake keys</text>
</g>
<g opacity=".25"><path d="M326 212 L47 212" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tls-hs3-a)" />
<text x="186" y="204" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">[EncryptedExtensions] [Certificate]</text>
</g>
<g opacity=".25"><path d="M326 244 L47 244" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tls-hs3-a)" />
<text x="186" y="236" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">[CertificateVerify] [Finished]</text>
</g>
<g opacity=".25"><path d="M46 276 L325 276" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tls-hs3-a)" />
<text x="186" y="268" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">[Finished] + first request</text>
</g>
<rect x="4" y="298" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="324.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">everything after this line is encrypted</text>
</svg>
:::
:::step "EncryptedExtensions and Certificate. The server sends its settings and its chain. A certificate is public, so this proves nothing alone."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="TLS 1.3 handshake, step 4">
<defs><marker id="tls-hs4-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="20" y="8" width="120" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6"/>
<text x="80" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Client</text>
<rect x="500" y="8" width="120" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6"/>
<text x="560" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Server</text>
<path d="M80 38 L80 214 M560 38 L560 214" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="3 4"/>
<g><path d="M82 62 L556 62" fill="none" stroke="var(--fnc)" stroke-width="1.4" marker-end="url(#tls-hs4-a)"/><text x="320" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">ClientHello: random, key_share, SNI, ALPN</text></g>
<g><path d="M558 92 L84 92" fill="none" stroke="var(--fnc)" stroke-width="1.4" marker-end="url(#tls-hs4-a)"/><text x="320" y="86" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">ServerHello: random, key_share</text></g>
<g><rect x="140" y="101" width="360" height="22" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1"/><text x="320" y="116" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="600">both sides now hold the handshake keys</text></g>
<g><path d="M558 146 L84 146" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#tls-hs4-a)"/><text x="320" y="140" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="600">[EncryptedExtensions] [Certificate]</text></g>
<g opacity=".25"><path d="M558 176 L84 176" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tls-hs4-a)"/><text x="320" y="170" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">[CertificateVerify] [Finished]</text></g>
<g opacity=".25"><path d="M82 208 L556 208" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tls-hs4-a)"/><text x="320" y="202" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">[Finished] + first request</text></g>
<rect x="10" y="224" width="620" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="243" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">encrypted, but nothing is proven yet</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 352" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="TLS 1.3 handshake, step 4">
<defs><marker id="tls-hs4-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="8" width="80" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6" />
<text x="44" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Client</text>
<rect x="288" y="8" width="80" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6" />
<text x="328" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Server</text>
<path d="M44 38 L44 288 M328 38 L328 288" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="3 4" />
<g><path d="M46 86 L325 86" fill="none" stroke="var(--fnc)" stroke-width="1.4" marker-end="url(#tls-hs4-a)" />
<text x="186" y="60" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">ClientHello: random, key_share,</text>
<text x="186" y="77.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">SNI, ALPN</text>
</g>
<g><path d="M326 122 L47 122" fill="none" stroke="var(--fnc)" stroke-width="1.4" marker-end="url(#tls-hs4-a)" />
<text x="186" y="114" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">ServerHello: random, key_share</text>
</g>
<g><rect x="62" y="134" width="248" height="42" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1" />
<text x="186" y="151" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">both sides now hold</text>
<text x="186" y="168.6" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">the handshake keys</text>
</g>
<g><path d="M326 212 L47 212" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#tls-hs4-a)" />
<text x="186" y="204" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">[EncryptedExtensions] [Certificate]</text>
</g>
<g opacity=".25"><path d="M326 244 L47 244" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tls-hs4-a)" />
<text x="186" y="236" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">[CertificateVerify] [Finished]</text>
</g>
<g opacity=".25"><path d="M46 276 L325 276" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tls-hs4-a)" />
<text x="186" y="268" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">[Finished] + first request</text>
</g>
<rect x="4" y="298" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="324.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">encrypted, but nothing is proven yet</text>
</svg>
:::
:::step "CertificateVerify and Finished. A signature over the transcript proves possession of the key, and a MAC proves both saw the same bytes."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="TLS 1.3 handshake, step 5">
<defs><marker id="tls-hs5-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="20" y="8" width="120" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6"/>
<text x="80" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Client</text>
<rect x="500" y="8" width="120" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6"/>
<text x="560" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Server</text>
<path d="M80 38 L80 214 M560 38 L560 214" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="3 4"/>
<g><path d="M82 62 L556 62" fill="none" stroke="var(--fnc)" stroke-width="1.4" marker-end="url(#tls-hs5-a)"/><text x="320" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">ClientHello: random, key_share, SNI, ALPN</text></g>
<g><path d="M558 92 L84 92" fill="none" stroke="var(--fnc)" stroke-width="1.4" marker-end="url(#tls-hs5-a)"/><text x="320" y="86" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">ServerHello: random, key_share</text></g>
<g><rect x="140" y="101" width="360" height="22" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1"/><text x="320" y="116" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="600">both sides now hold the handshake keys</text></g>
<g><path d="M558 146 L84 146" fill="none" stroke="var(--fnc)" stroke-width="1.4" marker-end="url(#tls-hs5-a)"/><text x="320" y="140" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">[EncryptedExtensions] [Certificate]</text></g>
<g><path d="M558 176 L84 176" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#tls-hs5-a)"/><text x="320" y="170" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="600">[CertificateVerify] [Finished]</text></g>
<g opacity=".25"><path d="M82 208 L556 208" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tls-hs5-a)"/><text x="320" y="202" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">[Finished] + first request</text></g>
<rect x="10" y="224" width="620" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="243" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">the server has proven the name and the transcript</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 352" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="TLS 1.3 handshake, step 5">
<defs><marker id="tls-hs5-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="8" width="80" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6" />
<text x="44" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Client</text>
<rect x="288" y="8" width="80" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6" />
<text x="328" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Server</text>
<path d="M44 38 L44 288 M328 38 L328 288" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="3 4" />
<g><path d="M46 86 L325 86" fill="none" stroke="var(--fnc)" stroke-width="1.4" marker-end="url(#tls-hs5-a)" />
<text x="186" y="60" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">ClientHello: random, key_share,</text>
<text x="186" y="77.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">SNI, ALPN</text>
</g>
<g><path d="M326 122 L47 122" fill="none" stroke="var(--fnc)" stroke-width="1.4" marker-end="url(#tls-hs5-a)" />
<text x="186" y="114" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">ServerHello: random, key_share</text>
</g>
<g><rect x="62" y="134" width="248" height="42" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1" />
<text x="186" y="151" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">both sides now hold</text>
<text x="186" y="168.6" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">the handshake keys</text>
</g>
<g><path d="M326 212 L47 212" fill="none" stroke="var(--fnc)" stroke-width="1.4" marker-end="url(#tls-hs5-a)" />
<text x="186" y="204" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">[EncryptedExtensions] [Certificate]</text>
</g>
<g><path d="M326 244 L47 244" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#tls-hs5-a)" />
<text x="186" y="236" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">[CertificateVerify] [Finished]</text>
</g>
<g opacity=".25"><path d="M46 276 L325 276" fill="none" stroke="var(--line)" stroke-width="1.2" marker-end="url(#tls-hs5-a)" />
<text x="186" y="268" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">[Finished] + first request</text>
</g>
<rect x="4" y="298" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="315.7" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">the server has proven the</text>
<text x="186" y="333.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">name and the transcript</text>
</svg>
:::
:::step "Client Finished. The client confirms the transcript and can send its first request in the same flight."
<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="TLS 1.3 handshake, step 6">
<defs><marker id="tls-hs6-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="20" y="8" width="120" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6"/>
<text x="80" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Client</text>
<rect x="500" y="8" width="120" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6"/>
<text x="560" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Server</text>
<path d="M80 38 L80 214 M560 38 L560 214" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="3 4"/>
<g><path d="M82 62 L556 62" fill="none" stroke="var(--fnc)" stroke-width="1.4" marker-end="url(#tls-hs6-a)"/><text x="320" y="56" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">ClientHello: random, key_share, SNI, ALPN</text></g>
<g><path d="M558 92 L84 92" fill="none" stroke="var(--fnc)" stroke-width="1.4" marker-end="url(#tls-hs6-a)"/><text x="320" y="86" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">ServerHello: random, key_share</text></g>
<g><rect x="140" y="101" width="360" height="22" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1"/><text x="320" y="116" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="600">both sides now hold the handshake keys</text></g>
<g><path d="M558 146 L84 146" fill="none" stroke="var(--fnc)" stroke-width="1.4" marker-end="url(#tls-hs6-a)"/><text x="320" y="140" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">[EncryptedExtensions] [Certificate]</text></g>
<g><path d="M558 176 L84 176" fill="none" stroke="var(--fnc)" stroke-width="1.4" marker-end="url(#tls-hs6-a)"/><text x="320" y="170" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">[CertificateVerify] [Finished]</text></g>
<g><path d="M82 208 L556 208" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#tls-hs6-a)"/><text x="320" y="202" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="600">[Finished] + first request</text></g>
<rect x="10" y="224" width="620" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="243" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">one round trip, then application data flows</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 352" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="TLS 1.3 handshake, step 6">
<defs><marker id="tls-hs6-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<rect x="4" y="8" width="80" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6" />
<text x="44" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Client</text>
<rect x="288" y="8" width="80" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6" />
<text x="328" y="28" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Server</text>
<path d="M44 38 L44 288 M328 38 L328 288" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="3 4" />
<g><path d="M46 86 L325 86" fill="none" stroke="var(--fnc)" stroke-width="1.4" marker-end="url(#tls-hs6-a)" />
<text x="186" y="60" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">ClientHello: random, key_share,</text>
<text x="186" y="77.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">SNI, ALPN</text>
</g>
<g><path d="M326 122 L47 122" fill="none" stroke="var(--fnc)" stroke-width="1.4" marker-end="url(#tls-hs6-a)" />
<text x="186" y="114" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">ServerHello: random, key_share</text>
</g>
<g><rect x="62" y="134" width="248" height="42" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1" />
<text x="186" y="151" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">both sides now hold</text>
<text x="186" y="168.6" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">the handshake keys</text>
</g>
<g><path d="M326 212 L47 212" fill="none" stroke="var(--fnc)" stroke-width="1.4" marker-end="url(#tls-hs6-a)" />
<text x="186" y="204" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">[EncryptedExtensions] [Certificate]</text>
</g>
<g><path d="M326 244 L47 244" fill="none" stroke="var(--fnc)" stroke-width="1.4" marker-end="url(#tls-hs6-a)" />
<text x="186" y="236" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">[CertificateVerify] [Finished]</text>
</g>
<g><path d="M46 276 L325 276" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#tls-hs6-a)" />
<text x="186" y="268" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">[Finished] + first request</text>
</g>
<rect x="4" y="298" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="324.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">one round trip, then application data flows</text>
</svg>
:::
:::

The client can send its first request together with its Finished, so a full handshake costs one round trip before application data flows.

:::accordion 1 "Flight one" "client to server, in the clear" blue open
:::decision ClientHello
A fresh random, the offered cipher suites and groups, one or more key shares, the server name and the application protocols.
:::
:::decision Why a key share up front
Guessing the group lets the server answer with keys immediately. A wrong guess costs a second round trip.
:::
:::
:::accordion 2 "Flight two" "server to client, mostly encrypted" purple
:::decision ServerHello
The chosen suite, the server random and the server key share. This is the last readable message.
:::
:::decision EncryptedExtensions
Settings that do not need to be public, such as the selected application protocol.
:::
:::decision Certificate and CertificateVerify
The chain, then a signature that proves the server holds the matching private key right now.
:::
:::decision Finished
A MAC over everything said so far.
:::
:::
:::accordion 3 "Flight three" "client to server, encrypted" teal
:::decision Client Finished
Confirms the client derived the same keys and saw the same bytes. It carries no identity.
:::
:::decision First request
Application data can ride along in the same flight.
:::
:::

:::eyebrow part two · keys
:::

## Key exchange: a secret, but with whom?

The client makes a fresh key pair and sends the public half in `key_share`. The server does the same. Each side combines its own private key with the other's public key and gets the same value. With X25519, that is 32 bytes each way and a 32-byte shared secret.

:::math
a \cdot (b \cdot G) \;=\; b \cdot (a \cdot G) \;=\; \text{shared secret}
:::

An observer sees both public keys and cannot compute the result. That is the whole guarantee, and it is narrower than it sounds. An attacker who can modify packets can answer the client with their own key share, open a second exchange with the real server, and relay between the two. Each leg is perfectly encrypted.

:::diagram "Key exchange without authentication gives secrecy with whoever is in the middle"
<svg viewBox="0 0 640 156" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="A relay attack against unauthenticated key exchange">
<defs><marker id="tls-relay-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="40" width="130" height="46" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.3"/>
<text x="75" y="68" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Client</text>
<rect x="255" y="40" width="130" height="46" rx="7" fill="none" stroke="var(--fg)" stroke-width="2" stroke-dasharray="5 4"/>
<text x="320" y="61" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="600">Attacker</text>
<text x="320" y="77" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">relays both</text>
<rect x="500" y="40" width="130" height="46" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.3"/>
<text x="565" y="68" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">Real server</text>
<path d="M142 63 L252 63" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#tls-relay-a)" marker-start="url(#tls-relay-a)"/>
<path d="M387 63 L497 63" fill="none" stroke="var(--fnc)" stroke-width="2" marker-end="url(#tls-relay-a)" marker-start="url(#tls-relay-a)"/>
<text x="197" y="52" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="400">secret K1</text>
<text x="443" y="52" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="400">secret K2</text>
<text x="197" y="104" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">encrypted</text>
<text x="443" y="104" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">encrypted</text>
<text x="320" y="22" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">key exchange alone: two perfect tunnels</text>
<rect x="10" y="118" width="620" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="137" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">the attacker has no private key for the name, so CertificateVerify stops this</text>
</svg>
:::

:::callout info "Secrecy with somebody"
Key exchange gives you secrecy with *somebody*. Naming that somebody is the certificate's job.
:::

:::details "What if the client guesses the wrong group?"
The client has to guess which group the server wants and send a share for it up front. If the guess is wrong, the server answers with a HelloRetryRequest, the client sends a second ClientHello, and you pay an extra round trip. I forced this by restricting my server to `secp384r1`, for which the OpenSSL client sends no share by default: the capture showed two ClientHellos.
:::

## The key schedule, in outline

The shared secret is not used as an encryption key. It is fed through HKDF, together with hashes of the handshake so far, to produce a tree of separate keys.

:::diagram-sequence
:::step "Early Secret. HKDF-Extract takes a pre-shared key if there is one, otherwise zeros."
<svg viewBox="0 0 640 262" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="TLS 1.3 key schedule, step 1">
<defs><marker id="tls-ks1-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<g><rect x="10" y="14" width="140" height="42" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2.2"/><text x="80.0" y="32" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">PSK or zeros</text><text x="80.0" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">from a past session</text></g>
<g><rect x="200" y="14" width="190" height="42" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.2"/><text x="295.0" y="32" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11.5" font-weight="600">Early Secret</text><text x="295.0" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">HKDF-Extract</text></g>
<g opacity=".25"><rect x="440" y="14" width="190" height="42" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="535.0" y="32" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11.5" font-weight="600">early traffic key</text><text x="535.0" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">0-RTT data only</text></g>
<g opacity=".25"><rect x="10" y="96" width="140" height="42" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="80.0" y="114" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11.5" font-weight="600">X25519 secret</text><text x="80.0" y="129" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">fresh exchange</text></g>
<g opacity=".25"><rect x="200" y="96" width="190" height="42" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="295.0" y="114" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11.5" font-weight="600">Handshake Secret</text><text x="295.0" y="129" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">HKDF-Extract</text></g>
<g opacity=".25"><rect x="440" y="96" width="190" height="42" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="535.0" y="114" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11.5" font-weight="600">handshake traffic</text><text x="535.0" y="129" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">client and server keys</text></g>
<g opacity=".25"><rect x="10" y="178" width="140" height="42" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="80.0" y="196" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11.5" font-weight="600">zeros</text><text x="80.0" y="211" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">nothing new</text></g>
<g opacity=".25"><rect x="200" y="178" width="190" height="42" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="295.0" y="196" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11.5" font-weight="600">Main Secret</text><text x="295.0" y="211" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">HKDF-Extract</text></g>
<g opacity=".25"><rect x="440" y="178" width="190" height="42" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="535.0" y="196" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11.5" font-weight="600">application traffic</text><text x="535.0" y="211" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">+ exporter, resumption</text></g>
<g><path d="M150 35 L197 35" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#tls-ks1-a)"/></g>
<g opacity=".25"><path d="M390 35 L437 35" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks1-a)"/></g>
<g opacity=".25"><path d="M150 117 L197 117" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks1-a)"/></g>
<g opacity=".25"><path d="M295 56 L295 93" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks1-a)"/></g>
<g opacity=".25"><path d="M390 117 L437 117" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks1-a)"/></g>
<g opacity=".25"><path d="M150 199 L197 199" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks1-a)"/></g>
<g opacity=".25"><path d="M295 138 L295 175" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks1-a)"/></g>
<g opacity=".25"><path d="M390 199 L437 199" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks1-a)"/></g>
<g opacity=".25"><text x="304" y="79" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">"derived"</text></g>
<g opacity=".25"><text x="304" y="161" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">"derived"</text></g>
<rect x="10" y="228" width="620" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="246" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">start: extract from a pre-shared key, or 32 zero bytes</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 412" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="TLS 1.3 key schedule, step 1">
<defs><marker id="tls-ks1-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<g><rect x="4" y="8" width="160" height="44" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2.2" />
<text x="84" y="27" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">PSK or zeros</text>
<text x="84" y="44" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">from a past session</text>
</g>
<g><rect x="204" y="8" width="164" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.2" />
<text x="286" y="27" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Early Secret</text>
<text x="286" y="44" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">HKDF-Extract</text>
</g>
<g opacity=".25"><rect x="4" y="62" width="180" height="44" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="94" y="81" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">early traffic key</text>
<text x="94" y="98" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">0-RTT data only</text>
</g>
<g opacity=".25"><rect x="4" y="124" width="160" height="44" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="84" y="143" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">X25519 secret</text>
<text x="84" y="160" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">fresh exchange</text>
</g>
<g opacity=".25"><rect x="204" y="124" width="164" height="44" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="286" y="143" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Handshake Secret</text>
<text x="286" y="160" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">HKDF-Extract</text>
</g>
<g opacity=".25"><rect x="4" y="178" width="180" height="44" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="94" y="197" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">handshake traffic</text>
<text x="94" y="214" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">client and server keys</text>
</g>
<g opacity=".25"><rect x="4" y="240" width="160" height="44" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="84" y="259" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">zeros</text>
<text x="84" y="276" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">nothing new</text>
</g>
<g opacity=".25"><rect x="204" y="240" width="164" height="44" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="286" y="259" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Main Secret</text>
<text x="286" y="276" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">HKDF-Extract</text>
</g>
<g opacity=".25"><rect x="4" y="294" width="180" height="44" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="94" y="313" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">application traffic</text>
<text x="94" y="330" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">+ exporter, resumption</text>
</g>
<g><path d="M166 30 L201 30" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#tls-ks1-a)" />
</g>
<g opacity=".25"><path d="M232 54 L232 76 Q232 84 224 84 L187 84" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks1-a)" />
</g>
<g opacity=".25"><path d="M166 146 L201 146" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks1-a)" />
</g>
<g opacity=".25"><path d="M320 54 L320 121" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks1-a)" />
</g>
<g opacity=".25"><path d="M232 170 L232 192 Q232 200 224 200 L187 200" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks1-a)" />
</g>
<g opacity=".25"><path d="M166 262 L201 262" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks1-a)" />
</g>
<g opacity=".25"><path d="M320 170 L320 237" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks1-a)" />
</g>
<g opacity=".25"><path d="M232 286 L232 308 Q232 316 224 316 L187 316" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks1-a)" />
</g>
<g opacity=".25"><text x="312" y="108" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">"derived"</text>
</g>
<g opacity=".25"><text x="312" y="224" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">"derived"</text>
</g>
<rect x="4" y="358" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="375.7" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">start: extract from a</text>
<text x="186" y="393.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">pre-shared key, or 32 zero bytes</text>
</svg>
:::
:::step "The early traffic key branches off here. Only 0-RTT data uses it."
<svg viewBox="0 0 640 262" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="TLS 1.3 key schedule, step 2">
<defs><marker id="tls-ks2-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<g><rect x="10" y="14" width="140" height="42" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.2"/><text x="80.0" y="32" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">PSK or zeros</text><text x="80.0" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">from a past session</text></g>
<g><rect x="200" y="14" width="190" height="42" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2"/><text x="295.0" y="32" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11.5" font-weight="600">Early Secret</text><text x="295.0" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">HKDF-Extract</text></g>
<g><rect x="440" y="14" width="190" height="42" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2.2"/><text x="535.0" y="32" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">early traffic key</text><text x="535.0" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">0-RTT data only</text></g>
<g opacity=".25"><rect x="10" y="96" width="140" height="42" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="80.0" y="114" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11.5" font-weight="600">X25519 secret</text><text x="80.0" y="129" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">fresh exchange</text></g>
<g opacity=".25"><rect x="200" y="96" width="190" height="42" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="295.0" y="114" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11.5" font-weight="600">Handshake Secret</text><text x="295.0" y="129" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">HKDF-Extract</text></g>
<g opacity=".25"><rect x="440" y="96" width="190" height="42" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="535.0" y="114" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11.5" font-weight="600">handshake traffic</text><text x="535.0" y="129" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">client and server keys</text></g>
<g opacity=".25"><rect x="10" y="178" width="140" height="42" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="80.0" y="196" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11.5" font-weight="600">zeros</text><text x="80.0" y="211" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">nothing new</text></g>
<g opacity=".25"><rect x="200" y="178" width="190" height="42" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="295.0" y="196" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11.5" font-weight="600">Main Secret</text><text x="295.0" y="211" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">HKDF-Extract</text></g>
<g opacity=".25"><rect x="440" y="178" width="190" height="42" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="535.0" y="196" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11.5" font-weight="600">application traffic</text><text x="535.0" y="211" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">+ exporter, resumption</text></g>
<g><path d="M150 35 L197 35" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks2-a)"/></g>
<g><path d="M390 35 L437 35" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#tls-ks2-a)"/></g>
<g opacity=".25"><path d="M150 117 L197 117" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks2-a)"/></g>
<g opacity=".25"><path d="M295 56 L295 93" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks2-a)"/></g>
<g opacity=".25"><path d="M390 117 L437 117" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks2-a)"/></g>
<g opacity=".25"><path d="M150 199 L197 199" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks2-a)"/></g>
<g opacity=".25"><path d="M295 138 L295 175" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks2-a)"/></g>
<g opacity=".25"><path d="M390 199 L437 199" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks2-a)"/></g>
<g opacity=".25"><text x="304" y="79" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">"derived"</text></g>
<g opacity=".25"><text x="304" y="161" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">"derived"</text></g>
<rect x="10" y="228" width="620" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="246" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">0-RTT keys hang here: no server input at all</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 412" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="TLS 1.3 key schedule, step 2">
<defs><marker id="tls-ks2-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<g><rect x="4" y="8" width="160" height="44" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.2" />
<text x="84" y="27" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">PSK or zeros</text>
<text x="84" y="44" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">from a past session</text>
</g>
<g><rect x="204" y="8" width="164" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2" />
<text x="286" y="27" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Early Secret</text>
<text x="286" y="44" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">HKDF-Extract</text>
</g>
<g><rect x="4" y="62" width="180" height="44" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2.2" />
<text x="94" y="81" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">early traffic key</text>
<text x="94" y="98" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">0-RTT data only</text>
</g>
<g opacity=".25"><rect x="4" y="124" width="160" height="44" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="84" y="143" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">X25519 secret</text>
<text x="84" y="160" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">fresh exchange</text>
</g>
<g opacity=".25"><rect x="204" y="124" width="164" height="44" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="286" y="143" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Handshake Secret</text>
<text x="286" y="160" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">HKDF-Extract</text>
</g>
<g opacity=".25"><rect x="4" y="178" width="180" height="44" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="94" y="197" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">handshake traffic</text>
<text x="94" y="214" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">client and server keys</text>
</g>
<g opacity=".25"><rect x="4" y="240" width="160" height="44" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="84" y="259" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">zeros</text>
<text x="84" y="276" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">nothing new</text>
</g>
<g opacity=".25"><rect x="204" y="240" width="164" height="44" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="286" y="259" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Main Secret</text>
<text x="286" y="276" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">HKDF-Extract</text>
</g>
<g opacity=".25"><rect x="4" y="294" width="180" height="44" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="94" y="313" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">application traffic</text>
<text x="94" y="330" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">+ exporter, resumption</text>
</g>
<g><path d="M166 30 L201 30" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks2-a)" />
</g>
<g><path d="M232 54 L232 76 Q232 84 224 84 L187 84" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#tls-ks2-a)" />
</g>
<g opacity=".25"><path d="M166 146 L201 146" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks2-a)" />
</g>
<g opacity=".25"><path d="M320 54 L320 121" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks2-a)" />
</g>
<g opacity=".25"><path d="M232 170 L232 192 Q232 200 224 200 L187 200" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks2-a)" />
</g>
<g opacity=".25"><path d="M166 262 L201 262" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks2-a)" />
</g>
<g opacity=".25"><path d="M320 170 L320 237" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks2-a)" />
</g>
<g opacity=".25"><path d="M232 286 L232 308 Q232 316 224 316 L187 316" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks2-a)" />
</g>
<g opacity=".25"><text x="312" y="108" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">"derived"</text>
</g>
<g opacity=".25"><text x="312" y="224" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">"derived"</text>
</g>
<rect x="4" y="358" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="384.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">0-RTT keys hang here: no server input at all</text>
</svg>
:::
:::step "Handshake Secret. A derived value from the step above is extracted together with the fresh key exchange secret."
<svg viewBox="0 0 640 262" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="TLS 1.3 key schedule, step 3">
<defs><marker id="tls-ks3-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<g><rect x="10" y="14" width="140" height="42" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.2"/><text x="80.0" y="32" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">PSK or zeros</text><text x="80.0" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">from a past session</text></g>
<g><rect x="200" y="14" width="190" height="42" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2"/><text x="295.0" y="32" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11.5" font-weight="600">Early Secret</text><text x="295.0" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">HKDF-Extract</text></g>
<g><rect x="440" y="14" width="190" height="42" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.2"/><text x="535.0" y="32" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">early traffic key</text><text x="535.0" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">0-RTT data only</text></g>
<g><rect x="10" y="96" width="140" height="42" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2.2"/><text x="80.0" y="114" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">X25519 secret</text><text x="80.0" y="129" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">fresh exchange</text></g>
<g><rect x="200" y="96" width="190" height="42" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.2"/><text x="295.0" y="114" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11.5" font-weight="600">Handshake Secret</text><text x="295.0" y="129" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">HKDF-Extract</text></g>
<g opacity=".25"><rect x="440" y="96" width="190" height="42" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="535.0" y="114" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11.5" font-weight="600">handshake traffic</text><text x="535.0" y="129" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">client and server keys</text></g>
<g opacity=".25"><rect x="10" y="178" width="140" height="42" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="80.0" y="196" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11.5" font-weight="600">zeros</text><text x="80.0" y="211" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">nothing new</text></g>
<g opacity=".25"><rect x="200" y="178" width="190" height="42" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="295.0" y="196" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11.5" font-weight="600">Main Secret</text><text x="295.0" y="211" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">HKDF-Extract</text></g>
<g opacity=".25"><rect x="440" y="178" width="190" height="42" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="535.0" y="196" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11.5" font-weight="600">application traffic</text><text x="535.0" y="211" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">+ exporter, resumption</text></g>
<g><path d="M150 35 L197 35" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks3-a)"/></g>
<g><path d="M390 35 L437 35" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks3-a)"/></g>
<g><path d="M150 117 L197 117" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#tls-ks3-a)"/></g>
<g><path d="M295 56 L295 93" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#tls-ks3-a)"/></g>
<g opacity=".25"><path d="M390 117 L437 117" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks3-a)"/></g>
<g opacity=".25"><path d="M150 199 L197 199" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks3-a)"/></g>
<g opacity=".25"><path d="M295 138 L295 175" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks3-a)"/></g>
<g opacity=".25"><path d="M390 199 L437 199" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks3-a)"/></g>
<g><text x="304" y="79" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">"derived"</text></g>
<g opacity=".25"><text x="304" y="161" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">"derived"</text></g>
<rect x="10" y="228" width="620" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="246" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">the fresh exchange is mixed in: forward secrecy enters</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 412" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="TLS 1.3 key schedule, step 3">
<defs><marker id="tls-ks3-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<g><rect x="4" y="8" width="160" height="44" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.2" />
<text x="84" y="27" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">PSK or zeros</text>
<text x="84" y="44" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">from a past session</text>
</g>
<g><rect x="204" y="8" width="164" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2" />
<text x="286" y="27" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Early Secret</text>
<text x="286" y="44" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">HKDF-Extract</text>
</g>
<g><rect x="4" y="62" width="180" height="44" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.2" />
<text x="94" y="81" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">early traffic key</text>
<text x="94" y="98" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">0-RTT data only</text>
</g>
<g><rect x="4" y="124" width="160" height="44" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2.2" />
<text x="84" y="143" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">X25519 secret</text>
<text x="84" y="160" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">fresh exchange</text>
</g>
<g><rect x="204" y="124" width="164" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.2" />
<text x="286" y="143" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Handshake Secret</text>
<text x="286" y="160" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">HKDF-Extract</text>
</g>
<g opacity=".25"><rect x="4" y="178" width="180" height="44" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="94" y="197" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">handshake traffic</text>
<text x="94" y="214" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">client and server keys</text>
</g>
<g opacity=".25"><rect x="4" y="240" width="160" height="44" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="84" y="259" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">zeros</text>
<text x="84" y="276" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">nothing new</text>
</g>
<g opacity=".25"><rect x="204" y="240" width="164" height="44" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="286" y="259" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Main Secret</text>
<text x="286" y="276" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">HKDF-Extract</text>
</g>
<g opacity=".25"><rect x="4" y="294" width="180" height="44" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="94" y="313" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">application traffic</text>
<text x="94" y="330" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">+ exporter, resumption</text>
</g>
<g><path d="M166 30 L201 30" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks3-a)" />
</g>
<g><path d="M232 54 L232 76 Q232 84 224 84 L187 84" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks3-a)" />
</g>
<g><path d="M166 146 L201 146" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#tls-ks3-a)" />
</g>
<g><path d="M320 54 L320 121" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#tls-ks3-a)" />
</g>
<g opacity=".25"><path d="M232 170 L232 192 Q232 200 224 200 L187 200" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks3-a)" />
</g>
<g opacity=".25"><path d="M166 262 L201 262" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks3-a)" />
</g>
<g opacity=".25"><path d="M320 170 L320 237" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks3-a)" />
</g>
<g opacity=".25"><path d="M232 286 L232 308 Q232 316 224 316 L187 316" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks3-a)" />
</g>
<g><text x="312" y="108" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">"derived"</text>
</g>
<g opacity=".25"><text x="312" y="224" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">"derived"</text>
</g>
<rect x="4" y="358" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="375.7" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">the fresh exchange is mixed</text>
<text x="186" y="393.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">in: forward secrecy enters</text>
</svg>
:::
:::step "Handshake traffic keys. One for each direction, tied to the hash of ClientHello and ServerHello."
<svg viewBox="0 0 640 262" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="TLS 1.3 key schedule, step 4">
<defs><marker id="tls-ks4-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<g><rect x="10" y="14" width="140" height="42" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.2"/><text x="80.0" y="32" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">PSK or zeros</text><text x="80.0" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">from a past session</text></g>
<g><rect x="200" y="14" width="190" height="42" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2"/><text x="295.0" y="32" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11.5" font-weight="600">Early Secret</text><text x="295.0" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">HKDF-Extract</text></g>
<g><rect x="440" y="14" width="190" height="42" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.2"/><text x="535.0" y="32" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">early traffic key</text><text x="535.0" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">0-RTT data only</text></g>
<g><rect x="10" y="96" width="140" height="42" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.2"/><text x="80.0" y="114" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">X25519 secret</text><text x="80.0" y="129" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">fresh exchange</text></g>
<g><rect x="200" y="96" width="190" height="42" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2"/><text x="295.0" y="114" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11.5" font-weight="600">Handshake Secret</text><text x="295.0" y="129" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">HKDF-Extract</text></g>
<g><rect x="440" y="96" width="190" height="42" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2.2"/><text x="535.0" y="114" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">handshake traffic</text><text x="535.0" y="129" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">client and server keys</text></g>
<g opacity=".25"><rect x="10" y="178" width="140" height="42" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="80.0" y="196" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11.5" font-weight="600">zeros</text><text x="80.0" y="211" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">nothing new</text></g>
<g opacity=".25"><rect x="200" y="178" width="190" height="42" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="295.0" y="196" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11.5" font-weight="600">Main Secret</text><text x="295.0" y="211" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">HKDF-Extract</text></g>
<g opacity=".25"><rect x="440" y="178" width="190" height="42" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="535.0" y="196" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11.5" font-weight="600">application traffic</text><text x="535.0" y="211" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">+ exporter, resumption</text></g>
<g><path d="M150 35 L197 35" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks4-a)"/></g>
<g><path d="M390 35 L437 35" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks4-a)"/></g>
<g><path d="M150 117 L197 117" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks4-a)"/></g>
<g><path d="M295 56 L295 93" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks4-a)"/></g>
<g><path d="M390 117 L437 117" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#tls-ks4-a)"/></g>
<g opacity=".25"><path d="M150 199 L197 199" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks4-a)"/></g>
<g opacity=".25"><path d="M295 138 L295 175" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks4-a)"/></g>
<g opacity=".25"><path d="M390 199 L437 199" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks4-a)"/></g>
<g><text x="304" y="79" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">"derived"</text></g>
<g opacity=".25"><text x="304" y="161" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">"derived"</text></g>
<rect x="10" y="228" width="620" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="246" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">bound to a label and to the hash of both hellos</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 412" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="TLS 1.3 key schedule, step 4">
<defs><marker id="tls-ks4-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<g><rect x="4" y="8" width="160" height="44" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.2" />
<text x="84" y="27" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">PSK or zeros</text>
<text x="84" y="44" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">from a past session</text>
</g>
<g><rect x="204" y="8" width="164" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2" />
<text x="286" y="27" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Early Secret</text>
<text x="286" y="44" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">HKDF-Extract</text>
</g>
<g><rect x="4" y="62" width="180" height="44" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.2" />
<text x="94" y="81" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">early traffic key</text>
<text x="94" y="98" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">0-RTT data only</text>
</g>
<g><rect x="4" y="124" width="160" height="44" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.2" />
<text x="84" y="143" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">X25519 secret</text>
<text x="84" y="160" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">fresh exchange</text>
</g>
<g><rect x="204" y="124" width="164" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2" />
<text x="286" y="143" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Handshake Secret</text>
<text x="286" y="160" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">HKDF-Extract</text>
</g>
<g><rect x="4" y="178" width="180" height="44" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2.2" />
<text x="94" y="197" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">handshake traffic</text>
<text x="94" y="214" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">client and server keys</text>
</g>
<g opacity=".25"><rect x="4" y="240" width="160" height="44" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="84" y="259" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">zeros</text>
<text x="84" y="276" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">nothing new</text>
</g>
<g opacity=".25"><rect x="204" y="240" width="164" height="44" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="286" y="259" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">Main Secret</text>
<text x="286" y="276" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">HKDF-Extract</text>
</g>
<g opacity=".25"><rect x="4" y="294" width="180" height="44" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="94" y="313" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">application traffic</text>
<text x="94" y="330" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">+ exporter, resumption</text>
</g>
<g><path d="M166 30 L201 30" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks4-a)" />
</g>
<g><path d="M232 54 L232 76 Q232 84 224 84 L187 84" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks4-a)" />
</g>
<g><path d="M166 146 L201 146" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks4-a)" />
</g>
<g><path d="M320 54 L320 121" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks4-a)" />
</g>
<g><path d="M232 170 L232 192 Q232 200 224 200 L187 200" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#tls-ks4-a)" />
</g>
<g opacity=".25"><path d="M166 262 L201 262" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks4-a)" />
</g>
<g opacity=".25"><path d="M320 170 L320 237" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks4-a)" />
</g>
<g opacity=".25"><path d="M232 286 L232 308 Q232 316 224 316 L187 316" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks4-a)" />
</g>
<g><text x="312" y="108" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">"derived"</text>
</g>
<g opacity=".25"><text x="312" y="224" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">"derived"</text>
</g>
<rect x="4" y="358" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="375.7" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">bound to a label and to</text>
<text x="186" y="393.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">the hash of both hellos</text>
</svg>
:::
:::step "Main Secret. Derive again, then extract with zeros. RFC 9846 calls it main, older texts call it master."
<svg viewBox="0 0 640 262" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="TLS 1.3 key schedule, step 5">
<defs><marker id="tls-ks5-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<g><rect x="10" y="14" width="140" height="42" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.2"/><text x="80.0" y="32" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">PSK or zeros</text><text x="80.0" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">from a past session</text></g>
<g><rect x="200" y="14" width="190" height="42" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2"/><text x="295.0" y="32" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11.5" font-weight="600">Early Secret</text><text x="295.0" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">HKDF-Extract</text></g>
<g><rect x="440" y="14" width="190" height="42" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.2"/><text x="535.0" y="32" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">early traffic key</text><text x="535.0" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">0-RTT data only</text></g>
<g><rect x="10" y="96" width="140" height="42" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.2"/><text x="80.0" y="114" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">X25519 secret</text><text x="80.0" y="129" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">fresh exchange</text></g>
<g><rect x="200" y="96" width="190" height="42" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2"/><text x="295.0" y="114" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11.5" font-weight="600">Handshake Secret</text><text x="295.0" y="129" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">HKDF-Extract</text></g>
<g><rect x="440" y="96" width="190" height="42" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.2"/><text x="535.0" y="114" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">handshake traffic</text><text x="535.0" y="129" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">client and server keys</text></g>
<g><rect x="10" y="178" width="140" height="42" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2.2"/><text x="80.0" y="196" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">zeros</text><text x="80.0" y="211" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">nothing new</text></g>
<g><rect x="200" y="178" width="190" height="42" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.2"/><text x="295.0" y="196" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11.5" font-weight="600">Main Secret</text><text x="295.0" y="211" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">HKDF-Extract</text></g>
<g opacity=".25"><rect x="440" y="178" width="190" height="42" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.3"/><text x="535.0" y="196" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11.5" font-weight="600">application traffic</text><text x="535.0" y="211" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">+ exporter, resumption</text></g>
<g><path d="M150 35 L197 35" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks5-a)"/></g>
<g><path d="M390 35 L437 35" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks5-a)"/></g>
<g><path d="M150 117 L197 117" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks5-a)"/></g>
<g><path d="M295 56 L295 93" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks5-a)"/></g>
<g><path d="M390 117 L437 117" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks5-a)"/></g>
<g><path d="M150 199 L197 199" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#tls-ks5-a)"/></g>
<g><path d="M295 138 L295 175" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#tls-ks5-a)"/></g>
<g opacity=".25"><path d="M390 199 L437 199" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks5-a)"/></g>
<g><text x="304" y="79" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">"derived"</text></g>
<g><text x="304" y="161" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">"derived"</text></g>
<rect x="10" y="228" width="620" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="246" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">one more derive and extract step</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 412" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="TLS 1.3 key schedule, step 5">
<defs><marker id="tls-ks5-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<g><rect x="4" y="8" width="160" height="44" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.2" />
<text x="84" y="27" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">PSK or zeros</text>
<text x="84" y="44" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">from a past session</text>
</g>
<g><rect x="204" y="8" width="164" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2" />
<text x="286" y="27" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Early Secret</text>
<text x="286" y="44" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">HKDF-Extract</text>
</g>
<g><rect x="4" y="62" width="180" height="44" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.2" />
<text x="94" y="81" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">early traffic key</text>
<text x="94" y="98" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">0-RTT data only</text>
</g>
<g><rect x="4" y="124" width="160" height="44" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.2" />
<text x="84" y="143" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">X25519 secret</text>
<text x="84" y="160" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">fresh exchange</text>
</g>
<g><rect x="204" y="124" width="164" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2" />
<text x="286" y="143" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Handshake Secret</text>
<text x="286" y="160" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">HKDF-Extract</text>
</g>
<g><rect x="4" y="178" width="180" height="44" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.2" />
<text x="94" y="197" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">handshake traffic</text>
<text x="94" y="214" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">client and server keys</text>
</g>
<g><rect x="4" y="240" width="160" height="44" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2.2" />
<text x="84" y="259" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">zeros</text>
<text x="84" y="276" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">nothing new</text>
</g>
<g><rect x="204" y="240" width="164" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2.2" />
<text x="286" y="259" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Main Secret</text>
<text x="286" y="276" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">HKDF-Extract</text>
</g>
<g opacity=".25"><rect x="4" y="294" width="180" height="44" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.3" />
<text x="94" y="313" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="600">application traffic</text>
<text x="94" y="330" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">+ exporter, resumption</text>
</g>
<g><path d="M166 30 L201 30" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks5-a)" />
</g>
<g><path d="M232 54 L232 76 Q232 84 224 84 L187 84" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks5-a)" />
</g>
<g><path d="M166 146 L201 146" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks5-a)" />
</g>
<g><path d="M320 54 L320 121" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks5-a)" />
</g>
<g><path d="M232 170 L232 192 Q232 200 224 200 L187 200" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks5-a)" />
</g>
<g><path d="M166 262 L201 262" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#tls-ks5-a)" />
</g>
<g><path d="M320 170 L320 237" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#tls-ks5-a)" />
</g>
<g opacity=".25"><path d="M232 286 L232 308 Q232 316 224 316 L187 316" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks5-a)" />
</g>
<g><text x="312" y="108" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">"derived"</text>
</g>
<g><text x="312" y="224" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">"derived"</text>
</g>
<rect x="4" y="358" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="384.5" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">one more derive and extract step</text>
</svg>
:::
:::step "Application traffic keys, the exporter secret and the resumption secret all come out of the Main Secret."
<svg viewBox="0 0 640 262" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="TLS 1.3 key schedule, step 6">
<defs><marker id="tls-ks6-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<g><rect x="10" y="14" width="140" height="42" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.2"/><text x="80.0" y="32" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">PSK or zeros</text><text x="80.0" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">from a past session</text></g>
<g><rect x="200" y="14" width="190" height="42" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2"/><text x="295.0" y="32" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11.5" font-weight="600">Early Secret</text><text x="295.0" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">HKDF-Extract</text></g>
<g><rect x="440" y="14" width="190" height="42" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.2"/><text x="535.0" y="32" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">early traffic key</text><text x="535.0" y="47" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">0-RTT data only</text></g>
<g><rect x="10" y="96" width="140" height="42" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.2"/><text x="80.0" y="114" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">X25519 secret</text><text x="80.0" y="129" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">fresh exchange</text></g>
<g><rect x="200" y="96" width="190" height="42" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2"/><text x="295.0" y="114" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11.5" font-weight="600">Handshake Secret</text><text x="295.0" y="129" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">HKDF-Extract</text></g>
<g><rect x="440" y="96" width="190" height="42" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.2"/><text x="535.0" y="114" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">handshake traffic</text><text x="535.0" y="129" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">client and server keys</text></g>
<g><rect x="10" y="178" width="140" height="42" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.2"/><text x="80.0" y="196" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">zeros</text><text x="80.0" y="211" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">nothing new</text></g>
<g><rect x="200" y="178" width="190" height="42" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2"/><text x="295.0" y="196" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11.5" font-weight="600">Main Secret</text><text x="295.0" y="211" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">HKDF-Extract</text></g>
<g><rect x="440" y="178" width="190" height="42" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2.2"/><text x="535.0" y="196" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11.5" font-weight="600">application traffic</text><text x="535.0" y="211" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">+ exporter, resumption</text></g>
<g><path d="M150 35 L197 35" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks6-a)"/></g>
<g><path d="M390 35 L437 35" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks6-a)"/></g>
<g><path d="M150 117 L197 117" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks6-a)"/></g>
<g><path d="M295 56 L295 93" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks6-a)"/></g>
<g><path d="M390 117 L437 117" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks6-a)"/></g>
<g><path d="M150 199 L197 199" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks6-a)"/></g>
<g><path d="M295 138 L295 175" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks6-a)"/></g>
<g><path d="M390 199 L437 199" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#tls-ks6-a)"/></g>
<g><text x="304" y="79" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">"derived"</text></g>
<g><text x="304" y="161" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">"derived"</text></g>
<rect x="10" y="228" width="620" height="28" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="246" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">separate keys per purpose, per direction, per connection</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 412" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="TLS 1.3 key schedule, step 6">
<defs><marker id="tls-ks6-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></marker></defs>
<g><rect x="4" y="8" width="160" height="44" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.2" />
<text x="84" y="27" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">PSK or zeros</text>
<text x="84" y="44" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">from a past session</text>
</g>
<g><rect x="204" y="8" width="164" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2" />
<text x="286" y="27" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Early Secret</text>
<text x="286" y="44" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">HKDF-Extract</text>
</g>
<g><rect x="4" y="62" width="180" height="44" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.2" />
<text x="94" y="81" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">early traffic key</text>
<text x="94" y="98" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">0-RTT data only</text>
</g>
<g><rect x="4" y="124" width="160" height="44" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.2" />
<text x="84" y="143" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">X25519 secret</text>
<text x="84" y="160" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">fresh exchange</text>
</g>
<g><rect x="204" y="124" width="164" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2" />
<text x="286" y="143" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Handshake Secret</text>
<text x="286" y="160" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">HKDF-Extract</text>
</g>
<g><rect x="4" y="178" width="180" height="44" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.2" />
<text x="94" y="197" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">handshake traffic</text>
<text x="94" y="214" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">client and server keys</text>
</g>
<g><rect x="4" y="240" width="160" height="44" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.2" />
<text x="84" y="259" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">zeros</text>
<text x="84" y="276" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">nothing new</text>
</g>
<g><rect x="204" y="240" width="164" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.2" />
<text x="286" y="259" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13" font-weight="600">Main Secret</text>
<text x="286" y="276" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">HKDF-Extract</text>
</g>
<g><rect x="4" y="294" width="180" height="44" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2.2" />
<text x="94" y="313" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13" font-weight="600">application traffic</text>
<text x="94" y="330" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">+ exporter, resumption</text>
</g>
<g><path d="M166 30 L201 30" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks6-a)" />
</g>
<g><path d="M232 54 L232 76 Q232 84 224 84 L187 84" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks6-a)" />
</g>
<g><path d="M166 146 L201 146" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks6-a)" />
</g>
<g><path d="M320 54 L320 121" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks6-a)" />
</g>
<g><path d="M232 170 L232 192 Q232 200 224 200 L187 200" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks6-a)" />
</g>
<g><path d="M166 262 L201 262" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks6-a)" />
</g>
<g><path d="M320 170 L320 237" fill="none" stroke="var(--fnc)" stroke-width="1.3" marker-end="url(#tls-ks6-a)" />
</g>
<g><path d="M232 286 L232 308 Q232 316 224 316 L187 316" fill="none" stroke="var(--acc)" stroke-width="2.2" marker-end="url(#tls-ks6-a)" />
</g>
<g><text x="312" y="108" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">"derived"</text>
</g>
<g><text x="312" y="224" text-anchor="end" fill="var(--dim)" font-family="var(--mono)" font-size="13" font-weight="400">"derived"</text>
</g>
<rect x="4" y="358" width="364" height="44" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1" />
<text x="186" y="375.7" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">separate keys per purpose,</text>
<text x="186" y="393.3" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13" font-weight="400">per direction, per connection</text>
</svg>
:::
:::

The same tree in text form, handy to paste next to a packet capture:

```text
0 ---> HKDF-Extract(PSK or zeros)      = Early Secret
            |-> early traffic key (0-RTT only)
            v  "derived"
       HKDF-Extract(key exchange secret) = Handshake Secret
            |-> client and server handshake traffic keys
            v  "derived"
       HKDF-Extract(zeros)             = Main Secret
            |-> client and server application traffic keys
            |-> exporter secret
            |-> resumption secret
```

Two ideas do the work. Secrets going *down* the left side accumulate key material: a pre-shared key if there is one, then the fresh exchange. Keys coming *out* to the right are bound to a label and to a hash of the transcript, so a key for one purpose or one connection is useless for any other.

:::math
\text{Derive-Secret}(S, \ell, M) = \text{HKDF-Expand-Label}\big(S,\; \ell,\; \text{Hash}(M),\; \text{Hash.length}\big)
:::

:::tabs
:::tab "Extract"
:::concept dist "HKDF-Extract"
Takes a salt and some input key material and concentrates them into one fixed-size pseudorandom key. It is a single HMAC.
:::
:::concept rust "Where it is used"
Three times down the spine of the schedule: Early, Handshake and Main Secret.
:::
:::
:::tab "Expand"
:::concept micro "HKDF-Expand-Label"
Turns one secret into as many independent keys as needed. The label and context go into the input, so different purposes get unrelated outputs.
:::
:::concept perf "Cheap"
When the output is no longer than the hash, expanding is one HMAC call. The scripts below rely on that.
:::
:::
:::tab "Binding"
:::concept dist "Labels"
Strings such as c hs traffic and s hs traffic keep the two directions apart.
:::
:::concept micro "Transcript hash"
Hashing the messages so far ties each key to this one conversation.
:::
:::
:::

You can check this by hand. [RFC 8448](https://www.rfc-editor.org/rfc/rfc8448.html) publishes a complete example handshake, private keys included. It was written against RFC 8446, and the schedule is unchanged. This program takes the client's private key and the two hello messages from section 3 and derives everything up to the main secret.

:::details "keysched.py: derive the schedule from the RFC 8448 trace"
```python filename="keysched.py"
"""TLS 1.3 key schedule up to the handshake secrets, checked against RFC 8448, section 3."""
import hashlib, hmac
from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey, X25519PublicKey

client_private = bytes.fromhex(
    "49af42ba7f7994852d713ef2784bcbcaa7911de26adc5642cb634540e7ea5005")
client_hello = bytes.fromhex(
    "010000c00303cb34ecb1e78163ba1c38c6dacb196a6dffa21a8d9912ec18a2ef"
    "6283024dece7000006130113031302010000910000000b000900000673657276"
    "6572ff01000100000a00140012001d0017001800190100010101020103010400"
    "230000003300260024001d002099381de560e4bd43d23d8e435a7dbafeb3c06e"
    "51c13cae4d5413691e529aaf2c002b0003020304000d0020001e040305030603"
    "020308040805080604010501060102010402050206020202002d00020101001c"
    "00024001")
server_hello = bytes.fromhex(
    "020000560303a6af06a4121860dc5e6e60249cd34c95930c8ac5cb1434dac155"
    "772ed3e2692800130100002e00330024001d0020c9828876112095fe66762bdb"
    "f7c672e156d6cc253b833df1dd69b1b04e751f0f002b00020304")

def extract(salt, ikm):
    return hmac.new(salt, ikm, "sha256").digest()

def derive(secret, label, messages):
    """Derive-Secret(secret, label, messages) from RFC 9846, section 7.1."""
    label = b"tls13 " + label.encode()
    context = hashlib.sha256(messages).digest()
    info = b"\x00\x20" + bytes([len(label)]) + label + bytes([len(context)]) + context
    return hmac.new(secret, info + b"\x01", "sha256").digest()

zero = bytes(32)
early = extract(zero, zero)  # no PSK in this handshake

# The server's X25519 share is the 32 bytes before the last extension in ServerHello.
server_share = X25519PublicKey.from_public_bytes(server_hello[-38:-6])
shared = X25519PrivateKey.from_private_bytes(client_private).exchange(server_share)

handshake = extract(derive(early, "derived", b""), shared)
hellos = client_hello + server_hello

for name, value in [
    ("early secret", early),
    ("X25519 shared secret", shared),
    ("handshake secret", handshake),
    ("client handshake traffic", derive(handshake, "c hs traffic", hellos)),
    ("server handshake traffic", derive(handshake, "s hs traffic", hellos)),
    ("main secret", extract(derive(handshake, "derived", b""), zero)),
]:
    print(f"{name:26}{value.hex()[:32]}...")
```
:::

On a 4 vCPU cloud VM with Python 3.13 and `cryptography` 50.0.1 it prints:

```text
early secret              33ad0a1c607ec03b09e6cd9893680ce2...
X25519 shared secret      8bd4054fb55b9d63fdfbacf9f04b9f0d...
handshake secret          1dc826e93606aa6fdc0aadc12f741b01...
client handshake traffic  b3eddb126e067f35a780b3abf45e2d8f...
server handshake traffic  b67b7d690cc16c4e75e54213cb2d37b4...
main secret               18df06843d13a08bf2a449844c5f8a47...
```

:::callout success "It matches"
Those match the RFC's trace. Change one byte of either hello and the traffic secrets change completely, which is the property the rest of the handshake leans on.
:::

:::eyebrow part three · identity
:::

## Certificates and chain validation

The Certificate message carries a list: the server's own (leaf) certificate first, then usually one or more intermediates. The client already holds the root in its trust store. TLS mostly delegates the checking to X.509 path validation ([RFC 5280](https://www.rfc-editor.org/rfc/rfc5280.html)) and name matching ([RFC 9525](https://www.rfc-editor.org/rfc/rfc9525.html)).

:::diagram "The demo chain, and the forgery that signature checks alone would accept"
<svg viewBox="0 0 640 196" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="A three link certificate chain and a forged certificate that is rejected">
<defs><marker id="tls-chain-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect x="10" y="30" width="180" height="70" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6"/>
<text x="100" y="52" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12.5" font-weight="600">Demo Root</text>
<text x="100" y="72" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">CA:TRUE, keyCertSign</text>
<text x="100" y="88" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">in your trust store</text>
<rect x="230" y="30" width="180" height="70" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6"/>
<text x="320" y="52" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12.5" font-weight="600">Demo Intermediate</text>
<text x="320" y="72" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">CA:TRUE, pathlen:0</text>
<text x="320" y="88" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">sent by the server</text>
<rect x="450" y="30" width="180" height="70" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6"/>
<text x="540" y="52" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12.5" font-weight="600">Leaf: demo.test</text>
<text x="540" y="72" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="10.5" font-weight="400">CA:FALSE, serverAuth</text>
<text x="540" y="88" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">sent by the server</text>
<path d="M190 65 L227 65" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#tls-chain-a)"/>
<path d="M410 65 L447 65" fill="none" stroke="var(--acc)" stroke-width="2" marker-end="url(#tls-chain-a)"/>
<text x="320" y="18" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">signatures point down the chain</text>
<rect x="450" y="142" width="180" height="46" rx="7" fill="none" stroke="var(--fg)" stroke-width="1.6" stroke-dasharray="5 4"/>
<text x="540" y="162" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">forged bank.test</text>
<text x="540" y="178" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">signed by the leaf key</text>
<path d="M540 100 L540 139" fill="none" stroke="var(--fg)" stroke-width="1.6" marker-end="url(#tls-chain-a)" stroke-dasharray="4 4"/>
<text x="470" y="125" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">rejected</text>
<path d="M510 112 L530 128 M530 112 L510 128" fill="none" stroke="var(--fg)" stroke-width="2.4"/>
<rect x="10" y="142" width="400" height="46" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="210" y="162" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">the signature itself is mathematically valid</text>
<text x="210" y="178" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">the CA flags are what say no</text>
</svg>
:::

:::grid
:::gitem Signature path
Each certificate is signed by the one above it, up to a root you already trust.
:::
:::gitem Name
The name you asked for appears in subjectAltName.
:::
:::gitem Dates
Now is inside every certificate's validity window.
:::
:::gitem CA flag
Only certificates marked CA:TRUE may issue others.
:::
:::gitem Key usage
Issuers need keyCertSign. A server leaf needs a usage that fits a server.
:::
:::gitem Path length
A pathlen:0 intermediate may issue leaves, never another CA.
:::
:::

Here is a three-link chain to experiment with.

```bash filename="mkpki.sh"
#!/bin/sh
# A three-link chain: root CA -> intermediate CA -> leaf for demo.test
set -e
ec="-newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes"
openssl req -x509 $ec -keyout root.key -out root.pem -days 3650 -subj "/CN=Demo Root" \
  -addext "basicConstraints=critical,CA:TRUE" -addext "keyUsage=critical,keyCertSign,cRLSign"
openssl req $ec -keyout int.key -out int.csr -subj "/CN=Demo Intermediate"
printf 'basicConstraints=critical,CA:TRUE,pathlen:0\nkeyUsage=critical,keyCertSign,cRLSign\n' > int.ext
openssl x509 -req -in int.csr -CA root.pem -CAkey root.key -CAcreateserial -days 1825 -extfile int.ext -out int.pem
openssl req $ec -keyout leaf.key -out leaf.csr -subj "/CN=demo leaf"
printf 'basicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature\nextendedKeyUsage=serverAuth\nsubjectAltName=DNS:demo.test\n' > leaf.ext
openssl x509 -req -in leaf.csr -CA int.pem -CAkey int.key -CAcreateserial -days 90 -extfile leaf.ext -out leaf.pem
```

The good case, with OpenSSL 3.5.4 built from source on the same VM:

```bash
openssl verify -CAfile root.pem -untrusted int.pem -verify_hostname demo.test leaf.pem
# leaf.pem: OK
```

Then I broke it four ways.

:::matrix
| What I changed | What `openssl verify` reported |
|---|---|
| Left out `-untrusted int.pem` | error 20: unable to get local issuer certificate |
| Asked for `evil.test` | error 62: hostname mismatch |
| Checked at a time 100 days ahead | error 10: certificate has expired |
| Used the leaf's key to sign a certificate for `bank.test` | error 79: invalid CA certificate (also errors 25 and 32) |
:::

:::callout warn "Works on my machine"
The first is the classic deployment bug: the server sends only its leaf. Some browsers can fill the gap from a cache or by fetching the intermediate, while many command-line tools and libraries cannot, so it "works on my machine".
:::

The last is the check that keeps the whole system standing. Anyone with an ordinary certificate has a private key that can produce valid signatures. What stops them minting certificates for other names is that their certificate says `CA:FALSE`, lacks `keyCertSign`, and sits below an intermediate with `pathlen:0`. A validator that only checks signatures up the chain accepts the forgery.

Names are matched against the `subjectAltName` extension. RFC 9525 says the Common Name must not be used.

### What a valid chain does not say

For a domain-validated certificate, it says the applicant demonstrated control of the domain to a CA at some point before issuance. It says nothing about the organisation, its intentions or whether the server has since been compromised. `paypa1.example` can have a flawless chain.

Three mechanisms cover gaps around the chain itself:

:::tabs
:::tab "Lifetimes"
:::concept perf "Short-lived certificates"
Publicly trusted certificates issued from 15 March 2026 may last at most 200 days. The limit keeps dropping, see the timeline below.
:::
:::concept micro "Automate renewal"
If renewal is not automated, it needs to be.
:::
:::
:::tab "Revocation"
:::concept dist "Weaker than assumed"
It differs by client. Do not assume your HTTP library checks revocation at all.
:::
:::concept rust "Browsers"
Firefox desktop checks a compressed set of all published revocations locally (CRLite, since 137). Chrome ships a selected subset called CRLSets.
:::
:::
:::tab "Transparency"
:::concept dist "Public logs"
Browsers require publicly trusted certificates to be logged in public append-only logs. Firefox does since 135 on desktop; Chrome and Safari have their own policies.
:::
:::concept micro "Watch your domains"
Logging does not prevent misissuance. It lets you find it, if you watch the logs.
:::
:::
:::

Sources: the [CA/Browser Forum requirements](https://cabforum.org/working-groups/server/baseline-requirements/requirements/), Mozilla on [CRLite](https://hacks.mozilla.org/2025/08/crlite-fast-private-and-comprehensive-certificate-revocation-checking-in-firefox/) and MDN on [Certificate Transparency](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Certificate_Transparency).

:::section certificate lifetime limits
:::

:::timeline
2029 | 47 days | Maximum lifetime for certificates issued from 15 March 2029. | clock
2027 | 100 days | Maximum lifetime from 15 March 2027. | clock
2026 | 200 days | Maximum lifetime from 15 March 2026. | shield | current
:::

## CertificateVerify and Finished: the actual proofs

A certificate is public. Sending it proves nothing, because anyone who has connected to the server has a copy. Two later messages do the proving.

:::signals
:::signal CertificateVerify
A signature by the leaf's private key over the transcript. It turns "a secret with somebody" into "a secret with the holder of this key".
:::
:::signal Finished
An HMAC over the transcript, keyed from the handshake traffic secret. It proves the sender derived the same keys and saw the same bytes.
:::
:::

**CertificateVerify** is a signature by the leaf's private key over 64 spaces, the string `TLS 1.3, server CertificateVerify`, a zero byte, and the hash of every handshake message so far. That hash covers the client's fresh random and key share, so an old signature cannot be replayed. It covers the server's key share, so a machine in the middle cannot swap in its own.

:::diagram "The bytes covered by the CertificateVerify signature"
<svg viewBox="0 0 640 128" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Layout of the data signed by CertificateVerify">
<text x="320" y="18" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">what the leaf private key actually signs</text>
<rect x="10" y="32" width="110" height="48" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.6"/>
<text x="65.0" y="52" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="600">64 spaces</text>
<text x="65.0" y="70" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">0x20 x 64</text>
<rect x="126" y="32" width="246" height="48" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.6"/>
<text x="249.0" y="52" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="600">TLS 1.3, server CertificateVerify</text>
<text x="249.0" y="70" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">context string</text>
<rect x="378" y="32" width="64" height="48" rx="7" fill="none" stroke="var(--dim)" stroke-width="1.6"/>
<text x="410.0" y="52" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="600">0x00</text>
<text x="410.0" y="70" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">separator</text>
<rect x="448" y="32" width="182" height="48" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6"/>
<text x="539.0" y="52" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="11" font-weight="600">Hash(transcript)</text>
<text x="539.0" y="70" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">this connection only</text>
<text x="320" y="102" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">fresh random + both key shares are inside the hash</text>
<text x="320" y="120" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">so the signature cannot be replayed or moved to another exchange</text>
</svg>
:::

**Finished** is that HMAC. If anyone had edited the ClientHello, say to strip the stronger algorithms, the two transcripts would differ and the MACs would not match.

:::math
\text{verify\_data} = \text{HMAC}\big(\text{finished\_key},\; \text{Transcript-Hash}(\text{messages so far})\big)
:::

Rather than take that on trust, capture a handshake and recompute both.

:::accordion 1 "Serve" "start a throwaway TLS 1.3 server" blue open
:::decision What it uses
The leaf key and certificate from mkpki.sh, plus the intermediate as the chain.
:::
:::

```bash
openssl s_server -accept 127.0.0.1:8443 -cert leaf.pem -key leaf.key \
  -cert_chain int.pem -tls1_3 -www
```

:::accordion 2 "Capture" "connect from another shell" purple open
:::decision What the flags give you
The -msg flag prints every handshake message after decryption, and -keylogfile writes out the traffic secrets.
:::
:::

```bash
printf 'GET / HTTP/1.0\r\n\r\n' | openssl s_client -connect 127.0.0.1:8443 \
  -servername demo.test -verify_hostname demo.test -CAfile root.pem \
  -verify_return_error -ign_eof -msg -keylogfile keys.txt > msg.log
```

With `-brief` in place of the last two options, the summary reads:

```text
Protocol version: TLSv1.3
Ciphersuite: TLS_AES_256_GCM_SHA384
Peer certificate: CN=demo leaf
Hash used: SHA256
Signature type: ecdsa_secp256r1_sha256
Verification: OK
Verified peername: demo.test
Negotiated TLS1.3 group: X25519MLKEM768
```

:::accordion 3 "Recheck" "redo the maths yourself" green open
:::decision Assumptions
This script assumes exactly this setup: a SHA-384 suite, a P-256 leaf, no HelloRetryRequest and no client certificate.
:::
:::

:::details "verify.py: check the signature and both Finished MACs"
```python filename="verify.py"
"""Recheck the two proofs in a TLS 1.3 handshake captured with s_client -msg -keylogfile."""
import hashlib, hmac, re, sys
from cryptography import x509
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec

def handshake_messages(path):
    """Yield the bytes of each handshake message OpenSSL printed, in order."""
    current = None
    for line in open(path, errors="replace"):
        if current is not None and re.fullmatch(r"    ([0-9a-f]{2} ?)+ *\n", line):
            current += bytes.fromhex(line.strip())
            continue
        if current is not None:
            yield bytes(current)
        current = bytearray() if re.match(r"(>>>|<<<) TLS 1\.3, Handshake ", line) else None

def expand_label(secret, label, context, length):
    label = b"tls13 " + label
    info = (length.to_bytes(2, "big") + bytes([len(label)]) + label
            + bytes([len(context)]) + context)
    # HKDF-Expand needs only one block when length <= hash size.
    return hmac.new(secret, info + b"\x01", "sha384").digest()[:length]

def transcript(*messages):
    return hashlib.sha384(b"".join(messages)).digest()

secrets = {line.split()[0]: bytes.fromhex(line.split()[2])
           for line in open("keys.txt") if not line.startswith("#")}
ch, sh, ee, cert, cert_verify, server_fin, client_fin = list(handshake_messages("msg.log"))[:7]
if "--tamper" in sys.argv:
    ch = ch[:-1] + bytes([ch[-1] ^ 1])

# Certificate: header(4) context_len(1) list_len(3) cert_len(3) DER ...
der_len = int.from_bytes(cert[8:11], "big")
leaf = x509.load_der_x509_certificate(cert[11:11 + der_len])

# CertificateVerify: header(4) algorithm(2) signature_len(2) signature
algorithm, signature = cert_verify[4:6].hex(), cert_verify[8:]
signed = (b" " * 64 + b"TLS 1.3, server CertificateVerify" + b"\x00"
          + transcript(ch, sh, ee, cert))
try:
    leaf.public_key().verify(signature, signed, ec.ECDSA(hashes.SHA256()))
    result = "valid"
except Exception as error:
    result = type(error).__name__
print(f"leaf {leaf.subject.rfc4514_string()}, scheme 0x{algorithm}: signature {result}")

for name, message, key_name, context in [
    ("server", server_fin, "SERVER_HANDSHAKE_TRAFFIC_SECRET", (ch, sh, ee, cert, cert_verify)),
    ("client", client_fin, "CLIENT_HANDSHAKE_TRAFFIC_SECRET",
     (ch, sh, ee, cert, cert_verify, server_fin)),
]:
    finished_key = expand_label(secrets[key_name], b"finished", b"", 48)
    expected = hmac.new(finished_key, transcript(*context), "sha384").digest()
    print(f"{name} Finished: {'match' if expected == message[4:] else 'MISMATCH'}")
```
:::

```text
$ python3 verify.py
leaf CN=demo leaf, scheme 0x0403: signature valid
server Finished: match
client Finished: match
$ python3 verify.py --tamper
leaf CN=demo leaf, scheme 0x0403: signature InvalidSignature
server Finished: MISMATCH
client Finished: MISMATCH
```

:::callout success "One flipped bit"
Flipping one bit of the ClientHello breaks all three.
:::

Note the asymmetry. The client's Finished proves only that it took part in this handshake. It carries no identity. If the server needs to know who is calling, use a client certificate (mutual TLS, where the client sends its own Certificate and CertificateVerify) or authenticate inside the connection.

:::callout danger "Verification you switched off"
Every proof above is worthless if the client skips the check. `curl -k`, `verify=False` and a custom verifier that returns success all keep the encryption and discard the identity, which leaves you open to exactly the relay attack described earlier. To trust a private CA, add its root to that client's trust store. And never leave key logging on outside a lab: that file decrypts your traffic.
:::

:::eyebrow part four · time, speed and privacy
:::

## Forward secrecy

The certificate key only signs. It never encrypts the traffic or the key exchange. So if someone records your traffic today and steals `leaf.key` next year, they cannot decrypt the recording. They would need the ephemeral private keys, which should no longer exist. (The stolen key does let them impersonate you until clients stop accepting the certificate.)

:::quote
Forward secrecy is not something you switch on. It is something you keep by forgetting.
:::

TLS 1.3 removed the static RSA key exchange that made older recordings decryptable. It did not make forward secrecy unconditional:

:::signals
:::signal 0-RTT data
Depends only on the pre-shared key from an earlier session.
:::
:::signal psk_ke resumption
A resumption without a fresh key exchange has no forward secrecy at all.
:::
:::signal Ticket keys
A server that seals session state into tickets with a long-lived ticket key has created a new long-term secret. Rotate it.
:::
:::signal Leftovers
Ephemeral secrets that linger in memory, dumps or key logs are not ephemeral.
:::
:::

## Resumption and 0-RTT

After the handshake the server can send a NewSessionTicket. Ticket and client both refer to a pre-shared key (PSK) derived from the resumption secret. Next time, the client offers it, and the server can skip the Certificate and CertificateVerify: possession of the PSK stands in for them. Ticket lifetime is capped at seven days, and my OpenSSL server advertised 7200 seconds.

:::matrix
| Mode | Certificate sent | Fresh key exchange | Forward secrecy |
|---|---|---|---|
| Full handshake | Yes | Yes | Yes |
| `psk_dhe_ke` resumption | No | Yes | Yes, for data sent after it |
| `psk_ke` resumption | No | No | No |
| 0-RTT early data | No | Not yet | No |
:::

I saved a ticket with `-sess_out`, reconnected with `-sess_in` and `-trace`, and saw a ServerHello containing both `psk` and a 1120-byte `key_share`, followed by no certificate at all:

```text
Reused, TLSv1.3, Cipher is TLS_AES_256_GCM_SHA384
Negotiated TLS1.3 group: X25519MLKEM768
```

That is `psk_dhe_ke`: cheaper authentication, fresh key exchange. Note what resumption means for trust. You are relying on the check you did when the ticket was issued.

### 0-RTT can be replayed

With a suitable ticket, the client can put application data in its very first flight, encrypted under a key derived from the PSK alone. There is nothing from the server in that key, no fresh random, no new share. Anyone who records the flight can send it again.

:::mermaid
sequenceDiagram
    participant C as Client
    participant R as Recorder
    participant S as Server
    C->>R: ClientHello plus early data POST
    R->>S: forwarded unchanged
    S->>C: handshake continues
    Note over R: keeps a copy of the bytes
    R->>S: the identical bytes again
    Note over S: without anti-replay the POST runs twice
:::

I tried it against my own local server. A small relay recorded the bytes of a connection whose early data was `POST /transfer amount=100`, then I sent the identical bytes to the server a second time.

:::matrix
| `s_server -early_data` with | Times the server application received the POST |
|---|---|
| default (anti-replay on) | 1 |
| `-no_anti_replay` | 2 |
:::

:::callout danger "No key needed"
The attacker never learned a key or read a byte. In the second row the replayed connection failed a moment later with a decryption error, but by then the request had been delivered.
:::

OpenSSL's default defence is to make each ticket usable once. That needs server state, and across many servers or regions that state is hard to keep consistent. RFC 9846 is blunt about it: TLS gives no inherent replay protection for early data, implementations must not enable 0-RTT unless the application asks, and clients must only put replay-safe things in it. Even perfect server-side tracking cannot stop one case: the server rejects early data, the client retries after the handshake, and an attacker had also delivered the original to another instance.

So the application has to decide. [RFC 8470](https://www.rfc-editor.org/rfc/rfc8470.html) gives HTTP the tools:

:::icon-cards accent
shield | Client rule | A client must not send unsafe methods in early data.
network | Proxy rule | A proxy marks forwarded requests with Early-Data: 1.
clock | Server rule | A server can answer 425 Too Early to force a retry after the handshake.
:::

:::callout tip "What I would do with 0-RTT"
Leave it off until a measurement says the saved round trip matters. If it does, allow it at the edge only for GET requests that change nothing, forward the `Early-Data` header to the origin (nginx exposes `$ssl_early_data` for this), and return 425 for everything else. "It is a GET" is not enough if your GET has side effects.
:::

## SNI and Encrypted Client Hello

A server hosting many names has to pick a certificate before anything is encrypted, so the client states the name in the Server Name Indication (SNI) extension. In my capture, `demo.test` sat in readable ASCII at byte 151 of the ClientHello. TLS 1.3 encrypts the certificate, but the name it was chosen for is in the clear for anyone on the path.

Encrypted Client Hello fixes this. It was standardised in March 2026 as [RFC 9849](https://www.rfc-editor.org/rfc/rfc9849.html), with [RFC 9848](https://www.rfc-editor.org/rfc/rfc9848.html) defining how a server publishes its ECH public key in DNS HTTPS records. The client builds two ClientHellos. The inner one has the real name. It is encrypted and placed inside an outer one that names a shared public front.

:::diagram "Encrypted Client Hello puts the real name inside an envelope"
<svg viewBox="0 0 640 192" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="An inner ClientHello encrypted inside an outer ClientHello">
<rect x="10" y="10" width="620" height="150" rx="7" fill="none" stroke="var(--acc)" stroke-width="1.6"/>
<text x="24" y="32" text-anchor="start" fill="var(--acc)" font-family="var(--mono)" font-size="12" font-weight="600">ClientHelloOuter (readable on the path)</text>
<text x="24" y="54" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">server_name = shared public front</text>
<rect x="24" y="68" width="592" height="78" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.6" stroke-dasharray="5 4"/>
<text x="38" y="90" text-anchor="start" fill="var(--fnc)" font-family="var(--mono)" font-size="12" font-weight="600">encrypted_client_hello: ClientHelloInner</text>
<text x="38" y="112" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">server_name = the site you actually want</text>
<text x="38" y="132" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">sealed with the ECH public key from the DNS HTTPS record</text>
<text x="320" y="182" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11" font-weight="400">still visible: destination IP, timing, sizes, clear-text DNS</text>
</svg>
:::

:::grid
:::gitem Hides
Which site you want, among those behind that front.
:::
:::gitem Does not hide
The server's IP address. If one IP serves one site, or one configuration covers one name, there is no crowd to hide in.
:::
:::gitem DNS
If your DNS query travels in the clear, the name has already leaked.
:::
:::gitem GREASE
Clients without a configuration are also meant to send a fake ECH extension, so seeing the extension does not show that ECH is in use.
:::
:::

Chrome [shipped ECH in version 117](https://groups.google.com/a/chromium.org/g/blink-dev/c/CmlXjQeNWDI/m/hx-_4lNBAQAJ) and Firefox has had it [on by default since 119](https://support.mozilla.org/en-US/kb/faq-encrypted-client-hello). I could not confirm Safari's status from a primary source. On the server side, OpenSSL added support in 4.0.

## Post-quantum hybrid key exchange

The threat is "record now, decrypt later": someone stores your ciphertext and waits for a quantum computer able to break elliptic curve Diffie-Hellman. The answer is to run two key exchanges and feed both results into the key schedule, so an attacker must break both.

[RFC 10024](https://www.rfc-editor.org/rfc/rfc10024.html) (August 2026) defines three such groups. The common one, `X25519MLKEM768`, pairs X25519 with ML-KEM-768 and concatenates the two 32-byte secrets into one 64-byte input. ML-KEM is a key encapsulation mechanism: the client sends an encapsulation key, and the server returns a ciphertext containing a secret only the client can open.

:::diagram "A hybrid share is two shares side by side"
<svg viewBox="0 0 640 198" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Composition of the hybrid post-quantum key shares">
<text x="10" y="18" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="12" font-weight="600">X25519MLKEM768 key shares</text>
<text x="10" y="52" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">client share</text>
<rect x="110" y="30" width="430" height="34" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/>
<text x="325" y="52" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="600">ML-KEM-768 encapsulation key: 1184 bytes</text>
<rect x="544" y="30" width="86" height="34" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4"/>
<text x="587" y="45" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="10.5" font-weight="600">X25519</text>
<text x="587" y="58" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">32 B</text>
<text x="110" y="80" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">1216 bytes in total</text>
<text x="10" y="116" text-anchor="start" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">server share</text>
<rect x="110" y="94" width="430" height="34" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1.4"/>
<text x="325" y="116" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="11" font-weight="600">ML-KEM-768 ciphertext: 1088 bytes</text>
<rect x="544" y="94" width="86" height="34" rx="7" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="1.4"/>
<text x="587" y="109" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="10.5" font-weight="600">X25519</text>
<text x="587" y="122" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">32 B</text>
<text x="110" y="144" text-anchor="start" fill="var(--dim)" font-family="var(--mono)" font-size="10.5" font-weight="400">1120 bytes in total</text>
<rect x="10" y="160" width="620" height="30" rx="7" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="1"/>
<text x="320" y="179" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="11" font-weight="400">shared secret = ML-KEM 32 bytes + X25519 32 bytes = 64 bytes into HKDF</text>
</svg>
:::

:::matrix
| Group | Client share | Server share |
|---|---|---|
| X25519 | 32 bytes | 32 bytes |
| X25519MLKEM768 | 1216 bytes | 1120 bytes |
| SecP256r1MLKEM768 | 1249 bytes | 1153 bytes |
| SecP384r1MLKEM1024 | 1665 bytes | 1665 bytes |
:::

The cost is visible on the wire. These are handshake message sizes from my runs, with the same name and certificate:

:::matrix
| Client offers | ClientHello | ServerHello |
|---|---|---|
| OpenSSL 3.5.4 defaults (hybrid and X25519 shares) | 1537 bytes | 1210 bytes |
| `-groups X25519` only | 303 bytes | 122 bytes |
:::

:::now-progress
# message size, relative to the hybrid ClientHello
ClientHello, hybrid (1537 bytes) | 100 | acc
ServerHello, hybrid (1210 bytes) | 79 | blue
ClientHello, X25519 only (303 bytes) | 20 | purple
ServerHello, X25519 only (122 bytes) | 8 | warn
:::

:::callout warn "Watch old middleboxes"
A 1537-byte ClientHello no longer fits in one packet on a 1500-byte network. If new clients hang against an old middlebox or load balancer, look there first.
:::

Browser support is broad:

:::now-chips
*Chrome 131+
*Firefox desktop 132+
*Apple iOS 26 and macOS Tahoe 26
*OpenSSL 3.5+
:::

See the announcements for [Chrome](https://security.googleblog.com/2024/09/a-new-path-for-kyber-on-web.html), [Firefox](https://www.firefox.com/en-US/firefox/132.0/releasenotes/) and [Apple's platforms](https://support.apple.com/en-us/122756). Older libraries do not have it at all, so check what your servers negotiate rather than assume.

This protects confidentiality only. The signature in my handshake was still ECDSA, and public web certificates still use RSA or ECDSA. A forged signature is only useful against a live connection, not against one you recorded last year, so authentication is less urgent than key exchange. It is not solved.

:::section recent changes at a glance
:::

:::timeline
2029 | 47-day certificates | The shortest lifetime limit on the schedule arrives. | clock
2026 | RFC 10024 | Hybrid ML-KEM groups for TLS 1.3, in August. | chip | current
2026 | RFC 9846 | TLS 1.3 reissued in July, obsoleting RFC 8446. | book
2026 | RFC 9849 | Encrypted Client Hello standardised in March. | shield
:::

:::eyebrow part five · the limits
:::

## What TLS does not protect

:::quote "Gene Spafford"
Using encryption on the Internet is the equivalent of arranging an armored car to deliver credit card information from someone living in a cardboard box to someone living on a park bench.
:::

:::cards
:::card pink "The endpoints" "outside the tunnel"
- memory
- logs
Data is plaintext on both ends: in memory, logs, databases and error trackers.
:::
:::card amber "Past the terminator" "the next hop"
- CDN
- proxy
TLS ends at your CDN, load balancer or proxy. The next hop is protected only if you protect it. A corporate inspection proxy whose root is in your trust store is a man in the middle that passes every check, by design.
:::
:::card purple "Metadata" "what stays visible"
- IP
- timing
- size
TLS 1.3 lets an application pad records, but provides no defence against traffic analysis of its own.
:::
:::card blue "The application" "your code"
- injection
- cookies
SQL injection, stolen session cookies and broken access control travel over TLS just as smoothly.
:::
:::card teal "Caller identity" "needs client auth"
- mTLS
Without client authentication the server does not learn who is calling.
:::
:::card green "Exactly once" "needs idempotency"
- retries
Even without 0-RTT, a connection that drops after the server acts and before you read the reply leaves you not knowing. Use idempotency keys.
:::
:::

:::callout info "So, the three questions"
Could anyone in the middle read it? Not if the client verified the chain and the name, and every trusted root is one you meant to trust. Did we talk to the payments company? You talked to the holder of a key certified for that domain. Did the request arrive only once? TLS does not say.
:::

:::section when it breaks, start here
:::

:::matrix
| Symptom or alert | First thing to check |
|---|---|
| `unknown_ca` | Is the intermediate being served, and is the private root in this client's store? |
| `certificate_expired` | Did renewal run, and did the server reload the new file? |
| Hostname mismatch | Is the name you dial listed in `subjectAltName`? |
| `handshake_failure` | Do the two sides share a cipher suite and a group? |
| `protocol_version` | Is one side still limited to an old TLS version? |
| Client hangs after ClientHello | Is something on the path choking on a two-packet hello? |
:::

:::details "Commands worth keeping in a scratch file"
- `openssl s_client -connect host:443 -servername host -showcerts` shows what the server really sends.
- `openssl s_client ... -brief` summarises the protocol, suite, group and verification result.
- `openssl verify -CAfile root.pem -untrusted int.pem -verify_hostname name leaf.pem` checks a chain from files.
- `openssl x509 -in leaf.pem -noout -text` prints the extensions, including `subjectAltName` and `basicConstraints`.
:::

## Takeaways

:::icon-cards accent
shield | Three messages, three jobs | Key exchange gives secrecy, CertificateVerify gives identity, Finished gives integrity of the negotiation. Remove the middle one and the other two protect a conversation with anyone.
terminal | Validation is more than signatures | Name, dates, CA flag, key usage, path length. Use your platform's verifier and do not switch it off.
clock | Forgetting is the feature | Forward secrecy depends on erasing keys. Ticket keys, 0-RTT and key logs are the holes.
flag | Early data repeats | Treat 0-RTT data as something an attacker can send again.
network | New standards, clear limits | ECH and hybrid key exchange are standards now. ECH hides the name, not the address. Hybrid protects secrecy, not yet signatures.
:::

:::callout success "I would do this"
TLS 1.3 by default, automated renewal, the full chain served and tested from a clean client, certificate transparency monitoring, hybrid groups on, 0-RTT off.
:::

:::section tools used here
:::

:::stack
openssl s_server | the throwaway server
openssl s_client | captures messages, tickets and key logs
openssl verify | chain and name checks
Python cryptography | rechecks the signature and key exchange
hmac and hashlib | HKDF and Finished by hand
:::

## Further reading

- [RFC 9846: TLS 1.3](https://www.rfc-editor.org/rfc/rfc9846.html), especially section 7 (key schedule), section 8 (anti-replay) and appendix F (security properties)
- [RFC 8448: Example handshake traces](https://www.rfc-editor.org/rfc/rfc8448.html)
- [RFC 5280: X.509 certificates and path validation](https://www.rfc-editor.org/rfc/rfc5280.html)
- [RFC 9525: Service identity in TLS](https://www.rfc-editor.org/rfc/rfc9525.html)
- [RFC 8470: Using early data in HTTP](https://www.rfc-editor.org/rfc/rfc8470.html)
- [RFC 9849: TLS Encrypted Client Hello](https://www.rfc-editor.org/rfc/rfc9849.html)
- [RFC 10024: Hybrid ML-KEM key agreement for TLS 1.3](https://www.rfc-editor.org/rfc/rfc10024.html)
