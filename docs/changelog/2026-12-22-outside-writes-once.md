## A write to an outside server is named, and a lost answer is said to be one

- A write through a contract's web API or MCP server carries a key made from its call (header `Idempotency-Key`, or `_meta` for MCP), so a server that knows such keys does it once. The key is a hash: it says nothing about the run.
- When the answer to a write is lost or a tool with an effect runs out of time, the assistant is told that the work may have been done all the same and to look before it asks again. Before, it read as a plain failure, which invited a second write.
