import { readWords } from "../../lib/agent/basedOn";
import type { InboxRow } from "../../lib/agent/inbox";
import { ago } from "../../lib/agent/time";
import type { DeckCard } from "./ReviewDeck";

const FACT_CHARS = 90;

const clip = (text: string) => (text.length > FACT_CHARS ? `${text.slice(0, FACT_CHARS - 1)}…` : text);

/** The arguments of a call as short lines, for the back of a card: only what the owner can read at a glance. */
export function factsOf(args: Record<string, unknown>): string[] {
  const lines: string[] = [];
  for (const [name, value] of Object.entries(args)) {
    if (value === null || value === undefined || value === "") continue;
    const text = typeof value === "string" ? value : JSON.stringify(value);
    lines.push(`${name.replace(/_/g, " ")}: ${clip(text)}`);
    if (lines.length === 5) break;
  }
  return lines;
}

/** One waiting change as a deck card: the front is the board's proposal, the back is what the call was made of. */
export function deckCardOf(row: InboxRow, run: { thread: string | null; ask: (thread: string) => void }): DeckCard {
  const gone = row.words.diff?.filter((part) => part.op === "del").map((part) => part.text).join("");
  const added = row.words.diff?.filter((part) => part.op === "ins").map((part) => part.text).join("");
  const facts = factsOf(row.args);
  const why = (
    <div className="ag-rd-facts">
      <span className="meta">
        {row.tool} · asked {ago(row.asked_at)}
      </span>
      {facts.map((line) => (
        <span className="meta" key={line}>
          {line}
        </span>
      ))}
      {run.thread && (
        <button type="button" className="link" onClick={() => run.ask(run.thread as string)}>
          Open the run →
        </button>
      )}
    </div>
  );
  return {
    id: row.call,
    kicker: "✦ Proposal",
    title: row.words.title,
    old: gone || undefined,
    next: added || undefined,
    effect: [row.subject || (!gone && !added ? row.words.detail : ""), readWords(row.based_on ?? [])].filter(Boolean).join(" · ") || undefined,
    why,
  };
}
