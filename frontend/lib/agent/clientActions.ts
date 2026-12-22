import { runAgentAction, type AgentResult } from "../actions/registry";
import { adminPacks } from "../admin/packs";
import { onStage } from "./presence/stage";
import type { ToolCall } from "./wire";

/**
 * The browser's side of the assistant's client tools (docs/AGENT-PLAN.md §31). A contract names a tool the browser runs by an
 * action id; the run then asks this browser and waits for the answer. The actions themselves are in `lib/actions`, the same
 * ones the buttons run.
 */

let known: Promise<Map<string, string>> | null = null;

/** Which action each client tool names, as the packs say. Read once: the contracts change only when the app restarts. */
function actionsByTool(): Promise<Map<string, string>> {
  known ??= adminPacks().then(
    (catalogue) =>
      new Map(catalogue.packs.flatMap((pack) => pack.tools.flatMap((tool) => (tool.client_action ? [[tool.name, tool.client_action] as const] : [])))),
    (error) => {
      known = null;
      throw error;
    },
  );
  return known;
}

/** Forgets what was read, for tests. */
export function forgetClientTools() {
  known = null;
}

/** The answer to a client tool call: finds the tool's action, runs it, and says why when it cannot. */
export async function answerCall(call: ToolCall): Promise<AgentResult> {
  let table: Map<string, string>;
  try {
    table = await actionsByTool();
  } catch {
    return { ok: false, message: "This browser could not look up its tools." };
  }
  const action = table.get(call.tool);
  if (!action) return { ok: false, message: "This browser has no such tool." };
  // With the editor open the screen shows where it lands before it runs (and holds it while the owner has paused).
  return onStage<AgentResult>(action, call.args, () => runAgentAction(action, call.args), { ok: false, message: "The owner stopped the run before this was done." });
}
