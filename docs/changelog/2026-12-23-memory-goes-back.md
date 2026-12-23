## The server stays well under its memory limit
- `heap.rs`: large buffers go back to the machine when they are freed, at most eight heaps, and a trim once a minute. In a container of 256 MB the server had been ended by the kernel in two of four long sessions with the assistant (ADR 2026-12-23-memory-goes-back).
- The writing checker's process gives back 30 of its 150 MB once the dictionary is read.
- "Read it finished" asks the writing checker's process which words exist. It read the dictionary in the server itself, which kept about 100 MB for good.
- `docker-compose.prod.yml` passes `AGENT_DOMAINS_DIR` (read from `./agent-domains`) and `AGENT_ALLOWED_ORIGINS`, so extra packs work on the deployed site; before, the settings never reached the server.
- CI runs every test even after one fails, so one run shows every failure, and fails a crate whose documentation has a broken link.
