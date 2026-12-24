#!/usr/bin/env python3
"""Collision-free changelog entries, ADRs and migrations.

Parallel threads used to fight over three shared "next free" spots: the top of docs/CHANGELOG.md, the next ADR
number and the next migration number. Each thing now lives in its own file named so that two threads can never
pick the same one:

    python3 scripts/entries.py new changelog <slug>   docs/changelog/YYYY-MM-DD-<slug>.md
    python3 scripts/entries.py new adr <slug>         docs/adr/YYYY-MM-DD-<slug>.md   (its id is the file name)
    python3 scripts/entries.py new migration <slug>   backend/migrations/YYYYMMDDHHMMSS_<slug>.sql
    python3 scripts/entries.py build-changelog [--write]   all entries, newest first, then the frozen archive
    python3 scripts/entries.py check [--base REV]     names and shapes are valid; ids are unique; with --base,
                                                      nothing new is written into the frozen archive or ADR table

See docs/changelog/README.md and docs/adr/README.md. `check` runs in CI and in `just check-docs`; it also asks
that docs/ARCHITECTURE.md names every table the migrations make.
"""
import argparse
import datetime
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
CHANGELOG_DIR = ROOT / "docs" / "changelog"
CHANGELOG_ARCHIVE = ROOT / "docs" / "CHANGELOG.md"
ADR_DIR = ROOT / "docs" / "adr"
ARCHITECTURE = ROOT / "docs" / "ARCHITECTURE.md"
MIGRATIONS = ROOT / "backend" / "migrations"

SLUG = r"[a-z0-9]+(?:-[a-z0-9]+)*"
ENTRY_NAME = re.compile(rf"^(\d{{4}}-\d\d-\d\d)-({SLUG})\.md$")
# Numbered migrations (0001..0109) are history; everything after them is timestamped. Both are plain sqlx
# versions, and sqlx applies any migration it has not seen yet whatever its position, so a timestamp merged
# "late" still runs.
LEGACY_MIGRATION = re.compile(r"^(\d{4})_([a-z0-9_]+)\.sql$")
TIMESTAMPED_MIGRATION = re.compile(r"^(\d{14})_([a-z0-9_]+)\.sql$")
LAST_NUMBERED_MIGRATION = 109
ADR_STATUS = re.compile(r"^- Status: (✅ accepted|⏳ proposed|⛔ superseded by \S+)\s*$", re.M)
LEGACY_ADR_ROW = re.compile(r"^\| (\d{3}[a-z]?) \| \d{4}-\d\d-\d\d \|")

ADR_TEMPLATE = """# {title}

- Date: {date}
- Status: ⏳ proposed
- Supersedes: none

## Context
What forced the decision.

## Decision
What is now true, in the present tense.

## Why
The reasons, and what was rejected.
"""

CHANGELOG_TEMPLATE = """## {title}
- What changed, and why when it is not obvious.
"""


def today():
    return datetime.datetime.now(datetime.timezone.utc).date().isoformat()


def require_slug(slug):
    if not re.fullmatch(SLUG, slug):
        sys.exit(f"slug {slug!r} must be lowercase words joined by '-'")


def create(path, text):
    if path.exists():
        sys.exit(f"{path.relative_to(ROOT)} already exists")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text)
    print(path.relative_to(ROOT))


def new_entry(kind, slug, title):
    require_slug(slug)
    heading = title or slug.replace("-", " ").capitalize()
    if kind == "changelog":
        create(CHANGELOG_DIR / f"{today()}-{slug}.md", CHANGELOG_TEMPLATE.format(title=heading))
    elif kind == "adr":
        create(ADR_DIR / f"{today()}-{slug}.md", ADR_TEMPLATE.format(title=heading, date=today()))
    else:
        stamp = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S")
        create(MIGRATIONS / f"{stamp}_{slug.replace('-', '_')}.sql", "-- Additive only: see docs/DEPLOY.md.\n")


def changelog_entries():
    """(date, name, text) for each file, newest first."""
    entries = []
    for path in CHANGELOG_DIR.glob("*.md"):
        match = ENTRY_NAME.match(path.name)
        if match:
            entries.append((match.group(1), path.name, path.read_text().strip()))
    return sorted(entries, reverse=True)


def build_changelog():
    parts = []
    for date, _, text in changelog_entries():
        heading, _, body = text.partition("\n")
        parts.append(f"## {date} — {heading.removeprefix('## ')}\n{body}".rstrip())
    archive = re.sub(r"<!-- frozen-note -->.*?<!-- /frozen-note -->\n\n?", "", CHANGELOG_ARCHIVE.read_text(), flags=re.S)
    # The archive keeps its own title and intro; entries go between that intro and its first dated section.
    intro, marker, history = archive.partition("\n## 2")
    return intro.rstrip() + "\n\n" + "\n\n".join(parts) + "\n\n" + (marker + history).lstrip("\n")


def check_entry_files(directory, label, problems, require_status=False):
    for path in sorted(directory.glob("*.md")):
        if path.name == "README.md":
            continue
        if not ENTRY_NAME.match(path.name):
            problems.append(f"{label}: {path.name} must be named YYYY-MM-DD-<slug>.md")
            continue
        text = path.read_text()
        if require_status:
            if not text.startswith("# "):
                problems.append(f"{label}: {path.name} must start with a '# <decision>' line")
            if not ADR_STATUS.search(text):
                problems.append(f"{label}: {path.name} needs a '- Status: ✅ accepted|⏳ proposed|⛔ superseded by <id>' line")
        elif not text.startswith("## "):
            problems.append(f"{label}: {path.name} must start with a '## <title>' line")


def check_legacy_adr_ids(problems):
    seen = {}
    for number, line in enumerate(ARCHITECTURE.read_text().splitlines(), 1):
        match = LEGACY_ADR_ROW.match(line)
        if not match:
            continue
        adr_id = match.group(1)
        if adr_id in seen:
            problems.append(f"ADR {adr_id} appears on ARCHITECTURE.md lines {seen[adr_id]} and {number}; new ADRs go in docs/adr/")
        seen[adr_id] = number


def check_migration_names(problems):
    versions = {}
    for path in sorted(MIGRATIONS.glob("*.sql")):
        legacy, stamped = LEGACY_MIGRATION.match(path.name), TIMESTAMPED_MIGRATION.match(path.name)
        if legacy and int(legacy.group(1)) <= LAST_NUMBERED_MIGRATION:
            version = int(legacy.group(1))
        elif stamped:
            version = int(stamped.group(1))
        else:
            problems.append(
                f"migration {path.name}: name it YYYYMMDDHHMMSS_<snake_case>.sql "
                f"(`python3 scripts/entries.py new migration <slug>`); numbered ones ended at {LAST_NUMBERED_MIGRATION:04d}"
            )
            continue
        if version in versions:
            problems.append(f"migrations {versions[version]} and {path.name} share version {version}")
        versions[version] = path.name


def check_drawn_tables(problems):
    """Every table the migrations leave behind is named in ARCHITECTURE.md, so its diagram never falls behind."""
    tables = set()
    for migration in sorted(MIGRATIONS.glob("*.sql")):
        code = re.sub(r"--[^\n]*", "", migration.read_text())
        tables |= set(re.findall(r"\bcreate\s+table\s+(?:if\s+not\s+exists\s+)?(\w+)", code, re.I))
        tables -= set(re.findall(r"\bdrop\s+table\s+(?:if\s+exists\s+)?(\w+)", code, re.I))
    drawn = set(re.findall(r"\w+", ARCHITECTURE.read_text()))
    for table in sorted(tables - drawn):
        problems.append(f"the table {table} is not in the diagram of docs/ARCHITECTURE.md; add a line that says what it holds")


def git(*args):
    return subprocess.run(["git", *args], cwd=ROOT, check=True, capture_output=True, text=True).stdout


def legacy_adr_ids(text):
    """ADR numbers in the table, letters dropped: giving a duplicate its letter is not a new decision."""
    return {m.group(1)[:3] for line in text.splitlines() if (m := LEGACY_ADR_ROW.match(line))}


def check_frozen_files(base, problems):
    """CHANGELOG.md and the ADR table are archives: edits to existing lines are fine, new entries are not."""
    def dated_sections(text):
        return sum(line.startswith("## 20") for line in text.splitlines())

    if dated_sections(CHANGELOG_ARCHIVE.read_text()) > dated_sections(git("show", f"{base}:docs/CHANGELOG.md")):
        problems.append("docs/CHANGELOG.md is a frozen archive; add docs/changelog/YYYY-MM-DD-<slug>.md instead")
    before = legacy_adr_ids(git("show", f"{base}:docs/ARCHITECTURE.md"))
    new_ids = legacy_adr_ids(ARCHITECTURE.read_text()) - before
    if new_ids:
        problems.append(f"ADR {', '.join(sorted(new_ids))} was added to the ARCHITECTURE.md table; new ADRs go in docs/adr/")


def check(base):
    problems = []
    if base:
        check_frozen_files(base, problems)
    check_entry_files(CHANGELOG_DIR, "changelog", problems)
    check_entry_files(ADR_DIR, "adr", problems, require_status=True)
    check_legacy_adr_ids(problems)
    check_migration_names(problems)
    check_drawn_tables(problems)
    for problem in problems:
        print(f"::error::{problem}")
    if problems:
        sys.exit(1)
    print("entries: ok")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest="command", required=True)
    new = commands.add_parser("new")
    new.add_argument("kind", choices=["changelog", "adr", "migration"])
    new.add_argument("slug")
    new.add_argument("--title", default="")
    build = commands.add_parser("build-changelog")
    build.add_argument("--write", action="store_true", help="write docs/changelog/_combined.md (git-ignored)")
    check_command = commands.add_parser("check")
    check_command.add_argument("--base", help="compare with this revision (a PR's base) for the frozen files")
    args = parser.parse_args()
    if args.command == "new":
        new_entry(args.kind, args.slug, args.title)
    elif args.command == "build-changelog":
        combined = build_changelog()
        if args.write:
            (CHANGELOG_DIR / "_combined.md").write_text(combined)
        else:
            print(combined)
    else:
        check(args.base)


main()
