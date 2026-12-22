# The owner check sits in front of the admin API, and one rule says which addresses may be called

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
Each admin handler asked for the owner itself (`AuthUser` in its arguments). Nothing failed when one forgot, and axum cannot
list its routes, so the test that watched this held a list kept by hand. Two functions decided whether an address is private:
`linkcheck` had one, the AI settings another, and the second missed addresses written as IPv6.

## Decision
- **`auth::owner_only` is a layer on the whole router.** A matched route under `/api/admin/` needs a valid sign-in before its
  handler runs. Handlers keep `AuthUser`, because they need to know who asks. The test reads the `/admin/…` addresses out of
  the source, so a new route is covered without being added anywhere.
- **`domain::public_address::is_public_address` is the only rule for addresses**: links, fetched pages, the model address in
  settings and outside servers. `agent-connect` is given it as `Options::may_reach` and asks about the address a name resolved
  to on every new connection, so a name that later points at a private address is refused too.
- **Keys are recognised by shape** as well as by value, in one hook (`KeyShapes`) that also does the masking the code tools had.
- **An argument text that is not one whole object is a mistake to send back**, never something to repair or guess from.
- **Call ids are the harness's own once an answer arrives.** An id already used in the conversation is renamed, because results,
  the owner's answers and the side-effect ledger are found by it.

## Consequences
- A model running on a private or carrier-shared address (such as Tailscale's 100.64.0.0/10) cannot be set as the owner's model
  address any more. Private ones were refused before too.
- A new address under `/api/admin/` that must be open to others needs its own prefix.
- Text that looks like a key but is not is shown to the model as `[key hidden]`. Documented example keys and JWTs are left alone.
