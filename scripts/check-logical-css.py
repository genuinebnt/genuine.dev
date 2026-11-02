#!/usr/bin/env python3
"""Fails when a change adds a physical-direction property to the stylesheets. CI runs it against the previous
commit (or a PR's base):

    python3 scripts/check-logical-css.py <base-rev>

Right-to-left readers need `margin-inline-start`, `inset-inline-end`, `text-align: start` and friends, which flip
with `dir`. The existing stylesheets are converted in passes as files are touched (docs/IMPROVEMENT-PLAN.md, RTL
support), so only *added* lines are checked: new code starts logical and the old count only goes down.
A line that is deliberately physical (a canvas, code, a graph) carries `/* physical: <why> */`.
"""
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
STYLES = "frontend/styles"

PHYSICAL = re.compile(
    r"(?<![\w-])(?:margin|padding)-(?:left|right)\s*:"
    r"|(?<![\w-])(?:left|right)\s*:"
    r"|text-align\s*:\s*(?:left|right)\b"
    r"|(?<![\w-])float\s*:\s*(?:left|right)\b"
    r"|border-(?:left|right)(?:-\w+)?\s*:"
    r"|border-(?:top|bottom)-(?:left|right)-radius\s*:"
)


def added_lines(base: str) -> list[tuple[str, int, str]]:
    diff = subprocess.run(
        ["git", "diff", "--unified=0", base, "--", STYLES],
        cwd=ROOT, check=True, capture_output=True, text=True,
    ).stdout
    found, path, line = [], "", 0
    for raw in diff.splitlines():
        if raw.startswith("+++ b/"):
            path = raw[6:]
        elif raw.startswith("@@"):
            line = int(re.search(r"\+(\d+)", raw).group(1)) - 1
        elif raw.startswith("+") and not raw.startswith("+++"):
            line += 1
            found.append((path, line, raw[1:]))
    return found


def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__)
        return 2
    problems = [
        f"{path}:{number}: {text.strip()}"
        for path, number, text in added_lines(sys.argv[1])
        if path.endswith(".scss") and PHYSICAL.search(text.split("//")[0]) and "physical:" not in text
    ]
    for problem in problems:
        print(f"physical direction (use the logical property): {problem}")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
