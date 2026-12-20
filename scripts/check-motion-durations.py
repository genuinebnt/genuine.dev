#!/usr/bin/env python3
"""Fails when a change adds a raw duration to the stylesheets. CI runs it against the previous commit (or a PR's base):

    python3 scripts/check-motion-durations.py <base-rev>

Every transition and animation takes its time from the motion tokens (`--dur-fast`, `--dur`, `--dur-slow`,
`--stagger`; docs/redesign/MOTION.md), because the tokens carry `--motion-scale` ("Slow motion ×5", Calm, Reduce
motion) and the one TypeScript export that script-driven motion shares. A raw `0.25s` or `180ms` keeps ignoring
all of that. The existing stylesheets are converted as files are touched, so only *added* lines are checked: the
old count only goes down. A duration that is deliberately fixed (a loop that is a texture, a 6 s sheen, a delay
that is a position and not a speed) carries `/* motion: <why> */` or `// motion: <why>` on the same line.
"""
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
STYLES = "frontend/styles"

TIMING_PROPERTY = re.compile(r"(?<![\w-])(?:transition(?:-duration|-delay)?|animation(?:-duration|-delay)?)\s*:")
RAW_TIME = re.compile(r"(?<![\w.-])(?:\d+\.?\d*|\.\d+)m?s\b")
EXEMPT = re.compile(r"(?://|/\*)\s*motion:")
ZERO_TIME = re.compile(r"^0*\.?0*m?s$")


def raw_durations(declaration: str) -> list[str]:
    """The raw times in a declaration, once the tokens (`var(--dur…)`) are taken out of it."""
    without_tokens = re.sub(r"var\(--[\w-]+(?:\s*,[^)]*)?\)", "", declaration)
    return [time for time in RAW_TIME.findall(without_tokens) if not ZERO_TIME.match(time)]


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


def violations(path: str, text: str) -> list[str]:
    if not path.endswith(".scss") or EXEMPT.search(text):
        return []
    code = text.split("//")[0]
    # A line can hold several declarations (`a { transition: …; } b { … }`), so each `property: value;` is judged alone.
    return [
        time
        for declaration in re.split(r"[;{}]", code)
        if TIMING_PROPERTY.search(declaration)
        for time in raw_durations(declaration)
    ]


def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__)
        return 2
    problems = [
        f"{path}:{number}: {', '.join(found)} in {text.strip()}"
        for path, number, text in added_lines(sys.argv[1])
        if (found := violations(path, text))
    ]
    for problem in problems:
        print(f"raw duration (use var(--dur-fast | --dur | --dur-slow | --stagger)): {problem}")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
