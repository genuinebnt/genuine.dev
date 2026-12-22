import NumberReels from "./NumberReels";

/**
 * A count in a tile: it rolls up on odometer reels when first drawn (M114) and rolls again when it changes.
 * The server draws the reels at their final digits, so the number is never shown and then reset.
 */
export default function RollIn({ value }: { value: number }) {
  return (
    <span className="roll-in" role="img" aria-label={String(value)}>
      <NumberReels value={value} />
    </span>
  );
}
