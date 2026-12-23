# The writing checker runs in a process of its own

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: the "runs in-process" part of 025

## Context
Harper's dictionary takes about 100 MB once read, and stays until the process ends: the library keeps it in a static that
nothing can free. The API is held to 256 MB. Measured there, one spelling check took it from 40 MB to 186 MB for good, and the
assistant's runs may hold up to 96 MB more. Past the limit the system kills the API, which is every page of the site.

## Decision
- The server starts a second copy of its own program (`genuine-dev grammar-worker`) with the first check, talks to it over its
  input and output (one JSON line each way), and lets it end after two quiet minutes. `infra::grammar_worker` owns it.
- The copy asks the system to be the first process ended when the container is out of memory. A check that finds it gone
  starts another and asks again.
- It is started with an empty environment, because the server's holds secrets and the checker needs none.
- Tests and commands that end anyway check in their own process.

## Why
- Only a process that ends gives this memory back. Dropping the lint rules and trimming the heap returned about 30 MB of the
  146; building the library without its thesaurus made no difference.
- The first check after a pause waits for the dictionary to be read again, a fraction of a second. Two minutes is longer than
  the pause between two paragraphs, so a writing session pays it once.
- A container of its own was rejected: one more service to deploy, monitor and size, for a thing that sleeps most of the day.
- A bigger limit was rejected: the machine has 4 GB for Postgres, two sites and the sandbox, and the memory was idle.
