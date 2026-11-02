import { parseCover } from "../../lib/cover/schema";
import type { Topic } from "../../lib/topic";
import { Cover } from "../home/Cover";
import { CoverArt } from "./CoverArt";

/**
 * A post's cover: its own chosen animation (`metadata.cover`), or its topic's animation when
 * the author chose none, so a card is never blank.
 */
export function PostCover({ metadata, topicCover, caption }: { metadata?: Record<string, unknown>; topicCover: Topic["cover"]; caption?: string | null }) {
  const own = parseCover(metadata?.cover);
  return own ? <CoverArt spec={own} caption={caption} /> : <Cover cover={topicCover} caption={caption} />;
}
