import { Bar } from "../../ui/Skeleton";

/** The shape of a conversation while the one left open is still being loaded; New chat starts another without waiting for it. */
export default function Restoring() {
  return (
    <div className="ag-restoring">
      <Bar width="58%" height={38} radius={14} />
      <Bar width="92%" height={12} delay={80} />
      <Bar width="84%" height={12} delay={160} />
      <Bar width="46%" height={12} delay={240} />
      <span className="k-sk-live" role="status">
        Loading the conversation…
      </span>
    </div>
  );
}
