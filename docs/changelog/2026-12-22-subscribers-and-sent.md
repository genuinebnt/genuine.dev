## Subscribers and sent email in Settings → Newsletter

- Subscribers list: find an address, see what each reader gets and whether they confirmed, remove one (which erases the address from the send log too), and export everyone as CSV. The routes that carry addresses are never offered to the assistant.
- CSV cells that a spreadsheet would run as a formula are written as text.
- Sent: the last posts and digests that went out, with how many were sent, are waiting or were given up on. The assistant can read this one, because it holds no addresses.
- `lib/saveFile.ts` is the one place that turns an answer into a download; the content export uses it too.
