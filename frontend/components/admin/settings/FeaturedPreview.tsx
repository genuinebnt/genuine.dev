import type { CSSProperties } from "react";
import type { PostItem } from "../../../lib/api";
import { featuredSlots } from "../../../lib/home";
import { lookOf, topicStyle, type TopicLooks } from "../../home/topics";

/**
 * The Home featured row at thumbnail size, computed by the same `featuredSlots` Home uses, so
 * what the owner sees here (including newest posts filling a gap) is what readers get.
 */
export function FeaturedPreview({ posts, order, looks }: { posts: PostItem[]; order: string[]; looks: TopicLooks }) {
  const slots = featuredSlots(posts, order);
  if (slots.length === 0) return <p className="k-help">No published posts yet, so Home shows its empty state.</p>;
  const [lead, ...side] = slots;
  return (
    <div className="fp-grid" aria-label="Preview of the Home featured row">
      <FeaturedCard className="fp-lead" slot={lead} name="Lead" looks={looks} />
      <div className="fp-side">
        {side.map((slot, i) => (
          <FeaturedCard key={slot.post.slug} className="fp-mini" slot={slot} name={`Side ${i + 1}`} looks={looks} index={i} />
        ))}
      </div>
    </div>
  );
}

function FeaturedCard({
  slot,
  name,
  className,
  looks,
  index,
}: {
  slot: { post: PostItem; picked: boolean };
  name: string;
  className: string;
  looks: TopicLooks;
  index?: number;
}) {
  const look = lookOf(slot.post, looks);
  return (
    <div className={`${className}${slot.picked ? "" : " auto"}`} style={topicStyle(look.color, index) as CSSProperties}>
      <span className="fp-slot">
        {name} · {slot.picked ? "picked" : "newest"}
      </span>
      <b>{slot.post.title}</b>
      <span className="k-cap">{look.label} · {slot.post.reading_min} min</span>
    </div>
  );
}
