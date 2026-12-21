import type { CSSProperties } from "react";
import { topicRowSize, type TopicCard } from "../../lib/topicPage";
import TopicCardView from "./TopicCardView";

/**
 * The topic cards of Home and the Topics page (board 48): the first card is the lead, as wide as the page, and the
 * others follow in even rows, so any number of topics fills the width with no card alone on a row.
 * `cards` come in the order to show; the caller decides how many.
 */
export default function TopicGrid({ cards, variant }: { cards: TopicCard[]; variant: "home" | "index" }) {
  const [lead, ...rest] = cards;
  if (!lead) return null;
  return (
    <div className="tc-grid k-stag">
      <TopicCardView card={lead} variant={variant} lead />
      {rest.length > 0 && (
        <div className="tc-flow tc-rest" style={{ "--rest": topicRowSize(rest.length) } as CSSProperties}>
          {rest.map((card) => (
            <TopicCardView key={card.key} card={card} variant={variant} defaultOpen={false} />
          ))}
        </div>
      )}
    </div>
  );
}
