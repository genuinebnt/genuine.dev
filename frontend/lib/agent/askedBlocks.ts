/** The blocks a message can ask for by name, from the registry (`render::catalogue::asked`): the assistant is told the same list. */
import blocks from "./askedBlocks.generated.json";

export type AskedBlock = (typeof blocks)[number];

export const ASKED_BLOCKS: readonly AskedBlock[] = blocks;

/** What a post holds that is no block of its own to ask for. */
const OTHERS: Record<string, string> = { section: "Section", image: "Picture" };

/** The block that draws a part of a post of this kind. */
export const blockOf = (kind: string): AskedBlock | undefined => ASKED_BLOCKS.find(({ name }) => name === kind) ?? ASKED_BLOCKS.find(({ directive }) => directive === kind);

/** "Chart", "Section": what a part of a post is, in a word or two. */
export const partKind = (kind: string): string => OTHERS[kind] ?? blockOf(kind)?.label ?? kind;
