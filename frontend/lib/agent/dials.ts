import { authed } from "../admin/client";
import { createListeners } from "../listeners";
import { plural } from "../plural";

/** How much the assistant may do by itself for one kind of change: say it in words, ask with a card, or make it. */
export type Dial = "suggest" | "ask" | "do";

/** One kind of change the owner may leave to it. `changed`: "Do it" was chosen and the tool has changed since, so it asks again. */
export type DialRow = { tool: string; label: string; dial: Dial; changed: boolean };

/** A change the owner was asked about lately. */
export type AskedFor = { run_id: string; thread_id: string; conversation: string; question: string; allowed: boolean; asked_at: string };

/** What "Do it" would have spared the owner. */
export type Lately = { days: number; asked: number; refused: number; still_ask: number; without_asking: AskedFor[] };

export const DIALS: { value: Dial; label: string }[] = [
  { value: "suggest", label: "Suggest" },
  { value: "ask", label: "Ask me" },
  { value: "do", label: "Do it" },
];

/** What each choice means, in the owner's words. */
export const DIAL_MEANS: Record<Dial, string> = {
  suggest: "It writes out what it would change and leaves it to you.",
  ask: "It shows the change and waits for your yes.",
  do: "It makes the change and tells you, with Undo.",
};

export const dialsPath = "/api/admin/agent/dials";
const pathOf = (tool: string) => `${dialsPath}/${encodeURIComponent(tool)}`;

let rows: DialRow[] | null = null;
let asked: Promise<DialRow[]> | null = null;
const listeners = createListeners();

/** What the owner chose, as every open card and the settings page show it; null until it has been read. */
export const dialRows = (): DialRow[] | null => rows;
export const watchDials = listeners.subscribe;

function show(next: DialRow[]) {
  rows = next;
  listeners.tell();
}

/** Reads the choices once for the page; `again` reads them anew. */
export function loadDials(again = false): Promise<DialRow[]> {
  if (!asked || again) {
    asked = authed(dialsPath)
      .then((res) => res.json() as Promise<DialRow[]>)
      .then((next) => {
        show(next);
        return next;
      });
    // A reading that failed is tried again by the next card that needs it.
    asked.catch(() => (asked = null));
  }
  return asked;
}

/** Keeps a choice. It counts from the owner's next message: an answer being written keeps the rules it began with. */
export async function chooseDial(tool: string, dial: Dial): Promise<void> {
  await authed(pathOf(tool), { method: "PUT", body: JSON.stringify({ dial }) });
  if (rows) show(rows.map((row) => (row.tool === tool ? { ...row, dial, changed: false } : row)));
}

export const dialLately = async (tool: string): Promise<Lately> => (await authed(`${pathOf(tool)}/lately`)).json();

/** What the owner is told before they choose "Do it": how often it asked, how often they refused, and what would still ask. */
export function latelyWords({ days, asked: times, refused, still_ask }: Lately): string {
  if (times === 0) return `You have not answered one of these in the last ${days} days.`;
  const said = `In the last ${days} days it asked you ${plural(times, "time")}, and you said no to ${refused === 0 ? "none" : refused === times ? "all" : refused}.`;
  return still_ask === 0 ? said : `${said} ${still_ask === times ? "All" : still_ask} of them would still ask, because it had read words you did not write.`;
}
