## Fix the agent host-word check failing lint again
- Two doc comments in `agent-pack/src/spec_check.rs` said "editor" and `vet.rs` said "post" (a verb in a list and a sentence), which `scripts/check-agent-crates.py` bans from agent crates, so Backend lint was red on master. Reworded; no code change.
