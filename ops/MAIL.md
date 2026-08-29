# Mail

The blog sends two kinds of email: newsletter confirmations (double opt-in) and
new-post announcements. It sends nothing else, and it receives nothing.

Both go through `AppMailer` (`backend/src/infra/mailer.rs`), which needs **all
four** of `SMTP_HOST`, `SMTP_USERNAME`, `SMTP_PASSWORD` and `MAIL_FROM` to be
non-empty. If any one is missing it silently falls back to `LogMailer`, which
writes the message to the log and returns success — which is why subscribing
appears to work today while no mail is ever sent.

## Why this box does not run a mail server

Hetzner blocks **outbound port 25** by default, so an MTA here would accept mail
and then fail to deliver every message. Verified from the box:

    outbound 25  -> blocked        (Hetzner egress filter, not ufw)
    outbound 587 -> open           (relays work)
    PTR          -> static.227.108.224.46.clients.your-server.de

That PTR is generic Hetzner reverse DNS. Even with port 25 unblocked, mail from
a fresh IP with generic rDNS and no sending reputation lands in spam. So:
**receiving is forwarded, sending is relayed.** Nothing mail-related runs on the
VPS, and no firewall change is needed — ufw already allows outbound.

## Receiving — Cloudflare Email Routing (free)

Dashboard → the domain → **Email** → **Email Routing** → Enable.

Add a route: `hello@genuinebasil.dev` → your Gmail, then confirm from the
verification mail Cloudflare sends to that Gmail.

Enabling it replaces the MX record. The old one pointed at
`mail.genuinebasil.dev` → this VPS, where nothing listens on 25, so mail to the
domain was failing after the retry window. Cloudflare's own MX records fix that.

## Sending — a relay

Any provider with a free tier and DKIM for a custom domain. Resend (3k/month) or
Brevo (300/day) both cover a personal newsletter comfortably. Sign up, verify
`genuinebasil.dev`, and take the DKIM records they give you.

Then on the VPS, in `/home/deploy/genuine.dev/.env`:

    SMTP_HOST=<provider smtp host>
    SMTP_PORT=587
    SMTP_USERNAME=<provider username>
    SMTP_PASSWORD=<provider api key>
    MAIL_FROM=hello@genuinebasil.dev

and restart the backend so it re-reads them:

    cd ~/genuine.dev && docker compose -f docker-compose.prod.yml up -d backend

`MAIL_FROM` must be at `genuinebasil.dev`, not a Gmail address. DKIM signs for
the domain you control; a `From:` at gmail.com cannot be aligned with it, and
receivers drop the mismatch.

## DNS — the part that is easy to get wrong

**There must be exactly one SPF record.** Two `v=spf1` TXT records on the same
name is a permanent error, and receivers treat the whole check as failed. Both
Cloudflare Routing and the relay want to be in SPF, so they go in one record,
merged:

    v=spf1 include:_spf.mx.cloudflare.net include:<relay's spf> -all

The current record is `v=spf1 ip4:46.224.108.227 -all`, authorising this VPS.
That entry can go: with port 25 blocked the box cannot send mail directly, so it
is authorising a host that has no way to use the permission.

DMARC is already there and can stay as it is while things bed in:

    v=DMARC1; p=none; rua=mailto:genuine.basilnt@gmail.com

`p=none` reports without enforcing. Once the reports come back clean for a few
weeks, tighten to `p=quarantine`.

## Replying as the domain

Cloudflare Routing forwards inbound mail but cannot send. To reply as
`hello@genuinebasil.dev` from Gmail: Settings → Accounts → **Send mail as**, and
give it the same relay SMTP credentials. Inbox stays Gmail, identity is the
domain.

## Checking it works

    # from the VPS, confirm the backend picked up all four
    docker exec genuinedev-backend-1 sh -c 'echo "${SMTP_HOST:+host set}${SMTP_HOST:-HOST MISSING}"'

    # subscribe, then watch the outbox drain
    curl -s -X POST https://blog.genuinebasil.dev/api/newsletter/subscribe \
      -H 'Content-Type: application/json' -d '{"email":"you@example.com"}'

    docker exec genuinedev-postgres-1 psql -U folio -d folio -c \
      'select event_type, attempts, published_at, last_error from outbox order by created_at desc limit 5'

A row with `published_at` set was delivered. A row with `last_error` and a rising
`attempts` is being retried with backoff; after six attempts it stops being
claimed and stays in the table with the reason, rather than disappearing.
