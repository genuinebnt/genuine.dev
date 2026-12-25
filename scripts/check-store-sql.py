#!/usr/bin/env python3
"""Keeps the tables of the assistant's stores behind their interfaces (docs/AGENT-PLAN.md §71.1):

    python3 scripts/check-store-sql.py

`agent_ports::stores` has one trait for each store, and the Postgres versions own the tables below. SQL that names one of these
tables anywhere else in the app fails, unless the file is listed here with the reason it cannot go through the trait. A listed
file that no longer names the table fails too, so the list only gets shorter by itself.
"""
import pathlib
import re
import sys

SOURCE = pathlib.Path(__file__).resolve().parent.parent / "backend" / "src"

# store -> its tables
STORES = {
    "proposals": ["agent_proposals"],
    "conversations": ["agent_threads", "agent_thread_turns", "agent_turn_vectors", "agent_thread_clears"],
    "memories": ["agent_memories", "agent_memory_recalls"],
    "usage": ["ai_calls", "ai_call_days"],
}

REPORT = "a report over the app's own tables; nothing is decided or written by it"
BACKUP = "the backup reads and writes every table in one transaction"
RENAME = "moves what is about a post when the post is renamed, in the transaction of the rename"
SIZES = "counts the rows and sizes of every table, for the page on what is kept"
ONE_QUESTION = "joins turns with rows of its own table, which a second round trip would take apart"

# (store, file under backend/src) -> why it reads or writes the tables itself
ALLOWED = {
    ("proposals", "infra/agent/keeping.rs"): SIZES,
    ("proposals", "infra/ai_outcomes.rs"): REPORT,
    ("proposals", "infra/notifications.rs"): "one statement settles the notifications of every kind",
    ("conversations", "infra/agent/data_export.rs"): "the export reads every table the assistant has",
    ("conversations", "infra/agent/dials.rs"): REPORT,
    ("conversations", "infra/agent/eval_cases.rs"): ONE_QUESTION,
    ("conversations", "infra/agent/files.rs"): ONE_QUESTION,
    ("conversations", "infra/agent/fork.rs"): "copies a run's log and adds its turn in one transaction",
    ("conversations", "infra/agent/jobs.rs"): ONE_QUESTION,
    ("conversations", "infra/agent/journal.rs"): ONE_QUESTION,
    ("conversations", "infra/agent/keeping.rs"): SIZES,
    ("conversations", "infra/agent/memory_scope.rs"): RENAME,
    ("conversations", "infra/agent/pinned_answers.rs"): ONE_QUESTION,
    ("conversations", "infra/agent/run_tests.rs"): ONE_QUESTION,
    ("conversations", "infra/agent/waiting.rs"): "the queue takes a message only if no turn has it, in one statement",
    ("conversations", "infra/ai_usage/log.rs"): REPORT,
    ("conversations", "infra/content_backup/collections.rs"): BACKUP,
    ("memories", "infra/agent/keeping.rs"): SIZES,
    ("memories", "infra/agent/memory_scope.rs"): RENAME,
    ("memories", "infra/agent/memory_verdicts.rs"): "keeps a verdict only while both notes exist, in one statement",
    ("memories", "infra/content_backup/collections.rs"): BACKUP,
    ("memories", "infra/insights/assistant.rs"): REPORT,
    ("usage", "infra/ai_job_votes.rs"): "a vote is written only for a run the light model did alone, in one statement",
    ("usage", "infra/ai_outcomes.rs"): REPORT,
    ("usage", "infra/ai_usage/log.rs"): REPORT,
    ("usage", "infra/ai_usage/report.rs"): REPORT,
    ("usage", "infra/ai_usage/store.rs"): "the store itself; its table says which post a request was about",
    ("usage", "infra/insights/assistant.rs"): REPORT,
    ("usage", "infra/insights/usage.rs"): REPORT,
}


def tables_named(text: str, tables: list[str]) -> bool:
    """Whether SQL in `text` reads or writes one of `tables`. The words of a sentence that only mention a table do not count."""
    names = "|".join(tables)
    # A line break inside a Rust string may be written as a backslash at the end of the line.
    after = r"\b(?:from|join|into|update|using|truncate|table|,)[\s\\]+(?:only[\s\\]+)?"
    code = "\n".join(line for line in text.splitlines() if not line.lstrip().startswith("//"))
    return re.search(rf"{after}(?:{names})\b", code, re.IGNORECASE) is not None


def main() -> int:
    problems = []
    found = set()
    for path in sorted(SOURCE.rglob("*.rs")):
        name = path.relative_to(SOURCE).as_posix()
        text = path.read_text()
        for store, tables in STORES.items():
            if tables_named(text, tables):
                found.add((store, name))
    for store, name in sorted(found - ALLOWED.keys()):
        problems.append(
            f"backend/src/{name}: SQL on the tables of the {store} store; ask the store in `Stores` instead "
            "(`agent_ports::stores`), and give the trait what it lacks"
        )
    for store, name in sorted(ALLOWED.keys() - found):
        problems.append(f"backend/src/{name}: no longer names a table of the {store} store; take it off the list in {pathlib.Path(__file__).name}")
    if problems:
        print("\n".join(problems))
        return 1
    print(f"store SQL check ok: {len(STORES)} stores, {len(ALLOWED)} files with a reason to read their tables")
    return 0


if __name__ == "__main__":
    sys.exit(main())
