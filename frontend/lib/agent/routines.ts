import { adminRunWorkflow, adminSaveWorkflow, adminWorkflows, startFrom, type WorkflowList } from "../admin/workflows";

/**
 * The extras that make sense to start by hand (board A12, docs/AGENT-PLAN.md §60), each a starter routine of the Workflows
 * screen. Comments triage is left out: it works on one new comment and has nothing to do without one.
 */
export const EXTRAS: { key: string; label: string; hint: string }[] = [
  { key: "weekly-review", label: "Weekly review", hint: "The week in one notice: insights, drafts to finish, calendar gaps, cost." },
  { key: "nightly-freshness", label: "Check freshness", hint: "Re-runs code blocks and checks links and references on recent posts." },
  { key: "series-planner", label: "Plan a series", hint: "How your posts and drafts could be grouped, in what order." },
  { key: "content-refresh", label: "Content refresh", hint: "Posts that lost readers, and one change to try for each." },
  { key: "what-changed", label: "What changed this week", hint: "What the assistant changed in seven days, and what still stands." },
];

/** The name of the saved routine that is the owner's copy of a starter: its own name, or a numbered copy of it. */
export function savedNameFor(key: string, saved: string[]): string | null {
  if (saved.includes(key)) return key;
  return saved.find((name) => name.startsWith(`${key}-`) && /^\d+$/.test(name.slice(key.length + 1))) ?? null;
}

/**
 * Starts an extra now. A routine nobody has saved yet is saved first, as the owner's own copy and switched off (a save never
 * switches a schedule on), so pressing Run never starts something that then repeats by itself.
 */
export async function runExtra(key: string): Promise<{ name: string; saved: boolean }> {
  const list: WorkflowList = await adminWorkflows();
  const existing = savedNameFor(key, list.workflows.map((item) => item.name));
  if (existing) {
    await adminRunWorkflow(existing);
    return { name: existing, saved: false };
  }
  const starter = list.starters.find((candidate) => candidate.key === key);
  if (!starter) throw new Error("That routine is not in the starter library.");
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const copy = startFrom(
    starter,
    zone,
    list.workflows.map((item) => item.name),
  );
  const made = await adminSaveWorkflow(copy);
  await adminRunWorkflow(made.name);
  return { name: made.name, saved: true };
}
