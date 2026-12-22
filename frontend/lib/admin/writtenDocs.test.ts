/**
 * The pages of docs/ that are written from the code, so they cannot fall behind it (docs/AGENT-PLAN.md §50): the settings
 * reference and the "can the assistant build this?" table of the owner guide. `just agent-docs` writes them again.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { LADDER } from "./extend";
import { SETTING_ENTRIES } from "./settingsEntries";
import { SETTINGS_GROUPS, SETTINGS_SECTIONS } from "./settingsSections";

const docs = resolve(__dirname, "../../../docs");
const SETTINGS = resolve(docs, "SETTINGS.md");
const GUIDE = resolve(docs, "AGENT-GUIDE.md");
const LADDER_START = "<!-- ladder: written by `just agent-docs` -->\n";
const LADDER_END = "<!-- /ladder -->";

const cell = (text: string) => text.replaceAll("|", "\\|");

function settingsPage(): string {
  const groups = SETTINGS_GROUPS.map((group) => {
    const rows = SETTINGS_SECTIONS.filter((section) => section.group === group).map((section) => {
      const settings = SETTING_ENTRIES.filter((entry) => entry.section === section.id).map((entry) => entry.label);
      return `| ${cell(section.title)} | \`/admin/settings/${section.id}\` | ${cell(section.why)} | ${cell(settings.join(", "))} |`;
    });
    return `## ${group}\n\n| Section | Address | What it holds | Settings the search box finds |\n|---|---|---|---|\n${rows.join("\n")}\n`;
  });
  return `# Settings\n\nWritten by a test from the code: do not edit it by hand, run \`just agent-docs\`. Every setting below opens at its row from the search box in Settings.\n\n${groups.join("\n")}`;
}

function ladderTable(): string {
  const rows = LADDER.map((rung) => `| ${rung.n} | ${cell(rung.adds)} | ${cell(rung.approve)} | ${cell(rung.undo)} |`);
  return `| | What it adds | What you approve | How it is undone |\n|---|---|---|---|\n${rows.join("\n")}\n`;
}

function withLadder(guide: string): string {
  const start = guide.indexOf(LADDER_START) + LADDER_START.length;
  const end = guide.indexOf(LADDER_END);
  if (start < LADDER_START.length || end < start) throw new Error("docs/AGENT-GUIDE.md has lost the marks around its ladder table");
  return guide.slice(0, start) + ladderTable() + guide.slice(end);
}

describe("the pages of docs/ written from the code", () => {
  it("lists every settings section and the settings in it", () => {
    if (process.env.UPDATE_DOCS) writeFileSync(SETTINGS, settingsPage());
    expect(readFileSync(SETTINGS, "utf8"), "run `just agent-docs`").toBe(settingsPage());
  });

  it("shows the ladder the Extend screen shows", () => {
    const guide = readFileSync(GUIDE, "utf8");
    if (process.env.UPDATE_DOCS) writeFileSync(GUIDE, withLadder(guide));
    expect(readFileSync(GUIDE, "utf8"), "run `just agent-docs`").toBe(withLadder(guide));
  });
});
