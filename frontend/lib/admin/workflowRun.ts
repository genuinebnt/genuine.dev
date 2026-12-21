import { failureReason } from "./client";
import { adminRunWorkflow, adminWorkflows, type WorkflowItem } from "./workflows";
import { fuzzyMatch } from "../search/fuzzy";
import { showToast } from "../toast";

/** The name typed after `/run` in the assistant, or null when the message is not that command. `/run` alone gives "". */
export function parseRunCommand(text: string): string | null {
  const match = /^\/run(?:\s+(.*))?$/i.exec(text.trim());
  return match ? (match[1] ?? "").trim() : null;
}

export type Picked = { kind: "one"; name: string } | { kind: "many"; names: string[] } | { kind: "none" };

/** The routine a typed name means: the exact name, else the one routine it fuzzy-matches; two close matches are never guessed between. */
export function pickWorkflow(typed: string, names: string[]): Picked {
  const wanted = typed.trim().toLowerCase();
  if (!wanted) return { kind: "none" };
  const exact = names.find((name) => name.toLowerCase() === wanted);
  if (exact) return { kind: "one", name: exact };
  const matches = names
    .flatMap((name) => {
      const match = fuzzyMatch(wanted, name);
      return match ? [{ name, score: match.score }] : [];
    })
    .sort((a, b) => b.score - a.score);
  if (matches.length === 1) return { kind: "one", name: matches[0].name };
  if (matches.length > 1) return { kind: "many", names: matches.slice(0, 4).map((match) => match.name) };
  return { kind: "none" };
}

/** Starts a routine now and says so; the run itself is followed on the Workflows page. */
export function startWorkflow(name: string): Promise<void> {
  return adminRunWorkflow(name).then(
    () => {
      showToast({ text: `Started “${name}”`, detail: "Follow it in Settings → Workflows." });
    },
    (error: unknown) => {
      showToast({ tone: "error", text: `“${name}” did not start`, detail: failureReason(error, "Try it from Settings → Workflows.") });
    },
  );
}

/** The chat's `/run <name>`: finds the routine and starts it, or says which ones the words could mean. */
export async function runFromChat(typed: string): Promise<void> {
  let items: WorkflowItem[];
  try {
    items = (await adminWorkflows()).workflows;
  } catch (error) {
    showToast({ tone: "error", text: "Could not look up your routines", detail: failureReason(error, "Try again in a moment.") });
    return;
  }
  const names = items.map((item) => item.name);
  const picked = pickWorkflow(typed, names);
  if (picked.kind === "one") return startWorkflow(picked.name);
  if (picked.kind === "many") {
    showToast({ tone: "error", text: `“${typed}” could mean more than one`, detail: `Type the full name: ${picked.names.join(", ")}.` });
    return;
  }
  showToast({
    tone: "error",
    text: typed ? `No routine called “${typed}”` : "Say which routine to run",
    detail: names.length ? `Yours: ${names.slice(0, 4).join(", ")}${names.length > 4 ? "…" : ""}.` : "You have none yet. Make one in Settings → Workflows.",
  });
}
