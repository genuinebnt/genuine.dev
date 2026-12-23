/** The series' thin strip: one mark per part, those before `current` done. The words beside it say the same, so it is hidden from them. */
export function PartStrip({ current, total }: { current: number; total: number }) {
  return (
    <span className="k-parts" aria-hidden="true">
      {Array.from({ length: total }, (_, i) => (
        <i key={i} className={i + 1 < current ? "d" : i + 1 === current ? "c" : undefined} />
      ))}
    </span>
  );
}
