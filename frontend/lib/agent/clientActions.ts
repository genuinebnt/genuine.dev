import { adminPacks, type Tier } from "../admin/packs";
import { pageKind } from "./looking";
import type { ToolCall } from "./wire";

/**
 * The browser's side of the assistant's client tools (docs/AGENT-PLAN.md §31). A contract names a tool the browser runs by an
 * action id; the run then asks this browser and waits for the answer. One registry holds every action, so what the
 * assistant can do here is a list a reader can check, and a test keeps anything above a preference out of it.
 */
export type ActionResult = { ok: true; content: unknown } | { ok: false; message: string };

/** What an action may touch: the page it is on and a way to move to another. Nothing else of the app. */
export type ActionContext = {
  navigate: (path: string) => void;
  /** The page as it is now. */
  read: () => { pathname: string; title: string; selection: string; content: string };
};

export type ClientAction = {
  id: string;
  tier: Tier;
  run: (args: unknown, ctx: ActionContext) => ActionResult;
};

/** The highest tier a client action may have. T3 actions only open a dialog for the owner to finish and are not tools. */
export const HIGHEST_TIER: Tier = "T2";

const SELECTION_LIMIT = 2000;
/** About 3,000 words: a long draft's start and most of an ordinary page, without filling the model's window. */
const CONTENT_LIMIT = 20000;

/** An address the assistant may take the owner to: inside the admin, no scheme, no host, no climbing out. */
export function isAdminPath(path: unknown): path is string {
  return typeof path === "string" && path.length <= 200 && /^\/admin(\/[A-Za-z0-9._~%-]+)*\/?(\?[^#\s]*)?$/.test(path) && !path.includes("..");
}

const snapshot: ClientAction = {
  id: "ui.snapshot",
  tier: "T0",
  run: (_args, ctx) => {
    const page = ctx.read();
    const selection = page.selection.trim();
    return {
      ok: true,
      content: {
        path: page.pathname,
        kind: pageKind(page.pathname),
        title: page.title,
        selection: selection.slice(0, SELECTION_LIMIT),
        selection_cut: selection.length > SELECTION_LIMIT,
        content: page.content.slice(0, CONTENT_LIMIT),
        content_cut: page.content.length > CONTENT_LIMIT,
      },
    };
  },
};

const openPage: ClientAction = {
  id: "ui.open_page",
  tier: "T0",
  run: (args, ctx) => {
    const path = (args as { path?: unknown } | null)?.path;
    if (!isAdminPath(path)) return { ok: false, message: "Only addresses under /admin can be opened." };
    ctx.navigate(path);
    return { ok: true, content: { opened: path } };
  },
};

/** Every action this browser can run. */
export const ACTIONS: readonly ClientAction[] = [snapshot, openPage];

function rank(tier: Tier): number {
  return Number(tier.slice(1));
}

/** Runs `action` for the assistant. An action above the highest tier is refused here as well as never being listed. */
export function runClientAction(action: string, args: unknown, ctx: ActionContext): ActionResult {
  const found = ACTIONS.find((candidate) => candidate.id === action);
  if (!found) return { ok: false, message: `This browser has no action called ${action}.` };
  if (rank(found.tier) > rank(HIGHEST_TIER)) return { ok: false, message: "That action is not one the assistant may run." };
  return found.run(args, ctx);
}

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
export async function answerCall(call: ToolCall, ctx: ActionContext): Promise<ActionResult> {
  let table: Map<string, string>;
  try {
    table = await actionsByTool();
  } catch {
    return { ok: false, message: "This browser could not look up its tools." };
  }
  const action = table.get(call.tool);
  if (!action) return { ok: false, message: "This browser has no such tool." };
  return runClientAction(action, call.args, ctx);
}
