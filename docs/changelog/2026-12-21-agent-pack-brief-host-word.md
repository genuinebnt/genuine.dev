## Agent-pack no longer names a host word
- `agent-pack`'s change brief used the word `slug` for its branch-name helper, which `scripts/check-agent-crates.py` rejects in agent crates (the harness takes host concepts as data). The method is now `label` and the local is `joined`; behaviour is unchanged (`brief` tests 9/9). Why: the check failed the backend lint job on every commit since #576.
