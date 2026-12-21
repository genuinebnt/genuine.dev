#!/usr/bin/env python3
"""Keeps the agent harness crates reusable by any app (docs/AGENT-PLAN.md §33, docs/AGENT-CONTRACTS.md):

    python3 scripts/check-agent-crates.py

1. Layers: each agent-* crate may depend only on the agent-* crates its layer allows (the table below). A new agent crate
   must be added to the table, so its place in the layering is a decision, not an accident.
2. Banned dependencies: domain and application crates may not pull in a database, web framework, model SDK, HTTP client or
   thread pool, even indirectly. Adapters are where those live.
3. No host: no agent crate depends on the host application or its render and runner crates.
4. No host words: non-test source of an agent crate may not name the host's own concepts (blog, post, slug, editor...).
   The harness takes those as data from the host, so another app can use it unchanged.
"""
import json
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BACKEND = ROOT / "backend"

# crate -> (layer, internal crates it may depend on)
ALLOWED = {
    "agent-core": ("domain", set()),
    "agent-spec": ("domain", {"agent-core"}),
    "agent-pack": ("domain", {"agent-core", "agent-spec"}),
    # Saved routines (plan §45): definitions, schedule maths and the missed, overlap and failure rules; no IO.
    "agent-workflow": ("domain", set()),
    # Insights engine (plan §38): detector trait, finding lifecycle and ranking; knows nothing about posts, so no agent-* deps.
    "agent-insights": ("domain", set()),
    "agent-ports": ("application", {"agent-core"}),
    "agent-domain": ("application", {"agent-core", "agent-pack", "agent-ports", "agent-spec"}),
    # The one place that talks to servers outside the app; it answers `agent-domain`'s dispatch port for connector targets.
    "agent-connect": ("connector-adapter", {"agent-core", "agent-domain", "agent-ports"}),
    # Runs sandboxed WebAssembly tools (plan §58 rung 9); answers the dispatch port for `wasm` targets. Linked by the runner
    # service, never by the API.
    "agent-wasm": ("sandbox-adapter", {"agent-core", "agent-domain", "agent-ports"}),
    "agent-runtime": ("application", {"agent-core", "agent-ports", "agent-spec"}),
    "agent-testkit": ("support", {"agent-core", "agent-ports"}),
    "agent-store-postgres": ("store-adapter", {"agent-core", "agent-ports"}),
    "agent-model-rig": ("model-adapter", {"agent-core", "agent-ports"}),
    "agent-example-host": (
        "example",
        {"agent-core", "agent-ports", "agent-spec", "agent-pack", "agent-runtime", "agent-testkit"},
    ),
}

IO = {"sqlx", "axum", "hyper", "reqwest", "rig-core", "rig-agent", "tokio", "rayon", "tower", "tower-http"}
BANNED = {
    "domain": IO,
    "application": {"sqlx", "axum", "hyper", "reqwest", "rig-core", "rig-agent", "rayon", "tower", "tower-http"},
    "support": {"sqlx", "axum", "rig-core", "rig-agent", "reqwest"},
    "example": {"sqlx", "axum", "rig-core", "rig-agent", "reqwest"},
    # An adapter owns one outside technology; it must not reach for a second one.
    "store-adapter": {"axum", "rig-core", "rig-agent", "reqwest"},
    "model-adapter": {"sqlx", "axum", "rig-agent"},
    "connector-adapter": {"sqlx", "axum", "rig-core", "rig-agent"},
    "sandbox-adapter": {"sqlx", "axum", "hyper", "reqwest", "rig-core", "rig-agent"},
}

HOST_CRATES = {"genuine-dev", "genuine-render", "genuine-render-wasm", "genuine-runner"}
# `POST` in capitals is the HTTP method, not the host's posts.
HOST_WORDS = re.compile(r"\b(genuine|blog|blogs|slug|slugs|editor|newsletter)\b", re.IGNORECASE)
HOST_POSTS = re.compile(r"\b(post|posts|Post|Posts)\b")


def metadata():
    out = subprocess.run(
        ["cargo", "metadata", "--format-version", "1", "--locked"],
        cwd=BACKEND, check=True, capture_output=True, text=True,
    ).stdout
    return json.loads(out)


def normal_closure(meta, root_id):
    """Every package reachable through normal (non-dev, non-build) dependencies."""
    nodes = {node["id"]: node for node in meta["resolve"]["nodes"]}
    names = {pkg["id"]: pkg["name"] for pkg in meta["packages"]}
    seen, stack, direct = set(), [root_id], set()
    while stack:
        current = stack.pop()
        for dep in nodes[current]["deps"]:
            if not any(kind["kind"] is None for kind in dep["dep_kinds"]):
                continue
            if current == root_id:
                direct.add(names[dep["pkg"]])
            if dep["pkg"] not in seen:
                seen.add(dep["pkg"])
                stack.append(dep["pkg"])
    return direct, {names[p] for p in seen}


def non_test_source(path):
    """Source lines before the first `#[cfg(test)]`; test modules sit at the end of a file by convention."""
    kept = []
    for line in path.read_text().splitlines():
        if line.strip().startswith("#[cfg(test)]"):
            break
        kept.append(line)
    return kept


def check_host_words(crate_dir, name):
    problems = []
    for path in sorted((crate_dir / "src").rglob("*.rs")):
        if path.name.endswith("_tests.rs") or path.name == "tests.rs":
            continue
        for number, line in enumerate(non_test_source(path), start=1):
            match = HOST_WORDS.search(line) or HOST_POSTS.search(line)
            if match:
                relative = path.relative_to(ROOT)
                problems.append(f"{name}: host word '{match.group(0)}' at {relative}:{number}: {line.strip()}")
    return problems


def main():
    meta = metadata()
    packages = {pkg["name"]: pkg for pkg in meta["packages"]}
    members = {pkg["name"] for pkg in meta["packages"] if pkg["id"] in set(meta["workspace_members"])}
    agent_crates = sorted(name for name in members if name.startswith("agent-"))
    problems = []

    for name in agent_crates:
        if name not in ALLOWED:
            problems.append(f"{name}: not in the layering table of scripts/check-agent-crates.py; add it with its layer")
    for name in sorted(set(ALLOWED) - set(agent_crates)):
        problems.append(f"{name}: listed in the layering table but is not a workspace member")

    for name in agent_crates:
        if name not in ALLOWED:
            continue
        layer, allowed_internal = ALLOWED[name]
        direct, closure = normal_closure(meta, packages[name]["id"])
        for dependency in sorted(d for d in direct if d.startswith("agent-") and d not in allowed_internal):
            problems.append(f"{name} ({layer}) may not depend on {dependency}")
        for dependency in sorted(closure & HOST_CRATES):
            problems.append(f"{name} depends on the host crate {dependency}")
        for dependency in sorted(closure & BANNED[layer]):
            problems.append(f"{name} ({layer}) depends on {dependency}, which belongs in an adapter crate")
        problems += check_host_words(pathlib.Path(packages[name]["manifest_path"]).parent, name)

    if problems:
        print("agent crate check failed:\n  " + "\n  ".join(problems))
        sys.exit(1)
    print(f"agent crate check ok: {', '.join(agent_crates)}")


if __name__ == "__main__":
    main()
