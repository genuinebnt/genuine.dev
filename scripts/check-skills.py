#!/usr/bin/env python3
"""Keeps the assistant's shipped skills honest (docs/AGENT-PLAN.md §3):

    python3 scripts/check-skills.py

1. Every skill file under backend/src/infra/agent/domains/ has front matter with a name and a description, and the name
   matches the file name.
2. Every skill has a Verification section, so it says how to tell the work is right.
3. Every link in a skill that points at a file (not a web address or an anchor) names a file that exists, with the path
   read from the repository root.
4. Every skill file is listed by exactly one contract's `include.skills`, so a file that is never loaded cannot sit there.

The binary checks the same text again at start-up (agent-spec's `Skill::parse`); this runs before a build and reads the
links, which the binary cannot.
"""
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
DOMAINS = ROOT / "backend" / "src" / "infra" / "agent" / "domains"
LINK = re.compile(r"\[[^\]]*\]\(([^)\s]+)\)")


def front_matter(text):
    lines = text.splitlines()
    if not lines or lines[0].strip() != "---":
        return None
    fields = {}
    for line in lines[1:]:
        if line.strip() == "---":
            return fields
        key, _, value = line.partition(":")
        fields[key.strip()] = value.strip()
    return None


def problems_in(path):
    text = path.read_text()
    found = []
    fields = front_matter(text)
    if fields is None:
        return [f"{path.name}: no front matter between two `---` lines"]
    for key in ("name", "description"):
        if not fields.get(key):
            found.append(f"{path.name}: front matter has no `{key}`")
    if fields.get("name") and fields["name"] != path.stem:
        found.append(f"{path.name}: the name `{fields['name']}` must match the file name")
    if not re.search(r"^#{1,6}\s+Verification\s*$", text, re.MULTILINE):
        found.append(f"{path.name}: no Verification section")
    for target in LINK.findall(text):
        if re.match(r"^(https?:|mailto:|#)", target):
            continue
        if not (ROOT / target.split("#")[0]).exists():
            found.append(f"{path.name}: the link `{target}` names no file")
    return found


def listed_skills():
    listed = {}
    for contract in DOMAINS.glob("*/domain.json"):
        grants = json.loads(contract.read_text()).get("include", {}).get("skills", [])
        for grant in grants:
            listed.setdefault((contract.parent / grant["path"]).resolve(), []).append(contract.parent.name)
    return listed


def main():
    problems = []
    files = sorted(DOMAINS.glob("*/*.md"))
    listed = listed_skills()
    for path in files:
        problems.extend(problems_in(path))
        owners = listed.get(path.resolve(), [])
        if len(owners) != 1:
            problems.append(f"{path.name}: listed by {len(owners)} contracts; it must be listed by exactly one")
    for path in listed:
        if not path.exists():
            problems.append(f"{path.name}: a contract lists it but the file does not exist")
    if problems:
        print("\n".join(problems))
        sys.exit(1)
    print(f"skills ok: {', '.join(p.stem for p in files)}")


main()
