import type { PartialCard as Card } from "../../../lib/agent/reducer";

/** What a long-running tool has found so far, as lines the owner can read before the run ends (docs/redesign board 22h). */
export default function PartialCard({ cards }: { cards: Record<string, Card> | undefined }) {
  const shown = Object.entries(cards ?? {});
  if (shown.length === 0) return null;
  return (
    <>
      {shown.map(([call, card]) => (
        <div className="ag-part" key={call} role="status" aria-label={card.title}>
          <b>{card.title}</b>
          <ul>
            {card.items.map((item, index) => (
              <li key={index}>
                {item.href ? (
                  <a href={item.href} target="_blank" rel="noopener noreferrer nofollow">
                    {item.label}
                  </a>
                ) : (
                  item.label
                )}
                {item.detail && <small> · {item.detail}</small>}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </>
  );
}
