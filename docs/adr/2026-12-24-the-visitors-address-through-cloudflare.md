# The visitor's address comes from Cloudflare, and only from Cloudflare

- Date: 2026-12-24
- Status: ✅ accepted
- Supersedes: none

## Context
Cloudflare stands in front of the server, so the gateway's caller is always one of Cloudflare's machines. The gateway told the apps that
address, and every limit per visitor (sign-in, questions to the assistant, comments, search, the newsletter) was shared by strangers.

## Decision
- **The gateway takes the address from `CF-Connecting-IP`, and only when the caller is in Cloudflare's published ranges.** The ranges are
  written in `gateway/Caddyfile`. Anyone else is the address they connect from.
- **Each app gets one address in `X-Forwarded-For`,** and the real host and scheme, all set by the gateway: from a trusted caller Caddy would
  otherwise pass on whatever the visitor claimed. The API still reads the last entry, and only from its own network.
- **An IPv6 visitor is their /64 network** in the API (`infra::ratelimit`).
- **Passkey sign-in has its own lock,** apart from the passphrase's, as confirming with the passphrase already had.

## Why
- **`X-Forwarded-For` from Cloudflare** starts with whatever the visitor sent. `CF-Connecting-IP` is one value that Cloudflare always sets.
- **Believing the header from anyone** would let a visitor who reaches the server directly pick a new address for each request.
- **Fetching the ranges at run time** needs a gateway built with a plugin. They rarely change, and a missing one only brings back the shared
  count for the visitors who come through it.
- **Without the /64,** seeing real addresses would have weakened the sign-in lock: one IPv6 connection could guess from a new address each time.
- **Refusing everyone who does not come through Cloudflare** is a separate step on the server's firewall and is not taken here.
