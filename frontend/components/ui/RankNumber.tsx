import type { CSSProperties } from "react";
import { formatRank } from "../../lib/statusLabel";

/**
 * A rank number (M259, M260): "01" in big mono in the item's topic colour. Only for lists that are a
 * ranking (most read, top content, results by match), so 01 always means first place. `large` is the
 * 36px number of a list's first, cover-sized item.
 */
export default function RankNumber({ rank, color, large = false }: { rank: number; color?: string; large?: boolean }) {
  return (
    <span className={large ? "k-rank lg" : "k-rank"} style={color ? ({ "--c": color } as CSSProperties) : undefined} aria-label={`Number ${rank}`}>
      {formatRank(rank)}
    </span>
  );
}
