## Each visitor is counted as themselves behind Cloudflare
- **The gateway reads the visitor's address from Cloudflare** and passes it on. Before, every app saw Cloudflare's own address, so readers who
  came through the same one shared their limits, and wrong passphrases from a stranger could lock the owner's sign-in for 15 minutes.
- **The address is believed only from Cloudflare.** Someone who connects to the server directly is the address they connect from.
- **An IPv6 visitor is their network, not one address,** because a single connection holds enough addresses to escape every limit.
- **A passkey still signs in while the passphrase is locked,** for when the wrong guesses come from the owner's own network.
- `deploy/test_gateway.py` runs the real gateway with callers from inside and outside Cloudflare's addresses.
- The server's address is out of the docs of this public repository.
