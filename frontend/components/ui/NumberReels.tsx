import type { CSSProperties } from "react";

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

/**
 * A number on odometer reels: when `value` changes each reel rolls to its new digit, and on first paint the reels roll up
 * from zero. The reels are hidden from screen readers, so the caller names the number where it matters.
 */
export default function NumberReels({ value, digits = 1 }: { value: number; digits?: number }) {
  const text = String(value).padStart(digits, "0");
  return (
    <span className="reels" aria-hidden>
      {[...text].map((digit, index) => (
        // Reels are counted from the right, so 9 → 10 adds a reel at the front instead of re-rolling the units.
        <span key={text.length - index} className="reel" style={{ "--digit": Number(digit), "--reel": index } as CSSProperties}>
          <span className="reel-strip">
            {DIGITS.map((option) => (
              <i key={option}>{option}</i>
            ))}
          </span>
        </span>
      ))}
    </span>
  );
}
