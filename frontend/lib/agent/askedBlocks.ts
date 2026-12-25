/** The blocks a message can ask for by name, from the registry (`render::catalogue::asked`): the assistant is told the same list. */
import { directiveId, nameOfKind } from "../editor/blockKinds";
import blocks from "./askedBlocks.generated.json";

export type AskedBlock = (typeof blocks)[number];

export const ASKED_BLOCKS: readonly AskedBlock[] = blocks;

/** What a post holds that is no block of its own to ask for. */
const OTHERS: Record<string, string> = { section: "Section", image: "Picture" };

/** The block that draws a part of a post of this kind. */
export const blockOf = (kind: string): AskedBlock | undefined => ASKED_BLOCKS.find(({ name }) => name === directiveId(kind));

/** "Chart", "Section": what a part of a post is, in a word or two. */
export const partKind = (kind: string): string => OTHERS[kind] ?? nameOfKind(kind);

/** The blocks a typed name may mean: those that begin with it, those that have a word that does, then those that hold it anywhere. */
export function blocksLike(query: string): AskedBlock[] {
  const q = query.toLowerCase().replace(/-/g, " ").trim();
  const rank = ({ name, label, hint, keywords }: AskedBlock) => {
    const said = `${name.replace(/-/g, " ")} ${label} ${keywords} ${hint}`.toLowerCase();
    if (said.startsWith(q) || label.toLowerCase().startsWith(q)) return 0;
    if (said.includes(` ${q}`)) return 1;
    // One letter is in nearly every hint.
    return q.length > 1 && said.includes(q) ? 2 : 3;
  };
  return ASKED_BLOCKS.map((block) => ({ block, at: rank(block) }))
    .filter(({ at }) => at < 3)
    .sort((a, b) => a.at - b.at)
    .map(({ block }) => block);
}
