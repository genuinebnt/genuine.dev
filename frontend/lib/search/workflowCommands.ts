import type { WorkflowItem } from "../admin/workflows";
import { fuzzyMatch } from "./fuzzy";
import type { Command } from "./palette";

const MAX_ROWS = 5;

/** What a routine does when it runs by itself, in a few words, for the row under its name. */
function startedBy(item: WorkflowItem): string {
  const trigger = item.workflow.trigger;
  if (trigger.kind === "schedule") return "on a schedule";
  if (trigger.kind === "manual") return "by hand";
  return `on ${trigger.kind === "event" ? "an event" : trigger.kind}`;
}

/** "run weekly" offers the routines that match, each a command that starts it now; plain "run" offers them all. */
export function workflowCommands(text: string, items: WorkflowItem[], start: (name: string) => void): Command[] {
  const words = text.trim();
  return items
    .flatMap((item) => {
      if (!words) return [{ item, score: 0 }];
      const match = fuzzyMatch(words, item.name);
      return match ? [{ item, score: match.score }] : [];
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_ROWS)
    .map(({ item }): Command => ({
      id: `run-workflow-${item.name}`,
      section: "workflows",
      label: `Run “${item.name}”`,
      sub: `${item.enabled ? "On" : "Off"} · ${startedBy(item)} · ${item.workflow.description}`,
      run: () => start(item.name),
    }));
}
