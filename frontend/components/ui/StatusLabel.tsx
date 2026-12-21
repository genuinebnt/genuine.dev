import { STATUS, type StatusKind } from "../../lib/statusLabel";

/**
 * The one status label (M111): READ, IN PROGRESS · 62%, NEW on posts; COMPLETE and NOT STARTED on
 * series; DRAFT, SCHEDULED and LIVE in the Library; RUNNING, NEEDS YOU and DONE on jobs. It sits in a
 * card's meta line, never over a cover. `detail` adds to the word ("Scheduled · Tue").
 */
export default function StatusLabel({ kind, percent, detail }: { kind: StatusKind; percent?: number; detail?: string }) {
  const { word, tone } = STATUS[kind];
  const suffix = percent !== undefined ? ` · ${percent}%` : detail ? ` · ${detail}` : "";
  return (
    <span className="k-status" data-tone={tone} data-kind={kind}>
      {word}
      {suffix}
    </span>
  );
}
