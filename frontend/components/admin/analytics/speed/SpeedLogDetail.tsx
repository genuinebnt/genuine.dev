import type { CSSProperties } from "react";
import { PART, countryName, msText, namedSteps, tripsText, withoutNetwork, type SpeedLine } from "../../../../lib/admin/speed";
import { PartsBar } from "./PartsBar";

/** Where one visit's time went: the whole of it, what held it up against the usual, and each step in order. */
export default function SpeedLogDetail({ line }: { line: SpeedLine }) {
  const held = PART[line.held_up_by];
  return (
    <div className="aiu-dt">
      <h4>{line.page}</h4>
      <p className="aiu-note">
        {line.path}, {countryName(line.country)}, {line.phone ? "phone" : "computer"}. {msText(line.total)} in all, {tripsText(line.trips)}.
      </p>
      <PartsBar numbered parts={line.parts} top={Math.max(1, line.total)} />
      <p className="spd-say">
        {line.felt === "fast" ? (
          <>
            <b>Felt fast.</b> Nothing held it up.
          </>
        ) : (
          <>
            <b>{line.felt === "slow" ? "Felt slow." : "Not quite fast."}</b> {held.name} took {msText(line.parts[line.held_up_by])}, usually {msText(line.usual_ms)}.
          </>
        )}
      </p>
      {line.steps ? (
        <ol className="spd-steps">
          {namedSteps(line.steps).map((step, index) => (
            <li key={index} style={{ "--c": step.color, "--at": `${(step.start / line.total) * 100}%`, "--w": `${(step.took / line.total) * 100}%` } as CSSProperties}>
              <span>{step.name}</span>
              <b>{msText(step.took)}</b>
              <s>
                <i />
              </s>
            </li>
          ))}
        </ol>
      ) : (
        <p className="aiu-note">Its steps are kept for 30 days.</p>
      )}
      <p className="aiu-note">
        Without the network it took <b>{msText(withoutNetwork(line.parts))}</b>.
      </p>
    </div>
  );
}
