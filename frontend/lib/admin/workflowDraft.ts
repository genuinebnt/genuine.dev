import { nameFrom, type CheckView, type Workflow, type WorkflowList } from "./workflows";

/** What the assistant is told so it can answer with a definition the editor can open: the shapes, the limits and what this site offers. */
/** `refused` is an earlier answer the server would not take, with its reasons: the model is asked to put just those right. */
export function draftPrompt(description: string, offered: Pick<WorkflowList, "events" | "checks" | "agents">, refused?: { draft: Workflow; problems: string[] }): string {
  const checks = offered.checks.map((check: CheckView) => `- ${check.name}: finds ${check.facts.join(", ")}${check.args.length ? `; arguments ${check.args.map((arg) => `${arg.name} (default ${arg.default})`).join(", ")}` : ""}${check.lists_items ? "; lists documents" : ""}`);
  return [
    "Draft a saved routine for this site as ONE JSON object and reply with only that JSON, in a ```json block. Nothing in it can publish, send or delete: routines only look, ask the assistant, and tell the owner. It will be opened for the owner to read and change before anything is saved, and it starts switched off.",
    "",
    `The owner wants: ${description.trim()}`,
    "",
    'Shape: {"name": "lowercase-words-with-hyphens", "description": "...", "trigger": T, "steps": [S, ...], "missed": "run_once", "overlap": "skip", "limits": {}}',
    'Triggers T: {"kind":"manual"} | {"kind":"schedule","rule":"0 8 * * mon","zone":"Asia/Kolkata"} (five-field cron) | {"kind":"event","events":[...]} | {"kind":"idle","days":3} | {"kind":"chained","after":"other-routine"} | {"kind":"inbound"}',
    `Events you may use: ${offered.events.join(", ") || "none"}.`,
    "Steps S (each has a unique id such as step-1), at most 8:",
    '- {"kind":"agent","id":"step-1","agent":null,"prompt":"..."}  asks the assistant; {{previous}} is the last step\'s answer, {{event}} what started it',
    '- {"kind":"notify","id":"step-2","title":"...","body":"{{previous}}","href":"/admin/assistant"}  tells the owner',
    '- {"kind":"check","id":"look","check":"<name below>","args":{}}  asks the site a fixed question; later steps can use "look.<fact>"',
    '- {"kind":"branch","id":"if","when":{"kind":"compare","fact":"look.count","op":"gt","value":0},"then":[steps],"otherwise":[steps]}  op is eq|ne|gt|gte|lt|lte; arms hold only agent, notify, wait or prepare steps, up to 4',
    '- {"kind":"map","id":"each","over":"look","max":5,"body":{one agent or notify step}}  once per document a check listed',
    '- {"kind":"wait","id":"w","minutes":60}',
    '- {"kind":"retry","id":"again","attempts":2,"backoff_seconds":20,"body":{one agent or check step}}',
    "The words of a step may hold only these placeholders: {{previous}} (after a check it is what the check found, its documents included), {{event}}, {{trigger}}, {{when}}, {{workflow}}, and in a map step {{item}}. Never {{look.count}} or any other name.",
    "Checks this site has:",
    ...(checks.length ? checks : ["- none"]),
    `Assistants you may name in "agent": ${offered.agents.join(", ") || "none (use null)"}.`,
    ...(refused ? ["", "Your last answer was refused:", ...refused.problems.map((problem) => `- ${problem}`), "Put that right and change nothing else:", JSON.stringify(refused.draft)] : []),
  ].join("\n");
}

/**
 * The routine in an assistant's answer, or null when there is none. It only finds and shapes the JSON; what the routine may
 * hold is the server's to judge, and the editor shows its objections before anything is saved.
 */
export function parseDraft(answer: string): Workflow | null {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(answer);
  const body = fenced ? fenced[1] : answer.slice(answer.indexOf("{"), answer.lastIndexOf("}") + 1);
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null) return null;
  const draft = parsed as Partial<Workflow>;
  if (!Array.isArray(draft.steps) || draft.steps.length === 0 || typeof draft.trigger !== "object" || draft.trigger === null) return null;
  return {
    name: nameFrom(typeof draft.name === "string" ? draft.name : ""),
    description: typeof draft.description === "string" ? draft.description.slice(0, 200) : "",
    trigger: draft.trigger,
    steps: draft.steps,
    missed: draft.missed === "skip" || draft.missed === "run_all" ? draft.missed : "run_once",
    overlap: draft.overlap === "queue_one" || draft.overlap === "cancel_old" ? draft.overlap : "skip",
    limits: {},
  };
}
