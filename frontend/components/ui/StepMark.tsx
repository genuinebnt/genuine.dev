import LineIcon from "./LineIcon";

export type StepState = "done" | "failed" | "running" | "waiting" | "queued";

/** The round mark in front of one step of a run or a check: a tick, a cross, a dot that breathes while it goes, or an empty ring. The words beside it say the same. */
export default function StepMark({ state }: { state: StepState }) {
  return (
    <i className={`k-step ${state}`} aria-hidden="true">
      {state === "done" && <LineIcon name="check" size={10} />}
      {state === "failed" && <LineIcon name="close" size={10} />}
    </i>
  );
}
