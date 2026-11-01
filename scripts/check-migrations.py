#!/usr/bin/env python3
"""Fails when a change to backend/migrations could lose production data. CI runs it against the previous commit
(or a PR's base):

    python3 scripts/check-migrations.py <base-rev>

1. Migrations are append-only. sqlx stores each applied migration's checksum, so editing, renaming or deleting one
   makes the backend refuse to start against the production database.
2. A new migration may not destroy stored data: DROP TABLE, DROP COLUMN, TRUNCATE, DELETE FROM,
   ALTER COLUMN ... TYPE or an UPDATE of every row fail unless the file says `-- allow-data-loss: <why>`.
   Postgres is the only source of truth, so the safe shape is additive: add columns or tables, copy, then stop
   reading the old ones. The comment makes an intended loss visible in review and in the deploy log.

Every deploy also backs the database up first (deploy/deploy.sh), so this is the early warning, not the only one.
"""
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
MIGRATIONS = "backend/migrations"

DESTRUCTIVE = [
    (r"\bDROP\s+TABLE\b", "DROP TABLE"),
    (r"\bDROP\s+COLUMN\b", "DROP COLUMN"),
    (r"\bTRUNCATE\b", "TRUNCATE"),
    (r"\bDELETE\s+FROM\b", "DELETE FROM"),
    (r"\bALTER\s+COLUMN\s+\w+\s+(SET\s+DATA\s+)?TYPE\b", "ALTER COLUMN ... TYPE"),
    (r"\bUPDATE\s+\w+\s+SET\b(?![^;]*\bWHERE\b)", "UPDATE without WHERE"),
]


def git(*args):
    return subprocess.run(["git", *args], cwd=ROOT, check=True, capture_output=True, text=True).stdout


def destructive_statements(sql):
    """The kinds of destructive statement in a migration, ignoring comments."""
    code = re.sub(r"--[^\n]*", "", sql)
    return [name for pattern, name in DESTRUCTIVE if re.search(pattern, code, re.I)]


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    base = sys.argv[1]
    problems, intended_losses = [], []

    for line in git("diff", "--name-status", base, "HEAD", "--", MIGRATIONS).splitlines():
        status, *paths = line.split("\t")
        if not status.startswith("A"):
            change = "edited" if status == "M" else "removed or renamed"
            problems.append(f"migration {paths[0]} was {change}; migrations are append-only, add a new one instead")
            continue
        sql = git("show", f"HEAD:{paths[0]}")
        found = destructive_statements(sql)
        if not found:
            continue
        if "allow-data-loss:" in sql:
            intended_losses.append(f"{paths[0]} ({', '.join(found)})")
        else:
            problems.append(
                f"migration {paths[0]} can destroy stored data ({', '.join(found)}). Add columns or tables and copy "
                "instead. Only if the loss is truly intended, say why in a `-- allow-data-loss: <why>` comment"
            )

    for loss in intended_losses:
        print(f"::warning::intended data loss in {loss}")
    for problem in problems:
        print(f"::error::{problem}")
    if problems:
        sys.exit(1)
    print(f"migrations: ok (compared with {base[:12]})")


main()
