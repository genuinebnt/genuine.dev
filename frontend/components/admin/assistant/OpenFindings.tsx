import type { Finding } from "../../../lib/agent/wire";

/** What the checker still found wrong with a proposal after the assistant tried to fix it (docs/redesign board 22g). Nothing when it passed. */
export default function OpenFindings({ findings }: { findings?: Finding[] }) {
  if (!findings || findings.length === 0) return null;
  return (
    <ul className="ag-find" aria-label="Still open after the check">
      <li>
        <b>Still open after the check</b>
      </li>
      {findings.map((finding, index) => (
        <li key={index}>
          <span className="r">{finding.rule}</span>: {finding.detail}
        </li>
      ))}
    </ul>
  );
}
