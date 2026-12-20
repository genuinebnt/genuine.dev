import { parseCoverSpec } from "../../lib/cover/spec";
import type { Topic } from "../../lib/topic";
import { Cover } from "../home/Cover";
import { CoverArt } from "./CoverArt";

/**
 * A post's cover: its own chosen animation (`metadata.cover`), or its topic's animation when
 * the author chose none, so a card is never blank.
 */
export function PostCover({ metadata, topicCover, caption }: { metadata?: Record<string, unknown>; topicCover: Topic["cover"]; caption?: string | null }) {
  const topicAnimation = <Cover cover={topicCover} caption={caption} />;
  const own = parseCoverSpec(metadata?.cover);
  return own ? <CoverArt spec={own} caption={caption} fallback={topicAnimation} /> : topicAnimation;
}
