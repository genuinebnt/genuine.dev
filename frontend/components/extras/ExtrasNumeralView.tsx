import NumberReels from "../ui/NumberReels";

/** The large number beside a page's title, and what it counts. */
export function ExtrasNumeralView({ value, unit }: { value: number; unit: string }) {
  return (
    <p className="xt-num">
      <b aria-hidden>
        <NumberReels value={value} />
      </b>
      <span className="k-spoken">{value} </span>
      <small>{unit}</small>
    </p>
  );
}
