import type { PostItem } from "../../lib/api";
import { glyphCaption, postGlyph } from "../../lib/metadata";
import { lookOf, topicStyle, type TopicLooks } from "./topics";

/** A slow ticker of the posts' code glyphs, each in its topic's colour. Decorative. */
export function Marquee({ posts, looks }: { posts: PostItem[]; looks: TopicLooks }) {
  const items = posts.flatMap((post) => {
    const caption = glyphCaption(postGlyph(post.metadata));
    return caption ? [{ slug: post.slug, caption, color: lookOf(post, looks).color }] : [];
  });
  if (items.length === 0) return null;
  // Twice over: the animation slides by half the track, so the second copy takes the first's place.
  const track = [...items, ...items];
  return (
    <div className="k-marq hm-marq" aria-hidden="true">
      <div>
        {track.map((item, i) => (
          <span key={`${item.slug}-${i}`} style={topicStyle(item.color)}>
            {item.caption}
          </span>
        ))}
      </div>
    </div>
  );
}
