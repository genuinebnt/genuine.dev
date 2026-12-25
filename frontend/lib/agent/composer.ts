/**
 * The chat composer's logic with no screen in it (board 30): the modes, the `@` and `/` triggers, what is attached and the
 * text the assistant is given for it. One composer uses all of it, in the Assistant page and in the floating pane.
 */

/**
 * How much the assistant may do with one message. Ask only reads; Edit proposes changes the owner allows; Auto applies draft-level
 * ones; Interview asks one question at a time and writes from the answers, changing nothing (AGENT-PLAN §68.1 N1).
 */
export type ChatMode = "ask" | "edit" | "auto" | "interview";

/** `byCommand` modes are entered with their `/` command and show in the switch only while they are on. */
export const MODES: { id: ChatMode; label: string; hint: string; byCommand?: boolean }[] = [
  { id: "ask", label: "Ask", hint: "Reads and answers. It cannot propose changes." },
  { id: "edit", label: "Edit", hint: "Proposes changes. Nothing applies until you allow it." },
  { id: "auto", label: "Auto", hint: "Applies draft-level changes itself, each with Undo. Publishing, deleting and sending still wait for you." },
  { id: "interview", label: "Interview", hint: "Asks one question at a time and writes only from your answers. It changes nothing.", byCommand: true },
];

export const MODE_KEY = "genuine:assistant.mode";

export function parseMode(stored: string | null): ChatMode {
  return MODES.find((mode) => mode.id === stored)?.id ?? "edit";
}

/** The most text the server keeps of what is attached to one message (`MAX_CONTEXT_LEN` in the API); beyond it the middle is cut. */
export const CONTEXT_BUDGET_CHARS = 20_000;

/** "6.2k of 20k": what is attached against what the server keeps. */
export function meterText(chars: number): string {
  const short = (n: number) => (n < 1000 ? `${n}` : `${(n / 1000).toFixed(n < 10_000 ? 1 : 0)}k`);
  return `${short(chars)} of ${short(CONTEXT_BUDGET_CHARS)}`;
}

export const overBudget = (chars: number) => chars > CONTEXT_BUDGET_CHARS;

/**
 * A menu the text around the caret asks for: `@` for something to point at (`pointAt.ts`), `/` for a block (`blockAsk.ts`), and for a command
 * too where nothing stands before it (`opens`).
 */
export type Trigger = { kind: "mention" | "slash"; query: string; start: number; end: number; opens: boolean };

/** Names a menu that was closed, so it stays closed while the same `@` or `/` is typed on. */
export const triggerKey = ({ kind, start }: Trigger) => `${kind}:${start}`;

const TRIGGERS = [
  { kind: "mention", typed: /(?:^|[\s(])@((?:series\/)?[\w-]*(?:#[\w-]*)?)$/, goesOn: /^[\w/#-]*/ },
  { kind: "slash", typed: /(?:^|[\s(])\/([\w-]*)$/, goesOn: /^[\w-]*/ },
] as const;

export function triggerAt(text: string, caret: number): Trigger | null {
  const before = text.slice(0, caret);
  for (const { kind, typed, goesOn } of TRIGGERS) {
    const query = typed.exec(before)?.[1];
    if (query === undefined) continue;
    // The rest of a name the caret stands in goes too when another is chosen; what is typed before a word does not eat the word.
    const rest = query ? (goesOn.exec(text.slice(caret))?.[0].length ?? 0) : 0;
    const start = caret - query.length - 1;
    return { kind, query, start, end: caret + rest, opens: !text.slice(0, start).trim() };
  }
  return null;
}

/**
 * Where an arrow key goes in a menu of `tiles` drawings, `columns` side by side, with `rows` lines under them. Lines alone go round; with
 * drawings the ends hold, as in any grid. Null for a key that means nothing here.
 */
export function menuStep(key: string, at: number, { tiles, columns, rows }: { tiles: number; columns: number; rows: number }): number | null {
  const count = tiles + rows;
  const down = key === "ArrowDown";
  if (down || key === "ArrowUp") {
    if (tiles === 0) return (at + (down ? 1 : count - 1)) % count;
    if (at >= tiles) return Math.min(count - 1, at + (down ? 1 : -1));
    const next = at + (down ? columns : -columns);
    if (next < 0) return at;
    if (next < tiles) return next;
    // Past the last row of drawings are the lines; a short last row is met at its end.
    const lastRow = Math.floor((tiles - 1) / columns);
    return Math.floor(at / columns) < lastRow ? tiles - 1 : Math.min(count - 1, tiles);
  }
  if (at >= tiles || (key !== "ArrowLeft" && key !== "ArrowRight")) return null;
  return Math.max(0, Math.min(tiles - 1, at + (key === "ArrowRight" ? 1 : -1)));
}

/** Puts `replacement` where the trigger was and says where the caret goes. */
export function applyChoice(text: string, trigger: Trigger, replacement: string): { text: string; caret: number } {
  const after = text.slice(trigger.end);
  const next = text.slice(0, trigger.start) + replacement + (replacement.endsWith(" ") ? after.replace(/^ /, "") : after);
  return { text: next, caret: trigger.start + replacement.length };
}

export type Command =
  | { name: string; hint: string; does: "insert"; text: string }
  | { name: string; hint: string; does: "mode"; mode: ChatMode; /** What the box starts with after the switch. */ text?: string }
  /** Runs what a button of the page or of the app runs. */
  | { name: string; hint: string; /** Other words that find it. */ keywords?: string; does: "call"; run: () => void };

/** The commands that start a message. What the app can do comes from its actions (`appCommands.ts`). */
export const COMMANDS: Command[] = [
  { name: "interview", hint: "Be asked one question at a time, then write from your answers", does: "mode", mode: "interview", text: "Interview me about " },
  { name: "plan", hint: "Turn an idea into parts and outlines", does: "insert", text: "Plan a three-part series on " },
  { name: "review", hint: "Claims, clarity and gaps in this draft", does: "insert", text: "Review this draft: claims, clarity and gaps. " },
  { name: "links", hint: "Find your own posts to link", does: "insert", text: "Which of my posts are related to " },
  { name: "recap", hint: "A short summary of one of your posts", does: "insert", text: "Summarise my post " },
  { name: "remember", hint: "Ask it to keep something for later", does: "insert", text: "Remember that " },
  { name: "run", hint: "Run one of your saved workflows", does: "insert", text: "/run " },
];

/**
 * Commands whose name starts with what was typed, then those whose name holds it, then those that say it anywhere else. The page's own commands come first and take
 * the place of a general one of the same name, so `/review` in the editor reviews the open draft there. The rest of the app
 * (`app`) is a long list, so it waits until something is typed.
 */
export function filterCommands(query: string, own: readonly Command[] = [], chat: readonly Command[] = [], app: readonly Command[] = []): Command[] {
  const q = query.toLowerCase();
  const seen = new Set<string>();
  const all = [...own, ...chat, ...COMMANDS, ...(q ? app : [])].filter(({ name }) => !seen.has(name) && seen.add(name));
  // Words are joined with dashes here, since a space ends the command.
  const words = q.split("-").filter(Boolean);
  // One letter is in nearly every hint: until there are two, only names answer.
  const holds = (command: Command) => {
    if (q.length === 1) return false;
    const text = `${command.name} ${command.hint} ${"keywords" in command ? command.keywords : ""}`.toLowerCase();
    return words.every((word) => text.includes(word));
  };
  const rank = ({ name }: Command) => (name.startsWith(q) ? 0 : name.includes(q) ? 1 : 2);
  return all.filter((command) => command.name.startsWith(q) || holds(command)).sort((a, b) => rank(a) - rank(b));
}
