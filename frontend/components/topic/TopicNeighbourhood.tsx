import type { CSSProperties } from "react";
import Link from "next/link";
import type { RelatedTopic, TopicRailEntry } from "../../lib/topicPage";

const WIDTH = 320;
const HEIGHT = 220;
const CENTRE = { x: WIDTH / 2, y: HEIGHT / 2 };
const ORBIT = { x: 118, y: 78 };
const nodeRadius = (posts: number) => 7 + Math.min(Math.sqrt(posts) * 2.4, 12);

/**
 * The topic as a small graph: itself in the middle, topics that share tags around it,
 * each joined by a line as thick as the tags they have in common. Static, so it needs
 * no animation clock; the full graph lives at /graph.
 */
export default function TopicNeighbourhood({ topic, related }: { topic: TopicRailEntry; related: RelatedTopic[] }) {
  if (related.length === 0) {
    return <p className="topic-cap">No other topic shares a tag with {topic.label} yet.</p>;
  }
  const mostShared = Math.max(...related.map((entry) => entry.shared.length));
  return (
    <svg className="topic-graph" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={`Topics connected to ${topic.label}`}>
      {related.map((entry, index) => {
        const angle = -Math.PI / 2 + (index / related.length) * Math.PI * 2;
        const x = CENTRE.x + Math.cos(angle) * ORBIT.x;
        const y = CENTRE.y + Math.sin(angle) * ORBIT.y;
        return (
          <g key={entry.key} style={{ "--c": entry.color } as CSSProperties}>
            <line x1={CENTRE.x} y1={CENTRE.y} x2={x} y2={y} strokeWidth={1 + (entry.shared.length / mostShared) * 3} />
            <Link href={`/topics/${entry.key}`} aria-label={`${entry.label}, ${entry.shared.length} shared tags`}>
              <circle cx={x} cy={y} r={nodeRadius(entry.count)} data-tip={`${entry.label} · ${entry.shared.length} shared`} />
              <text x={x} y={y + nodeRadius(entry.count) + 12} textAnchor="middle">{entry.label}</text>
            </Link>
          </g>
        );
      })}
      <g className="topic-graph-self">
        <circle cx={CENTRE.x} cy={CENTRE.y} r={nodeRadius(topic.count) + 3} />
        <text x={CENTRE.x} y={CENTRE.y + 4} textAnchor="middle">{topic.label}</text>
      </g>
    </svg>
  );
}
