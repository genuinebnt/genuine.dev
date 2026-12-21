#!/usr/bin/env python3
"""Keeps docs/AGENT-INVARIANTS.md honest (docs/AGENT-PLAN.md §59, R9):

    python3 scripts/check-agent-invariants.py

Every table row is `| I<n> | statement | `path::test_name` |`. The script fails when an id is repeated or out of order,
a row names no test, the file does not exist under backend/crates, or the file has no test function of that name.
"""
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
DOC = ROOT / "docs" / "AGENT-INVARIANTS.md"
CRATES = ROOT / "backend" / "crates"
ROW = re.compile(r"^\|\s*(I\d+)\s*\|(.*)\|\s*(.*?)\s*\|\s*$")


def main() -> int:
    problems = []
    seen = []
    for number, line in enumerate(DOC.read_text().splitlines(), start=1):
        row = ROW.match(line)
        if not row:
            continue
        ident, _statement, cited = row.groups()
        if ident in seen:
            problems.append(f"line {number}: {ident} is used twice")
        seen.append(ident)
        match = re.fullmatch(r"`([\w./-]+)::(\w+)`", cited)
        if not match:
            problems.append(f"line {number}: {ident} cites no test as `path::name`")
            continue
        path, name = match.groups()
        source = CRATES / path
        if not source.is_file():
            problems.append(f"line {number}: {ident} cites {path}, which does not exist")
        elif not re.search(rf"\bfn {re.escape(name)}\b", source.read_text()):
            problems.append(f"line {number}: {ident} cites {name}, which is not a function in {path}")
    numbers = [int(ident[1:]) for ident in seen]
    if numbers != sorted(numbers):
        problems.append("ids are not in increasing order")
    if not seen:
        problems.append("no invariants found")
    for problem in problems:
        print(f"AGENT-INVARIANTS: {problem}")
    if problems:
        return 1
    print(f"agent invariants: {len(seen)} cited tests exist")
    return 0


if __name__ == "__main__":
    sys.exit(main())
