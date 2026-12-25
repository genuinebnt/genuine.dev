import { useMemo } from "react";
import { blockOf } from "../../../lib/agent/askedBlocks";
import { apart, blocksIn, fieldSays, together } from "../../../lib/agent/blockAsk";
import { blockAdded, placesOf } from "../../../lib/agent/blockPlaces";
import { postOf } from "../../../lib/agent/finished/read";
import { waitingForOwner } from "../../../lib/agent/reducer";
import { plainInline } from "../../../lib/ai/answerPreview";
import type { ToolCall } from "../../../lib/agent/wire";
import type { Turn } from "./useAssistant";
import { useTitles } from "./usePoints";

/** A block the assistant would add, as its card says it. */
export type BlockPlace = { name: string; label: string; /** "from your sketch", and which post it is for when the message did not name one. */ from: string; /** What the button that puts it in the post says. */ insert: string; /** Refuses this one and asks for the same as another kind. */ onAs: (kind: string) => void };

/** A block asked for that is not made yet; `now` when the run is at work and not waiting for the owner. */
export type Coming = { key: number; name: string; label: string; now: boolean };

const MOST = 32;
/** The words a block goes after, short enough for a button. */
const near = (words: string) => {
  const line = plainInline(words.split("\n")[0].replace(/^[#>\s*-]+/, ""));
  return line.length > MOST ? `${line.slice(0, MOST).trimEnd()}…` : line;
};

const labelOf = (name: string) => blockOf(name)?.label ?? name;

/** The words that ask for `name` as another kind. They name the block as a message does, so what comes has its place too. `after` is where it was to go in a post. */
export const asAnother = (name: string, kind: string, after?: string) => {
  const block = `the ${labelOf(name).toLowerCase()}`;
  return after === undefined ? `Show ${block} as a /${kind} instead` : `Make ${block}${after && ` after “${near(after)}”`} a /${kind} instead, in the same place`;
};

/** How the owner's wish for another kind reaches the assistant. `say` adds words to the run while it goes, or sends them. */
export type Answering = { say: (text: string) => Promise<void>; refuse: (call: string) => Promise<unknown> };

/** The blocks this turn's message asked for (and what was added while it ran), and where each stands in the answer. */
export function useBlockPlaces({ prompt, view }: Extract<Turn, { role: "bot" }>) {
  const { steered, status, held } = view;
  const asked = useMemo(() => {
    const { words, fields } = together([prompt, ...(steered ?? [])].map(apart));
    return blocksIn(words).map(({ block }, at) => ({ block, fields: fields[at] }));
  }, [prompt, steered]);
  const { text, pending, steps, denied } = view;
  const places = useMemo(() => placesOf(asked.map(({ block }) => block.name), { text, pending, steps, denied }), [asked, text, pending, steps, denied]);
  const titleOf = useTitles(pending.length > 0 || asked.some(({ fields }) => fields.data));
  const now = !held && waitingForOwner(view).length === 0;
  const coming: Coming[] = status === "streaming" ? places.coming.map((at) => ({ key: at, name: asked[at].block.name, label: asked[at].block.label, now })) : [];

  /** The place of the one block `call` adds, or null when it does something else. A toy has a card of its own. */
  const placeOf = (call: ToolCall, { say, refuse }: Answering): BlockPlace | null => {
    const added = blockAdded(call);
    if (!added || added.name === "toy") return null;
    const at = places.calls.get(call.id);
    const data = at === undefined ? undefined : asked[at].fields.data;
    const { name, after, inPlace } = added;
    const slug = postOf(call);
    const forPost = slug && !prompt.includes(`@${slug}`) ? `, for “${titleOf(slug)}”` : "";
    return {
      name,
      label: labelOf(name),
      from: `from ${fieldSays("data", data, titleOf).text}${forPost}`,
      insert: inPlace && after ? `Put it in place of “${near(after)}”` : after ? `Insert after “${near(after)}”` : "Insert at the end",
      // Said first, so the run goes on with it from the refusal instead of ending there.
      onAs: (kind) => void say(asAnother(name, kind, after)).then(() => refuse(call.id)),
    };
  };
  return { asked: asked.length > 0, coming, placeOf, written: places.written };
}
