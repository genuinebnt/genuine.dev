import type { CSSProperties } from "react";

/** The tile's one trend (board 42, M448): a small bar per month, the tallest one full height, empty months drawn faint. */
export default function TileBars({ counts }: { counts: number[] }) {
  const tallest = Math.max(...counts, 1);
  return (
    <span className="ly-tl-bars" aria-hidden="true">
      {counts.map((count, index) => (
        <i key={index} className={count === 0 ? "z" : undefined} style={{ "--h": count / tallest } as CSSProperties} />
      ))}
    </span>
  );
}
